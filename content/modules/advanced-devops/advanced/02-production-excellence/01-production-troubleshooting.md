---
slug: production-troubleshooting
title: Production troubleshooting — systematic debugging, incident response aur .NET diagnostics
module: advanced-devops
difficulty: advanced
order: 1
estimatedMinutes: 60
prerequisites: [chaos-engineering-and-load-testing]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/dotnet/core/diagnostics/
  - https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-counters
  - https://learn.microsoft.com/en-us/azure/aks/troubleshooting
  - https://kubernetes.io/docs/tasks/debug/
  - https://sre.google/sre-book/effective-troubleshooting/
lastVerified: 2026-12-13
---

## 1. What is it?

**Production troubleshooting** = live system mein problem (slow, errors, crash, data galat) ko **systematically** dhoondhna aur theek karna — tukke lagake nahi, evidence ke saath. Isme do alag kaam hain:

1. **Mitigate** — users ka dard jaldi rokna (rollback, feature flag off, scale out, failover). Root cause baad mein.
2. **Diagnose** — kya, kahan, kyun hua: metrics → logs → traces → process-level diagnostics (.NET: `dotnet-counters`, `dotnet-trace`, `dotnet-dump`, `dotnet-gcdump`).

Aur iske chaaron taraf **incident process**: detect (alert), declare (severity), roles (incident commander, communications, ops), timeline, resolve, **blameless postmortem**, action items.

Ye lesson poore course ke tools ko jodta hai: Linux (`ss`, `top`, `journalctl`), networking (`curl -w`, DNS), Docker/Kubernetes (`kubectl describe/logs/events/top`), Prometheus/Grafana (RED/USE), Argo Rollouts (abort), aur DORA ka "failed deployment recovery time".

Real run: ek degraded fake EMS API (700 ms latency + 15% errors) ko `curl` timings aur status counts se diagnose karna — jahan **liveness probe green tha lekin users pareshaan the**.

## 2. Why do we need it?

- Incidents hote hi hain; farak sirf ye hai ki recovery 10 minute mein ya 4 ghante mein.
- Panic mein random changes (restart sab kuch, config badlo) problem ko chhupa dete hain ya bigaad dete hain.
- MTTR/failed deployment recovery time DORA metric hai — business seedha dekhta hai.
- Payroll din ka outage = salaries late = trust aur compliance problem.

## 3. What problem does it solve?

1. **Fast mitigation** — "pehle khoon roko".
2. **Evidence-based diagnosis** — hypothesis → test → narrow down.
3. **Coordination** — roles, ek channel, status updates.
4. **Learning** — postmortem se repeat incidents kam.
5. **Tooling readiness** — dashboards, runbooks, diagnostics tools pehle se ready.

## 4. Simple Hinglish explanation

**Golden rule: mitigate first.** Agar abhi-abhi deploy hua aur errors badhe → **rollback/abort** (Argo Rollouts abort, GitOps revert). "Kyun hua" baad mein, staging/dump pe.

**Systematic approach (scientific method):**

1. **Symptom precisely**: "slow" nahi — "`/api/employees` p95 300 ms → 720 ms, 15–20% 5xx, 10:42 se".
2. **Kya badla?** Deploy, config, feature flag, traffic, dependency, certificate expiry, infra change. 80% incidents ka jawab yahan.
3. **Scope**: sab users ya kuch? ek route ya sab? ek pod/zone ya sab? (Prometheus labels se slice.)
4. **Layer by layer**: client → DNS → gateway/ingress → service → pod → app → dependency (SQL, Key Vault). `curl -w` timings layer alag karti hain: `time_connect` chhota aur `ttfb` bada = network theek, **server slow**.
5. **Hypothesis test karo, ek baar mein ek change.**

**Health checks ka jhooth:** liveness `/health/live` sirf "process zinda" batata hai — real run mein 2 ms mein 200 aaya jabki API 700 ms + 20% errors de rahi thi. Isliye alerts **user-facing SLIs** pe (error rate, latency) — Prometheus module ka sabak.

**.NET diagnostics toolbox** (container/pod mein, sidecar ya `kubectl debug` se):

