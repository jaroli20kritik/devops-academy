---
slug: gitops-with-argo-cd
title: GitOps with Argo CD — pull-based deployments, sync, self-heal, AppProjects aur Flux
module: advanced-devops
difficulty: beginner
order: 1
estimatedMinutes: 60
prerequisites: [terraform-state-modules-and-ci, writing-the-ems-helm-chart]
projectStep: null
officialDocs:
  - https://opengitops.dev/
  - https://argo-cd.readthedocs.io/en/stable/
  - https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/
  - https://fluxcd.io/flux/
  - https://learn.microsoft.com/en-us/azure/azure-arc/kubernetes/conceptual-gitops-flux2
lastVerified: 2026-12-13
---

## 1. What is it?

**GitOps** = Git hi desired state ka "single source of truth"; ek agent cluster ke andar se Git ko lagataar dekhta hai aur cluster ko Git jaisa bana deta hai. OpenGitOps ke chaar principles: **declarative**, **versioned & immutable** (Git), **pulled automatically** (agent khud kheenchta hai), **continuously reconciled** (drift khud theek).

Ab tak EMS deploy "push" style mein tha — GitHub Actions `kubectl apply`/`helm upgrade` cluster pe chalata tha (CI ke paas cluster credentials). GitOps mein CI sirf **Git update** karta hai (image tag badalna), aur cluster ke andar ka agent apply karta hai. Cluster credentials CI se bahar nikal jaate hain.

Do mainstream tools (dono CNCF graduated, free/open source):

- **Argo CD** — UI-rich, `Application` CRD, sync waves/hooks, multi-cluster, SSO, RBAC. GitHub pe latest tag **v3.6.6** (Argo CD 3.x major 2025 mein aaya).
- **Flux** — lightweight controllers (`GitRepository`, `Kustomization`, `HelmRelease`), CLI-first; AKS/Azure Arc ka **GitOps (Flux v2) extension** isi pe based (managed). Latest tag **v2.10.2**.

Is lesson mein Argo CD, saath mein Flux ka comparison.

## 2. Why do we need it?

- CI pipeline ke paas production cluster admin credentials = bada attack surface (pipeline compromise = cluster compromise).
- Kisi ne `kubectl edit` se prod mein change kiya — koi record nahi, aur agla deploy usse overwrite ya conflict.
- "Prod mein abhi kya chal raha hai?" ka jawab Git commit history se milna chahiye.
- Rollback = `git revert` — familiar, reviewable.
- Multiple clusters/environments ko consistently manage karna.

## 3. What problem does it solve?

1. **Drift correction** — selfHeal manual changes ko wapas Git state pe laata hai.
2. **Audit trail** — har prod change ek commit/PR.
3. **Security** — pull model, cluster credentials CI mein nahi.
4. **Visibility** — Argo CD UI: synced/out-of-sync, health, resource tree.
5. **Scale** — ApplicationSets se dozens of apps/clusters.

## 4. Simple Hinglish explanation

**Argo CD objects:**

- **Application** — "is Git repo ke is path (Kustomize/Helm/plain YAML) ko is cluster ke is namespace mein deploy karo".
- **AppProject** — guardrails: kaun se repos allowed, kaun se destinations (cluster/namespace), kaun se resource kinds. EMS project cluster-scoped objects nahi bana sakta.
- **Sync** — Git state cluster pe apply. **Sync status**: Synced / OutOfSync. **Health**: Healthy / Progressing / Degraded (Deployment ke replicas, probes).

**syncPolicy options:**

- `automated` — Git badla to khud sync (stg ke liye).
- `prune: true` — Git se hataya resource cluster se bhi hatao.
- `selfHeal: true` — cluster mein manual change (drift) → wapas Git state.
- Prod pe aksar **manual sync** ya automated with stricter process (PR approvals pe control).
- `syncOptions`: `ServerSideApply=true`, `CreateNamespace=true`.

**Repo structure (EMS):** app code repo (`ems`) alag, **GitOps/config repo** (`ems-gitops`) alag: `base/` + `overlays/stg`, `overlays/prod` (Kustomize). CI app repo mein image build karke config repo mein tag/digest badalta hai. Alag repos se app developers ke commits har baar deploy trigger nahi karte, aur config repo ke access/approval rules strict reh sakte hain.

**Secrets with GitOps:** Git mein plain secrets nahi — Sealed Secrets, SOPS, ya behtar External Secrets Operator / Key Vault CSI (Kubernetes module).

**Argo CD vs Flux (short):** Argo CD: UI, multi-tenant RBAC, app-centric; Flux: controller toolkit, Git-native automation (image update automation), Azure-managed extension. Dono kaam ke hain.

## 5. Normal-life example

