---
slug: github-remote-push-pull-clone
title: GitHub pe repo — remote, push, pull, clone aur authentication
module: git-github
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [first-repository-init-add-commit]
projectStep: 3
officialDocs:
  - https://docs.github.com/en/get-started/git-basics/managing-remote-repositories
  - https://docs.github.com/en/get-started/git-basics/about-remote-repositories
  - https://docs.github.com/en/authentication/connecting-to-github-with-ssh
  - https://cli.github.com/manual/gh_repo_create
lastVerified: 2026-12-10
---

## 1. What is it?

Ab tak EMS repo sirf aapke laptop pe hai. **Remote repository** usi repo ki ek copy hai jo server pe rehti hai — hamare case mein **GitHub**. Remote ko ek naam dete hain, convention se **`origin`**.

Commands:

| Command | Kaam |
| --- | --- |
| `git remote add origin <url>` | Local repo ko remote se jodo |
| `git push -u origin main` | Local commits remote pe bhejo (pehli baar tracking set) |
| `git fetch` | Remote ke naye commits download karo, apni branch mat badlo |
| `git pull` | fetch + apni branch mein merge |
| `git clone <url>` | Remote repo ki poori copy naye folder mein |

Authentication: HTTPS (Git Credential Manager ya personal access token) ya SSH key. **GitHub CLI (`gh`)** ek optional free tool hai jo terminal se repo banana, PR kholna jaise kaam karta hai.

## 2. Why do we need it?

- **Backup** — laptop kharab ho to bhi code GitHub pe.
- **Team** — teammates clone karke kaam karein, push/pull se sync.
- **CI/CD ka trigger** — GitHub Actions tabhi chalega jab code GitHub pe push hoga.
- **Pull requests aur code review** — GitHub pe hote hain (Intermediate chapter).

EMS Step 3 ka doosra hissa: local repo ko GitHub pe push karna, taaki aage ke saare modules (Actions, SonarQube, Azure deploy) us repo se kaam kar sakein.

## 3. What problem does it solve?

1. **Single laptop pe code** — remote se safe copy.
2. **Code share karna** — zip / email ki jagah `git clone`.
3. **Sync** — `git pull` se teammates ke changes; `git status` batata hai aap remote se aage ho ya peeche.
4. **Secure access** — tokens / SSH keys se, password share kiye bina; access revoke karna aasan.

## 4. Simple Hinglish explanation

Remote ko **Google Drive folder** jaisa samjho, lekin smart:

- `push` = apne naye "save points" (commits) drive pe upload.
- `fetch` = drive pe kya naya hai, wo download karke dekh lo (apni files abhi mat chhedo).
- `pull` = download + apne kaam mein mila do.
- `clone` = poora folder history ke saath pehli baar download.

**Tracking branch:** `git push -u origin main` ke `-u` se aapki local `main` ko pata chal jaata hai ki uska partner `origin/main` hai. Iske baad sirf `git push` / `git pull` kaafi hai, aur `git status` batata hai "ahead by 2 commits" ya "behind by 1 commit".

`origin/main` ek **remote-tracking branch** hai — aapke laptop pe remote ki last-known state ka bookmark. `git fetch` usse update karta hai.

**Authentication options:**

| Tareeka | Kaise | Kab |
| --- | --- | --- |
| HTTPS + Git Credential Manager | Pehli baar browser mein GitHub login; token OS mein save | Windows pe sabse aasan (default) |
| HTTPS + Personal Access Token (fine-grained) | GitHub pe token bana ke password ki jagah | Scripts / special cases |
| SSH key | `ssh-keygen`, public key GitHub pe add | Linux/WSL, ya company policy |

## 5. Normal-life example

```analogy
Google Drive (normal life)                  → Git remote
Drive folder                                → GitHub repository (origin)
Apni files upload                           → git push
"Kya naya hai" check karke download         → git fetch
Download + apni copy update                 → git pull
Naye laptop pe poora folder download        → git clone
Drive ka login                              → GCM / token / SSH key
```

Farak: Drive file ka latest version rakhta hai; Git remote poori commit history rakhta hai, aur do logon ke parallel changes ko merge karna jaanta hai.

## 6. Software development example

EMS ko GitHub pe daalna — do tareeke.

**Tareeka A: GitHub website se**

1. github.com → **New repository** → naam `ems` → Private → README/.gitignore **mat** add karo (local repo mein pehle se hain; warna pehle push pe history conflict).
2. GitHub jo URL dikhata hai (`https://github.com/<aapka-username>/ems.git`) copy.
3. Local:

```powershell
git remote add origin https://github.com/<aapka-username>/ems.git
git push -u origin main
```

**Tareeka B: GitHub CLI**

