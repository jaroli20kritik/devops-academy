---
slug: building-dashboards
title: EMS dashboard banana — RED panels, variables, thresholds aur dashboards as code
module: prometheus-grafana
difficulty: intermediate
order: 2
estimatedMinutes: 60
prerequisites: [grafana-setup-and-data-sources]
projectStep: null
officialDocs:
  - https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/
  - https://grafana.com/docs/grafana/latest/dashboards/variables/
  - https://grafana.com/docs/grafana/latest/datasources/prometheus/template-variables/
  - https://grafana.com/docs/grafana/latest/panels-visualizations/visualizations/time-series/
  - https://grafana.com/docs/grafana/latest/observability-as-code/
lastVerified: 2026-12-12
---

## 1. What is it?

Grafana **dashboard** = panels ka collection (graphs, stats, tables) jo ek kahani batate hain: "EMS API theek hai ya nahi, aur nahi to kahan problem hai." Is lesson mein EMS ka **RED overview dashboard** banayenge — as code (`samples/ems-monitoring/grafana/dashboards/ems-overview.json`):

- Upar 4 **stat** panels: requests/sec, error ratio (5xx), p95 latency, target up — thresholds ke colours ke saath (hara/naranji/laal).
- **Time series** panels: Rate by route, Errors by route, Duration p50/p95/p99 by route.
- Business panels: salary runs succeeded vs failed, active sessions.
- **Variables** (dropdowns): `$job` aur `$route` (multi-select, "All") — ek dashboard staging/prod aur sab routes ke liye.

9 panels, 11 PromQL queries — aur har query ko real Prometheus pe chala ke verify kiya (section 11).

## 2. Why do we need it?

- On-call ko 10 second mein jawab chahiye: kya users affected hain? Kaunsa route?
- Har engineer apni queries likhe to har baar alag numbers — shared, reviewed dashboard ek "truth".
- Dashboard UI mein haath se bana to environment ke beech copy, history, review — sab mushkil.
- Release ke baad "pehle vs baad" comparison ek jagah.

## 3. What problem does it solve?

1. **Fast triage** — upar summary (stat), neeche drill-down (by route).
2. **Reuse** — variables se ek dashboard kai jobs/environments/routes.
3. **Consistency** — same queries jo alerts/recording rules mein hain.
4. **Versioning** — JSON Git mein, PR review, rollback.
5. **Signal over noise** — thresholds aur units se turant samajh aata hai kya kharab hai.

## 4. Simple Hinglish explanation

**Dashboard design rules (Grafana best practices + RED):**

- Upar se neeche: summary → detail. Z-pattern mein padhte hain — sabse important top-left.
- Har panel ek sawal: "error ratio kitna?" — title sawal ka jawab bataye.
- Units set karo: `reqps`, `percentunit` (0–1 ko % dikhata hai), `s` (seconds). Galat unit = galat decision.
- Thresholds: error ratio 1% naranji, 5% laal (alert thresholds se match).
- Legend mein route naam (`{{http_route}}`) — `legendFormat`.
- Kam panels, sahi panels; "everything dashboard" kisi kaam ka nahi.

**Variables:**

- Query variable: `label_values(http_server_request_duration_seconds_count, job)` — Prometheus se values.
- Chained: `$route` ki values `$job` pe depend: `label_values(...{job="$job"}, http_route)`.
- Multi-select + "All" ke saath regex match use karo: `http_route=~"$route"`.
- `$__rate_interval` — Grafana ka built-in, scrape interval aur panel resolution ke hisaab se sahi rate window (data source mein `timeInterval` set hona chahiye).

**Dashboards as code — options:**

- Raw JSON (export/import) — simple, lekin bada aur diff mushkil.
- Generator: Python/TypeScript se JSON banana (EMS mein ek chhota Python generator se JSON bana), **Grafana Foundation SDK** (Go/TS/Python/Java/PHP), Jsonnet/Grafonnet.
- Grafana 13 ka dynamic dashboards **v2 schema** default hai; purane (v1, `schemaVersion` wale) JSON dashboards import/provision hote hain aur Grafana unhe migrate karta hai — upgrade guide dekh ke apne JSON test karo.
- Terraform Grafana provider ya Git Sync se deploy.

