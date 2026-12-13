---
slug: undo-and-history
title: Galtiyan theek karna — revert, reset, reflog, cherry-pick
module: git-github
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [rebase-and-stash]
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Basics-Undoing-Things
  - https://git-scm.com/docs/git-revert
  - https://git-scm.com/docs/git-reset
  - https://git-scm.com/docs/git-reflog
lastVerified: 2026-12-10
---

## 1. What is it?

Git mein galti theek karne ke kai tools hain; sahi tool is pe depend karta hai ki **galti push hui hai ya nahi**:

| Tool | Kya karta hai | History rewrite? | Shared branch pe safe? |
| --- | --- | --- | --- |
| `git revert <commit>` | Naya commit jo us commit ka ulta change karta hai | Nahi | Haan |
| `git reset --soft/--mixed/--hard <commit>` | Branch pointer peeche le jaata hai | Haan | Nahi (sirf local / unpushed) |
| `git commit --amend` | Aakhri commit badalta hai (message/files) | Haan | Sirf unpushed |
| `git reflog` | HEAD kahan-kahan raha — "lost" commits dhoondhna | — | Local safety net |
| `git cherry-pick <commit>` | Kisi commit ka change current branch pe copy | Naya commit | Haan |
| `git restore <file>` | File ke uncommitted changes discard | — | — |

Is lesson ke saare Git outputs asli run se recorded hain (Git 2.43).

## 2. Why do we need it?

Production incident: kal raat ke deploy ke baad salary rounding galat. Fastest safe fix = **bad commit revert** → pipeline → deploy. Ye DevOps ka "rollback via Git" hai — history saaf rehti hai aur audit trail bhi.

Aur roz ke kaam mein: galat message, file bhool gaye, galat branch pe commit, `reset --hard` se kaam "gayab" — sab ka ilaaj Git ke paas hai, agar sahi command pata ho.

Release branches pe hotfix pahunchana (`cherry-pick`) — purane supported versions ke liye zaroori.

## 3. What problem does it solve?

1. **Bad commit already pushed** → `revert` (history rewrite nahi).
2. **Local commits galat / messy** → `reset`, `--amend`.
3. **"Mera commit kho gaya"** → `reflog` (lagbhag 90 din tak entries by default).
4. **Fix ko doosri branch pe le jaana** → `cherry-pick`.
5. **Uncommitted changes phenkne** → `restore`.

## 4. Simple Hinglish explanation

**Revert** = bank mein galat transaction ka **reverse entry**. Galat entry mitayi nahi jaati; ek nayi entry jo usse cancel kare. Sab ke paas same history — isliye shared branches pe safe.

**Reset** = apni **personal diary ke pages phaad dena** — sirf tab theek jab kisi aur ne wo pages copy nahi kiye (push nahi hua). Teen modes:

| Mode | Branch pointer | Staging | Working files |
| --- | --- | --- | --- |
| `--soft` | Peeche | Changes staged rehte hain | Same |
| `--mixed` (default) | Peeche | Changes unstaged | Same |
| `--hard` | Peeche | Saaf | **Changes delete** |

`--hard` khatarnak hai: uncommitted changes wapas nahi aate. Committed cheezein reflog se mil jaati hain.

**Reflog** = Git ki **CCTV** — HEAD har jagah gaya uska record (commit, reset, rebase, switch). `HEAD@{1}` = ek step pehle HEAD kahan tha.

**Cherry-pick** = doosri branch ke ek commit ki **photocopy** apni branch pe (naya hash, same change).

## 5. Normal-life example

```analogy
Normal life                                   → Git
Bank ka reverse transaction entry             → git revert (shared history safe)
Apni rough diary ke pages phaadna             → git reset (sirf unpushed)
Pages phaad ke kachre mein (wapas nahi)       → reset --hard (uncommitted changes gone)
CCTV recording                                → git reflog
Ek recipe ki photocopy doosri kitchen mein    → git cherry-pick
Aakhri letter pe typo theek karke dobara bhejna (bhejne se pehle) → git commit --amend
```

