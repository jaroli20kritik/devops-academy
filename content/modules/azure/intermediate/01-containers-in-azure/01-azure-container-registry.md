---
slug: azure-container-registry
title: Azure Container Registry (ACR) — private images, ACR Tasks aur managed identity pull
module: azure
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [azure-sql-database, docker-build-and-push]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-intro
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-skus
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-authentication-managed-identity
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-tutorial-quick-task
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-roles
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure Container Registry (ACR)** = Azure ka private Docker / OCI image registry (`<name>.azurecr.io`). GitHub Actions module mein EMS image **GHCR** pe push ki thi; Azure services (Container Apps, App Service, AKS) ke saath ACR ka fayda: **managed identity se pull** (koi password nahi), same region (fast pulls, no egress surprise), Azure RBAC, private endpoints, aur **ACR Tasks** (cloud mein `docker build`).

SKUs (feature-wise; price pricing page pe):

| SKU | Kab | Highlights |
| --- | --- | --- |
| **Basic** | Dev / staging, learning | Sab core features, kam storage / throughput |
| **Standard** | Zyada tar production | Zyada storage / throughput |
| **Premium** | Enterprise | Geo-replication, private endpoints, zyada limits |

Azure free account ki 12-month free list mein ek Standard registry (100 GB) bhi listed hai (account page, Dec 2026).

## 2. Why do we need it?

- GHCR private image ko Azure se pull karne ke liye PAT / password store karna padta (deploy lesson ka common error).
- Images aur apps same Azure boundary mein — RBAC, audit, network policy ek jagah.
- Company policy: production images company ke Azure tenant mein hi.
- Laptop / CI pe Docker daemon na ho tab bhi `az acr build` cloud mein image bana deta hai.

## 3. What problem does it solve?

1. **Passwordless pulls** → managed identity + `AcrPull` role.
2. **Governance** → Entra RBAC, diagnostic logs, policies.
3. **Build anywhere** → ACR Tasks.
4. **Proximity / DR** → same region; Premium geo-replication.

## 4. Simple Hinglish explanation

**Naming:** registry name 5–50 chars, sirf letters + digits (dash nahi), **globally unique** (`acremsstgk3j2.azurecr.io`).

**Authentication options (best → worst):**

1. **Managed identity** (Container Apps / App Service / AKS) + `AcrPull` role — recommended.
2. **Entra identity** (developer `az acr login`, CI ka OIDC identity with `AcrPush`).
3. Repository-scoped tokens — specific repos ke liye.
4. **Admin user** (username / password) — **disable rakho** (shared credential, rotate mushkil).

**Built-in roles:** `AcrPull` (sirf pull), `AcrPush` (push + pull), `AcrDelete`; Owner / Contributor bhi push kar sakte hain (zyada power) — CI ko sirf `AcrPush`.

**Images aane ke raaste:**

- CI: `az acr login -n <reg>` → `docker push`.
- `az acr build -r <reg> -t ems-api:sha-xxx -f src/Ems.Api/Dockerfile .` — source upload, ACR mein build.
- `az acr import` — GHCR / Docker Hub se image copy (registry-to-registry).

**Housekeeping:** untagged manifests / purane tags storage khaate hain — `acr purge` (ACR Tasks) scheduled ya retention policy (Premium).

## 5. Normal-life example

```analogy
Company ka apna godown (bahar ka public godown nahi)   → ACR (private registry)
Godown ka gate-pass sirf company ke trucks ko         → Managed identity + AcrPull
Har staff ko ek hi master chaabi                       → Admin user (avoid)
Godown ke andar hi packing machine                     → ACR Tasks (cloud build)
Doosre shehar mein branch godown                       → Geo-replication (Premium)
```

Farak: godown ki chaabi kho jaaye to lock badalna padta hai; managed identity ka koi secret hi nahi jo kho sake.

## 6. Software development example

EMS registry module (`infra/modules/registry.bicep`):

```bicep
@minLength(5)
@maxLength(50)
param name string

resource acr 'Microsoft.ContainerRegistry/registries@2025-11-01' = {
  name: name
  location: location
  tags: tags
  sku: { name: 'Basic' }
  properties: {
    adminUserEnabled: false
  }
}

output loginServer string = acr.properties.loginServer
```

Container App ki identity ko sirf **is registry** pe `AcrPull` (`infra/modules/containerapp.bicep`):

