---
slug: required-checks-and-pr-workflows
title: Required checks aur PR workflows — red check pe merge band
module: github-actions
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [docker-build-and-push, rulesets-branch-protection-codeowners]
projectStep: null
officialDocs:
  - https://docs.github.com/en/pull-requests/reference/status-checks
  - https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue
lastVerified: 2026-12-11
---

## 1. What is it?

CI tab tak sirf "suggestion" hai jab tak red check ke saath bhi merge button daba sakte ho. **Required status checks** branch ruleset ka rule hai: "main mein merge tabhi jab ye checks **success** hon (latest commit pe)".

Is lesson mein EMS ka `pr-checks.yml` (`samples/ems-github-actions/.github/workflows/`) — actionlint se validated, GitHub pe chalaya nahi gaya:

| Job | Kaam |
| --- | --- |
| `changes` | PR ne kaunsi files badli — code (`src/`, `tests/`, `.csproj`) ya sirf docs |
| `unit-tests` | Reusable .NET CI (agla lesson), sirf code change pe |
| `pr-title` | Title `type(scope): message` format mein |
| `gate` | Upar wale saare jobs ka result dekh ke ek final pass / fail — **sirf yahi required check** |

Git module mein rulesets / branch protection dekhe the; yahan unhe CI se jodte hain.

## 2. Why do we need it?

- Friday shaam ko "chhota sa fix" red CI ke saath merge → weekend pe production down.
- Ek doc-only PR CI chalaye bina merge nahi ho pa raha ("Expected — Waiting for status to be reported") — log admin bypass maangte hain, process tootta hai.
- Required check ka naam galat likha → koi check kabhi match nahi karta → ya to sab block, ya kuch bhi check nahi.
- Ek trap: **skipped job "success" report karta hai** — dependency fail hui aur required job skip ho gayi to PR merge ho sakta hai.

## 3. What problem does it solve?

1. **Quality gate** → main hamesha build-able aur tested.
2. **Consistent PR hygiene** → title format, linked issue, labels.
3. **Fast doc PRs** → changes detection se bekaar .NET runs nahi, phir bhi gate pass.
4. **Safe merges at scale** → merge queue + `merge_group` event.

## 4. Simple Hinglish explanation

**Check naam kaise banta hai:** har job ek check banati hai. Naam = job ka `name:` (na ho to job id). Matrix mein `test (ubuntu-latest, net10.0)`. Reusable workflow call mein `<caller job> / <called job>` jaise `unit-tests / build-test`. Ruleset mein exact yahi naam chunna hota hai — aur GitHub sirf woh naam suggest karta hai jo pichhle 7 din mein repo mein successfully chale hon.

**Successful states:** `success`, `skipped`, `neutral`. Isliye:

- Job `if:` se skip hui → required check pass. (Doc-only PR ke liye achha.)
- Job isliye skip hui kyunki `needs` wali job **fail** hui → bhi "success"! (Khatarnaak.)

**Solution — gate pattern:** ek final job `if: always()`, `needs: [sab jobs]`, jo `needs.*.result` mein `failure` / `cancelled` dhoonde aur fail ho. Ruleset mein sirf `gate` required. Naye jobs add karo to ruleset nahi chhoona padta, sirf `needs` list.

**Path filters + required checks:** workflow-level `paths:` se workflow chala hi nahi to check **report hi nahi hota** → PR "Expected" pe atak jaata hai. GitHub docs bhi kehte hain required workflow ko path / branch filter se skip mat karo. Isliye workflow hamesha chalao, andar `changes` job decide kare.

**Merge queue:** busy repos mein PRs ek queue mein, har ek latest main ke upar test hoke merge. Workflows ko `merge_group` event pe bhi chalna chahiye. Availability (docs): org-owned public repos, ya private repos Enterprise Cloud ke saath.

## 5. Normal-life example

```analogy
Airport security gate                                → Required check (gate job)
Bag scan, body scan, ID check                        → Alag jobs (unit-tests, pr-title)
Ek counter band hai to "aap seedha jaiye"            → Skipped job = success (trap)
Final officer saare stamps dekhta hai                → gate job (needs.*.result)
Boarding line mein ek-ek karke                       → Merge queue
```

Farak: airport pe counter band ho to koi tumhe seedha nahi jaane deta; GitHub pe skipped check pass maana jaata hai — isliye final officer (gate) khud rakhna padta hai.

## 6. Software development example

`pr-checks.yml` ke important hisse:

```yaml
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, edited]
  merge_group:

jobs:
  changes:
    runs-on: ubuntu-latest
    outputs:
      code: ${{ steps.diff.outputs.code }}
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 2          # PR merge commit + uska pehla parent (base)
      - id: diff
        run: |
          if git diff --name-only HEAD^1 HEAD | grep -qE '^(src|tests)/|\.csproj$|^global\.json$'; then
            echo "code=true" >> "$GITHUB_OUTPUT"
          else
            echo "code=false" >> "$GITHUB_OUTPUT"
          fi

  unit-tests:
    needs: changes
    if: needs.changes.outputs.code == 'true'
    uses: ./.github/workflows/reusable-dotnet-ci.yml
    with:
      test-project: tests/Ems.UnitTests

  gate:
    if: always()
    needs: [changes, unit-tests, pr-title]
    runs-on: ubuntu-latest
    steps:
      - env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
        run: |
          echo "results: $RESULTS"
          for r in $RESULTS; do
            if [ "$r" = "failure" ] || [ "$r" = "cancelled" ]; then
              echo "::error::Koi required job fail / cancel hua"; exit 1
            fi
          done
          echo "gate passed"
```

