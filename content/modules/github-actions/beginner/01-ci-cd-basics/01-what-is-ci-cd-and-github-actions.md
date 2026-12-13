---
slug: what-is-ci-cd-and-github-actions
title: CI/CD kya hai aur GitHub Actions kahan fit hota hai
module: github-actions
difficulty: beginner
order: 1
estimatedMinutes: 35
prerequisites: [pull-requests-and-code-review, build-tag-and-run-images]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/get-started/understand-github-actions
  - https://docs.github.com/en/actions/get-started/continuous-integration
  - https://docs.github.com/en/billing/concepts/product-billing/github-actions
  - https://github.com/actions/runner-images
lastVerified: 2026-12-11
---

## 1. What is it?

**CI (Continuous Integration)** = har baar jab koi developer code push kare ya Pull Request khole, ek machine automatically code ko **build** kare aur **tests** chalaye. Matlab "mere laptop pe chal raha hai" ki jagah "ek neutral machine pe bhi chal raha hai" — har commit pe.

**CD** ke do matlab hote hain:

| Term | Matlab | EMS example |
| --- | --- | --- |
| **Continuous Delivery** | Har successful build se ek deployable package / image ready; production pe jaana ek button (ya approval) door | `ems-api:sha-3f9c2e1` image ready, manager approve kare to production |
| **Continuous Deployment** | Har successful build bina insaan ke seedha production tak | main pe merge → 10 minute baad live |

Zyadatar enterprise teams (bank, insurance — jahan DB2 / SQL Server wale systems hote hain) **Continuous Delivery** karti hain: automation poora, lekin production se pehle ek approval gate.

**GitHub Actions** = GitHub ke andar built-in automation platform. Repo mein `.github/workflows/*.yml` file likho; GitHub events (push, pull_request, schedule, manual button) pe ek **runner** machine pe tumhare steps chala deta hai. Alag CI server (Jenkins, TeamCity) install / maintain nahi karna padta.

## 2. Why do we need it?

ASP.NET developer ke roz ke dard:

- PR merge hua, baad mein pata chala build hi toot gaya — kisi ne `.csproj` mein package add kiya, commit karna bhool gaya.
- Tests sirf "jab yaad aaye" chalte hain; ek bug teen hafte baad production mein milta hai.
- Deployment ek senior ke laptop se manual: "Publish → Folder → FTP copy". Woh chhutti pe hai to release ruki.
- Kaunsa commit production mein chal raha hai, kisi ko pakka nahi pata.

CI/CD in sab ko **repeatable, visible aur fast** banata hai. Har PR pe green / red tick dikhta hai; har deploy ka log hota hai; rollback ek click.

## 3. What problem does it solve?

1. **Integration hell** → chhote changes roz merge, har ek turant verify. Badi "merge week" khatam.
2. **Human error in releases** → steps script mein, har baar same order mein.
3. **Slow feedback** → developer ko 5–10 minute mein pata chal jaata hai ki uske change ne kya toda.
4. **Audit / compliance** → kisne, kab, kaunsa version deploy kiya — log mein.
5. **"Works on my machine"** → clean runner pe build, koi purani local file / cache chhupa nahi sakti.

## 4. Simple Hinglish explanation

GitHub Actions ke paanch shabd yaad kar lo — poora module inhi pe chalta hai:

- **Workflow** — ek YAML file (`.github/workflows/ci.yml`). Ek automated process: "CI", "deploy", "release".
- **Event / trigger** — workflow kab chale: `push`, `pull_request`, `workflow_dispatch` (manual button), `schedule` (cron), `release` etc.
- **Job** — workflow ke andar kaam ka ek group. Har job apni **alag fresh runner machine** pe chalti hai. Jobs by default **parallel** chalti hain; `needs:` se order banta hai.
- **Step** — job ke andar ek line ka kaam: ya to `run:` (shell command) ya `uses:` (koi ready-made **action**, jaise `actions/checkout`).
- **Runner** — woh machine jo job chalati hai. **GitHub-hosted** (GitHub ki VM: `ubuntu-latest`, `windows-latest`, `macos-latest`) ya **self-hosted** (tumhari apni machine / VM).

**Action** = reusable step, jaise NuGet package hota hai C# mein. `actions/checkout@v7` = "repo ka code runner pe laao", version 7.

## 5. Normal-life example

```analogy
Restaurant kitchen                                  → GitHub Actions
Order aaya (customer ne bola)                       → Event (push / pull_request)
Recipe card                                         → Workflow YAML
Station: starter, main course, dessert              → Jobs (parallel chal sakte hain)
Recipe ke steps: kaato, bhuno, garnish              → Steps
Ready-made masala packet                            → Action (actions/checkout, setup-dotnet)
Chef / kitchen counter                              → Runner
Head chef taste kare tabhi plate bahar jaaye        → Approval gate (environment)
```

Farak: kitchen ka chef pichle order ka bacha hua masala use kar leta hai; GitHub-hosted runner har job ke liye **bilkul saaf** machine deta hai — isliye har job ko checkout aur setup khud karna padta hai.

