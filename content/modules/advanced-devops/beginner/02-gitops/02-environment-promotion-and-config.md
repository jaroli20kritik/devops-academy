---
slug: environment-promotion-and-config
title: Environment promotion — Kustomize overlays, immutable images, promotion PRs aur config drift
module: advanced-devops
difficulty: beginner
order: 2
estimatedMinutes: 55
prerequisites: [gitops-with-argo-cd]
projectStep: null
officialDocs:
  - https://kubectl.docs.kubernetes.io/references/kustomize/kustomization/images/
  - https://argo-cd.readthedocs.io/en/stable/user-guide/best_practices/
  - https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment
  - https://12factor.net/config
lastVerified: 2026-12-13
---

## 1. What is it?

**Environment promotion** = ek tested artifact ko dev → stg → prod tak aage badhana, **bina dobara build kiye**. Principle: **build once, deploy many**. Jo image stg mein test hui, exactly wahi (same digest) prod mein jaani chahiye — sirf config (replicas, hostnames, feature flags) environment ke hisaab se badalti hai.

GitOps mein promotion ek **Git change** hai: prod overlay mein image tag/digest ko stg wali value pe set karna — PR ke through, approval ke saath. EMS ka `scripts/promote.py` yahi karta hai: stg overlay ka tag + digest padh ke prod overlay ka diff banata hai.

Config layering:

- **Base** — sab environments mein common (Deployment, Service, probes, securityContext).
- **Overlays** — sirf differences: namespace, image tag/digest, HPA min/max, ConfigMap values.
- Kustomize `images:` transformer aur JSON patches; Helm mein `values-stg.yaml`/`values-prod.yaml` (Kubernetes module).

## 2. Why do we need it?

- "Stg mein chal raha tha, prod mein toota" — aksar alag build, alag config ya alag dependency version ki wajah se.
- Har environment ke liye alag full YAML copies = drift.
- Prod change ka approval aur audit chahiye (kisne, kab, kya promote kiya).
- Rollback = pichla known-good digest.

## 3. What problem does it solve?

1. **Artifact immutability** — digest se same bytes har jagah.
2. **Config DRY** — base + small overlays.
3. **Controlled promotion** — PR + required reviewers + environment protection.
4. **Visibility** — Git diff = exactly kya badlega prod mein.
5. **Fast rollback** — revert promotion commit.

## 4. Simple Hinglish explanation

**Tag vs digest:** tag (`1.5.0`) mutable hai — koi same tag pe naya image push kar sakta hai. Digest (`sha256:...`) content ka hash — immutable. Overlay mein dono rakho: tag padhne ke liye, digest guarantee ke liye. Kustomize `images` transformer final image ko `repo:tag@digest` mein badal deta hai.

**Kya environment-specific hona chahiye, kya nahi:**

- Environment-specific: replicas/HPA, resources (prod bade), hostnames, log level, external endpoints (stg SQL vs prod SQL), feature flags.
- Same hona chahiye: image digest (promotion ke baad), probes, securityContext, ports — ye app ka hissa hain; inhe environment pe alag karna "stg pass, prod fail" ka nuskha.

**Promotion strategies:**

- **Manual PR** (EMS): pipeline ya engineer `promote.py --write` chala ke PR kholta hai; reviewers approve; merge → Argo CD (prod manual sync ya pipeline sync).
- **Automated with gates**: stg pe smoke + SLO checks pass → bot PR auto-merge (Kargo, Argo CD Image Updater, Flux image automation, Codefresh GitOps).
- **Environment branches** (`env/stg`, `env/prod`) — merge conflicts aur drift ki wajah se avoid karo; folders/overlays on main better.

**Config ke teen layers socho:** (1) build-time config jo image ke andar hai (appsettings.json defaults) — har environment mein same; (2) deploy-time config jo overlays/values se aata hai (ConfigMap, replicas, hostnames) — environment-specific aur Git mein reviewable; (3) runtime/secret config jo Key Vault ya App Configuration se aata hai (connection strings, feature flags jo bina deploy ke toggle hon). Jab bhi koi naya setting add karo, pehle decide karo wo kis layer ka hai. Galat layer chunne se ya to har environment ke liye naya image banana padta hai, ya secrets Git mein aa jaate hain.

**Database aur promotion:** app image promote karna aasaan hai, lekin agar naye version ko schema change chahiye to migration bhi saath mein promote honi chahiye — aur wo backward compatible honi chahiye taaki rollback ho sake. Ye expand/contract pattern agle chapter mein real PostgreSQL demo ke saath hai.

