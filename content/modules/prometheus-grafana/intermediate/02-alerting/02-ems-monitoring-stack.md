---
slug: ems-monitoring-stack
title: EMS monitoring stack — rule unit tests, Compose stack aur CI mein observability checks
module: prometheus-grafana
difficulty: intermediate
order: 2
estimatedMinutes: 70
prerequisites: [alerting-rules-and-alertmanager, required-checks-and-pr-workflows]
projectStep: 15
officialDocs:
  - https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/
  - https://prometheus.io/docs/prometheus/latest/command-line/promtool/
  - https://prometheus.io/docs/alerting/latest/configuration/
  - https://grafana.com/docs/grafana/latest/administration/provisioning/
  - https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/
lastVerified: 2026-12-12
---

## 1. What is it?

**EMS project step 15:** EMS ke liye poora monitoring stack ek repo folder mein (`samples/ems-monitoring/`), jo locally ek command se chale aur jiski har config CI mein test ho:

| Path | Kya |
| --- | --- |
| `prometheus/prometheus.yml` (+ `prometheus.compose.yml`) | Scrape config — local aur Compose variants |
| `prometheus/rules/ems-recording.yml` | 4 recording rules (rate, error ratio 5m/1h, p95) |
| `prometheus/rules/ems-alerts.yml` | 4 alerts (down, error rate, salary slow, SLO fast burn) |
| `prometheus/tests/ems-alerts.test.yml` | **Rule unit tests** — synthetic series se alerts fire/not-fire verify |
| `alertmanager/alertmanager.yml` | Routing, inhibition, receivers (secrets files) |
| `grafana/provisioning/` + `grafana/dashboards/ems-overview.json` | Data source + RED dashboard as code |
| `docker-compose.monitoring.yml` | Prometheus 3.17.0, Alertmanager 0.35.1, Grafana 13.4.0, demo app |
| `demo-app/ems_metrics_demo.py` | EMS-jaise metrics wala Python demo (real EMS ke aane tak) |
| `scripts/` | dashboard query check, SLO budget, PrometheusRule generator |
| `k8s/` | ServiceMonitor, PrometheusRule, kube-prometheus-stack values (agla chapter) |

Sabse nayi cheez is lesson mein: **`promtool test rules`** — alerts ke liye unit tests. Jaise C# code ke liye xUnit, waise hi alert rules ke liye: "agar 10% errors 12 minute tak hon to `EmsHighErrorRate` fire hona chahiye, 4 minute pe nahi."

## 2. Why do we need it?

- Alert rule ka typo/logic bug tab pata chalta hai jab asli incident miss ho jaata hai — sabse mehenga time.
- Recording rule ka naam badla aur alert purane naam pe — alert chupchaap kabhi fire nahi hoga.
- Threshold change (5% → 2%) ka effect PR mein hi dikhe.
- Naye developer ko ek command se poora stack chahiye — "mere machine pe nahi chalta" khatam.

## 3. What problem does it solve?

1. **Alerts ka regression testing** — synthetic time series, expected alerts/labels/annotations.
2. **Config validation** — promtool/amtool/compose config CI mein.
3. **Reproducible local stack** — pinned image versions, provisioned Grafana.
4. **Single source of truth** — rules files se hi Kubernetes `PrometheusRule` generate.
5. **Secrets hygiene** — password guard, secrets files Git se bahar.

## 4. Simple Hinglish explanation

**Rule unit test file ka structure:**

- `rule_files` — kaunse rules test karne.
- `evaluation_interval` — rules kitni der mein evaluate (30s).
- `tests[]` — har test:
  - `interval` — input samples ke beech gap.
  - `input_series` — synthetic data, **expanding notation** mein: `"0+540x20"` = 0 se shuru, har step +540, 20 steps (counter jo 540/min badhta hai). `"1 1 0 0 0"` = explicit values (up metric down hua).
  - `alert_rule_test` — `eval_time` pe kaunse alerts (labels + annotations) expected; `exp_alerts: []` = koi alert nahi.
  - `promql_expr_test` — kisi expression (jaise recording rule) ki expected value.

EMS test 2 ka maths: 200 counter +540/min, 500 counter +60/min → error ratio = 60 / (540+60) = **0.1** (10%). Threshold 5%, `for: 5m` → 4m pe alert nahi (abhi rate window bhi bhar rahi hai), 12m pe firing. Test 3: 1% errors → na high-error alert, na fast-burn.

