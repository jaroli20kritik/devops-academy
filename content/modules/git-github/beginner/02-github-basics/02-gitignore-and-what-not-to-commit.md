---
slug: gitignore-and-what-not-to-commit
title: .gitignore — kya commit nahi karna chahiye (build output, secrets)
module: git-github
difficulty: beginner
order: 2
estimatedMinutes: 35
prerequisites: [first-repository-init-add-commit]
projectStep: 3
officialDocs:
  - https://git-scm.com/docs/gitignore
  - https://docs.github.com/en/get-started/git-basics/ignoring-files
  - https://github.com/github/gitignore
  - https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-new-sdk-templates
lastVerified: 2026-12-10
---

## 1. What is it?

**`.gitignore`** repo root (ya kisi bhi folder) mein rakhi ek text file hai jo Git ko batati hai ki kaunsi **untracked** files / folders ko ignore karna hai — `git status` mein na dikhein aur `git add .` se stage na hon.

Important: `.gitignore` sirf **untracked** files pe kaam karta hai. Jo file pehle se commit ho chuki hai, use `.gitignore` mein daalne se wo ignore nahi hoti — use `git rm --cached` se tracking se hatana padta hai.

.NET ke liye: `dotnet new gitignore` command ek ready-made `.gitignore` deta hai (Visual Studio / .NET patterns ke saath). GitHub ka `github/gitignore` repo bhi bahut saari languages ke templates rakhta hai.

## 2. Why do we need it?

ASP.NET project mein bahut saari files **generate** hoti hain ya **machine-specific** hoti hain:

- `bin/`, `obj/` — build output (har build pe badalta hai; MBs mein).
- `.vs/` — Visual Studio ki local cache / settings.
- `*.user` — user-specific project settings.
- `appsettings.Development.json` (agar isme local secrets hain), `.env` files.
- `node_modules/` (React frontend) — hazaaron files, `npm ci` se wapas aati hain.
- `TestResults/`, coverage reports, logs.

Ye commit huin to: repo heavy, har PR mein noise, merge conflicts, aur sabse bada risk — **secrets leak**.

## 3. What problem does it solve?

1. **Repo bloat** — build output aur dependencies bahar.
2. **Noise in diffs** — reviewer ko sirf asli code changes dikhein.
3. **Merge conflicts in generated files** — `obj/` ke files pe conflicts khatam.
4. **Secret leaks** — local config / `.env` files bahar (lekin asli suraksha: secrets ko User Secrets / Key Vault mein rakhna).
5. **"Works on my machine" files** — personal IDE settings doosron pe thope na jaayein.

## 4. Simple Hinglish explanation

`.gitignore` ko **airport security ki "not allowed" list** samjho: list mein jo hai wo bag (commit) mein ja hi nahi sakta. Lekin jo pehle se plane mein chala gaya (already committed), list badalne se wapas nahi aata — use alag se nikalna padta hai.

Pattern rules (common):

| Pattern | Matlab |
| --- | --- |
| `bin/` | Kisi bhi level pe `bin` naam ka folder |
| `*.user` | `.user` extension wali saari files |
| `/secrets.txt` | Sirf root ki `secrets.txt` (slash shuru mein = root se) |
| `logs/**/*.log` | logs ke andar kisi bhi depth pe .log |
| `!keep.log` | Exception: ise ignore mat karo |
| `# comment` | Comment |

Debug karne ka best command: `git check-ignore -v <path>` — batata hai kaunsi `.gitignore` file ki kaunsi line us file ko ignore kar rahi hai.

**Global ignore:** OS / editor ki apni files (jaise `Thumbs.db`, `.DS_Store`) ko har repo mein daalne ki jagah personal global ignore file (`core.excludesFile`) mein rakh sakte ho. Project-specific cheezein repo ki `.gitignore` mein.

## 5. Normal-life example

```analogy
Airport (normal life)                        → .gitignore
"Not allowed in cabin" list                  → .gitignore patterns
Liquids, sharp items                         → bin/, obj/, .env, secrets
Pehle se plane mein rakha bag                → Already committed file (ignore ka asar nahi)
Bag plane se utaarna                         → git rm --cached <file>
Security officer se poochhna "ye kyun roka?" → git check-ignore -v <file>
```

Farak: airport security sab ko roakti hai; `.gitignore` sirf Git ko rokta hai — file disk pe bilkul safe rehti hai, bas repo mein nahi jaati.

## 6. Software development example

EMS repo ka `.gitignore` (.NET template ke upar project-specific additions):

```powershell
dotnet new gitignore
```

Phir end mein EMS-specific lines add:

