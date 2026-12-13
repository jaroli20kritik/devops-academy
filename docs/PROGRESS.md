# Development Progress

Last updated: 13 Dec 2026 (Phase 4)

## Phase status

| Phase | Status |
| --- | --- |
| Planning — architecture, schema, folder structure, phase plan | Done, approved 10 Dec 2026 |
| Phase 1 — Foundation | Done |
| Phase 2 — Platform core (React, API, auth, DB, dashboard, Docker Compose) | Done — frontend tested; API code written, not yet compiled (see below) |
| Phase 3a — Docker pilot module | Done — 15 lessons, 8 chapters, 65 quiz questions; quality approval pending |
| Phase 3b — Remaining modules | Completed — Visual Studio 2026 (13) + Git aur GitHub (14) + Linux (14) + Networking (13) + GitHub Actions (14) + SonarQube (13) + Azure (13) + Kubernetes aur Helm (13) + Prometheus aur Grafana (13) + Advanced DevOps (13 lessons) done; saare 11 modules complete |
| Phase 4 — Quiz, terminal, playground, assignments, glossary, interview | Done (frontend) — 69 chapter quizzes, 4-mode simulated terminal (165 commands, 13 challenges), 11 playground examples, 139 glossary terms, 99 interview questions, 749 assignment tasks; server-side quiz scoring pending |
| Phase 5 — Employee Management System project | Not started |
| Phase 6 — Testing and polish | Not started |

## Phase 4 — Interactive features (completed, frontend)

| Feature | Route | Kya hai |
| --- | --- | --- |
| Quiz engine | `/quiz`, `/quiz/:module/:chapter` | Level filter, ek screen pe ek question, turant explanation, score, galat answers review, "sirf galat wale dobara", best score + dashboard pe recent scores (localStorage) |
| Simulated terminal | `/terminal?mode=git\|docker\|kubectl\|linux` | 165 commands (Git 48, Linux 46, Docker 39, kubectl 32), state-aware variants, 13 guided challenges, explanation + common errors + lesson link, history ↑↓, Tab completion; **SIMULATED** label page aur terminal dono pe |
| Code playground | `/playground` | Monaco (bundled, CDN nahi), 11 examples (C#, Dockerfile, Compose, Actions, K8s, PromQL rule, Bicep, Terraform, Bash, JSON), explanation click → line highlight, edit/reset/copy, exercises (hint/solution); **NOT EXECUTED** label; har example pe check status |
| Glossary | `/glossary` | 139 terms, A–Z, search, module filter, lesson links; site search mein bhi |
| Interview prep | `/interview` | 99 questions (har module 3 basic + 3 intermediate + 3 scenario), show/hide, "practice kiya" tick |
| Assignments | `/assignments` | Har lesson ke section 17 se 749 tasks, module-wise checklist (localStorage) |

Validator naye content ko bhi check karta hai: terminal challenges engine mein replay hote hain (har hint expected command tak pahunchna chahiye), playground line ranges, saare lesson/module links. Is check ne do asli galtiyan pakdi (Linux variants ka order, `git restore` ka missing case).

**Tested:** content:check 0 errors; Vitest 51 passed (quiz logic, terminal engine + saare 4 modes ke challenges, page tests); Playwright 14 passed (desktop 1366×860 + mobile 390×844, asli Chrome, production build); build OK; screenshots check kiye.

**Playground examples ka check (RECORDED vs not):** Bash script asli run (shellcheck clean); GitHub workflow actionlint exit 0; K8s Deployment kubernetes-validate pass; Prometheus rule promtool SUCCESS; Bicep `bicep build` 0 warnings (API versions linter ke kehne pe 2025-03-01 kiye); Terraform HCL parse OK; Compose yamllint. **Not run:** C# (compile nahi — .NET SDK nahi), Dockerfile/Compose (Docker daemon nahi), Terraform plan, Azure deploy.

**Terminal outputs ka source:** Git aur Linux outputs ka format asli runs (git 2.43, bash) se liya; Docker/kubectl outputs lessons ke conventions (ems-api:1.0, 5000:8080, kind-ems, v1.36.1, Helm v4.3.3) ke hisaab se likhe — sab SIMULATED labelled.

**Pakdi galtiyan:** Monaco sirf dikhne wali lines render karta hai (e2e test galat assume kar raha tha); Vite 8 ek project pe ek hi preview server chalne deta hai (`--bypass-lock` test config mein); explanation text mein lambe naam overflow + raw backticks (ab inline code); interview questions module order mein nahi the; glossary A–Z bar mobile pe sticky jagah kha raha tha.

## Phase 3b — Advanced DevOps module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Terraform | Terraform fundamentals (licensing: BUSL vs OpenTofu), state + modules + CI | 9 |
| Beginner | GitOps | GitOps with Argo CD (Flux comparison), environment promotion aur config | 9 |
| Intermediate | Deployment strategies | Blue-green/canary/feature flags, progressive delivery with Argo Rollouts, zero-downtime DB migrations (expand/contract) | 9 |
| Intermediate | DevSecOps | Supply chain security (SBOM, signing, SLSA v1.2, Trivy incident Mar 2026), policy as code aur secret scanning | 9 |
| Advanced | Reliability | High availability aur disaster recovery (RTO/RPO, restore drill), chaos engineering aur load testing | 9 |
| Advanced | Production excellence | Production troubleshooting, EMS capstone end-to-end pipeline (**EMS step 16**) | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 148 lessons total), Vitest 24 passed, script tests 10 pass, build OK, render check 13/13 OK.

**Naye repo files:** `samples/ems-advanced/` (terraform + bad examples, gitops base/overlays + Argo CD apps, rollouts + AnalysisTemplate, db-migrations expand/contract, security policies + bad files, reliability fake API + locustfile, capstone `ems-release.yml` + deployments.json, scripts hcl_inventory/promote/canary_analysis/rto_rpo/dora_metrics, README).

