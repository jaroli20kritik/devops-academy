---
slug: probes-resources-and-autoscaling
title: Probes, resource requests/limits, QoS aur HorizontalPodAutoscaler
module: kubernetes-helm
difficulty: intermediate
order: 2
estimatedMinutes: 60
prerequisites: [configmaps-and-secrets]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/
  - https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
  - https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/
  - https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/
  - https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks
lastVerified: 2026-12-12
---

## 1. What is it?

Teen cheezein jo EMS ko production-ready banati hain:

**Probes** — kubelet container ki health check karta hai:

- **startupProbe** — "app start ho gayi?" Jab tak pass na ho, liveness/readiness rukte hain. Slow-start apps (EF Core warm-up, cache load) ke liye.
- **livenessProbe** — "app zinda hai ya hang?" Fail → kubelet container **restart** karta hai.
- **readinessProbe** — "app traffic lene ko taiyaar?" Fail → pod Service endpoints se **hat jaata hai** (restart nahi).

**Resources:**

- **requests** — scheduler ke liye guarantee: "is container ko kam se kam itna CPU/memory chahiye". Node selection isi se hoti hai.
- **limits** — upper cap. Memory limit cross → container **OOMKilled**. CPU limit cross → **throttling** (process slow, kill nahi).

**HorizontalPodAutoscaler (HPA)** — metrics (CPU, memory, custom) dekh ke Deployment ke replicas automatically badhata/ghatata hai. `metrics-server` chahiye (AKS mein default installed).

## 2. Why do we need it?

- Bina readiness probe: rolling update mein naya pod (abhi DB connection bana raha) traffic le leta hai → users ko 500 errors.
- Bina liveness probe: deadlock mein phansi app "Running" dikhti hai lekin kuch serve nahi karti.
- Bina requests: scheduler ek node pe 20 pods thoons deta hai → sab slow, node pressure, evictions.
- Bina memory limit: ek leaky pod poore node ki memory kha jaata hai, doosre apps mar jaate hain.
- Salary day pe traffic spike — manual scaling 2 AM pe kaun karega?

## 3. What problem does it solve?

1. **Safe traffic routing** — readiness se sirf healthy pods ko requests.
2. **Automatic recovery** — liveness se hung containers restart.
3. **Slow-start protection** — startup probe ki wajah se liveness jaldi kill nahi karta.
4. **Predictable scheduling** — requests se fair placement.
5. **Noisy-neighbour isolation** — memory limits.
6. **Elastic capacity** — HPA load ke hisaab se replicas.

## 4. Simple Hinglish explanation

**Probe types:** `httpGet` (path + port, 200–399 = success), `tcpSocket`, `exec` (command exit 0), `grpc`. Settings: `periodSeconds`, `timeoutSeconds` (default 1s!), `failureThreshold`, `initialDelaySeconds`.

**Golden rule:** liveness **sirf process ki apni health** check kare — DB ko nahi. Agar liveness DB check karti hai aur Azure SQL 2 minute slow hua, to Kubernetes **saare** EMS pods restart kar dega — chhoti problem badi outage ban jaayegi. DB/dependency check **readiness** mein rakho (dependency down → pod traffic se hat jaaye, restart na ho).

ASP.NET Core mein tags se do endpoints:

- `/health/live` — koi dependency check nahi, sirf "process respond kar raha hai".
- `/health/ready` — DB (`AddDbContextCheck` / SQL check) + zaroori dependencies.

**Startup probe maths:** `periodSeconds: 5`, `failureThreshold: 24` → app ko start hone ke liye 5 × 24 = 120 seconds milte hain. Uske baad liveness lag jaati hai.

**CPU units:** `1` = 1 vCPU core, `250m` = 0.25 core (millicores). **Memory:** `256Mi` (mebibytes, 2^20) — `M` (10^6) se alag; hamesha `Mi`/`Gi` use karo.

**QoS classes** (Kubernetes khud assign karta hai):

- **Guaranteed** — har container mein requests = limits (CPU aur memory dono).
- **Burstable** — kuch requests set, limits alag ya missing (EMS yahi hai).
- **BestEffort** — kuch set nahi; node pressure mein sabse pehle evict.

