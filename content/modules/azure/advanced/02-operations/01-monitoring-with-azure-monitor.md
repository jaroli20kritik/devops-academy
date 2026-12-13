---
slug: monitoring-with-azure-monitor
title: Azure Monitor, Application Insights aur Log Analytics — EMS ko dekhna aur alert karna
module: azure
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [key-vault-and-app-configuration]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/azure-monitor/overview
  - https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
  - https://learn.microsoft.com/en-us/azure/azure-monitor/logs/log-analytics-workspace-overview
  - https://learn.microsoft.com/en-us/azure/container-apps/log-monitoring
  - https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-overview
  - https://learn.microsoft.com/en-us/kusto/query/
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure Monitor** = Azure ka observability platform (umbrella). Teen hisse EMS ke liye:

| Hissa | Kya | EMS mein |
| --- | --- | --- |
| **Log Analytics workspace** | Logs ka database — **KQL** (Kusto Query Language) se query | `ems-stg-logs` — Container Apps console / system logs, Key Vault audit, App Insights data |
| **Application Insights** (workspace-based) | App performance monitoring: requests, dependencies (SQL, HTTP), exceptions, traces, live metrics, availability tests | `ems-stg-appi` |
| **Metrics + Alerts** | Numeric time series (CPU, requests, replicas, DTU), alert rules → **action groups** (email, SMS, Teams webhook, runbook) | "5xx > 5% in 5 min" alert |

.NET ke liye recommended instrumentation: **Azure Monitor OpenTelemetry Distro** (`Azure.Monitor.OpenTelemetry.AspNetCore`) — OpenTelemetry standard, App Insights ko export. Classic (non-workspace) App Insights resources retire ho chuke hain — naye sab workspace-based.

Prometheus + Grafana module (agla level) mein open-source side dekhenge; Azure Managed Prometheus / Grafana bhi exist karte hain.

## 2. Why do we need it?

- "Site slow hai" — kaunsa endpoint, kaunsi SQL query, kaunsi revision?
- Container restart loop — logs ke bina andhere mein.
- Payroll job raat ko fail hua — subah HR ko pata chala. Alert hona chahiye tha.
- Canary release (Container Apps) ka decision metrics pe — error rate naye revision pe zyada?

## 3. What problem does it solve?

1. **Visibility** → requests, failures, dependencies ek jagah.
2. **Root cause** → distributed traces (API → SQL → external API), correlation IDs.
3. **Proactive alerts** → users se pehle team ko pata.
4. **Audit / security** → Key Vault / Entra / activity logs workspace mein.

## 4. Simple Hinglish explanation

**Telemetry types:** logs (events / text), metrics (numbers over time), traces (request ka safar across services). OpenTelemetry teeno ka standard.

**EMS wiring:**

1. Bicep: Log Analytics workspace + workspace-based App Insights; Container Apps environment logs → workspace.
2. App: OpenTelemetry distro, connection string env var (`APPLICATIONINSIGHTS_CONNECTION_STRING`) — Bicep ne Container App env mein daala.
3. Alerts: metric alerts (replicas = 0 for prod, 5xx rate), log alerts (KQL), availability test (`/health` har 5 min alag-alag regions se).

**KQL basics** (SQL jaisa, lekin pipe `|` se):

```kql
AppRequests
| where TimeGenerated > ago(1h)
| summarize total = count(), failed = countif(Success == false), p95 = percentile(DurationMs, 95) by Name
| order by failed desc
```

Container Apps console logs table: `ContainerAppConsoleLogs_CL` (aur system events `ContainerAppSystemLogs_CL`).

**Cost control:** ingestion GB pe bill — log levels (`Information` prod mein, `Debug` nahi), **sampling** (App Insights), retention (non-prod 30 din), daily cap (caution: cap pe data drop).

## 5. Normal-life example

```analogy
Car ka dashboard (speed, fuel, temperature)          → Metrics
Black box recorder (har event)                        → Logs (Log Analytics)
Delivery tracking: godown → truck → ghar              → Distributed tracing
Warning light + mechanic ko auto SMS                  → Alert rule + action group
Har hafte test drive                                  → Availability test
```

Farak: car ka black box sirf accident ke baad khulta hai; Log Analytics roz query karo — trends dikhte hain, accident se pehle.

## 6. Software development example

EMS API — OpenTelemetry distro (`Program.cs`):

```csharp
using Azure.Monitor.OpenTelemetry.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// APPLICATIONINSIGHTS_CONNECTION_STRING env var se (Bicep ne set kiya)
builder.Services.AddOpenTelemetry().UseAzureMonitor();

builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);
```

Structured logging (query-able fields):

