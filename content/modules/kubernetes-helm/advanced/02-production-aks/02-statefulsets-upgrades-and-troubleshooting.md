---
slug: statefulsets-upgrades-and-troubleshooting
title: StatefulSets, Jobs, cluster upgrades aur troubleshooting playbook (CrashLoopBackOff se Pending tak)
module: kubernetes-helm
difficulty: advanced
order: 2
estimatedMinutes: 70
prerequisites: [aks-cluster-and-workload-identity, container-logs-and-troubleshooting]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/
  - https://kubernetes.io/docs/concepts/workloads/controllers/job/
  - https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/
  - https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/
  - https://learn.microsoft.com/en-us/azure/aks/upgrade-aks-cluster
  - https://kubernetes.io/docs/reference/using-api/deprecation-guide/
lastVerified: 2026-12-12
---

## 1. What is it?

Is module ka aakhri lesson teen production skills jodta hai:

**1. Stateful aur batch workloads:**

- **StatefulSet** — pods ko **stable identity** deta hai: fixed naam (`mssql-0`, `mssql-1`), ordered start/stop, aur har pod ka **apna PersistentVolumeClaim** (`volumeClaimTemplates`) jo pod recreate hone pe bhi wahi rehta hai. Headless Service ke saath stable DNS.
- **Job** — ek kaam completion tak chalao (EF Core migration bundle, data import). **CronJob** — schedule pe Job (raat ka salary report).

**2. Cluster upgrades** — Kubernetes har ~4 mahine naya minor deta hai; AKS pe control plane + node pools upgrade karna, deprecated APIs pehle hatana, PDBs ke saath safe drain.

**3. Troubleshooting playbook** — `Pending`, `ImagePullBackOff`, `CrashLoopBackOff`, `OOMKilled`, `CreateContainerConfigError`, readiness failures — har ek ka systematic debug path aur `kubectl debug` ephemeral containers.

## 2. Why do we need it?

- Database jaisi cheez Deployment mein chalao to pod recreate pe naya naam, naya (khaali) volume — data gaya.
- Migrations app startup mein chalane se 3 replicas ek saath schema badalne ki koshish karte hain — race conditions.
- Cluster versions peeche chhode to support window khatam, security patches band, aur ek din forced upgrade mein removed APIs se deployments toot-te hain.
- Production incident mein "pod kaam nahi kar raha" se root cause tak 5 minute mein pahunchna DevOps engineer ki asli value hai.

## 3. What problem does it solve?

1. **Stable storage + identity** stateful apps ke liye.
2. **One-off/scheduled tasks** proper retries aur history ke saath (Job/CronJob).
3. **Predictable upgrades** — deprecation checks, surge nodes, PDB-aware drains.
4. **Fast diagnosis** — status → events → logs → describe → debug ka fixed order.

## 4. Simple Hinglish explanation

**StatefulSet vs Deployment:** Deployment ke pods "cattle" hain (koi bhi kisi ki jagah le sakta hai). StatefulSet ke pods "pets" — `mssql-0` hamesha `mssql-0` aur hamesha `data-mssql-0` PVC ke saath. Scale down pe PVC delete **nahi** hota (data safety; `persistentVolumeClaimRetentionPolicy` se configure).

**Kya EMS ka SQL Server Kubernetes mein chalana chahiye?** Production mein **nahi** — Azure SQL (managed backups, HA, PITR) better hai. `k8s/dev-sql/sqlserver-statefulset.yaml` sirf dev/learning ke liye hai (SQL Server Developer edition free hai lekin production use ki licence nahi deta). DB2 ke saath bhi same soch: managed/dedicated infra, cluster ke bahar.

**Migration Job pattern:** Helm `pre-upgrade` hook ya pipeline step — ek Job jo `efbundle` chalata hai; success ke baad hi naya Deployment rollout. `backoffLimit` (retries), `activeDeadlineSeconds` (timeout), `ttlSecondsAfterFinished` (cleanup).

**Upgrade rules:**

- Minor versions **ek-ek karke** (1.35 → 1.36 → 1.37), skip nahi.
- Pehle control plane, phir node pools (kubelet API server se naya nahi ho sakta).
- Pehle check karo: tumhare manifests/charts mein removed APIs to nahi (deprecation guide; `semantic_check.py` jaise checks; AKS portal "deprecated API usage" insights).
- AKS node upgrade: `maxSurge` (jaise 33% ya 1) extra nodes banata hai, purane nodes **cordon + drain** (PDB respect) karke hataata hai. PDB `minAvailable` replicas ke barabar ho to drain atak jaata hai.
- Staging pe pehle, smoke tests, phir production; upgrade windows (planned maintenance) set karo.

**Troubleshooting ka fixed order:**

