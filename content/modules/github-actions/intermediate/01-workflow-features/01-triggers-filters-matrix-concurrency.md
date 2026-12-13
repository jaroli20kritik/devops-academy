---
slug: triggers-filters-matrix-concurrency
title: Triggers, filters, matrix aur concurrency — workflow kab, kahan, kitni baar
module: github-actions
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [artifacts-and-caching]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
  - https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency
lastVerified: 2026-12-11
---

## 1. What is it?

Chaar features jo decide karte hain ki workflow **kab** chale, **kis change pe** chale, **kitne combinations** mein chale aur **ek saath kitne** runs ho sakte hain:

| Feature | YAML | Ek line mein |
| --- | --- | --- |
| **Triggers** | `on: push / pull_request / schedule / workflow_dispatch / release / workflow_call` | Kaunsa event |
| **Filters** | `branches`, `tags`, `paths`, `paths-ignore`, `types` | Event ke andar kaunse cases |
| **Matrix** | `strategy.matrix` | Ek job ki kai copies, alag values ke saath |
| **Concurrency** | `concurrency.group` + `cancel-in-progress` | Same group ke runs ek waqt mein ek |

Sample file: `samples/ems-github-actions/.github/workflows/compat-matrix.yml` (actionlint se validated; GitHub pe chalaya nahi gaya).

## 2. Why do we need it?

- Sirf README badla aur 8 minute ka .NET CI chal gaya — waste. `paths-ignore` se bachao.
- EMS ki Domain library ek purane .NET 8 service mein bhi use hoti hai — dono versions pe test chahiye. Matrix.
- Developer ne 5 minute mein 4 commits push kiye — 4 poore CI runs. Concurrency se purane cancel.
- Do deploy ek saath production pe chal gaye — race condition. Concurrency (bina cancel) se queue.
- Raat ko slow tests (DB2, UI) chalane hain. `schedule`.

## 3. What problem does it solve?

1. **Cost aur speed** → bekaar runs band.
2. **Compatibility confidence** → OS / runtime combinations.
3. **Safe deployments** → ek waqt pe ek deploy.
4. **Automation without humans** → nightly / weekly jobs.

## 4. Simple Hinglish explanation

**Common triggers:**

- `push` — branch / tag pe commit. `branches: [main]`, `tags: ["v*.*.*"]`.
- `pull_request` — PR open / update. Default types: `opened`, `synchronize`, `reopened`. Workflow PR ke **merge commit** pe chalta hai (base + PR ka combination).
- `schedule` — cron, **UTC mein**, sirf **default branch** ki latest commit pe. Load zyada ho to der se chal sakta hai; public repos mein 60 din repo activity na ho to scheduled workflows disable ho jaate hain.
- `workflow_dispatch` — manual button + inputs.
- `release`, `workflow_call` (reusable), `workflow_run` (doosre workflow ke baad — security caveats, advanced chapter).

**Filters ke rules:**

- `branches` aur `branches-ignore` ek saath nahi; negative ke liye `!` pattern: `["main", "release/**", "!release/**-alpha"]`.
- `paths`: koi bhi changed file match kare to chalega. `paths-ignore`: **saari** changed files ignore list mein hon tabhi skip.
- Glob: `*` ek folder level, `**` kai levels.
- **Dhyan:** path filter se skip hua workflow **required check** ho to PR "Expected — waiting" pe atak jaata hai (agle chapter mein fix).

**Matrix:**

- Har key ki values ka cartesian product: `os: [ubuntu, windows]` × `dotnet: [8.0, 10.0]` = 4 jobs.
- `exclude` combination hatata hai; `include` extra key jodta hai ya naya combination banata hai.
- `fail-fast` default `true` — ek job fail to baaki cancel. Compatibility testing mein `false` rakho taaki poori tasveer dikhe.
- `max-parallel` — ek saath kitni.

**Concurrency:**

- `group` ek string; same group ka naya run aaye to purana **pending** wala replace hota hai; `cancel-in-progress: true` ho to chalta hua bhi cancel.
- CI ke liye: `ci-${{ github.ref }}` + cancel true. Deploy ke liye: fixed group (`deploy-ems`) + cancel **false**.

## 5. Normal-life example

```analogy
Society ka water tank cleaning schedule              → schedule (cron, UTC)
"Sirf A-wing ka complaint ho to plumber bulao"       → paths filter
Ek dawai ko 4 age groups pe test karna                → matrix
Lift: ek waqt pe ek hi group andar                   → concurrency group
Naya button daba to purani request cancel            → cancel-in-progress: true
Bank locker: line mein ruko, beech mein mat ghuso    → deploy concurrency (cancel false)
```

Farak: society schedule local time pe chalta hai; GitHub cron hamesha **UTC** — IST se 5:30 ghanta peeche socho.

