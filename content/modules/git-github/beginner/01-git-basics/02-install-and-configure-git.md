---
slug: install-and-configure-git
title: Git install aur configure karna (Windows + Visual Studio)
module: git-github
difficulty: beginner
order: 2
estimatedMinutes: 35
prerequisites: [what-is-version-control-and-git]
projectStep: null
officialDocs:
  - https://git-scm.com/install/windows
  - https://git-scm.com/book/en/v2/Getting-Started-First-Time-Git-Setup
  - https://git-scm.com/docs/git-config
  - https://learn.microsoft.com/en-us/visualstudio/version-control/git-settings
lastVerified: 2026-12-10
---

## 1. What is it?

Git use karne se pehle do kaam: **install** aur **first-time configuration**.

- Windows pe Git ka official package **Git for Windows** hai — isme `git` command, **Git Bash** (Linux-jaisa terminal), aur **Git Credential Manager (GCM)** (GitHub login securely save karne ke liye) aate hain.
- Visual Studio 2026 ke andar bhi Git integration hai (Git Changes window), aur Visual Studio installer apne saath Git install kar sakta hai.
- Configuration (`git config`) mein aap batate ho ki aap kaun ho (naam, email), default branch kya ho, editor kaunsa, line endings kaise handle hon.

10 Dec 2026 ko git-scm.com pe Git for Windows ka latest maintained build 2.56.0 tha; aap install karte waqt jo latest ho wahi lo.

## 2. Why do we need it?

- Har commit mein author ka naam aur email jaata hai — galat config = galat author, aur GitHub pe commits aapke profile se link nahi honge.
- Default branch `main` set na kiya to `git init` `master` banayega, aur GitHub (`main`) se mismatch hoga.
- Windows (CRLF) aur Linux containers / CI runners (LF) ke beech line endings ka issue — `.sh` scripts Docker mein fail ho sakti hain.
- Credential Manager ke bina har push pe token paste karna padega.

Ek baar sahi setup = baad mein bahut saari ajeeb problems se bachav.

## 3. What problem does it solve?

1. **Anonymous / galat commits** — `user.name` / `user.email` se sahi author.
2. **Branch name mismatch** — `init.defaultBranch main`.
3. **Line ending chaos** — `core.autocrlf` aur `.gitattributes`.
4. **Password prompts** — GCM browser se GitHub login karke token securely Windows Credential Manager mein rakhta hai. (GitHub ab Git operations ke liye account password accept nahi karta; token, GCM ya SSH chahiye.)
5. **Editor confusion** — `core.editor` se apna editor (VS Code / Notepad) set karo.

## 4. Simple Hinglish explanation

Git config ke **teen levels** hain — jaise office ke rules:

| Level | Flag | File | Kis pe lagta hai |
| --- | --- | --- | --- |
| System | `--system` | Git install folder | Us machine ke saare users |
| Global | `--global` | `%USERPROFILE%\.gitconfig` (Windows) / `~/.gitconfig` | Aapke saare repos |
| Local | `--local` (default) | `<repo>/.git/config` | Sirf us repo pe |

Neeche wala level upar wale ko override karta hai: local > global > system. Example: global email personal ho, lekin office repo mein local email office ka.

**Line endings:** Windows text files line khatam karne ke liye CRLF (`\r\n`) use karta hai, Linux/macOS LF (`\n`). Git for Windows installer default mein `core.autocrlf=true` rakhta hai: checkout pe CRLF, commit pe LF. Team-level guarantee ke liye repo mein `.gitattributes` file better hai (wo har machine pe same rule lagati hai).

## 5. Normal-life example

```analogy
Office life                                   → Git config
Company-wide rules (sab pe)                   → --system
Aapki personal settings (har project pe)      → --global (~/.gitconfig)
Ek specific client ke project ke rules        → --local (.git/config)
ID card pe naam aur email                     → user.name / user.email
Office ka locker jisme chabi safe             → Git Credential Manager
```

Farak: office ID card koi check karta hai; Git `user.email` verify nahi karta — koi bhi kuch bhi likh sakta hai. Isliye serious teams commit signing (SSH/GPG) use karti hain — Advanced module mein.

## 6. Software development example

EMS team mein naya developer join karta hai. Uska Day-1 Git setup checklist:

1. Git for Windows install (default options theek hain; editor apna choose karo).
2. Global identity: office email jo GitHub account mein added ho.
3. `init.defaultBranch main`.
4. Visual Studio 2026 mein Tools → Options → Source Control → Git Global Settings check karo (wahi `.gitconfig` dikhata hai).
5. Repo clone karo — pehli baar push/clone pe GCM browser khol ke GitHub login karayega.

Aur repo mein `.gitattributes` (team ne commit ki hui):

```text
* text=auto
*.sh text eol=lf
*.cs text diff=csharp
*.sln text eol=crlf
*.png binary
```

## 7. Architecture diagram

```mermaid
flowchart TB
    SYS["System config<br/>(Git install folder)"] --> EFF["Effective config<br/>(git config --list --show-origin)"]
    GLO["Global config<br/>~/.gitconfig<br/>user.name, user.email,<br/>init.defaultBranch"] --> EFF
    LOC["Local config<br/>repo/.git/config<br/>remote origin, branch tracking"] --> EFF
    EFF --> GIT["git commands"]
    GIT --> GCM["Git Credential Manager"]
    GCM --> WCM["Windows Credential Manager<br/>(token stored)"]
    GCM --> GH["GitHub (HTTPS)"]
```

Teeno levels mil ke "effective config" banate hain jo Git commands use karti hain. HTTPS se GitHub pe push karte waqt Git, Credential Manager se token leta hai jo Windows ke secure store mein hota hai.

## 8. Step-by-step working process

1. git-scm.com/install/windows se installer download karo (ya `winget`).
2. Installer: default editor choose karo; "Git Credential Manager" enabled rehne do; line endings ka default ("Checkout Windows-style, commit Unix-style") theek hai.
3. Naya terminal (PowerShell / Git Bash) kholo → `git --version`.
4. Identity set karo (`user.name`, `user.email`).
5. `init.defaultBranch main` set karo.
6. `git config --global --list` se check.
7. Visual Studio → Git Global Settings mein wahi values dikhni chahiye.

## 9. Installation and configuration

Winget se (official git-scm page pe diya command):

```powershell
winget install --id Git.Git -e --source winget
```

git-scm.com ke mutabiq winget aur Chocolatey packages Git for Windows project maintain nahi karta, isliye version thoda peeche ho sakta hai — latest chahiye to official installer lo.

Identity aur defaults:

```powershell
git config --global user.name "Ravi Kumar"
git config --global user.email "ravi@example.com"
git config --global init.defaultBranch main
git config --global core.editor "code --wait"
git config --global pull.rebase false
```

(`core.editor` sirf tab jab VS Code installed ho. `pull.rebase false` = `git pull` merge karega — beginners ke liye predictable; rebase lesson mein alternatives.)

**GitHub email privacy:** GitHub aapko `<id>+<username>@users.noreply.github.com` jaisa no-reply email deta hai (Settings → Emails). Public repos mein personal email chhupana ho to wahi use karo.

## 10. Practical commands and code

```terminal
$ git --version
$ git config --global user.name "Ravi Kumar"
$ git config --global user.email "ravi@example.com"
$ git config --global init.defaultBranch main
$ git config --global --list
$ git config --list --show-origin
```

```code-explain
git config --global user.email "ravi@example.com"
1. git config        → Git settings padho / likho
2. --global          → aapke user ki ~/.gitconfig file (saare repos)
3. user.email        → key: commits mein author email
4. "ravi@example.com"→ value; GitHub account mein yahi email ho to commits profile se link honge
```

Ek repo mein alag email (office repo):

