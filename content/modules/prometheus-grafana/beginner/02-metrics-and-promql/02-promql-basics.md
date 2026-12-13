---
slug: promql-basics
title: PromQL basics — selectors, rate, sum by, ratios aur histogram_quantile (real queries ke saath)
module: prometheus-grafana
difficulty: beginner
order: 2
estimatedMinutes: 60
prerequisites: [metric-types-and-dotnet-instrumentation]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/prometheus/latest/querying/basics/
  - https://prometheus.io/docs/prometheus/latest/querying/functions/
  - https://prometheus.io/docs/prometheus/latest/querying/operators/
  - https://prometheus.io/docs/practices/histograms/
  - https://prometheus.io/docs/prometheus/latest/querying/api/
lastVerified: 2026-12-12
---

## 1. What is it?

**PromQL** (Prometheus Query Language) se tum time series data se sawal poochte ho: "har route pe kitni requests/sec?", "error % kitna?", "p95 latency?". Grafana panels, alert rules aur recording rules — sab PromQL hi hain.

PromQL ke result types:

- **Instant vector** — har series ki ek value, ek time pe: `up`, `ems_active_sessions`.
- **Range vector** — har series ke ek time window ke saare samples: `http_server_request_duration_seconds_count[5m]`. Seedha graph nahi hota; functions (`rate`, `increase`) mein jaata hai.
- **Scalar** — sirf ek number: `0.05`.

Is lesson ki har query is workspace ke **real Prometheus** (2.45.3) pe **real data** (EMS metrics demo app) ke against chali hai — section 11 mein outputs. SQL jaanne wale developer ke liye mapping: selector ≈ `WHERE`, `sum by (x)` ≈ `GROUP BY x`, lekin har cheez time ke saath.

## 2. Why do we need it?

- Raw counter values (`607`) bekaar hain — per-second rate ya 5-minute increase chahiye.
- Dashboards: RED panels (rate, error ratio, p95) PromQL ke bina nahi bante.
- Alerts: "5% se zyada errors 5 minute tak" ek PromQL expression hai.
- Incident investigation: "kaunsa route kharab hai?" — `topk`, `sum by`.

## 3. What problem does it solve?

1. **Counters ko meaningful banana** — `rate`, `increase` resets handle karte hain.
2. **Aggregation** — pods/instances ke across `sum`, `avg`, `max` by labels.
3. **Ratios** — error ratio, cache hit ratio, SLI.
4. **Percentiles from histograms** — `histogram_quantile`.
5. **Absence detection** — `absent()` se "metric hi nahi aa raha".

## 4. Simple Hinglish explanation

**Selectors (filter):**

- `metric{label="value"}` — exact match.
- `!=` — not equal; `=~"5.."` — regex match (status 500–599); `!~` — regex not match.
- Example: `http_server_request_duration_seconds_count{job="ems-api", http_response_status_code=~"5.."}`.

**rate vs increase vs irate:**

- `rate(counter[5m])` — pichle 5 min ka **per-second average** increase. Alerts/dashboards ka default.
- `increase(counter[5m])` — 5 min mein **total** increase (= rate × 300, extrapolated isliye decimal aata hai).
- `irate(counter[5m])` — sirf last do samples — bahut spiky, zoomed-in graphs ke liye.
- Rule of thumb: range window kam se kam **4× scrape_interval** (15s scrape → 1m minimum; Grafana mein `$__rate_interval` use karo).
- Hamesha **pehle `rate`, phir `sum`** — `sum` ke baad rate karoge to counter resets galat dikhenge.

**Aggregation:** `sum by (http_route) (...)` — sirf `http_route` label rakho baaki sab jod do. `without (instance)` — instance hata ke baaki rakho. Operators: `sum`, `avg`, `min`, `max`, `count`, `topk(k, ...)`, `bottomk`, `quantile`.

**Binary operations aur matching:** `A / B` tab kaam karta hai jab dono sides ke labels match karein. Isliye ratio mein dono taraf same `sum by (...)` rakho. Comparison `> 0.05` filter karta hai (sirf true wale series bachte hain) — alert rules isi pe chalte hain.

**Histogram se:**

- Average latency: `rate(..._sum[5m]) / rate(..._count[5m])`.
- p95: `histogram_quantile(0.95, sum by (le, http_route) (rate(..._bucket[5m])))` — `le` label `by` mein **zaroori** hai.

