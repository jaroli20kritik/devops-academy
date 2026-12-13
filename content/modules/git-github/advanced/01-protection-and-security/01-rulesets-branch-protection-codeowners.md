---
slug: rulesets-branch-protection-codeowners
title: Rulesets, branch protection aur CODEOWNERS
module: git-github
difficulty: advanced
order: 1
estimatedMinutes: 50
prerequisites: [pull-requests-and-code-review, branching-strategies]
projectStep: null
officialDocs:
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
  - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
  - https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
lastVerified: 2026-12-10
---

## 1. What is it?

Process ("main pe direct push mat karo", "PR pe approval chahiye") likhne se enforce nahi hota — GitHub mein **rules** chahiye:

- **Rulesets** — naya, flexible tareeka: ek named set of rules jo branches ya tags (pattern se) pe lagta hai. Rules jaise: require pull request, required approvals, required status checks (CI), block force pushes, restrict deletions, require linear history, require signed commits. Ruleset ka status hota hai (Active / Evaluate / Disabled) aur **bypass list** (kaun rules todh sakta hai).
- **Branch protection rules** — purana (classic) tareeka, abhi bhi supported; similar settings, ek branch pattern per rule.
- **CODEOWNERS** — `.github/CODEOWNERS` file jo batati hai kis path ka owner kaun hai; PR mein us path ki file badle to owner automatically reviewer ban jaata hai, aur rule on ho to unka approval zaroori.

**Plan availability (GitHub docs, Dec 2026):** rulesets aur protected branches GitHub Free (aur Free for organizations) pe **public** repos mein available hain; **private** repos mein inke liye GitHub Pro, Team ya Enterprise plan chahiye.

## 2. Why do we need it?

- Ek galat `git push --force` main pe = team ki history gayab.
- "Bas chhota sa change hai" — seedha main pe push, CI skip, production down.
- Payroll / salary calculation code ko sirf HR-tech team ke senior review karein — CODEOWNERS.
- Compliance: auditor poochhe "kya har production change reviewed tha?" — rulesets proof dete hain.

DevOps mein "guardrails" ka matlab yahi hai: sahi raasta aasan, galat raasta mushkil.

## 3. What problem does it solve?

1. **Direct pushes / force pushes on main** → blocked.
2. **Unreviewed merges** → required approvals.
3. **Failing code merge** → required status checks (CI green).
4. **Galat reviewer** → CODEOWNERS se sahi team.
5. **Branch / tag delete** → restrict deletions (release tags safe).
6. **Rules ka dar (galat config se team block)** → rulesets ka "Evaluate" mode: rules enforce kiye bina dekh lo kya block hota.

## 4. Simple Hinglish explanation

Rulesets ko **building security** samjho:

- **Target** = kaunse darwaze (branches/tags) — jaise `main`, `release/**`, tags `v*`.
- **Rules** = darwaze pe kya check — ID card (PR), do logon ki entry approval (2 approvals), metal detector (CI checks), "andar se tod-fod mana" (no force push / no delete).
- **Bypass list** = sirf emergency staff (jaise admin role ya ek release bot) bina check ke ja sakta hai — chhoti rakho.
- **Evaluate mode** = naya security system test run: alarm bajta hai (insights mein dikhta hai) lekin darwaza band nahi hota.

**Rulesets vs classic branch protection:** GitHub docs ke mutabiq rulesets branch protection ke saath-saath kaam karte hain (dono active ho sakte hain, rules layer ho jaate hain); rulesets ke fayde: status (bina delete kiye disable), read access wale log bhi rules dekh sakte hain, ek ruleset kai branches/tags pe; Team/Enterprise orgs mein organization-level rulesets bhi.

**CODEOWNERS syntax** — `.gitignore` jaise patterns; **file ki aakhri matching line jeetati hai**:

```text
# Default owners
*                       @ems-org/backend-team
# Payroll logic
/src/Ems.Domain/Payroll/ @ems-org/payroll-leads
# Infra
/.github/workflows/      @ems-org/devops
/deploy/                 @ems-org/devops
```

## 5. Normal-life example

```analogy
Office building security                      → GitHub rules
Kaunse darwaze pe security                    → Ruleset target (main, release/**, v* tags)
ID card dikhana                               → Require pull request
Do managers ka sign                           → Required approvals: 2
Metal detector                                → Required status checks (CI)
"Deewar todna mana"                           → Block force push / restrict deletion
Emergency staff ki list                       → Bypass list
Har floor ka in-charge                        → CODEOWNERS
Naye system ka trial run                      → Evaluate mode
```

Farak: building guard thak jaata hai ya "chalo jaane do" keh deta hai; GitHub rules har baar same check karte hain — isliye admins ko bhi bypass sirf zarurat pe milna chahiye.

## 6. Software development example

EMS ke liye ruleset (Settings → Rules → Rulesets → New branch ruleset):

