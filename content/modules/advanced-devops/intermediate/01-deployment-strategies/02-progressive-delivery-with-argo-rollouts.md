---
slug: progressive-delivery-with-argo-rollouts
title: Progressive delivery — Argo Rollouts canary, Prometheus analysis aur automatic rollback
module: advanced-devops
difficulty: intermediate
order: 2
estimatedMinutes: 60
prerequisites: [blue-green-canary-and-feature-flags, kube-prometheus-stack-on-aks]
projectStep: null
officialDocs:
  - https://argo-rollouts.readthedocs.io/en/stable/
  - https://argo-rollouts.readthedocs.io/en/stable/features/canary/
  - https://argo-rollouts.readthedocs.io/en/stable/features/analysis/
  - https://argo-rollouts.readthedocs.io/en/stable/analysis/prometheus/
  - https://rollouts-plugin-trafficrouter-gatewayapi.readthedocs.io/
lastVerified: 2026-12-13
---

## 1. What is it?

**Progressive delivery** = canary/blue-green ko **automate** karna: traffic dheere badhao, har step pe metrics se decide karo, problem pe khud rollback. Insaan ko 2 baje graph dekh ke "promote" dabana na pade.

**Argo Rollouts** (Argo project, CNCF graduated; GitHub latest tag **v1.11.0**) Kubernetes controller hai:

- **Rollout** CRD — Deployment ki jagah (same pod template), lekin `strategy.canary` / `strategy.blueGreen` ke saath **steps**: `setWeight`, `pause`, `analysis`.
- **AnalysisTemplate** — metric queries (Prometheus, Datadog, New Relic, web, job) + `successCondition` + `failureLimit`. Fail → rollout **abort**, traffic wapas stable pe, canary scale down.
- **Traffic routing** — Gateway API (plugin), Istio, NGINX, ALB, SMI. EMS: Gateway API plugin `argoproj-labs/gatewayAPI` (Kubernetes module ka HTTPRoute weights badalta hai).
- `kubectl argo rollouts` plugin + dashboard.

Is lesson mein EMS Rollout + AnalysisTemplate, aur ek **real** analysis run: `scripts/canary_analysis.py` (AnalysisTemplate jaisa hi logic) live Prometheus pe — ek route pass, ek fail.

## 2. Why do we need it?

- Manual canary = koi graph dekhna bhool gaya, ya weekend pe 50% pe chhod diya.
- Rollback decision consistent criteria se ho (SLO), mood se nahi.
- Har release pe same safety net — confidence se zyada releases (DORA deployment frequency badhti hai).
- Prometheus + SLO (Prometheus module) ka natural agla step: metrics ko deployment decisions mein use karna.

## 3. What problem does it solve?

1. **Automated promotion** — steps + pauses + analysis.
2. **Automatic rollback** — failureLimit cross → abort.
3. **Traffic precision** — weights Gateway/mesh se, replicas count se nahi.
4. **Repeatability** — strategy YAML Git mein (GitOps ke saath).
5. **Visibility** — rollout status, analysis runs history.

## 4. Simple Hinglish explanation

**EMS canary steps:**

```text
setWeight 10 → pause 5m → analysis (5 measurements, 1/min) → setWeight 50 → pause 10m → analysis → 100%
```

**AnalysisTemplate fields:**

- `interval: 1m`, `count: 5` — 5 baar, har minute measure.
- `successCondition: result[0] >= 0.99` — canary success rate 99%+.
- `failureLimit: 1` — 1 failure tak tolerate; 2nd failure → analysis Failed → rollout abort.
- `provider.prometheus.query` — sirf **canary** ke metrics (label `service="ems-api-canary"` — Prometheus Operator ka `service` label, Prometheus module).

**Important design choices:**

- Query window (`[2m]`) aur interval match karo; bahut chhoti window = noisy, badi = slow detection.
- Low traffic: 10% canary pe kam requests → ek-do errors se ratio uchhlega. Minimum request count condition ya synthetic load.
- Absolute (99%) ya relative (canary error rate ≤ stable × 1.2) criteria — relative zyada robust jab stable khud thoda noisy ho.
- Business metrics bhi: salary calculation failures, payment errors.