## 6. Software development example

```yaml
on:
  pull_request:
    paths:
      - "src/**"
      - "tests/**"
      - "**/*.csproj"
      - ".github/workflows/compat-matrix.yml"
  schedule:
    - cron: "30 20 * * 1-5"     # UTC 20:30 = IST 02:00, Mon–Fri
  workflow_dispatch:

concurrency:
  group: compat-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

jobs:
  test:
    name: test (${{ matrix.os }}, net${{ matrix.dotnet }})
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        dotnet: ["8.0", "10.0"]
        exclude:
          - os: windows-latest
            dotnet: "8.0"
        include:
          - os: ubuntu-latest
            dotnet: "10.0"
            coverage: true
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-dotnet@v6
        with:
          dotnet-version: ${{ matrix.dotnet }}.x
      - name: Test
        shell: bash
        env:
          TFM: net${{ matrix.dotnet }}
        run: dotnet test tests/Ems.Domain.Tests -f "$TFM" -c Release
```

Matrix ka result: 2 × 2 = 4, `exclude` ke baad 3 jobs — (ubuntu, 8.0), (ubuntu, 10.0, coverage=true), (windows, 10.0). `include` ka combination pehle se exist karta tha, isliye naya job nahi bana, bas `coverage` key judi. Test project `<TargetFrameworks>net8.0;net10.0</TargetFrameworks>` hona chahiye tabhi `-f` kaam karega. `"8.0"` quotes mein — bina quotes YAML `10.0` ko number `10` bana deta hai.

## 7. Architecture diagram

```mermaid
flowchart TB
    E["PR #42 update (src/ change)"] --> F{"paths filter match?"}
    F -->|nahi, sirf docs| S["workflow skip"]
    F -->|haan| C{"concurrency group compat-42 mein run chal raha?"}
    C -->|haan| X["purana run cancel"]
    C --> M["matrix expand"]
    M --> J1["ubuntu / net8.0"]
    M --> J2["ubuntu / net10.0 + coverage"]
    M --> J3["windows / net10.0"]
```

Filter pehle decide karta hai chalna hai ya nahi; concurrency purane run ko hatati hai; matrix ek job ko teen mein todta hai.

## 8. Step-by-step working process

1. Event aaya → GitHub us commit ki workflow files padhta hai.
2. `on:` mein event + filters (branches, paths, types) match? Nahi to run banta hi nahi.
3. Workflow-level `concurrency` group compute; same group ka chalta run cancel / pending replace.
4. Job-level `strategy.matrix` expand → har combination ek alag job, apna runner.
5. `max-parallel` ke hisaab se jobs start; `fail-fast` true ho aur ek fail ho to baaki cancel.
6. Matrix ka overall result: sab pass to job "success". Required checks mein **har combination ka naam alag** check banta hai (jaise `test (ubuntu-latest, net10.0)`).

## 9. Installation and configuration

- Kuch install nahi. Cron likhne ke liye crontab.guru jaisi site, lekin hamesha UTC mein socho.
- Windows runner per-minute ~1.7× Linux se mehenga (Dec 2026: Windows $0.010 vs Linux $0.006) aur macOS ~10× ($0.062) — private repos mein matrix soch samajh ke. Public repos mein standard runners free.
- Matrix maximum: ek workflow run mein ek matrix se 256 jobs tak (GitHub limit) — practical mein bahut kam rakho.
- actionlint cron syntax aur matrix property types bhi check karta hai.

## 10. Practical commands and code

```terminal
$ actionlint -no-color bad-examples/bad-cron.yml; echo "exit: $?"
```

Useful patterns:

```yaml
on:
  push:
    branches: [main, "release/**"]
    tags: ["v*.*.*"]
    paths-ignore: ["docs/**", "**.md"]
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]

jobs:
  test:
    if: github.event.pull_request.draft == false   # draft PR pe skip
```

```bash
gh workflow run compat-matrix.yml          # manual
gh run list --event schedule --limit 5     # nightly runs
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint -no-color bad-examples/bad-cron.yml; echo "exit: $?"
bad-examples/bad-cron.yml:5:13: invalid CRON format "0 25 * * *" in schedule event: end of range (25) above maximum (23): 25 [events]
  |
5 |     - cron: "0 25 * * *"
  |             ^~
bad-examples/bad-cron.yml:13:24: property "dotnet" is not defined in object type {os: string} [expression]
   |
13 |       - run: echo "${{ matrix.dotnet }}"
   |                        ^~~~~~~~~~~~~
exit: 1
```

Do galtiyan: ghanta 0–23 hota hai (25 invalid), aur matrix mein `dotnet` key define hi nahi — GitHub pe ye khali string ban jaati aur test galat version pe chal jaata, bina error ke.

GitHub PR checks list mein matrix aisa dikhta hai (SIMULATED):

