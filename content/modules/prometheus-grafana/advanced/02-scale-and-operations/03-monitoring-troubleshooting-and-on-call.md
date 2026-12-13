---
slug: monitoring-troubleshooting-and-on-call
title: Monitoring troubleshooting aur on-call — target down, meta-monitoring, inhibition aur runbooks
module: prometheus-grafana
difficulty: advanced
order: 3
estimatedMinutes: 60
prerequisites: [cardinality-retention-and-long-term-storage]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/prometheus/latest/troubleshooting/
  - https://prometheus.io/docs/alerting/latest/alertmanager/#inhibition
  - https://prometheus.io/docs/prometheus/latest/querying/api/#targets
  - https://sre.google/sre-book/being-on-call/
  - https://sre.google/sre-book/postmortem-culture/
lastVerified: 2026-12-12
---

## 1. What is it?

Is module ka aakhri lesson teen cheezon ko jodta hai jo production mein roz kaam aati hain:

1. **Monitoring ki troubleshooting** — target DOWN, "No data", alert fire nahi hua, notification nahi aayi — har ek ka systematic debug path.
2. **Meta-monitoring** — monitoring system khud theek hai ya nahi: Prometheus rule failures, dropped notifications, Alertmanager failed notifications, head series, Watchdog heartbeat.
3. **On-call practice** — alert aaya to kya karna: triage, mitigate, communicate, runbook, postmortem.

Saare examples is workspace ke **real stack** (Prometheus 2.45.3 + Alertmanager 0.26 + demo app) se hain: humne demo app jaan-boojh ke band kiya aur dekha `up` 0 hua, `EmsApiDown` pending → firing hua, aur **inhibition** ne salary-slow warning ko dabaa diya.

## 2. Why do we need it?

- Sabse khatarnak failure: monitoring chupchaap toot jaaye aur sab "green" dikhe.
- Raat 3 baje on-call ke paas clear steps hone chahiye, guesswork nahi.
- Ek incident mein 20 alerts — kaunsa root cause hai? Inhibition/grouping aur triage skills.
- Har incident se seekh kar system aur alerts behtar — postmortems.

## 3. What problem does it solve?

1. **Fast diagnosis** of monitoring problems (scrape, query, rules, routing).
2. **Trust** — meta-monitoring se pata ki alerts sach mein pahunchenge.
3. **Noise reduction** — inhibition, grouping, silences ka sahi use.
4. **Consistent response** — runbooks aur roles.
5. **Continuous improvement** — blameless postmortems + action items.

## 4. Simple Hinglish explanation

**Debug decision tree:**

- **Target DOWN?** → Targets page / `/api/v1/targets` ka `lastError` padho: `connection refused` (app band/port galat), `context deadline exceeded` (NetworkPolicy/firewall/slow endpoint), `401/403` (auth), `server returned HTTP status 404` (galat metrics_path), `sample limit exceeded`.
- **Target nahi dikh raha?** → service discovery/ServiceMonitor selector/labels (pichle chapter).
- **Panel "No data"?** → query Prometheus UI mein chalao; metric naam badla? labels? time range? variables?
- **Alert fire nahi hua?** → expr Prometheus mein chalao, `for` duration, rule file load hui (`/rules` page, `prometheus_rule_evaluation_failures_total`), unit test.
- **Alert fire hua, notification nahi?** → Alertmanager UI: silenced? inhibited? route kis receiver pe (`amtool config routes test`)? receiver error (`alertmanager_notifications_failed_total`, logs)?

**App band hone pe kya hota hai (real run se):**

- Scrape fail → `up=0`, `lastError: connection refused`.
- App ke metrics **stale** ho jaate hain (5 minute lookback ke baad queries mein gayab) — lekin recording rule ke 5m window mein purana data abhi bhi hai, isliye `EmsSalaryRunSlow` kuch der firing rehta hai.
- `EmsApiDown` 2 minute baad firing → Alertmanager **inhibition** rule `EmsApiDown` (source) → same `job` ke `severity=warning` alerts (target) suppress. On-call ko sirf ek page: "API down" — root cause, symptoms nahi.

**Meta-monitoring queries:**

- `up{job="prometheus"}`, `up{job="alertmanager"}` — dusra Prometheus/external checker dekhe.
- `prometheus_rule_evaluation_failures_total` — rules toot rahe hain?
- `prometheus_notifications_dropped_total`, `prometheus_notifications_errors_total` — Prometheus → Alertmanager delivery.
- `alertmanager_notifications_failed_total` — Alertmanager → receivers.
- `prometheus_tsdb_head_series`, process memory — capacity.
- **Watchdog** alert (`vector(1)`, hamesha firing) → external dead man's switch.

