---
slug: sonarqube-in-github-actions
title: SonarQube in GitHub Actions — EMS analysis, coverage aur quality gate CI mein
module: sonarqube
difficulty: intermediate
order: 2
estimatedMinutes: 55
prerequisites: [code-coverage-for-dotnet, required-checks-and-pr-workflows]
projectStep: 10
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/devops-platform-integration/github-integration/introduction
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/scanners/dotnet/using
  - https://github.com/SonarSource/sonarqube-scan-action
  - https://github.com/SonarSource/sonarqube-quality-gate-action
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/ci-integration/overview
lastVerified: 2026-12-12
---

## 1. What is it?

**EMS project step 10**: har main push (aur jahan edition allow kare, har PR) pe SonarQube analysis + coverage, aur **quality gate fail = pipeline fail**.

File: `samples/ems-sonarqube/.github/workflows/sonarqube.yml` (actionlint se validated; asli SonarQube server / runner pe nahi chalaya — server yahan download nahi ho saka).

Kaunsa tool kab (Dec 2026):

| Project type | CI tool |
| --- | --- |
| .NET solution (EMS API) | `dotnet-sonarscanner` (12.1.0) — begin / build / test / end. **`sonarqube-scan-action` .NET ke liye nahi** (uske README ke hisaab se .NET, Maven, Gradle ke apne scanners) |
| JS / TS frontend, Python, etc. | `SonarSource/sonarqube-scan-action@v8` (latest v8.5.1) + `sonar-project.properties` |
| Gate check (non-.NET) | `SonarSource/sonarqube-quality-gate-action@v1` ya scanner property `sonar.qualitygate.wait=true` |

PR decoration (PR pe Sonar ka comment / check): SonarQube Server **Developer+** ke saath GitHub App integration, ya SonarQube Cloud (Team / Enterprise plans) — Community Build aur Cloud Free mein nahi.

## 2. Why do we need it?

- Developer local analysis nahi chalata — CI hi har change ka guaranteed analysis hai.
- Gate CI mein enforce na ho to red gate bhi merge ho jaata hai.
- Coverage CI mein hi tests ke saath banti hai — Sonar ko wahi chahiye.
- PR ke time feedback (Developer+ / Cloud) main mein bug aane se pehle.

## 3. What problem does it solve?

1. **Automated analysis** har push / PR.
2. **Enforced gate** → job exit code.
3. **Secrets handling** → token GitHub secret, URL variable.
4. **Edition-aware workflow** → Community Build pe sirf main, PR analysis optional switch se.

## 4. Simple Hinglish explanation

Workflow ke important hisse:

- `fetch-depth: 0` — SonarQube ko git history chahiye (blame, new code detection). Shallow clone pe warnings aur galat "new code".
- `SONAR_HOST_URL` variable (Cloud: `https://sonarcloud.io`), `SONAR_TOKEN` secret.
- Scanner aur dotnet-coverage tools install (version pinned).
- `begin` mein `/d:sonar.qualitygate.wait=true` + `/d:sonar.qualitygate.timeout=300` → `end` report upload ke baad server pe gate result ka wait karta hai; Failed gate = non-zero exit.
- `~/.sonar/cache` cache → analyzers har run pe download nahi.
- Fork PRs ko secrets nahi milte → job skip (GitHub Actions module).

**Edition switch:** repo variable `SONAR_PR_ANALYSIS=true` tabhi lagao jab server Developer+ ho ya Cloud plan PR analysis de. Community Build pe PR analysis bhejoge to analysis error / main branch overwrite jaisi problems.

**Analysis ek hi jagah:** EMS ke `ci.yml` (step 8) aur `sonarqube.yml` dono build + test chalate hain. Chhoti team mein ye theek hai; minutes bachane ke liye baad mein Sonar steps ko `ci.yml` ke build-test job mein hi merge kar sakte ho (ek build, ek test run, coverage dono ke kaam).

**Required checks:** sonarqube workflow ka job pr-checks ke **gate** job jaisa required ho, ya gate job ke `needs` mein (GitHub Actions module ka pattern).

## 5. Normal-life example

```analogy
Factory line pe automatic quality inspector machine     → Sonar analysis in CI
Machine red light de to conveyor ruk jaata hai           → sonar.qualitygate.wait → job fail
Inspector ka access card (sirf is line ka)               → Project analysis token (secret)
Purane batches ka record (kab kya bana)                  → fetch-depth 0 (git history)
Bahar ke vendor ka sample line pe nahi chalate           → Fork PRs skip
```

Farak: factory ka inspector har product dekhta hai; Community Build sirf "main line" dekhta hai — feature branches ke liye paid edition / Cloud.

## 6. Software development example

`sonarqube.yml` ka main job:

```yaml
jobs:
  analyze:
    if: >
      github.event_name != 'pull_request' ||
      (vars.SONAR_PR_ANALYSIS == 'true' && github.event.pull_request.head.repo.fork == false)
    runs-on: ubuntu-latest
    timeout-minutes: 30
    env:
      SONAR_HOST_URL: ${{ vars.SONAR_HOST_URL }}
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-dotnet@v6
        with:
          global-json-file: global.json
      - uses: actions/cache@v6
        with:
          path: ~/.sonar/cache
          key: sonar-${{ runner.os }}
      - run: |
          dotnet tool install --global dotnet-sonarscanner --version 12.1.0
          dotnet tool install --global dotnet-coverage
      - name: Begin analysis
        run: >
          dotnet sonarscanner begin /k:"ems-api" /n:"EMS API"
          /d:sonar.host.url="$SONAR_HOST_URL" /d:sonar.token="$SONAR_TOKEN"
          /d:sonar.cs.vscoveragexml.reportsPaths=coverage.xml
          /d:sonar.exclusions="**/Migrations/**,**/wwwroot/lib/**"
          /d:sonar.qualitygate.wait=true /d:sonar.qualitygate.timeout=300
      - run: dotnet build Ems.slnx -c Release --no-incremental
      - run: dotnet-coverage collect "dotnet test Ems.slnx -c Release --no-build" -f xml -o coverage.xml
      - run: dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
```

JS frontend (agar alag project `ems-web`) ke liye:

```yaml
      - uses: SonarSource/sonarqube-scan-action@v8
        with:
          projectBaseDir: web-sample
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
          SONAR_HOST_URL: ${{ vars.SONAR_HOST_URL }}
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant GH as GitHub (push main / PR)
    participant R as Runner (ubuntu-latest)
    participant SQ as SonarQube Server / Cloud
    GH->>R: sonarqube.yml trigger (fork PR → skip)
    R->>R: checkout (fetch-depth 0), setup .NET, tools
    R->>SQ: begin (profile + settings)
    R->>R: build --no-incremental, test + coverage.xml
    R->>SQ: end: report upload
    SQ->>SQ: Compute Engine → gate
    R->>SQ: poll gate status (qualitygate.wait)
    SQ-->>R: OK / ERROR
    R-->>GH: job success / failure (required check)
    SQ-->>GH: PR decoration (sirf Developer+ / Cloud paid)
```

CI ka job tab tak khatam nahi hota jab tak gate ka result nahi aata.

## 8. Step-by-step working process

```visual-steps
1. SonarQube pe `ems-api` project + project analysis token (ya Cloud org + project)
2. GitHub repo: secret SONAR_TOKEN, variable SONAR_HOST_URL (hosted runner se reachable URL!)
3. `sonarqube.yml` copy karo; Ems.slnx / test paths apne repo ke hisaab se
4. main pe push — Actions mein analyze job; end step "QUALITY GATE STATUS" line tak dekho
5. Gate fail karwa ke dekho (untested naya code) — job red hona chahiye
6. Developer+ / Cloud ho to: GitHub App integration (DevOps Platform Integrations) + variable SONAR_PR_ANALYSIS=true
7. Branch ruleset: sonarqube job ko pr-checks gate ke needs mein jodo ya alag required check
8. README mein Sonar quality gate badge
```

## 9. Installation and configuration

- **Runner reach:** hosted runner → SonarQube URL internet se reachable chahiye (HTTPS, valid cert). Private network SonarQube → self-hosted runner.
- **Cost:** analysis 5–15 minute add kar sakta hai (repo size); private repos mein Actions minutes (GitHub Actions module ka cost lesson). Cache analyzers.
- **Tokens:** project analysis token; Cloud mein organization-level tokens / project tokens; expiry set karo.
- **Pin versions:** scanner 12.1.0, action `@v8` (ya SHA pin — security lesson).
- **PR decoration setup:** Administration → DevOps Platform Integrations → GitHub → GitHub App (Developer+); Cloud GitHub org import se automatic.

## 10. Practical commands and code

Workflow ko lint aur security-audit karna (git repo copy mein):

```terminal
$ actionlint -no-color .github/workflows/sonarqube.yml; echo "exit: $?"
$ zizmor --offline --no-progress --color=never --format=plain .github/workflows/sonarqube.yml 2>/dev/null | grep -E '^(error|warning|help)\[' | sort | uniq -c
```

Gate status manually (debug):

```bash
curl -s -u "$SONAR_TOKEN:" "$SONAR_HOST_URL/api/qualitygates/project_status?projectKey=ems-api" | python3 -m json.tool
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 + zizmor 1.33.1 on a git repo copy of samples/ems-sonarqube (course workspace, Ubuntu 24.04), 12 Dec 2026
$ actionlint -no-color .github/workflows/sonarqube.yml; echo "exit: $?"
exit: 0
$ zizmor --offline --no-progress --color=never --format=plain .github/workflows/sonarqube.yml 2>/dev/null | grep -E '^(error|warning|help)\[' | sort | uniq -c
      3 error[unpinned-uses]: unpinned action reference
```

Syntax / expressions / shell scripts clean. zizmor ke 3 findings: actions `@v7` / `@v6` tags pe hain — learning version readable rakha hai; production mein GitHub Actions module ke hardening lesson ki tarah SHA pin karo. (`persist-credentials: false` pehle se hai, isliye artipacked finding nahi aayi.)

