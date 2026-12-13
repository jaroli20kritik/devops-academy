// EMS.Api — metrics setup (snippet). NuGet (versions apne time pe check karo):
//   OpenTelemetry.Extensions.Hosting
//   OpenTelemetry.Instrumentation.AspNetCore, OpenTelemetry.Instrumentation.Http, OpenTelemetry.Instrumentation.Runtime
//   OpenTelemetry.Exporter.Prometheus.AspNetCore   (PRERELEASE — `dotnet add package ... --prerelease`)
//   OpenTelemetry.Exporter.OpenTelemetryProtocol    (stable — OTLP to Collector / Alloy / Azure Monitor)
using System.Diagnostics.Metrics;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<EmsMetrics>();

builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("ems-api"))
    .WithMetrics(m => m
        .AddAspNetCoreInstrumentation()      // http.server.request.duration → http_server_request_duration_seconds
        .AddHttpClientInstrumentation()
        .AddRuntimeInstrumentation()         // GC, thread pool, exceptions
        .AddMeter(EmsMetrics.MeterName)      // apne business metrics
        .AddPrometheusExporter());           // /metrics endpoint (pull)
        // ya: .AddOtlpExporter()            // push to OTel Collector (production mein common)

var app = builder.Build();
app.MapPrometheusScrapingEndpoint();         // GET /metrics — Kubernetes Service ke "http" port pe
app.MapHealthChecks("/health/ready");
app.Run();

public sealed class EmsMetrics
{
    public const string MeterName = "Ems.Api";
    private readonly Counter<long> _salaryRuns;

    public EmsMetrics(IMeterFactory meterFactory)
    {
        var meter = meterFactory.Create(MeterName);
        // OTel name "ems.salary.runs" → Prometheus mein "ems_salary_runs_total"
        _salaryRuns = meter.CreateCounter<long>("ems.salary.runs", description: "Salary calculation runs");
    }

    // Labels (tags) kam aur bounded rakho — employeeId jaisa unbounded label KABHI nahi (cardinality)
    public void SalaryRunCompleted(bool succeeded) =>
        _salaryRuns.Add(1, new KeyValuePair<string, object?>("result", succeeded ? "succeeded" : "failed"));
}
