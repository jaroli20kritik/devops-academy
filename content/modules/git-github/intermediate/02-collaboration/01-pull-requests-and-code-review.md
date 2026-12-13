---
slug: pull-requests-and-code-review
title: Pull requests aur code review (GitHub)
module: git-github
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [branches-and-merging, merge-conflicts]
projectStep: 4
officialDocs:
  - https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github
  - https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue
  - https://cli.github.com/manual/gh_pr_create
lastVerified: 2026-12-10
---

## 1. What is it?

**Pull request (PR)** GitHub ka feature hai jisme aap kehte ho: "meri branch `feature/x` ke changes ko `main` mein merge karne ka prastaav — please review karo". PR ek page hai jahan:

- **Diff** (Files changed) dikhta hai,
- teammates line-by-line **comments** aur **review** (Approve / Request changes / Comment) dete hain,
- **CI checks** (GitHub Actions — build, tests, SonarQube) ka result dikhta hai,
- conversation aur decisions ka record rehta hai,
- aur aakhir mein **merge** button.

GitHub teen merge methods deta hai (repo settings mein enable/disable): **Create a merge commit**, **Squash and merge**, **Rebase and merge**.

Ye **EMS Project Step 4** ka hissa hai: feature branch banana aur PR ke through `main` mein laana.

## 2. Why do we need it?

- **Quality gate** — har change kam se kam ek aur insaan dekhe + CI green ho, tabhi main mein.
- **Knowledge sharing** — reviewer ko pata chalta hai codebase mein kya badal raha hai.
- **Audit trail** — "ye change kyun hua, kisne approve kiya" — banking/insurance jaisi regulated companies mein zaroori.
- **DevOps pipeline ka entry point** — PR pe CI, merge pe CD. Rulesets (Advanced chapter) PR ko mandatory bana dete hain.

## 3. What problem does it solve?

1. **Seedha main pe toota code** → PR + required checks.
2. **Ek insaan ka blind spot** → review.
3. **"Kyun badla?" ka jawab nahi** → PR description + linked issue.
4. **Late feedback** → draft PR jaldi kholo, early feedback lo.
5. **Bade risky changes** → chhote PRs, review aasan, rollback aasan.

## 4. Simple Hinglish explanation

PR ko **bank mein loan application** jaisa samjho:

- Aap form bharte ho (PR title + description: kya, kyun, kaise test kiya).
- Documents attach (code diff, screenshots, test results).
- Automatic checks (CI) — credit score jaisa: fail to aage nahi.
- Manager review karta hai (code review) — sawaal poochhta hai, changes maangta hai.
- Approve → loan sanction (merge).

**Review ke teen options:**

| Option | Matlab |
| --- | --- |
| Comment | General feedback, approve/block nahi |
| Approve | Mere hisaab se merge kar sakte ho |
| Request changes | Ye theek karo, phir merge |

**Merge methods:**

| Method | Main pe kya aata hai | Kab |
| --- | --- | --- |
| Merge commit | Saare commits + ek merge commit | Poori history chahiye |
| Squash and merge | PR ka sab kaam ek commit mein | Saaf main history (bahut teams ka default) |
| Rebase and merge | PR ke commits main ke upar replay, merge commit nahi | Linear history, har commit meaningful ho |

**Issue linking:** PR description mein `Closes #12` (ya `Fixes #12`) likhoge to PR default branch mein merge hote hi issue #12 automatically close.

**Draft PR:** "abhi ready nahi, lekin dekh lo" — merge nahi ho sakta jab tak "Ready for review" na karo. Plan ke hisaab se availability GitHub docs pe check karo.

## 5. Normal-life example

```analogy
Loan application (normal life)              → Pull request
Application form                            → PR title + description
Attached documents                          → Diff, screenshots, test evidence
Automatic credit check                      → CI checks (GitHub Actions)
Manager ka review aur sawaal                → Code review comments
"Ye document aur chahiye"                   → Request changes
Sanction                                    → Approve + merge
Bank ki file mein record                    → PR history (audit)
```

Farak: loan mein manager aapke baare mein decide karta hai; code review mein **code** ke baare mein — reviewer insaan pe nahi, code pe comment karta hai. Respectful aur specific feedback ek professional skill hai.

## 6. Software development example

EMS: "employee search by name" feature.

```powershell
git switch main
git pull
git switch -c feature/employee-search
# code + tests, chhote commits
git push -u origin feature/employee-search
gh pr create --base main --title "feat: search employees by name" --body-file pr.md
```

