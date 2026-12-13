---
slug: cardinality-retention-and-long-term-storage
title: Cardinality, retention aur long-term storage — remote_write, Thanos/Mimir aur cost control
module: prometheus-grafana
difficulty: advanced
order: 2
estimatedMinutes: 60
prerequisites: [logs-and-traces-with-opentelemetry]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/practices/naming/#labels
  - https://prometheus.io/docs/prometheus/latest/storage/
  - https://prometheus.io/docs/prometheus/latest/configuration/configuration/#remote_write
  - https://thanos.io/tip/thanos/getting-started.md/
  - https://grafana.com/docs/mimir/latest/
  - https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/prometheus-remote-write
lastVerified: 2026-12-12
---

## 1. What is it?

Prometheus chhote setup mein bahut efficient hai, lekin scale pe teen problems aati hain:

1. **Cardinality** — kul active time series ki sankhya. Har unique label combination = ek series. Memory, CPU aur query speed seedha series count pe depend karti hai. Ek galat label (employee_id, request_id, raw URL) lakhon series bana deta hai.
2. **Retention** — local TSDB default 15 din; saal bhar ka trend ya SLO report chahiye to?
3. **Global view / HA** — 3 AKS clusters (dev, stg, prod) ke Prometheus alag-alag; ek query mein sab dekhna, aur ek Prometheus down ho to data loss nahi.

Solutions:

- **Cardinality control** — label design, `metric_relabel_configs` se drop, `sample_limit`/`label_limit` scrape guards, recording rules se aggregate karke raw high-cardinality data kam rakhna.
- **remote_write** — Prometheus samples ko real-time remote store mein bhejta hai: **Thanos** (Receive mode), **Grafana Mimir**, **Cortex**, **VictoriaMetrics**, **Azure Monitor workspace** (managed Prometheus), Grafana Cloud.
- **Thanos sidecar** — local TSDB blocks object storage (Azure Blob) mein upload; Thanos Query sab Prometheus + bucket ko ek saath query karta hai, dedup ke saath.

## 2. Why do we need it?

- Ek developer ne `employee_id` label add kiya → Prometheus OOMKilled → saari alerting band (sabse bura failure: monitoring hi andha).
- Management ko "pichle saal payroll season vs is saal" chahiye — 15 din mein nahi milega.
- Grafana Cloud/Azure ingestion **series aur samples ke hisaab se bill** karte hain — cardinality = paisa.
- Multi-cluster incidents (shared DB slow) ke liye global query.

## 3. What problem does it solve?

1. **Stability** — Prometheus memory predictable.
2. **Cost** — kam series, kam ingestion bill.
3. **Long retention** — object storage pe saalon ka data sasta.
4. **Global querying** — clusters/regions ke across.
5. **HA dedup** — do Prometheus replicas ka duplicate data ek dikhe.

## 4. Simple Hinglish explanation

**Cardinality maths:** series ≈ metric × (har label ki unique values ka product) × targets. Histogram mein buckets bhi multiply: EMS demo mein 4 routes × status/method combos × 15 buckets... — aur ek target pe hi 120 bucket series bani (real query).

Ab agar `employee_id` label (5,000 employees) ek histogram pe lagao: 5,000 × 18 lines (15 buckets + count + sum + created) = **90,000 series lines ek target se, ek scrape mein ~6.3 MB text** — real run section 11 mein. 3 pods × 15s scrape = har minute ~76 MB parse, aur Prometheus memory mein lakhon series.

**Kaise pakdein:**

- `prometheus_tsdb_head_series` — total active series (alert lagao).
- `topk(10, count by (__name__) ({__name__=~".+"}))` — kaunse metrics sabse zyada series.
- `/api/v1/status/tsdb` (UI: Status → TSDB Status) — label names by value count.
- `scrape_samples_scraped` — har target kitne samples deta hai.

**Kaise rokein:**

- Code review guideline: IDs/emails/URLs label nahi.
- Scrape config: `sample_limit: 5000` (zyada pe scrape fail — target noisy hai pata chal jaata hai), `label_limit`, `label_value_length_limit`.
- `metric_relabel_configs` se unwanted metrics/labels drop (`action: drop`, `labeldrop`).
- OTel Collector mein filter/attributes processors.
- Recording rules se aggregated series rakho, raw ko short retention.

**Retention options:**