**Tested (RECORDED):** HCL parse, checkov 3.4.14 (terraform bad/EMS, custom CKV2_EMS_1), kubernetes-validate + yamllint, promote.py diff, PostgreSQL 16.15 expand/contract + pg_dump/pg_restore drill, cyclonedx-bom SBOM, detect-secrets (SQL password miss), Locust baseline vs chaos, canary_analysis.py vs live Prometheus (PASS/abort), rto_rpo.py, dora_metrics.py, actionlint + zizmor before/after, degraded API diagnosis (curl/ss).

**Not tested (SIMULATED):** terraform init/plan/apply (releases.hashicorp.com blocked), Argo CD/Rollouts/Flux/Kyverno on cluster, cosign/Trivy, Azure (SQL failover groups, Chaos Studio, Load Testing), Velero, .NET diagnostics tools, `npm audit` (endpoint unreachable), full workflow run on GitHub.

**Pakdi galtiyan:** python-hcl2 8.x ne checkov ka `hcl2` module overwrite karke tod diya (bc-python-hcl2 0.4.5 reinstall); `psql` default DB missing (`-d postgres`); zizmor 2 high + 2 medium (App token permissions, persist-credentials) + actionlint SC2034 fix kiye; recorded block se `exit=1` line chhoot gayi thi — verbatim wapas ki; teen lessons 1200 words se chhote the.

Facts jo 13 Dec 2026 ko verify kiye: Terraform v1.17.3 (BUSL 1.1 since 1.6), OpenTofu v1.13.11 (MPL 2.0, CNCF Sandbox), azurerm v5.16.0, Argo CD v3.6.6, Argo Rollouts v1.11.0, Flux v2.10.2, cosign v3.1.6, Trivy v0.77.0, Kyverno v1.20.0, k6 v2.4.0, Velero v1.19.0, DORA 5 metrics (rework rate), SLSA v1.2 Source track, Trivy supply-chain incident 19 Mar 2026 (CVE-2026-33634), action SHAs (README/workflow mein).

## Phase 3b — Prometheus aur Grafana module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Observability basics | Monitoring vs observability (RED/USE, SLI/SLO), Prometheus architecture aur setup | 9 |
| Beginner | Metrics aur PromQL | Metric types + .NET OpenTelemetry instrumentation, PromQL basics | 9 |
| Intermediate | Grafana | Grafana setup aur data sources (OSS / Cloud / Azure Managed), EMS dashboard as code | 9 |
| Intermediate | Alerting | Alerting rules aur Alertmanager, EMS monitoring stack (**EMS step 15**) | 9 |
| Advanced | Kubernetes monitoring aur SLOs | kube-prometheus-stack on AKS + Azure managed Prometheus, SLOs aur burn-rate alerts | 9 |
| Advanced | Scale aur operations | Logs/traces with OpenTelemetry (Loki, Tempo), cardinality + long-term storage, troubleshooting aur on-call | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 135 lessons total), Vitest 24 passed, script tests 10 pass, build OK, render check 13/13 OK.

**Naye repo files:** `samples/ems-monitoring/` (demo app, prometheus config + rules + unit tests, alertmanager, grafana provisioning + dashboard, docker-compose.monitoring.yml, k8s ServiceMonitor/PrometheusRule/kps values, otel trace demo, dotnet snippet, scripts, bad-examples, README).

**Tested (RECORDED):** Ubuntu packages Prometheus/promtool 2.45.3 + Alertmanager/amtool 0.26.0 (3.x binaries download allowed nahi) — check config/rules (bad files rejected), `promtool test rules` 3 SUCCESS + deliberate failure, amtool check-config + routes test, live stack (targets, PromQL, recording rules, EmsSalaryRunSlow pending→firing→Alertmanager→silence, webhook failure due to missing secret, app stop → EmsApiDown + inhibition), dashboard 11/11 queries live, slo_budget.py, make_prometheusrule.py, compose config password guard, cardinality bomb (90,000 lines / 6.3 MB), opentelemetry-sdk 1.46.1 trace demo, kubernetes-validate (ServiceMonitor CRD WARN).

**Not tested (SIMULATED):** Grafana UI/API, compose `up` with 3.x images, .NET OTel code, kube-prometheus-stack on cluster, OTel Collector/Loki/Tempo, Azure managed Prometheus/Grafana.

**Pakdi galtiyan:** compose `| tail` pipe ne exit code chhupaya (lesson mein pipefail sabak); recorded output ko edit na karne ka rule — pehle draft mein exit line hatayi thi, wapas verbatim ki; ek lesson ka section 10 chhota tha.

Facts jo 12 Dec 2026 ko verify kiye: Prometheus latest tag v3.17.0, 3.13 LTS (31 Jul 2027 tak), 3.0 Nov 2024; Grafana 13 (Apr 2026, Git Sync GA, dynamic dashboards default), tag v13.4.0; Alertmanager v0.35.1; kube-prometheus-stack 96.2.1 (OCI ghcr); Loki 3.7.x, Alloy 1.22.x; Grafana Cloud free tier (10k series, 50 GB logs, 14 din); Azure Managed Grafana Essential tier deprecated, Standard for new; OpenTelemetry.Exporter.Prometheus.AspNetCore prerelease only; `az aks update --enable-azure-monitor-metrics`.

## Phase 3b — Kubernetes aur Helm module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Kubernetes foundations | Kubernetes kya hai (architecture, versions), Local cluster (kind / Docker Desktop) aur kubectl | 9 |
| Beginner | Core workloads | Pods, ReplicaSets aur Deployments (rolling update, rollback), Services aur cluster DNS | 9 |
| Intermediate | Configuration aur health | ConfigMaps aur Secrets, Probes / resources / HPA, EMS on Kubernetes manifests (**EMS step 13**) | 9 |
| Intermediate | Helm | Helm 4 fundamentals, EMS Helm chart likhna (**EMS step 14**) | 9 |
| Advanced | Traffic aur security | Gateway API aur ingress-nginx retirement, RBAC / Pod Security / NetworkPolicy | 9 |
| Advanced | Production AKS | AKS tiers + Bicep + Workload Identity + Key Vault CSI, StatefulSets / Jobs / upgrades / troubleshooting | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 122 lessons total), Vitest 24 passed, script tests 10 pass, build OK, render check 13/13 OK.

