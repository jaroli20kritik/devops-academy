---
slug: metric-types-and-dotnet-instrumentation
title: Metric types aur .NET instrumentation — counter, gauge, histogram, OpenTelemetry aur /metrics
module: prometheus-grafana
difficulty: beginner
order: 1
estimatedMinutes: 55
prerequisites: [prometheus-architecture-and-setup, create-web-api]
projectStep: null
officialDocs:
  - https://prometheus.io/docs/concepts/metric_types/
  - https://prometheus.io/docs/practices/naming/
  - https://learn.microsoft.com/en-us/aspnet/core/log-mon/metrics/metrics
  - https://learn.microsoft.com/en-us/dotnet/core/diagnostics/metrics-instrumentation
  - https://github.com/open-telemetry/opentelemetry-dotnet/blob/main/src/OpenTelemetry.Exporter.Prometheus.AspNetCore/README.md
lastVerified: 2026-12-12
---

## 1. What is it?

Prometheus ke chaar core **metric types** hain — har ek alag sawal ka jawab deta hai:

- **Counter** — sirf badhta hai (ya process restart pe 0 se shuru). "Ab tak kitni requests / kitne salary runs / kitne errors." Naam `_total` pe khatam. Akele value bekaar hai — `rate()` / `increase()` se per-second ya per-window nikaalte hain.
- **Gauge** — upar-neeche hota hai. "Abhi kitne active sessions, queue length, memory, temperature."
- **Histogram** — observations ko **buckets** mein ginta hai (jaise ≤0.1s, ≤0.25s, ≤1s...). Teen series banata hai: `_bucket{le="..."}` (cumulative counts), `_sum`, `_count`. Isse latency percentiles (`histogram_quantile`) aur average dono nikalte hain — aur sabse badi baat, **kai pods ke histograms ko jod sakte ho**.
- **Summary** — client side pe hi quantiles calculate karta hai. Aggregate nahi hota (3 pods ke p95 ko jod ke cluster p95 nahi banta), isliye services ke liye histogram prefer karo.

Prometheus 3 **native histograms** ki taraf ja raha hai (fixed buckets ki jagah exponential, kam series, zyada precision) — abhi bhi opt-in feature; classic histograms hi sabse compatible hain.

**.NET mein instrumentation:** .NET ka built-in `System.Diagnostics.Metrics` API (`Meter`, `Counter<T>`, `Histogram<T>`, `ObservableGauge<T>`) metrics banata hai. ASP.NET Core, HttpClient, runtime (GC, thread pool), SqlClient khud metrics publish karte hain. **OpenTelemetry .NET SDK** inhe collect karke export karta hai — Prometheus scrape endpoint (`/metrics`) ya OTLP push.

## 2. Why do we need it?

- Galat type = galat graph: counter ko seedha plot karoge to ek seedhi upar jaati line milegi jo kuch nahi batati.
- Average latency ke liye bhi histogram chahiye (`_sum / _count`), aur percentiles ke liye to zaroor.
- Har controller mein `Stopwatch` + manual logging maintain nahi hota — framework instrumentation free milta hai.
- Business metrics (salary runs failed) technical metrics jitne hi important — incident mein "kitne employees affect hue" ka jawab.

## 3. What problem does it solve?

1. **Sahi semantics** — counter resets handle (`rate` restart samajhta hai), gauge current state.
2. **Aggregatable latency** — histograms pods/regions ke across jod sakte ho.
3. **Zero-code HTTP metrics** — ASP.NET Core `http.server.request.duration` automatic.
4. **Vendor neutrality** — OpenTelemetry se Prometheus, Azure Monitor, Grafana Cloud, kahin bhi bhejo.
5. **Consistent naming** — OTel semantic conventions (route, method, status code labels).

## 4. Simple Hinglish explanation

**Naming rules (Prometheus best practices):**

- Base units: seconds (milliseconds nahi), bytes, ratios 0–1.
- Unit naam mein: `_seconds`, `_bytes`; counters `_total`.
- snake_case: `http_server_request_duration_seconds`.
- Labels = dimensions jinke values **limited** hon: `http_route` (template, jaise `/api/employees/{id}`), `http_request_method`, `http_response_status_code`. Kabhi `employee_id`, `user_email`, raw URL, request ID label mat banao — har unique value naya series = memory explosion.