Farak: CCTV hamesha nahi rehti — reflog local hai (clone mein nahi aata) aur purani entries expire hoti hain; isliye "reflog bacha lega" pe aankh band karke bharosa mat karo.

## 6. Software development example

EMS `main` pe commits:

```text
8e0e8a0 fix: null check in employee search
c73e721 feat: csv export
2c6e5df feat: salary rounding       <- yahi production bug
9ba988f feat: bonus calculation
a9104ed feat: employee list
```

**Production fix (pushed history):**

```powershell
git switch -c fix/revert-salary-rounding
git revert 2c6e5df
git push -u origin fix/revert-salary-rounding
# PR → CI → merge → deploy
```

**Release branch pe security fix:** `release/1.0` (customer version) ko `fix: null check` chahiye:

```powershell
git switch release/1.0
git cherry-pick 8e0e8a0
```

**Local cleanup:** unpushed "wip: temp" commit hatao lekin changes rakho:

```powershell
git reset --soft HEAD~1
```

**Galat branch pe commit kar diya (main pe, unpushed):**

```powershell
git switch -c feature/correct-branch   # commit is branch pe aa gaya
git branch -f main origin/main          # main ko wapas remote state pe
```

## 7. Architecture diagram

```mermaid
flowchart TB
    Q{"Galti push ho chuki hai?<br/>(doosron ke paas hai?)"}
    Q -- "Haan" --> RV["git revert <commit><br/>naya ulta commit → PR"]
    Q -- "Nahi" --> L{"Kya chahiye?"}
    L -- "Aakhri commit message/file theek" --> AM["git commit --amend"]
    L -- "Commits hatao, changes rakho" --> RS["git reset --soft / --mixed"]
    L -- "Sab phenko" --> RH["git reset --hard (dhyan se)"]
    RH -. "galti ho gayi?" .-> RF["git reflog → git reset --hard HEAD@{n}"]
    X["Fix doosri branch pe chahiye"] --> CP["git cherry-pick <commit>"]
```

Sabse pehla sawaal: kya galti shared hai? Haan to revert. Nahi to amend / reset. Reset --hard galat ho gaya to reflog. Fix doosri branch pe le jaana ho to cherry-pick.

## 8. Step-by-step working process

**Revert:** `git log --oneline` se hash → `git revert <hash>` (editor message; `--no-edit` default message) → conflict ho to resolve → `git revert --continue` → push/PR.

**Merge commit revert:** `git revert -m 1 <merge-hash>` (`-m 1` = main wali parent line rakho).

**Reset:** `git reset --soft HEAD~1` / `git reset HEAD~1` / `git reset --hard HEAD~1`; `HEAD~1` = ek commit peeche.

**Reflog recovery:** `git reflog` → sahi entry (`HEAD@{n}`) → `git reset --hard HEAD@{n}` ya `git switch -c rescue HEAD@{n}`.

**Cherry-pick:** target branch pe jao → `git cherry-pick <hash>` → conflict ho to resolve → `git cherry-pick --continue`; cancel `--abort`. `-x` option message mein "(cherry picked from commit ...)" jodta hai — traceability ke liye achha.

## 9. Installation and configuration

Kuch install nahi. Helpful settings / habits:

```powershell
git config --global alias.lg "log --oneline --graph --decorate --all"
git config --global alias.undo "reset --soft HEAD~1"
```

Phir `git lg` aur `git undo`.

Visual Studio 2026: Git Repository window mein commit pe right-click → **Revert**, **Cherry-Pick**, **Reset → Keep Changes (--mixed) / Delete Changes (--hard)**. Andar wahi commands.

Reflog expiry config (`gc.reflogExpire`, default 90 din reachable entries ke liye) — normally badalne ki zarurat nahi.

## 10. Practical commands and code