`pull_request` mein checkout PR ka **merge commit** hota hai; uska pehla parent base branch hai — isliye `HEAD^1 HEAD` diff = PR ke changes.

## 7. Architecture diagram

```mermaid
flowchart LR
    PR["PR #42 / merge_group"] --> CH["changes"]
    PR --> TI["pr-title"]
    CH -->|"code=true"| UT["unit-tests (reusable)"]
    CH -->|"code=false"| SK["unit-tests skipped"]
    CH --> G["gate (if: always)"]
    UT --> G
    SK --> G
    TI --> G
    G -->|"koi failure / cancelled"| RED["required check FAIL — merge block"]
    G -->|"sab success / skipped"| GREEN["required check PASS"]
    GREEN --> RS["Ruleset: main → require 'gate'"]
```

Ruleset sirf `gate` ko dekhta hai; gate saare jobs ka hisaab rakhta hai.

## 8. Step-by-step working process

```visual-steps
1. `pr-checks.yml` aur `reusable-dotnet-ci.yml` repo mein add karo, ek PR khol ke saare jobs ek baar chalne do (taaki check naam GitHub ko pata chalein)
2. Repo → Settings → Rules → Rulesets → New branch ruleset → target: default branch (main)
3. "Require a pull request before merging" on (approvals: 1, CODEOWNERS review agar file hai)
4. "Require status checks to pass" on → "Add checks" → `gate` chuno (source: GitHub Actions)
5. "Require branches to be up to date before merging" — chhoti team mein on; busy repo mein merge queue behtar
6. Bypass list mein sirf emergency admins; Enforcement: Active
7. Test: sirf README badlo → unit-tests skipped, gate pass. Ek test todo → gate fail, merge button disabled
```

## 9. Installation and configuration

- **Plans (GitHub docs):** rulesets / protected branches public repos mein Free pe bhi; private repos mein Pro / Team / Enterprise. (Git module: rulesets Free plan pe sirf public repos.)
- **Merge queue:** org-owned public repos, ya private repos with Enterprise Cloud.
- Required check tabhi select hota hai jab woh pichhle 7 din mein us repo mein chala ho.
- CLI se rulesets dekhna: `gh ruleset list`, `gh ruleset view <id>`; PR checks: `gh pr checks <number> --watch`.

## 10. Practical commands and code

Changes detection logic ko asli git repo pe test karna (do branches: docs-only aur api-change):

```terminal
$ git switch -qc docs-only && echo "more docs" >> README.md && git commit -qam "docs: readme" && git diff --name-only main...HEAD
$ if git diff --name-only main...HEAD | grep -qE '^(src|tests)/|\.csproj$'; then echo "code=true"; else echo "code=false"; fi
```

Gate script ke teen cases, aur PR title check:

```terminal
$ RESULTS="failure skipped success" ./gate.sh; echo "exit: $?"
$ TITLE='Fixed stuff' ./title-check.sh; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: git 2.43 + bash 5.2 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ git init -q -b main chg && cd chg && git config user.email ravi@example.com && git config user.name Ravi
$ mkdir -p src/Ems.Api docs && echo "v1" > src/Ems.Api/Program.cs && echo "# EMS" > README.md && git add . && git commit -qm "init" && echo ok
ok
$ git switch -qc docs-only && echo "more docs" >> README.md && git commit -qam "docs: readme" && git diff --name-only main...HEAD
README.md
$ if git diff --name-only main...HEAD | grep -qE '^(src|tests)/|\.csproj$'; then echo "code=true"; else echo "code=false"; fi
code=false
$ git switch -q main && git switch -qc api-change && echo "v2" > src/Ems.Api/Program.cs && git commit -qam "feat(api): v2" && git diff --name-only main...HEAD
src/Ems.Api/Program.cs
$ if git diff --name-only main...HEAD | grep -qE '^(src|tests)/|\.csproj$'; then echo "code=true"; else echo "code=false"; fi
code=true
```

```terminal
#! recorded: bash 5.2, gate.sh = pr-checks.yml gate step (course workspace, Ubuntu 24.04), 11 Dec 2026
$ RESULTS="success success success" ./gate.sh; echo "exit: $?"
results: success success success
gate passed
exit: 0
$ RESULTS="success skipped success" ./gate.sh; echo "exit: $?"
results: success skipped success
gate passed
exit: 0
$ RESULTS="failure skipped success" ./gate.sh; echo "exit: $?"
results: failure skipped success
::error::Koi required job fail / cancel hua
exit: 1
```