- Local: `--storage.tsdb.retention.time=15d`, `--storage.tsdb.retention.size=40GB` (jo pehle hit ho). Disk sizing: samples/sec × bytes/sample (~1–2 bytes) × retention.
- Long-term: remote_write → Azure Monitor workspace (managed, 18 mahine), Mimir/Thanos (object storage, saalon tak, downsampling — Thanos compactor 5m/1h resolution banata hai purane data ke liye).

**remote_write config:**

```yaml
remote_write:
  - url: https://<azure-monitor-ingestion-endpoint>/...   # ya http://mimir/api/v1/push
    queue_config: { max_samples_per_send: 2000, capacity: 10000 }
    write_relabel_configs:
      - source_labels: [__name__]
        regex: "ems:.*|up|kube_.*"       # sirf zaroori series long-term bhejo
        action: keep
```

Azure Monitor workspace ko remote_write ke liye Entra ID auth (managed identity sidecar ya Prometheus ke Azure AD auth support) chahiye — Microsoft Learn ka "remote write" guide dekho.

## 5. Normal-life example

```analogy
Library jo har kitaab ke har panne ka alag card banaye        → cardinality explosion (employee_id label)
Sirf kitaab ka naam, author, genre ke cards                  → bounded labels
Library ki shelf (15 din ke akhbaar)                          → local retention
Purane akhbaar microfilm archive mein (sasta, saalon tak)      → object storage (Thanos/Mimir)
Har branch library ka catalog ek central search mein           → global query (Thanos Query/Mimir)
Purane akhbaar ka sirf weekly summary microfilm                → downsampling
```

Farak: library mein cards zyada hon to bas jagah kam padti hai; Prometheus mein series zyada hon to wo crash hota hai — aur saath mein alerting bhi.

## 6. Software development example

EMS scrape guards (prometheus.yml snippet):

```yaml
scrape_configs:
  - job_name: ems-api
    sample_limit: 5000                 # isse zyada samples = scrape failed (up=0 + scrape_samples_scraped)
    label_limit: 30
    label_value_length_limit: 200
    static_configs:
      - targets: ["ems-api:8080"]
    metric_relabel_configs:
      - source_labels: [__name__]
        regex: "aspnetcore_routing_match_attempts_total|kestrel_tls_handshake_duration_seconds_bucket"
        action: drop                   # jo use nahi hote, drop
      - regex: "otel_scope_version"
        action: labeldrop              # har metric pe aane wala noisy label
```

Cardinality alert:

```yaml
- alert: PrometheusHighSeriesCount
  expr: prometheus_tsdb_head_series > 1500000
  for: 15m
  labels: { severity: warning, team: platform }
  annotations:
    summary: "Prometheus {{ $labels.instance }} pe {{ $value | humanize }} active series"
```

Bad example jo is lesson mein chalaya: `bad-examples/cardinality_bomb.py` — `employee_id` label wala histogram, 5,000 employees.

## 7. Architecture diagram

Diagram multi-cluster EMS ke liye long-term storage options dikhata hai.

```mermaid
flowchart TB
    subgraph DEV["AKS dev"]
        P1["Prometheus (2d retention)"]
    end
    subgraph STG["AKS stg"]
        P2["Prometheus (7d)"]
    end
    subgraph PROD["AKS prod"]
        P3a["Prometheus replica A (15d)"]
        P3b["Prometheus replica B (15d)"]
    end
    P1 -->|"remote_write (filtered)"| LT["Long-term store: Mimir / Thanos Receive / Azure Monitor workspace"]
    P2 -->|"remote_write"| LT
    P3a -->|"remote_write"| LT
    P3b -->|"remote_write (dedup by replica label)"| LT
    LT --> OBJ[("Azure Blob (object storage, downsampled)")]
    GRAF["Grafana: global dashboards, 1-year SLO reports"] --> LT
    GRAF --> P3a
```

## 8. Step-by-step working process

```visual-steps
1. Baseline: prometheus_tsdb_head_series, topk by __name__, TSDB status page
2. Label guidelines document + PR review checklist (RED checklist se)
3. Scrape guards: sample_limit, label limits; noisy metrics/labels drop
4. Cardinality alert (head series) + Prometheus memory alert
5. Long-term needs decide: kya, kitne din, kis resolution pe
6. remote_write with write_relabel_configs (sirf zaroori series) → Mimir/Thanos/Azure Monitor
7. HA: external_labels {cluster, replica}; backend dedup configure
8. Monthly: cost/usage review (Grafana Cloud usage, Azure ingestion)
```