**Dashboard queries ko test karna:** Grafana ke bina bhi har panel ki PromQL ko Prometheus API pe chala ke check kar sakte ho — EMS repo ka `scripts/check_dashboard_queries.py` yahi karta hai (variables ko simple values se replace karke). CI mein staging Prometheus ke against chalao: koi query syntax error ya "empty" (metric rename) ho to PR pe pata chal jaaye.

## 5. Normal-life example

```analogy
Car dashboard: speed, fuel, engine temp ek nazar mein  → stat panels (summary)
Service report mein har part ki detail                  → time series by route (drill-down)
"Kaunsi car?" dropdown fleet manager ke app mein        → $job / $route variables
Fuel gauge ka laal hissa                                → thresholds
Car manufacturer ka fixed design (har car same)         → dashboard JSON in Git
```

Farak: car dashboard badal nahi sakte; Grafana dashboard team ke sawalon ke saath evolve hona chahiye — PR ke through.

## 6. Software development example

Dashboard ka ek stat panel (JSON, `ems-overview.json` se):

```json
{
  "id": 2,
  "type": "stat",
  "title": "Error ratio (5xx)",
  "datasource": { "type": "prometheus", "uid": "prometheus-ems" },
  "fieldConfig": {
    "defaults": {
      "unit": "percentunit",
      "thresholds": {
        "mode": "absolute",
        "steps": [
          { "color": "green", "value": null },
          { "color": "orange", "value": 0.01 },
          { "color": "red", "value": 0.05 }
        ]
      }
    }
  },
  "targets": [
    {
      "refId": "A",
      "expr": "sum(rate(http_server_request_duration_seconds_count{job=\"$job\",http_response_status_code=~\"5..\"}[$__rate_interval])) / sum(rate(http_server_request_duration_seconds_count{job=\"$job\"}[$__rate_interval]))"
    }
  ]
}
```

Variables:

```json
"templating": { "list": [
  { "name": "job", "type": "query", "datasource": { "type": "prometheus", "uid": "prometheus-ems" },
    "query": "label_values(http_server_request_duration_seconds_count, job)", "refresh": 2 },
  { "name": "route", "type": "query", "includeAll": true, "multi": true,
    "query": "label_values(http_server_request_duration_seconds_count{job=\"$job\"}, http_route)", "refresh": 2 }
]}
```

Kubernetes (kube-prometheus-stack) mein yahi JSON ek ConfigMap mein label `grafana_dashboard: "1"` ke saath daalo — Grafana sidecar khud load kar leta hai (advanced chapter).

## 7. Architecture diagram

Diagram dashboard-as-code ka lifecycle dikhata hai — edit se production Grafana tak, beech mein query check.

```mermaid
flowchart LR
    DEV["Developer: generator / JSON edit"] --> PR["Pull request"]
    PR --> CHK["CI: JSON valid + check_dashboard_queries.py vs staging Prometheus"]
    CHK -->|"merge"| GIT["main branch: grafana/dashboards/*.json"]
    GIT -->|"file provisioning / ConfigMap sidecar / Git Sync"| GRAF["Grafana (EMS folder)"]
    GRAF -->|"$job, $route, $__rate_interval"| PROM["Prometheus"]
    ONCALL["On-call"] -->|"alert link → dashboard"| GRAF
```

## 8. Step-by-step working process

```visual-steps
1. Sawal likho: users affected? kaunsa route? kab se? kya badla?
2. Upar row: 4 stats (RPS, error %, p95, up) with units + thresholds
3. Doosri row: Rate aur Errors by route (time series, legend {{http_route}})
4. Teesri row: p50/p95/p99 by route; neeche business panels
5. Variables: job, route (chained, multi, All); `$__rate_interval` har rate mein
6. JSON Git mein; CI mein query check; provisioning se deploy
7. Alert annotations/links dashboard pe; har mahine review — unused panels hatao
```

