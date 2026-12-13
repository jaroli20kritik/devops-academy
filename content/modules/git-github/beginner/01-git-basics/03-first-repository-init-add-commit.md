---
slug: first-repository-init-add-commit
title: Pehli repository — git init, status, add, commit, log
module: git-github
difficulty: beginner
order: 3
estimatedMinutes: 45
prerequisites: [install-and-configure-git]
projectStep: 3
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Basics-Getting-a-Git-Repository
  - https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository
  - https://git-scm.com/book/en/v2/Git-Basics-Viewing-the-Commit-History
  - https://learn.microsoft.com/en-us/visualstudio/version-control/git-create-repository
lastVerified: 2026-12-10
---

## 1. What is it?

Is lesson mein aap EMS project ko Git repository banaoge — yahi **EMS Project Step 3: "Initialise Git"** hai. Paanch commands jo roz use honge:

| Command | Kaam |
| --- | --- |
| `git init` | Current folder ko Git repo banao (`.git` folder banta hai) |
| `git status` | Kaunsi files new / modified / staged hain |
| `git add` | Changes ko staging area mein daalo |
| `git commit` | Staged changes ka snapshot history mein save karo |
| `git log` | Commit history dekho |

Saath mein `git diff` (kya badla) aur `git show` (ek commit ki detail).

Is lesson ke saare terminal outputs is course ke liye Git 2.43 pe asli run se copy kiye gaye hain ("RECORDED OUTPUT" badge). Aapke commit hashes aur dates alag honge.

## 2. Why do we need it?

Har aage ka DevOps step Git repo pe khada hai:

- GitHub pe push (agla lesson) — repo chahiye.
- GitHub Actions CI (Module: GitHub Actions) — commits pe trigger.
- Docker image tag mein commit hash (traceability: "production mein kaunsa code chal raha hai?").

Aur roz ke kaam mein: `status` aur `diff` dekhe bina commit karna = galti se debug code, secrets ya extra files commit karna. Ye habits shuru se banana zaroori hai.

## 3. What problem does it solve?

1. **Project ka koi record nahi** → `git init` + pehla commit se history shuru.
2. **"Maine kya badla?"** → `git status` aur `git diff`.
3. **Unrelated changes ek saath** → `git add <file>` se chun ke stage karo, alag commits.
4. **"Ye line kab aur kyun aayi?"** → `git log`, `git show`.

## 4. Simple Hinglish explanation

Ek **courier packing** socho:

- Ghar mein saman bikhra hai = **working directory** (edited files).
- Jo saman box mein daala = **staging** (`git add`).
- Box seal karke label lagaya aur record mein entry = **commit** (`git commit -m "label"`).
- Record book = **log**.

`git status` aapko batata hai: kya saman abhi bahar hai (untracked / modified), kya box mein hai (staged).

Do important baatein:

- `git add .` current folder ki **saari** changes stage karta hai — convenient lekin dhyan se; pehle `git status` dekho.
- Pehle commit ko "root commit" kehte hain (koi parent nahi).

Visual Studio 2026 mein ye sab buttons se bhi hota hai: **Git → Create Git Repository**, aur **Git Changes** window mein stage (+), commit message, "Commit All". Andar wahi Git commands chalti hain — isliye CLI samajhna dono jagah kaam aata hai.

## 5. Normal-life example

```analogy
Courier packing                           → Git
Ghar mein bikhra saman                    → Working directory (modified / untracked)
Box mein rakha saman                      → Staging area (git add)
Box seal + label + register entry         → Commit (git commit -m)
Register book                             → git log
"Box mein kya hai?" list check karna      → git status / git diff --staged
```

Farak: courier box bhejne ke baad wapas nahi aata; Git commit hamesha history mein rehta hai aur kisi bhi waqt wapas dekha / restore kiya ja sakta hai.

## 6. Software development example

EMS solution ka minimal skeleton (pichhle Visual Studio module mein banaya tha). Folder:

```text
ems/
├── .gitignore
├── README.md
└── src/
    └── Ems.Api/
        └── Program.cs
```

`.gitignore` (detail ek lesson baad):

```text
bin/
obj/
.vs/
*.user
appsettings.Development.json
```

Flow:

1. `git init` → repo.
2. `git status` → teen untracked cheezein.
3. `git add .` → stage.
4. `git commit -m "chore: initial EMS solution skeleton"` → pehla commit.
5. README mein ek line add → `git diff` se dekho → add → commit "docs: describe EMS API".
6. `git log --oneline` → dono commits.

