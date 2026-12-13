---
slug: key-vault-and-app-configuration
title: Azure Key Vault aur app configuration — secrets, rotation aur references
module: azure
difficulty: advanced
order: 2
estimatedMinutes: 50
prerequisites: [entra-id-rbac-and-managed-identity]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/key-vault/general/overview
  - https://learn.microsoft.com/en-us/azure/key-vault/general/access-control-default
  - https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview
  - https://learn.microsoft.com/en-us/aspnet/core/security/key-vault-configuration
  - https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure Key Vault** = secrets (passwords, API keys, connection strings), **keys** (encryption / signing, HSM-backed options) aur **certificates** (TLS, auto-renew) ka managed store. Access Entra identities se, har access audit log mein.

Dec 2026 ke important facts (Microsoft Learn se verify):

- **Key Vault API version `2026-02-01`** aur usse naye versions mein naye vaults ka default access model **Azure RBAC** hai (`enableRbacAuthorization = true`); purane "access policies" model ab bhi supported (explicitly `false` set karo to).
- **2026-02-01 se pehle ke saare control-plane API versions 27 February 2027 ko retire** — ARM / Bicep / Terraform / scripts update karne honge (data plane — secrets padhna — affected nahi). Azure CLI 2.90.0+ naye API ko support karta hai.
- **Soft delete** default on; **purge protection** on karo to deleted vault / secret retention period ke dauraan permanently delete nahi ho sakta (accidental / malicious wipe se bachav).

EMS ke liye: zyada tar connections passwordless (managed identity → SQL, ACR). Key Vault un cheezon ke liye jo Entra support nahi karti — jaise third-party payroll provider ki API key, SMTP password, DB2 on-prem credentials.

## 2. Why do we need it?

- `appsettings.Production.json` Git mein → passwords history mein hamesha ke liye.
- Secret rotation: 10 jagah copy hua password badalna = outage.
- "Kisne kab payroll API key padhi?" — audit trail.
- TLS certificates ki expiry bhoolna (Networking module ka 200-day cert validity era) — auto-renew.

## 3. What problem does it solve?

1. **Central secret storage** → ek jagah, encrypted.
2. **Access control + audit** → RBAC + diagnostic logs.
3. **Rotation without redeploy** → apps reference karti hain, copy nahi.
4. **Protection** → soft delete, purge protection, network restrictions.

## 4. Simple Hinglish explanation

**RBAC data-plane roles (secrets ke liye):**

- `Key Vault Secrets User` — secrets **padh** sakta hai (apps).
- `Key Vault Secrets Officer` — secrets create / update / delete (pipelines / admins).
- `Key Vault Administrator` — sab data-plane (keys, secrets, certs).
- `Key Vault Reader` — metadata, values nahi.

**App mein secrets laane ke teen tareeke:**

1. **Configuration provider** (ASP.NET Core): `builder.Configuration.AddAzureKeyVault(uri, credential)` — secrets `IConfiguration` mein. Naming: secret `ConnectionStrings--Db2` → config key `ConnectionStrings:Db2` (`--` = `:`).
2. **Platform references**: App Service **Key Vault references** (`@Microsoft.KeyVault(SecretUri=...)` app setting) ya Container Apps secret with `keyVaultUrl` + identity — code ko pata hi nahi chalta.
3. **SDK directly** (`SecretClient`) — runtime pe fetch (caching soch ke).

**Rotation:** secret ka naya **version** banao; references "latest" pe hon to agle refresh / restart pe naya value. Dual-secret pattern (do keys, ek ek karke rotate) zero-downtime ke liye.

**Network:** `publicNetworkAccess: 'Disabled'` + private endpoint (prod), ya firewall IP rules; staging mein public + RBAC theek.

## 5. Normal-life example

```analogy
Bank locker (company ke sab important kaagaz)        → Key Vault
Locker ka register: kisne kab khola                  → Audit logs (diagnostic settings)
Sirf padhne ki permission vs badalne ki               → Secrets User vs Secrets Officer
Kaagaz ki photocopy har dept mein                    → Secrets copy-paste (avoid)
"Is kaagaz ka latest version locker mein hai"         → Key Vault reference (latest version)
Delete kiya kaagaz 90 din tak recycle bin mein        → Soft delete + purge protection
```

Farak: locker ki chaabi kho sakti hai; app managed identity se khulti hai — koi chaabi hai hi nahi.

## 6. Software development example

EMS Key Vault module (`infra/modules/keyvault.bicep`):

