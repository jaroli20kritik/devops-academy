---
slug: ems-environment-with-bicep
title: EMS ka poora Azure environment Bicep se — modules, params aur GitHub Actions
module: azure
difficulty: intermediate
order: 2
estimatedMinutes: 60
prerequisites: [bicep-fundamentals, cd-to-azure-with-oidc]
projectStep: 12
officialDocs:
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/modules
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/parameter-files
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-github-actions
  - https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles
lastVerified: 2026-12-12
---

## 1. What is it?

**EMS project step 12**: EMS ka Azure environment — **ek command** se, staging aur production dono ke liye same code. Files (`samples/ems-azure/`):

| File | Kya banata hai |
| --- | --- |
| `infra/main.bicep` | Orchestrator: naming, tags, modules jodna, outputs |
| `infra/modules/monitoring.bicep` | Log Analytics workspace + Application Insights (workspace-based) |
| `infra/modules/registry.bicep` | ACR (Basic, admin user off) |
| `infra/modules/keyvault.bicep` | Key Vault (RBAC, soft delete, purge protection, audit logs) |
| `infra/modules/sql.bicep` | Azure SQL server (Entra-only) + free-offer serverless DB |
| `infra/modules/containerapp.bicep` | User-assigned identity, AcrPull + Key Vault Secrets User roles, Container Apps environment + EMS API |
| `infra/stg.bicepparam` | Staging values |
| `.github/workflows/infra.yml` | PR: lint + build + what-if; main: deploy staging (OIDC) |

Status: `bicep lint` / `bicep build` / `build-params` aur actionlint **asli chalaye** (neeche recorded); Azure pe deploy **nahi** kiya (subscription nahi).

## 2. Why do we need it?

- Pichle lessons mein har service alag seekhi; asli project mein inka **wiring** (identity → roles → app settings) sabse zyada galti wala hissa hai.
- Staging aur prod drift hone se "staging pe chal raha tha" bugs.
- Naya developer / naya region / DR: environment code se ban jaana chahiye.
- Security reviewers ko ek jagah dikhna chahiye: kaunsi identity ko kya permission.

## 3. What problem does it solve?

1. **One source of truth** for infra.
2. **Consistent naming / tags** (main.bicep vars).
3. **Least-privilege wiring** in code (role assignments scope pe).
4. **Automated, reviewed changes** via GitHub Actions + what-if.

## 4. Simple Hinglish explanation

**main.bicep ka design:**

- `targetScope = 'resourceGroup'` — RG pehle se (platform team / script), template uske andar.
- `@allowed(['stg','prod']) param environmentName` — galat env naam compile / deploy pe reject.
- `uniqueString(resourceGroup().id)` — deterministic suffix (same RG → same suffix), globally-unique names (ACR, Key Vault, SQL) ke liye.
- `take('kv-${prefix}-${uniq}', 24)` — Key Vault ki 24-char limit.
- Tags var ek jagah — har module ko pass.
- Modules ke outputs doosre modules ke inputs (monitoring → keyvault diagnostics, registry → containerapp).

**Identity wiring (containerapp module):**

1. User-assigned managed identity `ems-stg-api-id`.
2. `AcrPull` — scope: registry.
3. `Key Vault Secrets User` — scope: vault (secrets padh sake, manage nahi).
4. SQL: identity ka contained user DB ke andar (T-SQL — Bicep se nahi hota; deploy ke baad script, SQL lesson).
5. App env: `AZURE_CLIENT_ID` (taaki `DefaultAzureCredential` sahi identity chune), `ConnectionStrings__Default` with `Active Directory Managed Identity`.

**Params file (`.bicepparam`)**: `using 'main.bicep'` + values; type-checked against template. Prod ke liye `prod.bicepparam` (alag image tag, alag admin group).

## 5. Normal-life example

```analogy
Builder ka standard flat design (2BHK)            → main.bicep + modules
Har floor ka alag paint colour / owner            → stg.bicepparam / prod.bicepparam
Electrician, plumber, carpenter ke kaam ki list   → Modules (sql, keyvault, containerapp)
Har flat ki chaabi sirf us flat ka                → Role assignments scope pe
Sale deed register office mein                    → Deployment history + Git
```

