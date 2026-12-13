# EMS — Azure samples (module: Microsoft Azure, EMS step 12)

| Path | Kya |
| --- | --- |
| `infra/main.bicep` + `infra/modules/*.bicep` | EMS environment: Log Analytics + App Insights, ACR, Key Vault (RBAC, API 2026-02-01), Azure SQL (Entra-only, free offer), Container Apps (workload profiles) + user-assigned identity + role assignments |
| `infra/stg.bicepparam` | Staging parameters (admin group object id apna daalo) |
| `infra/appservice.bicep` | App Service (.NET 10 Linux) alternative |
| `infra/bicepconfig.json` | Linter rules |
| `.github/workflows/infra.yml` | PR: lint / build / what-if; main: deploy staging (OIDC) |
| `bad-examples/bad-sql.bicep` | Jaan-boojh ke galat (linter practice) — deploy mat karna |
| `scripts/free_grants.py`, `scripts/plan_prod_vnet.py` | Free-grant usage maths, prod VNet IP plan |

## Kya test hua, kya nahi (12 Dec 2026)

- **Tested:** Bicep CLI 0.49.2 — `lint` (0 warnings after API-version fixes), `build`, `build-params`; bad example errors;
  Azure CLI 2.94.1 offline (`--help`, not-logged-in error); actionlint on `infra.yml`; Python scripts.
- **NAHI chalaya:** koi Azure deployment / what-if / resource creation (subscription aur login nahi tha), Azure Portal,
  KQL queries, .NET app code (SDK download blocked). Lessons mein inke outputs SIMULATED hain.

Deploy (apni subscription pe):

    az deployment group what-if -g rg-ems-stg -f infra/main.bicep -p infra/stg.bicepparam
    az deployment group create  -g rg-ems-stg -f infra/main.bicep -p infra/stg.bicepparam
