# EMS advanced DevOps (EMS project step 16)

Advanced DevOps module ke lessons in files pe based hain.

| Path | Kya hai |
| --- | --- |
| `terraform/` | EMS Azure base (RG, Log Analytics module, ACR, Key Vault) — azurerm `~> 5.16`, remote state backend, env tfvars; `bad/` checkov ke liye |
| `gitops/` | Argo CD AppProject + Applications (stg auto-sync, prod manual), Kustomize base + stg/prod overlays |
| `rollouts/` | Argo Rollouts canary (Gateway API plugin) + Prometheus AnalysisTemplate |
| `db-migrations/` | Expand/contract zero-downtime column rename (PostgreSQL demo; EMS prod SQL Server — pattern same) |
| `security/` | Checkov custom policy, bad secrets file, demo requirements (SBOM) |
| `reliability/` | Fake EMS API with chaos injection, Locust load test |
| `capstone/` | `ems-release.yml` end-to-end pipeline (SHA-pinned actions), sample `deployments.json` |
| `scripts/` | `hcl_inventory.py`, `promote.py`, `canary_analysis.py`, `rto_rpo.py`, `dora_metrics.py` |

## Kya actually test hua (academy workspace, 13 Dec 2026)

- HCL parse (bc-python-hcl2 via checkov) — 0 errors; broken file pakdi gayi.
- checkov 3.4.14 terraform: bad 25 failed / 6 passed; EMS terraform 10 failed / 6 passed (zyada tar Premium-SKU / private networking findings — lesson mein triage).
- kubernetes-validate (Argo CD/Rollouts CRDs → WARN), `promote.py` diff.
- PostgreSQL 16.15 expand/contract demo — old aur new app versions dono sahi likhte rahe; contract ke baad sirf `phone_number`.
- cyclonedx-bom 9.0.2 SBOM (CycloneDX 1.6), detect-secrets 1.5.0 (storage key pakdi, SQL password **miss** hua), checkov custom policy CKV2_EMS_1.
- Locust 2.48.0 load test: baseline 136 rps / 0% fail → chaos (20% errors + 300 ms) 43 rps / 19.8% fail.
- `canary_analysis.py` live Prometheus (2.45.3) pe: employees route PASS, salary route FAIL → abort.
- actionlint + zizmor: pehle SC2034 + 4 findings (github-app, artipacked) → fix ke baad clean.
- `rto_rpo.py`, `dora_metrics.py`.
- PostgreSQL `pg_dump` → `pg_restore` restore drill (4 rows + schema verify).
- Degraded fake API diagnosis (`curl -w` timings, status counts, `ss`).

## Kya test NAHI hua

- `terraform init/plan/apply` (releases.hashicorp.com blocked; provider schema validation nahi hua).
- Argo CD / Argo Rollouts / Flux cluster pe; Kustomize overlays render.
- `npm audit` (audit endpoint is workspace se reachable nahi tha).
- cosign signing, Trivy scan, Azure Chaos Studio, Velero, Kyverno, Azure SQL failover groups.
- Poora `ems-release.yml` GitHub/Azure pe run (sirf actionlint + zizmor se lint hua); .NET diagnostics tools (`dotnet-counters/trace/dump` — .NET SDK nahi tha).