```bicep
resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 30
    enablePurgeProtection: true
    publicNetworkAccess: 'Enabled'
  }
}
```

`enableRbacAuthorization: true` explicitly likha hai — API 2026-02-01 pe default bhi yahi, lekin explicit rehna future reviewers ke liye saaf.

Pipeline / admin se secret set (Secrets Officer role wali identity):

```bash
az keyvault secret set --vault-name kv-ems-stg-k3j2 --name PayrollApi--Key --value "$PAYROLL_API_KEY" -o none
```

App (`Program.cs`) — config provider + typed options:

```csharp
builder.Configuration.AddAzureKeyVault(new Uri(builder.Configuration["KeyVault:Uri"]!), new DefaultAzureCredential());
builder.Services.Configure<PayrollApiOptions>(builder.Configuration.GetSection("PayrollApi"));
// Key Vault secret "PayrollApi--Key" → PayrollApiOptions.Key
```

## 7. Architecture diagram

```mermaid
flowchart LR
    CI["GitHub Actions (OIDC, Secrets Officer)"] -->|"secret set (new version)"| KV["Key Vault kv-ems-stg (RBAC, purge protection)"]
    APP["EMS API (managed identity, Secrets User)"] -->|"AddAzureKeyVault / reference"| KV
    KV --> DIAG["Diagnostic settings (audit) → Log Analytics"]
    SEC["Security team (Reader + logs)"] --> DIAG
    KV -.->|"prod: private endpoint, public access disabled"| PE["snet-private-endpoints"]
```

Likhne wale (CI) aur padhne wale (app) alag identities, alag roles; har access audit log mein.

## 8. Step-by-step working process

```visual-steps
1. Vault Bicep se: RBAC, soft delete, purge protection, diagnostics (audit) to Log Analytics
2. App identity ko Secrets User, CI identity ko Secrets Officer (vault scope)
3. Secrets naming convention: `Section--Key` (config binding ke liye)
4. Secret values pipeline / admin se set — Bicep outputs / Git mein kabhi nahi
5. App mein config provider ya platform reference
6. Rotation runbook: naya version → app refresh / new revision → purana disable
7. Prod: private endpoint + public access disabled
8. Templates ka Key Vault API version ≥ 2026-02-01 (27 Feb 2027 retirement)
```

**Caching aur reload:** config provider startup pe saare secrets laata hai; `ReloadInterval` option se periodic refresh. Bahut saare secrets / instances ho to Key Vault throttling limits ka dhyan — secrets kam rakho, cache karo, har request pe vault call mat karo.

## 9. Installation and configuration

- SKUs: Standard (software-protected keys) aur Premium (HSM-protected keys) — secrets ke liye Standard kaafi; per-operation pricing (chhota).
- Naming: 3–24 chars, globally unique (EMS: `take('kv-${prefix}-${uniq}', 24)`).
- Purge protection ek baar on → off nahi hota; naam reuse retention khatam hone tak nahi (lab mein dhyan).
- Access policies wale purane vaults: RBAC migration guide (roles pehle assign, phir switch — warna outage).
- CLI: Azure CLI 2.90.0+ (Key Vault 2026-02-01 API support) — is course mein 2.94.1.

## 10. Practical commands and code

Key Vault module build karke security settings aur audit diagnostics verify:

```terminal
$ bicep build modules/keyvault.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;k=[r for r in R if r['type']=='Microsoft.KeyVault/vaults'][0];p=k['properties'];print(k['apiVersion'], {x:p[x] for x in ['enableRbacAuthorization','enableSoftDelete','softDeleteRetentionInDays','enablePurgeProtection','publicNetworkAccess']});d=[r for r in R if r['type']=='Microsoft.Insights/diagnosticSettings'][0];print('diagnostics:', d['properties']['logs'])"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 build of modules/keyvault.bicep (course workspace), 12 Dec 2026
$ bicep build modules/keyvault.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;k=[r for r in R if r['type']=='Microsoft.KeyVault/vaults'][0];p=k['properties'];print(k['apiVersion'], {x:p[x] for x in ['enableRbacAuthorization','enableSoftDelete','softDeleteRetentionInDays','enablePurgeProtection','publicNetworkAccess']});d=[r for r in R if r['type']=='Microsoft.Insights/diagnosticSettings'][0];print('diagnostics:', d['properties']['logs'])"
2026-02-01 {'enableRbacAuthorization': True, 'enableSoftDelete': True, 'softDeleteRetentionInDays': 30, 'enablePurgeProtection': True, 'publicNetworkAccess': 'Enabled'}
diagnostics: [{'categoryGroup': 'audit', 'enabled': True}]
```