Farak: builder har flat dobara banata hai; Bicep dobara chalane pe sirf jo badla wahi badalta hai.

## 6. Software development example

`main.bicep` ka core (short):

```bicep
targetScope = 'resourceGroup'

@allowed([ 'stg', 'prod' ])
param environmentName string
param location string = resourceGroup().location
param imageTag string
param sqlAdminGroupObjectId string

var prefix = 'ems-${environmentName}'
var uniq = uniqueString(resourceGroup().id)
var tags = { app: 'ems', env: environmentName, owner: 'ems-team', costCenter: 'hr-it' }

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: { location: location, prefix: prefix, tags: tags }
}

module api 'modules/containerapp.bicep' = {
  name: 'api'
  params: {
    location: location
    prefix: prefix
    tags: tags
    logAnalyticsId: monitoring.outputs.logAnalyticsId
    acrLoginServer: registry.outputs.loginServer
    imageTag: imageTag
    // ...
  }
}

output apiUrl string = 'https://${api.outputs.fqdn}'
```

`stg.bicepparam`:

```bicep
using 'main.bicep'

param environmentName = 'stg'
param imageTag = 'sha-3f9c2e1'
param sqlAdminGroupObjectId = '00000000-0000-0000-0000-000000000000' // apne Entra group ka object id
```

Deploy (Azure pe, workflow yahi karta hai):

```bash
az deployment group what-if -g rg-ems-stg -f infra/main.bicep -p infra/stg.bicepparam
az deployment group create -g rg-ems-stg -n ems-stg-42 -f infra/main.bicep -p infra/stg.bicepparam \
  --query properties.outputs -o json
```

## 7. Architecture diagram

```mermaid
flowchart TB
    M["main.bicep (naming, tags)"] --> MON["monitoring: Log Analytics + App Insights"]
    M --> REG["registry: ACR"]
    M --> KV["keyvault: RBAC, purge protection"]
    M --> SQL["sql: Entra-only server + free DB"]
    M --> API["containerapp: identity + env + app"]
    MON -->|"logAnalyticsId"| KV
    MON -->|"logs, connection string"| API
    REG -->|"loginServer"| API
    SQL -->|"server FQDN, db name"| API
    KV -->|"vault URI"| API
    API -->|"AcrPull (scope ACR)"| REG
    API -->|"Secrets User (scope KV)"| KV
```

Modules outputs ke through jude hain; role assignments resource scope pe.

## 8. Step-by-step working process

```visual-steps
1. Platform / script: `rg-ems-stg` RG, Entra group `ems-sql-admins`, GitHub OIDC app registration (federated credential: environment staging) with Contributor + User Access Administrator (ya RBAC Administrator, constrained) on RG
2. `stg.bicepparam` mein admin group object id, image tag
3. Local: `bicep lint` + `bicep build` + `bicep build-params`
4. PR kholo: infra.yml → validate + what-if output review
5. Merge: deploy job (environment staging) → outputs: apiUrl, acrLoginServer
6. Post-deploy script: SQL contained user for identity (T-SQL as Entra admin)
7. App image push to ACR (EMS step 9 ka ACR version), Container App update
8. `prod.bicepparam` + prod RG + approval wala environment
```

**Post-deploy SQL script (identity ko DB access)** — Bicep ARM resources banata hai, lekin database ke andar ke users T-SQL se bante hain. Deploy job ke baad ek step jo SQL Entra admin group ke member identity se chale:

```sql
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'ems-stg-api-id')
BEGIN
  CREATE USER [ems-stg-api-id] FROM EXTERNAL PROVIDER;
  ALTER ROLE db_datareader ADD MEMBER [ems-stg-api-id];
  ALTER ROLE db_datawriter ADD MEMBER [ems-stg-api-id];
END
```