`pr.md` (ya repo ka PR template `.github/pull_request_template.md`):

```markdown
## Kya badla
- `GET /api/employees?name=ravi` — case-insensitive search
- EF Core query `EF.Functions.Like` ke saath

## Kyun
HR team ko list mein naam se dhoondhna hai. Closes #12

## Kaise test kiya
- Unit tests: `EmployeeSearchTests` (5 cases)
- Manual: Ems.Api.http mein 3 requests

## Risk / rollback
Read-only endpoint, koi schema change nahi. Revert safe.
```

Reviewer ka comment (example): "Line 42: `ToList()` filter se pehle — saare employees memory mein aa jayenge. `Where` pehle lagao." → Aap fix commit push karte ho → PR apne aap update → reviewer Approve → CI green → **Squash and merge** → branch delete.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant GH as GitHub PR
    participant CI as GitHub Actions
    participant Rev as Reviewer
    Dev->>GH: push branch + open PR
    GH->>CI: run checks (build, test)
    CI-->>GH: status: pass / fail
    GH->>Rev: review request
    Rev-->>GH: comments / request changes
    Dev->>GH: fix commits push
    GH->>CI: checks dobara
    Rev-->>GH: Approve
    Dev->>GH: Squash and merge
    GH->>GH: issue #12 close, branch delete