```powershell
gh auth login
gh repo create ems --private --source=. --remote=origin --push
```

**Tareeka C: Visual Studio 2026** — Git Changes window → **Push** (ya Git → Push to Git service) → GitHub account select → repo naam, Private → Create and Push.

Teammate ke liye:

```powershell
git clone https://github.com/<aapka-username>/ems.git
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant Dev as Ravi (laptop)
    participant GH as GitHub (origin)
    participant TM as Priya (laptop)
    Dev->>GH: git push -u origin main
    TM->>GH: git clone
    GH-->>TM: poori history
    TM->>TM: edit + commit
    TM->>GH: git push
    Dev->>GH: git fetch
    GH-->>Dev: origin/main updated
    Dev->>Dev: git status: behind by 1
    Dev->>Dev: git pull (fast-forward)
```

Ravi push karta hai, Priya clone karke apna commit push karti hai. Ravi fetch karta hai to `origin/main` update hota hai aur status batata hai ki wo peeche hai; pull se uski `main` aage aa jaati hai.

## 8. Step-by-step working process

1. GitHub pe khali repo banao (ya `gh repo create`).
2. `git remote add origin <url>`; `git remote -v` se check.
3. `git push -u origin main` — pehli baar GCM browser login maangega.
4. GitHub page refresh — files aur commits dikhenge.
5. Rozana: kaam shuru karne se pehle `git pull`; commits ke baad `git push`.
6. Push reject ho ("fetch first") to pehle `git pull`, conflicts ho to resolve, phir push.

## 9. Installation and configuration

- **GitHub account:** github.com pe free account. GitHub Free mein private repositories bhi milti hain; kuch features (jaise private repos pe branch protection) paid plans mein — Advanced chapter.
- **Two-factor authentication (2FA):** account security ke liye on karo (GitHub ne code contributors ke liye 2FA requirement roll out ki hai).
- **GitHub CLI (optional, free):**

```powershell
winget install --id GitHub.cli
gh auth login
```

- **SSH (optional):**

```bash
ssh-keygen -t ed25519 -C "ravi@example.com"
# public key (~/.ssh/id_ed25519.pub) GitHub → Settings → SSH and GPG keys mein add
ssh -T git@github.com
```

SSH remote URL ka format: `git@github.com:<username>/ems.git`. Private key (`id_ed25519` bina `.pub`) kabhi share / commit nahi.

## 10. Practical commands and code

```terminal
$ git remote add origin https://github.com/<aapka-username>/ems.git
$ git remote -v
$ git push -u origin main
$ git branch -vv
$ git fetch
$ git status
$ git pull
```

```code-explain
git push -u origin main
1. git push → local commits remote pe bhejo
2. -u       → --set-upstream: local main ko origin/main track karwao (aage sirf git push)
3. origin   → remote ka naam
4. main     → kaunsi branch bhejni hai
```

Remote URL badalna (jaise HTTPS → SSH, ya repo rename): `git remote set-url origin <new-url>`.

## 11. Expected output

Neeche ka flow GitHub ki jagah local "bare" repository ko remote bana ke asli run kiya gaya (GitHub account ke bina same Git behaviour). Is sandbox ke push mein ek environment-specific "push negotiation" warning bhi aayi thi jo GitHub pe nahi aati, use yahan se hataya hai. GitHub pe push output mein upar kuch extra progress lines ("Enumerating objects…", "Writing objects…") aur aapka GitHub URL dikhega.

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026 — remote = local bare repo
$ git remote -v
origin	/tmp/gitlab/remote-ems.git (fetch)
origin	/tmp/gitlab/remote-ems.git (push)
$ git push -u origin main
To /tmp/gitlab/remote-ems.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
$ git branch -vv
* main d13e57c [origin/main] docs: describe EMS API
```

Teammate ne ek commit push kiya, ab aap:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026 — remote = local bare repo
$ git fetch
From /tmp/gitlab/remote-ems
   d13e57c..5af567b  main       -> origin/main
$ git status
On branch main
Your branch is behind 'origin/main' by 1 commit, and can be fast-forwarded.
  (use "git pull" to update your local branch)

nothing to commit, working tree clean
$ git pull
Updating d13e57c..5af567b
Fast-forward
 README.md | 1 +
 1 file changed, 1 insertion(+)
```

## 12. Common errors and solutions

```callout-mistake
Error: "! [rejected] main -> main (fetch first)" / "Updates were rejected because the remote contains work that you do not have locally"
Kyun: Remote pe aise commits hain jo aapke paas nahi (teammate ka push, ya GitHub pe README ke saath repo banaya).
Solution: `git pull`, conflicts ho to resolve, phir `git push`. `--force` mat use karo (doosron ka kaam mit sakta hai).
```

