---
slug: logs-and-traces-with-opentelemetry
title: Logs aur traces — OpenTelemetry Collector/Alloy, Loki, Tempo aur metrics ↔ logs ↔ traces correlation
module: prometheus-grafana
difficulty: advanced
order: 1
estimatedMinutes: 65
prerequisites: [slos-and-error-budgets]
projectStep: null
officialDocs:
  - https://opentelemetry.io/docs/concepts/signals/traces/
  - https://opentelemetry.io/docs/collector/
  - https://opentelemetry.io/docs/languages/dotnet/
  - https://grafana.com/docs/loki/latest/
  - https://grafana.com/docs/tempo/latest/
  - https://grafana.com/docs/alloy/latest/
lastVerified: 2026-12-12
---

## 1. What is it?

Metrics batate hain **kuch galat hai** (salary route 15% errors). **Logs** batate hain **kya hua** ("payroll timeout for dept 42"). **Traces** batate hain **kahan time gaya** (request ka 300 ms payroll service call mein, 120 ms SQL mein).

- **Trace** = ek request ka poora safar; **span** = us safar ka ek step (HTTP handler, SQL query, outbound call). Har span ke paas `trace_id` (poore request ka), `span_id`, `parent_span_id`, start/end time, attributes (`http.route`, `db.system`), status (OK/ERROR).
- **Context propagation** — W3C `traceparent` HTTP header se trace_id ek service se doosri mein jaata hai; isse microservices ke beech ek hi trace banta hai.
- **OpenTelemetry (OTel)** — CNCF ka vendor-neutral standard: SDKs (.NET, Java, Python...), **OTLP** protocol, semantic conventions, aur **Collector** (receive → process → export pipeline).
- **Grafana Alloy** — Grafana Labs ka OpenTelemetry Collector distribution (Alloy 1.22.x latest tag); Grafana 13 ke saath "OpenTelemetry Engine mode" mein standard OTel Collector YAML bhi samajhta hai.
- **Loki** — logs ke liye "Prometheus jaisa" store: labels index hote hain, log content nahi (sasta). Query language **LogQL**. Latest tag 3.7.x; Grafana 13 ke saath Loki ka naya architecture announce hua.
- **Tempo** — traces store (object storage pe sasta), query language **TraceQL**.

Azure option: **Application Insights** (Azure Monitor) — OTel distro (`Azure.Monitor.OpenTelemetry.AspNetCore`) se traces/logs/metrics ek jagah (Azure module mein dekha tha).

## 2. Why do we need it?

- Metrics se pata chala p95 2.4s — par kyun? DB slow, payroll service slow, ya GC? Trace seedha dikhata hai.
- Logs bina trace_id ke: hazaron lines mein se ek request ki lines dhoondhna mushkil.
- Microservices (EMS API → payroll service → DB2 bridge) mein ek request kai services ko chhooti hai.
- Vendor badalna (App Insights → Grafana Cloud) bina code change — OTel ka fayda.

## 3. What problem does it solve?

1. **Root cause speed** — metric spike → exemplar/trace → slow span → related logs.
2. **Distributed context** — trace_id har service aur log line mein.
3. **Pipeline control** — Collector mein sampling, filtering (PII hatao), batching, multiple backends.
4. **Cost control** — Loki label-only index, Tempo object storage, tail sampling (sirf errors/slow traces rakho).
5. **Standardization** — semantic conventions se har team ke attributes same naam.

## 4. Simple Hinglish explanation

**Correlation teen tarah:**

- **Logs ↔ traces:** har log line mein `trace_id` (OTel .NET logging ke saath automatic `TraceId` scope). Grafana mein Loki log se "View trace" button → Tempo.
- **Metrics ↔ traces:** **exemplars** — histogram sample ke saath ek example trace_id; Grafana graph pe dot click → trace. (OTLP path chahiye; .NET Prometheus exporter exemplars support nahi karta.)
- **Traces ↔ metrics:** Tempo/Collector "span metrics" bana sakte hain (RED from traces).

**Sampling:** har request trace karna mehenga. Head sampling (start pe decide, jaise 10%) simple; **tail sampling** (Collector request khatam hone ke baad decide: errors aur slow traces 100%, baaki 5%) smart lekin Collector ko memory chahiye.