```text
# --- EMS specific ---
# Local secrets / overrides (dev secrets User Secrets mein rakho)
appsettings.Development.json
appsettings.*.local.json
.env

# Frontend
web/node_modules/
web/dist/

# Local databases
*.db

# Test output
TestResults/
coverage/
```

Agar `appsettings.Development.json` mein koi secret nahi hai aur team ko shared dev settings chahiye, to use commit karna bhi theek hai — tab secrets alag (User Secrets) mein. Team decision document karo.

`.env.example` (bina asli values) commit karo taaki naye developer ko pata ho kaunse variables chahiye.

## 7. Architecture diagram

```mermaid
flowchart TB
    F["File in working directory"] --> T{"Pehle se tracked<br/>(committed)?"}
    T -- "Haan" --> TR["Git track karta rahega<br/>.gitignore ka asar nahi"]
    TR --> RM["Hatana ho: git rm --cached file<br/>+ .gitignore + commit"]
    T -- "Nahi" --> I{".gitignore pattern<br/>match?"}
    I -- "Haan" --> IG["Ignored: status mein nahi,<br/>git add . se stage nahi"]
    I -- "Nahi" --> UT["Untracked: status mein ??,<br/>git add se stage hoga"]
```

Pehla sawaal hamesha: file pehle se tracked hai ya nahi. Tracked file pe `.gitignore` kaam nahi karta; untracked file pe pattern match ho to ignored.

## 8. Step-by-step working process

1. Repo banate hi `.gitignore` add karo (pehle commit se pehle).
2. `dotnet new gitignore` (ya Visual Studio ka auto-added) + project-specific lines.
3. Build chalao, `git status` — `bin/obj` nahi dikhne chahiye.
4. Koi file ajeeb tarah se dikh rahi / nahi dikh rahi → `git check-ignore -v <path>`.
5. Galti se commit hui file: `.gitignore` mein add → `git rm --cached <file>` → commit.
6. Agar wo file **secret** thi: secret ko **rotate** karo (naya password/key), kyunki history aur GitHub pe wo pehle hi ja chuki hai.

## 9. Installation and configuration

Kuch install nahi karna. Options:

- `.NET SDK`: `dotnet new gitignore` (aur `dotnet new editorconfig` code style ke liye).
- GitHub pe naya repo banate waqt "Add .gitignore" template (VisualStudio) — lekin agar local repo pehle se hai to wahi local file use karo.
- Global ignore (personal OS / editor files):

```powershell
git config --global core.excludesFile "$HOME\.gitignore_global"
```

Phir `~/.gitignore_global` mein jaise `Thumbs.db`, `*.swp`.

## 10. Practical commands and code

```terminal
$ dotnet new gitignore
$ git status --short
$ git check-ignore -v src/Ems.Api/bin/Ems.Api.dll appsettings.Development.json
$ git rm --cached notes.env
$ git commit -m "chore: stop tracking notes.env"
```

```code-explain
git rm --cached notes.env
1. git rm    → file ko Git tracking se hatao
2. --cached  → sirf index/repo se; disk pe file rehne do (delete mat karo)
3. notes.env → kaunsi file; folder ke liye -r lagao: git rm -r --cached obj/
```

Poore repo mein jo files `.gitignore` match karti hain lekin tracked hain, unhe dekhna:

```terminal
$ git ls-files -ci --exclude-standard
```

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git status --short
$ git check-ignore -v src/Ems.Api/bin/Ems.Api.dll appsettings.Development.json
.gitignore:1:bin/	src/Ems.Api/bin/Ems.Api.dll
.gitignore:5:appsettings.Development.json	appsettings.Development.json
```

`bin/` folder mein dll aur `appsettings.Development.json` banane ke baad bhi `git status --short` khali hai — dono ignored. `check-ignore -v` ka format: `file:line:pattern<TAB>path`.

Galti se commit hui `notes.env`, `.gitignore` mein add karne ke baad bhi tracked thi:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git status --short
 M .gitignore
$ git rm --cached notes.env
rm 'notes.env'
$ git status --short
 M .gitignore
D  notes.env
```

`D ` = deletion staged (sirf repo se; disk pe file hai). Commit ke baad aage track nahi hogi — lekin purane commits mein abhi bhi hai.

## 12. Common errors and solutions

```callout-mistake
Problem: .gitignore mein add kiya, phir bhi file status mein "modified" dikhti hai
Kyun: File pehle se tracked hai.
Solution: `git rm --cached <file>` (folder: `-r`), commit karo.
```

```callout-mistake
Galti: Secret wali file ko git rm --cached karke "problem solved" maan lena
Kyun: Secret purane commits aur GitHub pe abhi bhi hai; clone karne wala dekh sakta hai.
Solution: Secret turant rotate/revoke karo. History rewrite (git filter-repo) sirf iske baad, aur team ke saath coordinate karke.
```