**CPU limit lagaun ya nahi?** Bahut teams CPU **limit nahi** lagati (sirf request) kyunki CFS throttling se latency spikes aate hain, aur CPU compressible resource hai (memory jaisa kill nahi). Memory limit hamesha lagao. EMS manifest mein yahi decision hai — checkov `CKV_K8S_11` ko annotation se reason ke saath skip kiya hai. Ye ek **trade-off** hai, universal rule nahi: multi-tenant clusters ya strict billing mein CPU limits / LimitRange policies common hain.

**.NET aur limits:** .NET runtime container ki memory limit (cgroup) detect karta hai aur GC heap ko usse adjust karta hai; CPU limit/request se `Environment.ProcessorCount` bhi influence hota hai. Isliye limits realistic rakho — bahut kam memory limit = baar-baar GC + OOMKilled.

**HPA formula** (docs): `desiredReplicas = ceil(currentReplicas × currentMetric / targetMetric)`. 2 pods 140% CPU utilization pe (target 70%) → ceil(2 × 140/70) = 4. Utilization **requests** ke percentage mein hoti hai — requests nahi to HPA CPU % calculate hi nahi kar sakta. Scale-down default 5 minute stabilization window ke saath dheere hota hai (flapping se bachne ke liye). Kubernetes 1.37 mein HPA ka scale-to-zero support beta (default enabled) hua hai — lekin EMS jaise user-facing API ke liye min 2 hi rakho.

## 5. Normal-life example

```analogy
Doctor ka check: "naya employee kaam shuru kar sakta hai?" → startupProbe
"Banda behosh to nahi?" (behosh → ambulance)              → livenessProbe → restart
"Abhi lunch pe hai, counter pe mat bhejo"                  → readinessProbe → traffic off
Office mein reserved desk                                   → resource request
"Isse zyada bijli use ki to fuse udd jaayega"               → memory limit (OOMKilled)
"Fan ki speed limited" (chalta hai, dheere)                 → CPU limit (throttling)
Rush hour mein extra counters khulna                        → HPA
```

Farak: insaan ko lunch ke baad wapas bulana padta hai; readiness pass hote hi pod khud wapas traffic lene lagta hai.

## 6. Software development example

ASP.NET Core health checks (EMS.Api `Program.cs`):

```csharp
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddDbContextCheck<EmsDbContext>("emsdb", tags: ["ready"]);   // Microsoft.Extensions.Diagnostics.HealthChecks.EntityFrameworkCore

var app = builder.Build();
app.MapHealthChecks("/health/live",  new() { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new() { Predicate = r => r.Tags.Contains("ready") });
```

(Azure module ke Container Apps mein ek hi `/health` tha; Kubernetes ke liye live/ready alag karna best practice hai.)

Deployment ke probes + resources (`k8s/base/deployment.yaml`):

```yaml
resources:
  requests: { cpu: 250m, memory: 256Mi }
  limits:   { memory: 512Mi }            # CPU limit jaan-boojh ke nahi
startupProbe:
  httpGet: { path: /health/live, port: http }
  periodSeconds: 5
  failureThreshold: 24                   # 120s tak start hone do
livenessProbe:
  httpGet: { path: /health/live, port: http }
  periodSeconds: 20
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /health/ready, port: http }
  periodSeconds: 10
  failureThreshold: 3
```

HPA (`k8s/base/hpa.yaml`): min 2, max 6, CPU target 70%, scale-down stabilization 300s.

## 7. Architecture diagram

Diagram probes ke results aur HPA ke control loop ko dikhata hai — kaun kis cheez pe action leta hai.

```mermaid
flowchart TB
    KL["kubelet"] -->|"startupProbe /health/live"| C["Container ems-api"]
    KL -->|"livenessProbe fail ×3"| R["Container restart"]
    KL -->|"readinessProbe fail"| EP["EndpointSlice se remove (traffic off)"]
    MS["metrics-server (CPU usage)"] --> HPA["HPA: target 70% of requests"]
    HPA -->|"ceil(n × current/target)"| D["Deployment replicas 2..6"]
    D --> C
    SCH["Scheduler"] -->|"requests: 250m / 256Mi"| N["Node allocatable"]
```

## 8. Step-by-step working process