**Loki label rules (Prometheus jaisa hi cardinality sabak):** labels = `app`, `namespace`, `level`, `environment` jaise kam values wale. `trace_id`, `employee_id` label **nahi** — wo log content/structured metadata mein, query time pe filter (`|= "dept 42"`, `| json | trace_id="..."`).

**.NET mein:**

```csharp
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("ems-api"))
    .WithTracing(t => t
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddSqlClientInstrumentation()       // OpenTelemetry.Instrumentation.SqlClient
        .AddOtlpExporter());                  // → Collector/Alloy (OTEL_EXPORTER_OTLP_ENDPOINT)
builder.Logging.AddOpenTelemetry(l => { l.IncludeScopes = true; l.AddOtlpExporter(); });
```

`ILogger` ke logs mein trace context automatic; custom span: `ActivitySource("Ems.Salary").StartActivity("CalculateDept")` (.NET mein span = `Activity`).

## 5. Normal-life example

```analogy
Courier tracking number                         → trace_id
Har checkpoint scan (pickup, hub, out-for-delivery) → spans (start/end time ke saath)
Package pe chipka barcode jo har hub padhta hai → traceparent header (context propagation)
Hub ka register: "10:42 package damaged"         → log line (trace_id ke saath)
"Delhi hub mein 6 ghante atka"                    → slow span
Har parcel scan karna mehenga → sirf damaged/late ka detail rakhna → tail sampling
```

Farak: courier har parcel track karta hai; software mein 100% traces aksar zaroori nahi — errors aur slow wale sabse kaam ke.

## 6. Software development example

Python OTel demo (`samples/ems-monitoring/otel/trace_demo.py`) — EMS salary run request ko teen spans mein model karta hai: root `POST /api/salary/run` → child `SELECT employees (Azure SQL)` (120 ms) → child `POST payroll-service /calculate` (300 ms, ERROR "timeout"), aur ek ERROR log line jisme current `trace_id` hai. Ye **asli OpenTelemetry Python SDK** (1.46.1) hai, console exporter ke saath — .NET SDK yahan nahi tha, concepts same hain.

Collector pipeline (concept, OTel Collector YAML):

```yaml
receivers:
  otlp:
    protocols: { grpc: {}, http: {} }
processors:
  batch: {}
  attributes/drop-pii:
    actions:
      - key: user.email
        action: delete
  tail_sampling:
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 1000 } }
      - { name: rest, type: probabilistic, probabilistic: { sampling_percentage: 5 } }
exporters:
  otlphttp/tempo: { endpoint: http://tempo:4318 }
  otlphttp/loki: { endpoint: http://loki:3100/otlp }
  prometheusremotewrite: { endpoint: http://prometheus:9090/api/v1/write }
service:
  pipelines:
    traces:  { receivers: [otlp], processors: [attributes/drop-pii, tail_sampling, batch], exporters: [otlphttp/tempo] }
    logs:    { receivers: [otlp], processors: [attributes/drop-pii, batch], exporters: [otlphttp/loki] }
    metrics: { receivers: [otlp], processors: [batch], exporters: [prometheusremotewrite] }
```

(`tail_sampling` aur `prometheusremotewrite` "contrib" distribution ke components hain; ye YAML is workspace mein validate **nahi** hua — Collector binary nahi tha. Prometheus ko remote write receive karne ke liye `--web.enable-remote-write-receiver` flag chahiye. Collector docs se apne version ke saath check karo.)

LogQL example: `{app="ems-api", level="error"} |= "Salary calculation failed" | json`.
TraceQL example: `{ resource.service.name = "ems-api" && span.http.route = "/api/salary/run" && status = error }`.

## 7. Architecture diagram

Diagram EMS ke teeno signals ka OTel pipeline aur Grafana mein correlation dikhata hai.

