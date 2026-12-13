---
slug: alerting-rules-and-alertmanager
title: Alerting rules aur Alertmanager — for, labels, routing, grouping, inhibition aur silences
module: prometheus-grafana
difficulty: intermediate
order: 1
estimatedMinutes: 65
prerequisites: [building-dashboards]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/
  - https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/
  - https://prometheus.io/docs/alerting/latest/alertmanager/
  - https://prometheus.io/docs/alerting/latest/configuration/
  - https://prometheus.io/docs/practices/alerting/
lastVerified: 2026-12-12
---

## 1. What is it?

Prometheus alerting do hisson mein bata hai:

1. **Alerting rules** (Prometheus ke andar) — PromQL expressions jo har `evaluation_interval` pe chalti hain. Jo series condition match karein, unke liye alert banta hai. States: **inactive → pending** (condition true, `for` duration poori nahi) **→ firing** (`for` tak lagataar true).
2. **Alertmanager** (alag process) — Prometheus se firing alerts leta hai aur decide karta hai: kisko, kab, kaise bhejna hai — **routing** (labels ke hisaab se receivers), **grouping** (ek jaise alerts ek notification mein), **inhibition** (bada alert chhote ko dabaye), **silences** (maintenance ke dauraan mute), **deduplication** (HA Prometheus pairs se aaye duplicates).

Saath mein **recording rules** — bhari ya baar-baar chalne wali queries ko pre-compute karke naye series ke roop mein save karna (`ems:http_errors:ratio_rate5m`). Alerts aur dashboards dono inhe use karte hain — fast aur consistent.

Grafana ka apna alerting (Grafana-managed alerts) bhi hai; is module mein Prometheus rules + Alertmanager — kyunki ye Kubernetes/PrometheusRule ke saath standard hai aur Git mein rehta hai.

## 2. Why do we need it?

- Dashboard koi 24×7 nahi dekhta — problem pe khud batana chahiye.
- Ek spike (10 second) pe raat 3 baje phone nahi aana chahiye — `for` duration.
- API down hai to uske 15 related alerts (errors, latency, salary) alag-alag nahi aane chahiye — inhibition + grouping.
- Critical cheezein on-call ko, warnings team chat ko, info sirf email — routing.
- Planned maintenance mein alerts mute — silences.

## 3. What problem does it solve?

1. **Automated detection** with noise control (`for`, thresholds).
2. **Right person, right channel** — label-based routing tree.
3. **Alert storms se bachaav** — grouping, inhibition, repeat_interval.
4. **Context** — annotations (summary, description, runbook_url, dashboard link).
5. **Consistency** — recording rules = ek definition, kai consumers.

## 4. Simple Hinglish explanation

**Alert rule ke parts:**

```yaml
- alert: EmsHighErrorRate               # naam
  expr: ems:http_errors:ratio_rate5m > 0.05   # condition (filter: jo series > 0.05 wahi bachengi)
  for: 5m                               # itni der lagataar true
  labels:                               # routing ke liye (severity, team)
    severity: warning
    team: ems
  annotations:                          # insaan ke liye text (templates allowed)
    summary: "EMS 5xx error rate {{ $value | humanizePercentage }}"
```

Templates: `{{ $labels.instance }}`, `{{ $value }}`, functions `humanize`, `humanizePercentage`, `humanizeDuration`.

**Recording rule naming convention:** `level:metric:operations` — jaise `ems:http_errors:ratio_rate5m` (level = ems/job, metric, operation = ratio over rate 5m).

**Alertmanager config ke parts:**

- `route` — tree. Root route ka default receiver; child `routes` `matchers` se (`severity="critical"`). Pehla match jeet-ta hai (jab tak `continue: true` na ho).
- `group_by` — kin labels pe group (`alertname`, `job`). `group_wait` (pehli notification se pehle ruko taaki group ban jaaye, jaise 30s), `group_interval` (group mein naye alerts aaye to dobara kab, 5m), `repeat_interval` (same firing alert ka reminder, 4h).
- `inhibit_rules` — `source_matchers` wala alert firing hai to `target_matchers` wale alerts mute, jab `equal` labels same hon.
- `receivers` — email, webhook (Teams/Slack/on-call tools), PagerDuty, Opsgenie, Microsoft Teams (newer Alertmanager versions mein native `msteamsv2_configs`), etc.
- Secrets files se: `auth_password_file`, `url_file` — config Git mein, secrets nahi.

**Silence vs inhibition:** silence = insaan ne manually mute kiya (time-bound, comment ke saath); inhibition = rule-based automatic.

**Alertmanager HA:** 2–3 replicas cluster mode (gossip), Prometheus sabko alerts bhejta hai, Alertmanager dedupe karta hai.

## 5. Normal-life example

