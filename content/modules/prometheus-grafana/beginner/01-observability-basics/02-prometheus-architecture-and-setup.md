---
slug: prometheus-architecture-and-setup
title: Prometheus architecture aur setup — pull model, TSDB, prometheus.yml aur targets
module: prometheus-grafana
difficulty: beginner
order: 2
estimatedMinutes: 55
prerequisites: [what-is-observability-and-monitoring, docker-compose-multi-container]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/introduction/overview/
  - https://prometheus.io/docs/prometheus/latest/getting_started/
  - https://prometheus.io/docs/prometheus/latest/configuration/configuration/
  - https://prometheus.io/docs/introduction/release-cycle/
  - https://prometheus.io/docs/prometheus/latest/storage/
lastVerified: 2026-12-12
---

## 1. What is it?

**Prometheus** ek open-source monitoring system aur **time series database (TSDB)** hai. 2012 mein SoundCloud pe bana, 2016 mein Kubernetes ke baad CNCF ka doosra project bana, aur aaj cloud-native metrics ka standard hai.

Core idea — **pull model**: tumhari app ek HTTP endpoint (`/metrics`) pe apne current numbers plain text mein dikhati hai; Prometheus har `scrape_interval` (jaise 15s) pe khud jaakar unhe padhta (**scrape**) hai aur apne TSDB mein timestamp ke saath save karta hai.

Prometheus ke parts:

- **Retrieval / scraper** — targets ko scrape karta hai (static list ya **service discovery**: Kubernetes, Azure VMs, Consul, file).
- **TSDB** — local disk pe compressed time series (default retention 15 din).
- **PromQL engine** — query language (agla chapter).
- **Rules engine** — recording rules (pre-computed queries) aur alerting rules.
- **HTTP API + web UI** — `:9090`, Grafana yahi API use karta hai.
- Bahar: **exporters** (node-exporter, SQL exporter, blackbox), **Alertmanager** (notifications), **Pushgateway** (short-lived batch jobs ke liye — rarely chahiye).

**Versions (Dec 2026):** Prometheus 3.0 Nov 2024 mein aaya — saat saal mein pehla major (naya UI, UTF-8 metric names, OTLP receiver, native histograms ki taraf). Uske baad har ~6 hafte minor: GitHub pe latest tag **v3.17.0**, aur **3.13 LTS** jiski support 31 Jul 2027 tak hai. Production mein ya to latest minor follow karo ya LTS lo.

**Is lesson ke real runs ka sach:** is workspace mein Ubuntu ka packaged Prometheus **2.45.3** install hua (`apt`) — official 3.x binary download yahan allowed nahi tha. Is lesson ke config, `promtool` checks aur API outputs 2.45.3 pe RECORDED hain; jo cheezein hum use kar rahe hain (scrape config, rules, PromQL basics, HTTP API) 3.x mein same chalti hain. 3.x-only features ko text mein alag bataya gaya hai.

## 2. Why do we need it?

- EMS ke 3 pods, 2 environments, SQL, nodes — sabke numbers ek jagah, time ke saath.
- Kubernetes mein pods dynamic hain — Prometheus Kubernetes API se khud naye pods dhoondh leta hai (service discovery); manually IP list nahi.
- Alerts ke liye reliable source: Prometheus apne aap mein simple hai, single binary, external DB pe depend nahi.
- Grafana dashboards ke liye standard data source.

## 3. What problem does it solve?

1. **Collection at scale** — hazaron targets ko efficiently scrape.
2. **Efficient storage** — numeric samples compressed (~1–2 bytes/sample typical).
3. **Health of targets** — har scrape ke saath `up` metric: target reachable (1) ya nahi (0) — free mein "is service down?" signal.
4. **Flexible querying** — PromQL se rate, ratios, percentiles, aggregations.
5. **Rules + alerts** — continuous evaluation, Alertmanager ko bhejna.

## 4. Simple Hinglish explanation

**Time series kya hai?** Ek metric naam + labels ka unique combination, aur uske (timestamp, value) samples:

```text
http_server_request_duration_seconds_count{job="ems-api", http_route="/api/employees", http_response_status_code="200"}
  @10:00:00 → 1520,  @10:00:15 → 1631,  @10:00:30 → 1745 ...
```

Har alag label value = alag series. Isliye labels "bounded" hone chahiye (cardinality — advanced chapter).

**Pull vs push:** Push (app khud data bhejti hai, jaise StatsD/OTLP) vs pull (Prometheus mangta hai). Pull ke fayde: Prometheus ko pata hai kaun target hona chahiye aur kaun down hai (`up == 0`), app ko Prometheus ka address nahi pata hona chahiye, aur debugging aasaan (`curl /metrics` khud dekho). Short-lived jobs ke liye Pushgateway ya OTLP push. Prometheus 3 OTLP metrics receive bhi kar sakta hai (feature flag/config se).