```mermaid
flowchart LR
    APP["EMS API (.NET OTel SDK)"] -->|"OTLP traces + logs + metrics"| COL["OTel Collector / Alloy: batch, drop PII, tail sampling"]
    APP -->|"/metrics (pull, optional)"| PROM["Prometheus"]
    PAY["payroll-service"] -->|"traceparent header"| APP
    COL --> TEMPO["Tempo (traces)"]
    COL --> LOKI["Loki (logs)"]
    COL -->|"remote_write"| PROM
    COL -.-> AI["Azure Application Insights (optional)"]
    PROM --> GRAF["Grafana"]
    LOKI --> GRAF
    TEMPO --> GRAF
    GRAF -->|"exemplar → trace → logs (trace_id)"| GRAF
```

## 8. Step-by-step working process

Incident flow with correlated telemetry:

```visual-steps
1. Alert: EmsSalaryRunSlow (metrics) → Grafana dashboard
2. p95 graph pe exemplar dot click → Tempo trace khulta hai
3. Trace waterfall: 300 ms payroll-service span ERROR "timeout"
4. Span se "logs for this span" → Loki mein same trace_id ki lines: "payroll timeout for dept 42"
5. payroll-service ke apne metrics/traces → root cause (us service ka DB pool exhausted)
6. Fix + postmortem; naya alert/metric jo pehle pakad le
```

## 9. Installation and configuration

- **.NET packages:** `OpenTelemetry.Extensions.Hosting`, `OpenTelemetry.Instrumentation.AspNetCore`/`.Http`/`.SqlClient`, `OpenTelemetry.Exporter.OpenTelemetryProtocol` (stable). Env vars: `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`, `OTEL_TRACES_SAMPLER`.
- **Collector:** `otel/opentelemetry-collector-contrib` image, ya Grafana Alloy (`grafana/alloy`), ya Helm charts (opentelemetry-operator / alloy). AKS pe DaemonSet (node agent) + Deployment (gateway) pattern.
- **Loki/Tempo:** Helm charts (grafana), object storage (Azure Blob) backend; ya Grafana Cloud free tier (logs 50 GB/month, traces 50 GB/month, 14 din retention).
- **Azure:** Application Insights + `Azure.Monitor.OpenTelemetry.AspNetCore` distro — managed, paid per GB ingestion.
- Python demo: `pip install opentelemetry-sdk` (recorded run 1.46.1).

## 10. Practical commands and code

Python OTel demo chalao aur trace/log correlation dekho:

```bash
pip install opentelemetry-sdk
python3 otel/trace_demo.py
# .NET app ke saath local Collector (tumhari machine pe):
docker run --rm -p 4317:4317 -p 4318:4318 -v $PWD/otel-collector.yaml:/etc/otelcol-contrib/config.yaml otel/opentelemetry-collector-contrib
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317 dotnet run --project src/Ems.Api
```

## 11. Expected output

Python OTel SDK — **real run** (opentelemetry-sdk 1.46.1, console exporter):

```terminal
#! recorded: python3 otel/trace_demo.py (opentelemetry-sdk 1.46.1), academy workspace, 12 Dec 2026
$ python3 otel/trace_demo.py
span name='SELECT employees (Azure SQL)' trace_id=da1c7bf2a6f6309dac60c50f1a3d93e4 span_id=0c16cec649c605b1 parent=28dabce50d80208e duration_ms=120 status=UNSET
ERROR trace_id=da1c7bf2a6f6309dac60c50f1a3d93e4 Salary calculation failed for dept 42: payroll timeout
span name='POST payroll-service /calculate' trace_id=da1c7bf2a6f6309dac60c50f1a3d93e4 span_id=11a22d70cf92369b parent=28dabce50d80208e duration_ms=301 status=ERROR
span name='POST /api/salary/run' trace_id=da1c7bf2a6f6309dac60c50f1a3d93e4 span_id=28dabce50d80208e parent=None duration_ms=422 status=ERROR
```

Padhna seekho:

- Teeno spans aur log line ka **trace_id same** (`da1c7bf2...`) — yahi correlation hai.
- Child spans ka `parent` = root ka `span_id` (`28dabce5...`); root ka parent `None`.
- Spans **khatam hone ke order** mein print hote hain (child pehle), isliye root aakhri mein.
- Root 422 ms ≈ 120 (SQL) + 301 (payroll) — waterfall mein payroll sabse bada hissa → wahi dekho.
- SQL span ka status `UNSET` (OTel mein default — ERROR sirf explicitly set karne pe; OK bhi explicit).

