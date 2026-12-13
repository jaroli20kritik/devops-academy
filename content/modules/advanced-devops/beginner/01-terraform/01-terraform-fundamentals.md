---
slug: terraform-fundamentals
title: Terraform fundamentals — HCL, providers, plan/apply, Terraform vs OpenTofu vs Bicep
module: advanced-devops
difficulty: beginner
order: 1
estimatedMinutes: 60
prerequisites: [bicep-fundamentals, ems-environment-with-bicep]
projectStep: null
officialDocs:
  - https://developer.hashicorp.com/terraform/intro
  - https://developer.hashicorp.com/terraform/language
  - https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
  - https://opentofu.org/docs/
  - https://learn.microsoft.com/en-us/azure/developer/terraform/overview
lastVerified: 2026-12-13
---

## 1. What is it?

**Terraform** HashiCorp ka infrastructure-as-code (IaC) tool hai. Tum **HCL** (HashiCorp Configuration Language) mein likhte ho ki kya infrastructure chahiye — resource group, ACR, Key Vault, AKS — aur Terraform cloud APIs call karke usse bana/badal/hata deta hai. Azure module mein tumne **Bicep** dekha tha; Terraform ka farak: ek hi tool aur language se Azure, AWS, GCP, GitHub, Cloudflare, Grafana, Kubernetes — **providers** ke through — sab manage hota hai.

Core concepts:

- **Provider** — plugin jo kisi API se baat karta hai (`hashicorp/azurerm`, `hashicorp/azuread`, `integrations/github`).
- **Resource** — ek cheez jo banegi (`azurerm_container_registry`).
- **Data source** — existing cheez padhna (`data "azurerm_client_config" "current"`).
- **Variables / outputs / locals** — inputs, results, computed values.
- **Module** — reusable resources ka folder.
- **State** — Terraform ki file (`terraform.tfstate`) jo yaad rakhti hai kaunsa resource kis real Azure object se mapped hai (agla lesson).

Workflow: `terraform init` (providers download) → `terraform plan` (kya badlega) → `terraform apply` → `terraform destroy`.

**Versions aur license (Dec 2026):** GitHub pe latest Terraform tag **v1.17.3**. 2023 mein HashiCorp ne license MPL 2.0 se **BUSL 1.1** (Business Source License) kar diya — internal use free hai, lekin competing commercial products restricted. Uske jawab mein community fork **OpenTofu** bana (Linux Foundation, CNCF Sandbox) — MPL 2.0, almost same commands (`tofu init/plan/apply`); latest tag **v1.13.11**. Azure provider `hashicorp/azurerm` latest **v5.16.0**. (HashiCorp ab IBM ka hissa hai.)

## 2. Why do we need it?

- Portal clicks se bana infrastructure dobara same nahi banta (dev vs prod drift), aur review nahi hota.
- Bicep sirf Azure ke liye hai; EMS ke aas-paas GitHub repos/teams, Grafana dashboards, Cloudflare DNS bhi code se chahiye ho sakte hain.
- Bahut companies (aur job descriptions) Terraform-first hain — DevOps engineer ke liye must-know.
- `plan` ek "diff" deta hai: apply se pehle exact dikhta hai kya banega/badlega/destroy hoga.

## 3. What problem does it solve?

1. **Repeatable environments** — same code, alag tfvars (stg/prod).
2. **Change preview** — plan = PR review ka infra version.
3. **Multi-cloud / multi-service** — ek workflow, kai providers.
4. **Dependency graph** — Terraform khud order samajhta hai (RG pehle, ACR baad mein).
5. **Drift detection** — real Azure vs code ka farak plan mein dikhta hai.

## 4. Simple Hinglish explanation

**HCL basics:**

```hcl
resource "azurerm_resource_group" "ems" {   # type   local-name
  name     = "rg-${local.name}"             # string interpolation
  location = var.location                    # variable
  tags     = local.tags
}
```

- Reference: `azurerm_resource_group.ems.name` — isse dependency graph banta hai (implicit `depends_on`).
- `var.x` inputs, `local.x` computed, `module.observability.workspace_id` module output.
- Expressions: conditional `var.environment == "prod" ? 90 : 30`, functions `merge()`, `substr()`, `sha1()`.
- `variable` mein `validation` block — galat input plan se pehle hi reject.

