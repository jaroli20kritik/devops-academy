---
slug: chaos-engineering-and-load-testing
title: Chaos engineering aur load testing — Locust/k6, failure injection, Azure Chaos Studio aur game days
module: advanced-devops
difficulty: advanced
order: 2
estimatedMinutes: 60
prerequisites: [high-availability-and-disaster-recovery]
projectStep: null
officialDocs:
  - https://principlesofchaos.org/
  - https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-overview
  - https://learn.microsoft.com/en-us/azure/load-testing/overview-what-is-azure-load-testing
  - https://docs.locust.io/en/stable/
  - https://grafana.com/docs/k6/latest/
lastVerified: 2026-12-13
---

## 1. What is it?

**Load testing** — system pe controlled traffic daal ke dekho: kitna load sambhalta hai, kahan tootta hai, latency kaise badhti hai. Types: load (expected peak), stress (tootne tak), soak (ghanton tak — memory leaks), spike (achanak 10x).

**Chaos engineering** — jaan-boojh ke **controlled failures** inject karna (pod kill, latency, errors, zone down, DB failover) taaki pata chale system aur team failure ko waise handle karte hain jaise socha tha — **production incident se pehle**. Principle (principlesofchaos.org): steady state hypothesis banao → real-world event inject karo → farak dekho → blast radius minimize.

Tools:

- Load: **Locust** (Python; is lesson ka real run, v2.48.0), **k6** (Grafana; JS scripts; latest tag v2.4.0), JMeter, **Azure Load Testing** (managed, JMeter/Locust scripts; paid).
- Chaos: **Azure Chaos Studio** (managed faults: VM/VMSS shutdown, AKS faults via Chaos Mesh, NSG block, Cosmos DB failover; paid per action-minute), **Chaos Mesh** / **LitmusChaos** (CNCF, Kubernetes), simple scripts (`kubectl delete pod`).

Is lesson ka real experiment: fake EMS API (stdlib Python) pe Locust load — pehle baseline, phir **chaos inject** (20% errors + 300 ms latency) — aur dekho numbers kaise badle.

## 2. Why do we need it?

- Payroll day pe 10x traffic — pehli baar production mein pata chale ki DB connection pool 100 pe atak jaata hai = incident.
- HA design (zones, PDB, retries) kaagaz pe — sach mein kaam karta hai? Test karke hi pata chalega.
- Retries + timeouts galat configure hon to ek slow dependency poori app ko gira deti hai (cascading failure).
- On-call team ko failure ka practice chahiye — game days.

## 3. What problem does it solve?

1. **Capacity planning** — throughput, latency curves, breaking point.
2. **Resilience validation** — failover, retries, circuit breakers sach mein kaam karte hain?
3. **Unknown unknowns** — hidden dependencies, single points of failure.
4. **Alert/runbook testing** — alerts fire hue? Runbook sahi tha?
5. **Confidence** — releases aur peak events ke liye.

## 4. Simple Hinglish explanation

**Steady state hypothesis (EMS):** "Normal load pe `/api/employees` ka error rate < 1% aur p95 < 300 ms; ek pod kill hone pe bhi ye bana rahega."

**Experiment design:**

1. Hypothesis + metrics (Prometheus dashboards).
2. Blast radius: staging pehle; production mein chhota scope (ek pod, 5% traffic), business hours mein, abort button ready.
3. Inject: pod delete, latency, error injection, CPU stress, zone outage.
4. Observe: SLIs, alerts, auto-recovery.
5. Learn: gaps fix (runbook, timeout, replicas), dobara test.

**Closed vs open workload model (real run se important sabak):** Locust jaise tools by default **closed model** — N users, har user response aane ke baad hi agla request. Server slow hua to **request rate khud kam ho jaata hai** — yani load test "kam load" dikhata hai jabki asli users (open model — naye users aate rehte hain chahe server slow ho) ka load kam nahi hota. Little's law: concurrency = throughput × latency → latency 17 ms se 323 ms hui to same 20 users ka throughput 136 se ~43 rps gir gaya (real run). Production-jaisa stress ke liye **arrival-rate** based load (k6 `constant-arrival-rate`, Locust `constant_throughput`/custom shapes) use karo.