**Naye repo files:** `samples/ems-kubernetes/` — k8s/base (Namespace PSA restricted, SA, ConfigMap, Deployment, Service, HPA, PDB, NetworkPolicy, kustomization), k8s/gateway, k8s/keyvault overlay, k8s/dev-sql StatefulSet, helm/ems chart (values + schema + stg/prod + tests), infra/aks.bicep + workload-identity.bicep, bad-examples, scripts (rollout_math, node_fit, check_values, semantic_check), `.github/workflows/k8s-validate.yml`, `.yamllint`, README.

**Tested (RECORDED):** kubernetes-validate 1.37.0 (`-k 1.36.0 --strict`, sab base + dev-sql manifests pass; removed API par sirf WARN + exit 0; selector-mismatch file "passed"; HTTPRoute CRD schema missing WARN), semantic_check.py (bad files 9 problems, good 0), yamllint 1.38.0 (0), checkov 3.4.14 (bad Deployment 20 failed; EMS base 91 passed / 1 failed CKV_K8S_35 / 2 skipped with reasons; soft-fail run exit 0), check_values.py + jsonschema (stg/prod OK, bad overlay 4 errors), rollout_math.py, node_fit.py, actionlint 1.7.12 on k8s-validate.yml (zizmor: 2 unpinned-uses), Bicep 0.49.2 (aks.bicep `2024-09-01` → warning exit 0 → `2026-08-01` clean; build output se properties verify).

**Not tested (SIMULATED):** koi Kubernetes cluster nahi (k3s/kwok download auto mode ne block kiya; Docker daemon nahi) — saare kubectl outputs simulated. **Helm binary install nahi hua** (get.helm.sh aur Go module proxy blocked) — `helm lint/template/install/test` kabhi nahi chale; chart ka pehla real lint aapki machine/CI pe. keyvault overlay render nahi hua; AKS what-if/deploy nahi.

**Pakdi galtiyan:** NetworkPolicy pehle `aks-istio-ingress` namespace se allow kar rahi thi — Microsoft docs ke mutabik app routing Gateway API proxies Gateway wale namespace mein hi bante hain → podSelector (gateway-name label) pe badla; helm test pod default-deny se block hota → test label allow rule; actions/checkout v6 → v7 (latest major), Helm pin v4.3.1 → v4.3.3, curl image 8.17.0 → 8.19.0 (GitHub tags se); AKS API version purana (linter); HPA simulated output formula se inconsistent tha → theek kiya.

Facts jo 12 Dec 2026 ko verify kiye: Kubernetes v1.37 (26 Aug 2026), v1.36 (Apr 2026), 1.35 EOL 28 Feb 2027; Helm 4.0.0 (12 Nov 2025), latest tag v4.3.3, Helm 3 security fixes 11 Nov 2026 tak, no more Helm 3 minors; Helm 4 SSA default for new installs; ingress-nginx retired March 2026; AKS app routing NGINX support Nov 2026 tak, Gateway API implementation `approuting-istio` (AKS Automatic 1.36+ default); AKS tiers Free / Standard ($0.10 per cluster-hour) / Premium (LTS); HPA scale-to-zero beta in 1.37.

## Phase 3b — Microsoft Azure module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Cloud aur Azure basics | Cloud kya hai aur Azure, Subscriptions / resource groups / Azure CLI, Azure costs aur free services | 9 |
| Beginner | Pehle deployments | App Service pe ASP.NET Core (.NET 10), Azure SQL Database (free offer, Entra-only) | 9 |
| Intermediate | Azure mein containers | Azure Container Registry, Azure Container Apps | 9 |
| Intermediate | Infrastructure as Code (Bicep) | Bicep fundamentals (linter, what-if), EMS environment with Bicep (**EMS step 12**) | 9 |
| Advanced | Identity aur secrets | Entra ID, RBAC aur managed identity; Key Vault aur app configuration | 9 |
| Advanced | Operations | Azure Monitor / App Insights / Log Analytics; Production architecture aur networking | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 109 lessons total), Vitest 24 passed, script tests 10 pass, build OK, render check OK.

**Naye repo files:** `samples/ems-azure/` (infra/ Bicep modules + params + bicepconfig, appservice.bicep, infra.yml workflow, bad-examples, scripts, README).

**Tested (RECORDED):** Bicep CLI 0.49.2 (GitHub release) — pehle draft pe 12 `use-recent-api-versions` warnings (memory se purane API versions likhe the) → fix ke baad lint 0; `build` / `build-params`; har module ke ARM output (SQL Entra-only + free offer, ACR admin off, Container App registry via identity + probes + scale, role assignments resource scope, Key Vault API 2026-02-01 + RBAC + purge protection, workspace-based App Insights, App Service DOTNETCORE|10.0); bad-sql.bicep errors (TLS 1.0 miss hua); Azure CLI 2.94.1 offline (help, not-logged-in); actionlint on infra.yml; free_grants.py; plan_prod_vnet.py.

**Not tested (SIMULATED):** saare Azure deployments / what-if / portal / az outputs after login, KQL results, .NET code (Azure.Identity, OpenTelemetry distro) — subscription aur NuGet nahi.

**Pakdi galtiyan:** purane API versions (12), AcrPull pehle RG scope pe tha → registry scope; Container Apps environment legacy consumption-only tha → workload profiles; Azure CLI telemetry / SyntaxWarning noise (config + PYTHONWARNINGS se saaf); diagnosticSettings ke liye linter suggestion purana stable version — `#disable-next-line` with reason.