**Annotations bhi test hote hain** — `"EMS 5xx error rate 10%"` — matlab `humanizePercentage` template galat hua to test fail.

**Compose stack ki design choices:**

- Images pinned (`prom/prometheus:v3.17.0`, `prom/alertmanager:v0.35.1`, `grafana/grafana:13.4.0`) — Renovate/Dependabot se upgrade PRs.
- Prometheus ke liye alag `prometheus.compose.yml` jisme targets service names hain (`ems-api:9464`, `alertmanager:9093`).
- `GRAFANA_ADMIN_PASSWORD` required (`${VAR:?msg}`).
- Alertmanager secrets `alertmanager/secrets/` (sirf `.example` files Git mein).
- Prometheus `--web.enable-lifecycle` → rules badal ke `curl -X POST localhost:9090/-/reload`.

**Version honesty:** unit tests aur checks yahan Prometheus/promtool **2.45.3** pe chale (Ubuntu package). Compose stack 3.17.0 images use karta hai — Docker daemon na hone ki wajah se compose stack **yahan start nahi hua**, sirf `docker compose config` validate hua. Rule-test file format 2.x aur 3.x mein same hai.

## 5. Normal-life example

```analogy
Fire alarm ka monthly test (button dabao, alarm bajna chahiye) → promtool test rules
Test mein nakli dhuan (smoke spray)                           → input_series synthetic data
"Agarbatti se alarm nahi bajna chahiye"                       → exp_alerts: [] (1% errors)
Building ka approved safety kit (sab ek dabbe mein)           → samples/ems-monitoring folder
Har naye kiraayedaar ko same kit                               → docker compose up
```

Farak: fire alarm saal mein ek baar test hota hai; alert rules har PR pe test hone chahiye.

## 6. Software development example

Unit test (excerpt, `prometheus/tests/ems-alerts.test.yml`):

```yaml
rule_files:
  - ../rules/ems-recording.yml
  - ../rules/ems-alerts.yml
evaluation_interval: 30s
tests:
  - interval: 1m
    input_series:
      - series: 'http_server_request_duration_seconds_count{job="ems-api", http_route="/api/employees", http_response_status_code="200"}'
        values: "0+540x20"
      - series: 'http_server_request_duration_seconds_count{job="ems-api", http_route="/api/employees", http_response_status_code="500"}'
        values: "0+60x20"
    promql_expr_test:
      - expr: ems:http_errors:ratio_rate5m
        eval_time: 10m
        exp_samples:
          - labels: 'ems:http_errors:ratio_rate5m{job="ems-api"}'
            value: 0.1
    alert_rule_test:
      - eval_time: 4m
        alertname: EmsHighErrorRate
        exp_alerts: []
      - eval_time: 12m
        alertname: EmsHighErrorRate
        exp_alerts:
          - exp_labels: { severity: warning, team: ems, job: ems-api }
            exp_annotations:
              summary: "EMS 5xx error rate 10%"
              description: "Pichle 5 minute se 5% se zyada requests fail ho rahi hain."
```

CI workflow idea (GitHub Actions, `promtool` binary step ke saath):

```yaml
- name: Validate monitoring config
  working-directory: samples/ems-monitoring
  run: |
    promtool check config prometheus/prometheus.yml
    promtool test rules prometheus/tests/ems-alerts.test.yml
    amtool check-config alertmanager/alertmanager.yml
    python3 -c "import json; json.load(open('grafana/dashboards/ems-overview.json'))"
    python3 scripts/make_prometheusrule.py && git diff --exit-code k8s/prometheusrule.yaml
```

Last line: agar kisi ne rules badle lekin `PrometheusRule` regenerate nahi kiya to CI fail — dono kabhi out-of-sync nahi.

## 7. Architecture diagram

Diagram local Compose stack aur CI checks dono dikhata hai — ek hi files dono jagah use hoti hain.

