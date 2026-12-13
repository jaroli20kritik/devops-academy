---
slug: first-workflow
title: Pehla workflow — banao, chalao, logs padho, manual trigger
module: github-actions
difficulty: beginner
order: 3
estimatedMinutes: 40
prerequisites: [workflow-anatomy]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/get-started/quickstart
  - https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow
  - https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs
  - https://cli.github.com/manual/gh_run
  - https://github.com/rhysd/actionlint
lastVerified: 2026-12-11
---

## 1. What is it?

Is lesson mein EMS repo ka **pehla asli workflow** banayenge — ek "smoke" workflow jo:

- har push pe chale,
- Actions tab se **manual button** (`workflow_dispatch`) se bhi chale, ek input ke saath,
- runner ki info, repo files aur .NET SDK version print kare,
- run page pe ek **summary** likhe.

Saath mein seekhenge ki run ke **logs** kaise padhte hain, **re-run** kaise karte hain, aur `gh` CLI se terminal se runs kaise dekhte hain. Ye "hello world" jaisa lagta hai, lekin har aage wale CI/CD workflow ki debugging inhi skills pe chalti hai.

## 2. Why do we need it?

- Pehli baar Actions use karne wale ka 80% time typos aur "workflow dikh hi nahi raha" mein jaata hai — chhote workflow pe ye seekhna sasta hai.
- Runner pe kya installed hai (dotnet, docker, node) ye pata hona chahiye — GitHub-hosted Ubuntu image mein .NET SDK pehle se hota hai, lekin version tumhare `global.json` se match kare ye zaroori nahi.
- Manual trigger + inputs baad mein deploy / rollback workflow ka base hai.

## 3. What problem does it solve?

1. **Feedback loop** → ek chhota change push karo, 1 minute mein result.
2. **Environment discovery** → runner image pe tools ke versions confirm.
3. **On-demand automation** → bina code change ke button se kaam (re-run, report, maintenance).
4. **Debugging habit** → logs, annotations, re-run with debug logging.

## 4. Simple Hinglish explanation

`workflow_dispatch` = Actions tab mein "Run workflow" button. Isme **inputs** de sakte ho — `string`, `choice`, `boolean`, `number`, `environment` types. Workflow ke andar inko `inputs.<naam>` se padhte ho.

Run page pe kya milta hai:

- Left side: jobs ki list; click karo to steps.
- Har step expand → poora log, time stamps ke saath (gear icon se "Show timestamps").
- **Annotations**: `::error::` ya `::warning::` se likhi lines upar summary mein dikhti hain.
- **Re-run jobs** / **Re-run failed jobs**; re-run ke time "Enable debug logging" checkbox → zyada detailed runner logs.
- **Summary** tab: `GITHUB_STEP_SUMMARY` ka markdown.

Debug logging dusre tareeke se: repo **variable** (ya secret) `ACTIONS_STEP_DEBUG = true`.

## 5. Normal-life example

```analogy
Naye ghar mein pehli baar geyser chalana              → Pehla workflow
Switch on karke dekhna paani garam hua ya nahi         → Push karke run dekhna
Geyser ka manual / indicator light                     → Run logs aur annotations
Plumber ko "dobara try karo, is baar meter dekhte hue"  → Re-run with debug logging
Remote se on karna                                     → workflow_dispatch button / gh CLI
```

Farak: geyser kharab ho to ghar ka paani band; workflow fail ho to sirf ek red cross — production safe hai, isliye bindaas experiment karo.

## 6. Software development example

`.github/workflows/smoke.yml` (EMS repo):