- `dotnet-counters monitor -p <pid>` — CPU, GC heap, threadpool queue length, exceptions/sec, requests. Threadpool queue badh raha = **sync-over-async / thread starvation** (classic ASP.NET issue: `.Result`/`.Wait()`).
- `dotnet-trace collect` — CPU hot paths (PerfView/Visual Studio mein kholo).
- `dotnet-dump collect` + `analyze` (`clrstack`, `dumpheap -stat`) — hangs, deadlocks, memory leaks.
- `dotnet-gcdump` — managed heap snapshot (leak hunting).
- Azure: Application Insights (dependencies, failures, Profiler/Snapshot Debugger), AKS diagnostics, Container Insights.

**Kubernetes quick checklist:** `kubectl get pods -o wide` (restarts? pending?), `describe pod` (events: OOMKilled, ImagePullBackOff, probe failures), `logs --previous` (crash se pehle ka log), `top pods` (CPU throttling/memory), `get events --sort-by=.lastTimestamp`, endpoints (`kubectl get endpointslices`) — readiness fail = service ke peeche zero pods.

## 5. Normal-life example

```analogy
Doctor: pehle bleeding roko, phir tests              → mitigate first, diagnose later
"Kab se dard hai, kya khaya, koi nayi dawai?"        → kya badla? (deploy/config)
BP normal hai par mareez behosh                       → liveness green, users ko errors
Blood test, X-ray, MRI — sasta se mehenga             → metrics → logs → traces → dumps
Case discussion bina kisi ko blame kiye               → blameless postmortem
```

Farak: doctor ek mareez dekhta hai; production mein hazaaron "mareez" (requests) — isliye aggregated metrics aur labels se slicing pehla tool hai.

## 6. Software development example

EMS incident (realistic scenario): 10:40 pe `ems-api` 1.5.0 prod canary 10% pe. 10:42 se `/api/salary/run` errors.

1. Alert: `EmsHighErrorRate` (Prometheus module) fire → on-call paged.
2. Mitigate: canary analysis already fail (pichle lesson mein `canary_analysis.py` FAIL → abort) — agar manual: `kubectl argo rollouts abort ems-api -n ems-prod`.
3. Diagnose stg/canary pod pe: traces mein `SalaryService` → SQL query 2 s; `dotnet-counters` mein threadpool queue 400+.
4. Root cause: naye code mein `GetAwaiter().GetResult()` (sync-over-async) + N+1 query.
5. Fix: async all the way, query batch; load test (Locust/k6) se verify; dobara canary.
6. Postmortem: timeline, impact, contributing factors, action items (analyzer rule CA2012/VSTHRD002, load test gate).

Sync-over-async ka example:

```csharp
// Galat — threadpool thread block karta hai; load pe starvation
public IActionResult RunSalary(int month)
{
    var result = _salaryService.CalculateAsync(month).GetAwaiter().GetResult();
    return Ok(result);
}

// Sahi — async all the way
public async Task<IActionResult> RunSalary(int month, CancellationToken ct)
    => Ok(await _salaryService.CalculateAsync(month, ct));
```

## 7. Architecture diagram

Diagram incident ke dauraan mitigation aur diagnosis ke parallel raste dikhata hai.

```mermaid
flowchart TB
    ALERT["Alert: SLO burn / high error rate"] --> IC["Incident commander declares SEV, opens channel"]
    IC --> MIT{"Recent change?"}
    MIT -->|"yes"| RB["Rollback / Rollouts abort / flag off"]
    MIT -->|"no"| SCALE["Scale out / failover / shed load"]
    IC --> DIAG["Diagnose: metrics (RED/USE) → logs → traces → dotnet-counters/trace/dump"]
    RB --> VERIFY["Verify SLIs recovered"]
    SCALE --> VERIFY
    DIAG --> RCA["Root cause + fix (via normal pipeline)"]
    VERIFY --> PM["Blameless postmortem + action items"]
    RCA --> PM
```

## 8. Step-by-step working process

```visual-steps
1. Detect: SLI-based alert; acknowledge; severity decide
2. Coordinate: incident commander, comms owner, ek channel, status page
3. Mitigate: rollback/abort/flag/scale/failover — user impact rokna
4. Diagnose: symptom → kya badla → scope → layer by layer → hypothesis test
5. Fix permanently via normal pipeline (tests, canary)
6. Postmortem within days: timeline, impact, contributing factors, action items with owners
7. Action items track karo; runbooks/dashboards/alerts update
```

## 9. Installation and configuration

