---
slug: reusable-workflows-and-composite-actions
title: Reusable workflows aur composite actions — YAML copy-paste band
module: github-actions
difficulty: intermediate
order: 2
estimatedMinutes: 50
prerequisites: [required-checks-and-pr-workflows]
projectStep: null
officialDocs:
  - https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows
  - https://docs.github.com/en/actions/tutorials/create-actions/create-a-composite-action
  - https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations
  - https://github.blog/changelog/2026-07-30-reference-same-repository-actions-with-self-repository-syntax
lastVerified: 2026-12-11
---

## 1. What is it?

Jab EMS mein 5 workflows ho jaate hain aur har ek mein wahi 6 lines (checkout, setup-dotnet, restore) copy hain — ek jagah badlo, chaar jagah bhoolo. GitHub do reuse tools deta hai:

| | **Reusable workflow** | **Composite action** |
| --- | --- | --- |
| Kya reuse hota hai | Poori **jobs** (apne runners, permissions, environments) | **Steps** ka group (ek step ki tarah use) |
| Trigger | `on: workflow_call` | `runs: using: composite` (`action.yml`) |
| Call kahan se | Job level: `jobs.x.uses:` | Step level: `steps[*].uses:` |
| Secrets | `secrets:` explicitly ya `secrets: inherit` | Caller inputs / env se |
| Log mein | Alag jobs dikhte hain | Caller job ke andar steps |
| EMS example | `reusable-dotnet-ci.yml` | `.github/actions/setup-ems/action.yml` |

Dono files `samples/ems-github-actions/` mein hain (actionlint se validated, git repo ke roop mein; GitHub pe chalaya nahi gaya).

## 2. Why do we need it?

- Company mein 30 .NET repos — har repo ka CI thoda alag, security fixes har jagah manually.
- Setup steps (SDK, cache, restore) har job mein repeat.
- Platform team chahti hai ki deploy ka "sahi tareeka" ek jagah define ho, teams sirf inputs dein.
- Reviews asaan: chhoti workflow files, logic central.

## 3. What problem does it solve?

1. **DRY CI** → ek jagah fix, sab jagah lagu.
2. **Standardization** → org-wide build / deploy templates.
3. **Encapsulation** → caller ko andar ki details nahi pata honi chahiye, sirf inputs / outputs.
4. **Versioning** → central workflow ko `@v1` tag / SHA se pin karke controlled rollout.

## 4. Simple Hinglish explanation

**Reusable workflow:**

```yaml
on:
  workflow_call:
    inputs:
      test-project: { type: string, required: true }
    outputs:
      test-outcome:
        value: ${{ jobs.build-test.outputs.test-outcome }}
```

Caller:

```yaml
jobs:
  unit-tests:
    uses: ./.github/workflows/reusable-dotnet-ci.yml        # same repo
    # ya: uses: my-org/ci-templates/.github/workflows/dotnet.yml@v1
    with:
      test-project: tests/Ems.UnitTests
```

Rules: called workflow ke `permissions` caller ki permissions se zyada nahi ho sakte; secrets apne aap nahi jaate (`secrets: inherit` ya naam se); nesting kuch levels tak hi (docs mein limit dekho); job-level `uses` wali job mein `runs-on` / `steps` nahi likhte.

**Composite action:** `action.yml` mein `runs.using: composite` aur steps. Har `run` step pe `shell:` likhna **zaroori** hai. Inputs `inputs.<naam>` se.

**Same-repo reference ke do tareeke:**

- `./.github/...` — purana, har jagah chalta hai; **step-level local action ke liye pehle `actions/checkout` zaroori** (files workspace mein honi chahiye).
- `$/.github/...` — GitHub ne July 2026 mein "self-repository syntax" launch kiya: running commit se seedha resolve, checkout ki zarurat nahi; runner v2.336.0+ chahiye aur GitHub Enterprise Server pe nahi. **Lekin** is course mein use hua `actionlint` 1.7.12 abhi ise samajhta nahi aur error deta hai (neeche recorded output). Isliye EMS samples mein abhi `./` rakha hai.

