---
slug: configmaps-and-secrets
title: ConfigMaps aur Secrets — ASP.NET Core configuration, env vs files, aur Secrets ka sach
module: kubernetes-helm
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [services-and-dns, key-vault-and-app-configuration]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/configuration/configmap/
  - https://kubernetes.io/docs/concepts/configuration/secret/
  - https://kubernetes.io/docs/concepts/security/secrets-good-practices/
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/configuration/
  - https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-driver
lastVerified: 2026-12-12
---

## 1. What is it?

Same container image dev, staging aur production mein chalni chahiye — sirf **configuration** badalni chahiye. Kubernetes iske liye do objects deta hai:

- **ConfigMap** — non-sensitive key-value config (environment name, log level, feature flags, URLs). Pod ko environment variables ya mounted files ki tarah milta hai.
- **Secret** — sensitive values (connection strings, API keys, TLS certs). Structure ConfigMap jaisa, lekin alag RBAC permissions, tmpfs mounts (memory, disk nahi) aur optional encryption-at-rest ke saath.

**Bahut important sach:** Secret ka data by default sirf **base64 encoded** hai — encrypted nahi. Jo bhi namespace mein Secrets `get` kar sakta hai, wo value padh sakta hai. etcd encryption-at-rest cluster admin enable karta hai (AKS mein platform-managed encryption hota hai, aur KMS with Key Vault optional). Isliye production mein real secrets ka source **Azure Key Vault** hona chahiye (Secrets Store CSI driver ya External Secrets Operator), aur pod identity ke liye **Workload Identity** — advanced chapter mein.

## 2. Why do we need it?

- Image mein `appsettings.Production.json` bake karna = har config change pe naya image build.
- Connection string Git mein = security incident (Git history se kabhi poori tarah nahi hat-ta).
- Staging aur prod ke log levels, feature flags, external URLs alag hain.
- 12-factor app principle: config environment se aaye, code se nahi.

## 3. What problem does it solve?

1. **Image ko environment se alag** — ek image, kai environments.
2. **Secrets ko code/Git se bahar** rakhna.
3. **Central change** — ConfigMap update, pods restart → naya config.
4. **Fine-grained access** — Secrets read karne ka RBAC alag, ConfigMaps ka alag.
5. **Files ki zaroorat** — certificates, JSON config files volume mount se.

## 4. Simple Hinglish explanation

**ASP.NET Core ke saath mapping:** .NET configuration environment variables padhta hai aur `__` (double underscore) ko `:` (section separator) maanta hai. To:

- `Logging__LogLevel__Default=Information` → `Logging:LogLevel:Default`
- `ConnectionStrings__EmsDb=...` → `builder.Configuration.GetConnectionString("EmsDb")`
- `ASPNETCORE_ENVIRONMENT=Staging` → `appsettings.Staging.json` load hoga

Environment variables appsettings.json ko **override** karte hain (default provider order) — isliye ConfigMap/Secret se aayi value jeet-ti hai.

**Do tarike pod ko config dene ke:**

1. **Env vars** (`envFrom: configMapRef` ya `env[].valueFrom.secretKeyRef`) — simple, lekin **pod start pe ek baar** padhe jaate hain. ConfigMap badla to pod restart chahiye. Secret env vars process environment mein hote hain — crash dumps, `/proc`, ya galti se log ho sakte hain. Checkov isi wajah se `CKV_K8S_35` ("secrets as files prefer karo") flag karta hai.
2. **Volume mount** (files) — ConfigMap/Secret ki har key ek file. Kubelet updates ko eventually sync karta hai (subPath mounts ko chhod ke). .NET mein `AddKeyPerFile("/mnt/secrets")` provider in files ko config banata hai.

**Restart on change:** Kubernetes khud Deployment restart nahi karta jab ConfigMap badle. Options: `kubectl rollout restart deployment/ems-api`, ya Helm ka pattern — pod template mein `checksum/config` annotation (ConfigMap ka hash) — config badla, hash badla, rolling update automatic. EMS Helm chart yahi karta hai.