Asli EMS solution (Visual Studio wala) ke liye `.gitignore` ka `dotnet new gitignore` template better hai — bahut saare .NET/VS patterns ke saath aata hai.

## 7. Architecture diagram

```mermaid
stateDiagram-v2
    [*] --> Untracked: nayi file
    Untracked --> Staged: git add
    Staged --> Committed: git commit
    Committed --> Modified: file edit
    Modified --> Staged: git add
    Staged --> Modified: git restore --staged
    Modified --> Committed: git restore (changes discard)
```

Nayi file untracked hoti hai; `git add` use staged banata hai; `git commit` ke baad committed (unmodified). Edit karte hi modified, aur cycle dobara. `git restore --staged` stage se hatata hai; `git restore` working changes discard karta hai (dhyan se — wo changes chale jaate hain).

## 8. Step-by-step working process

1. Terminal mein EMS folder pe jao (`cd C:\src\ems`).
2. `git init` — `.git` hidden folder banta hai (isme poori history; ise kabhi manually mat chhedo).
3. `git status` — untracked files.
4. `git add .` — stage.
5. `git status` — "Changes to be committed".
6. `git commit -m "..."` — root commit.
7. Edit → `git status --short` → `git diff` → `git add` → `git diff --staged` → `git commit`.
8. `git log --oneline` aur `git show --stat HEAD`.

`HEAD` = "aap abhi kis commit pe ho" (current branch ka latest commit).

## 9. Installation and configuration

Pichhle lesson ka setup chahiye (identity + `init.defaultBranch main`). Agar default branch set nahi kiya aur Git 2.x hai, to `git init` ek hint ke saath `master` banayega — tab ye chalao:

```powershell
git branch -m main
```

Visual Studio 2026 ka tareeka: solution khol ke **Git → Create Git Repository** → "Local only" choose kar sakte ho (GitHub pe push agle lesson mein) → Create. Visual Studio `.gitignore` aur `.gitattributes` bhi add kar deta hai aur initial commit bana deta hai.

## 10. Practical commands and code

```terminal
$ mkdir ems
$ cd ems
$ git init
$ git status
$ git add .
$ git commit -m "chore: initial EMS solution skeleton"
$ git status --short
$ git diff
$ git add README.md
$ git diff --staged
$ git commit -m "docs: describe EMS API"
$ git log --oneline --graph --all
$ git show --stat HEAD
```

```code-explain
git log --oneline --graph --all
1. git log    → commit history dikhao (naya upar)
2. --oneline  → har commit ek line: short hash + message
3. --graph    → branches/merges ka ASCII graph
4. --all      → sirf current branch nahi, saari branches
```

Galti se stage ho gayi file ko unstage karna: `git restore --staged <file>`. Kisi file ke uncommitted changes discard karna: `git restore <file>` (wapas nahi aayenge).

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git init
Initialized empty Git repository in /tmp/gitlab/ems/.git/
$ git status
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.gitignore
	README.md
	src/

nothing added to commit but untracked files present (use "git add" to track)
$ git add .
$ git commit -m "chore: initial EMS solution skeleton"
[main (root-commit) 3c1b16f] chore: initial EMS solution skeleton
 3 files changed, 7 insertions(+)
 create mode 100644 .gitignore
 create mode 100644 README.md
 create mode 100644 src/Ems.Api/Program.cs
```

README edit ke baad:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git status --short
 M README.md
$ git diff
diff --git a/README.md b/README.md
index 479f163..2be5eda 100644
--- a/README.md
+++ b/README.md
@@ -1 +1,2 @@
 # Employee Management System
+Employee CRUD API
$ git add README.md
$ git commit -m "docs: describe EMS API"
[main d13e57c] docs: describe EMS API
 1 file changed, 1 insertion(+)
$ git log --oneline
d13e57c docs: describe EMS API
3c1b16f chore: initial EMS solution skeleton
```

`--short` mein pehla column = staged, doosra = working directory; ` M` = modified, staged nahi. `?? ` = untracked. Diff mein `+` = nayi line, `-` = hatai gayi line.

## 12. Common errors and solutions

```callout-mistake
Galti: Galat folder mein git init (jaise C:\Users\Ravi ya Desktop)
Kyun: Poora home folder Git repo ban jaata hai; har jagah "untracked" files.
Solution: `.git` folder us galat jagah se delete karo (sirf agar wahan koi zaroori history nahi), aur project folder mein init karo.
```