**On-call roles (incident ke dauraan):** Incident commander (decisions, coordination), communicator (stakeholders/status page), ops lead (hands-on fix). Chhoti team mein ek insaan kai roles — lekin "pehle mitigate (rollback), phir root cause".

## 5. Normal-life example

```analogy
Ghar ka smoke detector ki battery khatam — beep bhi nahi karega → monitoring silently broken
Detector ka monthly test button                                → Watchdog / meta-monitoring
Bijli gayi: fridge, AC, TV sab "band" — ek hi asli wajah        → EmsApiDown inhibits warnings
Ambulance ka checklist card                                     → runbook
Hospital ka "kya seekha" meeting bina blame ke                  → blameless postmortem
```

Farak: ghar mein ek aadmi sab sambhal leta hai; production incident mein roles alag karna confusion se bachata hai.

## 6. Software development example

EMS runbook template (wiki, `runbook_url` annotation se linked):

```text
Runbook: EmsApiDown (severity: critical)
1. Impact check: Grafana "EMS API — overview" → Target up, RPS, error ratio. Users affected? Status page update.
2. Kubernetes: kubectl get pods -n ems-prod -l app.kubernetes.io/name=ems-api
   - CrashLoopBackOff → kubectl logs --previous (Kubernetes module troubleshooting)
   - Pending → describe pod events (resources/quota)
   - Running but up=0 → NetworkPolicy / ServiceMonitor / port change? Targets page lastError padho
3. Recent change? helm history ems -n ems-prod → rollback: helm rollback ems <prev> --wait
4. Dependency? Azure SQL / Key Vault status, App Gateway health
5. Communicate every 30 min; resolve ke baad postmortem ticket
```

Meta-monitoring alerts (platform team):

```yaml
- alert: Watchdog
  expr: vector(1)
  labels: { severity: none }
  annotations: { summary: "Alerting pipeline heartbeat — ye hamesha firing rehna chahiye" }
- alert: AlertmanagerNotificationsFailing
  expr: rate(alertmanager_notifications_failed_total[10m]) > 0
  for: 10m
  labels: { severity: warning, team: platform }
- alert: PrometheusRuleFailures
  expr: increase(prometheus_rule_evaluation_failures_total[10m]) > 0
  labels: { severity: warning, team: platform }
```

## 7. Architecture diagram

Diagram incident flow aur meta-monitoring loop ek saath dikhata hai.

```mermaid
flowchart TB
    APP["EMS API down"] --> PROM["Prometheus: up=0 → EmsApiDown firing"]
    PROM --> AM["Alertmanager"]
    AM -->|"inhibit warnings (same job)"| SUP["EmsSalaryRunSlow suppressed"]
    AM -->|"severity=critical"| ONC["On-call page"]
    ONC --> RB["Runbook: impact → pods → recent change → rollback"]
    RB --> FIX["Mitigate (helm rollback)"] --> PM["Blameless postmortem → action items"]
    WD["Watchdog (always firing)"] --> AM -->|"heartbeat"| EXT["External dead man's switch"]
    EXT -->|"heartbeat missing"| ONC
    META["Meta alerts: rule failures, notifications failed, head series"] --> AM
```

## 8. Step-by-step working process

```visual-steps
1. Page aaya: acknowledge, alert ka summary + dashboard link kholo
2. Impact: kitne users/routes? SLO burn? Status communicate karo
3. Runbook follow: pods/targets/recent changes/dependencies
4. Mitigate pehle (rollback, scale, failover) — root cause baad mein
5. Monitoring khud doubtful ho to meta-checks: targets lastError, rule failures, Alertmanager failures
6. Resolve; timeline notes rakho (kab kya dekha/kiya)
7. Postmortem (blameless): kya hua, kyun, kaise pakda, kya badlenge (alerts, runbooks, code)
```

## 9. Installation and configuration