- .NET diagnostic tools (free): `dotnet tool install -g dotnet-counters` (aur `dotnet-trace`, `dotnet-dump`, `dotnet-gcdump`). Containers mein: tools image mein mat daalo — `kubectl debug` ephemeral container ya diagnostics sidecar; `DOTNET_DiagnosticPorts`/shared `/tmp` volume zaroori.
- Chiseled/distroless images mein shell nahi — isliye `kubectl debug -it <pod> --image=mcr.microsoft.com/dotnet/sdk:10.0 --target=ems-api` pattern.
- Application Insights (pay-as-you-go ingestion), Profiler/Snapshot Debugger (App Insights ke saath).
- Incident tooling: PagerDuty/Opsgenie (paid), GitHub/Teams channels, Grafana OnCall OSS.
- **Is workspace mein**: curl/ss diagnosis real; .NET SDK nahi tha — `dotnet-counters` output nahi dikhaya (koi fake output nahi).

## 10. Practical commands and code

Layer-wise diagnosis (real run inhi commands ka hai) aur Kubernetes/.NET commands:

```bash
curl -s -o /dev/null -w "health/live: %{http_code} in %{time_total}s\n" http://127.0.0.1:8081/health/live
curl -s -o /dev/null -w "employees: %{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:8081/api/employees
for _ in $(seq 1 40); do curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8081/api/employees/7; done | sort | uniq -c
ss -ltnp | grep 8081
# Kubernetes
kubectl get events -n ems-prod --sort-by=.lastTimestamp | tail -20
kubectl logs deploy/ems-api -n ems-prod --previous --tail=100
kubectl debug -it ems-api-7d9f-abcde -n ems-prod --image=mcr.microsoft.com/dotnet/sdk:10.0 --target=ems-api -- bash
# .NET (debug container ke andar)
dotnet-counters monitor -p 1 --counters System.Runtime,Microsoft.AspNetCore.Hosting
dotnet-dump collect -p 1 -o /tmp/ems.dmp
```

## 11. Expected output

**Real run** — fake EMS API `CHAOS_LATENCY_MS=700 CHAOS_ERROR_RATE=0.15` ke saath:

```terminal
#! recorded: curl/ss diagnosis of degraded fake EMS API (700ms latency, 15% errors), academy workspace, 13 Dec 2026
$ cd ems-advanced
$ curl -s -o /dev/null -w "health/live: %{http_code} in %{time_total}s\n" http://127.0.0.1:8081/health/live
health/live: 200 in 0.002069s
$ for _ in 1 2 3; do curl -s -o /dev/null -w "employees: %{http_code} connect=%{time_connect}s ttfb=%{time_starttransfer}s total=%{time_total}s\n" http://127.0.0.1:8081/api/employees; done
employees: 200 connect=0.000081s ttfb=0.721203s total=0.721275s
employees: 200 connect=0.000129s ttfb=0.712482s total=0.712559s
employees: 200 connect=0.000105s ttfb=0.713486s total=0.713550s
$ for _ in $(seq 1 40); do curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8081/api/employees/7; done | sort | uniq -c
     32 200
      8 500
$ ss -ltnp 2>/dev/null | awk 'NR==1 || /:8081/' | cut -c1-80
State  Recv-Q Send-Q Local Address:Port  Peer Address:PortProcess               
LISTEN 0      5          127.0.0.1:8081       0.0.0.0:*    users:(("python3",pid
```

Padhna:

- **Liveness 2 ms mein 200** — "sab theek" lagta hai. Isi pe alert hota to incident miss.
- `connect` ~0.1 ms, lekin `ttfb` ~0.71 s — network/TCP theek, **server ke andar** time ja raha hai (app ya uski dependency). Agla kadam: traces/dependency timings, `dotnet-counters`.
- 40 mein se **8 × 500 (20%)** — configured 15% ke aas-paas (chhota sample, random variation).
- `ss`: process sun raha hai, `Send-Q 5` = listen backlog; socket-level problem nahi.

Kubernetes describe — **simulated** (cluster nahi tha):

