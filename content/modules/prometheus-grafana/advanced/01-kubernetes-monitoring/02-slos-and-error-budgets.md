---
slug: slos-and-error-budgets
title: SLOs aur error budgets — SLI queries, burn-rate alerts aur multi-window alerting
module: prometheus-grafana
difficulty: advanced
order: 2
estimatedMinutes: 65
prerequisites: [kube-prometheus-stack-on-aks]
projectStep: null
officialDocs:
  - https://sre.google/workbook/implementing-slos/
  - https://sre.google/workbook/alerting-on-slos/
  - https://prometheus.io/docs/practices/alerting/
  - https://github.com/slok/sloth
  - https://grafana.com/docs/grafana-cloud/alerting-and-irm/slo/
lastVerified: 2026-12-12
---

## 1. What is it?

Pehle lesson mein SLI/SLO/error budget ka idea dekha tha. Ab unhe **PromQL aur alerts** mein badalte hain.

- **SLI query** — "good events ÷ total events" Prometheus mein. EMS availability SLI: non-5xx responses ÷ all responses.
- **SLO** — target + window: 99.5% over 30 days.
- **Error budget** — 0.5% requests fail ho sakti hain 30 din mein.
- **Burn rate** — budget kitni tezi se kharch ho raha hai. Burn rate 1 = exactly 30 din mein budget khatam; burn rate 14.4 = 1 ghante mein 2% budget (aur ~2 din mein poora) khatam.

**Multi-window, multi-burn-rate alerts** (Google SRE Workbook ka recommended pattern):

- **Fast burn** — 1h window mein burn rate > 14.4 **aur** 5m window mein bhi > 14.4 → page (abhi kuch bada toota hai).
- **Slow burn** — 6h window mein > 6 aur 30m mein > 6 → ticket (dheere-dheere kharab).
- Chhoti window (5m/30m) is liye ki problem fix hote hi alert jaldi resolve ho jaaye.

EMS ke rules mein fast-burn alert (`EmsErrorBudgetFastBurn`) implement hai aur unit-tested hai; slow-burn ka pattern is lesson mein.

## 2. Why do we need it?

- "Error rate > 5%" jaisa threshold arbitrary hai — 1% bhi poore din chale to users bahut naraz, aur 10% 30 second ke liye shayad koi farak nahi.
- Burn-rate alerts **user impact ke budget** se jude hain — page tabhi jab SLO sach mein khatre mein ho.
- Product aur engineering ke beech common language: "is mahine 60% budget bacha hai, release ok."
- Alert fatigue kam: fewer, meaningful pages.

## 3. What problem does it solve?

1. **Precision** — sirf significant budget consumption pe page.
2. **Recall** — bada incident jaldi pakda jaata hai (fast burn 2–5 min mein).
3. **Reset time** — short window se alert jaldi clear.
4. **Prioritization** — budget khatam → reliability work; bacha → feature velocity.
5. **Reporting** — mahine ka SLO attainment ek query.

## 4. Simple Hinglish explanation

**Burn rate ka maths:**

- Budget = 1 − SLO = 0.005.
- Observed error ratio (5m) = 0.0175 (EMS demo, real query) → burn rate = 0.0175 / 0.005 = **3.5x**.
- 3.5x pe 30 din ka budget 30 × 24 / 3.5 ≈ **206 ghante** (~8.6 din) mein khatam — chinta ki baat, lekin fast-burn page (14.4x) nahi; slow-burn (6x) bhi nahi — sirf dashboard/report mein dikhna chahiye.

**Thresholds kahan se aate hain (SLO 99.5%):**

| Alert | Long window | Short window | Burn | Error ratio threshold | Budget spent at trigger |
| --- | --- | --- | --- | --- | --- |
| Fast burn (page) | 1h | 5m | 14.4 | > 7.2% | 2% in 1h |
| Slow burn (ticket) | 6h | 30m | 6 | > 3% | 5% in 6h |

Ye numbers `scripts/slo_budget.py` real run se (section 11).

**Recording rules zaroori:** 1h/6h windows ke ratios har evaluation pe raw data se calculate karna bhari hai — `ems:http_errors:ratio_rate5m`, `ems:http_errors:ratio_rate1h` (aur 30m/6h) recording rules banao, alert unpe.

