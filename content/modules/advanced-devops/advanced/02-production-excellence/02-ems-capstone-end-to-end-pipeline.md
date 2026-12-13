---
slug: ems-capstone-end-to-end-pipeline
title: EMS capstone — commit se production tak poori secure, observable release pipeline
module: advanced-devops
difficulty: advanced
order: 2
estimatedMinutes: 75
prerequisites: [production-troubleshooting, ems-monitoring-stack]
projectStep: 16
officialDocs:
  - https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions
  - https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations
  - https://argo-cd.readthedocs.io/en/stable/
  - https://argoproj.github.io/argo-rollouts/
  - https://dora.dev/guides/dora-metrics/
  - https://docs.zizmor.sh/
lastVerified: 2026-12-13
---

## 1. What is it?

Ye **EMS project ka step 16 — capstone** hai. Pichle 15 steps mein banaye saare tukde ek **end-to-end release system** mein jud jaate hain:

`git push` → build + test (.NET 10) → container image (ACR, OIDC login) → **SBOM + vulnerability scan + provenance attestation** → GitOps repo mein **staging** bump → Argo CD sync → smoke test → **approval** → prod promote → **Argo Rollouts canary** (Prometheus analysis) → monitoring/alerts → **DORA metrics** se delivery performance measure.

File: `samples/ems-advanced/capstone/.github/workflows/ems-release.yml` (saare actions commit SHA pe pinned). Is lesson mein real runs:

1. `actionlint` + `zizmor` se workflow ki **pehli version** mein mili problems (shellcheck warning, 2 high + 2 medium security findings), aur **fix ke baad** clean result.
2. `dora_metrics.py` se EMS ke 30 din ke prod deployments ke 5 DORA metrics.

Saath mein poore EMS safar ka recap — har step kis module mein bana aur capstone mein kahan fit hota hai.

## 2. Why do we need it?

- Alag-alag tools seekhna ek baat hai; unhe ek **bharosemand, secure, repeatable** release flow mein jodna asli DevOps skill hai — interviews mein yahi poocha jaata hai ("apni CI/CD end to end samjhao").
- Ek bhi kamzor kadi (unpinned action, long-lived secret, bina approval prod, bina rollback) poore system ko kamzor kar deti hai.
- Measure nahi karoge to sudhar nahi hoga — DORA metrics.

## 3. What problem does it solve?

1. **Speed with safety** — har commit production-ready path pe; risky changes canary se chhote blast radius mein.
2. **Supply-chain trust** — kya deploy hua, kahan se bana, kya andar hai (digest, SBOM, attestation).
3. **No secrets in CI** — Azure OIDC, short-lived GitHub App tokens.
4. **Auditability** — GitOps commits = deployment history; environments = approvals record.
5. **Continuous improvement** — DORA numbers se bottleneck dikhte hain.

## 4. Simple Hinglish explanation

**Pipeline ke stages aur unke "kyun":**

- **build-test** — `dotnet test`; `persist-credentials: false` (checkout token disk pe na rahe — zizmor ka "artipacked" finding).
- **image** — `id-token: write` sirf is job mein (OIDC + attestation); image tag `${{ github.sha }}`, aage hamesha **digest** se refer; Trivy CRITICAL pe fail; CycloneDX SBOM; `actions/attest` se signed provenance. Environment `build` (federated credential sirf is environment ke liye).
- **deploy-stg** — GitHub **App** token (`permission-contents: write`, sirf `ems-gitops` repo) — PAT nahi; `kustomize edit set image` se `tag@digest`; Argo CD auto-sync (selfHeal); smoke loop `/health/ready`.
- **promote-prod** — `environment: prod` (required reviewers, wait timer) → `promote.py --write` (stg ka exact digest prod overlay mein — rebuild nahi) → Argo CD prod (manual sync policy ya auto) → Argo Rollouts canary 10% → analysis → 50% → analysis → 100%.

**Security hardening ka real sabak:** pehli version mein zizmor ne bataya: (a) GitHub App token ke permissions limit nahi the — token ko App ki saari permissions mil jaati; (b) checkout credentials `.git/config` mein persist ho rahe the — baad ke steps/artifacts se leak ho sakte. Fix: `permission-contents: write` + `persist-credentials: false` + push explicit token URL se. Aur actionlint ka shellcheck: unused loop variable `i` → `_`.