Facts jo 12 Dec 2026 ko verify kiye: free account $200 / 30 din + 12 mahine select free services; Azure SQL free offer (10 DBs / subscription, 100k vCore-s + 32 GB + 32 GB backup / DB / month, lifetime); Container Apps free grant (180k vCPU-s, 360k GiB-s, 2M requests / subscription / month); Key Vault API 2026-02-01 RBAC default + older control-plane APIs retire 27 Feb 2027 (CLI 2.90.0+); new VNets private subnets by default after 31 Mar 2026; Container Apps subnet /27 (workload profiles) vs /23 (legacy), ~14 IPs infra, AKS-reserved ranges; App Service .NET 10 Linux + .NET 11 GA Nov 2026 + Platform Release Channel; Azure CLI 2.94.1, Bicep 0.49.2.

## Phase 3b — SonarQube module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Code quality aur SonarQube basics | Static analysis kya hai aur SonarQube kya karta hai, SonarQube editions aur setup (Community Build Docker + Cloud), Pehla .NET analysis (begin / build / end) | 9 |
| Beginner | Results padhna | Issues, rules aur software qualities (MQR vs Standard), Metrics, ratings aur technical debt | 9 |
| Intermediate | Quality gates aur profiles | Quality gates aur Clean as You Code, Quality profiles aur rules customization | 9 |
| Intermediate | Coverage aur CI integration | Code coverage for .NET, SonarQube in GitHub Actions (**EMS step 10**) | 9 |
| Advanced | Security aur IDE | Security hotspots, vulnerabilities aur taint analysis, SonarQube for IDE connected mode | 9 |
| Advanced | Operations aur strategy | Server operations aur LTA upgrades, Legacy code aur technical debt strategy | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 96 lessons total), Vitest 24 passed, script tests 10 pass, build OK, har lesson render check OK.

**Naye repo files:** `samples/ems-sonarqube/` (workflow, compose, web-sample, csharp-sample, scripts, README).

**Tested (RECORDED):** eslint-plugin-sonarjs 4.2.3 (4 issues: S3776 complexity 20, S3923, dead store; hard-coded password NAHI pakda — rule on hone ke bawajood), rule metadata → RSPEC IDs, threshold tuning, jscpd 5.4.3 (30.30% duplication), Node 22 coverage + LCOV (line 78.57% vs branch 42.86%), `docker compose config` (password required check), host precheck (vm.max_map_count 65530 → FIX), debt rating script, gate status parser (input handwritten sample JSON), SQL injection demo (SQLite, DB2 ki jagah), pg_dump / pg_restore restore test (demo table), actionlint 0 errors + zizmor 3 unpinned-uses, churn × size on dotnet/eShop history.

**Not tested (SIMULATED):** SonarQube server / Cloud UI aur APIs (binaries.sonarsource.com blocked, Docker daemon nahi), `dotnet sonarscanner` (NuGet blocked), Visual Studio extension.

**Pakdi galtiyan:** coverlet runsettings argument galat likha tha (fix), Node 22 `--test test/` directory path nahi leta (file glob chahiye), jscpd `--silent false` argument path ban gaya, sonar-project.properties ko .NET repo root mein rakhna galat (scanner use nahi karta) — file `web-sample/` mein shift.

Facts jo 12 Dec 2026 ko verify kiye: Server LTA 2026.5 (2026.1 LTA bhi active), 6 releases / year, 2 LTA, 2026.5 se 12 mahine patches (Enterprise Support 18); Community Build mein LTA nahi; upgrade path rules; ZIP install deprecated (2026.5); Community Build release 26.12; SonarScanner for .NET 12.1.0 (v12 ko Server 2025.1+ / CB 25.1+); sonarqube-scan-action v8.5.1 (.NET ke liye nahi); Sonar way gate (new issues 0 + ratings A, hotspots 100%, coverage 80%, duplication 3%) + "Sonar way for agentic AI"; rating grids; debt 30 min / line; feature table (CB: main only, no PR, no taint; Cloud Free: PR sirf main target, taint haan, custom gates nahi); Cloud free 50k private LOC, Team $34 / month (100k LOC); host requirements (vm.max_map_count 524288 etc., RAM 4 / 8 GB, Java 21 / 25 for ZIP); .NET coverage properties; SonarQube for Visual Studio: VS 2026 / 2022, v9 open-files only.

## Phase 3b — GitHub Actions CI/CD module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | CI/CD aur GitHub Actions basics | CI/CD kya hai aur GitHub Actions kahan fit hota hai, Workflow anatomy — YAML, jobs, steps, expressions aur outputs, Pehla workflow — banao, chalao, logs padho, manual trigger | 9 |
| Beginner | EMS ke liye .NET CI | EMS ka .NET CI — restore, build, unit + integration tests (**EMS step 8**), Artifacts aur caching | 9 |
| Intermediate | Workflow features | Triggers, filters, matrix aur concurrency, Secrets, variables, environments aur GITHUB_TOKEN permissions, Docker image build aur GHCR pe push (**EMS step 9**) | 9 |
| Intermediate | Quality gates aur reuse | Required checks aur PR workflows (gate job pattern), Reusable workflows aur composite actions | 9 |
| Advanced | Deployment (CD) | CD to Azure with OIDC — staging, approval, production aur rollback (**EMS step 11**), Release workflows — semver, notes, immutable releases | 9 |
| Advanced | Security aur operations | Actions security hardening, Self-hosted runners, costs aur troubleshooting | 9 |

14 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors, 83 lessons total), Vitest 24 passed, script tests 10 pass / 0 fail, build OK, har lesson browser mein render check (18 headings, diagram, 0 page errors).

