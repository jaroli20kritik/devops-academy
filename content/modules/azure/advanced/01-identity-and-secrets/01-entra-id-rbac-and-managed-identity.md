---
slug: entra-id-rbac-and-managed-identity
title: Entra ID, Azure RBAC aur managed identity — passwordless EMS
module: azure
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [ems-environment-with-bicep]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/entra/fundamentals/whatis
  - https://learn.microsoft.com/en-us/azure/role-based-access-control/overview
  - https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles
  - https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview
  - https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/credential-chains
lastVerified: 2026-12-12
---

## 1. What is it?

Azure security ka core sawaal: **kaun** (identity) **kya** (action) **kahan** (scope) kar sakta hai.

- **Microsoft Entra ID** (pehle Azure Active Directory) — identities: users, groups, **service principals** (apps), **managed identities**.
- **Azure RBAC** — role assignment = **security principal + role definition + scope**. Scope hierarchy: management group → subscription → resource group → resource (neeche inherit hota hai).
- **Managed identity** — Azure resource (Container App, App Service, VM, Function) ki apni Entra identity jiska **secret Azure khud manage** karta hai; code token maangta hai, password kabhi nahi dekhta.
  - **System-assigned** — resource ke saath bani / hati, 1:1.
  - **User-assigned** — alag resource; kai apps share kar sakti hain; Bicep mein role assignments app se pehle ban sakte hain (EMS yahi use karta hai).

Do layers ke permissions alag hain: **control plane** (resource manage karna — "Key Vault banao / delete karo") aur **data plane** (resource ke andar ka data — "secret padho", "image pull karo", "SQL query"). Roles bhi alag: `Contributor` vault delete kar sakta hai lekin (RBAC vault mein) secrets padh nahi sakta; `Key Vault Secrets User` secrets padh sakta hai lekin vault manage nahi.

## 2. Why do we need it?

- web.config / appsettings mein passwords — leaks, rotation pain, audit nightmares.
- "Sabko Owner de do, kaam jaldi hoga" — ek compromised account poori subscription.
- CI ke service principal secret expire → raat 2 baje deploy fail (GitHub Actions module ka OIDC isi ka hal).
- Auditors poochte hain: "kis identity ke paas production DB access hai?"

## 3. What problem does it solve?

1. **No secrets in code / config** → managed identity + Entra tokens.
2. **Least privilege** → narrow roles, narrow scopes.
3. **Central access management** → groups, access reviews, PIM (Privileged Identity Management, Entra ID P2).
4. **Auditability** → sign-in logs, activity logs, role assignment history.

## 4. Simple Hinglish explanation

**Common built-in roles:**

| Role | Kya kar sakta hai |
| --- | --- |
| Owner | Sab kuch + role assignments (bahut powerful) |
| Contributor | Resources manage, lekin access (roles) assign nahi |
| Reader | Sirf dekhna |
| AcrPull / AcrPush | Registry data plane |
| Key Vault Secrets User / Secrets Officer | Secrets padhna / manage (RBAC vaults) |
| Role Based Access Control Administrator | Role assignments manage (conditions laga sakte ho) |

**Code mein managed identity — `DefaultAzureCredential`** (Azure.Identity library): ek "credential chain" jo environment ke hisaab se sahi tareeka dhoondhti hai — local pe Visual Studio / `az login` account, Azure pe managed identity. User-assigned identity ho to `AZURE_CLIENT_ID` env var se batao kaunsi. Production mein Microsoft docs specific credential (`ManagedIdentityCredential`) ya chain ko narrow karne ki salah bhi dete hain (startup fast aur predictable).

**Human access:** individuals ko seedha roles nahi — **groups** ko roles, logon ko groups mein. Prod pe standing access ki jagah PIM se just-in-time elevation (licence chahiye).

## 5. Normal-life example

```analogy
Company ka employee ID card                            → Entra identity
Card pe access levels: lobby, server room, finance      → RBAC roles
Kaunsi building / floor                                 → Scope (subscription / RG / resource)
Delivery robot jiska card company khud issue / renew    → Managed identity
Building manager jo naye cards bana sakta hai           → Owner / RBAC Administrator
"Server room access sirf 2 ghante ke liye"              → PIM just-in-time
```

Farak: ID card kho sakta hai; managed identity ka koi card / password tumhare paas hota hi nahi — token har baar Azure se maanga jaata hai aur short-lived hota hai.

## 6. Software development example

EMS API (`Program.cs`) — ek hi credential se Key Vault aur SQL:

```csharp
using Azure.Identity;

var builder = WebApplication.CreateBuilder(args);

// Local: VS / az login account; Azure: user-assigned managed identity (AZURE_CLIENT_ID env se)
var credential = new DefaultAzureCredential();

var kvUri = builder.Configuration["KeyVault:Uri"];
if (!string.IsNullOrEmpty(kvUri))
{
    builder.Configuration.AddAzureKeyVault(new Uri(kvUri), credential);
}

// SQL: connection string mein "Authentication=Active Directory Managed Identity" — password nahi
builder.Services.AddDbContext<EmsDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("Default")));
```

NuGet: `Azure.Identity`, `Azure.Extensions.AspNetCore.Configuration.Secrets`, `Microsoft.Data.SqlClient` (EF Core SQL Server provider ke saath aata hai).

Bicep mein role assignments (`infra/modules/containerapp.bicep`) — scope = specific resource:

```bicep
resource kvSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, identity.id, 'kvsecretsuser')
  scope: kv
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')
  }
}
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant App as EMS API (Container App)
    participant IMDS as Managed identity endpoint (platform)
    participant Entra as Microsoft Entra ID
    participant KV as Key Vault (RBAC)
    participant SQL as Azure SQL (Entra-only)
    App->>IMDS: token maango (client id = ems-stg-api-id)
    IMDS->>Entra: identity ke liye token
    Entra-->>App: access token (vault.azure.net audience)
    App->>KV: GET secret (Bearer token)
    KV->>KV: RBAC: Secrets User on this vault? haan
    KV-->>App: secret value
    App->>SQL: connect (token, database.windows.net audience)
    SQL-->>App: OK (contained user + db roles)
```

Har resource apne audience ka token maangta hai; RBAC (ya SQL ke DB roles) decide karte hain allowed hai ya nahi.

## 8. Step-by-step working process

```visual-steps
1. Entra groups: ems-devs (stg Contributor), ems-ops (prod Reader + PIM elevation), ems-sql-admins
2. User-assigned identity `ems-stg-api-id` (Bicep)
3. Role assignments resource scope pe: AcrPull (ACR), Key Vault Secrets User (KV)
4. SQL contained user + db_datareader / db_datawriter
5. App env: AZURE_CLIENT_ID = identity client id; code mein DefaultAzureCredential
6. Local dev: `az login` / Visual Studio account ko stg Key Vault pe Secrets User (dev group)
7. `az role assignment list --assignee <principalId> --all -o table` se review
8. Quarterly access review; unused assignments hatao
```

**Deny assignments aur conditions:** RBAC "allow" model hai — permissions jud-te hain. Kuch scenarios (deployment stacks, managed apps) mein **deny assignments** platform lagata hai. Role assignments pe **conditions** (ABAC) bhi lag sakti hain — jaise RBAC Administrator sirf `AcrPull` aur `Key Vault Secrets User` assign kar sake. EMS deploy identity ke liye yahi pattern (Bicep lesson).

## 9. Installation and configuration

- Entra ID Free tier mein users / groups / app registrations; PIM, access reviews, conditional access advanced features **Entra ID P1 / P2** (paid licences).
- Role assignments ke liye tumhe Owner / User Access Administrator / RBAC Administrator chahiye.
- Propagation: naya role assignment kuch minute le sakta hai — first call 403 ho to wait / retry.
- Custom roles possible (minimum actions), lekin built-in pehle try karo.

## 10. Practical commands and code

Bicep se bani role assignments ko ARM mein check karna — scope aur role IDs:

```terminal
$ bicep build modules/containerapp.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;[print(r['type'].split('/')[-1], '| scope:', r.get('scope'), '| role:', r['properties']['roleDefinitionId'].split(\"'\")[-2], '| principalType:', r['properties']['principalType']) for r in R if r['type']=='Microsoft.Authorization/roleAssignments']"
```

Azure pe review (login ke baad):

```bash
az role assignment list --assignee <principal-id> --all --query "[].{role:roleDefinitionName, scope:scope}" -o table
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 build of modules/containerapp.bicep (course workspace), 12 Dec 2026
$ bicep build modules/containerapp.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;[print(r['type'].split('/')[-1], '| scope:', r.get('scope'), '| role:', r['properties']['roleDefinitionId'].split(\"'\")[-2], '| principalType:', r['properties']['principalType']) for r in R if r['type']=='Microsoft.Authorization/roleAssignments']"
roleAssignments | scope: [resourceId('Microsoft.ContainerRegistry/registries', parameters('acrName'))] | role: 7f951dda-4ed3-4680-a7ca-43fe172d538d | principalType: ServicePrincipal
roleAssignments | scope: [resourceId('Microsoft.KeyVault/vaults', parameters('keyVaultName'))] | role: 4633458b-17de-408a-b874-0445c86b69e6 | principalType: ServicePrincipal
```