**Config drift detect:** Argo CD OutOfSync, `kustomize build overlays/prod | kubectl diff -f -`, aur stg vs prod overlays ka periodic diff review.

## 5. Normal-life example

```analogy
Factory mein ek hi batch ki dawai (batch number)          → image digest (build once)
Alag shehron ke packaging label (Hindi/Tamil)              → overlays (env config)
Quality lab approval ke baad hi godam se dukaan tak        → promotion PR + approval
Recall: batch number se exactly kaunsa stock wapas         → rollback to previous digest
Har shehar mein alag formula se dawai banana               → har env ke liye alag build (galat)
```

Farak: dawai ka batch recall mein hafte lagte hain; GitOps rollback ek revert commit hai.

## 6. Software development example

EMS overlays (`samples/ems-advanced/gitops/overlays/`):

```yaml
# overlays/stg/kustomization.yaml
namespace: ems-stg
resources: [../../base]
images:
  - name: emsacr.azurecr.io/ems-api
    newTag: "1.5.0"
    digest: sha256:1111111111111111111111111111111111111111111111111111111111111111
patches:
  - target: { kind: HorizontalPodAutoscaler, name: ems-api }
    patch: |
      - op: replace
        path: /spec/maxReplicas
        value: 3
```

Prod overlay abhi `1.4.0` pe hai aur HPA 3–10. Promotion script stg ka tag + digest prod mein copy karta hai — sirf image lines, HPA patches environment-specific hi rehte hain.

Promotion workflow (GitHub Actions, sketch):

```yaml
on:
  workflow_dispatch:
jobs:
  promote:
    runs-on: ubuntu-latest
    environment: prod-promotion       # required reviewers
    steps:
      - uses: actions/checkout@<sha>
      - run: python3 scripts/promote.py gitops --write
      - run: |
          git switch -c promote/ems-$(date +%Y%m%d%H%M)
          git commit -am "prod: promote ems-api from stg"
          git push origin HEAD
          gh pr create --fill --label promotion
```

## 7. Architecture diagram

Diagram ek image ka environments ke beech safar dikhata hai — build ek baar, config overlays alag.

```mermaid
flowchart LR
    BUILD["CI build once: ems-api@sha256:1111"] --> STG["overlays/stg: tag 1.5.0 + digest 1111"]
    STG -->|"Argo CD auto-sync"| CSTG["AKS ems-stg (maxReplicas 3)"]
    CSTG -->|"smoke + SLO checks pass"| PR["Promotion PR: prod image → 1.5.0@1111"]
    PR -->|"review + approval"| PROD["overlays/prod (minReplicas 3, max 10)"]
    PROD -->|"sync (manual / canary)"| CPROD["AKS ems-prod"]
    BASE["base/ (Deployment, Service, probes, securityContext)"] --> STG
    BASE --> PROD
```

## 8. Step-by-step working process

```visual-steps
1. CI ek baar build → digest output
2. CI stg overlay mein tag + digest commit → Argo CD sync stg
3. Smoke tests + stg SLO/dashboard check (error rate, p95)
4. `promote.py` se prod overlay diff → PR (sirf image lines)
5. Reviewers approve (environment protection); merge
6. Prod sync (canary — agla chapter) + monitoring
7. Problem → revert promotion commit (previous digest)
```

## 9. Installation and configuration

- Kustomize: kubectl ke andar (`kubectl kustomize`) ya standalone binary; GitHub runners pe pre-installed.
- GitHub environments: required reviewers, wait timer, deployment branches (GitHub Actions module).
- Promotion tools (optional): **Kargo** (Akuity, open source) — stages/freight model; Argo CD Image Updater; Flux image automation.
- Script: `scripts/promote.py` (Python + PyYAML).

## 10. Practical commands and code

Promotion diff (real) aur render/diff commands (cluster wali machine pe):

```bash
python3 scripts/promote.py gitops
python3 scripts/promote.py gitops --write
kubectl kustomize gitops/overlays/prod | grep image:
kubectl kustomize gitops/overlays/prod | kubectl diff -f -
```

## 11. Expected output

Promotion diff — **real run**:

```terminal
#! recorded: scripts/promote.py on samples/ems-advanced/gitops (academy workspace), 13 Dec 2026
$ python3 scripts/promote.py gitops; echo "exit=$?"
--- a/overlays/prod/kustomization.yaml
+++ b/overlays/prod/kustomization.yaml
@@ -5,8 +5,8 @@
   - ../../base
 images:
   - name: emsacr.azurecr.io/ems-api
-    newTag: "1.4.0"            # prod abhi pichla version — promotion PR isse 1.5.0 karegi
-    digest: sha256:0000000000000000000000000000000000000000000000000000000000000000
+    newTag: "1.5.0"
+    digest: sha256:1111111111111111111111111111111111111111111111111111111111111111
 patches:
   - target: { kind: HorizontalPodAutoscaler, name: ems-api }
     patch: |
exit=0
```

