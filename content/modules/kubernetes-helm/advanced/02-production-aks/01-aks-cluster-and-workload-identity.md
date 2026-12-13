---
slug: aks-cluster-and-workload-identity
title: AKS cluster — tiers, Bicep, ACR pull, Workload Identity aur Key Vault CSI driver
module: kubernetes-helm
difficulty: advanced
order: 1
estimatedMinutes: 70
prerequisites: [kubernetes-security-rbac-networkpolicy, entra-id-rbac-and-managed-identity, bicep-fundamentals]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/aks/what-is-aks
  - https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers
  - https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview
  - https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver
  - https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration
  - https://learn.microsoft.com/en-us/azure/aks/azure-cni-powered-by-cilium
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure Kubernetes Service (AKS)** — Azure ka managed Kubernetes. Control plane (API server, etcd, scheduler) Azure chalata hai; tum **node pools** (VM Scale Sets) ka paisa dete ho aur workloads chalate ho.

AKS ke do "SKU" aur teen "tiers" samjho (Microsoft Learn, Dec 2026):

- **Base SKU** — tum node pools, networking, add-ons khud configure karte ho. Tiers: **Free** (control plane free, uptime SLA nahi, 10 nodes se kam ke liye recommended — up to 1,000 support), **Standard** (financially backed API server uptime SLA, 5,000 nodes tak, $0.10 per cluster per hour), **Premium** (Standard + **Long Term Support** — community window ke baad Microsoft maintenance).
- **Automatic SKU** — opinionated, production-ready defaults (node auto provisioning, security baselines, Gateway API app routing by default from 1.36) — hamesha Standard tier.

Is lesson mein EMS staging ke liye Base SKU + Free tier cluster **Bicep** se (`samples/ems-kubernetes/infra/aks.bicep`), aur do identity concepts:

- **Kubelet identity → ACR**: nodes ko images pull karne ke liye `AcrPull` role — koi image pull secret nahi.
- **Microsoft Entra Workload ID**: pod ka Kubernetes ServiceAccount ek **user-assigned managed identity** ke saath **federated** hota hai — pod bina kisi secret ke Azure SQL, Key Vault, Storage ke tokens leta hai.

Saath mein **Secrets Store CSI driver (Key Vault provider)** — Key Vault secrets ko pod mein files ki tarah mount karta hai, workload identity se authenticate karke. Isse wo checkov finding (CKV_K8S_35) bhi fix hoti hai.

## 2. Why do we need it?

- Self-managed Kubernetes (VMs pe kubeadm) mein etcd backups, control plane upgrades, certificates — bahut ops.
- Image pull secrets aur connection-string passwords — rotate karna mushkil, leak hone ka risk.
- Pods ko Azure resources (Key Vault, SQL) access chahiye — har pod mein client secret rakhna anti-pattern.
- Cluster portal se click karke banaya to staging aur prod mein drift; Bicep se repeatable.

## 3. What problem does it solve?

1. **Managed control plane** — upgrades, HA (Standard tier SLA), patching Azure ka.
2. **Passwordless image pulls** — kubelet identity + AcrPull.
3. **Passwordless app identity** — Workload ID (OIDC federation), secrets ki zaroorat khatam ya kam.
4. **Secrets from Key Vault as files** — rotation support, Git/K8s Secret mein copy nahi.
5. **IaC** — Bicep se cluster, identities, role assignments, what-if review ke saath.

## 4. Simple Hinglish explanation

**Workload Identity flow (sabse important concept):**