**Immutable ConfigMaps/Secrets** (`immutable: true`) — badi clusters mein kubelet watch load kam, aur galti se edit nahi hota; naya version naye naam se (jaise `ems-config-v7`).

## 5. Normal-life example

```analogy
Ek hi recipe book (image)                         → container image
Restaurant ke hisaab se masala level card          → ConfigMap
Tijori ki chaabi jo manager ko hi milti hai        → Secret (RBAC)
Chaabi par sirf kaagaz ka lifafa (koi lock nahi)    → base64 (encryption nahi!)
Bank locker jahan asli chaabi rehti hai            → Azure Key Vault
Card badla to cook ko naya card dena padta hai     → ConfigMap change ke baad pod restart
```

Farak: lifafa dekh ke log samajhte hain "safe hai" — Secret ke saath bhi yahi galatfehmi hoti hai. Base64 ek command mein decode hota hai.

## 6. Software development example

EMS ConfigMap (`k8s/base/configmap.yaml`) aur Deployment mein usage:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ems-api-config
  namespace: ems-stg
data:
  ASPNETCORE_ENVIRONMENT: "Staging"
  Logging__LogLevel__Default: "Information"
  Features__EnableSalaryExport: "false"
---
# Deployment container ke andar
envFrom:
  - configMapRef:
      name: ems-api-config
env:
  - name: ConnectionStrings__EmsDb
    valueFrom:
      secretKeyRef:
        name: ems-api-secrets
        key: ConnectionStrings__EmsDb
```

Secret ko Git mein nahi rakhte — CI (GitHub Actions, OIDC ke baad) se banta hai:

```bash
kubectl create secret generic ems-api-secrets -n ems-stg \
  --from-literal=ConnectionStrings__EmsDb="$EMS_DB_CONNECTION" \
  --dry-run=client -o yaml | kubectl apply -f -
```

Repo mein sirf `secret.example.yaml` hai jisme `CHANGE_ME` placeholders hain. Aur best: Azure SQL ke saath Entra auth (Azure module) — tab connection string mein password hi nahi hota, sirf `Authentication=Active Directory Workload Identity`.

Feature flag code mein:

```csharp
if (builder.Configuration.GetValue<bool>("Features:EnableSalaryExport"))
    app.MapSalaryExportEndpoints();
```

## 7. Architecture diagram

Diagram dikhata hai config kahan se aata hai aur pod tak kis raaste pahunchta hai — Git se non-secret config, aur Key Vault/CI se secrets.

```mermaid
flowchart LR
    Git["Git: configmap.yaml (non-secret)"] -->|"kubectl apply / Helm"| CM["ConfigMap ems-api-config"]
    CI["GitHub Actions (OIDC)"] -->|"kubectl create secret"| SEC["Secret ems-api-secrets (base64, RBAC)"]
    KV["Azure Key Vault"] -.->|"CSI driver (advanced)"| VOL["Mounted files /mnt/secrets"]
    CM -->|"envFrom"| POD["Pod ems-api (.NET config: env overrides appsettings)"]
    SEC -->|"secretKeyRef env"| POD
    VOL -.-> POD
    ETCD[("etcd (encryption at rest: platform / KMS)")] --- SEC