```csharp
logger.LogInformation("Payroll run {Month} completed for {EmployeeCount} employees in {ElapsedMs} ms",
    month, count, sw.ElapsedMilliseconds);
```

Alert (CLI, metric — Container App 5xx):

```bash
az monitor metrics alert create -g rg-ems-prod -n ems-api-5xx \
  --scopes "$(az containerapp show -g rg-ems-prod -n ems-prod-api --query id -o tsv)" \
  --condition "total Requests > 50 where statusCodeCategory includes 5xx" \
  --window-size 5m --evaluation-frequency 1m \
  --action "$(az monitor action-group show -g rg-ems-prod -n ems-oncall --query id -o tsv)"
```

(Metric names / dimensions resource type ke hisaab se — portal ke metrics explorer se confirm.)

## 7. Architecture diagram

```mermaid
flowchart LR
    APP["EMS API (OpenTelemetry distro)"] -->|"traces, requests, dependencies"| AI["Application Insights (workspace-based)"]
    ACA["Container Apps environment"] -->|"console + system logs"| LA[("Log Analytics ems-stg-logs")]
    KV["Key Vault audit"] --> LA
    AI --> LA
    LA --> Q["KQL queries / workbooks / dashboards"]
    AI --> MET["Metrics"]
    MET --> AL["Alert rules"]
    Q --> AL
    AL --> AG["Action group: email / Teams / runbook"]
    AV["Availability test /health"] --> AI
```

Sab telemetry ek workspace mein; alerts metrics ya KQL pe; action groups notify karte hain.

## 8. Step-by-step working process

```visual-steps
1. Bicep: workspace (retention 30 din non-prod) + workspace-based App Insights (EMS monitoring module)
2. Container Apps env → Log Analytics; Key Vault diagnostics → same workspace
3. App mein Azure Monitor OpenTelemetry distro + connection string env
4. Portal: Application Insights → Application map, Failures, Performance dekho
5. KQL: top failing requests, slow SQL dependencies, exceptions by type
6. Action group (team email / Teams), alerts: 5xx rate, availability test fail, replicas 0 (prod)
7. Dashboard / workbook: EMS health one-pager
8. Weekly: ingestion volume check, noisy logs kam karo
```

**EMS ke liye shuruaati alert set (prod):**

| Alert | Type | Kyun |
| --- | --- | --- |
| 5xx rate > 5% for 5 min | Metric | Users ko errors |
| Availability test fail (2 locations) | Availability | Site down / DNS / cert issue |
| p95 latency > 2 s for 10 min | Log / metric | Slow SQL / dependency |
| Replica count = 0 (prod) | Metric | Scale / revision problem |
| Payroll job failed | Log (KQL on job logs) | Business-critical batch |
| Key Vault 403 spikes | Log (audit) | Permission drift / attack |

Har alert ke saath runbook link (kya check karna hai) aur owner — warna alert sirf noise hai. Severity: Sev1 (on-call phone), Sev3 (email next business day).

**Correlation:** EMS API har response mein trace ID header bhej sakta hai; support team user se trace ID le ke App Insights mein seedha woh transaction dhoondh leti hai.

## 9. Installation and configuration

- NuGet: `Azure.Monitor.OpenTelemetry.AspNetCore` (Azure Monitor distro); App Service pe auto-instrumentation bhi option hai.
- Pricing: Log Analytics per-GB ingestion (Pay-as-you-go / commitment tiers), retention beyond included period, alerts per rule — pricing calculator; App Insights data workspace mein hi bill hota hai.
- Sampling default distro mein configurable; high-traffic prod mein zaroori.
- Access: Log Analytics Reader / Monitoring Reader roles; sensitive logs (PII) ka dhyan — employee data logs mein mat likho.

## 10. Practical commands and code

Monitoring module build — workspace-based App Insights confirm:

```terminal
$ bicep build modules/monitoring.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;[print(r['type'], r['apiVersion'], {k:v for k,v in r['properties'].items()}) for r in R];print('outputs:', list(t['outputs']))"
```

KQL — Container App ke last errors:

```kql
ContainerAppConsoleLogs_CL
| where ContainerAppName_s == "ems-stg-api" and TimeGenerated > ago(30m)
| where Log_s has_any ("fail", "exception", "error")
| project TimeGenerated, RevisionName_s, Log_s
| order by TimeGenerated desc
| take 20
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 build of modules/monitoring.bicep (course workspace), 12 Dec 2026
$ bicep build modules/monitoring.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;[print(r['type'], r['apiVersion'], {k:v for k,v in r['properties'].items()}) for r in R];print('outputs:', list(t['outputs']))"
Microsoft.OperationalInsights/workspaces 2025-07-01 {'sku': {'name': 'PerGB2018'}, 'retentionInDays': 30}
Microsoft.Insights/components 2020-02-02 {'Application_Type': 'web', 'WorkspaceResourceId': "[resourceId('Microsoft.OperationalInsights/workspaces', format('{0}-logs', parameters('prefix')))]"}
outputs: ['logAnalyticsId', 'appInsightsConnectionString']
```

