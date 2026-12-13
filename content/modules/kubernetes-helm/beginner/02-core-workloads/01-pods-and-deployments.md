---
slug: pods-and-deployments
title: Pods, ReplicaSets aur Deployments — labels, rolling update aur rollback
module: kubernetes-helm
difficulty: beginner
order: 1
estimatedMinutes: 55
prerequisites: [local-cluster-and-kubectl]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/workloads/pods/
  - https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
  - https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
  - https://kubernetes.io/docs/concepts/overview/working-with-objects/common-labels/
lastVerified: 2026-12-12
---

## 1. What is it?

Kubernetes mein tum containers ko seedha nahi chalate — tum **objects** banate ho. Teen sabse basic workload objects:

- **Pod** — Kubernetes ki sabse chhoti deployable unit. Ek pod mein ek (ya kabhi-kabhi zyada) containers hote hain jo **same network namespace** (same IP, `localhost` share) aur volumes share karte hain. Pod ki apni IP hoti hai, lekin pod **temporary** hai — mara to wapas nahi aata, naya pod (nayi IP ke saath) banta hai.
- **ReplicaSet** — ensure karta hai ki ek label selector se match karne wale **N pods** hamesha chalein.
- **Deployment** — ReplicaSets ko manage karta hai aur **rolling updates** aur **rollback** deta hai. Stateless apps (EMS API jaisi) ke liye tum almost hamesha Deployment hi likhoge.

Rishta: **Deployment → ReplicaSet (har version ka ek) → Pods**. Tum sirf Deployment likhte ho; baaki controllers banate hain.

**Labels** in sab ko jodte hain — `key: value` tags (jaise `app.kubernetes.io/name: ems-api`). Deployment ka `selector` labels se apne pods pehchanta hai, aur Service bhi labels se hi pods dhoondti hai.

## 2. Why do we need it?

- Container ko akele chalao to crash pe koi restart nahi karta (Docker `--restart` sirf usi machine pe).
- Naya EMS version deploy karte waqt "sab band karo, naye start karo" = downtime; users ko 502 errors.
- Kharab version gaya to wapas purane pe jaana fast hona chahiye — 2 AM pe naya pipeline run ka intezaar nahi.
- 3 replicas chahiye taaki ek pod/node marne pe bhi EMS chale.

Deployment ye sab declaratively deta hai: replicas, self-healing, rolling update, revision history, rollback.

## 3. What problem does it solve?

1. **Replica management** — "hamesha 3" guarantee (ReplicaSet).
2. **Zero-downtime updates** — `maxSurge` / `maxUnavailable` se control kitne naye/purane pods ek saath.
3. **Rollback** — purane ReplicaSets `revisionHistoryLimit` tak rakhe jaate hain; `kubectl rollout undo` ek command.
4. **Grouping** — labels se kisi bhi set of pods ko select karna (logs, Services, policies).
5. **Pause/resume** — kai changes ek saath karke ek hi rollout.

## 4. Simple Hinglish explanation

**Pod spec ke important hisse:**

- `containers[].image` — kaunsi image (tag ya better, digest).
- `containers[].ports` — documentation + named port (`name: http`) jo probes/Services use karte hain.
- `env` / `envFrom` — configuration (agle lessons).
- `resources` — requests/limits (agle chapter mein detail).

**Deployment spec:**

- `replicas` — kitne pods.
- `selector.matchLabels` — kaunse pods "mere" hain. **Immutable** — ek baar bana to badal nahi sakte (Deployment delete-recreate karna padta hai). Isliye selector labels stable rakho, version label selector mein kabhi mat daalo.
- `template` — pod ka blueprint; iske labels selector se match **hone hi chahiye**, warna API server reject karta hai.
- `strategy` — `RollingUpdate` (default) ya `Recreate` (pehle sab band, phir naye — DB migrations jahan dono versions saath nahi chal sakte).

**Rolling update kaise chalta hai:** jab tum image tag badalte ho, template badalta hai → Deployment controller **naya ReplicaSet** banata hai aur dheere-dheere usko scale up, purane ko scale down karta hai. `maxSurge: 1, maxUnavailable: 0` ka matlab: ek extra naya pod banao, wo **Ready** ho jaaye tab ek purana hatao — capacity kabhi kam nahi hoti. Percentages mein: maxSurge **round up**, maxUnavailable **round down** hota hai (Kubernetes docs). Isko verify karne ke liye `samples/ems-kubernetes/scripts/rollout_math.py` hai (section 11 mein real run).