**Naye repo files:** `samples/ems-github-actions/` (8 EMS workflows, composite action, dependabot, release notes config, `hardened/`, `bad-examples/`, `scripts/`, README) aur repo root pe is website ka apna CI `.github/workflows/academy-ci.yml`.

**Tested (RECORDED OUTPUT):** actionlint 1.7.12 + shellcheck (saare workflows, git repo copy mein, 0 errors; bad examples ke errors), zizmor 1.33.1 (original vs hardened: 11 findings → 0; bad example ke findings), YAML parse (`on` → `True` gotcha), `GITHUB_OUTPUT` / `GITHUB_ENV` / summary files, bash `-e` vs `-eo pipefail`, script injection demo (as user `runner`), PR title check, gate job logic, git-based changes detection, image naam lowercase, smoke-test retry loop (local fake `/health`), semver bump from conventional commits, zip + sha256, npm cache cold vs warm, website ke web CI steps (check / test / build, dist size), cost model, `git ls-remote` se action / runner versions aur SHAs.

**Not tested (SIMULATED):** koi bhi workflow asli GitHub runner pe nahi chala (repo / account pe kuch create nahi kiya); `dotnet`, Docker build / push, `az` / Azure deploy, `gh` run outputs, self-hosted runner config.

**Recording ke dauraan pakdi galtiyan:** (1) actionlint git repo ke bahar local reusable workflows check nahi karta — pehla "exit 0" isi wajah se tha; (2) actionlint 1.7.12 GitHub ka naya `$/` self-repository syntax reject karta hai → samples mein `./` rakha, lesson mein dono recorded; (3) YAML mein unquoted `: ` parse error; (4) `npm run build | tail` ne build failure chhupa diya → pipefail lesson; (5) `actions/attest-build-provenance` v4 ab `actions/attest` ka wrapper hai → `actions/attest@v4` + `artifact-metadata: write`; (6) skipped jobs required checks mein "success" → gate job; (7) `workflow_run` zizmor mein dangerous → deploy ko `workflow_call` banaya; (8) GHCR owner uppercase → lowercase step.

Facts jo 11 Dec 2026 ko verify kiye: latest majors — checkout v7.0.1 (fork PR checkout `pull_request_target` / `workflow_run` pe default block), setup-dotnet v6.1.0, setup-node v7.2.0, upload-artifact v7.0.2, download-artifact v8.0.2, cache v6.1.0, docker/login v4.8.0, build-push v7.4.0, metadata v6.2.0, setup-buildx v4.4.1, azure/login v3.1.0, webapps-deploy v3.0.8, actions/attest v4.2.2; Node 24 actions → runner v2.327.1+; runner latest v2.339.0; `ubuntu-latest` = Ubuntu 26.04 (Nov 2026, .NET SDK 8/9/10/11 preinstalled), `windows-latest` = Server 2025 + VS 2026, `ubuntu-slim` 1-core; rates Linux $0.006, slim $0.002, arm64 $0.005, Windows $0.010, macOS $0.062 / min; included compute Free $12, Pro $18, Team $18, Enterprise Cloud $300; public repos standard runners free; self-hosted charge postponed; required reviewers / wait timer private repos mein sirf Enterprise; artifact attestations private repos ke liye docs mein mixed statements (action README: Enterprise Cloud); merge queue: org public repos ya Enterprise Cloud private; immutable releases GA Oct 2025; `$/` self-repository syntax July 2026 (runner 2.336.0+); default shell `bash -e` vs `shell: bash` → `-eo pipefail`.

## Phase 3b — Networking Fundamentals module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Network basics | Network kaise kaam karta hai — layers, packets, MAC aur IP, IP addresses, subnets aur CIDR (/24, /16 ka matlab), Ports, TCP aur UDP — 3-way handshake asli capture ke saath | 9 |
| Beginner | DNS aur HTTP | DNS — naam se IP tak (A, CNAME, TXT, dig, /etc/hosts), HTTP aur HTTPS — methods, status codes, headers, curl -v | 9 |
| Intermediate | Routing, NAT aur firewalls | Routing, gateways aur NAT — private network internet tak kaise pahunchta hai, Firewalls aur security groups — nftables, drop vs reject, Azure NSG | 9 |
| Intermediate | TLS aur load balancing | TLS aur certificates — HTTPS kaise trust banata hai, Load balancers aur reverse proxies — L4 vs L7, failover, 502 | 9 |
| Advanced | Container aur Kubernetes networking | Docker networking andar se — namespaces, veth, bridge aur port mapping, Kubernetes networking basics — Pods, Services, DNS, Ingress / Gateway API | 9 |
| Advanced | Cloud networking aur troubleshooting | Azure Virtual Network basics — VNet, subnets, NSG, peering, private endpoints, Network troubleshooting toolkit — layer-by-layer asli incidents | 9 |

13 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors), har lesson browser mein render check (18 headings, diagram, 0 page errors).

**Tested (RECORDED OUTPUT):** workspace mein Linux network namespaces se ek lab banayi (`app`, `db`, `router`, `internet`, `client`, `web1`, `web2`, `lb` + bridge `br-ems`). Usme asli chalaye: ping/ARP/routes, galat subnet ("Network is unreachable"), TCP handshake capture (tcpdump), UDP, dnsmasq DNS zone (A, CNAME, TXT, NXDOMAIN, /etc/hosts override), HTTP status codes (lab ki fake EMS API — Python, asli ASP.NET Core nahi), ip_forward + NAT masquerade, nftables drop vs reject, private CA + TLS (openssl, nginx), nginx load balancer (round robin, failover, 502), Docker-style DNAT port mapping, do fault-diagnosis incidents, VNet subnet planning script.

**Not tested (SIMULATED / illustrative):** Docker CLI outputs (daemon nahi), saare `kubectl` outputs (cluster nahi), saare `az` commands (subscription nahi). Public internet DNS bhi sandbox se reachable nahi tha.

