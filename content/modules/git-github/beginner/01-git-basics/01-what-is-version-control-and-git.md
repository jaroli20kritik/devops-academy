---
slug: what-is-version-control-and-git
title: Version Control aur Git kya hai?
module: git-github
difficulty: beginner
order: 1
estimatedMinutes: 30
prerequisites: []
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Getting-Started-About-Version-Control
  - https://git-scm.com/book/en/v2/Getting-Started-What-is-Git%3F
  - https://docs.github.com/en/get-started/start-your-journey/about-github-and-git
lastVerified: 2026-12-10
---

## 1. What is it?

**Version control system (VCS)** ek aisa system hai jo aapke files ke har badlav ka record rakhta hai — kisne, kab, kya badla, aur kyun. Zarurat pade to kisi bhi purane version pe wapas ja sakte ho, ya do logon ke changes ko jod sakte ho.

**Git** duniya ka sabse popular VCS hai — free aur open source, 2005 mein Linus Torvalds ne Linux kernel ke liye banaya tha. Git **distributed** hai: har developer ke laptop pe poori history ki copy hoti hai, sirf latest files nahi.

**GitHub** ek website / platform hai jo Git repositories ko online host karta hai aur uske upar team features deta hai — pull requests, code review, issues, GitHub Actions (CI/CD), security scanning. Yaad rakho: **Git ek tool hai, GitHub ek service hai.** Git bina GitHub ke chal sakta hai; GitHub ke alternatives bhi hain (Azure DevOps Repos, GitLab, Bitbucket).

## 2. Why do we need it?

Aap ASP.NET developer ho — shayad aapne aisa dekha hoga: `EmployeeController_final.cs`, `EmployeeController_final_v2.cs`, `EmployeeController_final_FIXED_ravi.cs`. Ya production pe bug aaya aur kisi ko nahi pata kaunsa change usse laaya.

DevOps mein Git **sab kuch ka starting point** hai:

- CI pipeline (GitHub Actions) Git push pe trigger hoti hai.
- Dockerfile, Kubernetes YAML, Helm charts, infrastructure config — sab Git mein (Infrastructure as Code, GitOps).
- Release = Git tag; rollback = purane commit / tag ka deployment.
- Audit: kisne production config badla — Git history batati hai.

Bina Git ke modern DevOps pipeline ki kalpana bhi nahi ho sakti.

## 3. What problem does it solve?

1. **"Final_v2_latest" chaos** — ek hi file, poori history Git ke andar.
2. **Kaam khona** — laptop kharab, ya galti se code delete; remote repo (GitHub) pe copy safe.
3. **Team collaboration** — 5 developers ek hi project pe parallel kaam (branches), phir changes jodna (merge).
4. **Bug ka source dhoondhna** — `git log`, `git blame`, `git bisect` se pata chalta hai kaunse commit ne bug introduce kiya.
5. **Safe experiments** — naya idea branch pe try karo; kaam na aaye to branch delete, main code safe.
6. **Accountability aur audit** — har change ke saath author aur message.

## 4. Simple Hinglish explanation

Git ko **game ke save points** jaisa samjho. Game khelte waqt aap bade boss fight se pehle "save" karte ho; haar gaye to us save point se dobara shuru. Git mein har save point ko **commit** kehte hain.

Git ke teen "areas" samajhna sabse important hai:

| Area | Kya hai | Example |
| --- | --- | --- |
| **Working directory** | Aapke project folder ki files jinhe aap edit kar rahe ho | `Program.cs` mein naya endpoint likha |
| **Staging area (index)** | "Agle commit mein kya jayega" ki list | `git add Program.cs` |
| **Repository (.git folder)** | Saare commits ki permanent history | `git commit -m "..."` |

Staging area kyun? Kyunki aksar aap 5 files badalte ho lekin ek commit mein sirf related 2 daalna chahte ho — staging se aap chun sakte ho.

**Commit** = snapshot + message + author + time + parent commit ka reference. Har commit ka ek unique ID hota hai (hash, jaise `3c1b16f`).

**Distributed** ka matlab: GitHub ka server down ho tab bhi aap local commit, history dekhna, branch banana — sab kar sakte ho. Sirf push/pull ke liye network chahiye.

## 5. Normal-life example

```analogy
Normal life                                     → Git
Game ke save points                             → Commits
Save karne se pehle kaunsi cheezein rakhni hain → Staging area (git add)
Save slot pe likha note "boss se pehle"         → Commit message
Game ka alag path try karna (save copy pe)      → Branch
Dono paths ki achhi cheezein jodna              → Merge
Cloud save (doosre device pe bhi milega)        → GitHub (remote repository)
```