## 9. Installation and configuration

- **Thanos** (free, CNCF incubating): sidecar ya receive, store gateway, compactor, query — Helm charts available; object storage Azure Blob.
- **Grafana Mimir** (free, AGPLv3): horizontally scalable, multi-tenant; Helm chart `mimir-distributed`.
- **VictoriaMetrics** (open source core): efficient single-node/cluster option.
- **Azure Monitor workspace**: managed; AKS add-on (pichla chapter) ya self-managed Prometheus remote_write with Entra auth. Paid ingestion/query.
- **Grafana Cloud**: remote_write endpoint + API key/token; free tier 10k active series (metrics) — cardinality yahan seedha limit hai.
- Prometheus flags: `--storage.tsdb.retention.time`, `--storage.tsdb.retention.size`; Prometheus 3 mein remote write 2.0 protocol bhi (experimental/feature-flagged versions mein — docs dekho).

## 10. Practical commands and code

Cardinality inspect karo aur "bomb" ka size dekho:

```bash
promtool query instant http://127.0.0.1:9090 'topk(5, count by (__name__) ({__name__=~".+"}))'
curl -s http://127.0.0.1:9090/api/v1/status/tsdb | python3 -c "import json,sys;d=json.load(sys.stdin)['data'];print('head series:', d['headStats']['numSeries']);[print(' ', x['name'], x['value']) for x in d['labelValueCountByLabelName'][:5]]"
promtool query instant http://127.0.0.1:9090 'scrape_samples_scraped'
python3 bad-examples/cardinality_bomb.py 9465 5000 &
curl -s http://127.0.0.1:9464/metrics | grep -vc '^#'
curl -s http://127.0.0.1:9465/metrics | grep -c '^ems_employee_lookup_seconds'
curl -s http://127.0.0.1:9465/metrics | wc -c
```

## 11. Expected output

Cardinality inspection — **real run** (Prometheus 2.45.3 + demo app):

```terminal
#! recorded: promtool / TSDB status API against Prometheus 2.45.3, academy workspace, 12 Dec 2026
$ promtool query instant http://127.0.0.1:9090 'topk(5, count by (__name__) ({__name__=~".+"}))'
http_server_request_duration_seconds_bucket => 120 @[1797070388.382]
prometheus_http_request_duration_seconds_bucket => 50 @[1797070388.382]
prometheus_http_response_size_bytes_bucket => 45 @[1797070388.382]
net_conntrack_dialer_conn_failed_total => 16 @[1797070388.382]
prometheus_tsdb_compaction_duration_seconds_bucket => 15 @[1797070388.382]
$ curl -s http://127.0.0.1:9090/api/v1/status/tsdb | python3 -c "import json,sys;d=json.load(sys.stdin)['data'];print('head series:', d['headStats']['numSeries']);[print(' ', x['name'], x['value']) for x in d['labelValueCountByLabelName'][:5]]"
head series: 678
  __name__ 243
  le 76
  quantile 9
  handler 5
  reason 4
$ promtool query instant http://127.0.0.1:9090 'scrape_samples_scraped'
scrape_samples_scraped{app="ems-api", instance="localhost:9464", job="ems-api"} => 165 @[1797070388.438]
scrape_samples_scraped{instance="localhost:9090", job="prometheus"} => 490 @[1797070388.438]
```

Top 5 mein se 4 `_bucket` series hain — histograms hi cardinality ke sabse bade source hain. EMS demo target ek scrape mein 165 samples deta hai.

Cardinality bomb — **real run** (employee_id label, 5,000 employees):

```terminal
#! recorded: curl demo app vs cardinality_bomb.py (prometheus_client 0.19.0), academy workspace, 12 Dec 2026
$ curl -s http://127.0.0.1:9464/metrics | grep -vc '^#'
165
$ curl -s http://127.0.0.1:9465/metrics | grep -c '^ems_employee_lookup_seconds'
90000
$ curl -s http://127.0.0.1:9465/metrics | wc -c
6310821
```