**Low traffic problem:** raat ko 10 requests mein 1 fail = 10% error ratio = fast burn page! Solutions: minimum request count condition (`and sum(rate(..._count[1h])) > 1`), synthetic traffic, ya SLO ko request-based ki jagah time-slice based.

**Latency SLO:** "95% requests < 1s" — histogram bucket se: `sum(rate(..._bucket{le="1"}[5m])) / sum(rate(..._count[5m]))`. Isliye bucket boundary SLO threshold pe honi chahiye (`le="1"` bucket ASP.NET Core default buckets mein hai).

**Tools:** Sloth aur Pyrra (open source) SLO YAML se recording + multi-window alert rules generate karte hain; Grafana Cloud SLO, Azure Monitor SLO features bhi.

## 5. Normal-life example

```analogy
Mahine ka mobile data 30 GB                          → error budget
Normal: roz ~1 GB                                     → burn rate 1
Aaj 1 ghante mein 2 GB khatam (video auto-play on)    → fast burn → turant settings badlo (page)
Har din 1.5 GB — mahine ke beech khatam hoga          → slow burn → weekend pe dekh lo (ticket)
"Kitna bacha" SMS                                     → SLO dashboard (budget remaining)
Data khatam → sirf zaroori kaam                       → budget exhausted → feature freeze
```

Farak: mobile data ka bill aata hai; error budget ka "bill" users ka bharosa hai.

## 6. Software development example

EMS fast-burn alert (`prometheus/rules/ems-alerts.yml`):

```yaml
- alert: EmsErrorBudgetFastBurn
  expr: |
    ems:http_errors:ratio_rate1h > (14.4 * 0.005)
    and
    ems:http_errors:ratio_rate5m > (14.4 * 0.005)
  for: 2m
  labels: { severity: critical, team: ems }
  annotations:
    summary: "EMS error budget tezi se khatam ho raha hai (fast burn)"
```

Slow-burn add karne ke liye (pattern):

```yaml
# recording rules
- record: ems:http_errors:ratio_rate30m
  expr: sum by (job) (rate(http_server_request_duration_seconds_count{http_response_status_code=~"5.."}[30m])) / sum by (job) (rate(http_server_request_duration_seconds_count[30m]))
- record: ems:http_errors:ratio_rate6h
  expr: sum by (job) (rate(http_server_request_duration_seconds_count{http_response_status_code=~"5.."}[6h])) / sum by (job) (rate(http_server_request_duration_seconds_count[6h]))
# alert
- alert: EmsErrorBudgetSlowBurn
  expr: ems:http_errors:ratio_rate6h > (6 * 0.005) and ems:http_errors:ratio_rate30m > (6 * 0.005)
  for: 15m
  labels: { severity: warning, team: ems }
```

SLO attainment (Grafana stat panel, 30d): `1 - (sum(increase(..._count{http_response_status_code=~"5.."}[30d])) / sum(increase(..._count[30d])))` — bahut lambi range bhari hai; production mein recording rules ya long-term store (agla chapter).

## 7. Architecture diagram

Diagram SLO pipeline dikhata hai — raw metrics se budget dashboard aur do tarah ke alerts tak.

```mermaid
flowchart LR
    RAW["http_server_request_duration_seconds_count (5xx vs all)"] --> R5["ems:..ratio_rate5m"]
    RAW --> R30["ratio_rate30m"]
    RAW --> R1H["ratio_rate1h"]
    RAW --> R6H["ratio_rate6h"]
    R1H --> FAST{"1h > 7.2% AND 5m > 7.2%"}
    R5 --> FAST
    R6H --> SLOW{"6h > 3% AND 30m > 3%"}
    R30 --> SLOW
    FAST -->|"page (critical)"| ONC["On-call"]
    SLOW -->|"ticket (warning)"| TEAM["Team backlog"]
    RAW --> DASH["SLO dashboard: attainment, budget remaining, burn rate"]
```

## 8. Step-by-step working process