```analogy
Smoke detector jo 1 second ke dhuen pe nahi, 30 second lagataar dhuen pe bajta hai → expr + for
Building control room jo decide karta hai fire brigade ko call ya sirf guard ko → Alertmanager routing
Ek hi floor ke 10 detectors baje → ek call "floor 3 pe aag" → grouping
Poori building ki bijli gayi → lift/AC alarms ignore → inhibition
"Kal 2–4 baje fire drill, alarms ignore karo" → silence
Har alarm ke saath "kya karna hai" card → runbook_url annotation
```

Farak: building mein alarm sab sunte hain; software alerts sirf sahi logon tak jaane chahiye, warna sab ignore karna seekh jaate hain.

## 6. Software development example

EMS alert rules (`prometheus/rules/ems-alerts.yml`) — chaar alerts:

| Alert | Expr (short) | for | Severity |
| --- | --- | --- | --- |
| EmsApiDown | `up{job="ems-api"} == 0` | 2m | critical |
| EmsHighErrorRate | `ems:http_errors:ratio_rate5m > 0.05` | 5m | warning |
| EmsSalaryRunSlow | salary route p95 > 2s | 10m | warning |
| EmsErrorBudgetFastBurn | 1h aur 5m error ratio > 14.4 × 0.5% | 2m | critical |

Alertmanager (`alertmanager/alertmanager.yml`) routing:

```yaml
route:
  receiver: ems-default
  group_by: ["alertname", "job"]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers: [severity="critical"]
      receiver: ems-oncall
      repeat_interval: 1h
    - matchers: [severity="warning", team="ems"]
      receiver: ems-team-chat
inhibit_rules:
  - source_matchers: [alertname="EmsApiDown"]
    target_matchers: [severity="warning"]
    equal: ["job"]
receivers:
  - name: ems-team-chat
    webhook_configs:
      - url_file: /etc/alertmanager/secrets/teams-webhook-url
        send_resolved: true
```

## 7. Architecture diagram

Diagram alert ka safar dikhata hai — Prometheus rule se notification tak, beech ke filters ke saath.

```mermaid
flowchart LR
    R["Prometheus rules (every 15s)"] -->|"inactive → pending → firing (after for)"| P["Firing alerts"]
    P -->|"POST /api/v2/alerts"| AM["Alertmanager"]
    AM --> D["Dedup (HA)"] --> I{"Inhibited?"}
    I -->|"yes"| X["Dropped (EmsApiDown firing)"]
    I -->|"no"| S{"Silenced?"}
    S -->|"yes"| Y["Muted (till silence ends)"]
    S -->|"no"| G["Group by alertname, job (group_wait 30s)"]
    G --> RT{"Route tree"}
    RT -->|"severity=critical"| ONC["ems-oncall webhook"]
    RT -->|"warning + team=ems"| CHAT["ems-team-chat (Teams)"]
    RT -->|"else"| MAIL["ems-default email"]
```

## 8. Step-by-step working process

```visual-steps
1. Recording rules likho (ratio, p95) — alerts aur dashboards ke liye common
2. Alert rules: symptom-based expr, sensible `for`, severity/team labels, summary + runbook annotations
3. `promtool check rules` + `promtool test rules` (agla lesson) CI mein
4. Alertmanager: route tree, group_by, inhibition, receivers (secrets files se)
5. `amtool check-config` + `amtool config routes test` se routing verify
6. Deploy; Prometheus UI → Alerts page pe states dekho; Alertmanager UI pe notifications
7. Maintenance: `amtool silence add`; har incident ke baad alert tune karo (false positive/negative)
```

## 9. Installation and configuration

- Alertmanager: Docker `prom/alertmanager:v0.35.1`, binary (GitHub releases), Helm (kube-prometheus-stack). Is workspace mein Ubuntu package (`prometheus-alertmanager`, 0.26) se real runs hue.
- `amtool` — Alertmanager ka CLI (config check, routes test, alerts query, silences) — package ke saath aata hai.
- Prometheus mein `alerting.alertmanagers` aur `rule_files` (pichle lessons).
- Receivers: Teams ke liye Incoming Webhook/Workflows URL ya `msteamsv2_configs` (Alertmanager docs mein apne version ka support check karo); on-call tools (PagerDuty, Opsgenie, Grafana OnCall/IRM) ke apne integrations — kai paid/free tiers ke saath.
- Kubernetes mein rules `PrometheusRule` CRD se, Alertmanager config `AlertmanagerConfig` CRD ya Helm values se.

## 10. Practical commands and code

Rules aur Alertmanager config validate karo, routing test karo, aur live stack pe firing alert + silence:

```bash
promtool check rules prometheus/rules/ems-recording.yml prometheus/rules/ems-alerts.yml
promtool check rules bad-examples/bad-alerts.yml
promtool check rules bad-examples/bad-alerts-promql.yml
amtool check-config alertmanager/alertmanager.yml
amtool config routes test --config.file=alertmanager/alertmanager.yml severity=critical alertname=EmsApiDown
amtool config routes test --config.file=alertmanager/alertmanager.yml severity=warning team=ems alertname=EmsHighErrorRate
amtool alert query --alertmanager.url=http://127.0.0.1:9093
amtool silence add --alertmanager.url=http://127.0.0.1:9093 --duration=2h --comment="..." --author=devops alertname=EmsSalaryRunSlow
```

## 11. Expected output

Config/rules checks — **real runs** (promtool 2.45.3, amtool from Ubuntu alertmanager package):

```terminal
#! recorded: promtool 2.45.3 + amtool (Ubuntu packages) on samples/ems-monitoring, academy workspace, 12 Dec 2026
$ promtool check rules prometheus/rules/ems-recording.yml prometheus/rules/ems-alerts.yml; echo "exit=$?"
Checking prometheus/rules/ems-recording.yml
  SUCCESS: 4 rules found

Checking prometheus/rules/ems-alerts.yml
  SUCCESS: 4 rules found

exit=0
$ promtool check rules bad-examples/bad-alerts.yml; echo "exit=$?"
Checking bad-examples/bad-alerts.yml
  FAILED:
bad-examples/bad-alerts.yml: not a valid duration string: "5"

exit=1
$ promtool check rules bad-examples/bad-alerts-promql.yml; echo "exit=$?"
Checking bad-examples/bad-alerts-promql.yml
  FAILED:
bad-examples/bad-alerts-promql.yml: 6:15: group "bad-promql", rule 1, "HighErrors": could not parse expression: 1:93: parse error: unclosed left parenthesis

exit=1
$ amtool check-config alertmanager/alertmanager.yml; echo "exit=$?"
Checking 'alertmanager/alertmanager.yml'  SUCCESS
Found:
 - global config
 - route
 - 1 inhibit rules
 - 3 receivers
 - 0 templates

exit=0
$ amtool config routes test --config.file=alertmanager/alertmanager.yml severity=critical alertname=EmsApiDown
Warning: --config.file flag overrides the --alertmanager.url.
ems-oncall
$ amtool config routes test --config.file=alertmanager/alertmanager.yml severity=warning team=ems alertname=EmsHighErrorRate
Warning: --config.file flag overrides the --alertmanager.url.
ems-team-chat
$ amtool config routes test --config.file=alertmanager/alertmanager.yml severity=info alertname=Something
Warning: --config.file flag overrides the --alertmanager.url.
ems-default
```

Dhyan do: pehli bad file mein do galtiyan thi (unclosed bracket aur `for: 5`) lekin promtool ne **sirf pehli** (YAML level duration) batayi — fix karke dobara chalao, tab agli dikhegi.

Live stack — **real run**: demo app ka salary route sach mein slow hai (p95 ~2.4s), to `EmsSalaryRunSlow` 10 minute pending rehne ke baad **firing** hua aur Alertmanager tak pahuncha:

```terminal
#! recorded: Prometheus 2.45.3 + Alertmanager 0.26 (Ubuntu packages) + demo app, academy workspace, 12 Dec 2026
$ curl -s http://127.0.0.1:9090/api/v1/alerts | python3 -c "import json,sys;[print(a['labels']['alertname'], a['state'], a['activeAt'][:19], a['annotations']['summary']) for a in json.load(sys.stdin)['data']['alerts']]"
EmsSalaryRunSlow firing 2026-12-12T09:56:11 Salary run p95 latency 2.368s
$ amtool alert query --alertmanager.url=http://127.0.0.1:9093
Alertname         Starts At                Summary                        State   
EmsSalaryRunSlow  2026-12-12 10:06:11 UTC  Salary run p95 latency 2.376s  active  
$ amtool silence add --alertmanager.url=http://127.0.0.1:9093 --duration=2h --comment="Salary batch tuning chal rahi hai — JIRA EMS-123" --author=devops alertname=EmsSalaryRunSlow
e8beb2c1-0543-4e7b-a195-16529c6f503a
$ amtool silence query --alertmanager.url=http://127.0.0.1:9093
ID                                    Matchers                      Ends At                  Created By  Comment                                           
e8beb2c1-0543-4e7b-a195-16529c6f503a  alertname="EmsSalaryRunSlow"  2026-12-12 12:07:00 UTC  devops      Salary batch tuning chal rahi hai — JIRA EMS-123  
$ grep -c 'Notify for alerts failed' /tmp/am.log
1
$ grep 'Notify for alerts failed' /tmp/am.log | head -1 | grep -o 'err="[^"]*"' | cut -c1-160
err="ems-team-chat/webhook[0]: notify retry canceled due to unrecoverable error after 1 attempts: read url_file: open /etc/alertmanager/secrets/teams-webhook-ur
```