```bicep
resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, identity.id, 'acrpull')
  scope: acr
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')
  }
}
```

GitHub Actions se push (OIDC identity ko `AcrPush`):

```yaml
      - uses: azure/login@v3
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Build in ACR
        env:
          ACR: ${{ vars.ACR_NAME }}
          TAG: sha-${{ github.sha }}
        run: az acr build -r "$ACR" -t "ems-api:$TAG" -f src/Ems.Api/Dockerfile .
```

## 7. Architecture diagram

```mermaid
flowchart LR
    GH["GitHub Actions (OIDC, role AcrPush)"] -->|"az acr build / docker push"| ACR[("ACR acremsstg… (Basic, admin user off)")]
    GHCR[("ghcr.io/ravi-dev/ems-api")] -->|"az acr import"| ACR
    CA["Container App ems-stg-api"] -->|"user-assigned identity, AcrPull (scope: ACR)"| ACR
    Dev["Developer (az acr login, Entra)"] --> ACR
    ACR --> Logs["Diagnostic logs → Log Analytics"]
```

Push sirf CI identity; pull sirf app identity; dono passwordless.

## 8. Step-by-step working process

```visual-steps
1. Bicep / CLI se ACR (Basic) banao, adminUserEnabled false
2. CI ki Entra app / identity ko registry scope pe AcrPush
3. Workflow: azure/login (OIDC) → `az acr build` ya `az acr login` + docker push
4. App identity (user-assigned) ko registry scope pe AcrPull
5. Container App / App Service mein registry `identity` ke saath configure
6. `az acr repository show-tags -n <reg> --repository ems-api -o table` se verify
7. Scheduled `acr purge` task purane untagged / old tags ke liye
8. Prod: Standard / Premium, private endpoint (Premium) agar network-isolated
```

**Tags vs digests ACR mein:** tag (`ems-api:sha-3f9c2e1`) ek pointer hai jo doosri image pe move ho sakta hai (koi `docker push` same tag pe kare to). Digest (`ems-api@sha256:...`) content ka hash — kabhi nahi badalta. Production deploy mein digest ya kabhi-na-badalne wale tags use karo, aur ACR mein tag "lock" (write-enabled false) feature se important tags ko overwrite hone se bachao: `az acr repository update -n <reg> --image ems-api:1.4.0 --write-enabled false`.

**Repository naming:** `ems-api`, `ems-web`, `ems-jobs/payroll` — team / app prefix se. Ek hi registry kai apps share kar sakti hai; tab permissions repository level pe (jahan supported) ya alag registries soch ke.

**Network:** default public endpoint (auth zaroori). Premium mein private endpoint + public access disable — tab CI ko network access chahiye (self-hosted runner / VNet), warna push fail.

## 9. Installation and configuration

- CLI commands: `az acr create`, `az acr login`, `az acr build`, `az acr import`, `az acr repository list`.
- `az acr login` ko local Docker daemon chahiye; `az acr build` ko nahi (source upload hota hai).
- Role assignment propagate hone mein kuch minute lag sakte hain — pehla pull fail ho to retry.
- Image scanning: Microsoft Defender for Containers (paid plan) ACR images scan karta hai; ya CI mein Trivy (free).

## 10. Practical commands and code

Registry module ka ARM output aur `az acr build` ke arguments (Azure ke bina):

```terminal
$ bicep build modules/registry.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;r=R[0];print(r['type'], r['apiVersion'], r['sku'], r['properties']); print('params:', {k:{x:v[x] for x in v if x!='metadata'} for k,v in t['parameters'].items() if k=='name'})"
$ az acr build --help 2>/dev/null | grep -E "^\s+--(image|registry|file) "
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 + Azure CLI 2.94.1 (help only, no login), course workspace, 12 Dec 2026
$ bicep build modules/registry.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;r=R[0];print(r['type'], r['apiVersion'], r['sku'], r['properties']); print('params:', {k:{x:v[x] for x in v if x!='metadata'} for k,v in t['parameters'].items() if k=='name'})"
Microsoft.ContainerRegistry/registries 2025-11-01 {'name': 'Basic'} {'adminUserEnabled': False}
params: {'name': {'type': 'string', 'minLength': 5, 'maxLength': 50}}
$ az acr build --help 2>/dev/null | grep -E "^\s+--(image|registry|file) "
    --registry -r [Required] : The name of the container registry. It should be specified in lower
    --file -f                : The relative path of the the docker file to the source code root
    --image -t               : The name and tag of the image using the format: '-t repo/image:tag'.
```

