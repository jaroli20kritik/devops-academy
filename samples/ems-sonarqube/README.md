# EMS — SonarQube samples (module: SonarQube)

| File | Lesson / EMS step |
| --- | --- |
| `.github/workflows/sonarqube.yml` | sonarqube-in-github-actions (**EMS step 10**) — .NET: dotnet-sonarscanner 12.1.0 + dotnet-coverage, quality gate wait |
| `docker-compose.sonarqube.yml` | sonarqube-editions-and-setup — Community Build + PostgreSQL lab |
| `web-sample/` | JS frontend sample: `eslint.config.mjs` (eslint-plugin-sonarjs), `sonar-project.properties`, coverage demo (`src/leave.js`, `test/`) |
| `csharp-sample/` | Jaan-boojh ke duplicate code aur SQL injection wala C# (lessons ke liye — production mein mat likhna) |
| `scripts/` | precheck.sh (host limits), debt_rating.py, gate_status.py (+ handwritten `sample-project-status.json`), sqli_demo.py (SQLite), churn_hotspots.sh |

## Kya test hua, kya nahi (12 Dec 2026)

- **Tested (asli run):** eslint-plugin-sonarjs 4.2.3 (ESLint 9.39.5) on `web-sample`, jscpd 5.4.3 on `csharp-sample`,
  Node 22 test coverage + LCOV, `docker compose config` (CLI only), `precheck.sh`, saare Python / bash scripts,
  `pg_dump` / `pg_restore` (PostgreSQL 16, demo table), actionlint + zizmor on the workflow, churn script on dotnet/eShop history.
- **NAHI chalaya:** SonarQube server / Cloud (download host blocked, Docker daemon nahi), `dotnet sonarscanner`
  (NuGet blocked), Visual Studio extension. In lessons mein inke outputs SIMULATED likhe hain.

`web-sample` ke liye: `npm i -D eslint eslint-plugin-sonarjs` phir `npx eslint src`.