## 5. Normal-life example

```analogy
Restaurant chain ka central recipe book             → Reusable workflow (org template)
Har branch sirf "kitne log, kaun-si dish" batati    → with: inputs
Masala mix ka ready packet                          → Composite action (steps ka bundle)
Recipe book ka edition (2nd edition)                → @v1 tag / SHA pin
Branch manager central kitchen ki chaabi nahi deta  → secrets explicitly pass
```

Farak: masala packet (composite) tumhare hi chulhe pe banta hai (same job / runner); central recipe (reusable workflow) apni alag kitchen (alag jobs, runners) chalaati hai.

## 6. Software development example

Composite action — `.github/actions/setup-ems/action.yml`:

```yaml
name: Setup EMS toolchain
description: .NET SDK (global.json se) install + NuGet cache + locked restore
inputs:
  solution:
    description: Solution path
    required: false
    default: Ems.slnx
runs:
  using: composite
  steps:
    - uses: actions/setup-dotnet@v6
      with:
        global-json-file: global.json
        cache: true
        cache-dependency-path: "**/packages.lock.json"
    - name: Restore (locked)
      shell: bash
      env:
        SLN: ${{ inputs.solution }}
      run: dotnet restore "$SLN" --locked-mode
```

Reusable workflow — `reusable-dotnet-ci.yml` (composite ko use karta hai):

```yaml
on:
  workflow_call:
    inputs:
      solution: { type: string, default: Ems.slnx }
      test-project: { type: string, required: true }
      configuration: { type: string, default: Release }
    outputs:
      test-outcome:
        value: ${{ jobs.build-test.outputs.test-outcome }}
permissions:
  contents: read
jobs:
  build-test:
    runs-on: ubuntu-latest
    outputs:
      test-outcome: ${{ steps.test.outcome }}
    steps:
      - uses: actions/checkout@v7
      - uses: ./.github/actions/setup-ems
      - name: Build
        env: { SLN: "${{ inputs.solution }}", CFG: "${{ inputs.configuration }}" }
        run: dotnet build "$SLN" -c "$CFG"
      - name: Test
        id: test
        env: { TESTS: "${{ inputs.test-project }}", CFG: "${{ inputs.configuration }}" }
        run: dotnet test "$TESTS" -c "$CFG" --no-build
```

`release.yml` bhi `./.github/actions/setup-ems` use karta hai — setup ek jagah.

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Callers
      PRC["pr-checks.yml (job: unit-tests)"]
      REL["release.yml (step)"]
      DP["docker-publish.yml (job: deploy)"]
    end
    PRC -->|"uses + with: test-project"| RW["reusable-dotnet-ci.yml (workflow_call)"]
    DP -->|"uses + with: image-tag"| DEP["deploy.yml (workflow_call + workflow_dispatch)"]
    RW -->|"step uses"| CA["setup-ems/action.yml (composite)"]
    REL -->|"step uses"| CA
    RW -->|"outputs.test-outcome"| PRC
```

Workflows jobs ko reuse karte hain, composite steps ko; dono ke inputs / outputs contract hain.

## 8. Step-by-step working process

1. Repeat hone wale **steps** pehchano → composite action (`.github/actions/<naam>/action.yml`).
2. Repeat hone wali **jobs / poore pipeline** → reusable workflow (`on: workflow_call`).
3. Inputs ke types (`string`, `boolean`, `number`) aur defaults likho; required inputs kam rakho.
4. Outputs: step → job outputs → `on.workflow_call.outputs`.
5. Caller mein `uses:` + `with:`; secrets chahiye to `secrets:` mapping (ya same org mein `secrets: inherit`).
6. actionlint chalao — local reusable workflows ke inputs / outputs bhi check karta hai (repo git project hona chahiye).
7. Org-level template ho to alag repo (`my-org/ci-templates`), releases tag karo (`v1`), callers SHA / tag se pin.

## 9. Installation and configuration

- Same repo: kuch extra nahi.
- Doosri repo ka reusable workflow / action: public repo se koi bhi; private / internal repo se use ke liye us repo ki Settings → Actions → General → "Access" mein org repos ko allow karna padta hai.
- Composite action ko Marketplace pe publish karna ho to alag public repo, root mein `action.yml`.
- actionlint version ka dhyan: naye GitHub features (jaise `$/`) linters mein kuch der baad aate hain — `actionlint --version` aur uske release notes dekho.

## 10. Practical commands and code

Jaan-boojh ke galat caller (required input missing, input typo, output typo) aur `$/` syntax — actionlint dono pakad leta hai:

```yaml
jobs:
  tests:
    uses: ./.github/workflows/reusable-dotnet-ci.yml
    with:
      solutoin: Ems.slnx
  after:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - run: echo "${{ needs.tests.outputs.coverage }}"