## 6. Software development example

EMS (Employee Management System) ke liye poore module mein ye pipeline banegi:

| Workflow | Kab chalega | Kya karega | EMS step |
| --- | --- | --- | --- |
| `ci.yml` | Har push / PR | restore → build → unit tests → test results artifact | Step 8 |
| `docker-publish.yml` | main / version tag | Docker image build → GHCR (ghcr.io) push | Step 9 |
| `pr-checks.yml` | PR | Reusable CI + PR title check (required checks) | — |
| `deploy.yml` | main ke baad / manual | Azure App Service: staging → approval → production | Step 11 |
| `release.yml` | `v1.4.0` jaisa tag | GitHub Release + zip | — |

Ye saari files repo ke `samples/ems-github-actions/` folder mein hain aur `actionlint` (workflow linter) se check ki gayi hain. Inko asli GitHub runner ya Azure pe is course workspace mein **nahi** chalaya gaya — jahan output dikhaya hai wahan saaf likha hai ki recorded hai ya simulated.

## 7. Architecture diagram

```mermaid
flowchart LR
    Dev["Developer: git push / PR"] --> GH["GitHub repo"]
    GH -->|event| WF["Workflow: .github/workflows/ci.yml"]
    WF --> J1["Job: build-test (runner: ubuntu-latest)"]
    J1 --> S1["Step: checkout"] --> S2["Step: setup .NET"] --> S3["Step: dotnet test"]
    S3 -->|pass| Tick["PR pe green check"]
    S3 -->|fail| Cross["PR pe red cross, merge block"]
    Tick --> CD["CD: image build, deploy (agle lessons)"]
```

Developer push karta hai → GitHub event fire karta hai → matching workflow ke jobs runners pe chalte hain → result PR pe check ke roop mein wapas aata hai.

## 8. Step-by-step working process

Ek push pe andar kya hota hai:

1. Tum `git push origin feature/search` karte ho.
2. GitHub `.github/workflows/` ki saari YAML files padhta hai (us commit ke version se) aur dekhta hai kis ka `on:` is event se match karta hai.
3. Har matching workflow ka ek **run** banta hai (Actions tab mein dikhta hai).
4. Har job ke liye ek runner assign hota hai (`runs-on:` label se). Hosted runner = fresh VM.
5. Runner steps upar se neeche chalata hai; koi step fail (non-zero exit code) → baaki steps skip (jab tak `if:` se alag na bolo) → job fail.
6. Jobs ka result commit / PR pe **check** banta hai. Branch ruleset mein required ho to fail hone pe merge block.
7. Logs, artifacts (jaise test results) run page pe 90 din (default, configurable) tak milte hain.

## 9. Installation and configuration

GitHub Actions ko install nahi karna — har GitHub repo mein available hai. Sirf ye pata hona chahiye:

- **Cost (Dec 2026, GitHub docs):** public repos mein standard GitHub-hosted runners **free**. Private repos mein har plan ke saath included compute milta hai: **Free $12/mahina**, **Pro $18**, **Team $18**, **Enterprise Cloud $300** (Linux 2-core $0.006/min ke hisaab se Free plan ≈ 2,000 Linux minutes). Uske baad per-minute billing (Linux 2-core $0.006, Windows $0.010, macOS $0.062). Larger runners public repos mein bhi paid. Self-hosted runners ke liye abhi koi per-minute charge nahi (ek planned charge postpone hua tha) — billing page pe current status check karna.
- **Runner labels (Dec 2026):** `ubuntu-latest` = Ubuntu 26.04, `windows-latest` = Windows Server 2025 (VS 2026 ke saath), `ubuntu-slim` = 1-core halka Linux runner.
- **Local tools (optional, free):** `actionlint` (workflow linter), VS Code ka "GitHub Actions" extension (YAML autocomplete), `gh` CLI (runs dekhna / trigger karna).

```bash
pip install actionlint-py      # ya: go install github.com/rhysd/actionlint/cmd/actionlint@latest
gh run list                     # GitHub CLI se recent runs
```

## 10. Practical commands and code

Sabse chhota workflow — `.github/workflows/hello.yml`:

```yaml
name: hello
on: [push, workflow_dispatch]
jobs:
  say-hello:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: echo "Hello from ${{ github.actor }} on ${{ github.ref_name }}"
      - run: ls -la
```

Repo ke workflows ko local lint karna:

```terminal
$ actionlint --version
$ actionlint; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 on samples/ems-github-actions as a git repo (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint --version
1.7.12
installed by downloading from release page
built with go1.26.1 compiler for linux/amd64
$ actionlint; echo "exit: $?"
exit: 0
```

`exit: 0` aur koi message nahi = saari workflow files mein syntax, expression ya runner-label galti nahi mili. Ye **lint** hai, run nahi — logic sahi hai ya nahi, ye asli run hi batayega.

GitHub pe `hello.yml` ka run log aisa dikhta hai:

```terminal
$ echo "Hello from ravi-dev on main"
Hello from ravi-dev on main
```

(Ye GitHub run log ka SIMULATED example hai; `ravi-dev` ek example username hai.)

## 12. Common errors and solutions

```callout-mistake
Galti: Workflow file `.github/workflow/ci.yml` (s missing) ya repo root mein `ci.yml`
Kyun: GitHub sirf `.github/workflows/` folder ki .yml / .yaml files padhta hai.
Solution: Path exactly `.github/workflows/<naam>.yml` rakho.
```

```callout-mistake
Galti: Workflow feature branch pe banaya, Actions tab mein "Run workflow" button nahi dikh raha
Kyun: `workflow_dispatch` ka button default branch pe file hone pe dikhta hai.
Solution: Pehle workflow ko main mein merge karo, ya push event se test karo.
```

```callout-mistake
Galti: "CI = sirf build" samajhna
Kyun: Bina tests ke green tick jhootha bharosa deta hai.
Solution: CI mein kam se kam build + unit tests; baad mein code quality (SonarQube module) aur security scans.
```

## 13. Industry-level usage

- Open-source aur enterprise dono mein GitHub Actions bahut common CI/CD platform hai; Azure DevOps Pipelines, GitLab CI, Jenkins iske alternatives hain — concepts (pipeline, job, agent/runner, artifact) sab mein same.
- Badi companies org-level pe **reusable workflows** aur **required workflows / rulesets** se sab repos pe ek standard CI lagati hain.
- Deployments ke liye **environments** + approvals + OIDC cloud login — advanced chapter mein.
- Self-hosted runners private network (on-prem DB2, internal APIs) tak pahunchne ke liye.

## 14. Best practices

- Har repo mein pehle din se CI: build + test.
- Workflow chhote aur readable; ek workflow = ek kaam (ci, deploy, release).
- Actions ke versions pin karo (`@v7`, aur security-critical repos mein commit SHA — advanced lesson).
- `permissions:` minimum rakho (default `contents: read`).
- Pipeline 10 minute se kam rakho; slow CI ko log ignore karne lagte hain.
- Workflow files ko bhi code review mein utni hi gambhirta se dekho — ye production tak pahunchne ka raasta hain.

## 15. Beginner interview questions

### Q1. CI aur CD mein farak?
CI = har change pe automatic build + test. CD = tested build ko automatically release-ready (Delivery) ya seedha production (Deployment) tak le jaana.

### Q2. Workflow, job aur step kya hain?
Workflow = YAML file / process; job = ek runner pe chalne wala steps ka group; step = ek command (`run`) ya action (`uses`).

### Q3. Runner kya hai?
Woh machine jo job chalati hai — GitHub-hosted (fresh VM har job) ya self-hosted (apni machine).

### Q4. Workflow files kahan rakhte hain?
Repo ke `.github/workflows/` folder mein, `.yml` ya `.yaml` extension ke saath.

## 16. Advanced interview questions

### Q1. Continuous Delivery aur Continuous Deployment mein kab kaunsa choose karoge?
Regulated domains (banking, payroll) ya jahan release ka business timing matter kare — Delivery with approval gate. High test coverage, feature flags aur fast rollback wali SaaS teams — Deployment. Decision test confidence, rollback speed aur compliance pe depend karta hai.

### Q2. Jobs parallel kyun chalti hain aur data kaise share hota hai?
Har job alag runner pe isolated hoti hai, isliye parallel ho sakti hai. Data share karne ke liye `needs` + job outputs (chhoti values) ya artifacts (files) — filesystem share nahi hota.

### Q3. GitHub-hosted vs self-hosted runner ka trade-off?
Hosted: zero maintenance, clean, secure isolation, per-minute cost (private repos). Self-hosted: private network access, custom hardware, apna cost; lekin patching, cleanup aur security (khaas kar public repos mein untrusted PRs) tumhari zimmedari.

## 17. Hands-on assignment

- [ ] Apni EMS repo mein `.github/workflows/hello.yml` banao (upar wala example) aur push karo
- [ ] Actions tab mein run kholo, har step ka log expand karke padho
- [ ] `workflow_dispatch` se manual run karo (main branch pe)
- [ ] `actionlint` install karke apni workflow file lint karo
- [ ] Apni team ki current release process ke manual steps likho — kaunse automate ho sakte hain?

## 18. Revision notes

- CI = har change pe build + test; CD = Delivery (approval tak) ya Deployment (seedha prod)
- Workflow (YAML) → jobs (alag runners, parallel) → steps (`run` / `uses`)
- Files: `.github/workflows/*.yml`
- Events: push, pull_request, workflow_dispatch, schedule
- Runners: GitHub-hosted (`ubuntu-latest` = 26.04) ya self-hosted
- Public repos mein standard runners free; private repos mein plan ka included compute, phir per-minute
- `actionlint` = local workflow linter (syntax, expressions, labels)
- EMS pipeline: ci → docker-publish → deploy (staging → approval → prod)