```yaml
name: smoke
on:
  push:
  workflow_dispatch:
    inputs:
      greeting:
        description: "Kisko greet karna hai"
        type: string
        default: "EMS team"
      verbose:
        type: boolean
        default: false

permissions:
  contents: read

jobs:
  info:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v7

      - name: Greet
        env:
          GREETING: ${{ inputs.greeting || 'push event' }}
        run: echo "Hello $GREETING from $GITHUB_ACTOR on $GITHUB_REF_NAME ($RUNNER_OS)"

      - name: Tools on runner
        run: |
          dotnet --list-sdks | tail -3
          docker --version
          node --version

      - name: Repo files
        if: ${{ inputs.verbose }}
        run: ls -la

      - name: Summary
        run: |
          echo "### Smoke run" >> "$GITHUB_STEP_SUMMARY"
          echo "- Commit: \`${GITHUB_SHA::7}\`" >> "$GITHUB_STEP_SUMMARY"
```

Push event pe `inputs` khali hote hain — isliye `|| 'push event'` fallback.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant D as Developer
    participant G as GitHub
    participant R as Runner (ubuntu-latest VM)
    D->>G: git push (smoke.yml added)
    G->>G: on: push match → run #1 create
    G->>R: job "info" assign
    R->>G: checkout code (GITHUB_TOKEN)
    R->>R: steps chalao, logs stream
    R-->>G: result + summary
    G-->>D: commit pe green check
    D->>G: Actions → Run workflow (greeting=Ravi)
    G->>R: run #2 (workflow_dispatch)