1. `kubectl get pods` — STATUS aur RESTARTS.
2. `kubectl describe pod` — **Events** (sabse zyada answers yahin).
3. `kubectl logs <pod>` aur crash ke baad `kubectl logs <pod> --previous`.
4. `kubectl get events --sort-by=.lastTimestamp -n <ns>`.
5. `kubectl debug` — distroless/chiseled .NET images mein shell nahi hota; ephemeral debug container (busybox/netshoot) same pod mein attach karo.

**Status → matlab:**

- `Pending` — schedule nahi hua: insufficient CPU/memory, node selector/taints, PVC bound nahi.
- `ImagePullBackOff` / `ErrImagePull` — galat image naam/tag, registry auth (AcrPull), network.
- `CrashLoopBackOff` — container start hota hai aur exit karta hai baar-baar (config error, missing env, unhandled exception); backoff badhta jaata hai (max 5 min).
- `OOMKilled` (exit 137) — memory limit.
- `CreateContainerConfigError` — missing ConfigMap/Secret/key.
- `Running` but `0/1 READY` — readiness fail.

## 5. Normal-life example

```analogy
Hotel ke rooms jinke number fixed, har room ka apna locker  → StatefulSet + PVC per pod
Laundry service: kapde dhul gaye to kaam khatam            → Job
Har raat 2 baje safai                                       → CronJob
Building ki wiring upgrade: ek floor khaali karke, phir agla → node pool surge upgrade + drain
Doctor ka order: symptoms → test → report → specialist      → get → describe → logs → debug
```

Farak: hotel guest room badal sakta hai; StatefulSet pod ka storage uske naam se bandha hai — `mssql-0` ka data `mssql-1` ko nahi milta.

## 6. Software development example

EF Core migration Job (Helm pre-upgrade hook ke roop mein):

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: ems-migrate-{{ .Release.Revision }}
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 2
  activeDeadlineSeconds: 600
  ttlSecondsAfterFinished: 3600
  template:
    spec:
      restartPolicy: Never
      serviceAccountName: ems-migrator          # alag identity, db_ddladmin
      containers:
        - name: efbundle
          image: emsacr.azurecr.io/ems-migrations:1.5.0
          args: ["--connection", "$(EMS_DB)"]
```

Nightly salary report CronJob:

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: ems-salary-report
spec:
  schedule: "30 20 * * *"        # UTC (= 02:00 IST)
  timeZone: "Etc/UTC"
  concurrencyPolicy: Forbid       # pichla chal raha ho to naya mat shuru karo
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: report
              image: emsacr.azurecr.io/ems-jobs:1.5.0
              args: ["salary-report"]
```

Dev SQL StatefulSet ka core (`k8s/dev-sql/`): headless Service `mssql`, `serviceName: mssql`, `fsGroup: 10001`, `volumeClaimTemplates` 8Gi — schema-validated aur semantic-checked (real runs pichle lessons mein).

## 7. Architecture diagram

Diagram upgrade flow aur troubleshooting decision path ko ek saath dikhata hai.

```mermaid
flowchart TB
    subgraph UP["AKS minor upgrade (1.36 → 1.37)"]
        A1["Deprecated API check (manifests, Helm releases)"] --> A2["Staging upgrade + smoke tests"]
        A2 --> A3["Prod control plane upgrade"]
        A3 --> A4["Node pool: surge node add → cordon → drain (PDB) → delete old"]
    end
    subgraph TS["Pod troubleshooting"]
        S{"STATUS?"} -->|"Pending"| P1["describe: Insufficient cpu / taint / PVC"]
        S -->|"ImagePullBackOff"| P2["image naam, AcrPull, check-acr"]
        S -->|"CrashLoopBackOff"| P3["logs --previous, config, exceptions"]
        S -->|"OOMKilled 137"| P4["memory limit / leak"]
        S -->|"Running 0/1"| P5["readiness probe, dependency"]
        P3 --> D["kubectl debug (ephemeral container)"]
    end
```

## 8. Step-by-step working process

Production incident drill — "EMS pods CrashLoopBackOff after deploy":

```visual-steps
1. `kubectl get pods -n ems-prod` → CrashLoopBackOff, RESTARTS badh rahe
2. `kubectl describe pod` → Events: "Back-off restarting failed container", exit code 139/1/134?
3. `kubectl logs <pod> --previous` → .NET exception: "Unable to resolve service for type 'IEmployeeRepository'" ya missing config key
4. Last change dekho: `helm history ems` / Git diff — naya config key bina default ke?
5. Mitigate pehle: `helm rollback ems <prev> --wait` (users ko relief)
6. Root cause fix PR + test (staging), phir dobara deploy
7. Postmortem: CI mein config validation/integration test add — dobara na ho
```