```callout-mistake
Error: "remote: Support for password authentication was removed" / "Authentication failed"
Kyun: Account password diya, ya purana token expire / revoke.
Solution: Git Credential Manager ka browser login, ya naya fine-grained token; Windows Credential Manager mein purani "git:https://github.com" entry hatao.
```

```callout-mistake
Error: "fatal: remote origin already exists"
Kyun: origin pehle se add hai.
Solution: `git remote -v` dekho; URL badalna ho to `git remote set-url origin <url>`.
```

```callout-mistake
Error: "Permission denied (publickey)"
Kyun: SSH key GitHub pe add nahi, ya ssh-agent mein load nahi.
Solution: Public key GitHub pe add karo, `ssh -T git@github.com` se test; ya HTTPS URL use karo.
```

## 13. Industry-level usage

- Company repos GitHub organization ke andar; access teams ke through (read / write / maintain / admin).
- Enterprise mein SSO ke saath GitHub Enterprise Cloud; tokens ko SSO authorize karna padta hai.
- Automation (CI) ke liye personal tokens ki jagah GitHub Actions ka built-in `GITHUB_TOKEN` ya GitHub Apps.
- Forks + pull requests open source mein; company repos mein mostly same-repo branches.
- Mirror / backup policies (GitHub ke saath doosri jagah backup) bade enterprises mein.

## 14. Best practices

- Din shuru: `git pull`; kaam ke baad: `git push`.
- Kabhi `--force` push shared branch pe nahi.
- 2FA on; tokens minimum permissions aur expiry ke saath (fine-grained).
- Private key / token kabhi repo, chat ya email mein nahi.
- Nayi GitHub repo khali banao jab local repo pehle se ho.
- `git status` regularly — ahead/behind dekhte raho.

## 15. Beginner interview questions

### Q1. `origin` kya hai?
Remote repository ka default naam (convention); `git clone` apne aap set karta hai.

### Q2. `git fetch` aur `git pull` mein farak?
fetch sirf remote changes download karke origin/* update karta hai; pull = fetch + current branch mein merge (ya rebase, config ke hisaab se).

### Q3. `git push -u` mein -u kya karta hai?
Upstream tracking set karta hai, taaki aage bina remote/branch naam ke push/pull ho aur status ahead/behind dikhaye.

### Q4. Teammate ke repo ki copy kaise lete hain?
`git clone <url>`.

## 16. Advanced interview questions

### Q1. HTTPS aur SSH authentication mein kya choose karoge aur kyun?
Windows pe HTTPS + Git Credential Manager (browser/SSO login, token secure store) sabse simple; SSH Linux/WSL pe common, firewall mein port 22 block ho to HTTPS. Dono secure; company policy (SSO, key management) decide karti hai.

### Q2. Remote-tracking branch (origin/main) kya hai?
Remote branch ki last-known state ka local read-only pointer; `git fetch` update karta hai; isse compare karke ahead/behind pata chalta hai.

### Q3. Push reject hua "fetch first" — kya karoge, aur force push kab theek hai?
Pull (merge/rebase) karke conflicts resolve, phir push. Force push sirf apni personal feature branch pe (rebase ke baad) aur `--force-with-lease` ke saath; shared branches (main) pe kabhi nahi — rulesets se block karo.

### Q4. CI pipeline ko repo access dene ke liye personal access token kyun avoid karte hain?
PAT ek insaan se bandha hota hai (insaan chhode to pipeline toote), broad permissions ho sakti hain; GITHUB_TOKEN (per-run, auto-expire) ya GitHub App (scoped, org-owned) better.

## 17. Hands-on assignment

- [ ] GitHub account pe 2FA on karo
- [ ] Private repo `ems` banao (bina README) aur local EMS repo push karo (website, gh ya Visual Studio — koi ek)
- [ ] Doosre folder mein `git clone` karo, wahan commit + push, phir pehle folder mein `git fetch` → `git status` → `git pull`
- [ ] `git branch -vv` ka output dekho aur ahead/behind samjho
- [ ] Bonus: SSH key bana ke `ssh -T git@github.com` test karo aur remote URL SSH pe switch karo

## 18. Revision notes

- Remote = server pe repo copy; default naam `origin`
- `git remote add origin <url>`, `git remote -v`, `git remote set-url`
- `git push -u origin main` (pehli baar), phir `git push`
- `git fetch` = download only; `git pull` = fetch + merge
- `git clone <url>` = poori history ke saath copy
- origin/main = remote-tracking branch; status mein ahead/behind
- Auth: HTTPS + GCM (Windows default), fine-grained token, ya SSH (ed25519)
- Push reject → pull pehle; shared branch pe force push nahi