`IF NOT EXISTS` se script idempotent — har deploy pe chala sakte ho. Isse `sqlcmd` (go-sqlcmd, `--authentication-method ActiveDirectoryDefault`) se pipeline mein run karo.

**Prod mein kya alag hoga (prod.bicepparam / params):** Container Apps `minReplicas ≥ 1` (cold start nahi), SQL provisioned ya bada serverless (free offer nahi), ACR Standard, Key Vault aur SQL pe private endpoints + `publicNetworkAccess: 'Disabled'`, zone redundancy jahan region support kare, Log Analytics retention compliance ke hisaab se. Ye sab params / conditions se — template fork nahi.

## 9. Installation and configuration

- GitHub variables: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `EMS_RG_STG`; environments `staging-plan` (what-if, Reader + what-if permissions) aur `staging` (deploy).
- Deploy identity ko role assignments banane ke liye `Microsoft.Authorization/roleAssignments/write` chahiye — Owner (zyada) ki jagah Contributor + "Role Based Access Control Administrator" with conditions (sirf specific roles assign kar sake).
- What-if PR pe sirf same-repo PRs (forks ko OIDC / secrets nahi).
- Costs: is environment ke resources free grants (SQL free offer, Container Apps scale-to-zero) ke kaafi andar reh sakte hain; ACR Basic aur Log Analytics ingestion chhote paid items (pricing calculator).

## 10. Practical commands and code

Poore environment ka lint, ARM build aur params build:

```terminal
$ bicep lint main.bicep 2>&1 | grep -v agent-proxy; echo "lint exit: ${PIPESTATUS[0]}"
$ bicep build-params stg.bicepparam --stdout | python3 -c "import json,sys;d=json.load(sys.stdin);p=json.loads(d['parametersJson'])['parameters'];print({k:v['value'] for k,v in p.items()})"
$ actionlint -no-color .github/workflows/infra.yml; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 on samples/ems-azure/infra after API-version fixes (course workspace), 12 Dec 2026
$ bicep lint main.bicep 2>&1 | grep -v agent-proxy; echo "lint exit: ${PIPESTATUS[0]}"
lint exit: 0
$ bicep build main.bicep --outfile /tmp/ems-main.json && python3 -c "import json;t=json.load(open('/tmp/ems-main.json'));print('resources (top-level):', [r['name'] for r in t['resources'].values()] if isinstance(t['resources'],dict) else [r['name'] for r in t['resources']]); print('outputs:', list(t['outputs']))"
resources (top-level): ['monitoring', 'registry', 'keyvault', 'sql', 'api']
outputs: ['apiUrl', 'acrLoginServer', 'apiIdentityPrincipalId']
$ bicep build-params stg.bicepparam --stdout | python3 -c "import json,sys;d=json.load(sys.stdin);p=json.loads(d['parametersJson'])['parameters'];print({k:v['value'] for k,v in p.items()})"
{'environmentName': 'stg', 'imageTag': 'sha-3f9c2e1', 'sqlAdminGroupObjectId': '00000000-0000-0000-0000-000000000000'}
```

```terminal
#! recorded: actionlint 1.7.12 in a git repo copy of samples/ems-azure (course workspace), 12 Dec 2026
$ actionlint -no-color .github/workflows/infra.yml; echo "exit: $?"
exit: 0
```

Template clean, paanch modules (top-level deployments), teen outputs; params file template ke against valid. Azure pe what-if (SIMULATED):

```terminal
$ az deployment group what-if -g rg-ems-stg -f infra/main.bicep -p infra/stg.bicepparam --result-format ResourceIdOnly
Resource and property changes are indicated with these symbols:
  + Create
The deployment will update the following scope:
Scope: /subscriptions/<sub>/resourceGroups/rg-ems-stg
  + Microsoft.App/containerApps/ems-stg-api
  + Microsoft.KeyVault/vaults/kv-ems-stg-<suffix>
  + Microsoft.Sql/servers/sql-ems-stg-<suffix>
  ...
Resource changes: 14 to create.
```

## 12. Common errors and solutions