## 9. Installation and configuration

- **Storage on AKS**: built-in StorageClasses (`managed-csi` Azure Disk, `azurefile-csi` Azure Files). Azure Disk = ReadWriteOnce, zone-bound — StatefulSet pods ko same zone mein reschedule hona padta hai. Disk cost alag.
- **Upgrades**: `az aks get-upgrades -g rg -n aks`; `az aks upgrade --kubernetes-version 1.37.x`; node pool `--max-surge 33%`; planned maintenance windows (`az aks maintenanceconfiguration`). Auto-upgrade channels (pichla lesson).
- **Debug tools**: `kubectl debug` (built-in), `nicolaka/netshoot` image (network tools), `k9s` terminal UI, `stern` multi-pod logs — free.
- **Deprecation scanning**: `pluto` / `kubent` (free tools) Helm releases aur manifests mein deprecated/removed APIs dhoondte hain; Kubernetes deprecation guide official list hai.

## 10. Practical commands and code

Ye commands incident ke dauraan exactly isi order mein chalte hain, phir upgrade preparation ke commands.

```bash
kubectl get pods -n ems-prod -l app.kubernetes.io/name=ems-api
kubectl describe pod ems-api-7b4c9d6f8-x2kqp -n ems-prod | sed -n '/Events:/,$p'
kubectl logs ems-api-7b4c9d6f8-x2kqp -n ems-prod --previous --tail=20
kubectl debug -it ems-api-7b4c9d6f8-x2kqp -n ems-prod --image=busybox:1.37 --target=api -- sh
kubectl get events -n ems-prod --sort-by=.lastTimestamp | tail -5
az aks get-upgrades -g rg-ems-prod -n aks-ems-prod -o table
python3 scripts/semantic_check.py k8s/base/*.yaml k8s/dev-sql/*.yaml   # removed APIs check
```

## 11. Expected output

Cluster nahi tha — incident outputs **simulated** hain (realistic .NET error ke saath):

```terminal
$ kubectl get pods -n ems-prod -l app.kubernetes.io/name=ems-api
NAME                       READY   STATUS             RESTARTS      AGE
ems-api-6d9f7c8b5d-k2x9p   1/1     Running            0             2d
ems-api-6d9f7c8b5d-w7qzt   1/1     Running            0             2d
ems-api-7b4c9d6f8-x2kqp    0/1     CrashLoopBackOff   5 (40s ago)   4m
$ kubectl describe pod ems-api-7b4c9d6f8-x2kqp -n ems-prod | sed -n '/Events:/,$p'
Events:
  Type     Reason     Age                  From               Message
  ----     ------     ----                 ----               -------
  Normal   Scheduled  4m                   default-scheduler  Successfully assigned ems-prod/ems-api-7b4c9d6f8-x2kqp to aks-system-12345678-vmss000001
  Normal   Pulled     2m (x5 over 4m)      kubelet            Container image "emsacr.azurecr.io/ems-api@sha256:..." already present on machine
  Warning  BackOff    40s (x14 over 4m)    kubelet            Back-off restarting failed container api in pod ems-api-7b4c9d6f8-x2kqp_ems-prod(...)
$ kubectl logs ems-api-7b4c9d6f8-x2kqp -n ems-prod --previous --tail=20
Unhandled exception. System.InvalidOperationException: Section 'Payroll' is missing required key 'TaxSlabVersion'.
   at Ems.Api.Configuration.PayrollOptionsValidator.Validate(String name, PayrollOptions options)
```

Dekho: purane 2 pods (1.4.0) abhi bhi Running hain — `maxUnavailable: 0` ki wajah se kharab rollout ne capacity nahi giraayi; users unaffected. Root cause: naya required config key ConfigMap/values mein nahi.

Removed-API check (pre-upgrade) — **real run** (EMS manifests clean):

```terminal
#! recorded: python3 scripts/semantic_check.py (samples/ems-kubernetes, academy workspace), 12 Dec 2026
$ python3 scripts/semantic_check.py k8s/base/deployment.yaml k8s/dev-sql/sqlserver-statefulset.yaml; echo "exit=$?"
0 problem(s), 2 file(s)
exit=0
```

## 12. Common errors and solutions

```callout-mistake
Error: StatefulSet pod Pending — "pod has unbound immediate PersistentVolumeClaims" / "volume node affinity conflict"
Kyun: StorageClass nahi, quota, ya Azure Disk ek zone mein hai aur pod doosre zone ke node pe schedule ho raha hai.
Solution: StorageClass `volumeBindingMode: WaitForFirstConsumer` (AKS managed-csi default), zone-aware node pools, ya ZRS disks.
```

