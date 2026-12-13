---
slug: what-is-observability-and-monitoring
title: Monitoring aur observability — metrics, logs, traces, RED/USE aur SLO ki pehchaan
module: prometheus-grafana
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [monitoring-with-azure-monitor, probes-resources-and-autoscaling]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/introduction/overview/
  - https://opentelemetry.io/docs/concepts/observability-primer/
  - https://sre.google/sre-book/monitoring-distributed-systems/
  - https://grafana.com/docs/grafana/latest/fundamentals/
lastVerified: 2026-12-12
---

## 1. What is it?

**Monitoring** ka matlab hai pehle se tay kiye sawalon ka jawab lagataar dekhte rehna: "EMS API chal rahi hai? Kitni requests fail ho rahi hain? Response time kitna hai?" Jab koi number limit cross kare to **alert** aata hai.

**Observability** usse ek kadam aage hai: system ke andar kya ho raha hai, ye uske bahar nikalne wale data (telemetry) se samajhna — un sawalon ke liye bhi jo tumne pehle socha hi nahi tha ("sirf Pune office ke users ko salary page slow kyun lag raha hai, aur sirf Monday subah?").

Telemetry ke teen main signals (aur ek chautha naya):

- **Metrics** — numbers jo time ke saath record hote hain (time series): requests/sec, error %, CPU, memory, queue length. Sasta store hota hai, aggregate karna aasaan, alerts ke liye best. **Prometheus** isi ka tool hai.
- **Logs** — har event ki text/structured line: "Salary run failed for dept 42: timeout". Detail milti hai lekin volume aur cost zyada. (Loki, Azure Log Analytics, Elasticsearch.)
- **Traces** — ek request ka poora safar services ke beech (API → DB → payroll service), har step ka time. Slow hissa pakadne ke liye. (Tempo, Jaeger, Application Insights.)
- **Profiles** — code ke andar CPU/memory kahan kharch ho rahi hai (continuous profiling, Pyroscope) — chautha signal.

Is module mein focus: **Prometheus** (metrics collect + query + alert rules), **Alertmanager** (alerts route karna), **Grafana** (dashboards), aur last chapter mein logs/traces OpenTelemetry ke saath. Azure module mein tumne Azure Monitor dekha tha — wo managed option hai; ye open-source stack cloud-agnostic hai aur AKS pe bahut common.

## 2. Why do we need it?

- Users se pehle problem pata chale — "salary page kaam nahi kar raha" wali call se pehle alert.
- Incident mein guesswork ki jagah data: kab shuru hua, kaunsa route, kaunsa deploy ke baad.
- Capacity planning: payroll ke din load kitna badhta hai, HPA ke limits sahi hain ya nahi.
- Business ko reliability ka number dena: "is mahine EMS 99.7% requests successful" — SLO.
- Kubernetes mein pods aate-jaate hain; bina monitoring ke ye pata hi nahi chalta ki OOMKilled baar-baar ho raha hai.

## 3. What problem does it solve?

1. **Detection** — kuch toota hai, ye jaldi pata chalna (alerts).
2. **Diagnosis** — kahan aur kyun toota (dashboards, logs, traces).
3. **Trend analysis** — dheere-dheere badhti latency/memory leak (graphs over weeks).
4. **Accountability** — SLO/SLA reporting, error budget.
5. **Feedback for releases** — naya version deploy ke baad error rate/latency compare.

## 4. Simple Hinglish explanation

**Kya measure karein? Do famous methods:**

**RED method** (services ke liye — EMS API jaisi):

- **R**ate — kitni requests per second.
- **E**rrors — kitni fail (5xx, exceptions).
- **D**uration — kitna time laga (p50/p95/p99 latency).

**USE method** (resources ke liye — nodes, disks, DB):

- **U**tilization — kitna busy (CPU 80%).
- **S**aturation — kitna intezaar/queue (load average, connection pool wait).
- **E**rrors — hardware/resource errors.

Google SRE book ke **four golden signals**: latency, traffic, errors, saturation — RED + saturation.

**Percentiles samjho:** average latency 200 ms ho sakti hai jabki 5% users ko 3 second lag rahe hon. **p95 = 95% requests isse tez the.** Isliye dashboards aur alerts mein p95/p99 dekhte hain, average nahi.

**SLI, SLO, SLA:**

- **SLI** (indicator) — jo measure hota hai: successful requests ÷ total requests.
- **SLO** (objective) — internal target: 30 din mein 99.5% successful.
- **SLA** (agreement) — customer ke saath contract, penalty ke saath (SLO usse strict rakhte hain).
- **Error budget** = 100% − SLO = 0.5% — itni failures "allowed" hain; budget khatam to features ki jagah reliability pe kaam.

**Symptom vs cause alerts:** "users ko errors mil rahe hain" (symptom) pe page karo; "CPU 85%" (cause) pe aksar sirf dashboard/ticket — kyunki high CPU ke saath bhi users khush ho sakte hain.

## 5. Normal-life example

