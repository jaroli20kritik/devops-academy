---
slug: branching-strategies
title: Branching strategies — GitHub flow, trunk-based, Git Flow
module: git-github
difficulty: intermediate
order: 2
estimatedMinutes: 40
prerequisites: [pull-requests-and-code-review]
projectStep: null
officialDocs:
  - https://docs.github.com/en/get-started/using-github/github-flow
  - https://trunkbaseddevelopment.com/
  - https://nvie.com/posts/a-successful-git-branching-model/
  - https://learn.microsoft.com/en-us/azure/devops/repos/git/git-branching-guidance
lastVerified: 2026-12-10
---

## 1. What is it?

**Branching strategy** team ka agreement hai ki branches kaise banengi, kitni der jiyengi, kahan merge hongi, aur release kaise niklega. Teen popular models:

| Strategy | Core idea |
| --- | --- |
| **GitHub flow** | Ek `main` (hamesha deployable) + chhoti feature branches + PR → merge → deploy |
| **Trunk-based development** | Sab log bahut chhote changes din mein kai baar trunk (`main`) mein merge karte hain; adhoora kaam feature flags ke peeche |
| **Git Flow** | `main` (releases) + `develop` (integration) + `feature/*`, `release/*`, `hotfix/*` — scheduled releases ke liye |

Koi "ek sahi" strategy nahi — release frequency, team size, aur product type (web service vs installed software) decide karte hain.

## 2. Why do we need it?

Bina agreement ke: koi `develop` mein merge kar raha hai, koi `main` mein; hotfix kahan se banaye kisi ko nahi pata; release se pehle "merge hell".

DevOps angle: CI/CD pipelines branch names pe depend karti hain — kis branch pe deploy, kis pe sirf tests, kis tag pe production. Strategy clear = pipeline simple. DORA (DevOps Research and Assessment) research trunk-based development ko un capabilities mein gintaa hai jo software delivery performance se jude hain.

## 3. What problem does it solve?

1. **Integration pain** — lambi branches → bade conflicts → strategy se short-lived branches.
2. **Release confusion** — kaunsa code kis release mein → release branches / tags.
3. **Hotfix chaos** — production bug ke liye fixed process.
4. **Pipeline design** — branch rules se automatic deploy decisions.

## 4. Simple Hinglish explanation

Teen restaurants socho:

- **GitHub flow** = chhota cafe: order aaya (feature), banaya (branch), taste check (PR + CI), serve (merge + deploy). Ek hi kitchen line.
- **Trunk-based** = fast food chain: sab cooks ek hi line pe, chhote-chhote items continuously; adhoora dish counter pe dikhti nahi (feature flag off).
- **Git Flow** = shaadi ka caterer: menu (release) pehle se fixed date ke liye; alag tayyari area (develop), final packing (release branch), emergency (hotfix).

**Feature flag** = code main mein hai lekin config se on/off. Adhoora feature deploy ho sakta hai bina users ko dikhe. .NET mein `Microsoft.FeatureManagement` library (free) ya Azure App Configuration feature flags (paid service, Azure module).

**Release tags:** har strategy mein production release ko tag se mark karte hain (`v1.4.0`) — Advanced chapter.

## 5. Normal-life example

```analogy
Restaurant                                 → Branching strategy
Chhota cafe, order → serve                 → GitHub flow
Fast food line, continuous chhote items    → Trunk-based development
Adhoori dish counter pe nahi dikhti        → Feature flag off
Shaadi caterer, fixed date menu            → Git Flow (scheduled releases)
Final packing area                         → release/* branch
Emergency khana                            → hotfix/* branch
```

Farak: restaurant ek model chunke saalon chalaata hai; software team product badalne pe strategy badal sakti hai — jaise desktop app (Git Flow) se cloud SaaS (GitHub flow / trunk) pe.

## 6. Software development example

**EMS (web API, Docker, Azure pe deploy) ke liye recommendation: GitHub flow** (trunk-based ki taraf jhukaav ke saath):

- `main` protected: sirf PR, required checks, 1 approval.
- Branches: `feature/*`, `fix/*` — 1–3 din.
- Merge → CI → Docker image → staging auto deploy → production approval ke saath (GitHub Actions environments, aage ke module mein).
- Release = tag `v1.2.0` main pe.
- Hotfix = normal `fix/*` branch se PR (kyunki main hamesha production-ready hai).