```

Push aur manual trigger dono same workflow chalate hain; farak sirf event aur inputs ka hai.

## 8. Step-by-step working process

```visual-steps
1. EMS repo mein `.github/workflows/smoke.yml` banao (upar ka content) aur local `actionlint` chalao
2. Commit karke `git push` karo (pehle feature branch, phir main mein merge)
3. GitHub repo → **Actions** tab → left mein "smoke" workflow → latest run kholo
4. Job "info" pe click karo, har step expand karke log padho — dotnet SDK list dhyan se dekho
5. Run ke **Summary** pe "Smoke run" markdown dikhna chahiye
6. Workflow main pe aane ke baad "Run workflow" button dabao, greeting = apna naam, verbose = true
7. Kisi run pe "Re-run jobs" → "Enable debug logging" tick karke dobara chalao aur extra `##[debug]` lines dekho
8. Terminal se: `gh run list --workflow smoke.yml` aur `gh run view --log` try karo
```

## 9. Installation and configuration

- **GitHub repo**: Git + GitHub module mein bani EMS repo. Actions default enabled hota hai (Settings → Actions → General mein policy dekh sakte ho; org admins band bhi kar sakte hain).
- **GitHub CLI** (`gh`, free): Windows pe `winget install --id GitHub.cli`, Ubuntu/WSL pe official apt repo se (cli.github.com pe steps). Phir `gh auth login`.
- **actionlint**: `pip install actionlint-py` (ya Go / release binary). Version 1.7.12 ki label list mein `ubuntu-26.04` nahi hai — use karna ho to `.github/actionlint.yaml` mein `self-hosted-runner.labels` mein add karo ya `ubuntu-latest` likho.

## 10. Practical commands and code

```bash
# workflow ko terminal se trigger aur follow karna (repo folder ke andar)
gh workflow run smoke.yml -f greeting=Ravi -f verbose=true
gh run list --workflow smoke.yml --limit 3
gh run watch                       # chalte run ko live follow
gh run view --log-failed           # sirf fail hue steps ka log
gh run rerun <run-id> --failed --debug
```

Local lint, typos ke saath (`bad-examples/typos.yml` jaan-boojh kar galat):

```terminal
$ actionlint -no-color bad-examples/typos.yml; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 + shellcheck (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint -no-color bad-examples/typos.yml; echo "exit: $?"
bad-examples/typos.yml:5:5: unexpected key "branchs" for "push" section. expected one of "branches", "branches-ignore", "paths", "paths-ignore", "tags", "tags-ignore", "types", "workflows" [syntax-check]
  |
5 |     branchs: [main]
  |     ^~~~~~~~
bad-examples/typos.yml:9:14: label "ubuntu-latst" is unknown. available labels are "windows-latest", "windows-latest-8-cores", "windows-2025", "windows-2025-vs2026", "windows-2022", "windows-11-arm", "ubuntu-slim", "ubuntu-latest", "ubuntu-latest-4-cores", "ubuntu-latest-8-cores", "ubuntu-latest-16-cores", "ubuntu-24.04", "ubuntu-24.04-arm", "ubuntu-22.04", "ubuntu-22.04-arm", "macos-latest", "macos-latest-xlarge", "macos-latest-large", "macos-26-intel", "macos-26-xlarge", "macos-26-large", "macos-26", "macos-15-intel", "macos-15-xlarge", "macos-15-large", "macos-15", "macos-14-xlarge", "macos-14-large", "macos-14", "self-hosted", "x64", "arm", "arm64", "linux", "macos", "windows". if it is a custom label for self-hosted runner, set list of labels in actionlint.yaml config file [runner-label]
  |
9 |     runs-on: ubuntu-latst
  |              ^~~~~~~~~~~~
bad-examples/typos.yml:12:30: property "actr" is not defined in object type {action: string; action_path: string; action_ref: string; action_repository: string; action_status: string; actor: string; actor_id: string; api_url: string; artifact_cache_size_limit: number; base_ref: string; env: string; event: object; event_name: string; event_path: string; graphql_url: string; head_ref: string; job: string; output: string; path: string; ref: string; ref_name: string; ref_protected: bool; ref_type: string; repository: string; repository_id: string; repository_owner: string; repository_owner_id: string; repository_visibility: string; repositoryurl: string; retention_days: number; run_attempt: string; run_id: string; run_number: string; secret_source: string; server_url: string; sha: string; state: string; step_summary: string; token: string; triggering_actor: string; workflow: string; workflow_ref: string; workflow_sha: string; workspace: string} [expression]
   |
12 |       - run: echo "Hello ${{ github.actr }}"
   |                              ^~~~~~~~~~~
bad-examples/typos.yml:13:3: job "report" needs job "biuld" which does not exist in this workflow [job-needs]
   |
13 |   report:
   |   ^~~~~~~
bad-examples/typos.yml:17:9: shellcheck reported issue in this script: SC1010:warning:1:6: Use semicolon or linefeed before 'done' (or quote to make it literal) [shellcheck]
   |
17 |       - run: echo done
   |         ^~~~
exit: 1
```

Paanch galtiyan, push se pehle hi: key typo, runner label typo, context property typo, galat `needs`, aur ek shellcheck warning — `echo done` mein `done` bash keyword hai (yahan harmless hai, lekin `echo "done"` likhna saaf hai). GitHub pe ye file push karte to pehli do galtiyon pe "Invalid workflow file" ya job hamesha "Waiting for a runner" mein atki rehti.

GitHub runner pe `smoke.yml` ka "Greet" step log (SIMULATED — asli run is workspace se nahi hua):

```terminal
$ echo "Hello $GREETING from $GITHUB_ACTOR on $GITHUB_REF_NAME ($RUNNER_OS)"
Hello Ravi from ravi-dev on main (Linux)
```

## 12. Common errors and solutions

```callout-mistake
Error: Job "Waiting for a runner to pick up this job..." hamesha ke liye
Kyun: `runs-on` label galat (typo) ya self-hosted label jo kisi runner pe nahi.
Solution: Label check karo (`ubuntu-latest`); actionlint label typos pakadta hai.
```

```callout-mistake
Galti: `dotnet --version` runner pe 11.x dikha, project .NET 10 ka hai
Kyun: Hosted image mein kai SDKs hote hain; `global.json` na ho to latest chun liya jaata hai.
Solution: Repo root mein `global.json` rakho aur `actions/setup-dotnet` se usi version ko install karo (agla lesson).
```

```callout-mistake
Galti: `gh workflow run` → "could not find any workflows named smoke.yml"
Kyun: File default branch pe nahi, ya `workflow_dispatch` trigger nahi likha.
Solution: Main mein merge karo; `--ref feature/x` se doosri branch ka version chala sakte ho jab workflow default branch pe exist karta ho.
```

## 13. Industry-level usage

- Naye repo / runner setup ke baad smoke workflow se environment verify karna common practice hai.
- Support / on-call teams `gh run view --log-failed` se seedha fail log nikaalti hain, browser ke bina.
- Maintenance kaam (cache clear, DB migration dry-run, report generate) `workflow_dispatch` buttons ke roop mein — inputs ke saath, audit log ke saath.
- Debug logging sirf zarurat pe; hamesha on rakhne se logs bhaari aur kabhi sensitive ho sakte hain.

## 14. Best practices

- Pehle local `actionlint`, phir push — CI ka CI.
- Har workflow mein `workflow_dispatch` rakhna useful hai (manual re-run bina dummy commit ke).
- Inputs ko `env:` se shell mein pass karo, `choice` type se allowed values limit karo.
- Summary mein woh likho jo insaan ko chahiye: version, links, test count.
- Experiment ke workflows feature branch / fork repo mein, main ko saaf rakho.

## 15. Beginner interview questions

### Q1. Workflow ko manually kaise chalate hain?
`on: workflow_dispatch` add karke Actions tab ke "Run workflow" button se, ya `gh workflow run <file>`.

### Q2. Fail hue step ka log kaise dekhoge?
Actions tab → run → job → fail step expand; ya `gh run view --log-failed`.

### Q3. Debug logging kaise on karte hain?
Re-run karte waqt "Enable debug logging" tick, ya `ACTIONS_STEP_DEBUG=true` variable/secret.

### Q4. `::error::` kya karta hai?
Workflow command — log line ko error annotation banata hai jo run summary mein upar dikhti hai.

## 16. Advanced interview questions

### Q1. Workflow file kis branch se padhi jaati hai?
Push / pull_request mein usi commit / merge ref ki file jo event ne trigger kiya; `workflow_dispatch` mein jo ref chuna; `schedule` mein default branch. Isliye feature branch pe workflow ka change usi branch ke push pe test ho jaata hai.

### Q2. "Re-run failed jobs" aur poora re-run mein kya farak hai?
Failed jobs re-run sirf fail aur dependent jobs ko dobara chalata hai, successful jobs ke outputs reuse; same commit, same event payload. Flaky test ke liye theek, lekin root cause dhoondhna zaroori.

### Q3. Hosted runner image pe tool versions pe kitna bharosa karna chahiye?
Images regularly update hoti hain (weekly). Critical tools (.NET SDK, Node) ko setup actions se pin karo; `-latest` label bhi naye OS pe shift hota hai (jaise `ubuntu-latest` ab 26.04) — upgrade notes padho.

## 17. Hands-on assignment

- [ ] `smoke.yml` banao, `actionlint` se lint, push karo
- [ ] Runner pe `dotnet --list-sdks` ka output note karo
- [ ] "Run workflow" se greeting input ke saath chalao
- [ ] Debug logging ke saath re-run karo aur extra lines pehchano
- [ ] `gh run list` aur `gh run view --log` terminal se chalao
- [ ] `bad-examples/typos.yml` ki paanchon galtiyan theek karke actionlint ko exit 0 tak le jao

## 18. Revision notes

- `workflow_dispatch` + `inputs` = manual button (default branch pe file chahiye)
- Push event pe `inputs` khali → `||` fallback
- Logs: Actions tab ya `gh run view --log` / `--log-failed`
- Re-run with debug logging / `ACTIONS_STEP_DEBUG`
- Annotations: `::error::`, `::warning::`; summary: `$GITHUB_STEP_SUMMARY`
- "Waiting for a runner" = galat `runs-on` label
- actionlint: key typos, labels, context typos, `needs`, shellcheck
- Hosted image tools change hote hain → setup actions + `global.json` se pin
