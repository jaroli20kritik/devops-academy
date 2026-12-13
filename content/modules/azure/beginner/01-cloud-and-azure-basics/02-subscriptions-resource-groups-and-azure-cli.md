---
slug: subscriptions-resource-groups-and-azure-cli
title: Subscriptions, resource groups, tags aur Azure CLI — roz ka kaam
module: azure
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [what-is-cloud-and-azure]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/cli/azure/get-started-with-azure-cli
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/manage-resource-groups-cli
  - https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/tag-resources
  - https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/resource-naming
  - https://learn.microsoft.com/en-us/cli/azure/query-azure-cli
lastVerified: 2026-12-12
---

## 1. What is it?

Azure mein har cheez **Azure Resource Manager (ARM)** API se hoti hai — portal click ho, CLI command ho, ya Bicep template, sab ARM ko request bhejte hain. **Azure CLI (`az`)** ARM ka command-line client hai, Linux / WSL / Windows / macOS / Cloud Shell sab pe same.

Is lesson ke building blocks:

- **Subscription** — billing + access boundary; `az account set` se "current" subscription.
- **Resource group (RG)** — ek environment / app ke resources ka container; ek **location** hoti hai (metadata ke liye), andar ke resources doosre regions mein bhi ho sakte hain.
- **Tags** — key=value labels (`app=ems`, `env=stg`) cost reports aur automation ke liye.
- **Naming convention** — `rg-ems-stg`, `kv-ems-stg-xxxx` jaisa consistent pattern (Cloud Adoption Framework ke abbreviations).
- **Output formats + JMESPath `--query`** — CLI output ko table / tsv / json mein filter.

## 2. Why do we need it?

- Portal se click karke banaye resources repeatable nahi, document nahi, review nahi.
- 200 resources mein "ye kiska hai, kis project ka?" — tags ke bina jawab nahi.
- Galat subscription pe command chala di → prod mein resource ban gaya.
- Scripts mein output parse karna (`--query`, `-o tsv`) bina jq / grep jugaad ke.

## 3. What problem does it solve?

1. **Repeatability** → commands / scripts.
2. **Organisation** → RGs + naming + tags.
3. **Safety** → explicit subscription context, `--what-if` / confirmations.
4. **Automation** → CI / CD mein wahi commands.

## 4. Simple Hinglish explanation

**Login aur context:**

```bash
az login                                  # browser / device code
az account list -o table
az account set --subscription "ems-nonprod"
az account show --query name -o tsv       # kaunsi subscription pe ho
```

CI mein login OIDC se (`azure/login@v3`, GitHub Actions module) — passwords nahi.

**Resource group lifecycle:**

```bash
az group create -n rg-ems-stg -l centralindia --tags app=ems env=stg owner=ems-team
az group list --tag app=ems -o table
az group delete -n rg-ems-lab --yes --no-wait     # andar ka SAB delete
```

**Global CLI options:** `-o json|table|tsv|yaml`, `--query '<JMESPath>'`, `--only-show-errors`, `--debug` (troubleshooting).

**Naming rules dhyan se:** har resource type ke rules alag — storage account / ACR sirf lowercase letters + digits; Key Vault 3–24 chars; kai names **globally unique** (DNS name banate hain) — isliye suffix (`uniqueString`) lagate hain.

**Resource locks:** `CanNotDelete` lock prod RG pe — galti se delete na ho.

## 5. Normal-life example

```analogy
Company ka bank account (bill yahan se)        → Subscription
Har project ki alag file / folder              → Resource group
File pe label: project, owner, cost centre     → Tags
Bank ka mobile app ya branch counter           → Portal / Azure CLI (dono ek hi bank system)
"Is file ko shred mat karna" sticker            → Resource lock
```

Farak: file folder shred karne pe bhi ek-ek page dikhta hai; `az group delete` RG ke andar ka sab kuch ek command mein mita deta hai — isliye locks aur `--yes` soch ke.

## 6. Software development example

EMS ke environments ka setup script (idempotent — dobara chalao to bhi same result):

```bash
#!/usr/bin/env bash
set -euo pipefail
LOC=centralindia
for ENV in stg prod; do
  az group create -n "rg-ems-$ENV" -l "$LOC" \
    --tags app=ems env="$ENV" owner=ems-team costCenter=hr-it -o none
done
az lock create -n no-delete -g rg-ems-prod --lock-type CanNotDelete
az group list --tag app=ems --query "[].{name:name, location:location, env:tags.env}" -o table
```