**Useful functions:** `absent(metric)` (metric missing hai to 1), `offset 1d` (kal isi waqt se compare), `avg_over_time(gauge[1h])`, `predict_linear(disk[6h], 4*3600)` (disk 4 ghante mein bharegi?), `clamp_min`, `label_replace`.

## 5. Normal-life example

```analogy
Bijli meter ki total reading (kWh)                         → counter
"Pichle ghante har second kitni units" (average)           → rate(counter[1h])
"Is mahine kitni units"                                    → increase(counter[30d])
Poori building ki bijli = har flat ka jod                   → sum by (building)
"Sabse zyada bijli kaunse 2 flat"                          → topk(2, ...)
"Kitne log 5 min ke andar lift tak pahunche" buckets se p95 → histogram_quantile
"Meter hi gayab hai"                                       → absent()
```

Farak: meter reading ek ghar ki; PromQL mein ek query hazaron series pe ek saath chalti hai — galat `by` ek hi second mein sab labels mila deta hai.

## 6. Software development example

EMS ke RED queries (Grafana dashboard aur recording rules inhi se bane):

```promql
# Rate — requests/sec per route
sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api"}[5m]))

# Errors — 5xx ratio per route
sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api", http_response_status_code=~"5.."}[5m]))
/
sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api"}[5m]))

# Duration — p95 per route
histogram_quantile(0.95, sum by (http_route, le) (rate(http_server_request_duration_seconds_bucket{job="ems-api"}[5m])))

# Business — 5 min mein failed salary runs
increase(ems_salary_runs_total{result="failed"}[5m])
```

SQL analogy for ratio: `SELECT route, SUM(errors)/SUM(total) FROM requests WHERE ts > now()-5min GROUP BY route` — farak ye ki PromQL ise **har time step** pe calculate karke graph deta hai.

## 7. Architecture diagram

Diagram ek p95 query ke steps dikhata hai — inner se outer function tak data kaise badalta hai.

```mermaid
flowchart LR
    A["_bucket series (har route × status × le × instance)"] -->|"[5m] range"| B["Range vectors"]
    B -->|"rate()"| C["Per-second bucket rates"]
    C -->|"sum by (http_route, le)"| D["Instances aur status codes jode, le bacha"]
    D -->|"histogram_quantile(0.95, ...)"| E["Har route ka p95 (seconds)"]
    E -->|"> 2"| F["Alert: EmsSalaryRunSlow"]
```

## 8. Step-by-step working process

Koi bhi naya PromQL likhne ka tareeka:

```visual-steps
1. Metric dhoondo: Prometheus UI / Grafana Explore mein metric browser, `{job="ems-api"}`
2. Selector se filter: job, route, status code
3. Counter hai? → rate()/increase() with [5m] (ya $__rate_interval)
4. Aggregate: sum by (jo labels graph/alert mein chahiye) — histogram ke liye `le` mat bhoolna
5. Ratio/threshold lagao, dono sides ke labels match karao
6. Table view mein result check karo (series count, values sensible?)
7. Bar-bar use hone wali bhari query → recording rule (alerting chapter)
```

## 9. Installation and configuration

- **Prometheus UI** (`:9090`) — Query tab, table/graph, autocomplete. Prometheus 3 ka naya UI explain/metric explorer deta hai.
- **Grafana Explore** — data source chuno, query builder (no-code) ya code mode.
- **promtool** CLI: `promtool query instant <url> '<expr>'`, `promtool query range --start ... --end ... --step 1m <url> '<expr>'` — scripts/CI ke liye.
- **HTTP API**: `GET /api/v1/query?query=...` (instant), `/api/v1/query_range` — har tool yahi use karta hai.
- VS Code: "Prometheus" / PromQL syntax extensions available hain (free).

## 10. Practical commands and code

Real Prometheus pe chalane wali queries (demo stack chal raha ho):

```bash
promtool query instant http://127.0.0.1:9090 'ems_active_sessions'
promtool query instant http://127.0.0.1:9090 'increase(ems_salary_runs_total{result="failed"}[5m])'
promtool query instant http://127.0.0.1:9090 'sum by (http_route) (rate(http_server_request_duration_seconds_sum{job="ems-api"}[5m])) / sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api"}[5m]))'
promtool query instant http://127.0.0.1:9090 'histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket{job="ems-api"}[5m])))'
promtool query instant http://127.0.0.1:9090 'ems:http_latency_seconds:p95_5m'
promtool query instant http://127.0.0.1:9090 'topk(2, sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api", http_response_status_code=~"5.."}[5m])))'
promtool query instant http://127.0.0.1:9090 'absent(up{job="ems-payroll"})'
```