```terminal
$ git revert --no-edit HEAD~2
$ git reset --soft HEAD~1
$ git reset HEAD tmp.txt
$ git reset --hard HEAD~1
$ git reflog -6
$ git reset --hard HEAD@{1}
$ git cherry-pick main~1
```

```code-explain
git reset --hard HEAD@{1}
1. git reset → current branch pointer ko kisi commit pe le jao
2. --hard    → staging aur working files bhi usi commit jaisi (uncommitted changes delete)
3. HEAD@{1}  → reflog entry: HEAD ek step pehle kahan tha (yahan: galat reset se pehle)
```

PowerShell mein `HEAD@{1}` ko quotes mein likho (`'HEAD@{1}'`), kyunki `{}` PowerShell ke liye special hai.

## 11. Expected output

Revert (pushed history safe):

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git log --oneline
8e0e8a0 fix: null check in employee search
c73e721 feat: csv export
2c6e5df feat: salary rounding
9ba988f feat: bonus calculation
a9104ed feat: employee list
$ git revert --no-edit HEAD~2
[main 966a6d9] Revert "feat: salary rounding"
 Date: Thu Dec 10 12:00:00 2026 +0530
 1 file changed, 1 deletion(-)
 delete mode 100644 SalaryRounding.cs
$ git log --oneline -3
966a6d9 Revert "feat: salary rounding"
8e0e8a0 fix: null check in employee search
c73e721 feat: csv export
```

Galat `reset --hard` aur reflog se wapas:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git reset --hard HEAD~1
HEAD is now at 0d63c01 feat: salary rounding (buggy)
$ git reflog -6
0d63c01 HEAD@{0}: reset: moving to HEAD~1
d3f728e HEAD@{1}: reset: moving to HEAD~1
4ae7562 HEAD@{2}: commit: wip: temp
d3f728e HEAD@{3}: commit: feat: csv export
0d63c01 HEAD@{4}: commit: feat: salary rounding (buggy)
31acd7d HEAD@{5}: commit: feat: bonus calculation
$ git reset --hard HEAD@{1}
HEAD is now at d3f728e feat: csv export
```

Cherry-pick release branch pe:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git switch release/1.0
Switched to branch 'release/1.0'
$ git cherry-pick main~1
[release/1.0 5323c31] fix: null check in employee search
 Date: Thu Dec 10 12:00:00 2026 +0530
 1 file changed, 1 insertion(+)
 create mode 100644 NullCheck.cs