```callout-mistake
Galti: Minor version skip karke 1.35 se seedha 1.37
Kyun: Kubernetes ek minor at a time upgrade support karta hai; AKS bhi allowed paths hi deta hai.
Solution: `az aks get-upgrades` ke allowed versions; har step pe staging test.
```

```callout-mistake
Error: Upgrade ke baad Helm upgrade fail — "resource mapping not found for name ... no matches for kind "HorizontalPodAutoscaler" in version "autoscaling/v2beta2""
Kyun: Chart/release mein removed API; naye cluster ko wo API pata hi nahi.
Solution: Upgrade se pehle pluto/kubent/semantic checks; chart ko `autoscaling/v2` pe update; stuck release ke liye helm-mapkubeapis plugin.
```

```callout-mistake
Galti: Migration app startup (`Database.Migrate()`) mein, 3 replicas
Kyun: Teeno pods ek saath migration chalate hain — locks, partial failures.
Solution: Dedicated Job (Helm hook ya pipeline step) ek baar, alag identity ke saath; app ko sirf data permissions.
```

## 13. Industry-level usage

- Databases cluster ke bahar managed services pe (Azure SQL, Cosmos DB); StatefulSets Kafka/Redis/Elasticsearch jaise systems ke liye aksar operators ke saath.
- Upgrade cadence policies: "N-1 minor tak", staging pehle, AKS Fleet Manager se multi-cluster staged rollouts.
- Runbooks/playbooks har common status ke liye; SRE on-call isi order se debug karte hain.
- Ephemeral debug containers distroless/chiseled images ke saath standard ban gaye (smaller attack surface, debug on demand).

## 14. Best practices

- Stateless → Deployment; stateful → StatefulSet (ya managed service, preferably).
- Migrations Job se, ek baar, alag identity.
- CronJobs: `concurrencyPolicy: Forbid`, `timeZone` explicit, history limits.
- Upgrades: removed API scan → staging → prod; ek minor at a time; PDB + surge.
- Debug order fix: get → describe/events → logs --previous → debug.
- Pehle mitigate (rollback), phir root cause, phir postmortem + prevention.

## 15. Beginner interview questions

### Q1. StatefulSet aur Deployment mein main farak?
StatefulSet stable pod names, ordered operations aur per-pod persistent volumes deta hai; Deployment pods interchangeable hain.

### Q2. CrashLoopBackOff ka matlab?
Container baar-baar start hokar exit ho raha hai; Kubernetes restarts ke beech backoff badhata hai.

### Q3. Crash hue container ke logs kaise dekhoge?
`kubectl logs <pod> --previous`.

### Q4. Job aur CronJob kya hain?
Job ek task completion tak chalata hai; CronJob schedule pe Jobs banata hai.

## 16. Advanced interview questions

### Q1. AKS node pool upgrade internally kaise hota hai?
Surge nodes naye version ke saath add, purane nodes ek-ek karke cordon aur drain (PDB respect), phir delete; maxSurge speed vs cost balance karta hai; PDB galat ho to drain block hota hai.

### Q2. Distroless .NET container mein shell nahi hai — debug kaise?
`kubectl debug -it <pod> --image=busybox --target=<container>` se ephemeral container same process namespace mein; ya `kubectl debug node/...`; ya pod copy with debug image.

### Q3. Ek bad rollout ne production ko impact kyun nahi kiya (simulated incident mein)?
`maxUnavailable: 0` + readiness probe: naya pod kabhi Ready nahi hua, isliye purane pods hataaye nahi gaye aur Service sirf Ready pods ko traffic deti rahi — rollout stuck hua, outage nahi.

## 17. Hands-on assignment

- [ ] kind pe dev SQL StatefulSet chalao (Secret `mssql-sa` banake), pod delete karke dekho data (ek test table) bacha rehta hai.
- [ ] EMS chart mein migration Job hook add karo aur `helm template` se render dekho.
- [ ] Jaan-boojh ke ek required config key hata ke CrashLoopBackOff reproduce karo aur section 8 ka drill follow karo.
- [ ] Apne charts/manifests pe pluto ya kubent chala ke deprecated APIs list karo.

## 18. Revision notes

- StatefulSet: stable names, ordered, per-pod PVC; production DBs managed services pe.
- Job (migrations, backoffLimit, deadline, TTL), CronJob (Forbid, timeZone).
- Upgrades: ek minor at a time, control plane → nodes, removed API scan, staging first, PDB + surge.
- Debug order: get → describe/events → logs --previous → events → kubectl debug.
- Status cheat sheet: Pending, ImagePullBackOff, CrashLoopBackOff, OOMKilled, CreateContainerConfigError, 0/1 Ready.
- maxUnavailable 0 + readiness = bad rollout bhi outage nahi.