**Bicep vs Terraform (EMS team ke liye):**

| | Bicep | Terraform / OpenTofu |
| --- | --- | --- |
| Scope | Sirf Azure (ARM) | Multi-cloud + SaaS providers |
| State | Azure khud (ARM deployments) — state file nahi | State file manage karni padti hai |
| Preview | `what-if` | `plan` |
| New Azure features | Day-0 (ARM API) | Provider release ka wait |
| License/cost | Free (Microsoft) | Terraform BUSL (internal free), OpenTofu MPL; HCP Terraform paid tiers |

Dono valid hain. Microsoft-only shop mein Bicep simple hai; multi-cloud ya platform teams mein Terraform common. Is module mein EMS ka shared base (RG, Log Analytics, ACR, Key Vault) Terraform mein likh ke dono ka comparison samajhte hain.

**Plan symbols:** `+` create, `~` update in-place, `-/+` replace (destroy then create — khatarnak! jaise resource ka naam badalna), `-` destroy. Plan mein `-/+` ya `-` dikhe to rukk ke padho.

## 5. Normal-life example

```analogy
Ghar ka naksha (architect drawing)                  → .tf files
Contractor (cement wala, bijli wala, plumber)        → providers (azurerm, github, cloudflare)
Contractor ki diary: "kaunsi deewar maine banayi"    → state file
"Kal ye badlega" ka estimate dikhana                 → terraform plan
Kaam shuru                                           → terraform apply
Same naksha doosre plot pe                           → same code, alag tfvars (stg/prod)
```

Farak: contractor diary kho de to sirf confusion; Terraform state kho jaaye to Terraform ko lagta hai kuch bana hi nahi — dobara banane ki koshish karega (agla lesson).

## 6. Software development example

EMS Terraform (`samples/ems-advanced/terraform/`), main.tf ka hissa:

```hcl
locals {
  name   = "ems-${var.environment}"
  suffix = substr(sha1("${var.environment}-${data.azurerm_client_config.current.subscription_id}"), 0, 6)
  tags   = merge(var.tags, { environment = var.environment })
}

module "observability" {
  source              = "./modules/observability"
  name                = local.name
  location            = azurerm_resource_group.ems.location
  resource_group_name = azurerm_resource_group.ems.name
  retention_in_days   = var.environment == "prod" ? 90 : 30
  tags                = local.tags
}

resource "azurerm_container_registry" "ems" {
  name                = "acrems${var.environment}${local.suffix}"
  resource_group_name = azurerm_resource_group.ems.name
  location            = azurerm_resource_group.ems.location
  sku                 = var.acr_sku
  admin_enabled       = false
  tags                = local.tags
}
```

`variables.tf` ki validation:

```hcl
variable "environment" {
  type = string
  validation {
    condition     = contains(["dev", "stg", "prod"], var.environment)
    error_message = "environment sirf dev, stg ya prod ho sakta hai."
  }
}
```

ACR/Key Vault names globally unique hone chahiye — `suffix` subscription ID ke hash se stable random-jaisa banta hai (har plan pe badalta nahi).

## 7. Architecture diagram

Diagram Terraform ka workflow aur uske parts dikhata hai.

```mermaid
flowchart LR
    CODE[".tf files (HCL) + stg.tfvars"] --> INIT["terraform init: providers + backend"]
    INIT --> PLAN["terraform plan: refresh state, diff"]
    STATE[("State (Azure Storage blob)")] <--> PLAN
    PLAN -->|"review (+ ~ -/+ -)"| APPLY["terraform apply"]
    APPLY --> PROV["azurerm provider"] -->|"ARM REST API"| AZ["Azure: RG, ACR, Key Vault, Log Analytics"]
    APPLY --> STATE
    REG["Terraform / OpenTofu registry"] -->|"provider binaries"| INIT
```

## 8. Step-by-step working process