```

## 8. Step-by-step working process

```visual-steps
1. Non-secret config ConfigMap YAML mein, Git mein commit
2. Secret value Key Vault ya GitHub environment secret mein — Git mein kabhi nahi
3. CI pipeline secret ko cluster mein create/update karta hai (ya CSI driver Key Vault se mount)
4. Deployment `envFrom` / `secretKeyRef` / volume se refer karta hai
5. Pod start → kubelet values inject → .NET configuration providers padhte hain
6. Config badla → `rollout restart` ya Helm checksum annotation se rolling update
7. RBAC: developers ko Secrets `get/list` permission nahi; sirf CI identity ko
```

## 9. Installation and configuration

- ConfigMaps/Secrets core API hain — kuch install nahi.
- Size limit: ek ConfigMap/Secret max **1 MiB** — badi files (ML models) ke liye volumes/blob storage.
- Encryption at rest: self-managed clusters mein `EncryptionConfiguration`; AKS mein data at rest platform-encrypted hai, aur "KMS etcd encryption" Key Vault keys ke saath additional option hai.
- Secrets Store CSI Driver: AKS add-on `azure-keyvault-secrets-provider` (`az aks enable-addons --addons azure-keyvault-secrets-provider`) — advanced chapter.
- Sealed Secrets / SOPS (Git mein encrypted secrets) — GitOps teams ke options (free, open source).

## 10. Practical commands and code

Ye commands ConfigMap apply karte, Secret CI-style banate, pod ke andar env verify karte aur base64 ka sach dikhate hain (Secret value decode karna kitna aasaan hai — isliye RBAC zaroori).

```bash
kubectl apply -f k8s/base/configmap.yaml
kubectl create secret generic ems-api-secrets -n ems-stg --from-literal=ConnectionStrings__EmsDb='Server=demo;Database=EmsDb' --dry-run=client -o yaml | kubectl apply -f -
kubectl get secret ems-api-secrets -n ems-stg -o jsonpath='{.data.ConnectionStrings__EmsDb}' | base64 -d; echo
kubectl exec deploy/ems-api -n ems-stg -- printenv ASPNETCORE_ENVIRONMENT
kubectl rollout restart deployment/ems-api -n ems-stg
```

## 11. Expected output

Cluster available nahi tha — output **simulated** hai:

```terminal
$ kubectl apply -f k8s/base/configmap.yaml
configmap/ems-api-config created
$ kubectl create secret generic ems-api-secrets -n ems-stg --from-literal=ConnectionStrings__EmsDb='Server=demo;Database=EmsDb' --dry-run=client -o yaml | kubectl apply -f -
secret/ems-api-secrets created
$ kubectl get secret ems-api-secrets -n ems-stg -o jsonpath='{.data.ConnectionStrings__EmsDb}' | base64 -d; echo
Server=demo;Database=EmsDb
$ kubectl exec deploy/ems-api -n ems-stg -- printenv ASPNETCORE_ENVIRONMENT
Staging
$ kubectl rollout restart deployment/ems-api -n ems-stg
deployment.apps/ems-api restarted
```

Checkov ka real result (EMS base manifests, recorded) — wahi CKV_K8S_35 finding jo is lesson ka "env vs files" point hai:

```terminal
#! recorded: checkov 3.4.14 on samples/ems-kubernetes/k8s/base (academy workspace), 12 Dec 2026
$ checkov -d k8s/base --framework kubernetes --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks|FAILED for"; echo "exit=${PIPESTATUS[0]}"
Passed checks: 91, Failed checks: 1, Skipped checks: 2
Check: CKV_K8S_35: "Prefer using secrets as files over secrets as environment variables"
	FAILED for resource: Deployment.ems-stg.ems-api