## 9. Installation and configuration

- Pichle lesson ka Grafana + provisioning. Dashboard JSON `grafana/dashboards/` mein, provider usse folder "EMS" mein load karta hai.
- Import manually: Dashboards → New → Import → JSON paste (data source uid match hona chahiye).
- Community dashboards: grafana.com/grafana/dashboards (jaise Node Exporter Full, Kubernetes views) — import karke apne hisaab se adjust; pehle queries padho.
- Generator tools: Grafana Foundation SDK (open source), grafonnet (Jsonnet), Terraform `grafana` provider — sab free.
- Query check script: Python 3 stdlib only (`scripts/check_dashboard_queries.py`).

## 10. Practical commands and code

Dashboard JSON validate karo aur har panel ki query live Prometheus pe chalao:

```bash
python3 -c "import json;d=json.load(open('grafana/dashboards/ems-overview.json'));print(d['uid'], len(d['panels']), 'panels', sum(len(p['targets']) for p in d['panels']), 'queries')"
python3 scripts/check_dashboard_queries.py grafana/dashboards/ems-overview.json http://127.0.0.1:9090
# Grafana API se deploy (provisioning ke bajaye):
curl -s -u admin:$GRAFANA_ADMIN_PASSWORD -H 'Content-Type: application/json' \
  -d "{\"dashboard\": $(cat grafana/dashboards/ems-overview.json), \"overwrite\": true}" \
  http://localhost:3000/api/dashboards/db
```

## 11. Expected output

Query check — **real run** (Prometheus 2.45.3 + demo app):

```terminal
#! recorded: dashboard JSON + check_dashboard_queries.py against Prometheus 2.45.3, academy workspace, 12 Dec 2026
$ python3 -c "import json;d=json.load(open('grafana/dashboards/ems-overview.json'));print(d['uid'], len(d['panels']), 'panels', sum(len(p['targets']) for p in d['panels']), 'queries')"
ems-overview 9 panels 11 queries
$ python3 scripts/check_dashboard_queries.py grafana/dashboards/ems-overview.json http://127.0.0.1:9090; echo "exit=$?"
OK   panel  1 Requests / sec                         A series=1
OK   panel  2 Error ratio (5xx)                      A series=1
OK   panel  3 p95 latency (all routes)               A series=1
OK   panel  4 Target up                              A series=1
OK   panel  5 Rate — requests/sec by route           A series=4
OK   panel  6 Errors — 5xx/sec by route              A series=4
OK   panel  7 Duration — p50 / p95 / p99 by route    A series=4
OK   panel  7 Duration — p50 / p95 / p99 by route    B series=4
OK   panel  7 Duration — p50 / p95 / p99 by route    C series=4
OK   panel  8 Salary runs (succeeded vs failed)      A series=2
OK   panel  9 Active sessions                        A series=1
0 problem(s)
exit=0
```

Har query valid PromQL hai aur data return karti hai (by-route panels mein 4 series = 4 routes). Ye check Grafana ke rendering ko test **nahi** karta — panel layout, thresholds ke colours aur Grafana 13 ka v1→v2 schema migration tumhare Grafana pe pehli baar dikhega (yahan Grafana nahi chala). Grafana API deploy ka output **simulated**:

```terminal
$ curl -s -u admin:$GRAFANA_ADMIN_PASSWORD -H 'Content-Type: application/json' -d "{\"dashboard\": $(cat grafana/dashboards/ems-overview.json), \"overwrite\": true}" http://localhost:3000/api/dashboards/db
{"id":3,"slug":"ems-api-overview-red","status":"success","uid":"ems-overview","url":"/d/ems-overview/ems-api-overview-red","version":2}
```

## 12. Common errors and solutions