- Prometheus UI pages: Status → Targets, Rules, Configuration, TSDB Status; Alerts page (pending/firing).
- Alertmanager UI (`:9093`): alerts, silences, status; `amtool` CLI.
- Dead man's switch services: Healthchecks.io (free tier), PagerDuty/Opsgenie heartbeats, Grafana OnCall/IRM — pricing apne plan ke hisaab se.
- Incident tools: on-call scheduling (PagerDuty, Opsgenie, Grafana IRM, Azure Monitor action groups), status pages, postmortem templates (Google SRE book).
- kube-prometheus-stack mein `Watchdog` aur Prometheus/Alertmanager self-monitoring rules default aate hain.

## 10. Practical commands and code

Demo app band karke troubleshooting signals dekho (stack chal raha ho):

```bash
pkill -f ems_metrics_demo.py
promtool query instant http://127.0.0.1:9090 'up{job="ems-api"}'
curl -s http://127.0.0.1:9090/api/v1/targets | python3 -c "import json,sys;[print(t['labels']['job'], t['health'], t['lastError']) for t in json.load(sys.stdin)['data']['activeTargets']]"
curl -s http://127.0.0.1:9090/api/v1/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['state']) for a in json.load(sys.stdin)['data']['alerts']]"
promtool query instant http://127.0.0.1:9090 'sum(prometheus_rule_evaluation_failures_total)'
curl -s http://127.0.0.1:9093/metrics | grep -E '^alertmanager_notifications_failed_total\{.*integration="webhook"'
curl -s http://127.0.0.1:9093/api/v2/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['status']['state'], len(a['status']['inhibitedBy']), len(a['status']['silencedBy'])) for a in json.load(sys.stdin)]"
```

## 11. Expected output

Demo app band karne ke ~45 second baad — **real run**:

```terminal
#! recorded: Prometheus 2.45.3 + Alertmanager 0.26 after stopping the demo app, academy workspace, 12 Dec 2026
$ promtool query instant http://127.0.0.1:9090 'up{job="ems-api"}'
up{app="ems-api", instance="localhost:9464", job="ems-api"} => 0 @[1797070598.605]
$ curl -s http://127.0.0.1:9090/api/v1/targets | python3 -c "import json,sys;[print(t['labels']['job'], t['health'], t['lastError']) for t in json.load(sys.stdin)['data']['activeTargets']]"
ems-api down Get "http://localhost:9464/metrics": dial tcp 127.0.0.1:9464: connect: connection refused
prometheus up 
$ curl -s http://127.0.0.1:9090/api/v1/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['state']) for a in json.load(sys.stdin)['data']['alerts']]"
EmsApiDown pending
EmsSalaryRunSlow firing
$ promtool query instant http://127.0.0.1:9090 'sum(prometheus_rule_evaluation_failures_total)'
{} => 0 @[1797070598.706]
$ promtool query instant http://127.0.0.1:9090 'prometheus_notifications_dropped_total'
prometheus_notifications_dropped_total{instance="localhost:9090", job="prometheus"} => 0 @[1797070598.733]
$ curl -s http://127.0.0.1:9093/metrics | grep -E '^alertmanager_notifications_failed_total\{.*integration="webhook"'
alertmanager_notifications_failed_total{integration="webhook",reason="clientError"} 0
alertmanager_notifications_failed_total{integration="webhook",reason="other"} 1
alertmanager_notifications_failed_total{integration="webhook",reason="serverError"} 0
```

~100 second aur baad — **real run**:

```terminal
#! recorded: Prometheus 2.45.3 + Alertmanager 0.26 API, academy workspace, 12 Dec 2026
$ curl -s http://127.0.0.1:9090/api/v1/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['state']) for a in json.load(sys.stdin)['data']['alerts']]"
EmsApiDown firing
EmsSalaryRunSlow firing
$ curl -s http://127.0.0.1:9093/api/v2/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['status']['state'], 'inhibitedBy=%d' % len(a['status']['inhibitedBy']), 'silencedBy=%d' % len(a['status']['silencedBy']), a['receivers'][0]['name']) for a in json.load(sys.stdin)]"
EmsApiDown active inhibitedBy=0 silencedBy=0 ems-oncall
EmsSalaryRunSlow suppressed inhibitedBy=1 silencedBy=1 ems-team-chat
```

Kahani padho:

- `lastError` ne seedha bataya "connection refused" — app band hai, network nahi.
- `EmsApiDown` pehle pending (for: 2m), phir firing → route `ems-oncall` (critical).
- `EmsSalaryRunSlow` Prometheus mein abhi bhi firing (5m window ka purana data) — lekin Alertmanager mein **suppressed**: `inhibitedBy=1` (EmsApiDown ki wajah se) aur `silencedBy=1` (pichle lesson ka silence). On-call ko sirf root-cause page.
- Meta-signals: rule failures 0, Prometheus→Alertmanager dropped 0, lekin Alertmanager→webhook **1 failure** (`reason="other"` — wahi missing secret file). `AlertmanagerNotificationsFailing` alert hota to ye pakda jaata.