```callout-mistake
Error: "nothing to commit, working tree clean" lekin aapne file badli thi
Kyun: File save nahi hui, ya file .gitignore mein hai, ya galat folder.
Solution: Editor mein save, `git check-ignore -v <file>`, `git status` sahi repo mein.
```

```callout-mistake
Galti: Commit ke time editor (Vim) khul gaya aur nikalna nahi aata
Kyun: `-m` nahi diya aur default editor Vim hai.
Solution: Vim mein `Esc`, phir `:wq` Enter (save + exit). Aage se `-m` do ya core.editor set karo.
```

```callout-mistake
Galti: Bina dekhe `git add .` aur commit
Kyun: Debug files, local secrets, build output commit ho jaate hain.
Solution: Pehle `git status` aur `git diff`, phir add.
```

## 13. Industry-level usage

- Naye service ka repo template se banta hai (README, .gitignore, .gitattributes, .editorconfig, CI workflow, CODEOWNERS pehle se).
- Commit messages ke liye Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`) — changelog aur version bump automation possible.
- Bade repos mein `git log --oneline --graph` ke saath filters: `--author`, `--since`, `-- <path>`.
- CI pipelines commit SHA ko Docker image tag / build metadata mein daalti hain.

## 14. Best practices

- Commit se pehle hamesha `status` + `diff`.
- Ek commit = ek logical change; message mein kya + kyun.
- `.gitignore` pehle commit se hi.
- `.git` folder kabhi manually edit/copy mat karo.
- Kaam ke beech chhote commits; push regularly (agla lesson).
- Generated files (bin/obj, node_modules) commit nahi.

## 15. Beginner interview questions

### Q1. `git init` kya karta hai?
Current folder mein `.git` directory bana ke use naya Git repository banata hai.

### Q2. `git add` aur `git commit` mein farak?
add changes ko staging area mein daalta hai; commit staged changes ka permanent snapshot history mein banata hai.

### Q3. `git status --short` mein `??` aur ` M` ka matlab?
`??` untracked file; ` M` modified lekin staged nahi.

### Q4. HEAD kya hai?
Current checked-out commit ka pointer — normally current branch ka latest commit.

## 16. Advanced interview questions

### Q1. `git diff` aur `git diff --staged` mein farak?
`git diff` working directory vs staging (unstaged changes); `--staged` (ya `--cached`) staging vs last commit (jo commit hone wala hai).

### Q2. Galti se ek file stage ho gayi — commit se pehle kaise hataoge, aur commit ke baad?
Commit se pehle `git restore --staged <file>`. Commit ke baad (push se pehle) `git reset --soft HEAD~1` ya `git commit --amend`; push ke baad history rewrite ki jagah naya commit (file hatao) — aur agar secret tha to rotate karo.

### Q3. `git add -p` kab use karoge?
Ek file mein do alag-alag changes hon aur alag commits chahiye — patch mode mein hunk-by-hunk stage karte hain.

### Q4. Commit hash kis cheez pe depend karta hai? Same change do baar commit karo to same hash?
Tree (content), parent(s), author/committer (naam, email, time) aur message pe. Time ya parent alag hoga to hash alag — isliye same change ka bhi alag hash.

## 17. Hands-on assignment

- [ ] EMS folder (Visual Studio module wala solution) mein `git init` karo; branch `main` confirm karo
- [ ] `dotnet new gitignore` se `.gitignore` banao, aur pichhle lesson ka `.gitattributes` add karo
- [ ] `git status` → `git add .` → pehla commit "chore: initial EMS solution skeleton"
- [ ] README mein project description likho; `git diff` aur `git diff --staged` dono dekho; commit karo
- [ ] Ek file mein do alag changes karo aur `git add -p` se do alag commits banao
- [ ] `git log --oneline --graph --all` aur `git show --stat HEAD` ka output note karo

## 18. Revision notes

- EMS Step 3 = `git init` + pehla commit
- Daily loop: edit → status → diff → add → diff --staged → commit
- `git status --short`: `??` untracked, ` M` modified, `M ` staged, `A ` new staged
- `git restore --staged <file>` unstage; `git restore <file>` discard (permanent)
- `git log --oneline --graph --all`, `git show --stat HEAD`
- HEAD = current commit pointer
- Visual Studio: Git → Create Git Repository, Git Changes window
- Commit message: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`)