```analogy
Car ka speedometer, fuel gauge, temperature        → metrics (numbers, lagataar)
Service center ka job card ("brake pad badla")      → logs (events ki detail)
GPS trip history: ghar → toll → petrol pump → office → trace (ek safar, har step ka time)
Dashboard pe laal battery light                      → alert
"Car 99% din chalni chahiye"                         → SLO
Mechanic ka "symptom pehle": brake awaaz kar raha    → symptom-based alerting
```

Farak: car mein gauges fixed hain; software mein tum khud decide karte ho kya measure karna hai — galat cheez measure ki to dashboard hara aur users naraz.

## 6. Software development example

EMS ke liye ek simple RED plan:

| Signal | EMS mein kya | Source |
| --- | --- | --- |
| Rate | requests/sec per route (`/api/employees`, `/api/salary/run`) | ASP.NET Core OpenTelemetry metric `http.server.request.duration` (count) |
| Errors | 5xx ratio | same metric, `http.response.status_code` label |
| Duration | p95 per route | same metric ka histogram |
| Business | salary runs succeeded/failed | custom counter `ems.salary.runs` |
| Saturation | pod CPU/memory, DB connection pool | kube-state-metrics/cAdvisor, SqlClient metrics |

.NET 8+ ASP.NET Core khud `System.Diagnostics.Metrics` ke through ye metrics publish karta hai; OpenTelemetry SDK unhe Prometheus format mein `/metrics` pe expose karta hai (agla chapter). Tumhe har controller mein stopwatch nahi likhna.

Custom business metric ka idea:

```csharp
// "Kitne salary runs fail hue" — dashboard aur alert dono ke liye
_salaryRuns.Add(1, new KeyValuePair<string, object?>("result", succeeded ? "succeeded" : "failed"));
```

## 7. Architecture diagram

Diagram EMS ke telemetry signals aur unke typical backends dikhata hai — is module ka roadmap bhi yahi hai.

```mermaid
flowchart LR
    APP["EMS API (.NET + OpenTelemetry)"] -->|"metrics /metrics (pull)"| PROM["Prometheus (TSDB + rules)"]
    APP -->|"logs (OTLP / stdout)"| LOKI["Loki / Log Analytics"]
    APP -->|"traces (OTLP)"| TEMPO["Tempo / App Insights"]
    PROM -->|"alerts"| AM["Alertmanager → email / Teams / on-call"]
    PROM --> GRAF["Grafana dashboards"]
    LOKI --> GRAF
    TEMPO --> GRAF
    K8S["Kubernetes (kubelet, kube-state-metrics, node-exporter)"] -->|"metrics"| PROM
```

## 8. Step-by-step working process

Ek team observability kaise build karti hai:

```visual-steps
1. Users ke liye kya important hai? (EMS: login, employee search, salary run) → SLIs chuno
2. SLO likho (99.5% successful, p95 < 1s for search) aur error budget samjho
3. Instrument karo: OpenTelemetry metrics (RED) + structured logs + traces
4. Collect: Prometheus scrape (ya OTLP → Collector), logs/traces backend
5. Dashboards: RED overview pehle, phir drill-down (route, pod, dependency)
6. Alerts: symptoms pe (error ratio, latency, burn rate) — har alert ke saath runbook
7. Incident ke baad: kya dikh nahi raha tha? Naya metric/log/trace add karo
```

## 9. Installation and configuration

Is lesson mein install nahi — agle lesson mein Prometheus chalayenge. Tools ki pehchaan aur cost:

| Tool | Kaam | License / cost |
| --- | --- | --- |
| Prometheus | Metrics scrape, store, PromQL, rules | Free, open source (Apache 2.0, CNCF graduated) |
| Alertmanager | Alerts group/route/silence | Free, open source |
| Grafana OSS | Dashboards, explore | Free (AGPLv3); Enterprise paid |
| Grafana Cloud | Managed Grafana + metrics/logs/traces | Free tier (usage limits, 14 din retention), phir paid |
| Loki / Tempo | Logs / traces | Free, open source (AGPLv3) |
| OpenTelemetry | Vendor-neutral instrumentation + Collector | Free, open source (CNCF) |
| Azure Monitor managed Prometheus + Azure Managed Grafana | Managed on Azure | Paid (ingestion/query, Grafana Standard tier) |

Versions (Dec 2026): Prometheus 3.x latest line (3.17.0 tag GitHub pe, 3.13 LTS), Grafana 13.x (13.4.0), Alertmanager 0.35.x.

## 10. Practical commands and code

Ye lesson concepts ka hai; koi command nahi chalani. Neeche ek "RED checklist" hai jo tum EMS ke har naye endpoint ke liye PR review mein use kar sakte ho.

```text
Naye endpoint ka observability checklist:
[ ] Route template label (/api/employees/{id}), raw URL nahi
[ ] 5xx aur unhandled exceptions metric mein dikhte hain
[ ] Latency histogram ke buckets endpoint ki speed ke hisaab se theek
[ ] Business outcome counter (agar important flow hai)
[ ] Structured log with traceId (logs ↔ traces jodne ke liye)
[ ] Dashboard panel + alert/SLO mein shamil? Runbook link?
```