```visual-steps
1. Pod schedule: scheduler requests ko node ke free allocatable se compare karta hai
2. Container start → startupProbe har 5s; pass hone tak liveness/readiness off
3. Startup pass → readiness har 10s; pass → EndpointSlice mein add → traffic
4. Liveness har 20s; 3 baar fail → kubelet container restart (RESTARTS count badhta hai)
5. Memory usage limit cross → kernel OOM killer → status OOMKilled → restart
6. metrics-server har ~15s CPU report karta hai → HPA formula se desired replicas
7. Load kam → 300s stabilization ke baad dheere scale down
```

## 9. Installation and configuration

- **metrics-server**: AKS mein pre-installed. kind mein install karna padta hai (official manifest, aur kind ke liye `--kubelet-insecure-tls` arg — sirf local). Docker Desktop mein bhi manually.
- `kubectl top pods` / `kubectl top nodes` metrics-server se kaam karte hain.
- Right-sizing: pehle requests guess karo, phir Prometheus/Grafana (agla module) ya AKS Container Insights se actual usage dekh ke adjust. Vertical Pod Autoscaler (VPA) recommendation mode mein suggestions deta hai (AKS add-on available).
- Node capacity samjho: node ki total capacity se system reserved ghata ke **allocatable** milta hai — `kubectl describe node` mein dono dikhte hain.

## 10. Practical commands and code

Pehle do commands repo ke `node_fit.py` script se scheduler jaisa calculation karti hain (node pe kitne EMS pods fit honge); baaki cluster pe resources aur HPA observe karti hain.

```bash
python3 scripts/node_fit.py 1900 5500 250 256
python3 scripts/node_fit.py 1900 5500 250 256 700 1200
kubectl apply -f k8s/base/hpa.yaml
kubectl top pods -n ems-stg
kubectl get hpa ems-api -n ems-stg -w
kubectl describe pod -l app.kubernetes.io/name=ems-api -n ems-stg | grep -A3 "Last State"
```

## 11. Expected output

`node_fit.py` ka **real run** — 1900m CPU / 5500Mi allocatable wale node pe (example numbers), EMS pod 250m/256Mi request ke saath:

```terminal
#! recorded: python3 scripts/node_fit.py (samples/ems-kubernetes, academy workspace), 12 Dec 2026
$ python3 scripts/node_fit.py 1900 5500 250 256
free: cpu=1900m mem=5500Mi
cpu ke hisaab se: 7 pods, memory ke hisaab se: 21 pods
fit honge: 7 pods (bottleneck: CPU)
$ python3 scripts/node_fit.py 1900 5500 250 256 700 1200
free: cpu=1200m mem=4300Mi
cpu ke hisaab se: 4 pods, memory ke hisaab se: 16 pods
fit honge: 4 pods (bottleneck: CPU)
```

Seekh: scheduler **requests** se fit decide karta hai, actual usage se nahi. Requests bahut zyada = nodes khaali padi rehti hain (paisa waste); bahut kam = overcommit aur pressure.

Cluster outputs **simulated** hain:

```terminal
$ kubectl get hpa ems-api -n ems-stg -w
NAME      REFERENCE            TARGETS        MINPODS   MAXPODS   REPLICAS   AGE
ems-api   Deployment/ems-api   cpu: 32%/70%   2         6         2          5m
ems-api   Deployment/ems-api   cpu: 141%/70%  2         6         2          6m
ems-api   Deployment/ems-api   cpu: 141%/70%  2         6         5          6m
ems-api   Deployment/ems-api   cpu: 58%/70%   2         6         5          7m
$ kubectl describe pod -l app.kubernetes.io/name=ems-api -n ems-stg | grep -A3 "Last State"
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
      Started:      Sat, 12 Dec 2026 10:41:07 +0000
```

2 → 5 replicas formula se: ceil(2 × 141/70) = ceil(4.03) = 5 (max 6 ke andar). HPA 10% default tolerance bhi lagata hai — ratio 0.9–1.1 ke beech ho to scale nahi karta. Simulated numbers illustrative hain; real cluster mein metrics har cycle thode alag honge. Exit code 137 = 128 + 9 (SIGKILL) — OOM ka classic sign.

## 12. Common errors and solutions

```callout-mistake
Galti: Liveness probe mein database check
Kyun: DB slow → saare pods ek saath restart → cascading outage.
Solution: Liveness = sirf self; DB check readiness mein (`/health/ready`).
```

```callout-mistake
Error: HPA TARGETS mein "<unknown>/70%"
Kyun: metrics-server install nahi, ya container pe CPU request set nahi.
Solution: metrics-server install/check karo (`kubectl top pods`), aur requests define karo.
```