**DORA (2024+ model, 5 metrics):** throughput — deployment frequency, lead time for changes, failed deployment recovery time; instability — change fail rate, rework rate. Elite/low labels se zyada zaroori: **apna trend** improve ho raha hai ya nahi.

## 5. Normal-life example

```analogy
Factory assembly line: raw material → parts → quality check → packing → dispatch → customer
  build-test → image → scan/SBOM/attest → GitOps stg → approval → canary prod
Har packet pe batch number + ingredient list + quality seal → digest + SBOM + provenance
Pehle ek dukaan mein naya product, phir poore shehar mein → canary
Monthly factory report: kitna maal, kitni der, kitna wapas aaya → DORA metrics
```

Farak: factory line saal mein ek baar redesign hoti hai; pipeline ko har hafte sudharna normal hai — workflow bhi code hai, review aur lint ke saath.

## 6. Software development example

Workflow ke important hisse (poori file samples mein):

```yaml
permissions:
  contents: read            # default minimum; jobs zarurat pe badhate hain

jobs:
  image:
    environment: build
    permissions:
      contents: read
      id-token: write       # Azure OIDC + attestation signing
      attestations: write
    steps:
      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0
        with: { push: true, tags: "${{ env.IMAGE }}:${{ github.sha }}", sbom: true, provenance: mode=max }
      - uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with: { image-ref: "${{ env.IMAGE }}@${{ steps.push.outputs.digest }}", severity: CRITICAL, exit-code: "1" }

  deploy-stg:
    steps:
      - uses: actions/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc # v3.4.0
        with:
          repositories: ems-gitops
          permission-contents: write     # zizmor fix #1
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false     # zizmor fix #2
```

`promote.py` (GitOps repo ke andar `scripts/` mein bhi copy honi chahiye) stg overlay ka `newTag` + `digest` prod overlay mein copy karta hai — pichle GitOps lesson mein real diff dekha tha.

**Poora EMS safar (step → module):**

```text
 1-2  Projects, MVC, SQL/DB2 data, Web API     → Visual Studio
 3-4  Repo, .gitignore, PRs, reviews           → Git/GitHub
 5    Dockerfile line by line, unit tests      → Docker / VS
 6-7  Image build/tag/run, compose (API+SQL)   → Docker
 8    Build + test + artifacts/caching in CI   → GitHub Actions
 9    Docker build & push in CI                → GitHub Actions
10    SonarQube quality gate                   → SonarQube
11    CD to Azure with OIDC                    → Azure
12    EMS environment with Bicep               → Azure
13    Kubernetes manifests                     → Kubernetes
14    Helm chart                               → Helm
15    Monitoring stack (metrics, alerts)       → Prometheus/Grafana
16    End-to-end secure release + DORA         → Advanced DevOps (ye lesson)
```

## 7. Architecture diagram

Diagram poore capstone release flow ko commit se production aur feedback loop tak dikhata hai.

```mermaid
flowchart LR
    DEV["git push (main)"] --> BT["build-test: dotnet test"]
    BT --> IMG["image: OIDC → ACR push (sha, digest)"]
    IMG --> SEC["Trivy (CRITICAL gate) + SBOM + attest provenance"]
    SEC --> STG["GitOps stg bump (App token) → Argo CD sync"]
    STG --> SMOKE["Smoke test /health/ready"]
    SMOKE --> APPROVE{"prod environment approval"}
    APPROVE --> PROMO["promote.py: same digest → prod overlay"]
    PROMO --> CANARY["Argo Rollouts canary 10% → analysis → 50% → 100%"]
    CANARY --> MON["Prometheus/Grafana SLOs + alerts"]
    MON -.->|"analysis fail → abort"| CANARY
    MON --> DORA["DORA metrics (deployments.json)"]
    DORA -.->|"improve"| DEV
```

## 8. Step-by-step working process

