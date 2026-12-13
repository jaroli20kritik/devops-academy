---
slug: ems-on-kubernetes-manifests
title: EMS on Kubernetes — production-grade manifests, Kustomize aur offline validation pipeline
module: kubernetes-helm
difficulty: intermediate
order: 3
estimatedMinutes: 70
prerequisites: [probes-resources-and-autoscaling, required-checks-and-pr-workflows]
projectStep: 13
officialDocs:
  - https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/
  - https://kubernetes.io/docs/concepts/security/pod-security-admission/
  - https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
  - https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/
  - https://github.com/willthames/kubernetes-validate
  - https://www.checkov.io/5.Policy%20Index/kubernetes.html
lastVerified: 2026-12-12
---

## 1. What is it?

**EMS project step 13:** ab tak ke saare concepts ko jod ke EMS API ke liye ek complete, production-grade manifest set — aur ek CI pipeline jo cluster ke bina hi in manifests ki galtiyan pakad le.

Files `samples/ems-kubernetes/k8s/base/` mein:

| File | Kya karta hai |
| --- | --- |
| `namespace.yaml` | `ems-stg` namespace + **Pod Security Admission** `restricted` label |
| `serviceaccount.yaml` | Pod identity, token auto-mount off, Workload Identity annotation |
| `configmap.yaml` | Non-secret .NET config |
| `secret.example.yaml` | Sirf placeholder (real secret CI/Key Vault se) |
| `deployment.yaml` | 2 replicas, rolling update, probes, requests/limits, securityContext, topology spread |
| `service.yaml` | ClusterIP port 80 → `http` |
| `hpa.yaml` | 2–6 replicas, CPU 70% |
| `pdb.yaml` | PodDisruptionBudget `minAvailable: 1` |
| `networkpolicy.yaml` | Default-deny ingress + sirf gateway proxies se allow |
| `kustomization.yaml` | Sabko ek saath `kubectl apply -k` |

**Kustomize** kubectl mein built-in hai (`kubectl apply -k`) — template language ke bina YAML ko compose/patch karta hai. Helm (agla chapter) templating + packaging + release history deta hai. Dono common hain; EMS mein hum dono dikhayenge.

## 2. Why do we need it?

- Pichle lessons ke tukde alag-alag the; real deployment mein sab ek saath consistent chahiye.
- Security baseline (non-root, read-only filesystem, no privilege escalation) cluster policy reject kare usse pehle hi YAML mein ho.
- Node upgrade (drain) ke waqt dono pods ek saath na hatein — PDB.
- Galat YAML ko production cluster tak pahunchne se pehle CI mein pakadna — kyunki ek galat selector ya removed API se deploy fail hota hai, aur kai galtiyan (jaise `:latest` image, missing probes) deploy to ho jaati hain par baad mein incident banti hain.

## 3. What problem does it solve?

1. **Ek command deployment** — `kubectl apply -k k8s/base`.
2. **Secure-by-default pods** — PSA `restricted` ke rules ke hisaab se securityContext.
3. **Availability during maintenance** — PDB + topology spread (zones/nodes mein pods phailao).
4. **Network isolation** — NetworkPolicy default deny.
5. **Shift-left validation** — schema, semantic aur security checks PR pe, bina cluster.

## 4. Simple Hinglish explanation

**Pod Security Admission (PSA)** — built-in admission controller. Namespace label `pod-security.kubernetes.io/enforce: restricted` lagao to restricted profile tod-ne wale pods **reject** honge. Restricted maangta hai: `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile: RuntimeDefault`, aur privileged/hostPath jaisi cheezein nahi. EMS Deployment ka `securityContext` exactly yahi set karta hai. `readOnlyRootFilesystem: true` restricted ka requirement nahi, lekin best practice hai — .NET ko `/tmp` writable chahiye, isliye `emptyDir` mount.

**PodDisruptionBudget** — "voluntary disruptions" (node drain, cluster upgrade) ke waqt kam se kam kitne pods available rahein. `minAvailable: 1` with 2 replicas → drain ek baar mein ek hi pod hataayega. Dhyan: PDB crash ya node failure (involuntary) se nahi bachata.

