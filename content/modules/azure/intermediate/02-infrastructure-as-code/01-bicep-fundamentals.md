---
slug: bicep-fundamentals
title: Bicep fundamentals — Infrastructure as Code, linter aur what-if
module: azure
difficulty: intermediate
order: 1
estimatedMinutes: 55
prerequisites: [azure-container-apps]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/file
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/linter
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-what-if
  - https://github.com/Azure/bicep/releases
lastVerified: 2026-12-12
---

## 1. What is it?

**Infrastructure as Code (IaC)** = infrastructure (RG ke andar resources, unki settings) ko **code files** mein likhna — Git mein, PR review ke saath, pipeline se deploy. Portal clicks yaad nahi rehte; code rehta hai.

**Bicep** = Azure ka declarative IaC language (Microsoft ka, free, open source). Bicep file compile hoke **ARM JSON template** banti hai, jo Azure Resource Manager deploy karta hai. Is workspace mein Bicep CLI **0.49.2** (GitHub releases se) — compile aur linter asli chalaye; Azure deploy (what-if / create) subscription ke bina simulated.

Bicep file ke parts:

| Part | Example |
| --- | --- |
| `param` | `param environmentName string` (decorators: `@allowed`, `@minLength`, `@secure()`, `@description`) |
| `var` | `var prefix = 'ems-${environmentName}'` |
| `resource` | `resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = { ... }` — type + **API version** |
| `module` | Doosri Bicep file reuse (`module sql 'modules/sql.bicep' = {...}`) |
| `output` | `output apiUrl string = ...` |
| `existing` | Pehle se bane resource ka reference (create nahi) |

Alternatives: ARM JSON (verbose), **Terraform** (multi-cloud, state file), Pulumi (code languages). Azure-only teams ke liye Bicep simplest; Terraform agar multi-cloud.

## 2. Why do we need it?

- Staging aur prod "same" hone chahiye — portal se banaye to drift guaranteed.
- Disaster recovery: naya region mein poora environment minutes mein.
- Change review: "Key Vault pe purge protection kisne hataya?" — Git history.
- Security / standards: linter + policies pipeline mein, deploy se pehle.

## 3. What problem does it solve?

1. **Repeatable environments** → same template, alag parameters.
2. **Reviewable changes** → PR diff + what-if preview.
3. **Idempotent deploys** → desired state; dobara chalao to sirf farak apply.
4. **Early errors** → type checking + linter compile time pe.

## 4. Simple Hinglish explanation

**Declarative:** tum "kya chahiye" likhte ho (Key Vault with purge protection), "kaise banana hai" ARM sochta hai — order dependencies (`kv.id` use kiya to pehle kv) Bicep khud nikaalta hai.

**API version** (`@2026-02-01`): resource ka schema version. Purane version mein naye properties nahi; bahut purane versions retire hote hain (jaise Key Vault control plane ke 2026-02-01 se pehle wale API versions **27 Feb 2027** ko retire — Microsoft docs). Isliye linter rule `use-recent-api-versions`.

**Deployment modes:** default **Incremental** (template mein jo hai use create / update; jo template mein nahi woh RG mein chhoda). **Complete** mode (template ke bahar wale resources delete) — dangerous, kam use; safer alternative deployment stacks.

**what-if:** `az deployment group what-if` — deploy se pehle batata hai kya Create / Modify / Delete / NoChange hoga. PR pe what-if = infra ka "diff".

**Linter (`bicepconfig.json`):** built-in rules — hard-coded location, secrets in params / outputs, purane API versions, unused params... Level: off / info / warning / error.

## 5. Normal-life example

```analogy
Ghar ka architect blueprint                    → Bicep file
Blueprint ka engineering drawing (detailed)    → ARM JSON (compile output)
Municipal approval se pehle plan check          → Linter + what-if
Same blueprint se do floors (stg / prod)        → Same template, alag .bicepparam
"Purana building code 2027 se maanya nahi"      → API version retirement
```

Farak: ghar ek baar banta hai; IaC baar-baar deploy hota hai aur har baar sirf farak lagata hai (idempotent).

## 6. Software development example

EMS templates (`samples/ems-azure/infra/`) ka pehla draft purane API versions ke saath tha. Linter config (`bicepconfig.json`):

```json
{
  "analyzers": {
    "core": {
      "enabled": true,
      "rules": {
        "use-recent-api-versions": { "level": "warning", "maxAgeInDays": 730 },
        "outputs-should-not-contain-secrets": { "level": "error" },
        "no-hardcoded-location": { "level": "error" },
        "use-secure-value-for-secure-inputs": { "level": "error" }
      }
    }
  }
}
```

Linter practice ke liye jaan-boojh ke galat file (`samples/ems-azure/bad-examples/bad-sql.bicep`):