**prometheus.yml ke main hisse:**

- `global` — `scrape_interval`, `evaluation_interval`, `external_labels` (jaise `environment: prod` — remote storage/federation mein kaam aata hai).
- `rule_files` — recording/alerting rules ki files.
- `alerting.alertmanagers` — alerts kahan bhejne.
- `scrape_configs` — har `job_name` ke targets (static ya `kubernetes_sd_configs`), `metrics_path`, `relabel_configs`.

Prometheus har target ke samples pe `job` aur `instance` labels khud lagata hai.

**Storage:** recent data memory "head block" mein, har 2 ghante disk blocks banti hain, WAL (write-ahead log) crash se bachata hai. Retention `--storage.tsdb.retention.time=15d` ya `--storage.tsdb.retention.size=50GB`. Prometheus ek node ka DB hai — HA ke liye do identical Prometheus chalate hain, long-term ke liye Thanos/Mimir/remote_write (advanced chapter).

## 5. Normal-life example

```analogy
Society ka watchman har 15 minute har flat ka meter padh ke register mein likhta hai → Prometheus scrape (pull)
Har flat ke bahar meter (number dikhata hai)                                  → app ka /metrics endpoint
Register                                                                      → TSDB
Flat number + meter type (bijli/paani)                                        → labels (instance, metric name)
Kisi flat ka darwaza band, meter padh nahi paaya → "absent" note               → up == 0
Society secretary ka rule: "paani 2 din se zyada band to complaint"            → alerting rule
```

Farak: watchman thak jaata hai; Prometheus har 15 second bina ruke padhta hai — lekin agar flat (target) hazaron mein hon to register (disk/memory) ka size plan karna padta hai.

## 6. Software development example

EMS local Prometheus config (`samples/ems-monitoring/prometheus/prometheus.yml`):

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    environment: local

rule_files:
  - rules/ems-recording.yml
  - rules/ems-alerts.yml

alerting:
  alertmanagers:
    - static_configs:
        - targets: ["localhost:9093"]

scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]
  - job_name: ems-api
    metrics_path: /metrics
    static_configs:
      - targets: ["localhost:9464"]
        labels:
          app: ems-api
```

Target `localhost:9464` pe **demo app** hai (`demo-app/ems_metrics_demo.py`) — ek chhota Python program jo EMS API jaise hi metric names expose karta hai (`http_server_request_duration_seconds` histogram, `ems_salary_runs_total`), synthetic traffic ke saath. Asli .NET EMS API is workspace mein compile nahi ho sakti (SDK nahi), isliye demo app se **real Prometheus pe real data** aaya. Real EMS ke saath target bas `ems-api:8080` ho jaayega.

Docker Compose version (`docker-compose.monitoring.yml`) mein `prom/prometheus:v3.17.0`, `prom/alertmanager:v0.35.1`, `grafana/grafana:13.4.0` images pinned hain.

## 7. Architecture diagram

Diagram Prometheus ke internal parts aur bahar ke components ka rishta dikhata hai.

```mermaid
flowchart LR
    subgraph Targets
      EMS["EMS API /metrics"]
      NODE["node-exporter /metrics"]
      KSM["kube-state-metrics"]
      BB["blackbox-exporter (HTTP probes)"]
    end
    SD["Service discovery (static, Kubernetes, Azure, file)"] --> RET
    subgraph PROM["Prometheus server"]
      RET["Retrieval (scrape every 15s)"] --> TSDB[("TSDB: head + blocks + WAL")]
      TSDB --> ENGINE["PromQL engine"]
      RULES["Rules (recording + alerting)"] --> ENGINE
      RULES --> TSDB
    end
    EMS --> RET
    NODE --> RET
    KSM --> RET
    BB --> RET
    RULES -->|"firing alerts"| AM["Alertmanager"]
    ENGINE -->|"HTTP API"| GRAF["Grafana / UI / API clients"]