```visual-steps
1. Terraform (ya OpenTofu) install; `az login` (local) ya OIDC (CI)
2. versions.tf: required_version, required_providers (azurerm ~> 5.16), backend
3. variables, main, outputs, modules likho
4. `terraform fmt` + `terraform validate` (syntax + provider schema)
5. `terraform plan -var-file=env/stg.tfvars -out=stg.plan` — padho, review
6. `terraform apply stg.plan` (wahi plan jo review hua)
7. Outputs use karo (ACR login server CI mein); changes hamesha code → plan → apply
```

## 9. Installation and configuration

- **Terraform**: developer.hashicorp.com/terraform/install — Windows `winget install Hashicorp.Terraform`, Linux HashiCorp apt repo, macOS brew; ya `tfenv` se version pin.
- **OpenTofu**: opentofu.org/docs/intro/install — winget/brew/apt/snap; command `tofu`.
- **VS Code**: HashiCorp Terraform extension (syntax, completion, validate).
- **Azure auth**: local `az login`; CI mein OIDC (`ARM_USE_OIDC=true`, `ARM_CLIENT_ID`, `ARM_TENANT_ID`, `ARM_SUBSCRIPTION_ID`) — GitHub Actions module ka OIDC setup.
- **Static analysis**: `checkov` (pip, free), `tflint` (free), `trivy config`.

**Is workspace ka sach:** HashiCorp releases host is session mein blocked tha, isliye `terraform init/plan/apply` **nahi chale** — plan output simulated. Real checks: HCL parse (checkov ke saath aane wala `bc-python-hcl2` parser) aur checkov security scan (agla lesson). Provider schema (attribute naam sahi hain ya nahi) sirf `terraform validate` batata hai — wo tumhari machine pe pehla real check hoga.

## 10. Practical commands and code

HCL parse inventory (real), phir Terraform workflow (tumhari machine pe):

```bash
python3 scripts/hcl_inventory.py terraform
python3 scripts/hcl_inventory.py security/bad
cd terraform
terraform init -backend-config=env/stg.backend.hcl
terraform fmt -check && terraform validate
terraform plan -var-file=env/stg.tfvars -out=stg.plan
terraform apply stg.plan
```

## 11. Expected output

HCL parse — **real run**:

```terminal
#! recorded: scripts/hcl_inventory.py with bc-python-hcl2 0.4.5 (checkov's parser), academy workspace, 13 Dec 2026
$ python3 scripts/hcl_inventory.py terraform; echo "exit=$?"
bad/main.tf: resource azurerm_container_registry.bad, resource azurerm_storage_account.bad, resource azurerm_key_vault.bad
main.tf: resource azurerm_resource_group.ems, resource azurerm_container_registry.ems, resource azurerm_key_vault.ems, module observability
modules/observability/main.tf: resource azurerm_log_analytics_workspace.this, variable name, variable location, variable resource_group_name, variable retention_in_days, variable tags, output workspace_id
outputs.tf: output resource_group_name, output acr_login_server, output log_analytics_workspace_id
variables.tf: variable environment, variable location, variable acr_sku, variable tags
versions.tf: (terraform/provider/locals/data blocks)
0 parse error(s)
exit=0
$ python3 scripts/hcl_inventory.py security/bad; echo "exit=$?"
PARSE ERROR security/bad/broken.tf: Unexpected token Token('$END', '') at line 4, column 28.
1 parse error(s)
exit=1
```

`terraform plan` — **simulated** (Terraform yahan nahi chala; shape real plan jaisa, IDs illustrative):

```terminal
$ terraform plan -var-file=env/stg.tfvars -out=stg.plan
data.azurerm_client_config.current: Reading...
data.azurerm_client_config.current: Read complete after 0s [id=Y2xpZW50Q29uZmlncy8...]

Terraform will perform the following actions:

  # azurerm_container_registry.ems will be created
  + resource "azurerm_container_registry" "ems" {
      + admin_enabled = false
      + login_server  = (known after apply)
      + name          = "acremsstg3f9a1c"
      + sku           = "Standard"
    }

  # azurerm_key_vault.ems will be created
  # azurerm_resource_group.ems will be created
  # module.observability.azurerm_log_analytics_workspace.this will be created

Plan: 4 to add, 0 to change, 0 to destroy.

Saved the plan to: stg.plan
```

## 12. Common errors and solutions

