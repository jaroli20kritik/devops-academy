---
slug: grafana-setup-and-data-sources
title: Grafana setup — OSS vs Cloud vs Azure Managed Grafana, data sources aur provisioning
module: prometheus-grafana
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [promql-basics]
projectStep: null
officialDocs:
  - https://grafana.com/docs/grafana/latest/setup-grafana/installation/docker/
  - https://grafana.com/docs/grafana/latest/administration/provisioning/
  - https://grafana.com/docs/grafana/latest/datasources/prometheus/
  - https://grafana.com/docs/grafana/latest/whatsnew/whats-new-in-v13/whats-new-in-v13-0/
  - https://learn.microsoft.com/en-us/azure/managed-grafana/overview
  - https://grafana.com/products/cloud/free-tier/
lastVerified: 2026-12-12
---

## 1. What is it?

**Grafana** ek open-source visualization aur observability platform hai: Prometheus (aur 100+ data sources — Loki, Tempo, Azure Monitor, SQL Server, Elasticsearch...) se data lekar dashboards, Explore (ad-hoc queries), alerting aur annotations deta hai. Prometheus ka apna UI queries ke liye theek hai; teams ke daily dashboards Grafana pe hote hain.

Teen tarike Grafana chalane ke:

| Option | Kya hai | Cost (Dec 2026) |
| --- | --- | --- |
| **Grafana OSS** (self-managed) | Docker/binary/Helm se khud chalao | Free (AGPLv3) — infra aur maintenance tumhara |
| **Grafana Cloud** | Grafana Labs ka managed Grafana + metrics/logs/traces backends | **Free tier**: usage limits (jaise metrics 10k active series, logs 50 GB/month), 14 din retention; Pro plan $19/month platform fee + usage |
| **Azure Managed Grafana** | Microsoft-managed, Entra ID login, Azure Monitor integration | **Standard tier** (paid, SLA 99.9%); purana Essential (preview) tier deprecate ho raha hai — naye workspaces Essential mein nahi ban sakte |

Microsoft ab Azure portal ke andar **Azure Monitor dashboards with Grafana** bhi deta hai — Azure data ke liye halki option. EMS staging ke liye OSS (Docker/Helm) ya Grafana Cloud free tier kaafi; enterprise Azure setup mein Azure Managed Grafana Standard common.

**Versions:** Grafana **13** April 2026 (GrafanaCON Barcelona) mein aaya; GitHub pe latest tag **v13.4.0**. Grafana 13 ke bade badlav: **Git Sync GA** (dashboards Git repo ke saath two-way sync), dynamic dashboards (naya layout engine aur v2 dashboard schema) sabke liye default, suggested dashboards, aur Grafana Alloy (Grafana ka OpenTelemetry Collector distribution) se simpler OTel setup.

## 2. Why do we need it?

- Prometheus UI mein ek-ek query; team ko ek jagah RED overview, drill-downs, aur shared links chahiye.
- Metrics (Prometheus), logs (Loki/Log Analytics), traces (Tempo/App Insights) ko ek screen pe correlate karna.
- On-call ko alert ke saath "is dashboard pe dekho" link.
- Dashboards ko code ki tarah Git mein rakhna (review, history, environments).

## 3. What problem does it solve?

1. **Visualization** — time series, stat, gauge, table, heatmap panels.
2. **Multi-source** — ek dashboard mein Prometheus + Azure Monitor + SQL.
3. **Access control** — users, teams, folders, SSO (Entra ID/OAuth).
4. **Provisioning as code** — data sources aur dashboards files/Git se, UI clicks nahi.
5. **Exploration** — Explore mode, logs ↔ traces ↔ metrics jumping.

## 4. Simple Hinglish explanation

**Data source** = Grafana ka "connection string": type (Prometheus), URL (`http://prometheus:9090`), auth, aur options. Prometheus data source ke important settings:

- `url` — Grafana **server** se Prometheus ka address (browser se nahi — `access: proxy`).
- `timeInterval` — Prometheus ka scrape interval (15s); isse Grafana ka `$__rate_interval` sahi calculate hota hai.
- `uid` — stable ID; dashboards JSON mein data source ko isi uid se refer karte hain (naam badlo to bhi dashboards na tootein).

