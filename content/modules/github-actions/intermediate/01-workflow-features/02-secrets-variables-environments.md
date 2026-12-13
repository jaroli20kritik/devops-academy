---
slug: secrets-variables-environments
title: Secrets, variables, environments aur GITHUB_TOKEN permissions
module: github-actions
difficulty: intermediate
order: 2
estimatedMinutes: 50
prerequisites: [triggers-filters-matrix-concurrency, secrets-and-supply-chain-security]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables
  - https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
  - https://docs.github.com/en/actions/tutorials/authenticate-with-github_token
  - https://docs.zizmor.sh/audits/
lastVerified: 2026-12-11
---

## 1. What is it?

Workflow ko bahar ki duniya se baat karne ke liye configuration aur credentials chahiye. GitHub mein chaar cheezein:

| Cheez | Kya rakhte ho | Logs mein | Context |
| --- | --- | --- | --- |
| **Secrets** | Passwords, API keys, connection strings | Masked (`***`) | `${{ secrets.NAME }}` |
| **Variables** | Non-secret config: app name, region, client IDs | Plain dikhti | `${{ vars.NAME }}` |
| **Environments** | `staging`, `production` — apne secrets / variables + protection rules (approval, branch limit) | — | job pe `environment: production` |
| **GITHUB_TOKEN** | Har job ke liye GitHub ka auto-generated short-lived token | Masked | `${{ secrets.GITHUB_TOKEN }}` / `github.token` |

Levels: **organization** → **repository** → **environment**. Same naam ho to sabse specific (environment) jeet-ta hai.

## 2. Why do we need it?

- EMS deploy ko Azure details, SQL connection strings, SonarQube token chahiye — YAML mein likhna = Git history mein hamesha ke liye leak (Git module mein dekha tha).
- Staging aur production ki values alag; same workflow, alag environment.
- Production deploy pe kisi senior ka approval chahiye — environment protection rule.
- `GITHUB_TOKEN` ke default permissions zyada hon to ek compromised step tumhari repo mein code push kar sakta hai.

## 3. What problem does it solve?

1. **Credential leak** → encrypted storage + log masking.
2. **Config duplication** → variables ek jagah, saare workflows mein.
3. **Environment separation** → production secrets sirf production jobs ko.
4. **Least privilege** → `permissions:` se token ki taaqat minimum.
5. **Change control** → approvals, wait timers, branch restrictions.

## 4. Simple Hinglish explanation

**Secrets ke rules:**

- Settings → Secrets and variables → Actions mein banao (ya `gh secret set`). Ek baar save hone ke baad value **wapas nahi dikhti** — sirf update / delete.
- Size limit 48 KB per secret.
- Logs mein exact value `***` ban jaati hai. Lekin agar step ne value ko **badal** diya (base64, reverse, JSON ke andar escape) to masking kaam nahi karti.
- **Fork se aaye PRs** (`pull_request`) ko secrets nahi milte, aur unka `GITHUB_TOKEN` read-only hota hai. Dependabot PRs ko Actions secrets ki jagah alag **Dependabot secrets** milte hain.
- Secret `if:` mein seedha use nahi hota — pehle `env:` mein daal ke `env.X != ''` check karo.

**Variables:** `vars.AZURE_CLIENT_ID`, `vars.WEBAPP_NAME` — ID secret nahi hai (OIDC mein password hi nahi hota), isliye variable.

**Environments:**

- Settings → Environments → `production` → **Required reviewers** (max 6 log / teams), **Prevent self-review**, **Wait timer**, **Deployment branches and tags** (sirf `main` deploy kar sake).
- Plan limits (GitHub docs, Dec 2026): Free / Pro / Team pe required reviewers aur wait timer **sirf public repos** mein; private repos mein inke liye **Enterprise** chahiye. Private repos mein environment secrets ke liye Pro / Team / Enterprise.

**GITHUB_TOKEN permissions:** scopes jaise `contents`, `packages`, `pull-requests`, `issues`, `id-token`, `attestations`, `checks`, `actions` — har ek `read` / `write` / `none`. Workflow ya job pe `permissions:` likha to **jo list mein nahi wo `none`**. Repo setting "Workflow permissions" mein default read-only rakho.

## 5. Normal-life example

```analogy
Bank ke locker ki chaabi (dikhti nahi, sirf use)     → Secret
Notice board pe branch ka timing                      → Variable
Strong room: alag register, manager ka sign           → Environment (production) + approval
Visitor badge — sirf aaj, sirf ground floor           → GITHUB_TOKEN (short-lived, scoped permissions)
Guard ko "sab floors" ka badge dena                   → permissions: write-all (galat)
```

Farak: bank ka badge guard haath se check karta hai; GitHub token ki permissions YAML mein likhi hoti hain — likhna bhool gaye to default lagta hai, isliye explicit `permissions:` best practice hai.

## 6. Software development example

EMS `deploy.yml` (production job) — environment, variables, minimal permissions:

```yaml
permissions:
  contents: read

jobs:
  production:
    runs-on: ubuntu-latest
    environment:
      name: production            # approval + production variables
      url: ${{ steps.deploy.outputs.webapp-url }}
    permissions:
      contents: read
      id-token: write             # Azure OIDC login ke liye
    steps:
      - uses: azure/login@v3
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
```

Secret ko shell tak safely pahunchana:

```yaml
      - name: DB migration (dry run)
        env:
          CONN: ${{ secrets.EMS_DB_CONNECTION }}
        run: ./scripts/migrate.sh --dry-run    # script $CONN padhti hai, print nahi karti

      - name: Sonar token set hai?
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
        if: env.SONAR_TOKEN != ''
        run: echo "Sonar analysis chalega"
```

Docker image push ke liye sirf us job ko `packages: write` (`docker-publish.yml`), baaki sab read.

## 7. Architecture diagram

```mermaid
flowchart TB
    Org["Org secrets / variables (SONAR_HOST_URL)"] --> Repo["Repo secrets / variables (CI_SQL_SA_PASSWORD, AZURE_TENANT_ID)"]
    Repo --> Stg["Environment: staging (WEBAPP_NAME = ems-api-stg)"]
    Repo --> Prod["Environment: production (WEBAPP_NAME = ems-api-prod, required reviewers, main only)"]
    Job1["job: staging (environment: staging)"] --> Stg
    Job2["job: production (environment: production)"] -->|"approval ke baad"| Prod
    Tok["GITHUB_TOKEN (har job ke liye naya, permissions: block se scoped)"] --> Job1
    Tok --> Job2
```

Job jis environment ko refer kare, usi ke secrets / variables milte hain; specific level generic level ko override karta hai.

## 8. Step-by-step working process

```visual-steps
1. Repo → Settings → Actions → General → Workflow permissions → "Read repository contents and packages permissions" chuno
2. Settings → Secrets and variables → Actions → Variables tab: AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID banao
3. Settings → Environments → New environment "staging": variables AZURE_CLIENT_ID, WEBAPP_NAME (staging values)
4. Environment "production": same variable naam, production values; Required reviewers mein apni team; Prevent self-review on; Deployment branches → Selected → main
5. Workflows mein top pe `permissions: contents: read`, jobs mein sirf zaroori write scopes
6. `zizmor` / `actionlint` se check karo ki koi job default (broad) permissions pe to nahi
7. Pehla deploy chalao — production job "Waiting for review" pe rukegi; reviewer Actions page se Approve karega
```

## 9. Installation and configuration

```bash
# GitHub CLI se (repo folder ke andar)
gh secret set CI_SQL_SA_PASSWORD                 # value prompt pe type karo, history mein nahi jaati
gh variable set AZURE_TENANT_ID --body "<tenant-guid>"
gh secret set WEBHOOK_KEY --env production
gh secret list
gh variable list
```

- Secret ko command line argument (`--body "pass123"`) se dena shell history mein chhod deta hai — prompt ya file (`< file`) better.
- `zizmor` (free, open source workflow security linter): `pip install zizmor`. Ye permissions, injection, unpinned actions jaise risks batata hai.
- Org level secrets ko "Selected repositories" tak limit karo.

## 10. Practical commands and code

Bina `permissions:` block wala workflow zizmor se check karna (bad example), aur EMS ke asli workflows:

```terminal
$ zizmor --offline --no-progress --color=never --format=plain bad-examples/insecure-and-broken.yml 2>/dev/null | grep -A1 '^warning\[excessive' | grep -v '^--$'
$ zizmor --offline --no-progress --color=never .github/workflows/ci.yml .github/workflows/docker-publish.yml 2>/dev/null | grep -c 'excessive-permissions'
```

Job-level permissions ka example:

```yaml
permissions: {}            # workflow level: kuch nahi
jobs:
  comment:
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write # sirf PR comment
    steps:
      - env:
          GH_TOKEN: ${{ github.token }}
          PR: ${{ github.event.pull_request.number }}
        run: gh pr comment "$PR" --repo "$GITHUB_REPOSITORY" --body "CI passed"
```

## 11. Expected output

```terminal
#! recorded: zizmor 1.33.1 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ zizmor --offline --no-progress --color=never --format=plain bad-examples/insecure-and-broken.yml 2>/dev/null | grep -A1 '^warning\[excessive' | grep -v '^--$'
warning[excessive-permissions]: overly broad permissions
  --> bad-examples/insecure-and-broken.yml:2:1
warning[excessive-permissions]: overly broad permissions
  --> bad-examples/insecure-and-broken.yml:10:3
warning[excessive-permissions]: overly broad permissions
  --> bad-examples/insecure-and-broken.yml:24:3
$ zizmor --offline --no-progress --color=never .github/workflows/ci.yml .github/workflows/docker-publish.yml 2>/dev/null | grep -c 'excessive-permissions'
0
```

Bad example mein koi `permissions:` nahi → workflow aur dono jobs pe warning. EMS ke `ci.yml` / `docker-publish.yml` mein explicit permissions → 0.