- **Name:** `protect-main`
- **Enforcement status:** pehle *Evaluate* (ek hafta), phir *Active*
- **Bypass list:** Repository admin role (sirf emergency; har bypass audit hota hai)
- **Target branches:** Include default branch
- **Rules:**
  - Restrict deletions ✔
  - Block force pushes ✔
  - Require a pull request before merging ✔ — required approvals: 1, dismiss stale approvals on new commits ✔, require review from Code Owners ✔, require conversation resolution ✔
  - Require status checks to pass ✔ — `build-and-test` (GitHub Actions job ka naam), "require branches to be up to date" ✔
  - Require linear history ✔ (agar team squash/rebase merge use karti hai)

Doosra ruleset `protect-release-tags`: target tags `v*` → restrict creations (sirf release bot / maintainers), restrict deletions, restrict updates.

`.github/CODEOWNERS` (upar wala) main pe commit — PR ke through!

## 7. Architecture diagram

```mermaid
flowchart TB
    PUSH["git push origin main (direct)"] --> RS{"Ruleset protect-main<br/>(Active)"}
    RS -- "PR required" --> BLOCK["Rejected: changes must be made through a pull request"]
    PR["Pull Request → main"] --> CO["CODEOWNERS: payroll files badle?<br/>→ @payroll-leads reviewer"]
    CO --> CHK{"Checks"}
    CHK --> A1["Approvals ≥ 1 (Code Owner)"]
    CHK --> A2["Status check build-and-test ✓"]
    CHK --> A3["Conversations resolved"]
    A1 & A2 & A3 --> MERGE["Merge allowed"]
    BY["Bypass list (admin)"] -. "audit logged" .-> MERGE
```

Direct push ruleset pe hi reject. PR pe CODEOWNERS sahi reviewer laata hai; approvals, CI aur resolved conversations — teeno pass hon tabhi merge. Bypass possible hai lekin sirf listed roles ke liye.

## 8. Step-by-step working process

1. Plan check: repo private hai to Pro/Team/Enterprise chahiye (public pe Free mein bhi).
2. CI workflow pehle banao (GitHub Actions module) — taaki status check ka naam available ho.
3. `.github/CODEOWNERS` PR ke through add karo; teams GitHub org mein exist karni chahiye aur unhe repo pe write access chahiye.
4. Ruleset banao — **Evaluate** mode.
5. Ek hafta "Rule insights" dekho: kaunse pushes/merges block hote.
6. Team ko batao, phir **Active**.
7. Bypass list minimum; bypass usage review karo.
8. Rules repo ke `/rules` page (jaise `github.com/<owner>/ems/rules`) pe sab dekh sakte hain.

## 9. Installation and configuration

UI ke alawa rulesets REST/GraphQL API se bhi manage hote hain, aur JSON export/import hota hai (kai repos pe same ruleset). GitHub ne prebuilt ruleset recipes `github/ruleset-recipes` repo mein rakhi hain.

GitHub CLI se repo ke rulesets dekhna:

```powershell
gh ruleset list
gh ruleset view
```

Branch pe kaunse rules lagte hain:

```powershell
gh ruleset check main
```

(Ye `gh ruleset` commands is course mein GitHub account pe run karke verify nahi kiye gaye; `gh ruleset --help` se apne version mein check karo.)

Organization-level rulesets (kai repos pe ek saath) GitHub Team / Enterprise plans ke features hain — exact availability org settings / docs pe dekho.

## 10. Practical commands and code

Rule ka asar local Git se dikhta hai — protected main pe direct push:

```terminal
$ git switch main
$ git commit --allow-empty -m "test: direct push"
$ git push origin main
```

```code-explain
git commit --allow-empty -m "test: direct push"
1. git commit     → commit banao
2. --allow-empty  → bina kisi file change ke (sirf rule test karne ke liye)
3. -m "..."       → message
```

Phir local galti saaf karo (push hua hi nahi):

```terminal
$ git reset --hard origin/main
```

CODEOWNERS file valid hai ya nahi — GitHub repo page pe CODEOWNERS file kholne pe errors highlight hote hain (jaise unknown team).

## 11. Expected output

Protected branch pe direct push ka rejection kuch aisa hota hai (illustrative; exact text GitHub ke hisaab se thoda alag ho sakta hai, aur ye course mein GitHub pe run nahi kiya gaya):

```terminal
$ git push origin main
remote: error: GH013: Repository rule violations found for refs/heads/main.
remote: - Changes must be made through a pull request.
 ! [remote rejected] main -> main (push declined due to repository rule violations)
error: failed to push some refs to 'https://github.com/<owner>/ems.git'
```

PR page pe merge box mein: "Review required — At least 1 approving review is required by reviewers with write access", "Code owner review required", aur "Required status check build-and-test is expected" jab tak CI na chale.

## 12. Common errors and solutions

```callout-mistake
Problem: Required status check "expected — waiting for status to be reported" hamesha atka
Kyun: Ruleset mein check ka naam workflow job ke naam se match nahi, ya workflow us PR pe trigger hi nahi hota.
Solution: Actions run mein exact check name dekho aur ruleset mein wahi daalo; workflow `on: pull_request` check karo.
```