## 12. Common errors and solutions

```callout-mistake
Galti: Alertmanager khud hi down — koi page nahi, sab "shaant"
Kyun: Alerting pipeline ki koi external check nahi.
Solution: Watchdog → external dead man's switch; Alertmanager HA (2–3 replicas).
```

```callout-mistake
Galti: Incident mein seedha root cause dhoondhne lage, users 45 minute affected
Kyun: Mitigation (rollback) ko priority nahi di.
Solution: Runbook ka pehla step impact + mitigate; root cause baad mein, calm mein.
```

```callout-mistake
Galti: Postmortem mein "Rahul ne galat config push ki" — blame
Kyun: Log chhupane lagte hain, system ki kamzori fix nahi hoti.
Solution: Blameless format: system ne galti hone kyun di (no CI check, no test alert) → action items.
```

## 13. Industry-level usage

- SRE on-call rotations, follow-the-sun schedules, escalation policies.
- Incident management tools + status pages standard; postmortems public/internal.
- Meta-monitoring: cross-cluster Prometheus ek doosre ko monitor, plus SaaS heartbeat.
- Alert quality metrics: pages per week, false positive rate, MTTA/MTTR — monthly review.

## 14. Best practices

- Har alert ke saath runbook aur dashboard link.
- Inhibition rules se root-cause alerts aage; grouping by service.
- Meta-monitoring + Watchdog + notification failure alerts.
- Mitigate first; timeline likho.
- Blameless postmortems, tracked action items.
- On-call load monitor karo — burnout bhi reliability risk hai.

## 15. Beginner interview questions

### Q1. Target DOWN dikhe to pehla step?
Targets page / API mein `lastError` padhna — connection refused, timeout, 404, auth jaisi wajah wahin dikhti hai.

### Q2. Watchdog alert kya hai?
Hamesha firing rehne wala alert jo external dead man's switch ko heartbeat bhejta hai; band hua to alerting pipeline toot gayi.

### Q3. Inhibition aur silence ka farak?
Inhibition rule-based automatic (source alert firing ho to targets mute); silence manual, time-bound.

### Q4. Blameless postmortem kyun?
Focus system ki kamzoriyon pe, insaan pe nahi — log sach batate hain aur asli fixes hote hain.

## 16. Advanced interview questions

### Q1. App band hone ke baad bhi latency alert firing kyun raha (real run)?
Recording rule 5m rate window use karta hai; target down hone ke baad bhi window mein purane samples hain, isliye kuch minute value bani rahi. Staleness ke baad series gayab hogi; tab tak inhibition noise rokta hai.

### Q2. Prometheus → Alertmanager → receiver chain mein har hop kaise monitor karoge?
`prometheus_notifications_errors_total/dropped_total` (hop 1), `alertmanager_notifications_failed_total` per integration (hop 2), aur end-to-end Watchdog heartbeat external service tak.

### Q3. MTTA aur MTTR kaise improve karoge?
Actionable alerts (kam noise → fast ack), runbooks + one-click rollback, dashboards links, correlated telemetry (exemplars → traces), aur postmortem action items track karna.

## 17. Hands-on assignment

- [ ] Stack chala ke demo app band karo aur section 11 ka sequence khud dekho (pending → firing → suppressed).
- [ ] Watchdog alert + Healthchecks.io (free) heartbeat configure karo.
- [ ] `EmsHighErrorRate` ke liye ek runbook likho (section 6 template).
- [ ] Ek fake incident ka blameless postmortem likho: timeline, root cause, action items.

## 18. Revision notes

- Debug path: targets `lastError` → SD/selectors → query → rules → Alertmanager (silence/inhibit/route/receiver).
- Real: app band → up=0 "connection refused" → EmsApiDown firing → salary warning inhibited + silenced.
- Meta-monitoring: rule failures, notifications dropped/failed, head series, Watchdog.
- Real: Alertmanager webhook failure counter = 1 (missing secret) — alert on it.
- On-call: impact → mitigate → communicate → root cause → postmortem.
- Blameless culture, runbooks, MTTA/MTTR tracking.