```bicep
param adminPassword string = 'P@ssw0rd123!'

resource server 'Microsoft.Sql/servers@2025-01-01' = {
  name: 'sql-ems-demo'
  location: 'eastus'
  properties: {
    administratorLogin: 'emsadmin'
    administratorLoginPassword: adminPassword
    minimalTlsVersion: '1.0'
  }
}

output connection string = 'Server=${server.properties.fullyQualifiedDomainName};Password=${adminPassword}'
output sku int = server.properties.state
```

Sahi version: `@secure() param adminPassword string` (default nahi), `location: location` param, TLS 1.2, secret output nahi — aur best: Entra-only auth, password hi nahi (SQL lesson).

## 7. Architecture diagram

```mermaid
flowchart LR
    B["main.bicep + modules/*.bicep"] --> L["bicep lint (bicepconfig.json rules)"]
    L --> C["bicep build → ARM JSON"]
    P["stg.bicepparam / prod.bicepparam"] --> W["az deployment group what-if"]
    C --> W
    W -->|"PR review: create / modify / delete"| D["az deployment group create"]
    D --> ARM["Azure Resource Manager → resources (incremental)"]
    ARM --> H["Deployment history (RG)"]
```

Lint aur build local / CI mein (Azure ke bina), what-if aur create Azure pe.

## 8. Step-by-step working process

```visual-steps
1. VS Code + Bicep extension (IntelliSense, type errors live)
2. Resource ka type + recent API version choose (linter batayega)
3. Params with decorators (@allowed, @secure, @minLength), vars, outputs
4. `bicep lint main.bicep` → warnings / errors theek
5. `bicep build` → ARM JSON (review / debugging)
6. `az deployment group what-if -g rg-ems-stg -f main.bicep -p stg.bicepparam`
7. `az deployment group create ...` → outputs
8. Git commit + PR; pipeline mein yahi steps (agla lesson)
```

## 9. Installation and configuration

- Bicep CLI: `az bicep install` / `az bicep upgrade`, ya standalone binary (GitHub releases). Version check `bicep --version`.
- VS Code "Bicep" extension (free) — Visual Studio mein bhi Bicep support hai.
- Existing resources se Bicep: `az bicep decompile` (ARM → Bicep) ya portal "Export template" — output ko clean karna padta hai.
- Azure Verified Modules (AVM) — Microsoft ke tested public modules (`br/public:...`) jo best practices ke saath aate hain.

## 10. Practical commands and code

Purane API versions wala pehla draft lint karna, aur galat template build karna:

```terminal
$ bicep lint main.bicep 2>&1 | grep -c "use-recent-api-versions"
$ bicep build bad-sql.bicep --stdout 2>&1 >/dev/null | grep -v agent-proxy | sed 's#.*/bad-examples/##; s# \[https[^]]*\]##'; echo "exit: ${PIPESTATUS[0]}"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2, first draft of samples/ems-azure/infra (course workspace), 12 Dec 2026
$ bicep --version
Bicep CLI version 0.49.2 (b34271ac51)
$ bicep lint main.bicep 2>&1 | sed 's#/tmp/bicep-before/##; s# \[https://aka.ms[^]]*\]##' | cut -c1-200 | head -6; echo "..."
modules/sql.bicep(9,40) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.Sql/servers'. '2023-08-01' is 1229 days old, should be no more than 730 days old, or the most rece
modules/sql.bicep(28,58) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.Sql/servers/firewallRules'. '2023-08-01' is 1229 days old, should be no more than 730 days old, o
modules/sql.bicep(37,46) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.Sql/servers/databases'. '2023-08-01' is 1229 days old, should be no more than 730 days old, or th
modules/monitoring.bicep(7,57) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.OperationalInsights/workspaces'. '2023-09-01' is 1198 days old, should be no more than 730 
modules/registry.bicep(8,54) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.ContainerRegistry/registries'. '2023-07-01' is 1260 days old, should be no more than 730 days
modules/containerapp.bicep(15,69) : Warning use-recent-api-versions: Use more recent API version for 'Microsoft.ManagedIdentity/userAssignedIdentities'. '2023-01-31' is 1411 days old, should be no mor
...
$ bicep lint main.bicep 2>&1 | grep -c "use-recent-api-versions"
12
```

Mere pehle draft mein 12 jagah purane API versions the (main ne memory se likhe the!). Linter ne har ek ke liye acceptable recent versions bhi bataye (jaise Key Vault ke liye `2026-02-01`) — unhe update kiya. Ek jagah (`diagnosticSettings`, jisme `categoryGroup` chahiye) linter ka suggestion purana stable version tha, wahan `#disable-next-line use-recent-api-versions` comment ke saath rule jaan-boojh ke band kiya.