`--query` JMESPath: `[]` = har item, `{...}` = naye fields, `tags.env` = nested value.

Naming convention (EMS):

| Resource | Pattern | Example |
| --- | --- | --- |
| Resource group | `rg-<app>-<env>` | `rg-ems-stg` |
| Container App | `<app>-<env>-api` | `ems-stg-api` |
| Key Vault | `kv-<app>-<env>-<suffix>` (≤ 24) | `kv-ems-stg-k3j2` |
| Container Registry | `acr<app><env><suffix>` (no dashes) | `acremsstgk3j2` |
| SQL server | `sql-<app>-<env>-<suffix>` | `sql-ems-stg-k3j2` |

## 7. Architecture diagram

```mermaid
flowchart LR
    U["Tum: Portal / az CLI / Bicep / GitHub Actions"] --> ARM["Azure Resource Manager API"]
    ARM --> AUTH["Entra ID auth + RBAC check"]
    AUTH --> POL["Azure Policy (allowed regions, required tags)"]
    POL --> RP["Resource providers: Microsoft.App, Microsoft.Sql, Microsoft.KeyVault..."]
    RP --> RG["rg-ems-stg (tags: app=ems env=stg)"]
    ARM --> LOG["Activity log (kisne kya kiya)"]
```

Har tool ek hi ARM API pe jaata hai — authentication, RBAC aur policy har request pe lagte hain, aur activity log mein record hota hai.

## 8. Step-by-step working process

```visual-steps
1. `az login` → `az account list -o table` → sahi subscription `az account set`
2. `az account show --query name -o tsv` se confirm (har script ke shuru mein bhi)
3. `az group create` with location + tags
4. `az group list --tag app=ems -o table` se verify
5. Prod RG pe `CanNotDelete` lock
6. Activity log dekho: `az monitor activity-log list -g rg-ems-stg --max-events 5 -o table`
7. Lab RGs practice ke baad `az group delete` (bill band)
8. Naming + tags convention team wiki pe
```

**Resource ID padhna** — har Azure resource ka unique path hota hai, scripts aur RBAC scopes mein yahi chalta hai:

```text
/subscriptions/<sub-id>/resourceGroups/rg-ems-stg/providers/Microsoft.KeyVault/vaults/kv-ems-stg-k3j2
```

Isme subscription, resource group, **resource provider namespace** (`Microsoft.KeyVault`), type (`vaults`) aur naam — sab dikhta hai. Naye subscription mein kisi provider ka pehla use ho to use **register** karna padta hai (`az provider register --namespace Microsoft.App`) — warna "MissingSubscriptionRegistration" error. Bicep / portal aksar ye khud kar dete hain, lekin restricted subscriptions mein admin se karwana padta hai.

**Idempotency:** `az group create` dobara chalao to error nahi, wahi RG update hota hai. Achhi scripts (aur Bicep deployments) idempotent hoti hain — "desired state" batao, Azure farak apply kare. Isse CI mein baar-baar chalana safe rehta hai.

## 9. Installation and configuration

- **Cloud Shell** (portal ke andar): CLI pre-installed, login ready — laptop pe install nahi kar sakte to. Storage ke liye chhota cost lag sakta hai.
- **Defaults:** `az config set defaults.location=centralindia defaults.group=rg-ems-stg` (lab mein convenient, scripts mein explicit better).
- **Telemetry:** `az config set core.collect_telemetry=false` (company policy ke hisaab se).
- **Extensions:** kuch commands (jaise naye Container Apps features) extension maangte hain — `az extension add --name containerapp`. Corporate proxy / restricted network mein extension download fail ho sakta hai (is workspace mein bhi extension index host blocked tha).

## 10. Practical commands and code

CLI ka help offline padhna — `az group create` ke important arguments aur Azure SQL free offer ke naye flags:

```terminal
$ az group create --help 2>/dev/null | sed -n '/^Arguments/,/^Global/p' | grep -E "^\s+--(location|name|tags)"
$ az sql db create --help 2>/dev/null | grep -E "use-free-limit|free-limit-exhaustion" | head -2
```

## 11. Expected output

```terminal
#! recorded: Azure CLI 2.94.1 (no login needed for --help), course workspace, 12 Dec 2026
$ az group create --help 2>/dev/null | sed -n '/^Arguments/,/^Global/p' | grep -E "^\s+--(location|name|tags)"
    --location -l                 [Required] : Location. Values from: `az account list-locations`.
    --name --resource-group -g -n [Required] : Name of the new resource group.
    --tags                                   : Space-separated tags: key[=value] [key[=value] ...].
$ az sql db create --help 2>/dev/null | grep -E "use-free-limit|free-limit-exhaustion" | head -2
    --exhaustion-behavior --fleb --free-limit-exhaustion-behavior : Specifies the behavior when
    --free-limit --use-free-limit                                 : Whether or not the database uses
```