**Recommended labels** (`app.kubernetes.io/name`, `instance`, `version`, `component`, `part-of`, `managed-by`) — tools (Helm, dashboards, Prometheus) inhe samajhte hain.

## 5. Normal-life example

```analogy
Ek bus seat (passenger baith/utar sakta hai)        → Pod (temporary)
"Is route pe hamesha 3 buses" ka rule                → ReplicaSet
Depot manager jo nayi buses laata, purani hatata     → Deployment
Nayi bus aayi aur chal padi, tab purani depot gayi   → Rolling update (maxUnavailable 0)
Nayi bus kharab nikli → purani wapas route pe        → kubectl rollout undo
Bus pe route number sticker                          → label
```

Farak: bus ka number plate permanent hota hai; pod ka naam aur IP har baar naya hota hai — isliye kabhi pod IP pe depend mat karo, Service use karo.

## 6. Software development example

EMS Deployment ka core (poora file `samples/ems-kubernetes/k8s/base/deployment.yaml`):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ems-api
  namespace: ems-stg
  labels:
    app.kubernetes.io/name: ems-api
    app.kubernetes.io/part-of: ems
    app.kubernetes.io/version: "1.4.0"
spec:
  replicas: 2
  revisionHistoryLimit: 5
  selector:
    matchLabels:
      app.kubernetes.io/name: ems-api        # stable, version nahi
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0                      # zero-downtime
  template:
    metadata:
      labels:
        app.kubernetes.io/name: ems-api      # selector se match
        app.kubernetes.io/part-of: ems
    spec:
      containers:
        - name: api
          image: emsacr.azurecr.io/ems-api:1.4.0@sha256:...
          ports:
            - name: http
              containerPort: 8080
```

ASP.NET Core side: .NET 8+ container images default port **8080** pe sunti hain (`ASPNETCORE_HTTP_PORTS=8080`) aur non-root `app` user (UID 1654) available hai — isliye `containerPort: 8080` aur aage securityContext mein `runAsUser: 1654`.

Graceful shutdown: rolling update mein Kubernetes purane pod ko **SIGTERM** bhejta hai, phir `terminationGracePeriodSeconds` (default 30s) baad SIGKILL. ASP.NET Core host SIGTERM pe in-flight requests complete karta hai (`HostOptions.ShutdownTimeout`) — Linux module ka signals lesson yahan kaam aata hai.

## 7. Architecture diagram

```mermaid
flowchart TB
    D["Deployment ems-api (replicas: 2, image 1.4.0 → 1.5.0)"] --> RS1["ReplicaSet ems-api-6d9f (1.4.0) scale 2 → 0"]
    D --> RS2["ReplicaSet ems-api-7b4c (1.5.0) scale 0 → 2"]
    RS1 --> P1["Pod (1.4.0)"]
    RS1 --> P2["Pod (1.4.0)"]
    RS2 --> P3["Pod (1.5.0) — Ready ke baad purana hatega"]
    RS2 --> P4["Pod (1.5.0)"]
    SVC["Service (selector: app.kubernetes.io/name=ems-api)"] -.->|"sirf Ready pods"| P1
    SVC -.-> P2
    SVC -.-> P3
    SVC -.-> P4