$ git log --oneline
5323c31 fix: null check in employee search
9ba988f feat: bonus calculation
a9104ed feat: employee list
```

Cherry-picked commit ka hash (`5323c31`) original (`8e0e8a0`) se alag — naya commit hai. (Ye teen runs alag sandbox repos mein the.)

## 12. Common errors and solutions

```callout-mistake
Galti: Pushed main pe reset --hard + force push "rollback" ke liye
Kyun: Teammates ki history toot jaati hai; doosron ke commits gayab ho sakte hain.
Solution: Shared branch pe hamesha revert; main pe force push ruleset se block.
```

```callout-mistake
Galti: reset --hard se uncommitted kaam kho diya
Kyun: --hard working files overwrite karta hai; uncommitted changes reflog mein nahi hote.
Solution: Pehle `git status`; doubt ho to `git stash` ya WIP commit, phir reset.
```

```callout-mistake
Error: revert ke dauraan "CONFLICT ... could not revert"
Kyun: Baad ke commits ne wahi lines badli.
Solution: Conflict resolve → `git add` → `git revert --continue`; ya `git revert --abort`.
```

```callout-mistake
Galti: Bade feature ke 20 commits ek-ek cherry-pick karna
Kyun: Conflicts aur missing dependencies; release branch toot sakti hai.
Solution: Cherry-pick chhote, self-contained fixes ke liye; bade features normal release flow se.
```

## 13. Industry-level usage

- Production rollback: pehle **deployment rollback** (purana image/tag redeploy — tez), phir Git mein revert PR (source of truth sahi).
- Squash merge wali teams mein ek PR = ek commit, to revert bhi ek commit — aasan.
- Release branches pe `cherry-pick -x` se traceability; hotfix pehle main mein.
- `git bisect` se binary search karke bug laane wala commit dhoondhna (tests ke saath automate: `git bisect run`).
- Incident postmortems mein Git history (kaunsa commit, kaunsa PR, kisne review) evidence.

## 14. Best practices

- Pushed = revert; unpushed = reset/amend.
- `--hard` se pehle `git status`.
- Force push sirf apni branch pe, `--force-with-lease`.
- Cherry-pick ke saath `-x`.
- Fix pehle main mein, phir release branches mein.
- Undo se ghabrao mat — reflog local safety net hai (expiry ke andar).

## 15. Beginner interview questions

### Q1. git revert aur git reset mein farak?
revert naya commit banake change ulta karta hai (history same, shared safe); reset branch pointer peeche le jaata hai (history rewrite, sirf local/unpushed).

### Q2. reset ke --soft, --mixed, --hard mein farak?
soft: changes staged; mixed: changes unstaged; hard: changes delete. Teeno mein branch pointer peeche.

### Q3. Aakhri commit ka message kaise theek karte hain (push se pehle)?
`git commit --amend -m "naya message"`.

### Q4. git reflog kya hai?
HEAD aur branch refs ke movements ka local log — reset/rebase ke baad "kho gaye" commits dhoondhne ke liye.

## 16. Advanced interview questions

### Q1. Merge commit ko revert kaise karte hain aur `-m 1` ka matlab?
`git revert -m 1 <merge>` — parent 1 (mainline, jisme merge hua) ko rakh ke doosri side ke changes ulte. Dhyan: baad mein wahi branch dobara merge karni ho to pehle revert ka revert karna padta hai.

### Q2. Production mein bug — Git revert aur deployment rollback mein kya pehle?
Users ka impact kam karne ke liye pehle deployment rollback (pichhla known-good image/tag); phir Git mein revert PR taaki main aur production consistent; phir root cause fix.

### Q3. git bisect kaise kaam karta hai?
Good aur bad commits batao; Git beech ka commit checkout karta hai, aap test karke good/bad batate ho (ya `bisect run` script), binary search se bug wala pehla commit log2(n) steps mein milta hai.

### Q4. Cherry-pick se kya problems ho sakti hain?
Duplicate commits (alag hashes, same change) — baad mein merge pe confusion/conflicts; dependencies missing; traceability (isliye -x). Long-term: fix main mein + release branch mein cherry-pick ka clear process.

## 17. Hands-on assignment

- [ ] Practice repo mein 5 commits (alag files) banao; beech wala `git revert` karo aur log dekho
- [ ] Ek temp commit banao, `reset --soft HEAD~1` aur `reset HEAD~1` ka farak `git status` se dekho
- [ ] `reset --hard HEAD~2` karo, phir `git reflog` se commits wapas lao
- [ ] `release/1.0` branch banao (purane commit se) aur main ka ek fix `cherry-pick -x` karo
- [ ] Ek merge commit `git revert -m 1` se revert karo
- [ ] Bonus: `git bisect` se ek jaan-boojh ke daala bug dhoondho

## 18. Revision notes

- Pushed/shared → `git revert` (naya ulta commit)
- Unpushed → `reset` (--soft/--mixed/--hard) ya `commit --amend`
- `--hard` uncommitted changes delete karta hai
- `git reflog` + `reset --hard HEAD@{n}` = recovery (local, expiry ke saath)
- `git cherry-pick <hash>` (+ `-x`) = fix doosri branch pe; naya hash
- Merge revert: `git revert -m 1 <merge>`
- Galat branch pe commit: naya branch banao + `git branch -f main origin/main`
- Production: deployment rollback pehle, phir revert PR