```terminal
#! recorded: Bicep CLI 0.49.2 on samples/ems-azure/bad-examples (course workspace), 12 Dec 2026
$ bicep build bad-sql.bicep --stdout 2>&1 >/dev/null | grep -v agent-proxy | sed 's#.*/bad-examples/##; s# \[https[^]]*\]##'; echo "exit: ${PIPESTATUS[0]}"
bad-sql.bicep(2,7) : Warning secure-secrets-in-params: Parameter 'adminPassword' may represent a secret (according to its name) and must be declared with the '@secure()' attribute.
bad-sql.bicep(6,13) : Error no-hardcoded-location: A resource location should not use a hard-coded string or variable value. Please use a parameter value, an expression, or the string 'global'. Found: 'eastus'
bad-sql.bicep(9,33) : Error use-secure-value-for-secure-inputs: Property 'administratorLoginPassword' expects a secure value, but the value provided may not be secure.
bad-sql.bicep(15,18) : Error BCP033: Expected a value of type "int" but the provided value is of type "string".
exit: 1
```

Pakda: non-secure password param, hard-coded region, insecure value, aur type error (`state` string hai, `int` output nahi ho sakta). **Nahi** pakda: `minimalTlsVersion: '1.0'` aur password wala `connection` output (us run mein) — linter + Azure Policy + review, teeno chahiye.

## 12. Common errors and solutions

```callout-mistake
Error: BCP037 / "The property X is not allowed on objects of type ..."
Kyun: Purane API version mein woh property nahi, ya typo.
Solution: Recent API version, VS Code IntelliSense, docs ka resource reference.
```

```callout-mistake
Galti: Template mein Key Vault ka purana API version (2023) — 2027 ke baad deploy fail
Kyun: Key Vault control plane ke 2026-02-01 se pehle wale API versions 27 Feb 2027 ko retire.
Solution: `use-recent-api-versions` linter rule CI mein, Key Vault `@2026-02-01+`.
```

```callout-mistake
Galti: Complete mode se deploy — RG ke manually bane resources delete
Kyun: Complete mode template ke bahar ka sab hatata hai.
Solution: Incremental (default) + sab resources IaC mein; deletion ke liye deployment stacks / explicit process.
```

## 13. Industry-level usage

- Platform teams Bicep modules registry (private `br:` registry ya AVM) maintain karti hain.
- PR pe what-if output comment — reviewers infra diff dekhte hain.
- Policy-as-code (Azure Policy) + Bicep linter + PSRule for Azure (open-source best-practice checks) CI mein.
- Drift detection: scheduled what-if, portal changes alert.

## 14. Best practices

- Har environment ka `.bicepparam`, template same.
- Recent API versions (linter), secure params, no secrets in outputs.
- Modules chhote aur focused (monitoring, sql, keyvault...).
- What-if review mandatory before prod.
- Portal changes → IaC mein wapas.
- Bicep CLI version pin CI mein.

## 15. Beginner interview questions

### Q1. Bicep kya hai?
Azure ka declarative IaC language jo ARM JSON mein compile hota hai.

### Q2. `@secure()` decorator kyun?
Parameter value logs / deployment history mein nahi dikhti.

### Q3. what-if kya karta hai?
Deploy se pehle batata hai kaunse resources create / modify / delete honge.

### Q4. Incremental aur complete mode mein farak?
Incremental template ke bahar ke resources ko chhodta hai; complete unhe delete karta hai.

## 16. Advanced interview questions

### Q1. Bicep vs Terraform — EMS ke liye kaise choose karoge?
Azure-only, ARM ke saath day-0 support, no state file → Bicep. Multi-cloud, existing Terraform skills / modules, state-based drift → Terraform. Dono mein CI, linting, what-if / plan zaroori.

### Q2. API versions kaise manage karoge bade codebase mein?
Linter rule CI mein, Dependabot-jaisa nahi hai isliye periodic upgrade PRs, what-if se behaviour changes check, retirement announcements track (jaise Key Vault 2027).

### Q3. Secrets ko Bicep deployments mein kaise handle karoge?
Ideally secrets hi na hon (managed identity, Entra auth). Zarurat ho to `@secure()` params Key Vault se (`getSecret()` in bicepparam / module), outputs mein kabhi nahi, generated secrets Key Vault mein directly.

## 17. Hands-on assignment

- [ ] Bicep CLI + VS Code extension install
- [ ] `bad-sql.bicep` ke saare errors theek karo jab tak build clean na ho
- [ ] Ek purane API version wala resource likh ke linter warning dekho
- [ ] `bicepconfig.json` mein ek aur rule (jaise `no-unused-params`) error level pe
- [ ] (Account ho to) kisi chhote template pe what-if chalao

## 18. Revision notes

- IaC = infra as reviewed, versioned code; Bicep → ARM JSON
- param / var / resource (type@apiVersion) / module / output / existing
- Linter rules via bicepconfig.json (recorded: 12 old API warnings, bad-sql errors)
- what-if before create; incremental default
- Key Vault old control-plane API versions retire 27 Feb 2027
- Tools sab nahi pakadte (TLS 1.0 miss) → policy + review