```

## 8. Step-by-step working process

```visual-steps
1. Prometheus start hota hai, prometheus.yml padhta hai (`promtool check config` pehle)
2. Service discovery se targets ki list banti hai (relabeling ke baad)
3. Har scrape_interval pe har target ka /metrics GET, text parse, samples TSDB head mein
4. Har target ke liye `up`, `scrape_duration_seconds` jaise synthetic series bhi likhi jaati hain
5. Har evaluation_interval pe rules evaluate: recording rules naye series likhte hain, alert rules state (inactive → pending → firing) badalte hain
6. Firing alerts Alertmanager ko jaate hain
7. Grafana/UI HTTP API se PromQL queries chalate hain
8. Har 2 ghante head block disk pe compact; retention se purane blocks delete
```

## 9. Installation and configuration

Options (official docs: prometheus.io/docs/prometheus/latest/installation):

- **Docker** (local learning ka sabse aasaan): `prom/prometheus:v3.17.0` (Docker Hub ya `quay.io/prometheus/prometheus`).
- **Binary**: GitHub releases se `prometheus-3.17.0.linux-amd64.tar.gz` (Windows zip bhi) — checksum verify karo.
- **Linux packages**: distro packages purane ho sakte hain (Ubuntu 24.04 ka package 2.45 — jo is workspace mein mila; 2.45 LTS ka support 2024 mein khatam ho chuka hai, production ke liye mat lo).
- **Kubernetes**: kube-prometheus-stack Helm chart (Prometheus Operator) — advanced chapter.
- **Managed**: Azure Monitor managed service for Prometheus, Grafana Cloud.

Useful flags: `--config.file`, `--storage.tsdb.path`, `--storage.tsdb.retention.time=15d`, `--web.listen-address`, `--web.enable-lifecycle` (`POST /-/reload` se config reload).

Windows developer: Docker Desktop pe compose stack chalao — WSL2 backend.

## 10. Practical commands and code

Config validate karo, Prometheus chalao, targets aur raw metrics dekho:

```bash
promtool check config prometheus/prometheus.yml
python3 demo-app/ems_metrics_demo.py 9464 &
prometheus --config.file=prometheus/prometheus.yml --storage.tsdb.path=/tmp/promdata --web.listen-address=127.0.0.1:9090 &
curl -s http://127.0.0.1:9090/api/v1/targets | python3 -c "import json,sys;[print(t['labels']['job'], t['scrapeUrl'], t['health']) for t in json.load(sys.stdin)['data']['activeTargets']]"
curl -s http://127.0.0.1:9464/metrics | head
promtool query instant http://127.0.0.1:9090 'up'
```

Compose ke saath: `GRAFANA_ADMIN_PASSWORD=... docker compose -f docker-compose.monitoring.yml up -d` → http://localhost:9090 aur http://localhost:3000.

## 11. Expected output

Ye sab **real runs** hain (academy workspace, Prometheus 2.45.3 Ubuntu package, demo app):

```terminal
#! recorded: promtool / Prometheus 2.45.3 (Ubuntu package) on samples/ems-monitoring, academy workspace, 12 Dec 2026
$ promtool check config prometheus/prometheus.yml; echo "exit=$?"
Checking prometheus/prometheus.yml
  SUCCESS: 2 rule files found
 SUCCESS: prometheus/prometheus.yml is valid prometheus config file syntax

Checking prometheus/rules/ems-recording.yml
  SUCCESS: 4 rules found

Checking prometheus/rules/ems-alerts.yml
  SUCCESS: 4 rules found