**Recording ke dauraan pakdi galtiyan:** dnsmasq mein `address=` ke saath CNAME resolve nahi hua (host-record chahiye), `local=` ke bina unknown naam pe REFUSED (NXDOMAIN nahi), Python test server default HTTP/1.0, workspace ke proxy env vars se curl ka proxy ki taraf jaana (`sudo` env reset karta hai).

Platform change: validator mein `nginx` code block language allowed.

Facts jo 11 Dec 2026 ko verify kiye: CA/B Forum SC-081v3 (public TLS max validity 200 din 15 Mar 2026 se, 100 din 2027, 47 din 2029); Let's Encrypt default 90 din, 45 din Feb 2028 tak; Azure har subnet mein 5 IPs reserve; AzureBastionSubnet minimum /26; ingress-nginx March 2026 mein retired, Gateway API recommended.

## Phase 3b — Linux Fundamentals module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Linux basics | Linux kya hai aur Windows pe WSL setup, Linux filesystem aur navigation — pwd, ls, cd, paths, Files aur folders ke saath kaam — mkdir, cp, mv, rm, cat, head, tail | 9 |
| Beginner | Users aur permissions | Users, groups aur sudo, File permissions — rwx, chmod, chown, umask | 9 |
| Intermediate | Text processing aur pipes | Redirection, pipes aur grep — logs se jawab nikaalna, find, sed, awk aur jq — files dhoondhna aur text badalna | 9 |
| Intermediate | Processes, packages aur environment | Processes aur signals — ps, top, kill, graceful shutdown, Package management — apt, dpkg aur Dockerfile mein packages, Environment variables aur shell config (.bashrc, PATH) | 9 |
| Advanced | Services aur troubleshooting | systemd services aur journalctl — EMS API ko Linux service banana, Troubleshooting — disk, memory, ports aur network | 9 |
| Advanced | Bash scripting aur remote servers | Bash scripting for DevOps — safe scripts, exit codes, cron, SSH aur remote servers — keys, config, scp | 9 |

14 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors), har lesson browser mein render check (18 headings, diagram, 0 page errors).

**Tested (RECORDED OUTPUT):** is workspace (Ubuntu 24.04, bash 5.2, mawk) mein normal user `ravi` ke roop mein: navigation, file ops, users/groups/sudo, chmod/chown/umask/setgid, redirection/pipes/grep, find/sed/awk/jq, processes + SIGTERM trap vs SIGKILL, apt/dpkg (htop asli install), env vars, df/du/free/vmstat/ss/curl/nc/lsof, health-check script + ShellCheck + cron, SSH key auth + `~/.ssh/config` + scp (sshd ko port 2222 pe manually chala ke), `systemd-analyze verify`.

**Not tested:** WSL install (Windows), systemd service run / systemctl / journalctl (workspace mein systemd PID 1 nahi) — ye outputs SIMULATED hain. `ls /` aur PATH ke outputs workspace-specific the, isliye lessons mein nahi daale.

**Recording ke dauraan pakdi gayi galtiyan (lessons mein "common mistakes" ke roop mein):** galat awk field numbers, gsub ke baad string comparison, `find -size -1k` rounding, `$?` ka beech ke command se reset hona, loop mein `ssh` ka stdin kha jaana.

Facts jo 10 Dec 2026 ko verify kiye: Ubuntu 26.04 LTS (23 Apr 2026, standard support Apr 2031 tak); `wsl --install` ke liye Windows 10 version 2004+ (build 19041+) ya Windows 11, default Ubuntu.

## Phase 3b — Git aur GitHub module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Git basics | Version Control aur Git kya hai?, Git install aur configure karna (Windows + Visual Studio), Pehli repository — git init, status, add, commit, log | 9 |
| Beginner | GitHub aur remote repositories | GitHub pe repo — remote, push, pull, clone aur authentication, .gitignore — kya commit nahi karna chahiye (build output, secrets) | 9 |
| Intermediate | Branching aur merging | Branches aur merging — fast-forward aur 3-way merge, Merge conflicts — samajhna aur resolve karna, Rebase vs merge, aur git stash | 9 |
| Intermediate | Team collaboration | Pull requests aur code review (GitHub), Branching strategies — GitHub flow, trunk-based, Git Flow | 9 |
| Advanced | Repository protection aur security | Rulesets, branch protection aur CODEOWNERS, Secrets aur supply chain security — secret scanning, push protection, Dependabot | 9 |
| Advanced | History, undo aur releases | Galtiyan theek karna — revert, reset, reflog, cherry-pick, Tags, GitHub Releases aur Semantic Versioning | 9 |

14 lessons, 6 chapters, 54 quiz questions. Validator pass (0 errors), har lesson browser mein render check (18 headings, diagram render, 0 page errors).

**Tested:** lessons ke core Git commands (init, status, add, commit, diff, log, remote/push/fetch/pull/clone, check-ignore, rm --cached, switch, merge, conflicts, rebase, stash, revert, reset, reflog, cherry-pick, tag, describe, ls-remote) is workspace mein Git 2.43.0 (Linux) pe sandbox repos mein chalaye; unke outputs lessons mein "RECORDED OUTPUT" badge ke saath hain. Remote ke liye GitHub ki jagah local bare repo use hua.

**Not tested:** GitHub website / `gh` CLI wale steps (repo create, PR, rulesets, releases, Dependabot, push protection), `dotnet list package`, `npm audit` — inke outputs illustrative hain aur "SIMULATED" ya text mein "verify nahi kiya" note ke saath.

Facts jo official docs se 10 Dec 2026 ko verify kiye: Git for Windows latest 2.56.0; winget/Chocolatey packages Git for Windows project maintain nahi karta; Git 3.0 mein default branch `main` planned (abhi release nahi); rulesets / protected branches Free pe public repos, private ke liye Pro/Team/Enterprise; GitHub Secret Protection public repos ke liye free, private/internal ke liye paid add-on; push protection for users default on; Dependabot security updates saari repos ke liye.

