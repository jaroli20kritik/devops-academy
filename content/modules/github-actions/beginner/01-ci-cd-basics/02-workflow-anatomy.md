---
slug: workflow-anatomy
title: Workflow anatomy — YAML, jobs, steps, expressions aur outputs
module: github-actions
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [what-is-ci-cd-and-github-actions]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
  - https://docs.github.com/en/actions/reference/workflows-and-actions/contexts
  - https://docs.github.com/en/actions/reference/workflows-and-actions/expressions
  - https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands
  - https://yaml.org/spec/1.2.2/
lastVerified: 2026-12-11
---

## 1. What is it?

Workflow ek **YAML** file hai. YAML = indentation (spaces) se bana data format — JSON jaisa hi, bas brackets ki jagah spaces. Workflow ke top-level keys:

| Key | Kaam | Zaroori? |
| --- | --- | --- |
| `name` | Actions tab mein dikhne wala naam | Nahi (default: file path) |
| `on` | Kaunse events pe chale | **Haan** |
| `permissions` | `GITHUB_TOKEN` ko kya karne ki ijazat | Best practice |
| `env` | Saare jobs ke environment variables | Nahi |
| `concurrency` | Ek saath kitne runs | Nahi |
| `jobs` | Asli kaam | **Haan** |

Har job ke andar: `runs-on`, `steps`, aur optional `needs`, `if`, `env`, `timeout-minutes`, `outputs`, `permissions`, `environment`. Har step mein ya `run:` ya `uses:`, saath mein optional `name`, `id`, `with`, `env`, `if`, `working-directory`.

**Expressions** `${{ ... }}` — GitHub run shuru hone se pehle inko values se badal deta hai: `${{ github.sha }}`, `${{ secrets.X }}`, `${{ steps.build.outputs.digest }}`.

## 2. Why do we need it?

- Galat indentation = workflow chalega hi nahi ("Invalid workflow file").
- Expressions aur contexts samjhe bina conditional steps, outputs, matrix — kuch nahi likh sakte.
- Steps ke beech data bhejna (jaise image tag) `GITHUB_OUTPUT` file se hota hai — ye pata na ho to log hacks karte hain.
- Interview mein "workflow ka structure batao" pakka poochha jaata hai.

## 3. What problem does it solve?

1. **Declarative pipeline** → poori process ek file mein, Git mein versioned, PR mein review.
2. **Reuse of values** → `env`, `vars`, contexts se ek value ek jagah.
3. **Conditional logic** → `if:` se "sirf main pe deploy", "fail hone pe bhi test report upload".
4. **Data flow** → step outputs → job outputs → doosre jobs.

## 4. Simple Hinglish explanation

YAML ke 4 rules jo 90% galtiyan bachate hain:

1. **Sirf spaces, tab nahi.** 2 spaces per level.
2. `key: value` — colon ke baad space. Value mein khud `: ` ho to **quotes** lagao.
3. List = `- ` se shuru. `steps:` ke neeche har step ek list item.
4. Multi-line command = `run: |` (har line alag command, newlines same rehti hain). `>` = lines jod ke ek line.

**Contexts** (`${{ }}` ke andar use hone wale objects):

- `github` — event info: `github.sha`, `github.ref_name`, `github.actor`, `github.event_name`, `github.repository`
- `env` — environment variables jo YAML mein define kiye
- `vars` — repo / org **configuration variables** (non-secret settings)
- `secrets` — encrypted secrets
- `steps` — pichhle steps ke `outputs` aur `outcome`
- `needs` — dependent jobs ke outputs / result
- `runner` — `runner.os`, `runner.temp`
- `inputs` — manual / reusable workflow inputs

**Status functions** `if:` mein: `success()` (default), `failure()`, `always()`, `cancelled()`, aur `!cancelled()` (fail ho ya pass, bas cancel na hua ho).

## 5. Normal-life example