## 11. Expected output

Is lesson mein koi command output nahi hai. Expected "output" ek decision document hai — EMS ke liye pehla SLO draft:

```text
Service: EMS API (staging/prod)
SLI 1 (availability): non-5xx responses / all responses, sab routes
SLO 1: 99.5% over rolling 30 days  → error budget 0.5% (≈ 216 min full outage equivalent)
SLI 2 (latency): /api/employees requests < 1s
SLO 2: 95% over rolling 30 days
Alerting: fast burn (14.4x, 1h) → page; slow burn (6x, 6h) → ticket
Owner: EMS platform team; review monthly
```

216 minute wala number advanced chapter ke `slo_budget.py` script ke real run se aata hai.

## 12. Common errors and solutions

```callout-mistake
Galti: Average latency pe dashboard aur alert
Kyun: Average slow users ko chhupa deta hai — 95% fast requests 5% bahut slow ko dabaa deti hain.
Solution: Histogram metric lo aur p95/p99 dekho (histogram_quantile).
```

```callout-mistake
Galti: Har cheez pe alert — CPU 70%, memory 60%, disk 50%...
Kyun: Alert fatigue — team alerts ignore karne lagti hai, asli incident miss.
Solution: Page sirf user-facing symptoms pe (errors, latency, SLO burn); baaki dashboards/tickets.
```

```callout-mistake
Galti: "Logs hain na, metrics ki kya zaroorat"
Kyun: Logs se trend/aggregate nikalna mehenga aur slow; alerts unreliable.
Solution: Metrics alerting/trends ke liye, logs detail ke liye, traces request flow ke liye — teeno saath.
```

## 13. Industry-level usage

- Kubernetes pe Prometheus + Grafana de-facto standard; managed versions har cloud mein (Azure Monitor managed Prometheus, Amazon Managed Prometheus, Grafana Cloud).
- OpenTelemetry instrumentation ka standard ban chuka hai — vendor lock-in kam.
- SRE practices: SLOs, error budgets, blameless postmortems, on-call rotations.
- Observability cost bada topic hai — cardinality aur log volume control karna platform teams ka daily kaam.

## 14. Best practices

- Users ki nazar se SLIs chuno; RED har service ke liye, USE har resource ke liye.
- Percentiles, averages nahi.
- Symptom-based paging, cause-based dashboards.
- Har alert ke saath runbook link aur owner.
- Labels bounded rakho (route template, status code) — userId/employeeId kabhi label nahi.
- OpenTelemetry se instrument karo taaki backend badalna aasaan rahe.

## 15. Beginner interview questions

### Q1. Monitoring aur observability mein farak?
Monitoring known sawalon ko track karta hai aur alert karta hai; observability telemetry se unknown problems bhi explore karke samajhne ki ability hai.

### Q2. Teen main telemetry signals?
Metrics, logs aur traces (profiles chautha emerging signal).

### Q3. RED method kya hai?
Rate, Errors, Duration — request-driven services ke liye core metrics.

### Q4. SLO aur SLA mein farak?
SLO internal reliability target hai; SLA customer contract hai jisme breach pe penalty hoti hai.

## 16. Advanced interview questions

### Q1. Error budget ka practical use kya hai?
Reliability aur feature velocity ke beech decision tool: budget bacha hai to risky releases ok; khatam to freeze/reliability work. Alerting bhi budget burn rate pe hoti hai.

### Q2. p99 latency pe alert karna hamesha theek kyun nahi?
Low traffic pe p99 kuch hi requests se decide hota hai — noisy; aur histogram buckets ki resolution se error aata hai. SLO-based ratio (fraction of requests under threshold) zyada stable hai.

### Q3. Symptom-based alerting ka argument?
Users jo mehsoos karte hain (errors, latency) wahi page kare; causes (CPU, GC) bahut ho sakte hain aur hamesha impact nahi karte — unhe dashboards/diagnosis ke liye rakho.

## 17. Hands-on assignment

- [ ] EMS ke 3 user journeys chuno aur har ek ke liye SLI + SLO likho.
- [ ] Apne kisi current project ka ek incident yaad karo — kaunsa metric/log/trace hota to jaldi pakad lete?
- [ ] RED checklist (section 10) EMS ke `/api/salary/run` endpoint pe apply karo.
- [ ] Grafana Cloud free tier ya Azure Monitor pricing page padh ke apne project ka rough monthly cost socho.

## 18. Revision notes

- Monitoring = known questions + alerts; observability = unknown bhi samajhna.
- Signals: metrics (Prometheus), logs (Loki), traces (Tempo), profiles.
- RED (Rate, Errors, Duration) services; USE (Utilization, Saturation, Errors) resources.
- p95/p99 > average.
- SLI → SLO → SLA; error budget = 100% − SLO.
- Page on symptoms; runbook har alert ke saath.