```terminal
$ kubectl describe pod ems-api-7d9f-abcde -n ems-prod | sed -n '/Events:/,$p'
Events:
  Type     Reason     Age                From     Message
  ----     ------     ----               ----     -------
  Warning  Unhealthy  3m (x12 over 9m)   kubelet  Readiness probe failed: HTTP probe failed with statuscode: 503
  Warning  BackOff    1m                 kubelet  Back-off restarting failed container ems-api
  Normal   Killing    9m                 kubelet  Container ems-api failed liveness probe, will be restarted
```

## 12. Common errors and solutions

```callout-mistake
Galti: Incident ke beech root cause dhoondhne mein 2 ghante, rollback nahi kiya
Kyun: Users is poore time pareshaan; "samajh ke hi theek karenge" mindset.
Solution: Recent change hai to pehle rollback/abort; diagnosis staging/dump pe baad mein.
```

```callout-mistake
Galti: Sab pods restart kar diye "shayad theek ho jaaye"
Kyun: Evidence (memory state, threadpool, logs) mit gaya; problem phir aayegi.
Solution: Pehle ek pod se dump/counters/logs capture, phir restart; ek change at a time.
```

```callout-mistake
Galti: Liveness probe mein database check
Kyun: DB slow → saare pods restart loop → poora outage (cascading).
Solution: Liveness sirf process health; dependencies readiness/alerts mein.
```

## 13. Industry-level usage

- Incident command system (Google SRE, PagerDuty model): IC, comms, ops roles.
- Severity levels (SEV1–SEV4) aur response SLAs.
- Blameless postmortems public bhi (Cloudflare, GitHub) — learning culture.
- "Wheel of misfortune" — purane incidents pe practice drills.
- .NET teams ke liye App Insights + dotnet diagnostics standard toolkit.

## 14. Best practices

- Mitigate first; recent change = rollback candidate #1.
- Symptom precise, scope narrow, layer by layer, ek change at a time.
- Evidence capture before restart.
- Alerts user-facing SLIs pe; liveness simple.
- Runbooks dashboard se linked; diagnostics tools pre-approved (kubectl debug policy).
- Blameless postmortems + tracked action items.

## 15. Beginner interview questions

### Q1. Incident mein pehla kaam?
User impact rokna (mitigate) — rollback, flag off, scale, failover.

### Q2. Liveness probe green ho to service healthy hai?
Zaroori nahi — liveness sirf process zinda batata hai; user-facing errors/latency alag dekhne padte hain.

### Q3. Blameless postmortem kya hai?
Incident ka analysis jo vyakti ko dosh dene ke bajaye system/process ki kamiyon aur action items pe focus karta hai.

### Q4. kubectl logs --previous kab use karte ho?
Jab container crash/restart hua ho aur pichle instance ke logs chahiye.

## 16. Advanced interview questions

### Q1. ASP.NET Core API load pe dheemi, CPU low — kya suspect karoge aur kaise prove?
Threadpool starvation (sync-over-async) ya dependency wait. `dotnet-counters` mein threadpool queue length/thread count badhta, `dotnet-dump analyze` mein bahut threads `.Result`/`Wait` pe blocked; traces mein dependency time.

### Q2. curl timings se layer kaise alag karoge?
`time_namelookup` (DNS), `time_connect` (TCP), `time_appconnect` (TLS), `time_starttransfer` (server processing tak), `time_total`. Connect chhota aur TTFB bada = server-side.

### Q3. Distroless container mein debugging kaise?
`kubectl debug` ephemeral container `--target` ke saath (shared process namespace), diagnostics tools wale image se; ya diagnostics sidecar; dumps shared volume pe.

## 17. Hands-on assignment

- [ ] Fake API ko alag chaos values pe chalao aur section 10 ki commands se diagnosis note banao.
- [ ] Ek ASP.NET Core demo mein sync-over-async daalo, load test karo aur `dotnet-counters` se threadpool queue dekho.
- [ ] EMS ke liye "high error rate" runbook likho: check order, mitigation options, escalation.
- [ ] Ek purane bug pe blameless postmortem template bharo.

## 18. Revision notes

- Mitigate first (rollback/abort/flag/scale), diagnose baad mein.
- Symptom → kya badla → scope → layer by layer → hypothesis.
- Real: liveness 200 in 2 ms, lekin TTFB ~0.71 s aur 8/40 = 500.
- .NET: dotnet-counters, dotnet-trace, dotnet-dump, gcdump; kubectl debug for distroless.
- Liveness simple; alerts SLIs pe; blameless postmortems.