**Abort ke baad:** stable version 100% traffic leta rehta hai; Rollout "Degraded" dikhata hai; GitOps mein Git abhi bhi naya image bolta hai — isliye revert commit (ya next fix) karo, warna Argo CD aur Rollouts ke beech confusion.

## 5. Normal-life example

```analogy
Naya bus route pehle 10% buses pe, har stop pe conductor report deta hai → setWeight 10 + analysis
"Agar 2 baar se zyada complaint to route band"                       → failureLimit
Complaints theek → 50% buses → phir sab                               → steps
Route band → sab buses purane route pe turant                          → automatic rollback
Depot ka register (kya hua, kab)                                       → AnalysisRun history
```

Farak: bus depot complaints ka wait karta hai; Argo Rollouts har minute metrics padhta hai aur khud decide karta hai.

## 6. Software development example

EMS Rollout (`samples/ems-advanced/rollouts/rollout.yaml`, short):

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: { name: ems-api, namespace: ems-prod }
spec:
  replicas: 4
  selector: { matchLabels: { app.kubernetes.io/name: ems-api } }
  template: { ... same as Deployment ... }
  strategy:
    canary:
      canaryService: ems-api-canary
      stableService: ems-api
      trafficRouting:
        plugins:
          argoproj-labs/gatewayAPI: { httpRoute: ems-api, namespace: ems-prod }
      steps:
        - setWeight: 10
        - pause: { duration: 5m }
        - analysis: { templates: [{ templateName: ems-success-rate }] }
        - setWeight: 50
        - pause: { duration: 10m }
        - analysis: { templates: [{ templateName: ems-success-rate }] }
```

AnalysisTemplate (`analysistemplate.yaml`):

```yaml
metrics:
  - name: success-rate
    interval: 1m
    count: 5
    failureLimit: 1
    successCondition: result[0] >= 0.99
    provider:
      prometheus:
        address: http://kps-kube-prometheus-stack-prometheus.monitoring:9090
        query: |
          sum(rate(http_server_request_duration_seconds_count{namespace="ems-prod", service="ems-api-canary", http_response_status_code!~"5.."}[2m]))
          /
          sum(rate(http_server_request_duration_seconds_count{namespace="ems-prod", service="ems-api-canary"}[2m]))
```

`scripts/canary_analysis.py` — same logic (N measurements, threshold, failureLimit) Python mein, taaki cluster ke bina real Prometheus pe try ho sake.

## 7. Architecture diagram

Diagram Argo Rollouts ka control loop dikhata hai — weights, analysis aur abort path.

```mermaid
flowchart LR
    GIT["GitOps: new image in Rollout"] --> RO["Argo Rollouts controller"]
    RO -->|"setWeight 10"| GW["HTTPRoute weights (Gateway API plugin)"]
    GW -->|"90%"| ST["ems-api (stable RS)"]
    GW -->|"10%"| CN["ems-api-canary (new RS)"]
    CN --> PROM["Prometheus"]
    RO -->|"AnalysisRun: query every 1m"| PROM
    PROM -->|"success_rate"| DEC{"≥ 0.99? failures ≤ 1?"}
    DEC -->|"yes"| NEXT["setWeight 50 → … → 100% (promote)"]
    DEC -->|"no"| ABORT["Abort: weight 0, canary scale down"]