```visual-steps
1. Workflow lint: actionlint (syntax + shellcheck) aur zizmor (security) — PR pe hi
2. Findings fix: token permissions, persist-credentials, unused vars; dobara lint clean
3. Azure: federated credentials (environment build/prod), ACR RBAC (AcrPush), no secrets
4. GitOps repo: GitHub App with contents:write sirf ems-gitops pe; branch protection
5. GitHub environments: stg (auto), prod (required reviewers + wait timer)
6. Argo CD apps + Argo Rollouts canary with Prometheus AnalysisTemplate
7. Deployments log karo (deployments.json / API) aur dora_metrics.py har mahine
```

## 9. Installation and configuration

- **actionlint** (free, Go binary; real run 1.7.12) aur **zizmor** (free, `pip install zizmor`; `--offline` mode online audits skip karta hai).
- GitHub: environments + required reviewers public repos pe free; private repos mein plan ke hisaab se (GitHub docs check karo). Artifact attestations: public repos sab plans; private repos Enterprise Cloud.
- Azure: Entra ID app/managed identity + federated credentials (free); ACR (Basic/Standard/Premium paid).
- Argo CD v3.6.6, Argo Rollouts v1.11.0 (free, CNCF); AKS (paid compute).
- **Is workspace mein**: actionlint/zizmor/dora_metrics real; poora pipeline GitHub/Azure pe **run nahi hua** — wo tumhare repo aur subscription mein chalega.

## 10. Practical commands and code

Workflow lint aur DORA report:

```bash
actionlint .github/workflows/ems-release.yml; echo "exit=$?"
zizmor --offline .github/workflows/ems-release.yml
python3 scripts/dora_metrics.py capstone/deployments.json 30
# GitHub pe attestation verify (image deploy se pehle / admission policy mein)
gh attestation verify oci://acremsprod.azurecr.io/ems-api@sha256:<digest> --owner contoso
```

## 11. Expected output

**Real run 1 — pehli version** (actionlint 1.7.12, zizmor offline, dora_metrics):

```terminal
#! recorded: actionlint + zizmor (first version of ems-release.yml) + dora_metrics.py, academy workspace, 13 Dec 2026
$ cd /tmp/cap
$ actionlint .github/workflows/ems-release.yml; echo "exit=$?"
.github/workflows/ems-release.yml:111:9: shellcheck reported issue in this script: SC2034:warning:1:1: i appears unused. Verify use (or export if used externally) [shellcheck]
    |
111 |         run: |
    |         ^~~~
exit=1
$ zizmor --offline .github/workflows/ems-release.yml 2>&1 | tail -4
    = tip: specify at least one `permission-<name>` input to limit the token's permissions
    = help: audit documentation → https://docs.zizmor.sh/audits/#github-app

9 findings (5 suppressed, 2 unsafe fixes): 0 informational, 0 low, 2 medium, 2 high
$ python3 /home/runner/ems-advanced/scripts/dora_metrics.py /home/runner/ems-advanced/capstone/deployments.json 30
prod deployments          : 11 in 30 days
deployment frequency      : 2.6 per week
lead time for changes     : median 19.6 h (p90-ish max 31.5 h)
change fail rate          : 2/11 = 18%
failed deploy recovery    : median 1.6 h
rework rate (unplanned)   : 2/11 = 18%
```

**Real run 2 — fixes ke baad** (`_` loop variable, `permission-contents: write`, `persist-credentials: false`, token URL se push):

```terminal
#! recorded: actionlint + zizmor on fixed ems-release.yml, academy workspace, 13 Dec 2026
$ cd /tmp/cap
$ actionlint .github/workflows/ems-release.yml; echo "exit=$?"
exit=0
$ zizmor --offline .github/workflows/ems-release.yml 2>&1 | tail -1
No findings to report. Good job! (5 suppressed)
```

DORA numbers padhna (`deployments.json` **sample data** hai — EMS team ka illustrative mahina, real company data nahi):

- 2.6 deploys/week, lead time median ~20 h — achha flow; max 31.5 h wale PRs kyun atke (review wait?) dekho.
- Change fail rate 18% aur rework 18% — har ~5 mein se ek deploy dikkat deta hai; canary analysis + better tests se kam karo.
- Recovery median 1.6 h — rollback automation (Rollouts abort, GitOps revert) se minutes tak la sakte ho.

## 12. Common errors and solutions

```callout-mistake
Galti: Staging aur prod ke liye alag-alag build (prod pe dobara docker build)
Kyun: Jo test hua wo deploy nahi hua — alag dependencies/base image aa sakti hai.
Solution: Build once, promote the same digest (promote.py) — tag nahi, digest.
```