1. AKS cluster pe **OIDC issuer** enable — cluster ek public OIDC discovery endpoint publish karta hai.
2. Azure mein user-assigned managed identity (UAMI) `id-ems-api-ems-stg` banao.
3. UAMI pe **federated identity credential**: "issuer = is cluster ka URL, subject = `system:serviceaccount:ems-stg:ems-api`" — matlab sirf us namespace ke us ServiceAccount ke tokens trust honge.
4. Kubernetes ServiceAccount pe annotation `azure.workload.identity/client-id: <UAMI client ID>`, aur pod pe label `azure.workload.identity/use: "true"`.
5. Workload identity webhook pod mein env vars (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_FEDERATED_TOKEN_FILE`) aur projected SA token inject karta hai.
6. App ka Azure SDK (`DefaultAzureCredential` / `WorkloadIdentityCredential`) us Kubernetes token ko Entra ID se exchange karke Azure access token leta hai.

Koi client secret kahin nahi — Azure module ka GitHub Actions OIDC concept, bas yahan "GitHub" ki jagah "Kubernetes ServiceAccount".

**EMS ke liye:** UAMI ko Key Vault pe `Key Vault Secrets User` aur Azure SQL mein contained user (`CREATE USER [id-ems-api-ems-stg] FROM EXTERNAL PROVIDER`). Connection string: `Authentication=Active Directory Workload Identity` (Microsoft.Data.SqlClient support karta hai) — password hi nahi.

**Networking choice:** Azure CNI **Overlay** (pods ko private overlay CIDR se IPs; VNet IPs bachte hain) + **Cilium dataplane** (eBPF, NetworkPolicy enforcement built-in). Bicep mein `networkPluginMode: 'overlay'`, `networkDataplane: 'cilium'`, `networkPolicy: 'cilium'`.

**Upgrades:** `autoUpgradeProfile.upgradeChannel: 'patch'` (patch versions auto), `nodeOSUpgradeChannel: 'NodeImage'` (node OS images weekly-ish). Minor upgrades planned tareeke se (agla lesson). Supported versions `az aks get-versions -l <region>` se — AKS community support window follow karta hai, LTS sirf Premium.

## 5. Normal-life example

```analogy
Society jahan building maintenance society karti hai          → AKS managed control plane
Tum sirf apne flat (nodes) ka maintenance dete ho             → node pool VM cost
Society ke gate pe resident sticker (gaadi pehchaan li)        → kubelet identity → ACR pull
Flat ke andar har member ka apna face-ID (koi chaabi nahi)     → Workload Identity
Bank locker se cheez seedha ghar ke safe mein delivery         → Key Vault CSI mount
Maintenance ka extra plan jismein guaranteed lift repair time  → Standard tier SLA
```

Farak: society mein sticker galat gaadi pe lag sakta hai; federated credential mein subject exact namespace + ServiceAccount se bandha hai — doosra SA wahi identity nahi le sakta.

## 6. Software development example

Bicep — AKS ka core (`infra/aks.bicep`, short):

```bicep
resource aks 'Microsoft.ContainerService/managedClusters@2026-08-01' = {
  name: clusterName
  location: location
  sku: { name: 'Base', tier: 'Free' }        // prod: 'Standard'
  identity: { type: 'SystemAssigned' }
  properties: {
    dnsPrefix: clusterName
    disableLocalAccounts: true
    aadProfile: { managed: true, enableAzureRBAC: true, adminGroupObjectIDs: [adminGroupObjectId] }
    oidcIssuerProfile: { enabled: true }
    securityProfile: { workloadIdentity: { enabled: true } }
    networkProfile: { networkPlugin: 'azure', networkPluginMode: 'overlay', networkDataplane: 'cilium', networkPolicy: 'cilium' }
    addonProfiles: { azureKeyvaultSecretsProvider: { enabled: true, config: { enableSecretRotation: 'true' } } }
    agentPoolProfiles: [ { name: 'system', mode: 'System', count: 2, vmSize: systemNodeVmSize, osSKU: 'AzureLinux',
                           availabilityZones: ['1','2','3'], enableAutoScaling: true, minCount: 2, maxCount: 4 } ]
  }
}
```

Federated credential (`infra/workload-identity.bicep`):

```bicep
resource fic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30' = {
  parent: uami
  name: 'aks-${namespace}-${serviceAccountName}'
  properties: {
    issuer: oidcIssuerUrl
    subject: 'system:serviceaccount:${namespace}:${serviceAccountName}'
    audiences: ['api://AzureADTokenExchange']
  }
}
```

Key Vault CSI overlay (`k8s/keyvault/`): `SecretProviderClass` (Key Vault secret `ConnectionStrings--EmsDb` → file `ConnectionStrings__EmsDb`) + Deployment patch jo env var hata ke `/mnt/secrets` mount karta hai. .NET side:

```csharp
builder.Configuration.AddKeyPerFile("/mnt/secrets", optional: false, reloadOnChange: true);
```

## 7. Architecture diagram

Diagram AKS ke andar identity flows dikhata hai — nodes ACR se kaise pull karte hain aur pods bina secret ke Azure resources tak kaise pahunchte hain.

```mermaid
flowchart LR
    subgraph AKS["AKS (Free tier, Azure CNI Overlay + Cilium)"]
        KUBELET["Kubelet identity"] -->|"AcrPull"| ACR["ACR emsacr"]
        SA["ServiceAccount ems-api (client-id annotation)"] --> POD["Pod ems-api"]
        WH["Workload identity webhook"] -->|"projected token + env"| POD
        CSI["Key Vault CSI provider"] -->|"files /mnt/secrets"| POD
        OIDC["Cluster OIDC issuer"]
    end
    POD -->|"K8s token → exchange"| ENTRA["Microsoft Entra ID"]
    ENTRA -->|"federated credential: system:serviceaccount:ems-stg:ems-api"| UAMI["UAMI id-ems-api-ems-stg"]
    OIDC -.->|"trust"| UAMI
    UAMI -->|"Key Vault Secrets User"| KV["Key Vault"]
    UAMI -->|"contained DB user"| SQL["Azure SQL (Entra-only)"]
    CSI -->|"workload identity"| KV