```callout-mistake
Error: "Warning  Unhealthy  Liveness probe failed: Get \"http://10.244.1.17:8080/health/live\": context deadline exceeded"
Kyun: timeoutSeconds default 1s; app startup ya GC pause mein slow — ya startupProbe nahi tha aur liveness jaldi lag gayi.
Solution: startupProbe add karo, timeoutSeconds 2–5s, aur endpoint ko halka rakho.
```

```callout-mistake
Error: Pod "Pending" — "0/3 nodes are available: 3 Insufficient cpu"
Kyun: Requests kisi node ke free allocatable mein fit nahi.
Solution: Requests realistic karo, node pool scale karo (cluster autoscaler), ya bade VM size.
```

## 13. Industry-level usage

- Har production Deployment pe readiness + liveness (aur slow apps pe startup) — admission policies (Kyverno/Gatekeeper/Azure Policy) enforce karti hain.
- Requests right-sizing FinOps ka bada hissa — over-requested clusters mein 50%+ capacity idle rehna common.
- HPA + Cluster Autoscaler (AKS node pool autoscale / Node Auto Provisioning) saath mein: pods badhe → nodes badhe.
- Event-driven scaling ke liye KEDA (AKS add-on) — Service Bus queue length pe scale.

## 14. Best practices

- Liveness halka aur dependency-free; readiness dependency-aware.
- Startup probe slow apps ke liye, bade initialDelaySeconds ke bajaye.
- Memory request + limit hamesha; CPU request hamesha, CPU limit conscious decision.
- `Mi`/`Gi` units; .NET ke liye realistic memory limit.
- HPA min ≥ 2 user-facing services ke liye, PDB ke saath.
- Actual usage metrics se requests tune karo, guess se nahi.

## 15. Beginner interview questions

### Q1. Liveness aur readiness probe mein farak?
Liveness fail → container restart; readiness fail → pod traffic (endpoints) se hat-ta hai, restart nahi.

### Q2. Resource request kya karta hai?
Scheduler ke liye guaranteed minimum; node selection isi pe hoti hai.

### Q3. Memory limit cross karne pe kya hota hai?
Container OOMKilled hota hai (exit code 137) aur restart policy ke hisaab se restart.

### Q4. HPA ko kya chahiye kaam karne ke liye?
Metrics source (metrics-server) aur CPU % ke liye containers pe CPU requests.

## 16. Advanced interview questions

### Q1. CPU limits lagane ke pros/cons?
Pro: noisy neighbours control, predictable billing/multi-tenancy. Con: CFS throttling se latency spikes even jab node pe idle CPU ho. Common pattern: requests always, CPU limits sirf jahan zaroorat.

### Q2. QoS classes eviction ko kaise affect karti hain?
Node memory pressure mein kubelet pehle BestEffort, phir requests se zyada use karne wale Burstable, aur last mein Guaranteed pods evict karta hai.

### Q3. startupProbe kab chahiye aur initialDelaySeconds se better kyun?
Variable startup time wale apps ke liye — startupProbe tab tak wait karta hai jab tak app ready na ho (max failureThreshold × period), phir turant liveness enable; fixed initialDelay ya to bahut lamba (slow detection) ya bahut chhota (kill loop) hota hai.

## 17. Hands-on assignment

- [ ] EMS API mein `/health/live` aur `/health/ready` tags ke saath implement karo.
- [ ] Readiness ko jaan-boojh ke fail karao (DB band) aur dekho pod Running rehta hai par endpoints se hat jaata hai.
- [ ] `node_fit.py` se apne AKS node size (jaise 4 vCPU/16 GiB, allocatable docs se) ke liye EMS pods count nikaalo.
- [ ] Ek load test (hey/k6) chala ke HPA scale-up dekho aur scale-down mein lagne wala time note karo.

## 18. Revision notes

- startup → liveness (restart) → readiness (traffic); liveness mein DB nahi.
- Requests = scheduling guarantee; limits = cap (memory → OOMKilled 137, CPU → throttle).
- QoS: Guaranteed / Burstable / BestEffort; eviction order ulta.
- CPU limit trade-off; memory limit hamesha.
- HPA = ceil(n × current/target), utilization requests ke % mein; metrics-server chahiye.
- Scheduler requests dekhta hai, usage nahi (`node_fit.py`).