```callout-mistake
Error: Panel pe "No data" lekin Prometheus UI mein query chalti hai
Kyun: Variable empty/galat (`$job` ki value nahi mili), ya `$route` multi-select ke saath `=` use kiya `=~` ki jagah.
Solution: Variable preview check karo; multi/All ke saath hamesha `=~"$route"`.
```

```callout-mistake
Error: Import ke baad har panel "Datasource ${DS_PROMETHEUS} was not found"
Kyun: Export "for sharing externally" ne data source placeholder banaya, ya uid alag hai.
Solution: Provisioned data source ka stable uid (`prometheus-ems`) JSON mein use karo.
```

```callout-mistake
Galti: Rate panels mein hardcoded `[1m]` aur scrape interval 30s
Kyun: Window mein sirf do samples — gaps aur jumpy graphs; zoom-out pe bhi same.
Solution: `$__rate_interval` aur data source mein `timeInterval`.
```

## 13. Industry-level usage

- Teams har service ke liye standard RED dashboard template use karti hain (library panels / generator).
- Dashboards GitOps se (Git Sync, Terraform, Foundation SDK) — UI edits sirf drafts.
- Grafana 13 suggested dashboards aur RED/USE/DORA layout templates onboarding tez karte hain.
- On-call alerts mein dashboard + panel deep link (time range ke saath) standard.

## 14. Best practices

- Summary upar, drill-down neeche; har panel ek sawal.
- Units, thresholds, legends set; thresholds alerts se match.
- Variables chained; multi-select ke saath regex match.
- `$__rate_interval`; recording rules jahan queries bhari hon.
- JSON Git mein, CI query check, stable data source uid.
- Unused panels/dashboards periodically hatao.

## 15. Beginner interview questions

### Q1. Stat aur time series panel kab?
Stat ek current number (threshold colour ke saath) ke liye; time series trend over time ke liye.

### Q2. Dashboard variable kya hota hai?
Dropdown jiski value queries mein `$name` se substitute hoti hai — ek dashboard kai jobs/routes ke liye.

### Q3. `$__rate_interval` kyun use karte hain?
Grafana scrape interval aur panel resolution ke hisaab se rate window chunta hai, gaps/noise se bachata hai.

### Q4. Dashboards ko Git mein kyun rakhte hain?
Review, history, rollback, environments ke beech consistency.

## 16. Advanced interview questions

### Q1. Multi-value variable ke saath PromQL kaise likhoge aur kyun?
`label=~"$var"` — Grafana multiple values ko regex alternation (`a|b`) mein badal deta hai; `=` sirf ek value match karega.

### Q2. Dashboard ki queries CI mein kaise test karoge?
JSON parse, variables substitute, har expr Prometheus `/api/v1/query` pe chala ke syntax error/empty result fail; optionally Grafana instance mein import karke render test.

### Q3. Bhari dashboards ko fast kaise banaoge?
Recording rules (pre-aggregated), kam series per panel (`topk`), time range defaults chhote, min interval, aur panels lazy loading.

## 17. Hands-on assignment

- [ ] `ems-overview.json` Grafana mein provision karo aur `$route` se sirf `/api/salary/run` choose karke dekho.
- [ ] Ek naya panel add karo: "Error ratio by route" (ratio, by route) — JSON mein, phir query check script chalao.
- [ ] Ek query jaan-boojh ke tod ke script ka output dekho (ERR line).
- [ ] Dashboard pe ek link add karo jo runbook URL kholta ho.

## 18. Revision notes

- EMS RED dashboard: 4 stats + rate/errors/duration by route + business panels; 9 panels, 11 queries.
- Units (`reqps`, `percentunit`, `s`), thresholds (1%/5%), legendFormat.
- Variables: `label_values`, chained, multi + `=~`.
- `$__rate_interval` + data source `timeInterval`.
- Dashboards as code: JSON/generator/Foundation SDK/Git Sync; Grafana 13 v2 schema.
- Real run: har query live Prometheus pe OK; Grafana render simulated.