Diff mein sirf image tag aur digest badle — prod ka HPA (min 3, max 10) patch waise ka waisa. Reviewer ko exactly dikhta hai kya prod mein jaayega. (Script line ka comment bhi hata deta hai — chhoti side effect, review mein dikh jaati hai.)

Kustomize render — **simulated** (kubectl/kustomize yahan nahi tha):

```terminal
$ kubectl kustomize gitops/overlays/prod | grep image:
        image: emsacr.azurecr.io/ems-api:1.5.0@sha256:1111111111111111111111111111111111111111111111111111111111111111
```

## 12. Common errors and solutions

```callout-mistake
Galti: Prod ke liye CI mein dobara `docker build` (same Git SHA)
Kyun: Base image ya dependency beech mein badal gayi to bytes alag — "same version" alag behaviour.
Solution: Build once; promotion sirf digest copy karta hai.
```

```callout-mistake
Galti: Environment branches (`env/prod` branch) jahan merges se config aage jaata hai
Kyun: Merge conflicts, cherry-picks, branches mein drift.
Solution: Main branch pe overlays/folders; promotion = small PR.
```

```callout-mistake
Error: Kustomize — "no matches for Id HorizontalPodAutoscaler.v2.autoscaling/ems-api"
Kyun: Patch target ka naam/kind base se match nahi (resource rename hua).
Solution: `kubectl kustomize` CI mein render karo taaki patch errors PR pe pakde jaayein.
```

Ek aur practical baat: promotion PR ke description mein evidence jodo — stg deploy ka link, smoke test result, dashboard screenshot ya SLO numbers, aur security scan summary. Reviewer ko "approve" dabane se pehle sab ek jagah dikhe; audit ke waqt bhi yahi PR proof ban jaata hai. Ye evidence bot khud generate kar sakta hai.

## 13. Industry-level usage

- "Build once, deploy many" + digest pinning supply-chain best practice (SLSA).
- Promotion PRs with automated evidence (test results, SLO snapshot) — compliance-friendly.
- Kargo/Codefresh/Argo CD ecosystem promotion automation badh raha hai.
- Config drift reviews quarterly audits ka hissa.

## 14. Best practices

- Immutable artifacts: digest everywhere.
- Base mein app behaviour, overlays mein sirf environment differences.
- Promotion = small reviewed PR; auto-merge sirf strong gates ke saath.
- Render + diff CI mein.
- Environment branches avoid.
- Rollback path documented (revert commit).

## 15. Beginner interview questions

### Q1. "Build once, deploy many" ka matlab?
Ek artifact (image digest) build karke wahi har environment mein deploy; sirf config badle.

### Q2. Tag aur digest mein farak?
Tag mutable label hai; digest image content ka immutable hash.

### Q3. Kustomize overlay kya hai?
Base resources ke upar environment-specific changes (namespace, images, patches).

### Q4. GitOps mein promotion kaise hota hai?
Config repo mein target environment ka image/config update karne wala reviewed commit/PR.

## 16. Advanced interview questions

### Q1. Kaun si config environment-specific nahi honi chahiye aur kyun?
Probes, securityContext, ports, image — ye app behaviour hain; inhe alag karne se stg testing prod ko represent nahi karti.

### Q2. Automated promotion ke gates kya hone chahiye?
Stg smoke tests, SLO/error-rate window, security scan clean, change freeze calendar, aur prod pe progressive rollout with automatic abort.

### Q3. Multi-region prod mein promotion order?
Ek region (canary region) pehle, bake time + metrics, phir baaki regions waves mein — blast radius control.

## 17. Hands-on assignment

- [ ] `promote.py gitops` chalao, phir `--write` ke baad `git diff` dekho.
- [ ] Prod overlay mein ConfigMap patch add karo (log level Warning) aur render karke verify karo.
- [ ] Ek promotion workflow banao jo PR khole (gh CLI) aur `environment` approval maange.
- [ ] stg vs prod overlays ka diff likh ke batao kaun se differences justified hain.

## 18. Revision notes

- Build once, deploy many; digest = immutable.
- Base (behaviour) + overlays (env differences).
- Promotion = config repo PR (image lines), approval, sync.
- Real: promote.py diff — sirf tag + digest badle.
- Environment branches avoid; render/diff in CI.
- Rollback = revert promotion commit.