```callout-mistake
Galti: `.gitignore` ka naam galat (gitignore.txt, .gitignore.txt)
Kyun: Windows Explorer extension chhupata hai ya Notepad .txt jod deta hai.
Solution: Terminal se banao (`dotnet new gitignore`) aur `dir /a` / `ls -a` se naam check karo.
```

```callout-mistake
Galti: Poora `*.json` ignore kar dena
Kyun: appsettings.json, package.json, launchSettings.json jaisi zaroori files bhi ignore.
Solution: Specific naam / patterns; `git check-ignore -v` se verify.
```

## 13. Industry-level usage

- Repo templates mein standard `.gitignore`, `.gitattributes`, `.editorconfig`.
- GitHub secret scanning + push protection (Advanced chapter) `.gitignore` ke upar safety net — kyunki insaan galti karte hain.
- Pre-commit hooks / tools (jaise gitleaks) local pe secrets commit hone se pehle pakadte hain.
- `.dockerignore` bhi isi tarah Docker build context se files bahar rakhta hai (Docker module) — dono ko sync rakho.

## 14. Best practices

- `.gitignore` pehle commit se pehle.
- Language template + project-specific section with comments.
- Secrets ke liye `.gitignore` pe depend mat karo — secrets repo folder mein hi mat rakho (User Secrets, Key Vault, env vars).
- `.env.example` commit karo, `.env` nahi.
- Leak hua to pehle rotate, phir cleanup.
- `git check-ignore -v` se debug, guess se nahi.

## 15. Beginner interview questions

### Q1. `.gitignore` kya karta hai?
Untracked files/folders ko Git se ignore karwata hai — status mein nahi dikhte, `git add .` se stage nahi hote.

### Q2. ASP.NET project mein kaunse folders ignore karte hain?
`bin/`, `obj/`, `.vs/`, `*.user`, TestResults, local secrets / env files.

### Q3. .NET ke liye ready-made .gitignore kaise milta hai?
`dotnet new gitignore`, ya GitHub ke templates (`github/gitignore` repo, VisualStudio template).

### Q4. `.gitignore` mein `!` ka kya matlab hai?
Negation — pehle ignore hui pattern mein se is file ko ignore mat karo.

## 16. Advanced interview questions

### Q1. Pehle se committed file ko ignore kaise karoge?
`.gitignore` mein pattern add, `git rm --cached <file>` (folders ke liye `-r`), commit. Disk pe file rehti hai; purani history mein rahegi.

### Q2. Galti se production database password push ho gaya. Steps?
Turant password rotate/revoke; impact check (logs, access); secret ko code se hata ke secure store (Key Vault/User Secrets) mein; zarurat ho to history rewrite (git filter-repo) + force push coordinate + GitHub support se cached views; push protection / secret scanning enable; postmortem.

### Q3. `.gitignore` aur `.git/info/exclude` aur global excludesFile mein farak?
.gitignore repo mein commit hoti hai (team-wide); .git/info/exclude local repo-specific, share nahi hoti; global excludesFile aapke saare repos ke liye personal patterns.

### Q4. `.gitignore` aur `.dockerignore` mein relation?
Dono alag tools ke liye: .gitignore Git tracking se, .dockerignore Docker build context se files bahar rakhta hai. Secrets / bin / obj / node_modules dono mein hone chahiye; ek mein hone se doosre pe asar nahi.

## 17. Hands-on assignment

- [ ] EMS repo mein `dotnet new gitignore` chalao aur EMS-specific section add karo
- [ ] Build chalao (`dotnet build`), `git status` se confirm karo ki bin/obj nahi dikhte
- [ ] `git check-ignore -v` se 3 alag files ka reason dekho
- [ ] Test ke liye ek `notes.env` commit karo, phir use `git rm --cached` se untrack karo aur commit
- [ ] `.env.example` banao jisme sirf variable names hon (values nahi)
- [ ] `git ls-files -ci --exclude-standard` chala ke dekho koi ignored-but-tracked file to nahi

## 18. Revision notes

- `.gitignore` sirf untracked files pe kaam karta hai
- .NET: `dotnet new gitignore`; ignore bin/, obj/, .vs/, *.user, TestResults/, secrets
- Patterns: `folder/`, `*.ext`, `/root-only`, `**`, `!exception`, `# comment`
- Debug: `git check-ignore -v <path>`
- Tracked file hatao: `git rm --cached` (+ `-r` folders)
- Leak hua secret: pehle rotate, phir cleanup — history mein rehta hai
- `.env.example` commit, `.env` nahi
- Global personal ignore: `core.excludesFile`