```terminal
$ gh pr checks 42
test (ubuntu-latest, net8.0)     pass  2m11s
test (ubuntu-latest, net10.0)    pass  2m40s
test (windows-latest, net10.0)   fail  4m02s
```

## 12. Common errors and solutions

```callout-mistake
Galti: Nightly cron "0 2 * * *" likha, run subah 7:30 IST pe hua
Kyun: Cron UTC mein hai (02:00 UTC = 07:30 IST).
Solution: IST se 5:30 ghante ghatao: 02:00 IST = "30 20 * * *" (pichle din UTC).
```

```callout-mistake
Galti: `dotnet: [8.0, 10.0]` — 10.0 pe "SDK 10 not found"
Kyun: YAML ne 10.0 ko number 10 bana diya.
Solution: Versions quotes mein: ["8.0", "10.0"].
```

```callout-mistake
Galti: Deploy workflow pe `cancel-in-progress: true`
Kyun: Naya commit aaya aur aadha-chala production deploy beech mein kat gaya.
Solution: Deploy ke liye fixed group + `cancel-in-progress: false` (queue).
```

```callout-mistake
Galti: Scheduled workflow chala hi nahi
Kyun: Feature branch pe tha (schedule sirf default branch), ya public repo 60 din inactive.
Solution: Workflow main pe merge karo; Actions tab mein disabled ho to enable karo.
```

## 13. Industry-level usage

- Monorepos (API + web + infra) mein `paths` filters se har component ka alag CI.
- Libraries / SDKs multi-OS, multi-runtime matrix pe; apps aksar ek hi target pe.
- Expensive suites (E2E, load, DB2 integration) nightly `schedule` pe, results Teams / Slack pe.
- Concurrency per-PR (cancel) aur per-environment (queue) standard pattern.

## 14. Best practices

- Har workflow mein `concurrency` — CI ke liye cancel, deploy ke liye queue.
- `paths-ignore` docs ke liye; lekin required checks ke saath dhyan (agla chapter).
- Matrix chhota rakho; sirf woh combinations jo asli mein production / customers use karte hain.
- `fail-fast: false` compatibility matrix mein; fast feedback CI mein default theek.
- Matrix versions quotes mein, job `name:` mein matrix values.
- Cron ke paas comment mein IST time likho.

## 15. Beginner interview questions

### Q1. Sirf main branch pe push hone pe workflow kaise chalaoge?
`on: push: branches: [main]`.

### Q2. Matrix kya hai?
Ek job ki kai copies alag values (OS, version) ke saath, parallel.

### Q3. Cron schedule kis timezone mein hota hai?
UTC.

### Q4. `cancel-in-progress: true` kya karta hai?
Same concurrency group mein naya run aane pe chalta hua purana run cancel.

## 16. Advanced interview questions

### Q1. `paths` aur `paths-ignore` ke matching rules mein farak?
`paths`: koi ek changed file match kare to run. `paths-ignore`: saari changed files ignore patterns mein hon tabhi skip; ek bhi bahar ho to run. Dono ek trigger pe saath nahi; mixed ke liye `paths` mein `!` patterns.

### Q2. Matrix `include` kab naya job banata hai aur kab existing mein key jodta hai?
Include entry ki original matrix keys kisi existing combination se match karein (bina overwrite) to us combination mein extra keys judti hain; match na ho to naya combination banta hai.

### Q3. PR ke liye concurrency group mein `github.ref` vs PR number?
PR events mein `github.ref` = `refs/pull/42/merge`, per-PR unique hai. Lekin ek hi workflow push aur PR dono pe chale to `github.event.pull_request.number || github.ref` se readable aur stable group banta hai; `github.workflow` jodna doosre workflows ke saath takraav rokta hai.

## 17. Hands-on assignment

- [ ] EMS `ci.yml` mein `paths-ignore: ["docs/**", "**.md"]` lagao, sirf README badal ke dekho run skip hua
- [ ] `compat-matrix.yml` add karo; Domain test project ko `net8.0;net10.0` multi-target karo
- [ ] Teen jaldi-jaldi commits push karke concurrency cancel dekho
- [ ] Nightly cron IST 2 AM pe set karo aur agle din run check karo
- [ ] `bad-examples/bad-cron.yml` theek karke actionlint exit 0 lao

## 18. Revision notes

- Triggers: push, pull_request, schedule (UTC, default branch), workflow_dispatch, release, workflow_call
- Filters: branches/tags (`!` negation), paths / paths-ignore (rules alag)
- Matrix: cartesian product, exclude, include, fail-fast, max-parallel
- Versions quotes mein ("10.0")
- Concurrency: CI → cancel true; deploy → cancel false
- Windows ≈ 1.7×, macOS ≈ 10× Linux cost (private repos)
- actionlint: cron + matrix property checks