Farak: game mein ek hi player hota hai; Git mein 50 developers same project ke save points share karte hain, aur Git unke changes ko intelligently jod deta hai.

## 6. Software development example

EMS (Employee Management System) project ki ek din ki kahani, Git ke saath:

1. Subah: `git pull` — teammate ka kal ka kaam (Department feature) aa gaya.
2. Aap branch banate ho `feature/employee-search` aur search endpoint likhte ho.
3. Har chhoti logical progress pe commit: "feat: add search by name", "test: search tests".
4. Shaam ko push → GitHub pe Pull Request → teammate review karta hai → GitHub Actions tests chalata hai.
5. Approve + green → merge into `main` → CD pipeline Docker image banake deploy.
6. Agle din production pe search slow — `git log` se dikhta hai kaunsa commit, `git revert` se turant wapas.

Bina Git: zip files email, "kaunsa latest hai?" confusion, aur rollback ke liye manually purana code dhoondhna.

## 7. Architecture diagram

```mermaid
flowchart LR
    WD["Working directory<br/>(edit files)"] -->|"git add"| ST["Staging area<br/>(index)"]
    ST -->|"git commit"| LR["Local repository<br/>(.git: commits)"]
    LR -->|"git push"| RR[("Remote repository<br/>GitHub")]
    RR -->|"git fetch / git pull"| LR
    RR -->|"git clone"| NEW["Naye developer ka laptop"]
    LR -->|"git switch / restore"| WD
```

Aap working directory mein edit karte ho, `git add` se changes stage karte ho, `git commit` se local history mein save karte ho, aur `git push` se GitHub pe bhejte ho. Teammates `pull` / `clone` se wahi history apne laptop pe laate hain.

## 8. Step-by-step working process

Ek normal change ka lifecycle:

1. File edit karo → Git use **modified** dekhta hai.
2. `git status` → kaunsi files badli.
3. `git diff` → exactly kya badla (line by line).
4. `git add <file>` → change **staged**.
5. `git commit -m "message"` → staged changes ka snapshot **committed** (local history mein).
6. `git push` → commit remote (GitHub) pe.
7. Teammate `git pull` → unke paas bhi aa gaya.

File ki states: **untracked** (Git ne kabhi nahi dekhi) → **staged** → **committed (unmodified)** → edit karne pe **modified** → phir staged → committed. Ye cycle chalti rehti hai.

## 9. Installation and configuration

Is lesson mein sirf concept hai; installation agle lesson mein (Git for Windows, Visual Studio integration, identity setup).

Kya free hai, kya paid:

- **Git** — free, open source (GPLv2).
- **GitHub Free** — unlimited public aur private repositories; kuch features (jaise private repos pe branch protection / rulesets) paid plans (Pro, Team, Enterprise) mein — Advanced module mein detail.
- **Visual Studio / VS Code Git integration** — built-in, free.
- **GitHub Desktop** — free GUI app (optional).

Ek baat dhyan rakho: Git ke default branch ka naam abhi tak `master` hai (agar configure na karo), jabki GitHub naye repos mein `main` use karta hai. Git project ne announce kiya hai ki Git 3.0 se default `main` hoga; tab tak hum `init.defaultBranch main` set karenge (agle lesson mein).

## 10. Practical commands and code

Sirf dekhne ke liye — ye commands agle lessons mein detail mein chalayenge:

```terminal
$ git --version
$ git init
$ git status
$ git add .
$ git commit -m "chore: initial EMS solution skeleton"
$ git log --oneline
```

```code-explain
git commit -m "chore: initial EMS solution skeleton"
1. git commit → staged changes ka permanent snapshot banao
2. -m         → message command line pe hi do (editor nahi khulega)
3. "chore: …" → message: kya aur kyun; "chore:" ek convention prefix (Conventional Commits)
```

## 11. Expected output