```callout-mistake
Error: "AuthorizationFailed ... Microsoft.Authorization/roleAssignments/write"
Kyun: Deploy identity ke paas sirf Contributor; role assignments nahi bana sakta.
Solution: RBAC Administrator (constrained to AcrPull / Key Vault Secrets User) ya platform team pre-creates roles.
```

```callout-mistake
Error: "RoleAssignmentExists" ya PrincipalNotFound (naya identity)
Kyun: Same assignment alag naam se pehle bana; ya identity abhi Entra mein replicate nahi hui.
Solution: `guid(scope, principal, role)` deterministic names; `principalType: 'ServicePrincipal'` set (replication delay ka issue kam).
```

```callout-mistake
Galti: Container App pehla deploy fail — image ACR mein abhi tha hi nahi
Kyun: Infra aur app ka chicken-egg.
Solution: Pehle infra (placeholder / public sample image ya pehle ACR + build), phir app image update; ya infra pipeline image tag ke saath app pipeline ke baad.
```

## 13. Industry-level usage

- "Environment per PR" (ephemeral RG) — Bicep + workflow, PR close pe RG delete.
- Platform team landing zone (networking, policies) + app team app-level Bicep (yeh lesson) — split ownership.
- Azure Developer CLI (`azd`) templates isi pattern pe (infra/ + app) — quick start ke liye.
- Deployment stacks se managed cleanup aur deny settings.

## 14. Best practices

- Ek template, kai params files; env-specific logic minimal.
- Deterministic names + tags var.
- Role assignments least privilege, resource scope, deterministic `guid()`.
- Secrets nahi — managed identity + Entra auth.
- PR pe what-if, prod pe approval (GitHub environments).
- Outputs sirf non-secret values.

## 15. Beginner interview questions

### Q1. `.bicepparam` file kya hai?
Template ke liye parameter values, type-checked (`using 'main.bicep'`).

### Q2. `uniqueString(resourceGroup().id)` kyun?
Same RG ke liye stable, globally-unique-friendly suffix.

### Q3. Modules ka fayda?
Reuse, chhoti focused files, outputs ke through wiring.

### Q4. Infra workflow PR pe kya karta hai?
Lint + build + what-if (deploy nahi).

## 16. Advanced interview questions

### Q1. Deploy identity ko role assignment banane ki ijazat safely kaise doge?
Role Based Access Control Administrator role with conditions (sirf allowed role definitions aur principal types), RG scope pe; Owner avoid. Ya roles platform pipeline mein, app pipeline sirf resources.

### Q2. Staging aur prod mein alag cheezein (SKU, min replicas) kaise handle karoge bina template fork kiye?
Params (sku, minReplicas, zoneRedundant) ya env-keyed object var (`var config = { stg: {...}, prod: {...} }[environmentName]`), defaults stg-friendly; prod.bicepparam explicit.

### Q3. Infra aur app deploy ko kaise order karoge?
Infra pipeline (rare, reviewed) → outputs (ACR, app name) variables / environment mein; app pipeline (frequent) sirf image update (`az containerapp update`). Image tag ko infra se decouple rakho warna har app deploy pe infra what-if.

## 17. Hands-on assignment

- [ ] `samples/ems-azure/infra` ko lint / build / build-params karo
- [ ] `prod.bicepparam` likho (alag image tag + admin group)
- [ ] `infra.yml` ko apni repo pe add karo, PR pe what-if dekho (account ho to)
- [ ] Deploy ke baad SQL contained user script likho
- [ ] Role assignments ki list banake security review karo

## 18. Revision notes

- EMS step 12: main.bicep + 5 modules + stg.bicepparam + infra.yml
- Naming: prefix + uniqueString; KV ≤ 24 chars via take()
- Identity wiring: user-assigned MI → AcrPull (ACR), Secrets User (KV), SQL contained user (T-SQL)
- PR: lint / build / what-if; main: deploy (OIDC, environment)
- Recorded: lint 0, 5 modules, 3 outputs, params valid, actionlint 0
- Deploy identity needs roleAssignments/write (constrained)