```

PR khulte hi CI chalti hai aur reviewer ko request jaati hai. Har naye push pe checks dobara. Approve + green checks ke baad merge, linked issue close, branch delete.

## 8. Step-by-step working process

**Author:**

1. Latest main se branch.
2. Chhote commits; local build + tests.
3. Push, PR kholo (base: main). Title Conventional Commits style.
4. Description: kya / kyun / kaise test / risk; issue link.
5. Reviewers assign (ya CODEOWNERS se automatic — Advanced chapter).
6. CI fail → fix. Comments → fix commits ya reply ke saath reason.
7. Approve + green → merge (team ka method) → branch delete.

**Reviewer:**

1. Description padho — intent samjho.
2. Files changed: logic, edge cases, security, naming, tests.
3. Specific comments (suggestion feature: exact code change propose).
4. Approve / Request changes; blocking vs non-blocking clear karo ("nit:" chhoti baat ke liye).

## 9. Installation and configuration

- **GitHub CLI** (free): `gh auth login` — terminal se PR create/checkout/review/merge.
- **Visual Studio 2026:** push ke baad Git Changes window mein "Create a Pull Request" link; GitHub PRs Visual Studio ke andar dekhne ka support bhi hai.
- **Repo settings → General → Pull Requests:** kaunse merge methods allow, "Automatically delete head branches" on.
- **PR template:** `.github/pull_request_template.md` file commit karo — har naye PR mein description pre-fill.

```markdown
## Kya badla
## Kyun (issue link: Closes #)
## Kaise test kiya
## Risk / rollback
```

## 10. Practical commands and code

```terminal
$ git push -u origin feature/employee-search
$ gh pr create --base main --title "feat: search employees by name" --body-file pr.md
$ gh pr list
$ gh pr checkout 15
$ gh pr review 15 --approve --body "LGTM, tests achhe hain"
$ gh pr merge 15 --squash --delete-branch
```

```code-explain
gh pr merge 15 --squash --delete-branch
1. gh pr merge     → PR merge karo (GitHub pe, local merge nahi)
2. 15              → PR number
3. --squash        → saare commits ek commit mein main pe
4. --delete-branch → merge ke baad remote (aur local) feature branch delete
```

Ye `gh` commands is course mein GitHub account ke saath run karke verify nahi kiye gaye; syntax GitHub CLI manual se hai. Pehli baar chalane se pehle `gh pr create --help` dekh lo.

## 11. Expected output

`gh pr create` successful hone pe PR ka URL print karta hai (format kuch aisa):

```terminal
$ gh pr create --base main --title "feat: search employees by name" --body-file pr.md
https://github.com/<owner>/ems/pull/15
```

GitHub PR page pe:

- **Conversation** tab: description, comments, timeline.
- **Checks**: "build-and-test — Successful" (GitHub Actions module ke baad).
- **Files changed**: diff, har line pe "+" se comment.
- Merge box: "This branch has no conflicts with the base branch" + merge method dropdown.

Squash merge ke baad `main` pe ek commit, message by default PR title + number, jaise `feat: search employees by name (#15)`.

## 12. Common errors and solutions

```callout-mistake
Galti: 2,000 lines ka PR
Kyun: Reviewer skim karta hai, bugs nikal jaate hain; conflicts bhi zyada.
Solution: Chhote PRs (ideally ~400 lines se kam); bada feature kai PRs + feature flag.
```

```callout-mistake
Problem: PR pe "This branch has conflicts that must be resolved"
Kyun: main aage badh gayi aur same lines badli.
Solution: Local: `git fetch` → `git merge origin/main` (ya rebase) → resolve → push. Simple cases mein GitHub web editor.
```

```callout-mistake
Galti: Review comment ignore karke merge
Kyun: Jaldbazi; required reviews enforce nahi.
Solution: Har comment pe reply ya fix; rulesets mein required approvals + "conversation resolution" enable.
```

```callout-mistake
Galti: Personal / harsh review comments ("ye kisne likha?")
Kyun: Team ka trust tootta hai.
Solution: Code pe focus, reason do, suggestion do: "Yahan null check chahiye kyunki X; suggestion: ..."
```

## 13. Industry-level usage

- Main pe direct push band; har change PR + required status checks + min 1–2 approvals.
- CODEOWNERS se sahi team automatically reviewer.
- PR templates, labels, linked issues / work items (Jira / Azure Boards integration).
- Merge queue (badi teams) — main pe merge se pehle latest main ke saath checks.
- AI-assisted review (GitHub Copilot code review jaise tools) human review ke saath, replacement nahi; company policy ke hisaab se.

## 14. Best practices

- Chhote, focused PRs; ek PR ek purpose.
- Description: kya, kyun, testing, risk; issue link.
- Self-review pehle (Files changed khud padho).
- CI green hone tak review maangna optional — team norm decide karo.
- Review 24 ghante ke andar (team agreement); blocking vs nit clear.
- Merge ke baad branch delete; team ka ek merge method.

## 15. Beginner interview questions

### Q1. Pull request kya hai?
Ek branch ke changes ko doosri (aksar main) mein merge karne ka GitHub proposal, jisme diff, review, discussion aur CI checks hote hain.

### Q2. Review ke teen options kaunse hain?
Comment, Approve, Request changes.

### Q3. `Closes #12` PR description mein kya karta hai?
PR default branch mein merge hone pe issue #12 automatically close karta hai.

### Q4. PR merge hone ke baad feature branch ka kya karte hain?
Delete (GitHub button / auto-delete setting / `--delete-branch`).

## 16. Advanced interview questions

### Q1. Merge commit, squash merge aur rebase merge mein trade-offs?
Merge commit: poori history, lekin noisy graph. Squash: main pe ek commit per PR, saaf aur aasan revert, lekin PR ke andar ke commits ki granularity main pe nahi. Rebase: linear history + individual commits, lekin har commit meaningful hona chahiye aur hashes badalte hain.

### Q2. Achha code review kya check karta hai jo CI nahi karta?
Business logic, edge cases, security (authorization, input validation), design fit, naming/readability, performance (N+1), observability (logs/metrics), backward compatibility, tests ki quality.

### Q3. Large feature ko chhote PRs mein kaise todoge?
Refactor/preparation PR pehle, phir vertical slices; feature flags se adhoora feature off; stacked PRs (ek PR doosre ke upar); API/DB changes backward-compatible steps mein (expand → migrate → contract).

### Q4. Merge queue kya problem solve karta hai?
Do PRs alag-alag green hain lekin milke main tod sakte hain (semantic conflict). Merge queue har PR ko latest main + aage wale queued PRs ke saath test karke hi merge karta hai.

## 17. Hands-on assignment

- [ ] EMS repo mein `.github/pull_request_template.md` add karo (main pe, PR ke through hi!)
- [ ] `feature/employee-search` branch pe chhota feature + test, push, PR kholo with description aur `Closes #<issue>`
- [ ] Apne PR ko khud review karo (Files changed), ek line pe suggestion comment chhodo
- [ ] Repo settings mein sirf "Squash and merge" allow karo aur "Automatically delete head branches" on
- [ ] `gh` CLI se `gh pr list`, `gh pr checkout`, `gh pr merge --squash --delete-branch` try karo
- [ ] 8-point code review checklist banao (team ke liye)

## 18. Revision notes

- PR = branch ke changes merge karne ka proposal + review + CI + discussion
- Review: Comment / Approve / Request changes
- Merge methods: merge commit, squash and merge, rebase and merge
- `Closes #12` → merge pe issue close
- PR template: `.github/pull_request_template.md`
- gh CLI: `gh pr create / list / checkout / review / merge`
- Chhote PRs, clear description, self-review
- EMS Step 4: feature branch + PR flow