Collector/Loki/Tempo/Grafana — is workspace mein nahi chale (**not tested**).

## 12. Common errors and solutions

```callout-mistake
Galti: Har service ka alag trace — chain toot gayi
Kyun: Outbound HttpClient instrumentation nahi, ya custom HTTP client/queue mein traceparent propagate nahi kiya.
Solution: HttpClient instrumentation on; Service Bus/Kafka messages mein context inject/extract (OTel propagators).
```

```callout-mistake
Galti: Loki mein trace_id/user_id ko label bana diya
Kyun: Har value naya stream — index explode, Loki slow aur mehenga.
Solution: Labels sirf low-cardinality (app, namespace, level); IDs content/structured metadata mein.
```

```callout-mistake
Galti: Logs/traces mein PII (employee salary, PAN, email) bina filter ke
Kyun: Compliance risk (DPDP Act, GDPR), data har backend mein copy.
Solution: Code mein log mat karo; Collector `attributes` / `redaction` processors se safety net.
```

## 13. Industry-level usage

- OpenTelemetry instrumentation ka default ban gaya; Grafana Labs ke 2026 survey ke mutabik zyada tar organizations OTel use ya migrate kar rahi hain.
- Collector gateway pattern: sab apps → central Collector → multiple backends (vendor switch config change se).
- Tail sampling + span metrics se cost aur insight ka balance.
- Azure-heavy orgs App Insights + OTel distro; multi-cloud orgs Grafana stack ya commercial APM.

## 14. Best practices

- OTel SDK + OTLP; semantic conventions follow karo.
- trace_id har log mein; exemplars enable (OTLP path).
- Collector mein batch, PII filter, sampling.
- Loki/Tempo labels low-cardinality.
- Sampling strategy: errors/slow 100%, baaki sample.
- Ek service se start karo, phir dependencies.

## 15. Beginner interview questions

### Q1. Trace aur span mein farak?
Trace poora request ka safar; span uska ek step (operation) start/end time ke saath.

### Q2. Context propagation kya hai?
trace_id/span_id ko service boundaries (HTTP `traceparent` header) ke paar bhejna taaki ek hi trace bane.

### Q3. OpenTelemetry Collector kya karta hai?
Telemetry receive, process (batch, filter, sample) aur ek ya zyada backends ko export.

### Q4. Loki Prometheus se kaise milta-julta hai?
Label-based indexing aur query style; content index nahi hota, isliye sasta.

## 16. Advanced interview questions

### Q1. Head vs tail sampling?
Head: trace start pe random decision — simple, sasta, lekin errors miss ho sakte hain. Tail: trace complete hone ke baad policy (errors, latency) se decision — useful traces bachte hain, Collector memory/statefulness chahiye (same trace ke spans same Collector instance pe — load-balancing exporter).

### Q2. Exemplars kaise kaam karte hain?
Histogram observation ke saath trace_id attach hota hai; Prometheus (exemplar storage enabled) store karta hai aur Grafana graph pe dots se trace link deta hai.

### Q3. Logs se metrics nikaalna vs app metrics?
Logs se (LogQL `rate`/`count_over_time`) quick hai lekin mehenga aur fragile (log format badla to metric toota); important SLIs app metrics se banao.

## 17. Hands-on assignment

- [ ] `trace_demo.py` chalao aur ek aur child span ("Write payslips to Blob") add karo.
- [ ] Apne ASP.NET Core app mein OTel tracing + OTLP exporter add karke Jaeger/Tempo (Docker) mein trace dekho.
- [ ] ILogger log mein TraceId aata hai ya nahi verify karo.
- [ ] Tail sampling policy design karo: kaunse traces 100% rakhoge EMS mein?

## 18. Revision notes

- Metrics = kuch galat; logs = kya hua; traces = kahan time gaya.
- Span: trace_id, span_id, parent, attributes, status; `traceparent` propagation.
- OTel SDK + OTLP + Collector/Alloy; Loki (LogQL), Tempo (TraceQL); App Insights Azure option.
- Correlation: trace_id in logs, exemplars, span metrics.
- Low-cardinality labels; PII filter; tail sampling.
- Real: Python OTel SDK demo — same trace_id across spans + log.