**Provisioning** — Grafana start pe `/etc/grafana/provisioning/` ke YAML files padhta hai:

- `datasources/*.yml` — data sources create/update.
- `dashboards/*.yml` — "providers": kis folder se dashboard JSON files load karni hain, kis Grafana folder mein.
- `alerting/` — alert rules, contact points (Grafana-managed alerting ke liye).

Provisioned cheezein UI se delete/change nahi hoti (setting se control) — single source of truth Git.

**Git Sync (Grafana 13):** UI mein dashboard edit karo → Grafana se hi commit/PR ban jaata hai GitHub/GitLab/Bitbucket mein. File provisioning aur Git Sync dono "dashboards as code" ke raste hain; Git Sync UI-friendly two-way hai, file provisioning simple aur har setup mein chalta hai.

**Security basics:** default `admin/admin` kabhi nahi — admin password env var/secret se; `GF_USERS_ALLOW_SIGN_UP=false`; production mein SSO (Entra ID), HTTPS, aur viewers ko sirf Viewer role.

## 5. Normal-life example

```analogy
TV (screen jahan sab dikhta hai)                     → Grafana
Cable, DTH, OTT apps (alag-alag sources)              → data sources (Prometheus, Loki, Azure Monitor)
Set-top box ki saved channel list jo technician setup karta hai → provisioning files
Ghar ke members ke alag profiles (bachche = kids mode) → users, teams, roles
Apna TV vs hotel ka TV (maintenance unka)             → Grafana OSS vs Grafana Cloud / Azure Managed Grafana
```

Farak: TV channels ki list koi Git mein nahi rakhta; Grafana dashboards aur data sources ko Git mein rakhna hi professional practice hai.

## 6. Software development example

EMS provisioning files (`samples/ems-monitoring/grafana/provisioning/`):

```yaml
# datasources/prometheus.yml
apiVersion: 1
datasources:
  - name: Prometheus
    uid: prometheus-ems
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    jsonData:
      timeInterval: 15s
```

```yaml
# dashboards/dashboards.yml
apiVersion: 1
providers:
  - name: ems
    folder: EMS
    type: file
    disableDeletion: true
    allowUiUpdates: false
    options:
      path: /var/lib/grafana/dashboards
```

Compose service (`docker-compose.monitoring.yml`):

```yaml
grafana:
  image: grafana/grafana:13.4.0
  environment:
    GF_SECURITY_ADMIN_USER: admin
    GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD:?GRAFANA_ADMIN_PASSWORD set karo}
    GF_USERS_ALLOW_SIGN_UP: "false"
  volumes:
    - ./grafana/provisioning:/etc/grafana/provisioning:ro
    - ./grafana/dashboards:/var/lib/grafana/dashboards:ro
    - grafana-data:/var/lib/grafana
```

`${VAR:?message}` syntax ki wajah se password set kiye bina compose chalega hi nahi — "default password" galti se production tak nahi pahunchti (section 11 mein real check).

## 7. Architecture diagram

Diagram Grafana ke data sources, provisioning aur users ka rishta dikhata hai.

```mermaid
flowchart LR
    GIT["Git repo: provisioning/*.yml + dashboards/*.json"] -->|"mounted files / Git Sync"| GRAF["Grafana 13"]
    USERS["Users (SSO: Entra ID)"] -->|"HTTPS, roles: Viewer/Editor/Admin"| GRAF
    GRAF -->|"proxy queries (PromQL)"| PROM["Prometheus :9090"]
    GRAF -->|"LogQL"| LOKI["Loki"]
    GRAF -->|"TraceQL"| TEMPO["Tempo"]
    GRAF -->|"KQL / metrics"| AZM["Azure Monitor"]
    GRAF --> DB[("grafana.db (SQLite) / Postgres / MySQL")]
```

## 8. Step-by-step working process