```

Rollout ke dauraan Service dono versions ke **Ready** pods ko traffic deti hai — isliye API backward-compatible rakho.

## 8. Step-by-step working process

```visual-steps
1. Deployment YAML apply karo → ReplicaSet → 2 pods (1.4.0)
2. Image tag 1.5.0 karo (YAML mein, Git commit, apply) → template hash badla
3. Controller naya ReplicaSet banata hai, 1 pod (maxSurge 1) — total 3
4. Naya pod readiness probe pass karta hai → purane RS ka 1 pod SIGTERM → total 2 (1 naya, 1 purana)
5. Repeat jab tak naya RS = 2, purana RS = 0 (purana RS history ke liye rehta hai)
6. `kubectl rollout status` success batata hai; problem ho to `progressDeadlineSeconds` (default 600s) ke baad Progressing=False
7. Bug mila → `kubectl rollout undo deployment/ems-api` → purana RS wapas scale up
8. Fix ke baad Git mein bhi wahi state laao (rollback sirf cluster mein hua tha!)
```

## 9. Installation and configuration

Naya kuch install nahi — pichle lesson ka local cluster aur kubectl kaafi hai. Useful config:

- `revisionHistoryLimit` (default 10) — kitne purane ReplicaSets rakhne; 3–5 kaafi.
- `progressDeadlineSeconds` (default 600) — itne seconds mein progress na ho to rollout "failed" mark; CI mein `kubectl rollout status --timeout` ke saath use.
- `minReadySeconds` — naya pod kitni der Ready rahe tab available maana jaaye (flapping apps ke liye).
- Change reason record karne ke liye: `kubectl annotate deployment/ems-api kubernetes.io/change-cause="image 1.5.0"` — `rollout history` mein dikhega (purana `--record` flag deprecated hai).

## 10. Practical commands and code

Neeche ke commands ek Deployment ko apply karke uska rollout dekhte, history padhte aur rollback karte hain. Aakhri do lines repo ka script hain jo bina cluster ke rolling update ka maths verify karta hai.

```bash
kubectl apply -f deployment.yaml
kubectl get deploy,rs,pods -l app.kubernetes.io/name=ems-api
kubectl set image deployment/ems-api api=emsacr.azurecr.io/ems-api:1.5.0   # sirf demo; real mein YAML/Git
kubectl rollout status deployment/ems-api --timeout=5m
kubectl rollout history deployment/ems-api
kubectl rollout undo deployment/ems-api --to-revision=1
# rolling update ka maths offline verify (repo script)
python3 scripts/rollout_math.py 2 1 0
python3 scripts/rollout_math.py 4 25% 25%
```

## 11. Expected output

Rollout maths — ye **real run** hai (repo script, Python 3):

```terminal
#! recorded: python3 scripts/rollout_math.py (samples/ems-kubernetes, academy workspace), 12 Dec 2026
$ python3 scripts/rollout_math.py 2 1 0
replicas=2 maxSurge=1 maxUnavailable=0
rollout ke dauraan max pods      : 3
rollout ke dauraan min ready pods: 2
zero-downtime: haan (ready capacity kabhi kam nahi hoti)
$ python3 scripts/rollout_math.py 4 25% 25%
replicas=4 maxSurge=1 maxUnavailable=1
rollout ke dauraan max pods      : 5
rollout ke dauraan min ready pods: 3
zero-downtime: capacity 1 pod(s) tak kam ho sakti hai
$ python3 scripts/rollout_math.py 3 0 0; echo "exit=$?"
ERROR: maxSurge aur maxUnavailable dono 0 nahi ho sakte (rollout aage hi nahi badhega)
exit=1
```

Cluster commands ka output **simulated** hai (cluster available nahi tha):

```terminal
$ kubectl get deploy,rs,pods -l app.kubernetes.io/name=ems-api
NAME                      READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/ems-api   2/2     2            2           3m

NAME                                 DESIRED   CURRENT   READY   AGE
replicaset.apps/ems-api-6d9f7c8b5d   2         2         2       3m