GitHub log mein masking (SIMULATED):

```terminal
$ echo "Connecting with $CONN"
Connecting with ***
```

## 12. Common errors and solutions

```callout-mistake
Error: "Resource not accessible by integration" (403) — release banate / PR comment karte
Kyun: GITHUB_TOKEN ke paas woh permission nahi (default read-only ya permissions block mein nahi).
Solution: Us job mein exact scope do: `contents: write` (release), `pull-requests: write` (comment).
```

```callout-mistake
Galti: Secret base64 karke log mein print kiya "debug" ke liye
Kyun: Masking sirf exact value pe; transformed value plain dikhti hai — leak.
Solution: Secrets kabhi print mat karo; derived value ho to `echo "::add-mask::$VAL"` pehle.
```

```callout-mistake
Galti: Production secrets repo level pe rakhe
Kyun: Koi bhi workflow / branch (jaise feature branch ka naya workflow) unhe padh sakta hai.
Solution: Production secrets `production` environment mein, deployment branches = main, reviewers.
```

```callout-mistake
Galti: `if: secrets.SONAR_TOKEN != ''` likha — workflow error
Kyun: `secrets` context `if:` mein directly allowed nahi.
Solution: `env:` mein map karo aur `if: env.SONAR_TOKEN != ''`.
```

## 13. Industry-level usage

- Cloud credentials ke liye ab long-lived secrets ki jagah **OIDC** (Azure / AWS / GCP) — deployment chapter mein. Secrets sirf un systems ke liye jo OIDC support nahi karte.
- Badi companies org-level "Workflow permissions: read" enforce karti hain.
- Production environment pe 2 reviewers, prevent self-review, aur change window ke liye custom deployment protection rules (ServiceNow / Jira integration jaise apps).
- Secret rotation calendar + GitHub secret scanning / push protection (Git module).

## 14. Best practices

- Top pe `permissions: contents: read` (ya `{}`), job mein minimum write.
- Secret vs variable: jo leak hone pe nuksaan kare → secret; IDs, URLs, names → variable.
- Environment-specific values environment mein; naam same rakho (`WEBAPP_NAME`) taaki YAML same rahe.
- Secrets `env:` se scripts ko, kabhi command-line args mein nahi (process list mein dikh sakte hain).
- `GITHUB_TOKEN` se kaam ho to Personal Access Token mat banao.
- Har quarter secrets ki list review + rotate.

## 15. Beginner interview questions

### Q1. Secret aur variable mein farak?
Secret encrypted aur logs mein masked (passwords, keys); variable plain config (names, IDs, URLs).

### Q2. GITHUB_TOKEN kya hai?
Har job ke liye GitHub ka auto-generated, short-lived token jo repo pe actions (checkout, release, comment) karne deta hai; permissions `permissions:` se control.

### Q3. Environment ka use kya hai?
Deployment target (staging / production) — apne secrets / variables aur protection rules jaise approvals ke saath.

### Q4. Fork PRs ko secrets milte hain?
Nahi (`pull_request` event pe); unka GITHUB_TOKEN bhi read-only.

## 16. Advanced interview questions

### Q1. `permissions:` block likhne pe unlisted scopes ka kya hota hai?
Woh `none` ho jaate hain. Isliye `permissions: { packages: write }` likha to `contents` bhi none — checkout fail ho sakta hai; `contents: read` saath likhna padta hai.

### Q2. Private repo mein Free plan pe production approval kyun kaam nahi kar raha?
GitHub docs ke hisaab se Free / Pro / Team pe required reviewers aur wait timers sirf public repos mein; private repos ke liye Enterprise plan chahiye. Alternatives: branch protection + manual `workflow_dispatch` deploy restricted logon tak, ya plan upgrade.

### Q3. Secret masking ki limitations kya hain?
Sirf exact registered strings mask hoti hain; transformed / partial / multi-line values leak ho sakti hain; structured secrets (JSON) ke har field ko alag register karna padta hai. Isliye "secret print mat karo" hi asli defense hai.

## 17. Hands-on assignment

- [ ] EMS repo ki "Workflow permissions" read-only karo
- [ ] `staging` aur `production` environments banao, production pe branch restriction main (public repo ho to reviewers bhi)
- [ ] `gh secret set` aur `gh variable set` se ek secret aur do variables banao
- [ ] Saare EMS workflows mein `permissions:` add karo, `zizmor` se excessive-permissions 0 karo
- [ ] Ek PR comment job banao jisme sirf `pull-requests: write` ho

## 18. Revision notes

- Secrets (masked) vs variables (`vars.`) vs environments vs GITHUB_TOKEN
- Levels: org → repo → environment (specific jeet-ta hai)
- Fork PRs: no secrets, read-only token; Dependabot ke alag secrets
- `permissions:` likha → unlisted = none
- Environments: required reviewers (≤6), prevent self-review, wait timer, branch rules
- Private repos: reviewers / wait timer = Enterprise only (Dec 2026 docs)
- Masking sirf exact value pe
- zizmor: excessive-permissions; actionlint: syntax