exit=0
$ curl -s http://127.0.0.1:9090/api/v1/targets | python3 -c "import json,sys;[print(t['labels']['job'], t['scrapeUrl'], t['health'], t['lastScrapeDuration']<1) for t in json.load(sys.stdin)['data']['activeTargets']]"
ems-api http://localhost:9464/metrics up True
prometheus http://localhost:9090/metrics up True
$ promtool query instant http://127.0.0.1:9090 'up'
up{app="ems-api", instance="localhost:9464", job="ems-api"} => 1 @[1797069393.933]
up{instance="localhost:9090", job="prometheus"} => 1 @[1797069393.933]
$ curl -s http://127.0.0.1:9090/api/v1/status/tsdb | python3 -c "import json,sys;d=json.load(sys.stdin)['data']['headStats'];print('series:',d['numSeries'],'chunks:',d['chunkCount'])"
series: 623 chunks: 623
```

Raw `/metrics` ka ek hissa (real) — salary route ke 500 responses mein se 39 ek second ke andar the, 64 total:

```terminal
#! recorded: curl demo app /metrics (prometheus_client 0.19.0), academy workspace, 12 Dec 2026
$ curl -s http://127.0.0.1:9464/metrics | grep -E '^(# (HELP|TYPE) )?http_server_request_duration_seconds' | grep -E 'HELP|TYPE|route="/api/salary/run".*(le="1.0"|le="\+Inf")|_count\{.*salary.*500|_sum\{.*salary.*500' | head -8
# HELP http_server_request_duration_seconds Duration of HTTP server requests.
# TYPE http_server_request_duration_seconds histogram
http_server_request_duration_seconds_bucket{http_request_method="POST",http_response_status_code="500",http_route="/api/salary/run",le="1.0"} 39.0
http_server_request_duration_seconds_bucket{http_request_method="POST",http_response_status_code="500",http_route="/api/salary/run",le="+Inf"} 64.0
http_server_request_duration_seconds_bucket{http_request_method="POST",http_response_status_code="201",http_route="/api/salary/run",le="1.0"} 226.0
http_server_request_duration_seconds_bucket{http_request_method="POST",http_response_status_code="201",http_route="/api/salary/run",le="+Inf"} 373.0
# HELP http_server_request_duration_seconds_created Duration of HTTP server requests.
# TYPE http_server_request_duration_seconds_created gauge
```

Sirf ek demo app aur Prometheus khud — phir bhi 623 series. Ek histogram metric (4 routes × status codes × 15 buckets) jaldi series badha deta hai — cardinality ka pehla sabak.

## 12. Common errors and solutions

```callout-mistake
Error: Target UI mein "DOWN" — "Get \"http://localhost:9464/metrics\": dial tcp 127.0.0.1:9464: connect: connection refused"
Kyun: App chal nahi rahi, galat port, ya Docker Compose mein `localhost` likha (container ke andar localhost = Prometheus container khud).
Solution: Compose mein service naam (`ems-api:9464`) use karo; `curl` se endpoint pehle khud check karo.
```

```callout-mistake
Error: "err="error loading config ... yaml: unmarshal errors: field scrape_interal not found""
Kyun: Typo — Prometheus unknown fields reject karta hai.
Solution: Har change ke baad `promtool check config`; CI mein bhi.
```

```callout-mistake
Galti: Prometheus container ka data volume ke bina
Kyun: Container recreate hua to saara TSDB gaya.
Solution: Named volume (`prometheus-data:/prometheus`) aur retention flags; Kubernetes mein PVC.
```

## 13. Industry-level usage

- Kubernetes clusters mein Prometheus Operator / kube-prometheus-stack sabse common install.
- Badi companies: har cluster mein Prometheus (short retention) + central long-term store (Thanos, Mimir, Azure Monitor workspace) via remote_write.
- HA ke liye do replicas same config ke saath; Alertmanager dedupe karta hai.
- Exporters ka bada ecosystem: node, blackbox, SQL Server/MySQL, Redis, Kafka; .NET apps OpenTelemetry se direct.

## 14. Best practices

- Latest minor ya LTS (3.13) — purane distro packages production mein nahi.
- `promtool check config/rules` CI mein.
- `scrape_interval` 15–60s; sab jobs mein consistent rakho (rate windows ke liye).
- `external_labels` se environment/cluster pehchan.
- Storage ke liye persistent volume + retention by time aur size.
- Compose/Kubernetes mein service DNS names, localhost nahi.

## 15. Beginner interview questions

### Q1. Prometheus pull model kya hai?
Prometheus khud har interval pe targets ke `/metrics` endpoint se data scrape karta hai; apps push nahi karti.

### Q2. `up` metric kya batata hai?
Har target ke last scrape ki success: 1 = scrape hua, 0 = fail.

### Q3. prometheus.yml ke main sections?
global, rule_files, alerting, scrape_configs (plus remote_write jaise optional).

### Q4. Prometheus default kitne din data rakhta hai?
15 din (flag se badal sakte hain).

## 16. Advanced interview questions

### Q1. Pull model short-lived batch jobs ke liye problem kyun hai aur solution?
Job scrape interval se pehle khatam ho jaata hai to metrics miss. Pushgateway (job end pe push, sirf batch outcome ke liye) ya OTLP push to Collector; service-level metrics ke liye Pushgateway misuse mat karo (stale data, single point).

### Q2. Prometheus HA kaise karte ho?
Do identical Prometheus same targets scrape karein (dono alerts bhejein), Alertmanager cluster dedupe kare; long-term/global view ke liye Thanos/Mimir ya remote_write with dedup.

### Q3. Prometheus 3 ke notable changes?
Naya UI, UTF-8 metric/label names allowed by default, OTLP ingestion support, native histograms ki taraf move, aur kuch breaking changes (jaise range selectors ke boundary behaviour, scrape protocol negotiation) — upgrade guide padhna zaroori.

## 17. Hands-on assignment

- [ ] `samples/ems-monitoring` mein demo app + Prometheus chalao (Docker ya binary) aur targets page pe dono UP dekho.
- [ ] Demo app band karo — `up{job="ems-api"}` 0 hote dekho.
- [ ] prometheus.yml mein jaan-boojh ke typo daal ke `promtool check config` ka error note karo.
- [ ] `/api/v1/status/tsdb` se series count dekho, phir ek naya label add karke count kaise badalta hai note karo.

## 18. Revision notes

- Prometheus = scraper + TSDB + PromQL + rules; pull model, `/metrics`.
- Latest 3.x (v3.17.0 tag), 3.13 LTS till Jul 2027; is workspace mein 2.45.3 package se recorded runs.
- prometheus.yml: global, rule_files, alerting, scrape_configs; `job`/`instance` auto labels.
- `up` = target health; series = metric + label set.
- Storage local, retention 15d default; HA = 2 replicas; long-term = remote storage.
- `promtool check config` hamesha.