`--location` aur `--name` required; tags space-separated `key=value`. Doosra output dikhata hai ki is CLI version mein Azure SQL free offer ke flags hain (agle lessons mein use honge).

Login ke baad RG list (SIMULATED):

```terminal
$ az group list --tag app=ems --query "[].{name:name, location:location, env:tags.env}" -o table
Name         Location      Env
-----------  ------------  -----
rg-ems-stg   centralindia  stg
rg-ems-prod  centralindia  prod
```

## 12. Common errors and solutions

```callout-mistake
Galti: Script ne galat subscription mein resources bana diye
Kyun: `az account set` nahi kiya; CLI ka pichla context.
Solution: Script ke shuru mein explicit `az account set --subscription <id>` aur `az account show` print.
```

```callout-mistake
Error: "The storage account / registry name ... is already taken" / invalid name
Kyun: Globally unique names, ya dash / uppercase allowed nahi.
Solution: Naming rules check, unique suffix.
```

```callout-mistake
Galti: `az group delete` prod pe (tab completion se galat naam)
Kyun: Koi lock nahi tha.
Solution: Prod RG pe CanNotDelete lock, deletions sirf pipeline / reviewed process se.
```

## 13. Industry-level usage

- Azure Policy se "tags required", "allowed locations" enforce — bina tags resource create hi nahi hota.
- Platform teams RG / subscription vending automate karti hain (naya project = naya RG with RBAC + budgets).
- Cost Management reports `costCenter` tag se chargeback.
- Activity log + Entra sign-in logs audit ke liye SIEM (Microsoft Sentinel) mein.

## 14. Best practices

- Har script mein explicit subscription.
- Naming convention + tags mandatory (policy se).
- Prod pe locks; deletes reviewed.
- `-o none` jahan output nahi chahiye, `--query` se precise output.
- Lab RGs ka expiry tag (`expires=2026-12-31`) aur cleanup.
- Portal changes ko IaC mein wapas laao (drift na ho).
- CLI aur portal ek hi ARM ko dekhte hain — CLI se banaya RG portal mein turant dikhega, isliye dono ko "do alag systems" mat samjho.

## 15. Beginner interview questions

### Q1. Azure CLI se resource group kaise banate ho?
`az group create -n rg-ems-stg -l centralindia --tags app=ems env=stg`.

### Q2. Current subscription kaise badalte ho?
`az account set --subscription <name-or-id>`.

### Q3. Tags kis kaam aate hain?
Cost tracking, ownership, automation, policy.

### Q4. `--query` kya hai?
JMESPath expression se CLI output filter / reshape.

## 16. Advanced interview questions

### Q1. Resource group ki location ka kya matlab hai agar andar ke resources doosre regions mein ho sakte hain?
RG location sirf metadata (deployments, RG properties) kahan store hote hain; region outage mein RG metadata update na ho paaye. Generally RG aur resources same region rakhna simple hai.

### Q2. Accidental deletes se bachne ke layers?
RBAC (delete rights kam), resource locks, Azure Policy, soft-delete jahan service deti hai (Key Vault, SQL backups), IaC se rebuild ability, aur backups.

### Q3. Kai teams ek subscription mein ho to isolation kaise?
RG-level RBAC, policies, budgets per RG, naming / tags; zyada isolation chahiye to subscription per team / environment (landing zone pattern).

## 17. Hands-on assignment

- [ ] `az group create --help` aur `az sql db create --help` khud padho
- [ ] (Account ho to) `rg-ems-lab` banao tags ke saath, `--query` se list karo
- [ ] Lock laga ke delete try karo, error dekho, lock hatao, delete
- [ ] EMS naming convention table apni team ke liye finalise karo
- [ ] Ek idempotent setup script likho (stg + prod RGs)

## 18. Revision notes

- Sab kuch ARM API; CLI / Portal / Bicep clients hain
- `az login`, `az account set`, `az account show`
- `az group create -n -l --tags`; `az group delete` = andar sab delete
- Tags: app, env, owner, costCenter
- Naming rules + globally unique names
- Locks: CanNotDelete prod pe
- Output: `-o table|tsv|json`, `--query` JMESPath