**OpenTelemetry → Prometheus naming:** OTel names dots wale hote hain (`http.server.request.duration`, unit `s`). Prometheus exporter unhe translate karta hai: dots → underscores, unit suffix, counters pe `_total` → `http_server_request_duration_seconds`, `ems.salary.runs` → `ems_salary_runs_total`. Labels bhi: `http.route` → `http_route`. (Prometheus 3 UTF-8 names allow karta hai, lekin translation ka default behaviour exporter config pe depend karta hai — exporter README ka "translation strategy" dekho.)

**Histogram buckets:** ASP.NET Core ka default request duration histogram 5 ms se 10 s tak ke buckets use karta hai. `histogram_quantile` buckets ke beech linear interpolation karta hai — agar tumhari zyada requests 1s aur 2.5s ke beech hain aur wahan sirf do buckets hain, p95 approximate hoga. Bucket design apne SLO thresholds ke hisaab se (jaise ek bucket exactly 1s pe agar SLO "<1s" hai).

**Gauge ke liye .NET mein:** `ObservableGauge` callback ke saath (scrape/export ke waqt value padhi jaati hai) ya .NET 9+ mein synchronous `Gauge<T>`. `UpDownCounter` jo badhe-ghate (active requests).

**Prometheus exporter package ka status:** `OpenTelemetry.Exporter.Prometheus.AspNetCore` abhi bhi **prerelease** hai (NuGet pe sirf beta versions — install ke liye `--prerelease` chahiye), kyunki ye experimental Prometheus/OpenMetrics compatibility spec pe depend karta hai. Production mein bahut teams OTLP exporter (stable) se **OpenTelemetry Collector / Grafana Alloy / Azure Monitor** ko bhejti hain, aur Collector Prometheus ko expose/remote-write karta hai. Dono patterns valid — team decide kare.

## 5. Normal-life example

```analogy
Car ka odometer (kul km, sirf badhta)                   → counter
Speedometer (abhi kitni speed, upar-neeche)             → gauge
Toll plaza ki report: "0–5 min wait: 120 cars, 5–10: 40" → histogram buckets
Har toll booth ka khud nikala hua "p95 wait"            → summary (jod nahi sakte)
Car ka model aur colour                                 → labels (limited values)
Har driver ka mobile number as label                    → cardinality galti
```

Farak: odometer kabhi reset nahi hota; app counter restart pe 0 ho jaata hai — `rate()` us reset ko samajh ke sahi jawab deta hai, seedha subtraction nahi.

## 6. Software development example

EMS API metrics setup (`samples/ems-monitoring/dotnet/Program.Metrics.cs`, short):

```csharp
builder.Services.AddSingleton<EmsMetrics>();
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("ems-api"))
    .WithMetrics(m => m
        .AddAspNetCoreInstrumentation()     // http_server_request_duration_seconds
        .AddHttpClientInstrumentation()
        .AddRuntimeInstrumentation()        // GC, thread pool
        .AddMeter(EmsMetrics.MeterName)
        .AddPrometheusExporter());          // prerelease package
var app = builder.Build();
app.MapPrometheusScrapingEndpoint();        // GET /metrics

public sealed class EmsMetrics
{
    public const string MeterName = "Ems.Api";
    private readonly Counter<long> _salaryRuns;
    public EmsMetrics(IMeterFactory meterFactory)
    {
        var meter = meterFactory.Create(MeterName);
        _salaryRuns = meter.CreateCounter<long>("ems.salary.runs", description: "Salary calculation runs");
    }
    public void SalaryRunCompleted(bool ok) =>
        _salaryRuns.Add(1, new KeyValuePair<string, object?>("result", ok ? "succeeded" : "failed"));
}
```

`IMeterFactory` (.NET 8+) DI-friendly hai aur unit tests mein `MetricCollector<T>` (Microsoft.Extensions.Diagnostics.Testing) se metrics assert kar sakte ho.

Is workspace mein .NET SDK nahi tha, isliye ye C# code **compile/run nahi hua**. Same metric names wala Python demo app (`demo-app/ems_metrics_demo.py`, `prometheus_client`) real Prometheus ke saath chala — section 11 mein uska real output.

Local check bina Prometheus ke: `dotnet-counters monitor -n Ems.Api --counters Microsoft.AspNetCore.Hosting,Ems.Api` (dotnet-counters global tool).

## 7. Architecture diagram

Diagram .NET app ke andar metrics ka flow aur do export paths dikhata hai.