```mermaid
flowchart TB
    subgraph CI["PR checks"]
        C1["promtool check config"] --> C2["promtool test rules (3 tests)"] --> C3["amtool check-config + routes test"] --> C4["dashboard JSON + query check"] --> C5["PrometheusRule in sync (git diff)"]
    end
    subgraph LOCAL["docker compose -f docker-compose.monitoring.yml up"]
        APP["ems-api (demo :9464 / .NET :8080)"] -->|"scrape 15s"| PROM["Prometheus v3.17.0 + rules"]
        PROM -->|"alerts"| AM["Alertmanager v0.35.1 → receivers"]
        PROM --> GRAF["Grafana 13.4.0 (provisioned EMS dashboard)"]
    end
    CI -->|"merge"| LOCAL
    CI -->|"merge"| K8S["AKS: PrometheusRule + ServiceMonitor (next chapter)"]
```

## 8. Step-by-step working process

```visual-steps
1. Rules likho → har alert ke liye kam se kam ek "fire" aur ek "no fire" unit test
2. `promtool test rules` local; fail ho to exp vs got padho
3. Alertmanager routes `amtool config routes test` se verify
4. Dashboard JSON + `check_dashboard_queries.py` (staging Prometheus ke against)
5. `scripts/make_prometheusrule.py` se k8s CRD regenerate
6. PR → CI wahi checks; merge
7. Local: `GRAFANA_ADMIN_PASSWORD=... docker compose -f docker-compose.monitoring.yml up -d` → :9090, :9093, :3000
8. Deploy ke baad test alert bhejo, receiver tak pahunchna verify karo
```

## 9. Installation and configuration

- **promtool** Prometheus release ke saath aata hai (binary tarball mein; Docker image mein bhi: `docker run --rm --entrypoint promtool prom/prometheus:v3.17.0 --version`).
- **amtool** Alertmanager release/image ke saath.
- CI mein: release tarball download + checksum verify, ya `prom/prometheus` image ko container job/step mein use karo.
- Python scripts: stdlib + PyYAML (`make_prometheusrule.py`).
- Compose: Docker Desktop (Windows/WSL2) — Docker module.
- Secrets: `alertmanager/secrets/smtp-password`, `teams-webhook-url` (real files Git-ignored; `.example` files sirf format dikhate hain).

## 10. Practical commands and code

Poore stack ka validation set (yahi CI mein bhi):

```bash
cd samples/ems-monitoring
promtool check config prometheus/prometheus.yml
promtool test rules prometheus/tests/ems-alerts.test.yml
amtool check-config alertmanager/alertmanager.yml
python3 scripts/make_prometheusrule.py
GRAFANA_ADMIN_PASSWORD=x docker compose -f docker-compose.monitoring.yml config --services
# local stack (Docker wali machine pe):
GRAFANA_ADMIN_PASSWORD='strong-one' docker compose -f docker-compose.monitoring.yml up -d
curl -X POST http://localhost:9090/-/reload      # rules change ke baad
```

## 11. Expected output

Unit tests aur generator — **real runs** (promtool 2.45.3):

```terminal
#! recorded: promtool 2.45.3 + scripts on samples/ems-monitoring, academy workspace, 12 Dec 2026
$ promtool test rules prometheus/tests/ems-alerts.test.yml; echo "exit=$?"
Unit Testing:  prometheus/tests/ems-alerts.test.yml
  SUCCESS

exit=0
$ python3 scripts/make_prometheusrule.py
k8s/prometheusrule.yaml written: 8 rules
$ GRAFANA_ADMIN_PASSWORD=x docker compose -f docker-compose.monitoring.yml config --services; echo "exit=$?"
alertmanager
ems-api
prometheus
grafana
exit=0
```

Teeno tests pehli baar mein pass hue. Test fail kaisa dikhta hai, ye dekhne ke liye expected value jaan-boojh ke 0.1 se 0.2 ki (copy mein) — **real run**:

```terminal
#! recorded: promtool 2.45.3 test rules with a deliberately wrong expectation (copy of tests), academy workspace, 12 Dec 2026
$ promtool test rules prometheus/tests/ems-alerts.test.yml; echo "exit=$?"
Unit Testing:  prometheus/tests/ems-alerts.test.yml
  FAILED:
    expr: "ems:http_errors:ratio_rate5m", time: 10m,
        exp: {__name__="ems:http_errors:ratio_rate5m", job="ems-api"} 2E-01
        got: {__name__="ems:http_errors:ratio_rate5m", job="ems-api"} 1E-01


exit=1
```