**topologySpreadConstraints** — pods ko zones (`topology.kubernetes.io/zone`) mein barabar phailao, taaki ek availability zone down ho to dono pods ek saath na jaayein. `whenUnsatisfiable: ScheduleAnyway` = best effort (single-zone kind cluster pe bhi chalega).

**Image by digest** — `ems-api:1.4.0@sha256:...` — tag mutable hai (koi same tag pe naya image push kar sakta hai), digest immutable. CI build ke baad real digest inject karta hai; repo mein placeholder zeros hain.

**Validation layers (aur unki limits — ye real runs se seekha):**

1. **yamllint** — YAML syntax/style.
2. **kubernetes-validate** — Kubernetes OpenAPI schema ke against (fields, types). Lekin: (a) unknown/removed `apiVersion` pe sirf **WARN** deta hai aur exit 0 — fail nahi karta; (b) selector-label mismatch jaisi semantic galti schema-valid hai, isliye pass ho jaati hai; (c) CRDs (Gateway API) ka schema nahi.
3. **semantic_check.py** (repo script) — wahi gaps: removed APIs, selector mismatch, `:latest`, missing requests/readiness.
4. **checkov** — security/best-practice policies (CKV_K8S_*).
5. Cluster pe (jab ho): `kubectl apply --dry-run=server` — real admission (PSA, webhooks) bhi.

## 5. Normal-life example

```analogy
Building ka approved naksha (sab rooms, wiring, exits)   → kustomization + manifests
Fire safety rules jo inspector check karega            → Pod Security Admission restricted
"Lift maintenance mein kam se kam ek lift chalu"        → PodDisruptionBudget
Do lifts alag-alag wings mein                           → topology spread across zones
Gate pe guard: sirf visitors entrance se andar          → NetworkPolicy
Naksha pass karne se pehle architect + engineer review  → yamllint → schema → semantic → checkov
```

Farak: building inspector construction ke baad aata hai; CI validation construction (deploy) se **pehle** galti pakadta hai — sasta aur safe.

## 6. Software development example

Namespace with PSA (`namespace.yaml`):

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: ems-stg
  labels:
    app.kubernetes.io/part-of: ems
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/enforce-version: latest
```

Deployment ka security + availability hissa:

```yaml
spec:
  template:
    spec:
      serviceAccountName: ems-api
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654
        seccompProfile: { type: RuntimeDefault }
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app.kubernetes.io/name: ems-api }
      containers:
        - name: api
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts: [{ name: tmp, mountPath: /tmp }]
      volumes:
        - name: tmp
          emptyDir: { sizeLimit: 64Mi }
```

CI workflow (`.github/workflows/k8s-validate.yml`) ke steps: yamllint → semantic checks → kubernetes-validate (1.36 schemas, `--strict`) → helm lint (3 environments) → helm template | validate → checkov.

## 7. Architecture diagram

Diagram EMS ke namespace ke andar objects aur unke rishte dikhata hai, saath mein PR pe chalne wali validation pipeline.

```mermaid
flowchart TB
    subgraph CI["PR pipeline (cluster ke bina)"]
        Y["yamllint"] --> SC["semantic_check.py"] --> KV["kubernetes-validate 1.36 --strict"] --> HL["helm lint / template"] --> CK["checkov"]
    end
    CK -->|"merge → deploy"| NS
    subgraph NS["Namespace ems-stg (PSA: restricted)"]
        GW["Gateway proxy pods"] -->|"NetworkPolicy allow :8080"| SVC["Service ems-api"]
        SVC --> P1["Pod ems-api (zone 1)"]
        SVC --> P2["Pod ems-api (zone 2)"]
        HPA["HPA 2..6"] --> DEP["Deployment"]
        PDB["PDB minAvailable 1"] -.-> DEP
        DEP --> P1
        DEP --> P2
        SA["ServiceAccount (workload identity)"] -.-> P1
        CM["ConfigMap"] -.-> P1
        SEC["Secret (CI / Key Vault)"] -.-> P1
    end