**Agar EMS ek installed desktop product hota jiske 3 versions customers ke paas support mein hain** → release branches (`release/1.x`, `release/2.x`) chahiye, fixes cherry-pick karke purane versions mein (Advanced chapter: cherry-pick).

Feature flag example (`Microsoft.FeatureManagement`):

```csharp
// appsettings.json: "FeatureManagement": { "EmployeeSearch": false }
if (await featureManager.IsEnabledAsync("EmployeeSearch"))
{
    app.MapGet("/api/employees/search", SearchEmployees);
}
```

## 7. Architecture diagram

```mermaid
gitGraph
    commit id: "v1.0.0" tag: "v1.0.0"
    branch feature/search
    commit id: "search api"
    commit id: "search tests"
    checkout main
    merge feature/search id: "PR #15"
    branch fix/null-dept
    commit id: "null check"
    checkout main
    merge fix/null-dept id: "PR #16"
    commit id: "v1.1.0" tag: "v1.1.0"
```

GitHub flow: `main` hamesha deployable; har feature/fix chhoti branch se PR ke through aata hai; release tag main pe lagta hai. Git Flow mein iske alawa `develop` aur `release/*` branches hoti.

## 8. Step-by-step working process

Strategy choose karne ka checklist:

1. **Release frequency?** Din mein kai baar / har sprint → GitHub flow ya trunk-based. Quarterly fixed → Git Flow ya release branches.
2. **Kai versions support?** Haan → release branches.
3. **CI maturity?** Strong automated tests + feature flags → trunk-based. Kamzor tests → pehle tests, phir frequency.
4. **Team size?** Bada team + trunk-based → merge queue.
5. Decision ko `CONTRIBUTING.md` mein likho: branch naming, PR rules, merge method, release/hotfix process.
6. Rulesets aur CI pipeline ko strategy ke hisaab se configure karo.

## 9. Installation and configuration

Strategy tool nahi, process hai. Supporting configuration:

- GitHub rulesets (Advanced chapter): `main` protection; release branches ke liye pattern `release/**`.
- Default branch `main`; Git Flow mein default branch aksar `develop` rakhi jaati hai taaki PRs wahan jaayein.
- `CONTRIBUTING.md` repo root ya `.github/` mein.
- Feature flags: NuGet `Microsoft.FeatureManagement.AspNetCore` (free, open source).

```markdown
# CONTRIBUTING (EMS)
- Branches: feature/<kaam>, fix/<kaam>; max 3 din
- PR: template bharo, 1 approval, CI green
- Merge: Squash and merge
- Release: main pe tag vX.Y.Z (SemVer)
- Hotfix: fix/* → PR → main → naya patch tag
```

## 10. Practical commands and code

GitHub flow ka poora cycle:

```terminal
$ git switch main
$ git pull
$ git switch -c feature/employee-search
$ git push -u origin feature/employee-search
$ gh pr create --fill --base main
$ git tag -a v1.1.0 -m "EMS 1.1.0"
$ git push origin v1.1.0
```

```code-explain
gh pr create --fill --base main
1. gh pr create → naya PR
2. --fill       → title/body commits se auto-fill
3. --base main  → target branch main (GitHub flow mein hamesha)
```

Git Flow mein release branch:

```terminal
$ git switch -c release/2.0 develop
$ git push -u origin release/2.0
```

## 11. Expected output

Ye lesson process ke baare mein hai; commands ka output pichhle lessons jaisa hi hai. Strategy sahi lagi hai iska "output" GitHub pe dikhta hai:

- **Insights → Network** graph mein chhoti branches jo jaldi main mein mil jaati hain (GitHub flow / trunk).
- PRs ki average age kam (din, hafte nahi).
- `git log --oneline --graph main` (squash merge ke saath) kuch aisa:

```text
* 7c1d2e9 (tag: v1.1.0) fix: null check in department filter (#16)
* 4b8a0f1 feat: search employees by name (#15)
* 1f2e3d4 (tag: v1.0.0) feat: employee CRUD API (#9)
```

Ye illustrative output hai (hashes example).

## 12. Common errors and solutions

```callout-mistake
Galti: Web service ke liye bhaari Git Flow (develop + release branches) bina zarurat
Kyun: Har release mein extra merges, develop aur main ka drift, slow delivery.
Solution: Continuous deployment wali service ke liye GitHub flow / trunk-based; Git Flow scheduled/multi-version releases ke liye.
```