```

## 8. Step-by-step working process

```visual-steps
1. `az deployment group what-if` → `aks.bicep` deploy (Entra group admin, OIDC, workload identity, Cilium, KV CSI add-on, AcrPull)
2. `az aks get-credentials` (Entra login, kubelogin) — local accounts disabled
3. `workload-identity.bicep` deploy (issuer URL output se) → UAMI client ID output
4. UAMI ko Key Vault pe `Key Vault Secrets User` role; Azure SQL mein contained user
5. ServiceAccount annotation mein client ID (Helm value `serviceAccount.workloadIdentityClientId`) aur pod label `azure.workload.identity/use`
6. `kubectl apply -k k8s/keyvault` (base + CSI) ya Helm values se
7. Verify: pod mein `/mnt/secrets/ConnectionStrings__EmsDb` file, app logs mein DB connect OK
8. Checkov dobara: CKV_K8S_35 resolve (env secret hata)
```

## 9. Installation and configuration

- **Tools**: Azure CLI (2.94+ is course mein), `kubelogin` (Entra auth ke liye kubectl plugin — `az aks install-cli` dono install karta hai), Bicep CLI.
- **Costs**: Free tier control plane free; nodes = VM pricing (2 × D4ds_v5 jaise VMs 24×7 ka monthly bill significant hai — learning ke baad `az aks stop` ya cluster delete). Standard tier $0.10/cluster/hour + nodes. Public IP / Load Balancer, Log Analytics ingestion alag. Azure free account credits se try karo; pricing calculator zaroor dekho.
- **Quota**: region mein vCPU quota (`az vm list-usage -l <region>`) — naye subscriptions mein kam hota hai.
- **VM size/zones**: har region mein har size/zone available nahi — `az vm list-skus -l <region> --size Standard_D4ds_v5 -o table`.
- **AKS Automatic**: zyada defaults managed chahiye to — create time pe `--sku automatic` (Standard tier billing).

## 10. Practical commands and code

Pehle commands **real** hain — Bicep linter ne AKS ka purana API version pakda, update ke baad clean, aur build output se security settings verify. Baaki deploy aur verify ke Azure/kubectl commands hain.

```bash
bicep lint aks.bicep
bicep lint workload-identity.bicep
bicep build aks.bicep --stdout | python3 -c "...managedClusters properties print..."
az deployment group what-if -g rg-ems-stg -f infra/aks.bicep -p acrName=emsacr adminGroupObjectId=<group-id>
az aks get-credentials -g rg-ems-stg -n aks-ems-stg
kubectl get pods -n ems-stg -o jsonpath='{.items[0].spec.containers[0].env[*].name}'
kubectl exec deploy/ems-api -n ems-stg -- ls /mnt/secrets
```

## 11. Expected output

Bicep — **real runs** (Bicep CLI 0.49.2). Pehle version `2024-09-01` ke saath:

```terminal
#! recorded: Bicep CLI 0.49.2 lint of samples/ems-kubernetes/infra/aks.bicep (academy workspace), 12 Dec 2026
$ bicep lint aks.bicep; echo "exit=$?"
aks.bicep(17,58) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.ContainerService/managedClusters'. '2024-09-01' is 832 days old, should be no more than 730 days old, or the most recent. Acceptable versions: 2026-08-02-preview, 2026-08-01, 2026-07-01, 2026-06-01, 2026-05-01, 2026-04-01, 2026-03-01, 2026-02-01, 2026-01-01, 2025-10-01, 2025-09-01, 2025-08-01, 2025-07-01, 2025-05-01, 2025-04-01, 2025-03-01, 2025-02-01, 2025-01-01 [https://aka.ms/bicep/linter-diagnostics#use-recent-api-versions]
exit=0
```

Warning exit 0 deta hai (CI fail nahi hota) — isliye output padhna zaroori. Latest GA `2026-08-01` pe update ke baad:

```terminal
#! recorded: Bicep CLI 0.49.2 lint/build of samples/ems-kubernetes/infra (academy workspace), 12 Dec 2026
$ bicep lint aks.bicep; echo "exit=$?"
exit=0
$ bicep lint workload-identity.bicep; echo "exit=$?"
exit=0
$ bicep build aks.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);a=[r for r in (t[\"resources\"].values() if isinstance(t[\"resources\"],dict) else t[\"resources\"]) if r[\"type\"].endswith(\"managedClusters\")][0];p=a[\"properties\"];print(a[\"apiVersion\"], a[\"sku\"]);print(json.dumps({k:p[k] for k in (\"disableLocalAccounts\",\"oidcIssuerProfile\",\"securityProfile\",\"networkProfile\")}))"
2026-08-01 {'name': 'Base', 'tier': 'Free'}
{"disableLocalAccounts": true, "oidcIssuerProfile": {"enabled": true}, "securityProfile": {"workloadIdentity": {"enabled": true}}, "networkProfile": {"networkPlugin": "azure", "networkPluginMode": "overlay", "networkDataplane": "cilium", "networkPolicy": "cilium"}}
```

Bicep ka lint/build sirf syntax + type schema check karta hai — Azure pe `what-if`/deploy is workspace mein **nahi** hua (subscription nahi). Kubectl commands **simulated**:

```terminal
$ kubectl get pods -n ems-stg -o jsonpath='{.items[0].spec.containers[0].env[*].name}'
AZURE_CLIENT_ID AZURE_TENANT_ID AZURE_FEDERATED_TOKEN_FILE AZURE_AUTHORITY_HOST
$ kubectl exec deploy/ems-api -n ems-stg -- ls /mnt/secrets
ConnectionStrings__EmsDb
```

Env vars workload identity webhook ne inject kiye (tumne YAML mein nahi likhe), aur connection string ab env mein nahi, file mein hai.

## 12. Common errors and solutions

```callout-mistake
Error: "Failed to pull image ... 401 Unauthorized" (ImagePullBackOff)
Kyun: Kubelet identity ko ACR pe AcrPull nahi, ya image galat registry naam.
Solution: Role assignment check (`az role assignment list --scope <acr-id>`), ya `az aks check-acr -g rg -n aks --acr emsacr.azurecr.io`.
```

```callout-mistake
Error: "AADSTS70021: No matching federated identity record found for presented assertion"
Kyun: Federated credential ka subject/issuer pod ke ServiceAccount se match nahi (namespace ya SA naam alag, galat cluster issuer URL).
Solution: Subject exactly `system:serviceaccount:<ns>:<sa>`; issuer `az aks show --query oidcIssuerProfile.issuerUrl` se copy karo.
```

```callout-mistake
Error: Pod "ContainerCreating" atka — "MountVolume.SetUp failed for volume kv-secrets ... failed to get keyvault client"
Kyun: CSI provider ki identity ko Key Vault access nahi, ya SecretProviderClass ka clientID/keyvaultName/tenantId galat.
Solution: UAMI ko `Key Vault Secrets User` role, SecretProviderClass values verify; `kubectl describe pod` events padho.
```

## 13. Industry-level usage

- Enterprise AKS baseline (Microsoft architecture center): private cluster ya authorized IP ranges, Entra-only, Azure Policy, Defender for Containers, CNI Overlay/Cilium, workload identity, Key Vault CSI.
- Prod clusters Standard (ya Premium for LTS), multiple zones, system + user node pools alag.
- Fleet Manager / GitOps (Flux AKS extension) se multi-cluster upgrades aur config.
- Pod-managed identity (purana, deprecated) se Workload ID pe migration bahut companies ne ki — nayi setups mein sirf Workload ID.

## 14. Best practices

- Cluster IaC (Bicep/Terraform) se, what-if review ke saath; portal clicks nahi.
- `disableLocalAccounts`, Entra + Azure RBAC.
- ACR pull kubelet identity se; pull secrets nahi.
- App identity Workload ID; ek UAMI per app per environment, least privilege roles.
- Secrets Key Vault CSI se files; passwordless SQL jahan possible.
- Lint warnings padho (exit 0 bhi ho to) — API versions current rakho.
- Learning clusters stop/delete karo — cost.

## 15. Beginner interview questions

### Q1. AKS mein kis cheez ka paisa lagta hai Free tier mein?
Control plane free; nodes (VMs), disks, load balancers, IPs, monitoring ka paisa.

### Q2. AKS ko ACR se images pull karne ke liye password kyun nahi chahiye?
Kubelet managed identity ko ACR pe AcrPull role diya jaata hai.

### Q3. Workload Identity kya solve karta hai?
Pods ko bina secret ke Azure resources ke tokens — Kubernetes ServiceAccount token ko Entra ID se federate karke.

### Q4. Key Vault CSI driver kya karta hai?
Key Vault secrets/certs ko pod mein volume files ki tarah mount karta hai (optional rotation).

## 16. Advanced interview questions

### Q1. Federated identity credential mein subject itna specific kyun hota hai?
Trust ko exact namespace + ServiceAccount tak limit karne ke liye — cluster ka koi aur pod/SA us identity ke tokens nahi le sakta; least privilege at identity layer.

### Q2. Free vs Standard vs Premium tier kab?
Free: dev/learning, chhote non-critical clusters (SLA nahi). Standard: production — API server uptime SLA, 5,000 nodes, control plane scaling. Premium: Standard + LTS jab minor upgrades community window se dheere karne ho.

### Q3. Azure CNI Overlay vs flat Azure CNI (VNet IPs per pod)?
Overlay pods ko private CIDR se IPs deta hai — VNet IP exhaustion nahi, scale aasaan; pods directly VNet se routable nahi (SNAT). Flat CNI pods ko VNet IPs — direct reachability (on-prem se pod IP) lekin IP planning heavy.

## 17. Hands-on assignment

- [ ] `bicep lint` dono files pe chalao; API version ko jaan-boojh ke purana karke warning dekho.
- [ ] Apne Azure subscription mein (free credits) `what-if` chalao aur output padho — kya resources banenge.
- [ ] Cluster banaya ho to workload identity se ek test pod mein `az login --federated-token` ya .NET `DefaultAzureCredential` se Key Vault secret read karo.
- [ ] `k8s/keyvault` overlay apply karke checkov se CKV_K8S_35 resolve hona verify karo — aur kaam ke baad cluster delete/stop.

## 18. Revision notes

- AKS: managed control plane; Base SKU tiers Free/Standard ($0.10/h, SLA)/Premium (LTS); Automatic SKU = Standard.
- Bicep: Entra + Azure RBAC, local accounts off, OIDC + workload identity, CNI Overlay + Cilium, KV CSI add-on, AcrPull.
- Workload ID: OIDC issuer → UAMI federated credential (subject = ns + SA) → SDK token exchange.
- Key Vault CSI → files; .NET `AddKeyPerFile`; CKV_K8S_35 fix.
- Bicep lint warning exit 0 — real run ne purana API pakda, 2026-08-01 pe update.
- Deploy/what-if aur kubectl outputs is workspace mein simulated.