GitHub run ke end step ka log (SIMULATED):

```terminal
$ dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
...
INFO: ------------- Check Quality Gate status
INFO: Waiting for the analysis report to be processed (max 300s)
INFO: QUALITY GATE STATUS: FAILED - View details on https://sonar.example.com/dashboard?id=ems-api
ERROR: QUALITY GATE STATUS: FAILED
Error: Process completed with exit code 1.
```

## 12. Common errors and solutions

```callout-mistake
Warning / galat new code: "Shallow clone detected, no blame information"
Kyun: checkout default fetch-depth 1.
Solution: `fetch-depth: 0`.
```

```callout-mistake
Error: Hosted runner se "Unable to connect to http://localhost:9000"
Kyun: SonarQube tumhare laptop pe hai, runner internet pe.
Solution: Reachable HTTPS URL, self-hosted runner, ya SonarQube Cloud.
```

```callout-mistake
Galti: `.NET` repo mein `SonarSource/sonarqube-scan-action` lagaya
Kyun: Generic scanner C# ko build info ke bina analyse karta hai — action README .NET ke liye SonarScanner for .NET kehta hai.
Solution: dotnet-sonarscanner begin / build / end.
```

```callout-mistake
Galti: Community Build pe PR events pe bhi analysis
Kyun: CB sirf main branch support karta hai; PR analysis parameters fail / galat results.
Solution: PR job sirf Developer+ / Cloud ke saath (`SONAR_PR_ANALYSIS` switch).
```

## 13. Industry-level usage

- Reusable workflow ("org/ci-templates/.github/workflows/dotnet-sonar.yml") saare .NET repos ke liye — GitHub Actions module ka reuse pattern.
- Sonar gate required check, merge queue ke saath `merge_group` trigger.
- Nightly full analysis + PR incremental (Developer+) badi repos mein.
- Monorepo mein path-based: API change → ems-api analysis, web change → ems-web.

## 14. Best practices

- `fetch-depth: 0`, `persist-credentials: false`.
- Scanner / actions versions pinned (prod mein SHA).
- Gate wait on; timeout set (minutes waste na hon).
- Token secret, URL variable; fork PRs skip.
- Analyzer cache.
- Edition ke hisaab se triggers; PR analysis switch documented.
- Gate ko required check banao.

## 15. Beginner interview questions

### Q1. GitHub Actions mein .NET project ka SonarQube analysis kaise karte ho?
dotnet-sonarscanner install → begin → dotnet build → test + coverage → end; token secret se.

### Q2. `fetch-depth: 0` kyun?
SonarQube ko git blame / history chahiye — new code aur issue attribution ke liye.

### Q3. Quality gate fail hone pe pipeline kaise fail karwaoge?
`/d:sonar.qualitygate.wait=true` (scanner wait karke non-zero exit) ya quality-gate action / API check.

### Q4. SONAR_TOKEN kahan rakhte ho?
GitHub repo / org secret mein.

## 16. Advanced interview questions

### Q1. Community Build ke saath PR feedback kaise doge?
Community Build PR analysis nahi karta. Options: SonarQube for IDE (developer local), PR pe linters (ESLint / analyzers) required checks, main analysis gate post-merge alert; ya Developer edition / Cloud plan lo. Third-party branch plugins unofficial hain — support / upgrade risk samajh ke.

### Q2. Sonar analysis ko CI time-efficient kaise banaoge?
Analyzer cache, exclusions (generated / vendor), sirf zaroori projects, build output reuse (analysis job hi build + test kare, duplicate CI job nahi), aur bade monorepos mein component-wise projects.

### Q3. Sonar gate aur GitHub required checks ko kaise jodoge taaki skip trap na ho?
Sonar job ko pr-checks ke gate job ke `needs` mein, gate `if: always()` se results check kare; Sonar job ka skip (fork / edition) gate ka policy decision ho (skipped allowed ya nahi) — GitHub Actions module ka gate pattern.

## 17. Hands-on assignment

- [ ] `sonarqube.yml` EMS repo mein add karo, secret + variable set
- [ ] main push pe analysis chalao, gate status log mein dhoondho
- [ ] Jaan-boojh ke gate fail karwao, phir fix
- [ ] actionlint + zizmor chala ke findings theek karo (SHA pins)
- [ ] (Developer+ / Cloud) PR decoration setup karke PR pe Sonar comment dekho
- [ ] Sonar job ko pr-checks gate ke needs mein jodo

## 18. Revision notes

- EMS step 10: `sonarqube.yml`
- .NET → dotnet-sonarscanner (12.1.0); non-.NET → sonarqube-scan-action@v8
- fetch-depth 0, SONAR_TOKEN secret, SONAR_HOST_URL variable
- sonar.qualitygate.wait=true + timeout → failed gate = failed job
- PR analysis / decoration: Developer+ / Cloud paid; Community Build main only
- Fork PRs skip; analyzer cache; versions pinned
- Recorded: actionlint 0 errors; zizmor 3 unpinned-uses