App Insights ka `WorkspaceResourceId` set hai (workspace-based), retention 30 din. Is workspace mein KQL nahi chala sakte the (Azure nahi) — query result SIMULATED:

```terminal
$ # Log Analytics → AppRequests summarize (last 1h)
Name                     total  failed  p95
-----------------------  -----  ------  -----
GET /api/employees        1240       3    180
POST /api/payroll/run        4       1  42010
GET /health                720       0     12
```

`POST /api/payroll/run` ka p95 42 seconds aur 1 failure — HTTP request mein lamba batch kaam = Container Apps Job mein shift karne ka signal (containers lesson).

## 12. Common errors and solutions

```callout-mistake
Galti: App Insights mein data nahi aa raha
Kyun: Connection string env missing / galat, distro register nahi, ya network egress blocked (private setup).
Solution: Env var check, startup logs, private link / AMPLS setup prod mein.
```

```callout-mistake
Galti: Mahine ke end mein Log Analytics bill 10×
Kyun: Debug logging prod mein, EF Core command logs, har request ka body log.
Solution: Log levels, filters, sampling, retention; Usage and estimated costs blade weekly.
```

```callout-mistake
Galti: Alert har 2 minute fire, team ne email filter laga diya
Kyun: Noisy thresholds, auto-resolve / suppression nahi.
Solution: Meaningful thresholds (rate, duration), severity levels, action group routing; alert review monthly.
```

## 13. Industry-level usage

- SRE practice: SLOs (99.9% success, p95 < 500 ms) → alerts SLO burn rate pe.
- Workbooks / Azure dashboards per app; Grafana (Azure Managed Grafana) bhi common.
- Centralised workspace per environment / region; Sentinel security analytics usi data pe.
- OpenTelemetry vendor-neutral — kal Prometheus / Grafana / doosre backend pe export kar sakte ho.

## 14. Best practices

- Workspace-based App Insights, OpenTelemetry distro.
- Structured logs, correlation IDs, no PII.
- Alerts actionable (runbook link), severity-based routing.
- Availability test har public endpoint.
- Cost: sampling, log levels, retention per env.
- Dashboards ko on-call runbook ka hissa banao.

## 15. Beginner interview questions

### Q1. Log Analytics workspace kya hai?
Logs store karne aur KQL se query karne ka Azure Monitor resource.

### Q2. Application Insights kya monitor karta hai?
Requests, dependencies, exceptions, traces, performance, availability.

### Q3. Action group kya hai?
Alert fire hone pe kaun / kaise notify ho (email, SMS, webhook, runbook).

### Q4. KQL mein `summarize` kya karta hai?
Group by aggregation (count, avg, percentile).

## 16. Advanced interview questions

### Q1. Metrics vs logs alerts — kab kya?
Metric alerts: near real-time, sasta, numeric thresholds (CPU, 5xx count). Log alerts: complex conditions (KQL, joins, text patterns), thoda delay aur query cost. Pehle metrics, complex cases ke liye logs.

### Q2. Distributed tracing EMS mein kaise kaam karta hai?
OpenTelemetry har incoming request ka trace context (W3C traceparent) banata / propagate karta hai; SQL / HTTP calls dependencies ban ke same operation ID ke saath record; App Insights application map aur end-to-end transaction view dikhata hai.

### Q3. Observability costs ko bina visibility khoye kaise kam karoge?
Sampling (traces), metrics for high-volume signals, log levels / filters, verbose logs short retention table plans mein, aggregate karke store, aur unused tables / diagnostics band.

## 17. Hands-on assignment

- [ ] monitoring module build karke ARM padho
- [ ] EMS API mein OpenTelemetry distro add karo (local mein console exporter bhi try)
- [ ] (Account ho to) App Insights Failures / Performance blades explore karo
- [ ] Do KQL queries likho: top failing endpoints, slow SQL dependencies
- [ ] 5xx alert + action group design karo (thresholds ke reason ke saath)

## 18. Revision notes

- Azure Monitor = Log Analytics (KQL) + App Insights + metrics / alerts
- Workspace-based App Insights; classic retired
- .NET: Azure Monitor OpenTelemetry distro + APPLICATIONINSIGHTS_CONNECTION_STRING
- Container Apps tables: ContainerAppConsoleLogs_CL, ContainerAppSystemLogs_CL
- Alerts → action groups; availability tests
- Cost: ingestion GB → levels, sampling, retention