**.NET resilience patterns** (jo chaos se validate hote hain): `Microsoft.Extensions.Http.Resilience` (Polly v8 based) — standard pipeline: timeout, retry with jitter, circuit breaker, rate limiter. Retries without backoff + no circuit breaker = retry storm.

## 5. Normal-life example

```analogy
Naye pul pe load test: trucks dheere-dheere badhao     → load/stress test
Fire drill: jaan-boojh ke alarm, exits check            → chaos experiment / game day
"Normal din mein pul 2 cm jhukta hai"                    → steady state hypothesis
Pehle ek lane band karke dekho, poora pul nahi           → small blast radius
Drill ke baad: ek exit door jaam mila → theek kiya       → learnings → fixes
```

Farak: pul ka load test ek baar; software mein har release ke saath load/chaos regression chahiye — system badalta rehta hai.

## 6. Software development example

Fake EMS API (`samples/ems-advanced/reliability/fake_ems_api.py`) — `/api/employees`, `/api/employees/{id}`, aur runtime chaos endpoint `/chaos?error=0.2&latency=300`.

Locust file (`reliability/locustfile.py`):

```python
from locust import HttpUser, between, task
import random

class EmsUser(HttpUser):
    wait_time = between(0.05, 0.2)

    @task(3)
    def list_employees(self):
        self.client.get("/api/employees", name="/api/employees")

    @task(1)
    def get_employee(self):
        self.client.get(f"/api/employees/{random.randint(1, 50)}", name="/api/employees/{id}")
```

`name=` se `/api/employees/17` jaise URLs ek hi row mein group hote hain — Prometheus label cardinality wala hi sabak.

k6 open-model equivalent (concept):

```javascript
export const options = {
  scenarios: { steady: { executor: 'constant-arrival-rate', rate: 150, timeUnit: '1s', duration: '5m', preAllocatedVUs: 50, maxVUs: 500 } },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<300'] },
};
```

AKS chaos (Chaos Mesh via Azure Chaos Studio ya seedha): "ems-prod namespace ka ek random pod 5 minute mein ek baar kill" — PDB + replicas + readiness se users ko farak nahi padna chahiye.

## 7. Architecture diagram

Diagram chaos experiment ka loop aur observability ke saath rishta dikhata hai.

```mermaid
flowchart LR
    HYP["Steady-state hypothesis: errors < 1%, p95 < 300ms"] --> LOAD["Load generator (Locust / k6 / Azure Load Testing)"]
    LOAD --> APP["EMS API (stg / small prod scope)"]
    CHAOS["Fault injection: pod kill, latency, errors, zone down (Chaos Studio / Chaos Mesh)"] --> APP
    APP --> OBS["Prometheus / Grafana / alerts"]
    OBS --> CMP{"Hypothesis held?"}
    CMP -->|"yes"| CONF["Confidence ↑, expand scope"]
    CMP -->|"no"| FIX["Findings → fixes (timeouts, replicas, runbooks)"] --> HYP
    ABORT["Abort conditions (SLO burn)"] -.-> CHAOS
```

## 8. Step-by-step working process

```visual-steps
1. Baseline load test (normal peak) — throughput, p95, errors record
2. Hypothesis likho; abort criteria (error budget burn) tay karo
3. Staging mein fault inject (pod kill / latency / dependency errors) under load
4. Observe: SLIs, alerts fired?, auto-recovery time
5. Findings fix: resilience policies, HPA limits, PDB, runbook
6. Production mein chhota scope game day (team ke saath, announced)
7. CI mein regular load smoke + quarterly game days
```

## 9. Installation and configuration