```visual-steps
1. Option choose karo: local OSS (Docker), Grafana Cloud free tier, ya Azure Managed Grafana Standard
2. Admin password secret/env se; sign-up off
3. Provisioning: datasource YAML (stable uid, timeInterval), dashboard provider YAML
4. Dashboard JSON files Git mein (agla lesson) — folder EMS
5. `GRAFANA_ADMIN_PASSWORD=... docker compose -f docker-compose.monitoring.yml up -d`
6. http://localhost:3000 → login → Connections > Data sources > Prometheus > "Save & test"
7. Production: SSO, HTTPS, external DB (Postgres) for HA, backups
```

## 9. Installation and configuration

- **Docker**: `grafana/grafana:13.4.0` (OSS) — `grafana/grafana-enterprise` image bhi hai (bina license ke OSS features).
- **Windows/Linux/macOS binaries** aur apt/yum repos: grafana.com/grafana/download (version pin karo).
- **Kubernetes**: grafana Helm chart, ya kube-prometheus-stack ke andar (advanced chapter).
- **Grafana Cloud**: grafana.com pe free account (no credit card), stack banao, Prometheus remote_write / Alloy se data bhejo.
- **Azure Managed Grafana**: `az grafana create -g rg-ems -n grafana-ems --sku-tier Standard` (Azure CLI `amg` extension; flags Microsoft Learn pe confirm karo). Entra ID se login, managed identity se Azure Monitor access.
- Storage: default SQLite (`/var/lib/grafana/grafana.db`) — volume zaroor; HA ke liye Postgres/MySQL.

**Is workspace ka sach:** Grafana binary/image yahan available nahi tha (Docker daemon nahi, Grafana apt repo nahi) — Grafana UI ke screens/outputs **simulated** hain. Provisioning YAML aur dashboard JSON validate hue, aur dashboard ki har PromQL query real Prometheus pe chali (agla lesson, recorded).

## 10. Practical commands and code

Compose config check (password guard), stack start, aur Grafana API se data source health:

```bash
docker compose -f docker-compose.monitoring.yml config --services
GRAFANA_ADMIN_PASSWORD='use-a-strong-one' docker compose -f docker-compose.monitoring.yml config --services
GRAFANA_ADMIN_PASSWORD='use-a-strong-one' docker compose -f docker-compose.monitoring.yml up -d
curl -s -u admin:use-a-strong-one http://localhost:3000/api/health
curl -s -u admin:use-a-strong-one http://localhost:3000/api/datasources/uid/prometheus-ems/health
```

## 11. Expected output

Compose config — **real run** (docker compose CLI; daemon ki zaroorat nahi config ke liye):

```terminal
#! recorded: docker compose config on samples/ems-monitoring (academy workspace, no Docker daemon), 12 Dec 2026
$ GRAFANA_ADMIN_PASSWORD=x docker compose -f docker-compose.monitoring.yml config --services; echo "exit=$?"
alertmanager
ems-api
prometheus
grafana
exit=0
$ docker compose -f docker-compose.monitoring.yml config --services 2>&1 | tail -1; echo "exit=$?"
error while interpolating services.grafana.environment.GF_SECURITY_ADMIN_PASSWORD: required variable GRAFANA_ADMIN_PASSWORD is missing a value: GRAFANA_ADMIN_PASSWORD set karo
exit=0
```

Dhyan do: doosre command ka `exit=0` **`tail` ka** hai, compose ka nahi — pipe mein `$?` aakhri command ka exit code hota hai. Compose ne error diya (message upar), lekin pipe ne use chhupa diya. CI scripts mein `set -o pipefail` isi wajah se lagate hain (GitHub Actions module).

Grafana API — **simulated** (Grafana yahan nahi chala; version/commit tumhare run mein alag):

```terminal
$ curl -s -u admin:use-a-strong-one http://localhost:3000/api/health
{"database":"ok","version":"13.4.0","commit":"..."}
$ curl -s -u admin:use-a-strong-one http://localhost:3000/api/datasources/uid/prometheus-ems/health
{"message":"Successfully queried the Prometheus API.","status":"OK"}
```

## 12. Common errors and solutions