Poori kahani real hai: `activeAt` 09:56:11 (pending) → 10 minute baad 10:06:11 pe firing → route `warning + team=ems` → `ems-team-chat` receiver. Notification **fail** hui kyunki webhook URL ki secret file is workspace mein mount hi nahi thi — `amtool check-config` ne config ko valid bataya tha, lekin file ka hona runtime pe hi pata chalta hai. Sabak: deploy ke baad ek **test alert** bhejo aur Alertmanager ke logs/`alertmanager_notifications_failed_total` metric pe alert rakho.

## 12. Common errors and solutions

```callout-mistake
Galti: `for` nahi lagaya — har chhote spike pe page
Kyun: Ek evaluation true hote hi firing.
Solution: Symptom ke hisaab se `for` (2–10m); fast-burn SLO alerts multi-window se.
```

```callout-mistake
Error: Alerts firing dikh rahe hain lekin notification nahi aayi
Kyun: Receiver fail (galat webhook, secret file missing — upar ka real run), ya silence/inhibition laga hai, ya route kisi aur receiver pe gaya.
Solution: Alertmanager logs, `alertmanager_notifications_failed_total`, `amtool silence query`, `amtool config routes test`.
```

```callout-mistake
Galti: Har alert critical
Kyun: On-call burnout, asli critical miss.
Solution: Severity levels define karo: critical = abhi page (users affected), warning = working hours, info = dashboard.
```

## 13. Industry-level usage

- Alert rules Git mein, PR review, `promtool test rules` CI mein — "alerts as code".
- Har alert ke saath runbook (wiki) aur dashboard link — on-call ka standard.
- Alertmanager → PagerDuty/Opsgenie/Grafana IRM escalation policies; chat (Teams/Slack) for warnings.
- SLO-based burn-rate alerts ne bahut companies mein threshold alerts replace kiye (advanced chapter).
- Alerting pe bhi monitoring: dead man's switch (`Watchdog` alert hamesha firing — band hua to alerting pipeline toot gayi).

## 14. Best practices

- Symptom-based, `for` ke saath, severity aur team labels.
- Recording rules se consistent definitions.
- Annotations: summary, description, runbook_url.
- Routing tree simple; `amtool config routes test` CI mein.
- Inhibition for dependency storms; silences comment + expiry ke saath.
- Secrets files/secret store se; deploy ke baad test alert; notification failures monitor karo.

## 15. Beginner interview questions

### Q1. Alert rule ke states?
inactive, pending (condition true lekin `for` poora nahi), firing.

### Q2. Prometheus aur Alertmanager ka kaam kaise baata hai?
Prometheus rules evaluate karke alerts generate karta hai; Alertmanager unhe group/route/silence karke notifications bhejta hai.

### Q3. Silence kya hai?
Labels match karne wale alerts ko ek time period ke liye manually mute karna.

### Q4. Recording rule kyun?
Bhari/baar-baar ki queries pre-compute karke fast aur consistent results.

## 16. Advanced interview questions

### Q1. group_wait, group_interval, repeat_interval ka farak?
group_wait: naye group ki pehli notification se pehle wait (aur alerts jud sakein); group_interval: same group mein naye alerts pe agli notification ka gap; repeat_interval: kuch na badla to same firing alerts ka reminder.

### Q2. Inhibition ka example aur risk?
API down hone pe uske latency/error warnings inhibit — noise kam. Risk: `equal` labels galat hon to unrelated alerts bhi dab jaayein; inhibition rules narrow rakho.

### Q3. Alerting pipeline khud toot jaaye to kaise pata chalega?
Watchdog/dead man's switch alert jo hamesha firing ho aur external service (Healthchecks, PagerDuty heartbeat) ko bheje — aana band to pipeline down.

## 17. Hands-on assignment

- [ ] Stack chala ke `EmsSalaryRunSlow` ko pending → firing hote dekho (10 min).
- [ ] Ek fake webhook receiver (jaise `python3 -m http.server` ya webhook.site) configure karke notification payload dekho.
- [ ] `amtool silence add` se mute karo aur expire hone ke baad wapas notification aate dekho.
- [ ] Ek `Watchdog` alert (`expr: vector(1)`) add karo aur uska route design karo.

## 18. Revision notes

- Rules: expr + for + labels + annotations; states inactive/pending/firing.
- Recording rules `level:metric:operations`.
- Alertmanager: route tree (matchers), group_by/wait/interval/repeat, inhibition, silences, receivers.
- `promtool check rules` sirf pehli YAML-level galti dikhata hai; `amtool check-config` aur `config routes test`.
- Real run: salary alert firing → ems-team-chat; notification failed (secret file missing) — test alerts zaroori.
- Watchdog se alerting pipeline ki monitoring.