- Locust: `pip install locust` (free; real run 2.48.0); headless: `--headless -u <users> -r <spawn rate> -t <duration>`.
- k6: grafana.com/docs/k6 (free OSS; Grafana Cloud k6 managed tier).
- Azure Load Testing (paid, virtual user hours) — JMeter/Locust scripts, CI integration, server-side Azure Monitor metrics.
- Azure Chaos Studio (paid per target action-minute) — targets onboard karo, experiment JSON, managed identity permissions.
- Chaos Mesh / LitmusChaos (free, CNCF) — Kubernetes CRDs.
- **Is workspace ka sach:** Locust + fake API real; Chaos Studio/Chaos Mesh/AKS simulated.

## 10. Practical commands and code

Baseline, chaos inject, dobara load, chaos hatao:

```bash
python3 reliability/fake_ems_api.py 8080 &
locust -f reliability/locustfile.py --headless -u 20 -r 10 -t 20s --host http://127.0.0.1:8080 --only-summary
curl -s "http://127.0.0.1:8080/chaos?error=0.2&latency=300"
locust -f reliability/locustfile.py --headless -u 20 -r 10 -t 20s --host http://127.0.0.1:8080 --only-summary
curl -s "http://127.0.0.1:8080/chaos?error=0&latency=0"
```

## 11. Expected output

**Real run** (Locust 2.48.0, fake EMS API, 20 users, 20 seconds each):

```terminal
#! recorded: Locust 2.48.0 against reliability/fake_ems_api.py with chaos injection, academy workspace, 13 Dec 2026
$ curl -s http://127.0.0.1:8080/health/live
{"status": "Healthy"}$ locust -f reliability/locustfile.py --headless -u 20 -r 10 -t 20s --host http://127.0.0.1:8080 --only-summary 2>&1 | grep -E "Type|Aggregated|GET " | head -4
Type     Name                                                                          # reqs      # fails |    Avg     Min     Max    Med |   req/s  failures/s
GET      /api/employees                                                                  2056     0(0.00%) |     17       6    1036     17 |  102.74        0.00
GET      /api/employees/{id}                                                              667     0(0.00%) |     16       6      33     16 |   33.33        0.00
         Aggregated                                                                      2723     0(0.00%) |     17       6    1036     17 |  136.07        0.00
$ curl -s "http://127.0.0.1:8080/chaos?error=0.2&latency=300"
{"error": 0.2, "latency": 300}$ locust -f reliability/locustfile.py --headless -u 20 -r 10 -t 20s --host http://127.0.0.1:8080 --only-summary 2>&1 | grep -E "Type|Aggregated|GET " | head -4
Type     Name                                                                          # reqs      # fails |    Avg     Min     Max    Med |   req/s  failures/s
GET      /api/employees                                                                   645  121(18.76%) |    323     306    1342    320 |   32.32        6.06
GET      /api/employees/{id}                                                              213   49(23.00%) |    321     306    1342    320 |   10.67        2.46
         Aggregated                                                                       858  170(19.81%) |    323     306    1342    320 |   42.99        8.52
$ curl -s "http://127.0.0.1:8080/chaos?error=0&latency=0"
{"error": 0.0, "latency": 0}
```

(`curl` ke JSON output ke baad newline nahi tha, isliye agla `$` usi line pe dikhta hai — recorded output as-is.)

Numbers padho:

- Baseline: **136 req/s, 0% fail, median 17 ms**.
- Chaos (20% errors + 300 ms): failures **19.81%** (injected 20% ke kareeb — sahi), median **320 ms**.
- **Throughput 136 → 43 req/s gira** — server ne kam requests nahi maangi; closed-model ke 20 users slow responses ka wait karte rahe. Asli users ka load nahi girta — wo aur requests (retries!) bhejte. Isliye stress/chaos ke liye arrival-rate model aur client retries ka effect alag se test karo.
- Max 1036–1342 ms outliers dono runs mein — thread scheduling/GC jaisa noise; p99 dekhna zaroori.