## 11. Expected output

Saare **real runs** (Prometheus 2.45.3 + demo app, 12 Dec 2026; values traffic ke saath badalte hain):

```terminal
#! recorded: promtool query instant against Prometheus 2.45.3 + EMS metrics demo app, academy workspace, 12 Dec 2026
$ promtool query instant http://127.0.0.1:9090 'ems_active_sessions'
ems_active_sessions{app="ems-api", instance="localhost:9464", job="ems-api"} => 49.313822435716766 @[1797069680.132]
$ promtool query instant http://127.0.0.1:9090 'increase(ems_salary_runs_total{result="failed"}[5m])'
{app="ems-api", instance="localhost:9464", job="ems-api", result="failed"} => 95.79048200507373 @[1797069680.166]
$ promtool query instant http://127.0.0.1:9090 'sum by (http_route) (rate(http_server_request_duration_seconds_sum{job="ems-api"}[5m])) / sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api"}[5m]))'
{http_route="/api/employees"} => 0.0452812022872082 @[1797069680.196]
{http_route="/api/employees/{id}"} => 0.02306208265927264 @[1797069680.196]
{http_route="/api/leave"} => 0.1353522964821334 @[1797069680.196]
{http_route="/api/salary/run"} => 0.9984491535295454 @[1797069680.196]
$ promtool query instant http://127.0.0.1:9090 'histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket{job="ems-api"}[5m])))'
{} => 0.38491590683061805 @[1797069680.236]
$ promtool query instant http://127.0.0.1:9090 'topk(2, sum by (http_route) (rate(http_server_request_duration_seconds_count{job="ems-api", http_response_status_code=~"5.."}[5m])))'
{http_route="/api/salary/run"} => 0.3193016066835791 @[1797069680.27]
{http_route="/api/employees"} => 0.2666694737137584 @[1797069680.27]
$ promtool query instant http://127.0.0.1:9090 'absent(up{job="ems-payroll"})'
{job="ems-payroll"} => 1 @[1797069680.305]
$ promtool query instant http://127.0.0.1:9090 'sum(rate(http_server_request_duration_seconds_count{job="ems-api"}[5m))'
query error: bad_data: invalid parameter "query": 1:70: parse error: unexpected ")" in subquery or range, expected ":" or "]"
```

Recording rule se per-route p95 (real, ~5 minute pehle ka run):

```terminal
#! recorded: promtool query instant against Prometheus 2.45.3 + EMS metrics demo app, academy workspace, 12 Dec 2026
$ promtool query instant http://127.0.0.1:9090 'ems:http_latency_seconds:p95_5m'
ems:http_latency_seconds:p95_5m{http_route="/api/employees", job="ems-api"} => 0.09620083634393016 @[1797069394.041]
ems:http_latency_seconds:p95_5m{http_route="/api/employees/{id}", job="ems-api"} => 0.04807257563788092 @[1797069394.041]
ems:http_latency_seconds:p95_5m{http_route="/api/leave", job="ems-api"} => 0.33210450514168166 @[1797069394.041]
ems:http_latency_seconds:p95_5m{http_route="/api/salary/run", job="ems-api"} => 2.4043368467955264 @[1797069394.041]
```

Sabse important sabak in real numbers se: **poori service ka p95 sirf 0.38s** dikhta hai, jabki **salary run ka p95 2.4s** hai. Agar dashboard sirf overall p95 dikhata, salary ki problem chhup jaati — isliye `by (http_route)`. Aur `topk` ne dikhaya ki errors/sec mein bhi salary run top pe hai (uska error ratio ~15% hai, employees ka ~1% — lekin employees pe traffic zyada hai, isliye absolute errors/sec paas-paas). Ratio aur absolute dono dekhna padta hai.

## 12. Common errors and solutions