Bicep decorators (`@minLength`, `@maxLength`) ARM parameter constraints ban gaye — galat length ka naam deploy se pehle hi reject. Admin user off.

ACR build ka output (SIMULATED):

```terminal
$ az acr build -r acremsstgk3j2 -t ems-api:sha-3f9c2e1 -f src/Ems.Api/Dockerfile .
Packing source code into tar to upload...
Queued a build with ID: ca1
...
Successfully pushed image: acremsstgk3j2.azurecr.io/ems-api:sha-3f9c2e1
Run ID: ca1 was successful after 2m11s
```

## 12. Common errors and solutions

```callout-mistake
Error: Container App revision fail — "unauthorized: authentication required" image pull pe
Kyun: Identity ko AcrPull nahi, galat scope, ya role propagate nahi hua.
Solution: Registry scope pe AcrPull, app config mein registry ke saath wahi identity; kuch minute baad retry.
```

```callout-mistake
Galti: Admin user enable karke password GitHub secret mein
Kyun: Shared, long-lived credential; push + pull dono power.
Solution: Admin off; CI = OIDC + AcrPush; app = managed identity + AcrPull.
```

```callout-mistake
Error: "Cannot connect to the Docker daemon" `az acr login` pe
Kyun: `az acr login` local Docker use karta hai.
Solution: Docker start karo, ya `az acr build` (cloud build), ya `az acr login --expose-token`.
```

```callout-mistake
Galti: Har CI run nayi image push, purani kabhi delete nahi — Basic registry ki storage limit cross
Kyun: Untagged manifests aur hazaaron `sha-*` tags jama.
Solution: Scheduled `acr purge` task (jaise 30 din se purane, last 10 tags rakho), deploy wale tags lock.
```

## 13. Industry-level usage

- Platform team ek shared ACR (Premium, geo-replicated) — repos per team, RBAC per repository (jahan supported).
- Promotion: staging registry → prod registry `az acr import` (same digest) — build once.
- Image signing / scanning gates prod pe.
- Private endpoints + "public network access disabled" regulated environments mein.

## 14. Best practices

- Admin user disabled.
- Least privilege: CI AcrPush, apps AcrPull, registry scope pe.
- Immutable tags (sha / semver), `latest` deploy mein nahi.
- Purge / retention policy.
- Same region as compute.
- Scanning (Defender / Trivy) before deploy.

## 15. Beginner interview questions

### Q1. ACR kya hai?
Azure ka private container image registry.

### Q2. App ko ACR se password ke bina image kaise milti hai?
Managed identity + AcrPull role.

### Q3. `az acr build` kya karta hai?
Source upload karke ACR mein hi image build aur push (ACR Tasks).

### Q4. ACR naming rules?
5–50 chars, letters + digits only, globally unique.

## 16. Advanced interview questions

### Q1. GHCR vs ACR — Azure-hosted EMS ke liye trade-offs?
GHCR: GitHub ke saath tight, public images free; Azure se private pull ke liye credentials. ACR: managed identity pulls, Azure RBAC / network controls, same-region performance, Premium DR — Azure-centric prod ke liye better.

### Q2. Role assignment scope registry vs resource group kyun?
Least privilege: RG scope pe AcrPull RG ki saari registries pe access de deta; registry scope sirf ek.

### Q3. Multi-region DR ke liye registry design?
Premium geo-replication (ek registry, kai regional replicas, local pulls), ya alag registries + import pipeline; DNS / endpoint changes nahi chahiye geo-replication mein.

## 17. Hands-on assignment

- [ ] `registry.bicep` build karke ARM padho
- [ ] (Account ho to) ACR Basic banao, `az acr build` se EMS image build
- [ ] GHCR wali image `az acr import` se laao
- [ ] User-assigned identity banao, registry scope pe AcrPull
- [ ] `az acr repository show-tags` se tags list

## 18. Revision notes

- ACR = private registry `<name>.azurecr.io`; SKUs Basic / Standard / Premium
- Admin user off; managed identity + AcrPull; CI AcrPush (OIDC)
- `az acr build` (no local Docker), `az acr import`, `acr purge`
- Role scope = registry
- Premium: geo-replication, private endpoints