```

## 8. Step-by-step working process

```visual-steps
1. Argo Rollouts controller + kubectl plugin + Gateway API traffic plugin install
2. Deployment → Rollout (same template); stable + canary Services; HTTPRoute
3. ServiceMonitor dono Services ke liye (service label se metrics alag)
4. AnalysisTemplate: SLO-based query, interval/count/failureLimit
5. GitOps se naya image → canary steps automatic
6. `kubectl argo rollouts get rollout ems-api --watch` se dekho
7. Abort hua → Git revert/fix; success → stable = new
```

## 9. Installation and configuration

- `kubectl create namespace argo-rollouts && kubectl apply -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/install.yaml` (ya Helm chart `argo/argo-rollouts`).
- kubectl plugin: `kubectl-argo-rollouts` binary (GitHub releases).
- Gateway API plugin: controller ConfigMap mein plugin register (rollouts-plugin-trafficrouter-gatewayapi docs).
- Free, open source (Apache 2.0). Alternatives: Flagger (Flux ecosystem), Kargo for promotion.
- Is workspace mein cluster nahi — Rollout objects apply nahi hue; analysis logic real Prometheus pe script se chala.

## 10. Practical commands and code

Live Prometheus (Prometheus module ka demo stack) pe analysis — employees route (healthy) aur salary route (flaky):

```bash
python3 scripts/canary_analysis.py http://127.0.0.1:9090 'sum(rate(http_server_request_duration_seconds_count{http_route="/api/employees",http_response_status_code!~"5.."}[2m])) / sum(rate(http_server_request_duration_seconds_count{http_route="/api/employees"}[2m]))' 0.98 3 15 1
python3 scripts/canary_analysis.py http://127.0.0.1:9090 'sum(rate(http_server_request_duration_seconds_count{http_route="/api/salary/run",http_response_status_code!~"5.."}[2m])) / sum(rate(http_server_request_duration_seconds_count{http_route="/api/salary/run"}[2m]))' 0.98 3 15 1
# Cluster pe:
kubectl argo rollouts get rollout ems-api -n ems-prod --watch
kubectl argo rollouts abort ems-api -n ems-prod
kubectl argo rollouts promote ems-api -n ems-prod
```

## 11. Expected output

Analysis — **real run** (Prometheus 2.45.3 + EMS metrics demo app; demo mein "canary" ki jagah routes compare kiye):

```terminal
#! recorded: scripts/canary_analysis.py against Prometheus 2.45.3 + EMS metrics demo app, academy workspace, 13 Dec 2026
$ python3 scripts/canary_analysis.py http://127.0.0.1:9090 'sum(rate(http_server_request_duration_seconds_count{http_route="/api/employees",http_response_status_code!~"5.."}[2m])) / sum(rate(http_server_request_duration_seconds_count{http_route="/api/employees"}[2m]))' 0.98 3 15 1; echo "exit=$?"
measurement 1/3: success_rate=0.9899 PASS (failures=0)
measurement 2/3: success_rate=0.9896 PASS (failures=0)
measurement 3/3: success_rate=0.9911 PASS (failures=0)
ANALYSIS SUCCESSFUL -> agla step (weight badhao)
exit=0
$ python3 scripts/canary_analysis.py http://127.0.0.1:9090 'sum(rate(http_server_request_duration_seconds_count{http_route="/api/salary/run",http_response_status_code!~"5.."}[2m])) / sum(rate(http_server_request_duration_seconds_count{http_route="/api/salary/run"}[2m]))' 0.98 3 15 1; echo "exit=$?"
measurement 1/3: success_rate=0.8656 FAIL (failures=1)
measurement 2/3: success_rate=0.8615 FAIL (failures=2)
ANALYSIS FAILED -> rollout abort, traffic wapas stable pe
exit=1
```

Dhyan do: failure wala analysis **teesra measurement nahi lega** — `failureLimit: 1` cross hote hi (2nd failure) abort. Ye exactly Argo Rollouts ka behaviour hai: jitni jaldi bura signal, utni jaldi rollback. Threshold 0.98 yahan isliye kyunki demo app ka healthy route bhi ~1% errors deta hai; EMS prod template mein 0.99.

Rollout status — **simulated** (cluster nahi tha):

```terminal
$ kubectl argo rollouts get rollout ems-api -n ems-prod
Name:            ems-api
Namespace:       ems-prod
Status:          ✖ Degraded
Message:         RolloutAborted: Rollout aborted update to revision 7: Metric "success-rate" assessed Failed due to failed (2) > failureLimit (1)
Strategy:        Canary
  Step:          2/6
  SetWeight:     0
  ActualWeight:  0
