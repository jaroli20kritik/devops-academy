# EMS monitoring stack (EMS project step 15)

Prometheus + Grafana module ke lessons in files pe based hain.

| Path | Kya hai |
| --- | --- |
| `demo-app/ems_metrics_demo.py` | Python demo jo EMS API jaise metrics (`http_server_request_duration_seconds`, `ems_salary_runs_total`, `ems_active_sessions`) synthetic traffic ke saath expose karta hai — real .NET EMS ke aane tak |
| `prometheus/prometheus.yml` / `prometheus.compose.yml` | Scrape config (local / Compose) |
| `prometheus/rules/` | 4 recording rules + 4 alerts (down, error rate, salary slow, SLO fast burn) |
| `prometheus/tests/ems-alerts.test.yml` | `promtool test rules` unit tests (3 tests) |
| `alertmanager/alertmanager.yml` | Routing, inhibition, receivers (secrets files; sirf `.example` Git mein) |
| `grafana/` | Data source + dashboard provisioning, `dashboards/ems-overview.json` (9 panels, 11 queries) |
| `docker-compose.monitoring.yml` | Prometheus v3.17.0, Alertmanager v0.35.1, Grafana 13.4.0, demo app |
| `k8s/` | ServiceMonitor, PrometheusRule (generated), kube-prometheus-stack values (chart 96.2.1) |
| `otel/trace_demo.py` | OpenTelemetry Python SDK trace + log correlation demo |
| `dotnet/Program.Metrics.cs` | EMS.Api OpenTelemetry metrics setup (snippet) |
| `scripts/` | `check_dashboard_queries.py`, `slo_budget.py`, `make_prometheusrule.py` |
| `bad-examples/` | Galat rules, cardinality bomb (`employee_id` label) |

## Kya actually test hua (academy workspace, 12 Dec 2026)

Tools: Ubuntu packages **Prometheus/promtool 2.45.3** aur **Alertmanager/amtool 0.26.0** (3.x binaries download allowed nahi the), prometheus_client 0.19.0, opentelemetry-sdk 1.46.1.

- `promtool check config/rules` — valid; dono bad files reject (duration, PromQL parse error).
- `promtool test rules` — 3 tests SUCCESS; galat expectation pe exp vs got failure.
- `amtool check-config`, `amtool config routes test` (critical → ems-oncall, warning+ems → ems-team-chat, else → ems-default).
- Live stack: demo app + Prometheus + Alertmanager — targets UP, PromQL queries, recording rules, `EmsSalaryRunSlow` pending → firing → Alertmanager → silence; webhook notification failed (secret file missing — expected); demo app stop → `EmsApiDown` firing, salary warning inhibited.
- `check_dashboard_queries.py` — dashboard ki 11/11 queries live Prometheus pe OK.
- `slo_budget.py`, `make_prometheusrule.py`, `docker compose config` (password guard), cardinality bomb (90,000 series lines, ~6.3 MB/scrape), OTel trace demo.

## Kya test NAHI hua

- Grafana (koi binary/image nahi chala) — dashboard rendering, Grafana 13 schema migration, provisioning load.
- Compose stack `up` (Docker daemon nahi) aur Prometheus 3.x / Alertmanager 0.35 images.
- .NET OpenTelemetry code (SDK/NuGet nahi).
- Kubernetes: kube-prometheus-stack install, ServiceMonitor/PrometheusRule (CRD schema offline nahi — WARN).
- OTel Collector/Loki/Tempo, Azure managed Prometheus/Managed Grafana.

## Local run (Docker wali machine pe)

```bash
cp alertmanager/secrets/teams-webhook-url.example alertmanager/secrets/teams-webhook-url   # real URL daalo
cp alertmanager/secrets/smtp-password.example alertmanager/secrets/smtp-password
GRAFANA_ADMIN_PASSWORD='strong-one' docker compose -f docker-compose.monitoring.yml up -d
# Prometheus :9090, Alertmanager :9093, Grafana :3000
promtool test rules prometheus/tests/ems-alerts.test.yml
```