Platform change: terminal block ki pehli line `#! recorded: <tool, OS>` ho to green "RECORDED OUTPUT" badge (asli run), warna "SIMULATED OUTPUT". 2 naye tests.

## Phase 3b — Visual Studio 2026 module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Visual Studio aur IDE basics | Visual Studio kya hai? IDE vs Code Editor, Visual Studio 2026 install aur configure karna | 8 |
| Beginner | Pehle ASP.NET Core projects | ASP.NET Core MVC aur Web API project banana, Solution aur Project structure samajhna, Controllers, Models aur Views — EMS employee list | 9 |
| Intermediate | Debugging | Debugging aur Breakpoints — professional tareeka | 8 |
| Intermediate | NuGet, Build aur Publish | NuGet packages — libraries manage karna, Build vs Rebuild, Debug vs Release, aur Publish | 9 |
| Intermediate | Database aur Web APIs | SQL Server aur DB2 se connect karna (EF Core), EMS ke liye Web API banana (CRUD + OpenAPI) | 9 |
| Advanced | Testing aur Performance | Unit Testing — xUnit aur Test Explorer, Performance Profiling — slow code aur memory problems dhoondhna | 9 |
| Advanced | Professional Development Workflow | Professional Development Workflow — Git, code style, analyzers, reviews | 9 |

13 lessons, 7 chapters, 61 quiz questions. Validator pass (0 errors), har lesson browser mein render check (18 headings, diagram render, 0 page errors).

Facts jo official docs se 10 Dec 2026 ko verify kiye: VS 2026 (v18) GA + system requirements + Community licence terms, net10.0 targeting sirf VS 18.0+ mein, .NET 10 LTS / .NET 8–9 end of support, `.slnx` default, .NET 9+ Web API template mein built-in OpenAPI (`/openapi/v1.json`, Swagger UI nahi), IBM DB2 .NET packages (`Net.IBM.Data.Db2`, `-lnx`), `IBM.EntityFrameworkCore` 10.0.0.200 mein Code First support, z/OS / IBM i ke liye Db2 Connect licence.

Not tested: lessons ke `dotnet` / `dotnet ef` / `dotnet test` commands aur C# examples yahan compile ya run nahi hue (.NET SDK download blocked). Outputs documented behaviour pe based hain aur lessons mein "aapka output alag ho sakta hai" note hai.

Platform fix (isi phase mein): wide Mermaid diagrams ab 60% tak "fit to width" hote hain; usse wide diagrams side-scroll + hint dikhate hain; har wide diagram pe "100% size / Fit to width" toggle aur "Fullscreen" view (Esc se band). Sequence diagram spacing tight ki.

## Phase 3a — Docker pilot module (completed)

| Level | Chapter | Lessons | Quiz |
| --- | --- | --- | --- |
| Beginner | Docker Basics | What is Docker, Docker vs VM, Images aur Containers | 9 |
| Beginner | Docker Setup aur Registries | Docker Desktop + WSL 2 install, Docker Hub aur registries | 7 |
| Beginner | Docker Commands, Ports, Env Vars | Essential commands, port mapping + environment variables | 8 |
| Intermediate | Dockerfile aur Image Build | Dockerfile line by line (EMS Step 5), build/tag/run (EMS Step 6) | 9 |
| Intermediate | Volumes aur Networks | Volumes (SQL Server data), networks (service discovery) | 8 |
| Intermediate | Docker Compose | EMS API + SQL Server with healthcheck (EMS Step 7) | 7 |
| Advanced | Production-ready Images | Multi-stage + optimisation (chiseled), Docker security | 9 |
| Advanced | Logs aur Troubleshooting | Systematic troubleshooting checklist | 8 |

Kul ~27,400 words explanation. Har lesson validator pass (18 sections), browser mein render check (18 headings, diagram render, 0 page errors).

Facts jo official docs se 10 Dec 2026 ko verify kiye: Docker Desktop Windows requirements + licence, Docker Hub pull limits, .NET 8+ port 8080 + `$APP_UID`, .NET 10 default images Ubuntu Noble + chiseled tags, SQL Server container env vars / password policy / sqlcmd path, Compose `version` obsolete, Docker Scout commands. Lesson ki compose.yaml `docker compose config` se validate ki.

Not tested: lessons ki Docker commands yahan run nahi hui (Docker daemon nahi); outputs documented behaviour pe based hain aur lessons mein "IDs/versions alag honge" note hai.

## Phase 2 — completed

Frontend (`web/`):

- [x] Vite + React + TypeScript + Tailwind setup, dark / light theme (saved per browser)
- [x] Layout: sidebar with module progress rings, top bar, mobile drawer, skip link
- [x] Search: MiniSearch index build time pe banta hai, har lesson section searchable
- [x] Dashboard: total modules, completed / pending, overall %, current level, continue card, roadmap, recently studied, module progress
- [x] Roadmap page, Module page (Beginner / Intermediate / Advanced tabs, prerequisites)
- [x] Lesson page: Markdown renderer + custom blocks (`terminal`, `mermaid`, `code-explain`, `callout-mistake`, `analogy`, `visual-steps`, `before-after`), table of contents with active section, Mark as Completed (undo), Previous / Next, breadcrumbs
- [x] Guest mode (localStorage) + login / register pages + API sync (import guest progress on login)
- [x] Fonts bundled (Inter, JetBrains Mono) — no external font requests
- [x] Placeholder pages for Phase 4 / 5 features (no dead links)

API (`api/`):

- [x] 4 projects (Domain, Application, Infrastructure, Api) + unit tests + integration tests
- [x] EF Core model for all 15 tables, SQL Server + SQLite providers
- [x] JWT access token (15 min) + rotating refresh token in HttpOnly cookie, reuse detection, rate limiting
- [x] Progress endpoints + guest merge rules
- [x] Content sync from `manifest.json` at startup
- [x] Health (live / ready) + Prometheus `/metrics`

