---
slug: terraform-state-modules-and-ci
title: Terraform state, modules aur CI — remote backend, locking, drift, checkov aur PR plans
module: advanced-devops
difficulty: beginner
order: 2
estimatedMinutes: 60
prerequisites: [terraform-fundamentals, cd-to-azure-with-oidc]
projectStep: null
officialDocs:
  - https://developer.hashicorp.com/terraform/language/state
  - https://developer.hashicorp.com/terraform/language/backend/azurerm
  - https://developer.hashicorp.com/terraform/language/modules
  - https://learn.microsoft.com/en-us/azure/developer/terraform/store-state-in-azure-storage
  - https://www.checkov.io/2.Basics/CLI%20Command%20Reference.html
lastVerified: 2026-12-13
---

## 1. What is it?

Terraform ke production use ke teen pillars:

**1. State** — `terraform.tfstate` JSON file: har resource ka Azure ID, attributes, dependencies. Terraform plan isi se compare karta hai. State mein **secrets bhi plain text** ho sakte hain (jaise generated passwords, connection strings).

- **Local state** (laptop pe file) — sirf seekhne ke liye.
- **Remote backend** — Azure Storage blob (`backend "azurerm"`), HCP Terraform, S3... Team share karti hai, **locking** se do log ek saath apply nahi kar sakte (Azure blob lease lock).

**2. Modules** — reusable folder (inputs = variables, outputs). Local (`./modules/observability`), Git (`git::https://...?ref=v1.2.0`), ya registry (Azure Verified Modules — `Azure/avm-res-...`). Version pin zaroori.

**3. CI/CD for infra** — PR pe `fmt` + `validate` + security scan (**checkov**) + `plan` (comment mein); merge pe approved plan `apply`, OIDC se (koi client secret nahi).

## 2. Why do we need it?

- Laptop pe state = team member ka laptop gaya, state gaya; do log ek saath apply = corrupted state.
- Har environment ke liye copy-paste .tf = drift aur bugs; modules se ek definition.
- Insecure infra (public storage, admin user on ACR, TLS 1.0) PR mein hi pakadna — production audit se pehle.
- Koi bhi "kisi ki machine se" prod apply na kare — sirf pipeline se, review ke baad.

## 3. What problem does it solve?

1. **Shared, locked state** — concurrency safe.
2. **State security** — encrypted storage, RBAC, versioning/soft delete.
3. **Reuse** — modules, environments ke liye tfvars/workspaces.
4. **Shift-left security** — checkov/tflint/trivy policies PR pe.
5. **Auditability** — har change PR + plan + apply log.

## 4. Simple Hinglish explanation

**Azure backend setup:** ek alag resource group `rg-ems-tfstate` mein storage account (bootstrap ek baar, aksar CLI/Bicep se — chicken-egg), container `tfstate`, aur har environment ka alag key: `ems-stg.tfstate`, `ems-prod.tfstate`. Storage pe: versioning + soft delete on, public access off, Entra ID auth (`use_azuread_auth = true`) — CI identity ko sirf `Storage Blob Data Contributor`.

```hcl
backend "azurerm" {
  use_azuread_auth = true
}
# values: terraform init -backend-config=env/stg.backend.hcl
```

**Environments: tfvars vs workspaces vs folders:** EMS mein ek code + per-env `tfvars` + per-env backend key — simple aur explicit. Terraform CLI workspaces bhi option, lekin galat workspace pe apply ka risk; bade setups mein per-env folders/stacks (Terragrunt, Terraform Stacks).

**Drift:** kisi ne portal se ACR ka SKU badla → next plan mein `~ sku: "Premium" -> "Standard"` dikhega. Scheduled `terraform plan -detailed-exitcode` (exit 2 = changes) se nightly drift alert.

**State commands (sambhal ke):** `terraform state list`, `state show`, `state mv` (ab `moved {}` block better), `state rm` (Terraform se "bhulao", Azure mein rehne do), `import {}` block (existing resource adopt).

**Checkov on Terraform:** 1000+ built-in policies (CKV_AZURE_*). Har finding sach mein fix karni zaroori nahi — **triage**: kuch Premium SKU/private networking maangte hain jo stg ke liye overkill; aise findings ko reason ke saath skip (`#checkov:skip=CKV_AZURE_233: stg Standard SKU, zone redundancy prod-only`) ya environment-specific policy.