```visual-steps
1. Critical user journeys chuno; har ek ka SLI (good/total) define karo
2. SLO + window (99.5% / 30d) stakeholders ke saath agree karo
3. Recording rules: 5m, 30m, 1h, 6h error ratios
4. Fast burn (14.4x, 1h+5m) → page; slow burn (6x, 6h+30m) → ticket
5. Low-traffic guard (minimum request rate) zaroorat ho to
6. Unit tests: fast burn fire, normal traffic no-fire
7. SLO dashboard + monthly review: budget consumption ke hisaab se priorities
```

## 9. Installation and configuration

- Kuch extra install nahi — Prometheus recording/alerting rules hi kaafi.
- Generators (optional, free): **Sloth** (`sloth generate -i slo.yaml`), **Pyrra** (Kubernetes operator + UI).
- Grafana: SLO dashboard templates (grafana.com dashboards) ya Grafana Cloud SLO app (paid features ke saath).
- Script: `python3 scripts/slo_budget.py <slo%> <days> [observed_error_ratio]` — thresholds aur burn time nikaalne ke liye.

## 10. Practical commands and code

Budget/thresholds nikaalo, live burn rate dekho, aur fast-burn rule ka unit test chalao:

```bash
python3 scripts/slo_budget.py 99.5 30
python3 scripts/slo_budget.py 99.5 30 0.0175
promtool query instant http://127.0.0.1:9090 'ems:http_errors:ratio_rate5m / 0.005'
promtool query instant http://127.0.0.1:9090 '1 - (sum(increase(http_server_request_duration_seconds_count{job="ems-api",http_response_status_code=~"5.."}[15m])) / sum(increase(http_server_request_duration_seconds_count{job="ems-api"}[15m])))'
promtool test rules prometheus/tests/ems-alerts.test.yml
```

## 11. Expected output

SLO calculator — **real run**:

```terminal
#! recorded: python3 scripts/slo_budget.py (samples/ems-monitoring, academy workspace), 12 Dec 2026
$ python3 scripts/slo_budget.py 99.5 30
SLO 99.500% over 30 days
error budget         : 0.500% requests (= 216 min of full outage)
burn 14.4x for     1h -> 2% budget spent; alert threshold error ratio > 7.20%
burn    6x for     6h -> 5% budget spent; alert threshold error ratio > 3.00%
burn    1x for   720h -> 100% budget spent; alert threshold error ratio > 0.50%
$ python3 scripts/slo_budget.py 99.5 30 0.0175
SLO 99.500% over 30 days
error budget         : 0.500% requests (= 216 min of full outage)
burn 14.4x for     1h -> 2% budget spent; alert threshold error ratio > 7.20%
burn    6x for     6h -> 5% budget spent; alert threshold error ratio > 3.00%
burn    1x for   720h -> 100% budget spent; alert threshold error ratio > 0.50%
observed error ratio 1.75% -> burn rate 3.5x -> poora budget 205.7 ghante mein khatam
```

Live Prometheus (demo app) — **real run**:

```terminal
#! recorded: promtool query instant against Prometheus 2.45.3 + EMS metrics demo app, academy workspace, 12 Dec 2026
$ promtool query instant http://127.0.0.1:9090 'ems:http_errors:ratio_rate5m / 0.005'
{job="ems-api"} => 3.371985487657394 @[1797070201.969]
$ promtool query instant http://127.0.0.1:9090 '1 - (sum(increase(http_server_request_duration_seconds_count{job="ems-api",http_response_status_code=~"5.."}[15m])) / sum(increase(http_server_request_duration_seconds_count{job="ems-api"}[15m])))'
{} => 0.9836774535877542 @[1797070201.995]
```

Demo app pe pichle 15 minute ka availability SLI **98.37%** — SLO 99.5% se kam; burn rate ~3.4x. Matlab: page nahi (14.4 se bahut neeche), slow-burn ticket bhi nahi (6 se neeche), lekin agar ye 8–9 din chala to budget khatam — SLO dashboard/weekly review mein dikhna chahiye. Iski wajah salary route ke ~15% errors hain — overall SLI ek route ki kharabi ko chhupa nahi sakta, lekin pehchanne ke liye per-route breakdown chahiye.