Docker:

- [x] `web/Dockerfile` (node build → nginx), `api/Dockerfile` (content → sdk → aspnet, non-root), `docker-compose.yml` with SQL Server + healthcheck, `.env.example`

## Verified in this session

- `npm test` (web) → Vitest 24 passed + content validator 10 passed
- `tsc --noEmit` → no type errors; `npm run build` → production build OK
- Browser screenshots (Chrome headless): dashboard, lesson (diagram, commands), module page in light mode, search, mobile 390 px — layout checked, fixes applied (Mermaid label clipping, level after completion, command-only terminal badge)
- Web Dockerfile steps (clean `npm ci` → `content:check` → `build`) and API Dockerfile content stage run in a clean folder → OK
- `docker compose config` → valid

## NOT verified (honest list)

- **API ka C# code compile nahi hua** — is workspace se .NET SDK aur NuGet download blocked the. Pehla `dotnet build` / `dotnet test` aapki machine pe hoga; errors aayein to bhejo, fix karunga.
- NuGet package versions (`api/Directory.Packages.props`) restore karke check nahi hue.
- Docker images actually build / run nahi hue (Docker daemon + registries yahan available nahi).
- Frontend ↔ API end-to-end (login, sync) sirf mocked fetch tests se check hua, real API ke saath nahi.

## Pending

- [ ] Aapki machine pe: `dotnet test` aur `docker compose up --build` — result batao
- [ ] Pehli EF migration (`InitialCreate`) SDK wali machine pe
- [ ] Docker pilot module ka quality review (aapka)
- [x] Wide diagrams ke liye fit / fullscreen (Phase 3b mein kar diya)
- [ ] Visual Studio module ka quality review (aapka)
- [ ] Git aur GitHub module ka quality review (aapka)
- [ ] Linux module ka quality review (aapka)
- [ ] Networking module ka quality review (aapka)
- [ ] GitHub Actions module ka quality review (aapka)
- [ ] SonarQube module ka quality review (aapka)
- [ ] Azure module ka quality review (aapka)
- [ ] Kubernetes aur Helm module ka quality review (aapka)
- [ ] Prometheus aur Grafana module ka quality review (aapka)
- [ ] Advanced DevOps module ka quality review (aapka)
- [ ] Phase 4 features ka review (aapka) — quiz, terminal, playground, glossary, interview, assignments
- [ ] API: server-side quiz scoring (`POST /quizzes/attempts`), assignment progress, bookmarks — SDK wali machine pe compile/test ke saath
- [ ] Playground C# examples ka pehla `dotnet build`/`dotnet test` (aapki machine pe)
- [ ] EMS Terraform ka pehla asli `terraform init/validate/plan` (aapki machine/subscription pe) — result batao
- [ ] EMS capstone `ems-release.yml` + Argo CD/Rollouts ka pehla asli run (aapki repo + AKS/kind pe) — result batao
- [ ] EMS monitoring Compose stack ka pehla asli `up` + Grafana dashboard render (aapki machine pe) — result batao
- [ ] EMS Helm chart ka pehla asli `helm lint --strict` / `helm template` / kind install (aapki machine pe) — result batao
- [ ] EMS Bicep ka pehla asli what-if / deploy (aapki subscription pe) — result batao
- [ ] Lab SonarQube (Docker) + EMS ka pehla asli analysis (aapki machine pe) — result batao
- [ ] EMS workflows ka pehla asli GitHub run (aapki repo pe) — ci.yml, docker-publish.yml; result batao
- [ ] GitHub repo connect (abhi zip delivery)

## Change log

| Date | Change |
| --- | --- |
| 10 Dec 2026 | Lesson path mein chapter folder add hua (`<difficulty>/<NN-chapter>/`) |
| 10 Dec 2026 | Validator: `callout-mistake`, `analogy`, `visual-steps`, `code-explain` blocks ka text word count mein gina jata hai |
| 10 Dec 2026 | Lessons table mein `LessonKey` + `IsPublished`; progress PUT lesson path leta hai (numeric id nahi) |
| 10 Dec 2026 | `Database:Provider` setting: Development mein SQLite, Docker mein SQL Server |
| 10 Dec 2026 | Mermaid: sequence / state diagrams ke font sizes bade kiye |
| 11 Dec 2026 | Validator: `nginx` code language allowed |
| 12 Dec 2026 | Validator: `bicep` aur `kql` code languages allowed |
| 12 Dec 2026 | Kubernetes aur Helm module (13 lessons) + `samples/ems-kubernetes/` |
| 12 Dec 2026 | Prometheus aur Grafana module (13 lessons) + `samples/ems-monitoring/` |
| 12 Dec 2026 | Web: `VITE_HASH_ROUTER=1` + `--base ./` build variant (claude.ai artifact preview); fetches `BASE_URL` relative |
| 13 Dec 2026 | Advanced DevOps module (13 lessons, EMS step 16 capstone) + `samples/ems-advanced/`; saare 11 modules complete; website artifact republish |
| 13 Dec 2026 | Phase 4: quiz engine, simulated terminal (4 modes), Monaco playground, glossary, interview prep, assignments; content validator + Playwright e2e; website republish |
| 11 Dec 2026 | Validator: `python` code language allowed; repo root pe `.github/workflows/academy-ci.yml` |
| 10 Dec 2026 | Terminal block: `#! recorded:` marker → RECORDED OUTPUT badge (asli run outputs) |
| 10 Dec 2026 | Diagram frame: fit-to-width (min 60%), 100% toggle, fullscreen dialog |
| 10 Dec 2026 | Decision #1 badla: course Visual Studio 2026 pe (VS 2022 .NET 10 target officially support nahi karta; .NET 8/9 out of support) |