```callout-mistake
Error: "Error: Unsupported argument — An argument named \"enable_rbac_authorization\" is not expected here."
Kyun: Provider major upgrade (4.x → 5.x) mein attributes rename/remove hue.
Solution: Provider upgrade guide padho, `required_providers` mein version pin (`~> 5.16`), `terraform validate` CI mein.
```

```callout-mistake
Galti: Plan mein `-/+ resource ... must be replaced` dhyan se nahi padha aur apply
Kyun: Naam/location jaisa ForceNew attribute badla — resource destroy hoke naya bana (data gaya).
Solution: Plan review mandatory; critical resources pe `lifecycle { prevent_destroy = true }`.
```

```callout-mistake
Error: "A resource with the ID ... already exists - to be managed via Terraform this resource needs to be imported into the State"
Kyun: Portal se bana resource Terraform state mein nahi.
Solution: `import` block (Terraform 1.5+) ya `terraform import`, phir plan clean karo.
```

## 13. Industry-level usage

- Platform teams Terraform/OpenTofu modules ka internal registry chalati hain; app teams modules use karti hain.
- PR pe plan comment, merge pe apply (Atlantis, HCP Terraform, Spacelift, env0, ya GitHub Actions).
- License change ke baad kai orgs OpenTofu pe migrate hue; dono ka HCL almost same.
- Azure-only enterprises aksar Bicep + Azure Verified Modules; mixed shops Terraform AVM modules.

## 14. Best practices

- `required_version` aur provider versions pin; `.terraform.lock.hcl` commit karo.
- Variables pe types + validation; secrets variables mein mat do (Key Vault/OIDC).
- Plan file save karke wahi apply karo.
- `prevent_destroy` critical resources pe; plan review mein `-/+` dhoondo.
- `fmt`, `validate`, `tflint`, `checkov` CI mein.
- Naming deterministic (hash suffix), random har plan pe nahi.

## 15. Beginner interview questions

### Q1. Terraform provider kya hai?
Plugin jo kisi platform ki API (Azure, GitHub) se baat karke resources manage karta hai.

### Q2. `terraform plan` aur `apply` mein farak?
Plan sirf dikhata hai kya badlega; apply actually changes karta hai.

### Q3. Terraform aur Bicep mein ek bada farak?
Terraform multi-cloud hai aur state file rakhta hai; Bicep Azure-only aur ARM khud state rakhta hai.

### Q4. OpenTofu kya hai?
Terraform ka open-source (MPL 2.0) community fork, Linux Foundation/CNCF ke under, almost same commands.

## 16. Advanced interview questions

### Q1. Implicit vs explicit dependencies?
Resource attributes ke reference se implicit graph banta hai; `depends_on` sirf hidden dependencies ke liye (jaise role assignment ke baad hi app start) — zyada use parallelism kam karta hai.

### Q2. ForceNew / replace ka risk kaise manage karte ho?
Plan mein `-/+` review, `prevent_destroy`, `create_before_destroy` lifecycle, `moved` blocks (refactor bina recreate), aur critical data ka backup.

### Q3. BUSL license change ka practical asar?
Internal infra ke liye Terraform use continue ho sakta hai; Terraform pe based competing products/services restricted; open-source requirement wale orgs OpenTofu chunte hain.

## 17. Hands-on assignment

- [ ] `samples/ems-advanced/terraform` apni machine pe `terraform init -backend=false` + `validate` karo — koi schema error aaye to fix karo.
- [ ] Bicep (Azure module) aur Terraform version ke same resources ki tulna table banao.
- [ ] `prevent_destroy` Key Vault pe add karke naam badal ke plan dekho.
- [ ] OpenTofu install karke same code pe `tofu validate` chalao.

## 18. Revision notes

- Terraform = IaC with HCL + providers + state; init → plan → apply.
- Latest tag v1.17.3 (BUSL 1.1); OpenTofu v1.13.11 (MPL 2.0); azurerm v5.16.0.
- Bicep Azure-only, no state file; Terraform multi-cloud, state file.
- Plan symbols: + ~ -/+ -; replace sabse khatarnak.
- Validation blocks, version pins, lock file.
- Is workspace mein Terraform nahi chala; HCL parse real, plan simulated.