```analogy
Office ka "process document"                    → Workflow YAML
"Ye process kab follow karna hai" section        → on:
Departments jo saath kaam karte hain             → jobs (parallel)
"Accounts ka kaam HR ke baad"                    → needs:
Har department ki checklist                      → steps
Form ka filled number aage pass karna            → step outputs / job outputs
"Sirf manager ho to sign karo"                   → if:
```

Indentation ko document ke headings / sub-headings jaisa socho — galat jagah likha point galat section ka maana jaata hai.

## 6. Software development example

EMS ka `ci.yml` (poori file `samples/ems-github-actions/.github/workflows/ci.yml` mein) ka structure:

```yaml
name: ci
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
permissions:
  contents: read
env:
  DOTNET_NOLOGO: true
jobs:
  build-test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Checkout
        uses: actions/checkout@v7
      - name: Unit tests
        run: dotnet test tests/Ems.UnitTests -c Release
      - name: Upload test results
        if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v7
        with:
          name: test-results
          path: TestResults/
```

Step se value bahar bhejna (`deploy.yml` mein image tag isi tarah decide hota hai):

```yaml
      - name: Tag decide karo
        id: pick
        run: echo "tag=sha-${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
      - name: Tag use karo
        run: echo "Deploying ${{ steps.pick.outputs.tag }}"
```

## 7. Architecture diagram

```mermaid
flowchart TB
    W["workflow: ci.yml"] --> ON["on: push / pull_request"]
    W --> P["permissions: contents read"]
    W --> J["jobs"]
    J --> A["job: build-test (runs-on ubuntu-latest)"]
    J --> B["job: docker (needs build-test)"]
    A --> S1["step: checkout (uses)"]
    A --> S2["step: test (run)"]
    A --> S3["step: upload (if !cancelled)"]
    S2 -->|"GITHUB_OUTPUT: tag=..."| O["job outputs"]
    O -->|"needs.build-test.outputs.tag"| B
```

Top-level keys workflow ko configure karte hain; jobs alag runners pe chalti hain aur data sirf outputs / artifacts se aage jaata hai.

## 8. Step-by-step working process

GitHub ek workflow ko kaise process karta hai:

1. YAML parse — syntax galat to run banta hi nahi, Actions tab mein "Invalid workflow file" error.
2. `on:` filters match (branch, paths, event types).
3. Job-level `if:` evaluate; `${{ }}` expressions jo job start se pehle chahiye (jaise `runs-on`) resolve.
4. Runner pe har step se pehle uska `if:` evaluate; phir `${{ }}` values text mein **paste** hoti hain, uske baad shell script chalti hai.
5. Step `GITHUB_OUTPUT`, `GITHUB_ENV`, `GITHUB_STEP_SUMMARY` naam ki files mein likh sakta hai — runner step ke baad unhe padhta hai.
6. Job khatam → job outputs evaluate → `needs` wali jobs start.

Point 4 bahut important hai: `${{ }}` **shell chalne se pehle text replace** hai. Isi wajah se untrusted values (PR title) seedha `run:` mein daalna dangerous hai — security lesson mein iska asli demo hai.

## 9. Installation and configuration

- **Editor:** VS Code + "GitHub Actions" extension (GitHub ka official) — schema validation, autocomplete, expressions mein context suggestions. Visual Studio 2026 mein bhi YAML editing hoti hai, lekin VS Code is kaam ke liye zyada helpful.
- **Linter:** `actionlint` (free, open source) — YAML syntax, unknown keys, galat runner labels, expression type errors, aur `run:` scripts ko `shellcheck` se check karta hai (agar shellcheck installed ho).
- `.editorconfig` mein YAML ke liye `indent_style = space`, `indent_size = 2`.

```bash
sudo apt install shellcheck
pip install actionlint-py
```

## 10. Practical commands and code

YAML colon wali galti, actionlint se pakadna:

```yaml
      - name: Greet
        run: echo Build status: ok      # galat: ": " YAML ko tod deta hai
      - name: Greet (sahi)
        run: 'echo "Build status: ok"'
```