Ek galat label: **165 → 90,000 series** (545 guna) aur har scrape **~6.3 MB**. `sample_limit: 5000` laga hota to ye target turant fail hota (`up=0`) aur Prometheus bach jaata — guard isliye. (Bomb ko Prometheus mein scrape **nahi** karaya; sirf endpoint size napa.)

## 12. Common errors and solutions

```callout-mistake
Error: Prometheus pod baar-baar OOMKilled, WAL replay mein minutes lagte hain
Kyun: Head series achanak badhi (naya high-cardinality label/deploy).
Solution: topk by __name__ se culprit dhoondo, metric_relabel drop/labeldrop, sample_limit; app fix; memory limits series ke hisaab se.
```

```callout-mistake
Galti: Sab kuch remote_write — bill aur network dono heavy
Kyun: Har raw series long-term store mein; zyada tar kabhi query nahi hoti.
Solution: write_relabel_configs se sirf recording rules/zaroori series; raw local short retention.
```

```callout-mistake
Galti: HA Prometheus pair dono remote_write, dashboards pe double values
Kyun: Backend mein dedup configure nahi (replica label).
Solution: external_labels mein `replica`, aur Mimir/Thanos HA dedup config (ya Azure ke recommended setup).
```

## 13. Industry-level usage

- Platform teams cardinality budgets per team/namespace rakhti hain; Grafana Cloud Adaptive Metrics jaise tools unused series aggregate karte hain.
- Mimir/Thanos bade orgs mein standard long-term layer; managed: Azure Monitor workspace, Amazon Managed Prometheus, Grafana Cloud.
- Downsampling se saal bhar ke dashboards fast.
- Observability cost ab FinOps ka hissa — metrics series aur log GB pe showback.

## 14. Best practices

- Label guidelines + review; IDs kabhi labels nahi.
- `sample_limit`/label limits har scrape job pe.
- Head series aur Prometheus memory pe alerts.
- Retention by time + size; disk sizing calculate karo.
- remote_write filtered; HA dedup labels.
- Unused metrics periodically drop.

## 15. Beginner interview questions

### Q1. Cardinality kya hai?
Unique time series (metric + label values combinations) ki sankhya.

### Q2. High cardinality ka effect?
Zyada memory/CPU, slow queries, OOM, aur managed services mein zyada bill.

### Q3. Prometheus ka default retention aur badalne ka flag?
15 din; `--storage.tsdb.retention.time` (aur `.size`).

### Q4. remote_write kya karta hai?
Prometheus samples ko real-time ek remote compatible store mein bhejta hai.

## 16. Advanced interview questions

### Q1. Thanos sidecar vs Thanos Receive?
Sidecar: Prometheus ke blocks object storage mein upload + live data query; Prometheus hi primary. Receive: Prometheus remote_write karta hai, Receive ingest karke store karta hai — Prometheus stateless jaisa, multi-tenant/edge setups mein useful.

### Q2. `sample_limit` exceed hone par kya hota hai?
Poora scrape reject — target ka `up` 0, us scrape ka koi sample store nahi; isse runaway target Prometheus ko nahi gira pata.

### Q3. Histogram cardinality kaise kam karoge?
Kam buckets (SLO-relevant), labels kam, native histograms (Prometheus 3, sparse buckets), ya recording rules se aggregated quantiles/ratios rakh ke raw buckets short retention.

## 17. Hands-on assignment

- [ ] Apne stack pe `topk(10, count by (__name__) (...))` chalao aur top 3 metrics ki cardinality explain karo.
- [ ] `cardinality_bomb.py` ko 100 aur 5,000 employees ke saath chalao, `/metrics` size compare karo.
- [ ] ems-api job pe `sample_limit: 100` lagao aur target fail hote dekho (`up`, `scrape_samples_scraped`).
- [ ] EMS ke liye remote_write `write_relabel_configs` design karo: kaun si series long-term chahiye?

## 18. Revision notes

- Cardinality = unique series; histograms aur unbounded labels sabse bade sources.
- Detect: head_series, topk by __name__, TSDB status, scrape_samples_scraped.
- Prevent: label rules, sample/label limits, metric_relabel drop/labeldrop.
- Real: demo 165 samples vs employee_id bomb 90,000 lines (~6.3 MB/scrape).
- Retention: time + size; long-term: remote_write → Mimir/Thanos/Azure Monitor workspace.
- HA dedup via replica labels; filtered remote_write for cost.