Images:          emsacr.azurecr.io/ems-api:1.5.0 (stable)
```

## 12. Common errors and solutions

```callout-mistake
Error: AnalysisRun "Error" — "reflect: slice index out of range" / result empty
Kyun: Query ne koi series return nahi ki (canary ko abhi traffic nahi mila, label galat) aur `result[0]` fail.
Solution: Query pehle Prometheus mein test karo; `initialDelay`, minimum traffic, aur empty result ka handling (`or vector(1)` sochke).
```

```callout-mistake
Galti: Analysis combined metrics pe (stable + canary)
Kyun: 10% canary errors 90% stable mein ghul gaye — analysis hamesha pass.
Solution: Canary-only selector (service/revision label).
```

```callout-mistake
Galti: Abort ke baad Git mein naya image hi chhod diya
Kyun: Argo CD/Rollouts dobara try kar sakte hain, aur "Git = prod" tootta hai.
Solution: Revert commit ya fixed version; post-abort runbook.
```

**Script aur asli controller mein farak:** `canary_analysis.py` sirf decision logic dikhata hai. Asli Argo Rollouts saath mein traffic weights badalta hai, canary ReplicaSet scale karta hai, AnalysisRun objects ka history rakhta hai, `inconclusive` results handle karta hai (jab condition na pass na fail), aur abort ke baad stable ReplicaSet ko poora traffic deta hai. Production mein inn sab cheezon ko ek baar staging cluster pe jaan-boojh ke kharab image deploy karke test karo — tabhi bharosa hota hai ki asli incident mein rollback khud ho jaayega. Ye "game day" practice reliability chapter ke chaos engineering lesson se judi hai.

## 13. Industry-level usage

- Argo Rollouts/Flagger Kubernetes progressive delivery ke standard tools.
- SLO-based analysis (error rate, latency, business KPIs) + baseline comparison.
- Multi-region: region-by-region rollouts with analysis (rings).
- Combined with feature flags: code canary + feature gradual release.

## 14. Best practices

- Canary-only metrics, SLO-aligned thresholds.
- failureLimit chhota, interval/window balanced.
- Low-traffic guards; business metrics include.
- Abort runbook + Git revert.
- Steps/analysis YAML Git mein, reviewed.
- Pehle staging mein rollout strategy test (bad image jaan-boojh ke).

## 15. Beginner interview questions

### Q1. Progressive delivery kya hai?
Gradual traffic shift + automated metric-based promotion/rollback.

### Q2. Argo Rollouts ka Rollout CRD Deployment se kaise alag?
Same pod template, lekin canary/blue-green steps, traffic routing aur analysis support.

### Q3. AnalysisTemplate ka failureLimit kya karta hai?
Itni failures tak tolerate; usse zyada pe analysis fail aur rollout abort.

### Q4. Canary traffic split kaun karta hai?
Traffic router — Gateway API, Istio, NGINX jaise providers (Rollouts unke weights badalta hai).

## 16. Advanced interview questions

### Q1. Absolute vs relative canary criteria?
Absolute: fixed threshold (≥99% success). Relative: canary vs stable comparison (canary errors ≤ stable × factor) — environment noise pe robust; Kayenta-style statistical comparison aur bhi advanced.

### Q2. Rollouts aur Argo CD saath kaise kaam karte hain?
Argo CD Rollout object sync karta hai; Rollouts controller steps execute karta hai; Argo CD health check Rollout status padhta hai; abort pe Git revert se dono consistent.

### Q3. Database-changing release ko canary kaise karoge?
Schema expand pehle (backward compatible), phir app canary (dono versions same schema pe), contract baad mein — warna rollback impossible.

## 17. Hands-on assignment

- [ ] Prometheus module ka demo stack chala ke `canary_analysis.py` se dono routes analyze karo.
- [ ] Threshold aur failureLimit badal ke decisions kaise badalte hain note karo.
- [ ] kind pe Argo Rollouts install karke ek bad image (jo 500 de) ke saath abort dekho.
- [ ] EMS ke liye ek relative (canary vs stable) analysis query likho.

## 18. Revision notes

- Argo Rollouts v1.11.0: Rollout (steps: setWeight/pause/analysis), AnalysisTemplate, traffic plugins.
- EMS: 10% → analysis → 50% → analysis → 100%; Gateway API plugin.
- Analysis: interval, count, successCondition, failureLimit; canary-only query.
- Real: employees route 3/3 PASS; salary route 2 FAIL → abort (3rd measurement nahi).
- Abort ke baad Git revert; low-traffic guards.