```analogy
Restaurant ka official menu card (head office se)             → Git repo (desired state)
Har branch ka manager jo roz menu se kitchen match karta hai   → Argo CD agent in cluster
Kisi cook ne apni marzi se dish badli → manager wapas sahi karta → selfHeal
Menu se item hataya → kitchen se bhi hatao                      → prune
Naya menu head office approve karta hai (PR)                     → GitOps change process
Branch ki chaabi head office ke delivery boy ke paas nahi        → pull model (CI ke paas cluster creds nahi)
```

Farak: manager kabhi-kabhi check karta hai; Argo CD har ~3 minute (aur webhook pe turant) compare karta hai.

## 6. Software development example

EMS AppProject (`samples/ems-advanced/gitops/argocd/project.yaml`) aur stg Application:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata: { name: ems, namespace: argocd }
spec:
  sourceRepos: ["https://github.com/contoso/ems-gitops.git"]
  destinations:
    - { server: https://kubernetes.default.svc, namespace: ems-stg }
    - { server: https://kubernetes.default.svc, namespace: ems-prod }
  clusterResourceWhitelist: []
---
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: ems-stg, namespace: argocd }
spec:
  project: ems
  source:
    repoURL: https://github.com/contoso/ems-gitops.git
    targetRevision: main
    path: overlays/stg
  destination: { server: https://kubernetes.default.svc, namespace: ems-stg }
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions: [ServerSideApply=true, CreateNamespace=true]
```

`ems-prod` Application mein `automated` nahi — prod sync approval ke baad (manual ya pipeline se `argocd app sync`).

Flux equivalent (concept):

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata: { name: ems-stg, namespace: flux-system }
spec:
  interval: 5m
  sourceRef: { kind: GitRepository, name: ems-gitops }
  path: ./overlays/stg
  prune: true
```

## 7. Architecture diagram

Diagram push-based CI/CD aur pull-based GitOps ka farak dikhata hai.

```mermaid
flowchart LR
    subgraph PUSH["Pehle: push model"]
        CI1["GitHub Actions (cluster admin creds)"] -->|"kubectl / helm"| K1["AKS"]
    end
    subgraph PULL["GitOps: pull model"]
        APP["App repo: code"] --> CI2["CI: build, test, image push"]
        CI2 -->|"commit image tag/digest"| CFG["Config repo: ems-gitops (base + overlays)"]
        ARGO["Argo CD (in cluster)"] -->|"watch / webhook"| CFG
        ARGO -->|"sync, prune, selfHeal"| K2["AKS: ems-stg, ems-prod"]
        K2 -->|"health status"| ARGO
    end
```

## 8. Step-by-step working process

```visual-steps
1. Argo CD install (Helm chart ya manifests) namespace argocd mein; SSO (Entra ID) configure
2. Config repo: base + overlays/stg + overlays/prod; Argo CD ko repo read access (deploy key / GitHub App)
3. AppProject ems (allowed repos/destinations/kinds)
4. Applications: ems-stg (automated + prune + selfHeal), ems-prod (manual)
5. CI: image build → config repo mein stg overlay update (commit)
6. Argo CD sync → health Healthy → smoke tests
7. Promotion PR (stg → prod tag), approval, prod sync; rollback = git revert
```

## 9. Installation and configuration

- **Argo CD**: `helm install argocd oci://ghcr.io/argoproj/argo-helm/argo-cd` (ya official manifests) — version pin; CLI `argocd`. Free, open source (Apache 2.0). Akuity/Codefresh managed options paid.
- **Flux**: `flux bootstrap github ...` ya AKS extension: `az k8s-configuration flux create ...` (Microsoft-managed Flux; extension free, cluster resources ka cost).
- **Argo CD Image Updater** / Flux image automation — registry dekh ke config repo update (optional; EMS mein CI explicit commit karta hai).
- Notifications: Argo CD notifications (Teams/Slack) sync fail pe.

**Is workspace ka sach:** cluster nahi tha — Argo CD install/sync/UI outputs simulated. Real: CRDs ki offline validation (WARN) aur promotion script ka diff (agla lesson).

## 10. Practical commands and code

Argo CD CLI se apps dekhna aur sync karna, plus offline manifest check (pehla command real):

```bash
kubernetes-validate -k 1.36.0 gitops/argocd/ems-stg.yaml rollouts/rollout.yaml
kubectl apply -n argocd -f gitops/argocd/
argocd app list
argocd app get ems-stg
argocd app diff ems-prod
argocd app sync ems-prod
```

## 11. Expected output

Offline validation — **real run**:

```terminal
#! recorded: kubernetes-validate 1.37.0 on samples/ems-advanced (academy workspace), 13 Dec 2026
$ kubernetes-validate -k 1.36.0 gitops/argocd/ems-stg.yaml rollouts/rollout.yaml; echo "exit=$?"
WARN gitops/argocd/ems-stg.yaml Couldn't find schema for kind Application with api version argoproj.io/v1alpha1 for kubernetes version 1.36
WARN rollouts/rollout.yaml Couldn't find schema for kind Rollout with api version argoproj.io/v1alpha1 for kubernetes version 1.36
exit=0
```

Teesri baar same sabak: CRDs (Gateway API, Prometheus Operator, ab Argo) ke liye CRD schemas (kubeconform catalog) ya `--dry-run=server` chahiye.

Argo CD — **simulated** (cluster nahi tha):

```terminal
$ argocd app list
NAME             CLUSTER                         NAMESPACE  PROJECT  STATUS     HEALTH   SYNCPOLICY  REPO                                        PATH             TARGET
argocd/ems-prod  https://kubernetes.default.svc  ems-prod   ems      OutOfSync  Healthy  Manual      https://github.com/contoso/ems-gitops.git   overlays/prod    main
argocd/ems-stg   https://kubernetes.default.svc  ems-stg    ems      Synced     Healthy  Auto-Prune  https://github.com/contoso/ems-gitops.git   overlays/stg     main
$ argocd app diff ems-prod
===== apps/Deployment ems-prod/ems-api ======
<           image: emsacr.azurecr.io/ems-api:1.4.0@sha256:0000...
>           image: emsacr.azurecr.io/ems-api:1.5.0@sha256:1111...
```

`ems-prod` OutOfSync = Git mein naya version merge ho chuka, prod abhi sync nahi hua (manual policy) — yahi approval gate hai.

## 12. Common errors and solutions

```callout-mistake
Galti: selfHeal on aur on-call ne incident mein `kubectl scale` kiya — 3 minute mein wapas
Kyun: Argo CD ne drift theek kar diya (Git mein replicas purane).
Solution: Emergency change bhi Git mein (fast PR), ya app ka auto-sync temporarily disable — documented process.
```

```callout-mistake
Error: Application "ComparisonError: ... permission denied / repository not accessible"
Kyun: Argo CD ke paas config repo read access nahi (private repo).
Solution: Repo credential (GitHub App / deploy key read-only) Argo CD mein add karo.
```

```callout-mistake
Galti: Secrets plain YAML mein GitOps repo mein
Kyun: "Sab Git mein" ko galat samjha.
Solution: External Secrets / Key Vault CSI; Git mein sirf references.
```

## 13. Industry-level usage

- Kubernetes deployments ka dominant pattern GitOps (Argo CD sabse popular, Flux close second).
- Platform teams ApplicationSets se har team/cluster ke apps generate karti hain.
- AKS + Flux extension managed GitOps; Azure Arc clusters (on-prem) bhi same tareeke se.
- GitOps + progressive delivery (Argo Rollouts) + policy (Kyverno) = modern Kubernetes delivery stack.

## 14. Best practices

- App repo aur config repo alag; config repo pe branch protection + approvals.
- stg automated (prune + selfHeal), prod controlled.
- AppProjects se blast radius limit.
- Secrets Git ke bahar (references only).
- Argo CD SSO + RBAC; read-only default.
- Sync failures ke notifications; health checks meaningful (probes).

## 15. Beginner interview questions

### Q1. GitOps kya hai?
Git ko desired state ka source of truth banake cluster agent se continuously pull aur reconcile karna.

### Q2. Push vs pull deployment ka farak?
Push mein CI cluster pe apply karta hai (creds CI mein); pull mein cluster ka agent Git se kheench ke apply karta hai.

### Q3. Argo CD ka selfHeal kya karta hai?
Cluster mein manual changes (drift) ko wapas Git state pe laata hai.

### Q4. Argo CD Application kya define karta hai?
Source (repo/path/revision) aur destination (cluster/namespace) aur sync policy.

## 16. Advanced interview questions

### Q1. App repo aur config repo alag kyun?
Alag access/approval rules, har code commit pe deploy noise nahi, config history saaf, aur CI config repo mein sirf scoped token se commit karta hai.

### Q2. GitOps mein rollback kaise?
Config repo mein `git revert` (ya previous tag pe PR); Argo CD sync karta hai. Argo CD UI rollback temporary hai — Git ko bhi revert karna zaroori.

### Q3. Argo CD vs Flux kab?
Argo CD: UI-heavy multi-team, app-centric visibility, SSO/RBAC; Flux: lightweight, CLI/Git-native automation, Azure-managed extension; dono CNCF graduated.

## 17. Hands-on assignment

- [ ] kind pe Argo CD install karke `gitops/` folder ko apni GitHub repo mein daal ke ems-stg Application banao.
- [ ] `kubectl scale` se drift banao aur selfHeal dekho.
- [ ] prod Application ko manual rakh ke OutOfSync → sync flow practice karo.
- [ ] Flux bootstrap karke same overlay deploy karo aur dono tools compare karo.

## 18. Revision notes

- GitOps: declarative, versioned, pulled, continuously reconciled.
- Argo CD v3.6.6 (Application, AppProject, sync/health); Flux v2.10.2 (AKS extension).
- syncPolicy: automated, prune, selfHeal; prod manual.
- App repo vs config repo; CI sirf config commit karta hai.
- Secrets Git ke bahar; rollback = git revert.
- CRDs offline validator WARN (real); Argo outputs simulated.