`git log --oneline` do commits ke baad kuch aisa dikhata hai (ye output is course ke liye Git 2.43 pe asli run se liya gaya hai):

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git log --oneline
d13e57c docs: describe EMS API
3c1b16f chore: initial EMS solution skeleton
```

Har line = ek commit: short hash + message. Sabse naya upar. Aapke hashes alag honge, kyunki hash content, author aur time se banta hai.

## 12. Common errors and solutions

```callout-mistake
Galti: Git aur GitHub ko ek hi cheez samajhna
Kyun: Dono ka naam milta-julta hai.
Solution: Git = local tool (history, branches); GitHub = online hosting + collaboration. Interview mein ye common question hai.
```

```callout-mistake
Galti: Bahut bade commits ("poore hafte ka kaam")
Kyun: Review mushkil, revert mushkil, bug dhoondhna mushkil.
Solution: Chhote, logical commits — ek commit, ek purpose.
```

```callout-mistake
Galti: Commit message "update", "fix", "changes"
Kyun: 6 mahine baad koi nahi samjhega kya badla.
Solution: Kya + kyun likho: "fix: handle null department in employee search".
```

```callout-mistake
Error: "fatal: not a git repository (or any of the parent directories): .git"
Kyun: Aap aise folder mein ho jahan Git repo initialise nahi hua.
Solution: Sahi project folder mein `cd` karo, ya naya repo ho to `git init`.
```

## 13. Industry-level usage

- Practically har software company Git use karti hai — GitHub, Azure DevOps Repos, GitLab ya Bitbucket ke saath.
- **Everything as code:** application code ke saath Dockerfiles, CI/CD YAML, Kubernetes manifests, Terraform/Bicep — sab Git mein, sab review ke through.
- **GitOps:** Kubernetes cluster ki desired state Git mein; tools (Argo CD, Flux) cluster ko Git se sync karte hain.
- Compliance / audit (banking, insurance): har production change ka PR, reviewer aur commit traceable.

## 14. Best practices

- Har project pehle din se Git mein — "baad mein daalenge" nahi.
- Chhote commits, clear messages (Conventional Commits jaise `feat:`, `fix:`, `docs:`).
- Secrets (passwords, connection strings) kabhi commit nahi.
- Build output (`bin/`, `obj/`) commit nahi — `.gitignore`.
- Push regularly — laptop pe hi pada kaam risk hai.
- Main branch hamesha working state mein.

## 15. Beginner interview questions

### Q1. Version control system kya hai?
Files ke changes ka history record rakhne wala system — kisne, kab, kya badla; purane version pe wapas jaana aur collaboration possible.

### Q2. Git aur GitHub mein kya farak hai?
Git local distributed version control tool hai; GitHub Git repositories ki online hosting aur collaboration platform (PRs, issues, Actions).

### Q3. Staging area kya hai?
Working directory aur repository ke beech ka area jahan aap chunte ho ki agle commit mein kya jayega (`git add`).

### Q4. Commit kya hota hai?
Staged changes ka snapshot, message, author, timestamp aur parent commit reference ke saath; unique hash se identify hota hai.

## 16. Advanced interview questions

### Q1. Distributed aur centralized VCS (jaise SVN / TFVC) mein farak?
Centralized mein ek server pe history, client pe working copy — server ke bina commit/history nahi. Distributed (Git) mein har clone mein poori history; offline commit, branch, log; server single point of failure nahi.

### Q2. Git commit hash kaise banta hai aur iska fayda?
Commit object (tree, parent(s), author, committer, message) ke content ka cryptographic hash (default SHA-1; SHA-256 support bhi hai). Content badla to hash badla — integrity check; history tamper karna detectable.

### Q3. DevOps mein Git ko "single source of truth" kyun kehte hain?
Code, infrastructure, pipeline aur config sab Git mein; deployments Git commits/tags se trace hote hain; review, audit, rollback sab Git history se; GitOps mein cluster state Git se reconcile hoti hai.

### Q4. Git default branch `master` se `main` kaise hua?
Git mein `init.defaultBranch` config (Git 2.28 se) se default naam set hota hai; GitHub naye repos ke liye `main` use karta hai; Git project ne announce kiya hai ki Git 3.0 mein bina config ke default `main` hoga.

## 17. Hands-on assignment

- [ ] Apne kisi purane project folder mein dekho: kitni "final_v2" type files hain? List banao
- [ ] Git, GitHub aur Visual Studio Git integration ka farak apne shabdon mein 5 lines mein likho
- [ ] Working directory → staging → repository → remote ka diagram kaagaz pe banao
- [ ] Apni team ke liye 5 achhe aur 5 bure commit messages ke examples likho

## 18. Revision notes

- VCS = changes ki history; Git = distributed VCS (free, open source)
- GitHub = Git hosting + PRs, issues, Actions, security (alternatives: Azure DevOps, GitLab, Bitbucket)
- Teen areas: working directory → staging (git add) → repository (git commit)
- Remote: git push / git pull / git clone
- Commit = snapshot + message + author + parent; unique hash
- File states: untracked, modified, staged, committed
- Default branch: GitHub `main`; Git mein `init.defaultBranch` set karo (Git 3.0 mein default `main` planned)
- DevOps mein Git hi CI/CD, IaC aur GitOps ka base hai