```terminal
$ git config user.email "ravi.kumar@company.example"
$ git config user.email
```

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git config --global --list
user.name=Ravi Kumar
user.email=ravi@example.com
init.defaultbranch=main
```

Git keys ko case-insensitive maanta hai, isliye `init.defaultBranch` list mein `init.defaultbranch` dikh sakta hai. `git --version` Windows pe kuch aisa dikhayega: `git version 2.56.0.windows.1` (aapka version install ke hisaab se). `--show-origin` har value ke saath file path dikhata hai — "ye setting kahan se aa rahi hai" debug karne ke liye.

## 12. Common errors and solutions

```callout-mistake
Error: "Author identity unknown *** Please tell me who you are."
Kyun: user.name / user.email set nahi.
Solution: Upar wale do `git config --global` commands chalao.
```

```callout-mistake
Error: 'git' is not recognized as an internal or external command
Kyun: Install ke baad purana terminal khula hai, ya PATH mein Git nahi.
Solution: Naya terminal kholo; installer mein "Git from the command line" option select tha ya nahi check karo.
```

```callout-mistake
Problem: GitHub pe commits aapke profile se link nahi (grey avatar)
Kyun: Commit email GitHub account ke emails mein nahi.
Solution: GitHub → Settings → Emails mein add karo, ya user.email ko account wale email / noreply pe set karo (aage ke commits ke liye).
```

```callout-mistake
Problem: Shell script Docker container mein "/bin/sh^M: bad interpreter"
Kyun: Script CRLF line endings ke saath checkout hui.
Solution: `.gitattributes` mein `*.sh text eol=lf`, phir file renormalize (`git add --renormalize .`).
```

## 13. Industry-level usage

- Companies onboarding scripts / docs mein standard `git config` aur `.gitattributes` dete hain.
- Office laptops pe Git Credential Manager ke saath SSO (company GitHub Enterprise / Azure DevOps).
- Kai teams SSH keys ya commit signing (verified badge) enforce karti hain.
- CI runners (GitHub Actions) pe Git pehle se installed hota hai; pipeline apni identity khud set karti hai (bots ke liye).

## 14. Best practices

- Identity sahi aur GitHub account se matching.
- `init.defaultBranch main`.
- Repo mein `.gitattributes` — machine-specific `autocrlf` pe depend mat karo.
- Credentials sirf GCM / SSH agent mein — plain text files mein token kabhi nahi.
- Git regularly update karo (security fixes aate rehte hain).
- `git config --list --show-origin` se settings debug karo.

## 15. Beginner interview questions

### Q1. Git ki identity kaise set karte hain?
`git config --global user.name "..."` aur `git config --global user.email "..."`.

### Q2. Git config ke levels kaunse hain?
System, global (user ki ~/.gitconfig), local (repo ki .git/config); local sabse zyada priority.

### Q3. init.defaultBranch kya karta hai?
`git init` naye repo mein pehli branch ka naam kya rakhe — aaj kal `main`.

### Q4. Git Credential Manager kya hai?
Git for Windows ke saath aane wala helper jo GitHub/Azure DevOps login handle karke credentials OS ke secure store mein rakhta hai.

## 16. Advanced interview questions

### Q1. core.autocrlf aur .gitattributes mein farak, aur team ke liye kya better?
autocrlf har developer ki local setting hai (inconsistent ho sakti hai); .gitattributes repo mein commit hoti hai aur sab pe same normalisation rules lagati hai — team ke liye .gitattributes better.

### Q2. Office aur personal GitHub accounts ek hi laptop pe kaise manage karoge?
Global identity personal, office repos mein local user.email; ya `includeIf "gitdir:C:/work/"` se folder-based config; credentials alag (GCM accounts ya alag SSH keys + host aliases).

### Q3. Kisi ne kisi aur ke email se commit kar diya — Git kaise rokta hai?
Git email verify nahi karta. Commit signing (GPG/SSH/S/MIME) + GitHub "Verified" badge aur rulesets mein "require signed commits" se authenticity enforce hoti hai.

### Q4. GitHub HTTPS pe password se push kyun nahi hota?
GitHub Git operations ke liye account password authentication support nahi karta; personal access token, GCM (OAuth) ya SSH key chahiye — zyada secure aur revocable.

## 17. Hands-on assignment

- [ ] Git for Windows install karo aur `git --version` ka output note karo
- [ ] Global name, email aur `init.defaultBranch main` set karo; `git config --global --list` se verify
- [ ] `git config --list --show-origin` chala ke dekho kaunsi setting kis file se aa rahi hai
- [ ] Visual Studio 2026 → Tools → Options → Source Control → Git Global Settings mein same values confirm karo
- [ ] Ek `.gitattributes` file banao (upar wala example) — agle lesson ke EMS repo mein use hogi

## 18. Revision notes

- Windows: Git for Windows (git, Git Bash, Git Credential Manager)
- `git config --global user.name / user.email` — commits ka author
- `init.defaultBranch main`
- Levels: system < global < local
- Line endings: Windows CRLF vs Linux LF; `.gitattributes` team ke liye
- GitHub password se Git auth nahi — GCM / token / SSH
- Debug: `git config --list --show-origin`
- winget/choco packages official maintainers ke nahi — latest ke liye git-scm.com