```callout-mistake
Galti: Pehle din se Active ruleset + bada bypass list
Kyun: Team block ho jaati hai, ya sab bypass karte hain to rules bekaar.
Solution: Evaluate mode se shuru; bypass list chhoti; bypass events review.
```

```callout-mistake
Problem: CODEOWNERS ke owners reviewer nahi bante
Kyun: Team/user ko repo pe write access nahi, file galat location (sirf root, docs/ ya .github/ mein valid), ya syntax error.
Solution: `.github/CODEOWNERS`, teams ko write access, GitHub UI mein file errors check.
```

```callout-mistake
Galti: Private repo pe GitHub Free mein ruleset dhoondhna
Kyun: Private repos mein rulesets/protected branches paid plans (Pro, Team, Enterprise) mein hain.
Solution: Plan upgrade, ya learning ke liye public repo (bina secrets) pe practice.
```

## 13. Industry-level usage

- Org-level rulesets: saare repos ke default branch pe standard protection.
- Tag rulesets: release tags sirf release pipeline / maintainers bana sakein.
- Required workflows / checks se security scans (CodeQL, SonarQube) mandatory.
- Regulated industries mein 2 approvals + CODEOWNERS + signed commits.
- Push rulesets (file path / size / extension restrictions) private repos ke liye kuch paid plans mein — exact plan docs pe.

## 14. Best practices

- main (aur release branches/tags) hamesha protected.
- Force push aur deletion blocked.
- Required checks = actual CI job names; "up to date before merging" bade teams mein merge queue ke saath.
- CODEOWNERS sensitive paths (payroll, auth, infra, workflows) ke liye.
- `.github/workflows/` ko bhi CODEOWNERS se protect karo (CI badal ke checks bypass karna rokne ke liye).
- Evaluate → Active; bypass minimum aur audited.

## 15. Beginner interview questions

### Q1. Branch protection / ruleset kyun chahiye?
main jaisi important branch pe direct/force push, deletion aur bina review/CI merge rokne ke liye.

### Q2. CODEOWNERS file kya karti hai?
Path patterns ke hisaab se owners define karti hai; PR mein un files ke change pe owners automatically reviewer bante hain.

### Q3. CODEOWNERS file kahan rakhte hain?
Repo root, `docs/` ya `.github/` folder mein (aam taur pe `.github/CODEOWNERS`).

### Q4. Required status check kya hai?
CI job (jaise build-and-test) jiska pass hona merge se pehle zaroori hai.

## 16. Advanced interview questions

### Q1. Rulesets aur classic branch protection rules mein farak?
Rulesets: named, status (Active/Evaluate/Disabled), multiple branches/tags target, bypass list (roles/teams/apps), read access wale dekh sakte hain, org-level option, layering with existing protection. Classic: per-branch-pattern rule, purana UI; dono saath chal sakte hain.

### Q2. Developer CI workflow file badal ke tests skip karde to?
`.github/workflows/` pe CODEOWNERS (DevOps team review), required checks jo naam se match hon, aur org-level required workflows / rulesets; plus review discipline.

### Q3. "Dismiss stale approvals" aur "require approval of most recent push" kyun?
Approval ke baad koi naya (shayad risky) commit push kare to purana approval invalid — reviewer ne jo dekha wahi merge ho.

### Q4. Emergency hotfix ke liye rules ko kaise handle karoge bina unhe disable kiye?
Fast-track: chhota PR, on-call reviewer, CI fast path; zarurat ho to bypass list ka limited role — har bypass audit log mein; postmortem mein review. Rules ko globally disable nahi.

## 17. Hands-on assignment

- [ ] Ek public practice repo (bina secrets) banao ya EMS repo ka plan check karo
- [ ] `.github/CODEOWNERS` PR ke through add karo (default owner + `/.github/workflows/` ke liye owner)
- [ ] `protect-main` ruleset Evaluate mode mein banao: PR required, 1 approval, code owner review, no force push, no deletion
- [ ] Direct push try karke result (Evaluate vs Active) dekho
- [ ] Ruleset Active karo aur `/rules` page pe dekho
- [ ] Tag ruleset `v*` ke liye design likho (kaun bana sakta hai, delete kaun nahi kar sakta)

## 18. Revision notes

- Rulesets: target (branches/tags) + rules + bypass list + status (Active/Evaluate/Disabled)
- Common rules: PR required, approvals, status checks, block force push, restrict deletion, linear history, signed commits
- Classic branch protection abhi bhi; rulesets saath layer hote hain
- Plans: Free → public repos; private repos → Pro / Team / Enterprise
- CODEOWNERS: `.github/CODEOWNERS`, last matching line wins, owners ko write access
- Workflows folder ko bhi protect karo
- Evaluate mode se shuru; bypass minimum
- Repo rules dekhne ke liye `/rules` page