```callout-mistake
Error: Data source test — "Post \"http://localhost:9090/api/v1/query\": dial tcp 127.0.0.1:9090: connect: connection refused"
Kyun: Grafana container ke andar localhost = Grafana khud.
Solution: Compose service naam `http://prometheus:9090`; Kubernetes mein `http://<svc>.<ns>.svc:9090`.
```

```callout-mistake
Galti: Dashboards UI mein bana ke chhod diye, Grafana volume ke bina
Kyun: Container recreate pe sab gaya; koi history/review nahi.
Solution: Volume + dashboards JSON Git mein (file provisioning ya Git Sync).
```

```callout-mistake
Galti: Grafana `admin/admin` ke saath internet pe expose
Kyun: Default credentials sabse common breach.
Solution: Strong secret, SSO, HTTPS, sign-up off; Grafana ko private network/VPN ke peeche rakho.
```

## 13. Industry-level usage

- Grafana observability ka sabse popular UI — Grafana Labs ke mutabik 35 million+ users (Grafana 13 announcement).
- Enterprises: Azure Managed Grafana / Grafana Cloud / self-hosted with Entra SSO; dashboards GitOps se.
- Platform teams "golden dashboards" (RED/USE, Kubernetes) dete hain; app teams apne folders mein.
- Grafana 13 ka IBM DB2 Enterprise data source (paid/Enterprise) — DB2 wale shops ke liye interesting (EMS ke legacy DB2 data ko dashboard pe laana).

## 14. Best practices

- Data sources aur dashboards provisioned, stable `uid`s.
- `timeInterval` = scrape interval.
- Secrets env/secret store se; SSO; least-privilege roles.
- Grafana DB/volume backup; HA ke liye external DB.
- Version pin (13.4.0), upgrade se pehle release notes/breaking changes.
- Free tier/costs track karo (Grafana Cloud usage, Azure Managed Grafana units).

## 15. Beginner interview questions

### Q1. Grafana aur Prometheus mein farak?
Prometheus metrics collect/store/query karta hai; Grafana visualization layer hai jo Prometheus samet kai sources se data dikhata hai.

### Q2. Grafana data source mein `access: proxy` ka matlab?
Queries Grafana server se backend ko jaati hain, browser se nahi.

### Q3. Provisioning kya hai?
Startup pe YAML/JSON files se data sources, dashboards, alerting config create karna — UI clicks ki jagah code.

### Q4. Grafana Cloud free tier ki ek limitation?
Usage limits (jaise metrics active series aur logs volume) aur 14 din retention.

## 16. Advanced interview questions

### Q1. File provisioning vs Grafana 13 Git Sync?
File provisioning read-only files mount karta hai (UI edits save nahi, deploy se change); Git Sync two-way — UI edit se commit/PR, aur Git changes Grafana mein; reviews ke saath UI-friendly workflow.

### Q2. Grafana HA kaise?
Multiple Grafana instances shared external DB (Postgres/MySQL) ke saath, load balancer ke peeche; alerting HA ke liye unified alerting clustering; sessions DB/remote cache mein.

### Q3. Azure Managed Grafana kab choose karoge?
Azure-heavy org, Entra ID SSO aur managed identity se Azure Monitor/managed Prometheus access, SLA aur zero ops chahiye — Standard tier cost accept ho to.

## 17. Hands-on assignment

- [ ] Compose stack chalao (password set karke) aur Grafana mein Prometheus data source "Save & test" karo.
- [ ] Password variable hata ke `docker compose config` ka error dekho.
- [ ] Grafana Cloud free account bana ke usage limits page padho.
- [ ] Ek naya data source (Loki ya TestData) provisioning file se add karo.

## 18. Revision notes

- Grafana = dashboards/Explore/alerting over many sources; Grafana 13 (v13.4.0), Git Sync GA.
- Options: OSS (free), Grafana Cloud (free tier limits, 14d), Azure Managed Grafana (Standard; Essential deprecated).
- Data source: proxy access, service URL, stable uid, timeInterval.
- Provisioning: datasources/, dashboards/ providers, Git as source of truth.
- Security: no default admin, sign-up off, SSO, HTTPS.
- Grafana UI is workspace mein simulated; compose guard real.