exit=1
```

Ye finding jaan-boojh ke open rakhi hai — advanced chapter mein Key Vault CSI mount ke saath fix hogi. Tab tak workflow `--soft-fail-on CKV_K8S_35` use karta hai (comment ke saath).

## 12. Common errors and solutions

```callout-mistake
Error: "CreateContainerConfigError" — pod start hi nahi hota
Kyun: Referenced ConfigMap/Secret ya uski key exist nahi karti (naam ka typo, galat namespace).
Solution: `kubectl describe pod <name>` Events mein missing naam dikhega; object banao ya `optional: true` (sirf jab sach mein optional ho).
```

```callout-mistake
Galti: ConfigMap update kiya, app abhi bhi purana config use kar rahi hai
Kyun: Env vars pod start pe hi inject hote hain.
Solution: `kubectl rollout restart`, ya Helm `checksum/config` annotation pattern.
```

```callout-mistake
Galti: `secret.yaml` real password ke saath Git mein push
Kyun: "Secret object hai to safe hai" — base64 encryption nahi hai.
Solution: Password turant rotate karo, Git history se hatao (git filter-repo) aur aage se CI/Key Vault; GitHub secret scanning + push protection on rakho.
```

## 13. Industry-level usage

- Non-secret config ConfigMaps/Helm values mein; secrets Key Vault/Vault/AWS Secrets Manager se CSI driver ya External Secrets Operator ke through.
- Passwordless: managed identity/workload identity + Entra auth for SQL, Storage, Service Bus — secrets hi khatam.
- GitOps teams Sealed Secrets ya SOPS se encrypted secrets Git mein rakhti hain.
- Audit: Secrets read events Kubernetes audit logs (AKS diagnostic settings) mein track.

## 14. Best practices

- Secrets kabhi Git mein plain nahi; example files mein placeholders.
- Secrets ko RBAC se lock karo — `list` permission bhi value dikha deti hai.
- Files > env vars for secrets (CKV_K8S_35); .NET `AddKeyPerFile`.
- Config change → automated rollout (checksum annotation).
- Passwordless auth jahan possible.
- Immutable ConfigMaps for large clusters/versioned config.

## 15. Beginner interview questions

### Q1. ConfigMap aur Secret mein farak?
ConfigMap non-sensitive config; Secret sensitive data, alag RBAC, tmpfs mounts aur optional encryption-at-rest ke saath.

### Q2. Kya Kubernetes Secret encrypted hota hai?
By default data base64 encoded hai; encryption-at-rest cluster config (ya managed provider) pe depend karta hai.

### Q3. ASP.NET Core mein nested config ko env var se kaise set karte hain?
Double underscore se: `Logging__LogLevel__Default`.

### Q4. ConfigMap badalne ke baad naya value app ko kaise milega?
Env vars ke liye pod restart (`rollout restart`); mounted files eventually update hoti hain.

## 16. Advanced interview questions

### Q1. Secrets ko env vars ke bajaye files se kyun dena better hai?
Env vars process environment mein rehte hain — child processes, crash dumps, debug endpoints ya logs mein leak ho sakte hain; files tmpfs pe hoti hain, permissions control hoti hain aur rotation support karti hain.

### Q2. Helm `checksum/config` pattern kaise kaam karta hai?
Pod template annotation mein rendered ConfigMap ka sha256; config badla to template badla, Deployment controller rolling update karta hai.

### Q3. Key Vault + AKS integration ke options compare karo.
Secrets Store CSI driver (AKS add-on, Key Vault se files mount, optional sync to K8s Secret), External Secrets Operator (Key Vault → K8s Secret sync, multi-provider), ya app seedha Key Vault SDK + workload identity se. Sabme identity workload identity honi chahiye.

## 17. Hands-on assignment

- [ ] EMS ConfigMap apply karo aur ek busybox/nginx pod mein `envFrom` se values print karo.
- [ ] Ek Secret banao aur `base64 -d` se dikhao ki koi bhi reader value padh sakta hai.
- [ ] ConfigMap ko volume ki tarah mount karo aur file update hone mein lagne wala time note karo.
- [ ] Checkov se k8s/base scan karo aur CKV_K8S_35 ka fix plan likho.

## 18. Revision notes

- ConfigMap = non-secret config; Secret = sensitive, base64 (encryption nahi).
- .NET: env vars `__` → `:`, env appsettings ko override karta hai.
- Env vars start pe inject — change ke baad restart; checksum annotation pattern.
- Secrets files > env (CKV_K8S_35); Git mein kabhi nahi.
- Production source of truth: Key Vault + workload identity (CSI driver).
- `CreateContainerConfigError` = missing ConfigMap/Secret/key.