API `2026-02-01` (retirement-safe), RBAC, purge protection, audit logs on. `publicNetworkAccess: 'Enabled'` staging ke liye — production lesson mein private endpoint.

Secret read (SIMULATED, app identity ke token se):

```terminal
$ az keyvault secret show --vault-name kv-ems-stg-k3j2 --name PayrollApi--Key --query "{name:name, version:properties.version, enabled:attributes.enabled}" -o table
Name             Version                           Enabled
---------------  --------------------------------  ---------
PayrollApi--Key  9f2c1e0b7d4a4e3f8a6b5c4d3e2f1a0b  True
```

## 12. Common errors and solutions

```callout-mistake
Error: 403 "Forbidden ... does not have secrets get permission" naye vault pe, jabki script pehle chalti thi
Kyun: Naye API version se vault RBAC mode mein bana; purani access policies ab apply nahi.
Solution: Secrets User / Officer roles assign; ya jaan-boojh ke enableRbacAuthorization false (legacy).
```

```callout-mistake
Error: "Vault name ... is already in use" / "is in deleted but recoverable state"
Kyun: Soft-deleted vault naam hold kar raha (purge protection ho to purge bhi nahi).
Solution: `az keyvault recover` ya naya naam; lab mein unique suffix.
```

```callout-mistake
Galti: Bicep output mein secret value / connection string with password
Kyun: Deployment history mein plaintext.
Solution: Outputs sirf URIs / names; linter rule outputs-should-not-contain-secrets error level.
```

## 13. Industry-level usage

- Platform: ek vault per app per environment (blast radius chhota).
- Certificates Key Vault mein, App Gateway / Front Door / App Service se referenced, auto-renew.
- Secret rotation automation (Event Grid "near expiry" events → Function).
- Defender for Key Vault anomalies alert (paid plan).

## 14. Best practices

- RBAC mode, least-privilege data roles.
- Soft delete + purge protection (prod).
- Audit diagnostics to Log Analytics.
- Secrets kabhi Git / Bicep outputs / logs mein nahi.
- Prod mein private endpoint, public access disabled.
- API versions ≥ 2026-02-01 templates mein.

## 15. Beginner interview questions

### Q1. Key Vault kya store karta hai?
Secrets, keys, certificates.

### Q2. App ko Key Vault se secret padhne ke liye kaunsa RBAC role?
Key Vault Secrets User.

### Q3. Soft delete kya hai?
Deleted vault / secret retention period tak recoverable.

### Q4. ASP.NET Core mein secret `A--B` config mein kis key pe aata hai?
`A:B`.

## 16. Advanced interview questions

### Q1. Key Vault API 2026-02-01 change ka existing automation pe kya asar?
Naye vaults default RBAC — scripts jo access policies set karti thi woh ab expected access nahi deti (403). Plus purane API versions 27 Feb 2027 ko retire — sab IaC / SDK updates. Existing vaults ka model khud nahi badalta.

### Q2. Zero-downtime secret rotation design?
Do valid credentials (primary / secondary) provider side pe, Key Vault mein naya version, apps refresh interval / reload, purana revoke baad mein; ya managed identity se secret hi khatam.

### Q3. Key Vault references vs config provider — kab kya?
Platform references: code change nahi, platform-managed refresh, App Service / Container Apps tied. Config provider: portable code, typed options, reload control, lekin startup pe vault dependency. Dono mein managed identity.

## 17. Hands-on assignment

- [ ] keyvault module build karke settings verify karo
- [ ] EMS mein `PayrollApi--Key` jaisa secret config provider se padho (local: az login + Secrets User)
- [ ] Rotation runbook (5 steps) likho
- [ ] Apne templates mein Key Vault API versions dhoondho, 2026-02-01+ karo
- [ ] Audit logs ke liye ek KQL query socho (monitoring lesson ke baad)

## 18. Revision notes

- Key Vault: secrets, keys, certs; Standard vs Premium (HSM)
- API 2026-02-01: new vaults RBAC default; older control-plane APIs retire 27 Feb 2027
- Roles: Secrets User (read), Secrets Officer (manage), Administrator
- Soft delete + purge protection; audit diagnostics
- App: AddAzureKeyVault (`--` → `:`), platform references
- Recorded: API 2026-02-01, RBAC true, purge protection true, audit on