```terminal
$ actionlint -no-color bad-examples/yaml-colon.yml; echo "exit: $?"
$ python3 -c "import yaml; d=yaml.safe_load(open('.github/workflows/ci.yml')); print(list(d.keys()))"
```

Step output / env / summary files locally samajhna (runner pe GitHub ye variables khud set karta hai):

```terminal
$ export GITHUB_OUTPUT=$(mktemp) GITHUB_STEP_SUMMARY=$(mktemp) GITHUB_ENV=$(mktemp)
$ echo "tag=sha-3f9c2e1" >> "$GITHUB_OUTPUT"
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint -no-color bad-examples/yaml-colon.yml; echo "exit: $?"
bad-examples/yaml-colon.yml:9:30: could not parse as YAML: mapping values are not allowed in this context [syntax-check]
  |
9 |         run: echo Build status: ok
  |                              ^~
exit: 1
```

Python ke YAML parser (YAML 1.1 rules) mein `on` key ka mazedaar result:

```terminal
#! recorded: Python 3 + PyYAML on samples/ems-github-actions (course workspace, Ubuntu 24.04), 11 Dec 2026
$ python3 -c "import yaml; d=yaml.safe_load(open('.github/workflows/ci.yml')); print(list(d.keys())); print(list(d['jobs'].keys())); print([s.get('name', s.get('uses')) for s in d['jobs']['build-test']['steps']])"
['name', True, 'concurrency', 'permissions', 'env', 'jobs']
['build-test']
['Checkout', 'Setup .NET (global.json se version)', 'Restore', 'Build', 'Unit tests', 'Upload test results', 'Publish API', 'Upload API package']
```

`on` ki jagah `True`! YAML 1.1 mein `on`/`off`/`yes`/`no` booleans hain. GitHub ka parser `on` ko key hi samajhta hai, lekin agar tum apna script likh ke workflow files padho (audit tool, generator) to ye trap hai.

```terminal
#! recorded: bash 5.2 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ export GITHUB_OUTPUT=$(mktemp) GITHUB_STEP_SUMMARY=$(mktemp) GITHUB_ENV=$(mktemp)
$ echo "tag=sha-3f9c2e1" >> "$GITHUB_OUTPUT"
$ echo "DEPLOY_TARGET=staging" >> "$GITHUB_ENV"
$ { echo "### Deploy"; echo "- Image tag: \`sha-3f9c2e1\`"; } >> "$GITHUB_STEP_SUMMARY"
$ cat "$GITHUB_OUTPUT" "$GITHUB_ENV" "$GITHUB_STEP_SUMMARY"
tag=sha-3f9c2e1
DEPLOY_TARGET=staging
### Deploy
- Image tag: `sha-3f9c2e1`
```

Ye bas files hain — runner step ke baad inhe padh ke `steps.<id>.outputs.tag`, agle steps ka env, aur run page ka summary banata hai.

## 12. Common errors and solutions

```callout-mistake
Error: "Invalid workflow file: You have an error in your yaml syntax on line 9"
Kyun: Tab character, galat indentation, ya unquoted `: ` value mein.
Solution: Editor mein "render whitespace" on, actionlint chalao, value ko quotes mein rakho.
```

```callout-mistake
Galti: `steps.build.outputs.tag` khali aata hai
Kyun: Step pe `id: build` nahi diya, ya purana `::set-output` syntax use kiya (deprecated).
Solution: `id:` do aur `echo "tag=..." >> "$GITHUB_OUTPUT"` likho.
```

```callout-mistake
Galti: Test fail hone pe test report upload hi nahi hui
Kyun: Default `if: success()` — pichla step fail to ye skip.
Solution: Upload step pe `if: ${{ !cancelled() }}` (ya `always()`).
```