```terminal
#! recorded: bash 5.2, title-check.sh = pr-checks.yml pr-title step (course workspace, Ubuntu 24.04), 11 Dec 2026
$ TITLE='feat(api): add employee search' ./title-check.sh; echo "exit: $?"
Title OK: feat(api): add employee search
exit: 0
$ TITLE='Fixed stuff' ./title-check.sh; echo "exit: $?"
::error::PR title 'type(scope): message' format mein ho (jaise 'feat(api): add employee search')
exit: 1
```

Teesra gate case wahi trap hai: `changes` fail → `unit-tests` skipped → bina gate ke required check "success" hota; gate ne pakad liya. (Is lesson mein git diff local branches pe `main...HEAD` se dikhaya; workflow mein PR merge commit pe `HEAD^1 HEAD` use hota hai.)

## 12. Common errors and solutions

```callout-mistake
Galti: PR "Expected — Waiting for status to be reported" pe hamesha ke liye
Kyun: Required check wala workflow `paths:` filter ki wajah se chala hi nahi, ya job ka naam badal diya.
Solution: Workflow hamesha chalao (changes job + if), ya required naam ruleset mein update karo.
```

```callout-mistake
Galti: Required check fail tha phir bhi merge ho gaya
Kyun: Required job `needs` ki failure ki wajah se skip hui — skipped = success.
Solution: `if: always()` wala gate job required banao jo `needs.*.result` check kare.
```

```callout-mistake
Galti: Merge queue on kiya, PRs queue mein atke
Kyun: Workflow `merge_group` event pe trigger nahi hota, required check report hi nahi hua.
Solution: `on:` mein `merge_group:` add karo.
```

```callout-mistake
Galti: Matrix ke har combination ko alag required check banaya, phir matrix badla
Kyun: Naye naam ruleset mein nahi, purane kabhi report nahi honge — sab PR block.
Solution: Matrix ke upar gate job; ruleset mein sirf gate.
```

## 13. Industry-level usage

- Bade monorepos ek aggregate "CI passed" / "all-green" job ko required rakhte hain — exactly gate pattern.
- Org-level rulesets se saare repos pe required checks (Enterprise feature) — har team alag configure na kare.
- Merge queues high-traffic repos mein standard (har PR latest main ke saath test).
- PR titles conventional commits format mein → release notes aur semantic versioning automatic.

## 14. Best practices

- Ruleset mein kam se kam required checks — ideally ek gate.
- Required workflow ko path / branch filters se skip mat karo; andar decide karo.
- `merge_group` trigger shuru se add kar do.
- Check naam stable rakho (job `name:` soch ke).
- Bypass sirf emergency ke liye, audit karo.
- Untrusted PR data (title, branch name) hamesha `env:` se scripts mein.

## 15. Beginner interview questions

### Q1. Required status check kya hai?
Branch ruleset / protection ka rule jo PR merge se pehle specified checks ka success maangta hai.

### Q2. GitHub Actions job ka check naam kahan se aata hai?
Job ke `name:` se (na ho to job id); reusable call mein `caller / called`.

### Q3. Kaun se check states merge allow karte hain?
success, skipped, neutral.

### Q4. Required check ruleset mein kyun nahi dikh raha?
Woh check pichhle 7 din mein repo mein chala nahi; ek baar workflow chalao.

## 16. Advanced interview questions

### Q1. Skipped jobs "success" kyun maane jaate hain aur ye risk kab banta hai?
Conditional skip (jaise doc-only PR) ko block na karne ke liye. Risk: dependency fail hone se dependent required job skip ho jaati hai aur PR pass dikhta hai. Gate job (`if: always()` + results check) se solve.

### Q2. Merge queue kya problem solve karta hai jo "require up to date" nahi karta?
"Up to date" har PR ko manually rebase / re-run karwata hai — busy repo mein race. Merge queue PRs ko order mein latest main + aage ke queued PRs ke saath test karke automatically merge karta hai; workflows `merge_group` pe chalte hain.

### Q3. Changes detection workflow-level `paths:` se kyun behtar hai required checks ke liye?
Workflow hamesha report karta hai (gate pass / fail), sirf heavy jobs skip; path filter wala workflow report hi nahi karta aur PR atak jaata hai.

## 17. Hands-on assignment

- [ ] `pr-checks.yml` + `reusable-dotnet-ci.yml` EMS repo mein add karo
- [ ] Ruleset banao: main pe PR required + status check `gate`
- [ ] Doc-only PR: unit-tests skipped, gate green, merge allowed
- [ ] Code PR mein test todo: gate red, merge disabled
- [ ] PR title galat rakho, error annotation dekho, theek karo
- [ ] `gh pr checks <n> --watch` se terminal pe checks follow karo

## 18. Revision notes

- Required checks = ruleset rule; naam = job `name:` / `caller / called`
- Pass states: success, skipped, neutral
- Trap: needs-failure se skipped job bhi "success"
- Gate pattern: `if: always()` + `needs.*.result` mein failure / cancelled → fail
- Required workflows pe path filters nahi; changes job + `if`
- Merge queue → `merge_group` trigger
- Check naam 7 din ke andar chala ho tabhi select hota hai