Fast-burn rule ka unit test (test 3: 1% errors 90 minute → no fire) pichle chapter ke `promtool test rules` real run mein pass hua (`SUCCESS`).

## 12. Common errors and solutions

```callout-mistake
Galti: SLO 100% ya 99.999% rakh diya
Kyun: Error budget zero/na ke barabar — har deploy risk, har chhoti problem page; dependencies (Azure SQL SLA) khud itni reliable nahi.
Solution: Users ki zaroorat aur dependencies ke SLA dekh ke realistic SLO (99.5%/99.9%).
```

```callout-mistake
Galti: Sirf long-window (1h) burn-rate alert
Kyun: Problem fix hone ke baad bhi alert ek ghante tak firing (reset slow).
Solution: Short window AND condition (5m) — multi-window pattern.
```

```callout-mistake
Galti: Raat ko kam traffic pe fast-burn page (2 mein se 1 request fail)
Kyun: Ratio chhote denominator pe bahut uchhalta hai.
Solution: Minimum traffic condition, synthetic probes, ya time-slice SLO.
```

## 13. Industry-level usage

- SRE teams SLO-based alerting ko default maanti hain; threshold alerts sirf specific cases mein.
- SLOs product reviews mein — error budget policies (budget khatam → freeze) likhit hoti hain.
- Tools: Sloth/Pyrra, Grafana SLO, Nobl9, Datadog SLOs; OpenSLO spec vendor-neutral format.
- Dependencies ke SLA (Azure SQL, AKS Standard tier uptime SLA) ko apne SLO mein factor karna.

## 14. Best practices

- SLI users ke experience se (edge/gateway pe measure best).
- Realistic SLO, documented error budget policy.
- Multi-window multi-burn-rate; fast = page, slow = ticket.
- Recording rules for all windows; unit tests.
- Low-traffic guards.
- Monthly SLO review; budget data se roadmap decisions.

## 15. Beginner interview questions

### Q1. Burn rate kya hai?
Error budget kis speed se kharch ho raha hai — observed error ratio ÷ allowed error ratio.

### Q2. 99.5% SLO ka 30 din mein error budget minutes mein?
~216 minute full outage ke barabar.

### Q3. Fast burn aur slow burn alerts mein farak?
Fast burn bade sudden incidents ke liye page (14.4x, 1h); slow burn dheere kharabi ke liye ticket (6x, 6h).

### Q4. Multi-window kyun?
Short window se alert jaldi resolve hota hai aur long window se false positives kam.

## 16. Advanced interview questions

### Q1. 14.4 number kahan se aata hai?
30 din window mein 1 ghante mein 2% budget kharch hone ka rate: 0.02 × 720h / 1h = 14.4.

### Q2. Latency SLO PromQL mein kaise?
Good = requests jo threshold bucket ke andar (`_bucket{le="1"}`), total = `_count`; ratio of rates; bucket boundary threshold pe honi chahiye.

### Q3. SLO ko gateway pe measure karna app metrics se better kyun?
Gateway user ke paas hai — app down/unreachable ho to bhi failures count hote hain (app metrics tab gayab ho jaate hain), aur network/proxy errors bhi shamil.

## 17. Hands-on assignment

- [ ] EMS ke liye slow-burn recording rules + alert add karo aur dono (fire/no-fire) unit tests likho.
- [ ] `slo_budget.py` se 99.9% SLO ke thresholds nikaalo — 99.5% se compare karo.
- [ ] Latency SLO ("95% of /api/employees < 1s") ka SLI query likho aur demo app pe chalao.
- [ ] Ek SLO dashboard design karo: attainment, budget remaining, burn rate panels.

## 18. Revision notes

- SLI = good/total; SLO = target + window; budget = 1 − SLO.
- Burn rate = error ratio / budget; 14.4x (1h, page), 6x (6h, ticket).
- Multi-window AND condition (1h+5m, 6h+30m) for precision + fast reset.
- Recording rules for windows; low-traffic guard; unit tests.
- Real: demo SLI 98.37% (15m), burn ~3.4x → no page; budget 216 min/30d.
- Sloth/Pyrra generators; realistic SLOs.