`exp` vs `got` seedha batata hai kya galat hai — xUnit ke Assert.Equal jaisa. Compose stack ka `up` yahan nahi chala (Docker daemon nahi) — wo tumhari machine pe pehla real run hoga.

## 12. Common errors and solutions

```callout-mistake
Error: promtool test — "alertname: EmsHighErrorRate, time: 12m, exp:[...] got:[]"
Kyun: `for` duration + rate window ka time eval_time se zyada; ya input series ke labels rule ke selector se match nahi (job label missing).
Solution: Timeline likh ke socho: rate window kab bhari, condition kab true, `for` kab poora; series labels rule jaise rakho.
```

```callout-mistake
Error: test mein annotations mismatch — got "EMS 5xx error rate 10.00%"
Kyun: Template function ka output exact text match hona chahiye.
Solution: `got` wali string expected mein copy karo (agar wahi chahiye), ya template theek karo.
```

```callout-mistake
Galti: Rules file badli, Kubernetes PrometheusRule purana reh gaya
Kyun: Do jagah same rules haath se maintain.
Solution: Generator + CI `git diff --exit-code` check (EMS pattern).
```

## 13. Industry-level usage

- Mature teams har alert ke liye unit tests rakhti hain; rules repos mein CI mandatory.
- Monitoring config bhi IaC: Compose/Helm/Terraform, image pins, upgrade PRs.
- "Observability as code" — Grafana 13 Git Sync, PrometheusRule CRDs, SLO generators.
- Synthetic monitoring (blackbox exporter, Grafana Synthetic Monitoring) end-to-end checks ke liye add hota hai.

## 14. Best practices

- Har alert: fire + no-fire unit test; annotations bhi test.
- CI: config check, rules test, routes test, dashboard query check, generated files in sync.
- Images/tool versions pinned; upgrades PR se.
- Secrets Git se bahar; required env vars guard.
- Ek source of truth (rules files) → generated CRDs.
- Deploy ke baad end-to-end test alert.

## 15. Beginner interview questions

### Q1. `promtool test rules` kya karta hai?
Synthetic input series pe recording/alerting rules evaluate karke expected alerts aur values ke saath compare karta hai.

### Q2. `"0+540x20"` ka matlab?
0 se shuru, har interval +540, 20 baar — counter jaisa badhta series.

### Q3. Monitoring stack ke images version pin kyun?
Reproducible builds, unexpected breaking changes se bachaav, controlled upgrades.

### Q4. `exp_alerts: []` kya test karta hai?
Us eval time pe alert fire **nahi** hona chahiye.

## 16. Advanced interview questions

### Q1. Alert rule test design karte waqt timing kaise sochte ho?
Rate window (5m) bharne ka time + condition true + `for` duration + evaluation interval — eval_time inke baad rakho; boundary ke paas wale times (jaise for se thoda pehle) pe no-fire test bhi.

### Q2. Rules ko Kubernetes aur non-Kubernetes dono jagah kaise use karoge?
Plain rules files source of truth; PrometheusRule CRD generate karo (script/Kustomize/Helm), CI mein drift check; ya ulta CRD se files extract.

### Q3. Monitoring config ka end-to-end test CI mein kaise?
Kind/Compose mein Prometheus + Alertmanager + test app chalao, synthetic failure inject karo, Alertmanager API se alert aana aur test receiver (webhook) pe payload verify karo.

## 17. Hands-on assignment

- [ ] `promtool test rules` chalao; phir `EmsApiDown` ke liye ek extra test likho jo 1m30s pe no-fire check kare.
- [ ] Expected value jaan-boojh ke galat karke failure output padho.
- [ ] Compose stack chala ke Grafana mein EMS dashboard aur Prometheus Alerts page dekho.
- [ ] CI workflow (section 6) apni repo mein add karo aur PR pe chalate dekho.

## 18. Revision notes

- EMS step 15: rules + unit tests + Alertmanager + Grafana provisioning + Compose stack + k8s CRDs.
- `promtool test rules`: input_series (expanding notation), alert_rule_test, promql_expr_test.
- Real: 3 tests pass; galat expectation pe exp vs got failure (exit 1).
- CI: check config, test rules, amtool, dashboard query check, PrometheusRule drift.
- Compose pins: Prometheus v3.17.0, Alertmanager v0.35.1, Grafana 13.4.0; yahan sirf config validate hua.
- Secrets guard + test alert after deploy.