```callout-mistake
Galti: GitOps repo pe push ke liye admin ka PAT secret mein
Kyun: Long-lived, broad token — leak hua to saari repos khatre mein.
Solution: GitHub App token, sirf ems-gitops, sirf contents:write, har run mein short-lived.
```

```callout-mistake
Galti: Workflow ko code ki tarah review/lint nahi kiya
Kyun: Real run mein 2 high + 2 medium security findings pehli version mein hi the.
Solution: actionlint + zizmor PR check; SHA pinning; Dependabot/Renovate se pins update.
```

## 13. Industry-level usage

- Yahi pattern (CI builds + signs, GitOps deploys, progressive delivery, SLO-based analysis) bade .NET/Azure shops aur platform teams mein standard hai.
- Internal developer platforms (Backstage templates) naye services ko ye pipeline "golden path" ke roop mein dete hain.
- Compliance teams SBOM + attestations + GitOps history ko audit evidence maanti hain.
- DORA metrics engineering leadership dashboards mein (team comparison nahi — trend).

## 14. Best practices

- Least privilege everywhere: workflow `permissions`, OIDC, App tokens.
- SHA-pinned actions; workflows lint (actionlint) + security audit (zizmor).
- Build once, promote digest; SBOM + provenance.
- GitOps for deploy, environments for approvals, canary + automated analysis for prod.
- Observability + runbooks ready before first prod deploy.
- DORA metrics monthly; experiments se improve.

## 15. Beginner interview questions

### Q1. Apni CI/CD pipeline ke stages batao.
Build+test → image build/push → scan/SBOM/attest → staging deploy (GitOps) → smoke test → approval → prod canary → monitoring.

### Q2. OIDC se Azure login ka fayda?
Koi long-lived secret GitHub mein nahi; short-lived token, federated credential specific repo/environment tak limited.

### Q3. DORA ke 5 metrics?
Deployment frequency, lead time for changes, failed deployment recovery time, change fail rate, rework rate.

### Q4. Image ko digest se kyun deploy karte hain?
Digest immutable hai; tag badla ja sakta hai — jo test hua wahi deploy ho.

## 16. Advanced interview questions

### Q1. zizmor ne GitHub App token aur checkout ke baare mein kya pakda aur kyun important?
App token bina `permission-*` inputs ke App ki saari permissions leta hai (over-privileged); checkout default credentials `.git/config` mein persist karta hai jo artifacts/baad ke steps se leak ho sakte. Fix: specific permission inputs aur `persist-credentials: false`.

### Q2. Prod mein sirf signed/attested images hi chalein — kaise enforce karoge?
Kyverno `verifyImages` / Ratify + Azure Policy ya `gh attestation verify` gate; policy specific issuer/workflow identity (repo, branch) maange; GitOps mein sirf digests.

### Q3. Change fail rate 18% hai — kya karoge?
Failures categorize karo (config, migration, code, dependency), tests/contract tests jodo, canary analysis metrics improve karo, chhote batches, feature flags, expand-contract migrations; trend track karo.

## 17. Hands-on assignment

- [ ] Apni repo mein `ems-release.yml` daalo, actionlint + zizmor PR check banao.
- [ ] Azure federated credentials (environment `build`, `prod`) aur ek GitHub App banao (contents:write sirf gitops repo).
- [ ] kind/AKS pe Argo CD + Rollouts install karke stg → prod canary flow chalao.
- [ ] Apne team ke 30 din ke deployments `deployments.json` format mein likho aur `dora_metrics.py` chalao.

## 18. Revision notes

- EMS step 16: commit → test → image (OIDC) → Trivy/SBOM/attest → GitOps stg → smoke → approval → digest promote → canary → monitor → DORA.
- Real: pehli version actionlint exit=1 (SC2034), zizmor 2 high + 2 medium; fixed version dono clean.
- Fixes: `_` loop var, `permission-contents: write`, `persist-credentials: false`, token URL push.
- DORA (sample data): 2.6/week, lead 19.6 h, CFR 18%, recovery 1.6 h, rework 18%.
- Build once, promote digest; least privilege; SHA pins.