Do assignments, dono **resource scope** pe (RG / subscription nahi): `7f951dda-...` = AcrPull, `4633458b-...` = Key Vault Secrets User (built-in role IDs har tenant mein same). Pehle draft mein AcrPull `resourceGroup()` scope pe tha — review mein narrow kiya.

Azure pe list (SIMULATED):

```terminal
$ az role assignment list --assignee <principal-id> --all --query "[].{role:roleDefinitionName, scope:scope}" -o table
Role                       Scope
-------------------------  ---------------------------------------------------------------------------
AcrPull                    /subscriptions/<sub>/resourceGroups/rg-ems-stg/providers/Microsoft.ContainerRegistry/registries/acremsstg...
Key Vault Secrets User     /subscriptions/<sub>/resourceGroups/rg-ems-stg/providers/Microsoft.KeyVault/vaults/kv-ems-stg-...
```

## 12. Common errors and solutions

```callout-mistake
Error: 403 "Caller is not authorized to perform action ... Microsoft.KeyVault/vaults/secrets/getSecret/action"
Kyun: Identity ke paas data-plane role nahi (Contributor kaafi nahi), ya propagation pending.
Solution: Key Vault Secrets User vault scope pe; 5–10 min wait.
```

```callout-mistake
Error: DefaultAzureCredential "ManagedIdentityCredential authentication unavailable" / galat identity
Kyun: User-assigned identity ke saath AZURE_CLIENT_ID nahi diya; ya local pe az login nahi.
Solution: AZURE_CLIENT_ID env; local `az login` ya VS account; error message ke chain details padho.
```

```callout-mistake
Galti: CI service principal ko subscription Owner
Kyun: Compromise = poora subscription.
Solution: RG scope, Contributor + constrained RBAC Administrator; OIDC federated credentials.
```

## 13. Industry-level usage

- Zero-secret architectures: managed identities everywhere, Key Vault sirf third-party secrets ke liye.
- PIM se admin roles just-in-time, approval + MFA.
- Conditional Access (Entra P1): MFA, compliant device, location rules for portal / CLI.
- Workload identity federation (OIDC) for GitHub / external CI — no client secrets.

## 14. Best practices

- Managed identity > service principal secret > anything else.
- Roles groups ko, individuals ko nahi.
- Narrowest scope, narrowest role (data-plane roles separately).
- User-assigned identity jab kai resources / pre-provisioned roles chahiye.
- Regular access reviews; unused identities delete.
- `DefaultAzureCredential` dev mein; prod mein predictable credential config.

## 15. Beginner interview questions

### Q1. Managed identity kya hai?
Azure resource ki Entra identity jiska secret Azure manage karta hai; code tokens se authenticate karta hai.

### Q2. RBAC role assignment ke teen parts?
Security principal, role definition, scope.

### Q3. System-assigned vs user-assigned?
System: resource ke saath lifecycle, 1:1. User: independent resource, shareable.

### Q4. Contributor role assignments bana sakta hai?
Nahi.

## 16. Advanced interview questions

### Q1. Control plane aur data plane permissions ka farak EMS ke context mein?
Contributor Key Vault / ACR resource manage kar sakta hai (control), lekin RBAC-enabled vault ke secrets padhne / ACR image pull jaise data actions ke liye data-plane roles (Secrets User, AcrPull) chahiye. Isliye app identity ko sirf data-plane roles, ops ko control roles.

### Q2. `DefaultAzureCredential` production mein kya risks?
Chain mein kai credentials try hote hain — slow startup, unexpected identity (env vars / dev tools) pick ho sakti hai. Prod mein specific credential ya env-configured chain; user-assigned ke liye client id explicit.

### Q3. Tenant mein unused / over-privileged identities kaise dhoondhoge?
Role assignments export, sign-in / activity logs se last-used, Entra access reviews, Microsoft Defender for Cloud / Entra recommendations; quarterly cleanup.

## 17. Hands-on assignment

- [ ] containerapp module build karke role assignments verify karo
- [ ] EMS `Program.cs` mein DefaultAzureCredential + Key Vault config add karo
- [ ] Ek role assignment RG scope se resource scope pe narrow karo (Bicep)
- [ ] (Account ho to) `az role assignment list --assignee` se apni identity ka review
- [ ] EMS ke liye groups + roles matrix (dev / ops / app) banao

## 18. Revision notes

- Entra ID = identities; RBAC = principal + role + scope (inheritance down)
- Managed identity: system vs user-assigned; no secrets
- Control plane vs data plane roles (Contributor ≠ Secrets User)
- AcrPull 7f951dda-…, Key Vault Secrets User 4633458b-… (recorded, resource scope)
- DefaultAzureCredential + AZURE_CLIENT_ID
- Groups ko roles; PIM / access reviews (Entra P1 / P2 paid)