```

## 8. Step-by-step working process

```visual-steps
1. Manifests likho (k8s/base) aur kustomization.yaml mein list karo
2. Local: `yamllint k8s/` + `python3 scripts/semantic_check.py ...` + `kubernetes-validate -k 1.36.0 --strict ...`
3. `checkov -d k8s/base` — findings fix karo ya reason ke saath skip annotation
4. PR kholo → k8s-validate workflow wahi checks chalata hai (actionlint se workflow khud lint)
5. Merge ke baad: CI image build → digest → secret create → `kubectl apply -k k8s/base` (ya Helm, agla lesson)
6. `kubectl rollout status` + `/health/ready` smoke test
7. Node upgrade test: `kubectl drain` ek node — PDB ek pod ko hamesha chalu rakhta hai
```

## 9. Installation and configuration

Validators (sab free, open source, pip se):

```bash
pip install kubernetes-validate==1.37.0 yamllint==1.38.0 checkov==3.4.14 pyyaml
```

- `kubernetes-validate` ke paas Kubernetes versions ke bundled schemas hain (1.37.0 release mein 1.36/1.37 tak) — `-k` se apne cluster ka version do.
- Alternatives: **kubeconform** (Go binary, fast, CRD schemas catalog ke saath) — CI mein bahut popular; **kube-linter**, **Polaris**, **Trivy config** bhi.
- Repo `.yamllint` — line length 130, document-start off, keys pe truthy check off (`on:` jaisi GitHub keys ke liye).
- Cluster-side enforcement: PSA (built-in), Azure Policy for AKS, Kyverno ya Gatekeeper.

## 10. Practical commands and code

Ye wahi checks hain jo CI chalata hai, local machine pe `samples/ems-kubernetes` folder se. Pehli line good manifests ko schema-validate karti hai, phir bad examples pe validator ki limits dikhti hain, aur semantic script unhe pakadti hai.

```bash
kubernetes-validate -k 1.36.0 --strict k8s/base/namespace.yaml k8s/base/serviceaccount.yaml k8s/base/configmap.yaml k8s/base/deployment.yaml k8s/base/service.yaml k8s/base/hpa.yaml k8s/base/pdb.yaml k8s/base/networkpolicy.yaml k8s/dev-sql/sqlserver-statefulset.yaml
kubernetes-validate -k 1.36.0 bad-examples/bad-deployment.yaml; echo "exit=$?"
kubernetes-validate -k 1.36.0 bad-examples/bad-deployment-v1.yaml; echo "exit=$?"
python3 scripts/semantic_check.py bad-examples/bad-deployment.yaml bad-examples/bad-deployment-v1.yaml
python3 scripts/semantic_check.py k8s/base/deployment.yaml k8s/dev-sql/sqlserver-statefulset.yaml
yamllint k8s/
kubectl apply -k k8s/base     # cluster pe
```

## 11. Expected output

Ye sab **real runs** hain (academy workspace, `runner` user, cluster nahi):

```terminal
#! recorded: kubernetes-validate 1.37.0, semantic_check.py, yamllint 1.38.0 on samples/ems-kubernetes (academy workspace), 12 Dec 2026
$ kubernetes-validate -k 1.36.0 --strict k8s/base/namespace.yaml k8s/base/serviceaccount.yaml k8s/base/configmap.yaml k8s/base/deployment.yaml k8s/base/service.yaml k8s/base/hpa.yaml k8s/base/pdb.yaml k8s/base/networkpolicy.yaml k8s/dev-sql/sqlserver-statefulset.yaml; echo "exit=$?"
INFO k8s/base/namespace.yaml passed for resource namespace/ems-stg against version 1.36
INFO k8s/base/serviceaccount.yaml passed for resource serviceaccount/ems-api against version 1.36
INFO k8s/base/configmap.yaml passed for resource configmap/ems-api-config against version 1.36
INFO k8s/base/deployment.yaml passed for resource deployment/ems-api against version 1.36
INFO k8s/base/service.yaml passed for resource service/ems-api against version 1.36
INFO k8s/base/hpa.yaml passed for resource horizontalpodautoscaler/ems-api against version 1.36
INFO k8s/base/pdb.yaml passed for resource poddisruptionbudget/ems-api against version 1.36
INFO k8s/base/networkpolicy.yaml passed for resource networkpolicy/default-deny-ingress against version 1.36
INFO k8s/base/networkpolicy.yaml passed for resource networkpolicy/allow-gateway-to-ems-api against version 1.36
INFO k8s/dev-sql/sqlserver-statefulset.yaml passed for resource service/mssql against version 1.36
INFO k8s/dev-sql/sqlserver-statefulset.yaml passed for resource statefulset/mssql against version 1.36
exit=0
$ kubernetes-validate -k 1.36.0 bad-examples/bad-deployment.yaml; echo "exit=$?"
WARN bad-examples/bad-deployment.yaml Couldn't find schema for kind Deployment with api version extensions/v1beta1 for kubernetes version 1.36
exit=0
$ kubernetes-validate -k 1.36.0 bad-examples/bad-deployment-v1.yaml; echo "exit=$?"
INFO bad-examples/bad-deployment-v1.yaml passed for resource deployment/ems-api against version 1.36
exit=0
$ python3 scripts/semantic_check.py bad-examples/bad-deployment.yaml bad-examples/bad-deployment-v1.yaml; echo "exit=$?"
FAIL bad-examples/bad-deployment.yaml#0 Deployment/ems-api: apiVersion extensions/v1beta1 removed hai -> apps/v1 (1.16 mein removed)
FAIL bad-examples/bad-deployment.yaml#0 Deployment/ems-api: spec.selector.matchLabels missing
FAIL bad-examples/bad-deployment.yaml#0 Deployment/ems-api: container api image 'emsacr.azurecr.io/ems-api:latest' fixed tag/digest use nahi karta
FAIL bad-examples/bad-deployment.yaml#0 Deployment/ems-api: container api resources.requests missing
FAIL bad-examples/bad-deployment.yaml#0 Deployment/ems-api: container api readinessProbe missing
FAIL bad-examples/bad-deployment-v1.yaml#0 Deployment/ems-api: selector app=ems template labels mein nahi (mila: ems-api)
FAIL bad-examples/bad-deployment-v1.yaml#0 Deployment/ems-api: container api image 'emsacr.azurecr.io/ems-api:latest' fixed tag/digest use nahi karta
FAIL bad-examples/bad-deployment-v1.yaml#0 Deployment/ems-api: container api resources.requests missing
FAIL bad-examples/bad-deployment-v1.yaml#0 Deployment/ems-api: container api readinessProbe missing
9 problem(s), 2 file(s)
exit=1
$ python3 scripts/semantic_check.py k8s/base/deployment.yaml k8s/dev-sql/sqlserver-statefulset.yaml; echo "exit=$?"
0 problem(s), 2 file(s)
exit=0
$ yamllint k8s/; echo "exit=$?"
exit=0
```

Sabse bada sabak: **removed API wali file pe schema validator exit 0 deta hai**, aur **selector mismatch wali file "passed" hoti hai**. Agar CI sirf schema validator pe bharosa karta, dono galat files merge ho jaatin. Isliye layered checks.

`kubectl apply -k` (simulated — cluster nahi tha):

```terminal
$ kubectl apply -k k8s/base
namespace/ems-stg created
serviceaccount/ems-api created
configmap/ems-api-config created
service/ems-api created
deployment.apps/ems-api created
horizontalpodautoscaler.autoscaling/ems-api created
poddisruptionbudget.policy/ems-api created
networkpolicy.networking.k8s.io/allow-gateway-to-ems-api created
networkpolicy.networking.k8s.io/default-deny-ingress created
```

## 12. Common errors and solutions

```callout-mistake
Error: "Error creating: pods "ems-api-..." is forbidden: violates PodSecurity "restricted:latest": allowPrivilegeEscalation != false ..."
Kyun: Namespace restricted hai aur pod securityContext adhoora.
Solution: Error message ki har line fix karo (runAsNonRoot, drop ALL, seccomp RuntimeDefault). Deployment "bana" dikhega lekin ReplicaSet pods nahi bana paayega — `kubectl describe rs` / events dekho.
```

```callout-mistake
Galti: CI mein sirf schema validation aur "sab green" maan liya
Kyun: Removed APIs pe WARN + exit 0; semantic galtiyan schema-valid hain (upar ka real run).
Solution: Semantic checks + policy scanner + (jahan possible) `--dry-run=server` ya kind cluster pe test.
```

```callout-mistake
Error: kubectl drain hang — "Cannot evict pod as it would violate the pod's disruption budget"
Kyun: replicas 1 aur PDB minAvailable 1 — kabhi bhi evict nahi ho sakta.
Solution: Replicas ≥ 2 rakho (HPA min 2), ya PDB `maxUnavailable: 1`. PDB aur replicas saath design karo.
```

```callout-mistake
Error: "Read-only file system" exception .NET startup pe
Kyun: readOnlyRootFilesystem true, lekin app /tmp ya kisi path pe likhti hai.
Solution: Us path pe emptyDir mount (EMS mein /tmp), ya app ko writable path config karo.
```

## 13. Industry-level usage

- Platform teams namespace templates dete hain: PSA labels, default-deny NetworkPolicy, ResourceQuota, LimitRange.
- PR pipelines mein kubeconform/kubernetes-validate + Checkov/Trivy/kube-linter standard; policies cluster pe Kyverno/Gatekeeper/Azure Policy se double-enforce.
- Kustomize overlays (`base/` + `overlays/stg`, `overlays/prod`) GitOps (Argo CD/Flux) ke saath bahut common.
- Image digests CI se inject — Azure Policy "container images should be deployed from trusted registries" + digest pinning.

## 14. Best practices

- PSA `restricted` har app namespace pe; securityContext manifest mein explicit.
- Replicas ≥ 2 + PDB + topology spread user-facing services ke liye.
- Default-deny NetworkPolicy, phir explicit allows.
- Images by digest; secrets kabhi base mein nahi.
- Layered validation: lint → schema → semantic → policy → server dry-run.
- Security scanner ki findings ko skip karna ho to reason ke saath annotation — silently ignore nahi.

## 15. Beginner interview questions

### Q1. `kubectl apply -k` kya karta hai?
Kustomize se directory ki kustomization.yaml ke resources (aur patches) build karke apply karta hai.

### Q2. PodDisruptionBudget kis cheez se bachata hai?
Voluntary disruptions (drain, upgrades) ke waqt minimum available pods; crashes/node failures se nahi.

### Q3. Pod Security Admission `restricted` kya maangta hai (kuch examples)?
runAsNonRoot, allowPrivilegeEscalation false, capabilities drop ALL, seccomp RuntimeDefault, no privileged/hostPath.

### Q4. Image ko digest se kyun pin karte hain?
Tag mutable hai; digest content-addressed aur immutable — exactly wahi image chalegi jo test hui.

## 16. Advanced interview questions

### Q1. Schema validation kya nahi pakadta? Real example do.
Removed apiVersions (validator ke paas schema hi nahi → warning), semantic rules jaise selector-template mismatch (API server pakadta hai, schema nahi), policy issues (privileged, :latest), aur cross-object references (missing ConfigMap).

### Q2. Kustomize vs Helm kab?
Kustomize: plain YAML + patches, template logic nahi, GitOps-friendly. Helm: parameterized templates, packaging/distribution (OCI), release history, hooks/tests, third-party apps install. Bahut teams apne apps ke liye ek choose karti hain aur third-party ke liye Helm.

### Q3. Topology spread aur pod anti-affinity mein farak?
Anti-affinity binary rule hai (same node/zone pe nahi); topology spread skew control karta hai (barabar distribution), scale pe zyada flexible aur `ScheduleAnyway` se soft ho sakta hai.

## 17. Hands-on assignment

- [ ] `samples/ems-kubernetes` mein section 10 ke saare checks local chalao aur output match karo.
- [ ] `bad-deployment-v1.yaml` ko itna fix karo ki semantic_check aur checkov dono mein findings kam hon.
- [ ] Local kind cluster pe `kubectl apply -k k8s/base` karo (image ko apni local EMS image se replace karke) aur PSA ka effect dekhne ke liye securityContext ek line hata ke dekho.
- [ ] Multi-node kind pe ek node `kubectl drain --ignore-daemonsets` karo aur PDB ka behaviour note karo.

## 18. Revision notes

- EMS step 13: namespace (PSA restricted), SA, ConfigMap, Deployment, Service, HPA, PDB, NetworkPolicy via Kustomize.
- securityContext: non-root 1654, no escalation, drop ALL, seccomp, read-only FS + /tmp emptyDir.
- PDB + replicas ≥ 2 + topology spread = maintenance-safe.
- Schema validator: removed API → WARN exit 0; selector mismatch → pass (real runs).
- Layered CI: yamllint → semantic → schema → helm → checkov (+ server dry-run on cluster).
- Image digest CI se; secret kabhi Git mein nahi.