NAME                           READY   STATUS    RESTARTS   AGE
pod/ems-api-6d9f7c8b5d-k2x9p   1/1     Running   0          3m
pod/ems-api-6d9f7c8b5d-w7qzt   1/1     Running   0          3m
$ kubectl rollout status deployment/ems-api --timeout=5m
Waiting for deployment "ems-api" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "ems-api" rollout to finish: 1 old replicas are pending termination...
deployment "ems-api" successfully rolled out
$ kubectl rollout history deployment/ems-api
deployment.apps/ems-api
REVISION  CHANGE-CAUSE
1         image 1.4.0
2         image 1.5.0
```

## 12. Common errors and solutions

```callout-mistake
Error: "The Deployment "ems-api" is invalid: spec.template.metadata.labels: Invalid value: ...: `selector` does not match template `labels`"
Kyun: selector.matchLabels aur template labels alag (jaise `app: ems` vs `app: ems-api`).
Solution: Selector ke har label ko template mein same value ke saath rakho. `scripts/semantic_check.py` CI mein ye offline pakad leta hai.
```

```callout-mistake
Error: "field is immutable" jab selector badla
Kyun: Deployment selector create ke baad nahi badalta.
Solution: Naye naam se Deployment banao ya purana delete karke recreate (downtime plan karo). Shuru se selector stable rakho.
```

```callout-mistake
Galti: `kubectl rollout undo` se fix kiya lekin Git mein bad version hi pada raha
Kyun: Agla pipeline/GitOps sync wapas bad version deploy kar deta hai.
Solution: Rollback ke turant baad Git revert PR; cluster aur Git hamesha same.
```

## 13. Industry-level usage

- Stateless services (APIs, web frontends, workers) — 90% workloads Deployments hain.
- Progressive delivery tools (Argo Rollouts, Flagger) Deployment ke upar canary/blue-green dete hain metrics ke saath.
- Image hamesha immutable tag + digest; `:latest` production policy se block (Azure Policy / Kyverno / Gatekeeper).
- Change cause aur Git SHA labels/annotations mein — incident mein "kaunsa commit chal raha hai" turant pata chale.

## 14. Best practices

- Naked pods mat chalao; Deployment (ya StatefulSet/Job) use karo.
- Selector labels stable aur minimal; version label sirf metadata mein.
- `maxUnavailable: 0` + readiness probe = real zero-downtime.
- Graceful shutdown handle karo (SIGTERM), long requests ke liye grace period badhao.
- `revisionHistoryLimit` chhota rakho; rollback ke baad Git sync.
- Recommended `app.kubernetes.io/*` labels.

## 15. Beginner interview questions

### Q1. Pod kya hai?
Ek ya zyada containers ka group jo same network (IP) aur volumes share karte hain; Kubernetes ki smallest deployable unit.

### Q2. Deployment aur ReplicaSet mein rishta?
Deployment ReplicaSets banata/manage karta hai (har template version ka ek); ReplicaSet pods ki count maintain karta hai.

### Q3. Rollback kaise karte ho?
`kubectl rollout undo deployment/<name>` (optional `--to-revision`).

### Q4. Pod IP pe depend kyun nahi karna chahiye?
Pods temporary hain; recreate hone pe nayi IP milti hai. Stable address Service deti hai.

## 16. Advanced interview questions

### Q1. maxSurge 25% aur maxUnavailable 25% with 4 replicas — rollout ke dauraan kya bounds?
maxSurge round up = 1, maxUnavailable round down = 1 → max 5 pods, min 3 available.

### Q2. RollingUpdate vs Recreate kab?
Recreate jab do versions saath nahi chal sakte (incompatible DB schema, singleton lock). Warna RollingUpdate; schema changes expand-contract pattern se backward-compatible banao.

### Q3. Rollout stuck hai — kaise debug karoge?
`kubectl rollout status`, `kubectl describe deploy` (conditions), naye RS ke pods ka `describe`/`logs` — usually readiness fail, image pull error, ya insufficient resources (Pending). progressDeadlineSeconds ke baad condition ProgressDeadlineExceeded.

## 17. Hands-on assignment

- [ ] EMS deployment.yaml local cluster pe apply karo (image ko `nginx:1.29` se replace karke practice, port 80).
- [ ] Image badal ke rolling update dekho: `kubectl get pods -w` doosre terminal mein.
- [ ] `rollout_math.py` se 10 replicas, `30%`/`10%` ka result predict karo, phir chala ke verify karo.
- [ ] Jaan-boojh ke selector mismatch wala YAML apply karo aur error message note karo.

## 18. Revision notes

- Pod = smallest unit, temporary IP; Deployment → ReplicaSet → Pods.
- Selector immutable; template labels selector se match karne chahiye.
- RollingUpdate: maxSurge round up, maxUnavailable round down; `0` unavailable = zero-downtime (readiness ke saath).
- `rollout status/history/undo`; rollback ke baad Git revert.
- .NET images: port 8080, non-root UID 1654; SIGTERM pe graceful shutdown.
- Recommended labels `app.kubernetes.io/*`.