```

```terminal
$ actionlint -no-color .github/workflows/bad-caller.yml; echo "exit: $?"
$ actionlint -no-color .github/workflows/bad-caller-selfref.yml; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: actionlint 1.7.12 in a git repo copy of samples/ems-github-actions (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint -no-color .github/workflows/bad-caller.yml; echo "exit: $?"
.github/workflows/bad-caller.yml:6:11: input "test-project" is required by "./.github/workflows/reusable-dotnet-ci.yml" reusable workflow [workflow-call]
  |
6 |     uses: ./.github/workflows/reusable-dotnet-ci.yml
  |           ^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
.github/workflows/bad-caller.yml:8:7: input "solutoin" is not defined in "./.github/workflows/reusable-dotnet-ci.yml" reusable workflow. defined inputs are "configuration", "solution", "test-project" [workflow-call]
  |
8 |       solutoin: Ems.slnx
  |       ^~~~~~~~~
.github/workflows/bad-caller.yml:13:24: property "coverage" is not defined in object type {test-outcome: string} [expression]
   |
13 |       - run: echo "${{ needs.tests.outputs.coverage }}"
   |                        ^~~~~~~~~~~~~~~~~~~~~~~~~~~~
exit: 1
```

Teeno contract errors push se pehle: required input missing, typo wala input, aur output jo reusable workflow deta hi nahi.

Same caller `$/` syntax ke saath:

```terminal
#! recorded: actionlint 1.7.12 in a git repo copy of samples/ems-github-actions (course workspace, Ubuntu 24.04), 11 Dec 2026
$ actionlint -no-color .github/workflows/bad-caller-selfref.yml; echo "exit: $?"
.github/workflows/bad-caller-selfref.yml:6:11: reusable workflow call "$/.github/workflows/reusable-dotnet-ci.yml" at "uses" is not following the format "owner/repo/path/to/workflow.yml@ref" nor "./path/to/workflow.yml". see https://docs.github.com/en/actions/learn-github-actions/reusing-workflows for more details [workflow-call]
  |
6 |     uses: $/.github/workflows/reusable-dotnet-ci.yml
  |           ^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
exit: 1
```

GitHub ke liye `$/` valid hai (changelog, July 2026), lekin ye linter version use nahi pehchanta — aur baaki checks (inputs) bhi nahi ho paaye. Course banate waqt ye asli mein hua: pehle samples mein `$/` likha tha, git repo ke bahar lint karne pe actionlint ne kuch nahi bola, git repo ke andar ye error aaya. Seekh: **linter ka "exit 0" tabhi bharosemand jab tum jaante ho ki usne kya check kiya.**

## 12. Common errors and solutions

```callout-mistake
Error: "Can't find 'action.yml' ... for action './.github/actions/setup-ems'"
Kyun: Local action se pehle `actions/checkout` nahi chala — workspace khali.
Solution: Pehla step checkout; ya `$/` syntax (runner 2.336.0+, apne linter ka support check karke).
```

```callout-mistake
Error: Composite action mein "Required property is missing: shell"
Kyun: Composite ke `run` steps ko default shell nahi milta.
Solution: Har `run` step pe `shell: bash` (ya pwsh).
```

```callout-mistake
Galti: Reusable workflow mein secret khali aa raha
Kyun: Secrets automatically pass nahi hote.
Solution: Caller mein `secrets: inherit` (same org / enterprise) ya `secrets: { SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }} }` aur called mein `on.workflow_call.secrets` declare.
```

```callout-mistake
Galti: Central template `@main` se use kiya, kisi ne main pe breaking change push kiya — saare repos ke CI toote
Kyun: Branch ref move hota hai.
Solution: Templates ko tag (`@v1`) ya full SHA pe pin, Dependabot se updates.
```

## 13. Industry-level usage

- Platform / DevOps teams `org/.github` ya `ci-templates` repo mein reusable workflows rakhti hain; app teams 10 line ka caller likhti hain.
- Required workflows (org rulesets) se security scans har repo pe enforce.
- Composite actions internal tools (custom CLI install, artifact sign) wrap karne ke liye.
- Attestation / provenance builds aksar reusable workflow mein — "kis trusted workflow ne banaya" verify karna asaan.

## 14. Best practices

- Steps repeat → composite; jobs / pipelines repeat → reusable workflow.
- Inputs typed, defaults sensible, required kam.
- Called workflow mein minimum `permissions`.
- External templates tag / SHA se pin.
- `secrets: inherit` sirf trusted internal templates ke saath; warna explicit secrets.
- Har reusable workflow ka README: inputs, outputs, secrets, example caller.
- Linter + git repo context mein lint karo.

## 15. Beginner interview questions

### Q1. Reusable workflow kaise banate hain?
Workflow mein `on: workflow_call` (inputs / outputs / secrets ke saath) aur caller job mein `uses: <path>` + `with:`.

### Q2. Composite action kya hai?
`action.yml` jisme `runs.using: composite` — kai steps ka bundle jo ek step ki tarah use hota hai.

### Q3. Composite action ke `run` steps mein kya zaroori hai?
`shell:` property.

### Q4. Reusable workflow ko secrets kaise milte hain?
Explicitly `secrets:` mapping se ya `secrets: inherit` se.

## 16. Advanced interview questions

### Q1. Reusable workflow vs composite action — logging, runners aur permissions mein farak?
Reusable workflow ki jobs alag runners pe, apne permissions / environments ke saath, logs mein alag jobs. Composite caller job ke andar chalta hai, usi runner / permissions pe, logs mein steps ki tarah. Deploy jaisi environment-wali cheez reusable workflow mein, setup composite mein.

### Q2. Central CI template ka versioning strategy?
Semver tags (`v1`, `v1.2.0`), callers major tag ya SHA pin karein; breaking changes naya major; Dependabot `github-actions` ecosystem se caller repos ko update PRs. SHA pin + Dependabot sabse safe.

### Q3. `./` aur `$/` same-repo references mein technical farak?
`./` checkout kiye workspace se resolve hota hai (pehle checkout chahiye, checkout path badla to toot sakta hai). `$/` running commit se resolve (checkout nahi, callers SHA pin karein to bhi sibling actions consistent). `$/` naya hai (runner 2.336.0+, GHES pe nahi) aur tooling support abhi aa raha hai.

## 17. Hands-on assignment

- [ ] `setup-ems` composite action banao aur do workflows mein use karo
- [ ] `reusable-dotnet-ci.yml` banao, `pr-checks.yml` se call karo, `test-outcome` output print karo
- [ ] Bad caller banao, actionlint ke teen errors khud dekho (repo git project mein)
- [ ] Reusable workflow mein ek secret pass karo (`secrets:` mapping)
- [ ] (Optional) Alag `ci-templates` repo banao, `v1` tag karo aur EMS se `@v1` use karo

## 18. Revision notes

- Reusable workflow = `on: workflow_call`; job-level `uses`; inputs / outputs / secrets
- Composite action = `action.yml` + `runs.using: composite`; har run step pe `shell`
- Secrets: explicit ya `secrets: inherit`
- `./` local reference → checkout pehle; `$/` (July 2026) → runner 2.336.0+, actionlint 1.7.12 support nahi
- Templates tag / SHA pin
- actionlint reusable contracts check karta hai (git repo ke andar)