```callout-mistake
Galti: `run: echo ${{ env.X }}` vs `$X` confusion
Kyun: `${{ env.X }}` GitHub pehle text mein paste karta hai; `$X` shell runtime pe padhta hai.
Solution: `run:` ke andar shell variables (`"$X"`) prefer karo — quoting safe rehti hai.
```

## 13. Industry-level usage

- Teams workflow files ko CODEOWNERS se protect karti hain (`.github/workflows/ @platform-team`).
- `GITHUB_STEP_SUMMARY` se run page pe test summary, coverage, deployed version — managers bhi padh lete hain.
- Lint (`actionlint`) khud CI ka ek step hota hai — workflows ka bhi CI.
- Org-wide starter workflows / templates se naye repos same structure se shuru.

## 14. Best practices

- Har step ko `name:` do — logs padhne layak bante hain.
- Har job pe `timeout-minutes` (default 360 minute hai — atka job paisa khaata hai).
- `permissions:` top pe `contents: read`, zarurat wale job mein hi badhao.
- Lambi scripts YAML mein nahi, repo ke `scripts/*.sh` mein — test aur lint asaan.
- Values ko `env:` se shell mein bhejo, `${{ }}` ko seedha script ke beech kam se kam.

## 15. Beginner interview questions

### Q1. Workflow ke do zaroori top-level keys?
`on` (trigger) aur `jobs`.

### Q2. `run` aur `uses` mein farak?
`run` shell command chalata hai; `uses` ek reusable action (jaise `actions/checkout@v7`) chalata hai.

### Q3. `needs` kya karta hai?
Job dependency — wo job tabhi start hogi jab listed jobs successfully khatam hon; unke outputs bhi milte hain.

### Q4. `run: |` ka matlab?
Multi-line block scalar — har line newline ke saath, script ki tarah chalti hai.

## 16. Advanced interview questions

### Q1. `${{ }}` expression aur shell variable mein security ka farak kya hai?
Expression run se pehle script text mein substitute hota hai, isliye attacker-controlled value (PR title, branch name) code ban sakti hai (script injection). `env:` se pass karke `"$VAR"` use karne pe value data hi rehti hai.

### Q2. Step outputs, job outputs aur artifacts kab use karoge?
Step outputs = same job ke andar chhoti strings. Job outputs = `needs` se doosri job ko chhoti strings (tag, version). Artifacts = files (build output, test reports) jobs ya runs ke beech, retention ke saath.

### Q3. `always()` aur `!cancelled()` mein farak?
`always()` cancel hone pe bhi chalta hai; `!cancelled()` sirf success/failure pe. Cleanup ke liye `always()`, reports ke liye aksar `!cancelled()` behtar (cancelled run ka adhoora report nahi chahiye).

## 17. Hands-on assignment

- [ ] `hello.yml` mein do jobs banao: `build` aur `report`, `report` ko `needs: build` do
- [ ] `build` mein ek step output (`version=1.0.${{ github.run_number }}`) banao aur job output se `report` tak le jao
- [ ] Ek step jaan-boojh ke fail karo (`exit 1`) aur dekho `!cancelled()` wala step chalta hai ya nahi
- [ ] `GITHUB_STEP_SUMMARY` mein markdown table likho aur run page pe dekho
- [ ] Apni file `actionlint` se lint karo; ek galti daal ke error padho

## 18. Revision notes

- Top-level: name, on, permissions, env, concurrency, jobs
- Job: runs-on, steps, needs, if, outputs, timeout-minutes, environment
- Step: run / uses, name, id, with, env, if
- YAML: spaces only, `: ` wali values quote karo, `|` multi-line
- Contexts: github, env, vars, secrets, steps, needs, runner, inputs
- Outputs: `echo "k=v" >> "$GITHUB_OUTPUT"`; env: `$GITHUB_ENV`; summary: `$GITHUB_STEP_SUMMARY`
- `if: ${{ !cancelled() }}` reports ke liye
- `${{ }}` = run se pehle text substitution → untrusted data `env:` se bhejo