```mermaid
flowchart LR
    subgraph APP["EMS.Api process"]
        ASP["ASP.NET Core (Microsoft.AspNetCore.Hosting meter)"] --> SDK["OpenTelemetry MeterProvider"]
        RT["Runtime / HttpClient / SqlClient meters"] --> SDK
        BIZ["Ems.Api meter: ems.salary.runs"] --> SDK
        SDK --> PE["Prometheus exporter (prerelease) → /metrics"]
        SDK --> OE["OTLP exporter (stable)"]
    end
    PE -->|"scrape (pull)"| PROM["Prometheus"]
    OE -->|"push"| COL["OTel Collector / Alloy"] -->|"remote_write / expose"| PROM
    COL --> AZ["Azure Monitor (optional)"]
```

## 8. Step-by-step working process

```visual-steps
1. NuGet: OpenTelemetry.Extensions.Hosting + instrumentation packages + exporter (Prometheus prerelease ya OTLP)
2. Program.cs mein WithMetrics: AspNetCore, HttpClient, Runtime instrumentation, apne Meter ka naam
3. Business events pe custom Counter/Histogram — bounded labels ke saath
4. Endpoint: app.MapPrometheusScrapingEndpoint() → /metrics (ya OTLP endpoint config)
5. Local: curl http://localhost:8080/metrics aur dotnet-counters se verify
6. Kubernetes: Service ka named port + ServiceMonitor (advanced chapter)
7. Unit test: MetricCollector se assert ki salary failure pe counter badha
```

## 9. Installation and configuration

- `dotnet add package OpenTelemetry.Extensions.Hosting`
- `dotnet add package OpenTelemetry.Instrumentation.AspNetCore` (aur `.Http`, `.Runtime`)
- `dotnet add package OpenTelemetry.Exporter.Prometheus.AspNetCore --prerelease` — ya stable `OpenTelemetry.Exporter.OpenTelemetryProtocol`
- Versions NuGet pe us din ke latest stable/prerelease dekho (Central Package Management `Directory.Packages.props` mein pin karo — Visual Studio module).
- `/metrics` ko public internet pe expose mat karo: Kubernetes mein sirf cluster-internal Service port, ya alag management port (`app.UseOpenTelemetryPrometheusScrapingEndpoint(ctx => ctx.Connection.LocalPort == 9464)` jaisa filter — exporter README mein example).
- Python demo ke liye: `pip install prometheus-client` (repo `requirements.txt` 0.26.0 pin karta hai; is workspace ka recorded run 0.19.0 pe tha).

## 10. Practical commands and code

Demo app ke raw metrics se teeno types pehchano, aur dekho kitne metrics kis type ke hain:

```bash
python3 demo-app/ems_metrics_demo.py 9464 &
curl -s http://127.0.0.1:9464/metrics | grep -E '^(# TYPE )?(ems_salary_runs_total|ems_active_sessions)'
curl -s http://127.0.0.1:9464/metrics | grep -E '^# TYPE' | awk '{print $4}' | sort | uniq -c
# .NET app ke saath (tumhari machine pe):
dotnet run --project src/Ems.Api & sleep 5; curl -s http://localhost:8080/metrics | grep http_server_request_duration_seconds_count
```

## 11. Expected output

Demo app — **real run**:

```terminal
#! recorded: curl demo app /metrics (prometheus_client 0.19.0), academy workspace, 12 Dec 2026
$ curl -s http://127.0.0.1:9464/metrics | grep -E '^(# TYPE )?(ems_salary_runs_total|ems_active_sessions|ems_salary_runs )' 
# TYPE ems_salary_runs_total counter
ems_salary_runs_total{result="failed"} 96.0
ems_salary_runs_total{result="succeeded"} 607.0
# TYPE ems_active_sessions gauge
ems_active_sessions 43.47642583802295
$ curl -s http://127.0.0.1:9464/metrics | grep -E '^# TYPE' | awk '{print $4}' | sort | uniq -c
      5 counter
      9 gauge
      1 histogram
```

Counter `96` aur `607` "ab tak" ke totals hain — akele ka koi matlab nahi; agle lesson mein `rate()`/`increase()` se per-second aur 5-minute numbers. 9 gauges mein zyada tar Python client ke default process/GC metrics hain — .NET mein bhi runtime instrumentation aise hi bahut metrics deta hai.

.NET `/metrics` (tumhari machine pe) — **simulated** shape (exporter version ke hisaab se labels thode alag ho sakte hain):

```terminal
$ curl -s http://localhost:8080/metrics | grep http_server_request_duration_seconds_count
http_server_request_duration_seconds_count{otel_scope_name="Microsoft.AspNetCore.Hosting",http_request_method="GET",http_response_status_code="200",http_route="/api/employees",network_protocol_version="1.1",url_scheme="http"} 42
```