```callout-mistake
Galti: "Trunk-based" bolna lekin branches hafton chalti hain
Kyun: Naam badla, practice nahi.
Solution: Branch age aur PR size measure karo; feature flags aur chhote PRs adopt karo.
```

```callout-mistake
Galti: Feature flags kabhi saaf nahi karna
Kyun: Code mein purane if/else ka jungle, testing combinations explode.
Solution: Har flag ka owner aur expiry; feature 100% rollout ke baad flag hatao.
```

```callout-mistake
Galti: Hotfix seedha production server pe edit
Kyun: Git aur production alag; agla deploy fix mita dega.
Solution: Hotfix bhi branch + PR + pipeline se; emergency ho to fast-track approval, bypass nahi.
```

## 13. Industry-level usage

- SaaS / cloud teams: GitHub flow ya trunk-based + feature flags + progressive delivery (canary).
- Bade monorepos (Google jaisi companies) trunk-based practices ke liye famous.
- Enterprise on-prem products / mobile apps: release branches (app store review cycle).
- Azure DevOps aur GitHub dono rulesets/branch policies se strategy enforce karte hain.
- Git Flow ke original author ne khud note kiya hai ki continuously delivered web apps ke liye simpler workflow (jaise GitHub flow) better ho sakta hai.

## 14. Best practices

- Strategy likhit mein (`CONTRIBUTING.md`) aur tools se enforced (rulesets, CI).
- Short-lived branches; small PRs.
- main hamesha green aur deployable.
- Feature flags ka lifecycle manage karo.
- Releases tags se; changelog automated.
- Strategy ko metrics se review karo (lead time, PR age, change failure rate).

## 15. Beginner interview questions

### Q1. GitHub flow kya hai?
Ek always-deployable main + short-lived feature branches + PR review + merge + deploy.

### Q2. Git Flow mein kaunsi branches hoti hain?
main, develop, feature/*, release/*, hotfix/*.

### Q3. Feature flag kya hai?
Config se on/off hone wala code path — adhoora ya risky feature deploy ho sakta hai bina users ko dikhe.

### Q4. Trunk-based development ka main idea?
Sab developers bahut chhote changes frequently (din mein kai baar) trunk mein integrate karte hain.

## 16. Advanced interview questions

### Q1. Continuous deployment wali web API ke liye Git Flow kyun nahi?
Develop/release branches extra integration steps aur delay laati hain; main aur develop drift; har change already production-ready hona chahiye — GitHub flow / trunk-based zyada fit.

### Q2. Kai customer versions (1.x, 2.x) support karne hain — strategy?
Main pe development; har major ke liye `release/1.x`, `release/2.x` branches; fixes pehle main mein, phir cherry-pick release branches mein; har patch tag.

### Q3. Trunk-based mein adhoora feature main mein kaise jaata hai bina users ko tode?
Feature flags (default off), branch by abstraction (naya implementation interface ke peeche), dark launches; plus strong automated tests aur chhote commits.

### Q4. Branching strategy aur DORA metrics ka relation?
Short-lived branches + small batches → lead time kam, deployment frequency zyada, change failure rate aur restore time behtar; lambi branches integration risk aur lead time badhati hain.

## 17. Hands-on assignment

- [ ] EMS ke liye strategy choose karo aur `CONTRIBUTING.md` likho (naming, PR rules, merge method, release, hotfix)
- [ ] GitHub repo settings ko us strategy ke hisaab se configure karo (merge methods, auto-delete branches)
- [ ] Ek feature ko feature flag (`Microsoft.FeatureManagement`) ke peeche implement karke main mein merge karo, flag off rakho
- [ ] Ek scenario likho: "Agar EMS customers ko install karke dena ho (3 versions support)" — strategy kya badlegi?
- [ ] Apni current/purani company ki strategy ko inme se kisi ek se compare karo

## 18. Revision notes

- Strategy = branches, merges, releases ka team agreement
- GitHub flow: main + short feature branches + PR + deploy
- Trunk-based: bahut chhote, frequent merges; feature flags
- Git Flow: main, develop, feature, release, hotfix — scheduled / multi-version
- Web services → GitHub flow / trunk; installed multi-version products → release branches
- Feature flags: Microsoft.FeatureManagement; lifecycle manage karo
- Releases = tags (SemVer); `CONTRIBUTING.md` mein likho
- Enforcement: rulesets + CI