## 5. Normal-life example

```analogy
Bank ka ledger jo branch ke locker mein hai               → remote state (Azure Storage)
Ek time pe sirf ek cashier ledger likhe (lock)            → state locking
Ledger mein account numbers + kuch PIN bhi likhe hain      → state mein secrets — tijori mein rakho
Standard form jo har branch use kare                       → module
Auditor ki checklist                                       → checkov policies
Cash counting bina manager sign ke nahi                    → apply sirf approved PR ke baad
```

Farak: bank ledger insaan dhyan se rakhta hai; Terraform state ko RBAC, versioning aur encryption chahiye — warna ek galat `state rm` ya leak bhaari padta hai.

## 6. Software development example

EMS module call (`main.tf`) aur module (`modules/observability/main.tf`):

```hcl
module "observability" {
  source            = "./modules/observability"
  name              = local.name
  retention_in_days = var.environment == "prod" ? 90 : 30
  # ...
}
```

Infra PR workflow (GitHub Actions, sketch):

```yaml
jobs:
  plan:
    runs-on: ubuntu-latest
    permissions: { contents: read, id-token: write, pull-requests: write }
    env: { ARM_USE_OIDC: "true", ARM_CLIENT_ID: "${{ vars.AZURE_CLIENT_ID }}", ARM_TENANT_ID: "${{ vars.AZURE_TENANT_ID }}", ARM_SUBSCRIPTION_ID: "${{ vars.AZURE_SUBSCRIPTION_ID }}" }
    steps:
      - uses: actions/checkout@<sha>
      - uses: hashicorp/setup-terraform@<sha>
      - run: terraform init -backend-config=env/stg.backend.hcl
      - run: terraform fmt -check && terraform validate
      - run: pip install checkov && checkov -d . --framework terraform --compact
      - run: terraform plan -var-file=env/stg.tfvars -out=stg.plan -no-color | tee plan.txt
      # plan.txt PR comment mein; apply job `environment: stg` approval ke saath
```

## 7. Architecture diagram

Diagram infra changes ka safe flow dikhata hai — PR se state tak.

```mermaid
flowchart LR
    DEV["Engineer: .tf change"] --> PR["Pull request"]
    PR --> CI["CI: fmt, validate, tflint, checkov, plan (OIDC)"]
    CI -->|"plan comment"| REV["Review: + ~ -/+ -"]
    REV -->|"merge + environment approval"| APPLY["Apply job (saved plan)"]
    APPLY -->|"lease lock"| STATE[("Azure Storage: ems-stg.tfstate (versioned, Entra auth)")]
    APPLY --> AZ["Azure resources"]
    NIGHT["Nightly plan -detailed-exitcode"] -->|"exit 2 = drift"| ALERT["Drift alert / issue"]
    NIGHT --> STATE
```

## 8. Step-by-step working process

```visual-steps
1. Bootstrap: rg-ems-tfstate + storage (versioning, soft delete, no public access) + container
2. CI identity (federated credential) ko Storage Blob Data Contributor + target RG pe Contributor
3. backend "azurerm" + per-env backend-config files
4. Repeated pieces → modules (versioned)
5. PR pipeline: fmt/validate/checkov/plan → comment
6. Merge → apply job (environment approval) with saved plan
7. Nightly drift detection; findings triage (fix ya documented skip)
```

## 9. Installation and configuration

- `checkov` (pip install checkov — free, Apache 2.0), `tflint` (GitHub releases), `terraform-docs` (module README auto).
- HashiCorp actions: `hashicorp/setup-terraform` (SHA pin karo — supply chain lesson).
- State storage: Azure Storage Standard LRS/ZRS — cost bahut kam; versioning + soft delete on.
- HCP Terraform (paid tiers; free tier limits ke saath) — remote runs, policy (Sentinel/OPA), private registry — agar managed chahiye.
- Azure Verified Modules (AVM) — Microsoft maintained Terraform/Bicep modules (free).

## 10. Practical commands and code

Security scan — jaan-boojh ke galat Terraform aur EMS Terraform dono pe (real):