## 12. Common errors and solutions

```callout-mistake
Galti: Request URL ya employeeId ko label banaya (`path="/api/employees/1234"`)
Kyun: Har employee = naya series; lakhon series → Prometheus memory/OOM, slow queries.
Solution: Route template (`/api/employees/{id}`) — ASP.NET Core instrumentation khud `http.route` template deta hai.
```

```callout-mistake
Error: "Unable to find package OpenTelemetry.Exporter.Prometheus.AspNetCore" / "no stable versions available"
Kyun: Package sirf prerelease hai.
Solution: `--prerelease` flag (ya VS mein "Include prerelease"), ya OTLP exporter + Collector use karo.
```

```callout-mistake
Galti: Latency milliseconds mein record (`duration_ms`) aur dashboard pe "s" unit
Kyun: 1000x galat graph; Prometheus convention seconds hai.
Solution: Base units (seconds, bytes); OTel instrumentation already seconds deta hai.
```

## 13. Industry-level usage

- OpenTelemetry instrumentation .NET, Java, Go, Node sab mein standard; vendors OTLP accept karte hain.
- .NET 8+ ke built-in metrics (Kestrel connections, rate limiting, EF Core, SqlClient) dashboards mein common.
- Platform teams metric naming/label guidelines aur cardinality limits enforce karti hain (sample_limit, label_limit).
- Exemplars (metric sample ke saath traceId) se Grafana graph se seedha trace pe jaana — OTLP path pe common (Prometheus exporter exemplars support nahi karta, README ke mutabik).

## 14. Best practices

- Counter = count/events, gauge = current state, histogram = durations/sizes.
- Base units, `_total`, snake_case.
- Bounded labels; route template, never IDs.
- Framework instrumentation pehle, custom sirf business events ke liye.
- `/metrics` internal rakho.
- Histogram buckets ko SLO thresholds ke saath align karo.

## 15. Beginner interview questions

### Q1. Counter aur gauge mein farak?
Counter sirf badhta hai (restart pe reset), gauge upar-neeche current value.

### Q2. Histogram kaunsi series banata hai?
`_bucket{le=...}` (cumulative), `_sum`, `_count`.

### Q3. Counter ko seedha graph kyun nahi karte?
Wo cumulative total hai; `rate()`/`increase()` se per-second ya per-window change dekhte hain.

### Q4. ASP.NET Core ka HTTP duration metric Prometheus mein kis naam se aata hai?
`http_server_request_duration_seconds` (OTel `http.server.request.duration` se translated).

## 16. Advanced interview questions

### Q1. Histogram vs summary — services ke liye histogram kyun?
Histogram buckets server pe aggregate ho sakte hain (sab pods ka combined p95), aur quantile query time pe choose kar sakte ho; summary quantiles client pe fixed aur non-aggregatable.

### Q2. Cardinality kaise estimate karoge?
Har label ki possible values ka product × buckets (histogram ke liye) × targets. EMS demo: 4 routes × ~2 status × 2 methods × 15 buckets per instance — har naya label multiply karta hai.

### Q3. Prometheus exporter vs OTLP + Collector?
Exporter: simple, pull, koi extra component nahi, lekin prerelease aur exemplars nahi. OTLP + Collector: stable SDK path, processing (filter, relabel, batching), multiple backends, exemplars — lekin ek aur component chalana/monitor karna.

## 17. Hands-on assignment

- [ ] Demo app ke `/metrics` mein har type ka ek example dhundo aur uska meaning likho.
- [ ] Apne kisi ASP.NET Core project mein OpenTelemetry metrics + `/metrics` add karo aur `curl` se output dekho.
- [ ] Ek custom counter `ems.leave.requests` (label: `type` = casual/sick/earned) design karo — cardinality kitni hogi?
- [ ] `dotnet-counters monitor` se live metrics dekho.

## 18. Revision notes

- Types: counter (`_total`, rate karo), gauge, histogram (`_bucket/_sum/_count`), summary (avoid for services).
- Native histograms Prometheus 3 mein opt-in, future direction.
- .NET: System.Diagnostics.Metrics + OpenTelemetry; ASP.NET Core metrics free.
- Prometheus exporter package prerelease; OTLP + Collector stable alternative.
- Base units, snake_case, bounded labels (route template).
- Demo app real run: 5 counters, 9 gauges, 1 histogram.