```callout-mistake
Error: "parse error: unexpected \")\" in subquery or range, expected \":\" or \"]\""
Kyun: Range selector `[5m]` ka bracket band nahi (upar ka real run).
Solution: Error ka column number (1:70) dekho; Grafana/Prometheus UI ka syntax highlighting use karo.
```

```callout-mistake
Galti: `rate(sum(counter)[5m])` jaisa — pehle sum, phir rate
Kyun: Kisi ek pod ke restart se jode hue counter mein girawat aati hai, rate usse reset samajh ke galat spike deta hai.
Solution: Hamesha `sum(rate(counter[5m]))` — rate pehle, sum baad mein.
```

```callout-mistake
Galti: `histogram_quantile(0.95, sum by (http_route) (rate(..._bucket[5m])))` — `le` missing
Kyun: Buckets jud gaye, quantile calculate nahi ho sakta — result NaN/empty.
Solution: `sum by (http_route, le)`.
```

```callout-mistake
Galti: Ratio query empty aati hai
Kyun: Numerator aur denominator ke labels alag (ek side `by (route)`, doosri `by (route, instance)`).
Solution: Dono sides same `sum by (...)`, ya `on()/ignoring()` vector matching samjho.
```

## 13. Industry-level usage

- Har team ke "golden" queries recording rules ban jaate hain (naming: `level:metric:operations`, jaise `ems:http_errors:ratio_rate5m`).
- SLO tools (Sloth, Pyrra, OpenSLO) SLO YAML se PromQL recording + burn-rate alert rules generate karte hain.
- PromQL compatible backends: Thanos, Mimir, VictoriaMetrics, Azure Monitor managed Prometheus, Amazon Managed Prometheus — same queries.
- Query performance: badi ranges aur high-cardinality selectors costly — recording rules aur label filters.

## 14. Best practices

- `rate` pehle, `sum` baad; window ≥ 4× scrape interval; Grafana mein `$__rate_interval`.
- Ratios ke dono sides same grouping.
- Percentile per route/endpoint — overall p95 problems chhupata hai.
- Histogram queries mein `le` hamesha `by` mein.
- Dashboards/alerts ki repeat queries recording rules mein.
- `absent()` se "data aana band" ka alert (scrape config tooti, app rename).

## 15. Beginner interview questions

### Q1. Instant vector aur range vector mein farak?
Instant vector har series ki ek time ki value; range vector har series ke ek time window ke saare samples.

### Q2. `rate()` kya karta hai?
Counter ka range window mein per-second average increase, resets handle karke.

### Q3. `sum by (http_route)` ka matlab?
Baaki labels jod ke sirf `http_route` ke hisaab se group karna.

### Q4. Regex label match ka example?
`http_response_status_code=~"5.."` — saare 5xx.

## 16. Advanced interview questions

### Q1. `rate` vs `irate` kab?
`rate` window average — alerts aur stable graphs; `irate` last do samples — high-resolution zoomed graphs, alerts mein nahi (bahut noisy).

### Q2. `histogram_quantile` ki accuracy kis pe depend karti hai?
Bucket boundaries pe — buckets ke beech linear interpolation hota hai; agar p95 do door ke buckets ke beech hai to error bada. SLO threshold pe bucket boundary rakho, ya native histograms.

### Q3. Do metrics jinke labels alag hain unka ratio kaise?
`on(label1, label2)` ya `ignoring(label)` se matching labels batao; one-to-many ke liye `group_left`/`group_right` (jaise kube_pod_info se pod ka owner join karna).

## 17. Hands-on assignment

- [ ] Section 10 ki saari queries apne stack pe chalao aur outputs compare karo.
- [ ] Salary route ka p99 aur p50 nikaalo — p50 aur p95 ka farak kya batata hai?
- [ ] `offset 10m` se "abhi vs 10 min pehle" request rate compare karo.
- [ ] Ek query likho jo batao kaun se routes ka error ratio 2% se zyada hai.

## 18. Revision notes

- Instant vs range vector; selectors `=`, `!=`, `=~`, `!~`.
- `rate` (per-second avg), `increase` (total), `irate` (spiky); rate pehle, sum baad.
- `sum by (...)` = GROUP BY; ratios mein labels match.
- p95: `histogram_quantile(0.95, sum by (le, route) (rate(_bucket[5m])))`.
- Real run: overall p95 0.38s vs salary p95 2.4s — per-route dekho.
- `absent()`, `topk`, `offset`, `predict_linear` useful.