```bash
checkov -d terraform/bad --framework terraform --compact --quiet
checkov -d terraform --skip-path terraform/bad --framework terraform --compact --quiet
# Terraform machine pe:
terraform state list
terraform plan -var-file=env/stg.tfvars -detailed-exitcode; echo $?
```

## 11. Expected output

Checkov — **real runs** (checkov 3.4.14):

```terminal
#! recorded: checkov 3.4.14 --framework terraform on samples/ems-advanced (academy workspace), 13 Dec 2026
$ checkov -d terraform/bad --framework terraform --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks"; echo "exit=${PIPESTATUS[0]}"
Passed checks: 6, Failed checks: 25, Skipped checks: 0
Check: CKV_AZURE_233: "Ensure Azure Container Registry (ACR) is zone redundant"
Check: CKV_AZURE_237: "Ensure dedicated data endpoints are enabled."
Check: CKV_AZURE_164: "Ensures that ACR uses signed/trusted images"
Check: CKV_AZURE_137: "Ensure ACR admin account is disabled"
Check: CKV_AZURE_165: "Ensure geo-replicated container registries to match multi-region container deployments."
Check: CKV_AZURE_166: "Ensure container image quarantine, scan, and mark images verified"
Check: CKV_AZURE_139: "Ensure ACR set to disable public networking"
Check: CKV_AZURE_167: "Ensure a retention policy is set to cleanup untagged manifests."
Check: CKV_AZURE_163: "Enable vulnerability scanning for container images."
Check: CKV_AZURE_59: "Ensure that Storage accounts disallow public access"
Check: CKV_AZURE_206: "Ensure that Storage Accounts use replication"
Check: CKV_AZURE_190: "Ensure that Storage blobs restrict public access"
Check: CKV_AZURE_33: "Ensure Storage logging is enabled for Queue service for read, write and delete requests"
Check: CKV_AZURE_44: "Ensure Storage Account is using the latest version of TLS encryption"
Check: CKV_AZURE_109: "Ensure that key vault allows firewall rules settings"
Check: CKV_AZURE_189: "Ensure that Azure Key Vault disables public network access"
Check: CKV_AZURE_110: "Ensure that key vault enables purge protection"
Check: CKV_AZURE_42: "Ensure the key vault is recoverable"
Check: CKV2_AZURE_47: "Ensure storage account is configured without blob anonymous access"
Check: CKV2_AZURE_38: "Ensure soft-delete is enabled on Azure storage account"
Check: CKV2_AZURE_40: "Ensure storage account is not configured with Shared Key authorization"
Check: CKV2_AZURE_33: "Ensure storage account is configured with private endpoint"
Check: CKV2_AZURE_41: "Ensure storage account is configured with SAS expiration policy"
Check: CKV2_AZURE_32: "Ensure private endpoint is configured to key vault"
Check: CKV2_AZURE_1: "Ensure storage for critical data are encrypted with Customer Managed Key"
exit=1
$ checkov -d terraform --skip-path terraform/bad --framework terraform --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks"; echo "exit=${PIPESTATUS[0]}"
Passed checks: 6, Failed checks: 10, Skipped checks: 0
Check: CKV_AZURE_233: "Ensure Azure Container Registry (ACR) is zone redundant"
Check: CKV_AZURE_237: "Ensure dedicated data endpoints are enabled."
Check: CKV_AZURE_164: "Ensures that ACR uses signed/trusted images"
Check: CKV_AZURE_165: "Ensure geo-replicated container registries to match multi-region container deployments."
Check: CKV_AZURE_166: "Ensure container image quarantine, scan, and mark images verified"
Check: CKV_AZURE_139: "Ensure ACR set to disable public networking"
Check: CKV_AZURE_167: "Ensure a retention policy is set to cleanup untagged manifests."
Check: CKV_AZURE_109: "Ensure that key vault allows firewall rules settings"
Check: CKV_AZURE_189: "Ensure that Azure Key Vault disables public network access"
Check: CKV2_AZURE_32: "Ensure private endpoint is configured to key vault"
exit=1
```

Triage — ye real findings hain, aur sab "bug" nahi:

- Bad file ki **asli khatarnak** cheezein EMS code mein already theek hain: ACR admin user (CKV_AZURE_137), Key Vault purge protection (CKV_AZURE_110), recoverable (CKV_AZURE_42) — EMS mein pass.
- EMS ke 10 bache findings mein se kai **Premium SKU features** hain (zone redundancy, geo-replication, dedicated data endpoints, quarantine, retention policy) — stg Standard SKU pe possible hi nahi; prod (`acr_sku = "Premium"`) ke liye plan karo.
- **Network isolation** (ACR/Key Vault public access off, private endpoints, firewall) — production ke liye sahi requirement; Azure module ke production networking lesson ke hisaab se prod mein add karo.
- Decision ko code mein likho: prod mein fix, stg mein `#checkov:skip=<ID>: <reason>` — silent ignore nahi.

## 12. Common errors and solutions

```callout-mistake
Error: "Error acquiring the state lock ... state blob is already locked"
Kyun: Doosra apply chal raha hai, ya pichla run crash hua aur lease nahi chhoota.
Solution: Pehle confirm karo koi run chal nahi raha; phir `terraform force-unlock <LOCK_ID>` — sambhal ke. CI mein concurrency group.
```

```callout-mistake
Galti: terraform.tfstate Git mein commit
Kyun: State mein secrets + team conflicts.
Solution: .gitignore (`*.tfstate*`, `.terraform/`), remote backend; leak hua to secrets rotate.
```

```callout-mistake
Galti: Checkov ke saare findings `--skip-check` se band kar diye taaki CI green ho
Kyun: Asli risks (public storage, TLS 1.0) bhi chhup gaye.
Solution: Finding-by-finding triage; inline skip reason ke saath; prod ke liye stricter policy.
```

## 13. Industry-level usage

- Remote state + locking + PR plans har serious Terraform setup ka baseline.
- Policy-as-code (checkov, OPA/conftest, Sentinel, HCP Terraform run tasks) infra PRs pe.
- Drift detection scheduled; portal write access production mein restricted.
- Module registries (AVM, internal) aur versioned releases.

## 14. Best practices

- Remote backend: versioning, soft delete, Entra auth, private access.
- Per-env state keys; least-privilege CI identities.
- Modules versioned; `moved`/`import` blocks for refactors.
- PR plan, approved apply, saved plan file.
- Security scan triage with documented skips.
- Nightly drift detection.

## 15. Beginner interview questions

### Q1. Terraform state kyun zaroori hai?
Code ke resources ko real cloud objects se map karta hai; plan isi se diff nikalta hai.

### Q2. Remote backend ka fayda?
Team sharing, locking, durability aur access control.

### Q3. Terraform module kya hai?
Resources ka reusable folder jisme inputs (variables) aur outputs hote hain.

### Q4. Checkov kya karta hai?
IaC (Terraform, Kubernetes, etc.) ko security/best-practice policies ke against statically scan karta hai.

## 16. Advanced interview questions

### Q1. State file mein secrets ka risk kaise kam karoge?
Remote encrypted backend, strict RBAC, secrets generate karne ki jagah Key Vault/managed identity, sensitive outputs, aur ephemeral resources/values (newer Terraform/OpenTofu features) jahan possible.

### Q2. Drift detect aur handle kaise?
Scheduled plan with `-detailed-exitcode`; drift pe ticket; ya to code update karo (intended change) ya apply se revert; portal write access limit karo.

### Q3. Checkov findings ko environments ke hisaab se kaise handle karoge?
Base policy set sab pe, prod ke liye extra (private endpoints, Premium features); inline skips reason ke saath; custom policies org rules ke liye; trend track karo.

## 17. Hands-on assignment

- [ ] `checkov -d terraform` chalao aur har EMS finding ko "fix in prod / skip with reason / fix now" mein classify karo.
- [ ] State storage account ka Bicep ya CLI bootstrap script likho (versioning + soft delete).
- [ ] Ek inline `#checkov:skip` add karke dobara scan karo — Skipped count dekho.
- [ ] PR plan workflow (section 6) apni repo mein add karo (OIDC ke saath).

## 18. Revision notes

- State = mapping + attributes (secrets bhi); remote backend + locking.
- Azure backend: storage blob, lease lock, Entra auth, per-env keys.
- Modules: local/Git/registry, versioned.
- CI: fmt, validate, checkov, plan comment → approved apply.
- Real checkov: bad 25 failed; EMS 10 failed (Premium/networking) → triage.
- Drift: nightly plan -detailed-exitcode.