## 12. Common errors and solutions

```callout-mistake
Galti: Load test laptop se, production ke against, bina bataye
Kyun: Laptop/network bottleneck (numbers galat) aur prod pe unplanned load = incident.
Solution: Dedicated load generators (Azure Load Testing / cloud VMs), staging ya announced windows, abort criteria.
```

```callout-mistake
Galti: Closed-model test ka "throughput gir gaya to load bhi kam hua" maan liya
Kyun: Asli traffic open model hai — slow server pe queue badhti hai.
Solution: Arrival-rate executors; latency vs throughput dono dekho (real run).
```

```callout-mistake
Galti: Chaos experiment bina monitoring/abort ke production mein
Kyun: Blast radius uncontrolled — "experiment" asli outage ban gaya.
Solution: Staging pehle, chhota scope, SLO-based abort, team present, announced game day.
```

## 13. Industry-level usage

- Netflix (Chaos Monkey), Microsoft (Azure Chaos Studio), banks — regular game days aur continuous chaos.
- Load tests CI/CD mein (performance regression gates — p95 threshold).
- Peak events (sale, payroll, tax season) se pehle capacity tests mandatory.
- Resilience patterns (.NET `Microsoft.Extensions.Http.Resilience`) chaos se validate.

## 14. Best practices

- Hypothesis-driven, measurable, small blast radius, abort conditions.
- Staging → limited prod; announced game days.
- Open-model load for capacity; closed for user-journey behaviour.
- Observability pehle (warna experiment se kuch seekh nahi milega).
- Findings ko backlog mein track; repeat experiments (regression).
- Retries with backoff + jitter + circuit breakers; timeouts har outbound call pe.

## 15. Beginner interview questions

### Q1. Load test aur stress test mein farak?
Load test expected peak pe behaviour; stress test tootne ka point dhoondhta hai.

### Q2. Chaos engineering kya hai?
Controlled failures inject karke system ki resilience ka evidence-based test.

### Q3. Steady state hypothesis kya hai?
Normal behaviour ka measurable definition (error rate, latency) jo failure ke dauraan bhi bana rehna chahiye.

### Q4. Azure ka managed chaos tool?
Azure Chaos Studio.

## 16. Advanced interview questions

### Q1. Closed vs open workload model — results par asar?
Closed: fixed users, server slow → throughput girta hai (self-throttling), latency underestimates real queueing. Open: arrival rate fixed, server slow → queue/latency badhti hai, real-world jaisa — capacity planning ke liye sahi.

### Q2. Retry storm kya hai aur kaise rokte ho?
Dependency slow/fail → har client retries → load multiply → dependency aur dabti hai. Exponential backoff + jitter, retry budgets, circuit breakers, timeouts, idempotency.

### Q3. Production chaos ka business case kaise banaoge?
Incidents ki cost/MTTR history, unknown failure modes ke examples, controlled blast radius + SLO-based abort, staged maturity (staging → game days → continuous).

## 17. Hands-on assignment

- [ ] Section 10 ka experiment chalao; error 0.5 aur latency 1000 pe dobara — numbers note karo.
- [ ] Wahi test k6 `constant-arrival-rate` se likho aur closed vs open compare karo.
- [ ] ASP.NET Core HttpClient pe `AddStandardResilienceHandler()` lagao aur fake API ke errors ke against behaviour dekho.
- [ ] Ek game day plan likho: hypothesis, scope, abort criteria, roles.

## 18. Revision notes

- Load (capacity) + chaos (resilience); steady-state hypothesis, small blast radius, abort criteria.
- Tools: Locust (real 2.48.0), k6 v2.4.0, Azure Load Testing, Azure Chaos Studio, Chaos Mesh.
- Real: baseline 136 rps/0% → chaos 43 rps/19.8% fail, median 17 → 320 ms.
- Closed model throughput girta hai (Little's law); capacity ke liye open model.
- .NET resilience: timeouts, retries with jitter, circuit breaker.
