---
slug: rebase-and-stash
title: Rebase vs merge, aur git stash
module: git-github
difficulty: intermediate
order: 3
estimatedMinutes: 45
prerequisites: [merge-conflicts]
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Branching-Rebasing
  - https://git-scm.com/docs/git-rebase
  - https://git-scm.com/docs/git-stash
  - https://docs.github.com/en/get-started/using-git/about-git-rebase
lastVerified: 2026-12-10
---

## 1. What is it?

**Rebase** apni branch ke commits ko kisi doosri branch (aksar `main`) ke **latest commit ke upar dobara apply (replay)** karta hai. Result: history ek seedhi line jaisi, bina merge commit ke. Lekin replay ke saath commits ke **naye hashes** bante hain — yaani history rewrite hoti hai.

**Interactive rebase** (`git rebase -i`) se apne commits ko squash (jodna), reword (message badalna), reorder ya drop kar sakte ho — PR se pehle history saaf karne ke liye.

**Stash** (`git stash`) aapke uncommitted changes ko ek temporary "drawer" mein rakh deta hai, taaki working directory saaf ho jaaye — branch switch karna ho ya urgent kaam aa gaya ho — aur baad mein `git stash pop` se wapas.

## 2. Why do we need it?

- Aapki feature branch 3 din purani hai, `main` aage badh gayi. PR se pehle branch ko latest `main` pe laana hai — **merge** (merge commit) ya **rebase** (seedhi history).
- PR mein "wip", "fix typo", "fix again" jaise 8 commits — review se pehle 2 meaningful commits mein squash.
- Aap feature pe kaam kar rahe ho, tabhi production hotfix — adhoora code commit nahi karna, `stash` karo, hotfix branch pe jao, wapas aao, `stash pop`.

DevOps angle: saaf, linear history mein `git bisect`, changelog aur "kaunsa commit kab deploy hua" samajhna aasan.

## 3. What problem does it solve?

1. **Messy history** — har sync pe merge commits ("Merge branch 'main' into feature/x") → rebase se linear.
2. **Noisy commits in PR** — interactive rebase se squash/reword.
3. **Context switching** — stash se bina commit kiye kaam side mein.
4. **Outdated branch** — rebase se latest main ke saath test kar sakte ho.

## 4. Simple Hinglish explanation

**Merge vs rebase** ko ek **lamba ghar ka naksha** socho:

- **Merge** = do alag construction diaries ko jodne ke liye ek naya page "dono jud gaye" — poori asli history bachi rehti hai (kab kya hua, parallel kaam).
- **Rebase** = apni diary ke pages ko phir se likh ke main diary ke aakhri page ke baad chipka do — jaise aapne kaam baad mein shuru kiya tha. Kahani saaf, lekin pages naye (naye hashes).

**Golden rule:** jo commits **doosre log use kar rahe hain** (shared branch, jaise `main`, ya kisi teammate ke saath shared feature branch) unhe rebase **mat** karo. Apni personal, abhi tak akeli feature branch rebase karna theek hai.

Rebase ke baad remote pe pehle se push ki hui branch ko update karne ke liye force push chahiye — hamesha **`--force-with-lease`** (ye check karta hai ki remote pe kisi aur ne beech mein push to nahi kiya), plain `--force` nahi.

**Stash** = kaam ki table pe bikhre kaagaz ek **drawer** mein daal ke table saaf. `stash list` = drawer mein kya-kya; `pop` = wapas table pe (aur drawer se hata); `apply` = wapas table pe lekin drawer mein bhi copy rahe.

## 5. Normal-life example

```analogy
Normal life                                          → Git
Do diaries ko "jod diya" page ke saath milana        → Merge (merge commit, asli history)
Apne pages dobara likh ke main diary ke end mein     → Rebase (linear, naye hashes)
Kai rough notes ko ek saaf page mein likhna          → Interactive rebase squash
Doosron ki diary ke pages dobara likhna (galat!)     → Shared branch ko rebase
Table ke kaagaz drawer mein                          → git stash
Drawer se wapas table pe                             → git stash pop
```

Farak: diary ke pages phaad ke dobara likhna kisi ko pata nahi chalta; Git mein rebase ke baad doosron ke clone mein purane hashes hote hain — isliye shared history rewrite karne se teammates ki repo mein confusion hoti hai.

## 6. Software development example

EMS: `feature/payroll` branch pe do commits ("feat: payroll calc", "test: payroll tests"). Beech mein `main` pe "docs: readme" aa gaya.

**Option A — merge main into feature:**

```powershell
git switch feature/payroll
git merge main
```

History mein ek extra merge commit.

**Option B — rebase onto main:**

```powershell
git switch feature/payroll
git fetch origin
git rebase origin/main
git push --force-with-lease
```

History seedhi: base → readme → payroll calc → payroll tests.

**PR se pehle cleanup (interactive):**

```powershell
git rebase -i origin/main
```

Editor mein list aati hai; `pick` ko `squash` (ya `fixup`) karke chhote commits jodo, `reword` se message theek. Save + close.

**Stash scenario:** payroll pe adhoora kaam, hotfix aaya:

```powershell
git stash push -u -m "payroll wip"
git switch -c hotfix/null-department origin/main
# fix, commit, push, PR...
git switch feature/payroll
git stash pop
```

`-u` untracked (nayi) files ko bhi stash karta hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Before["Pehle"]
        B1["base"] --> R1["main: readme"]
        B1 --> P1["payroll calc"] --> P2["payroll tests"]
    end
    subgraph Merge["git merge main"]
        M0["base"] --> M1["readme"]
        M0 --> M2["payroll calc"] --> M3["payroll tests"]
        M1 --> MC["merge commit"]
        M3 --> MC
    end
    subgraph Rebase["git rebase main"]
        X0["base"] --> X1["readme"] --> X2["payroll calc' (naya hash)"] --> X3["payroll tests' (naya hash)"]
    end
```

Merge dono lines ko ek merge commit se jodta hai (history as-it-happened). Rebase aapke commits ko readme ke baad dobara banata hai — line seedhi, lekin commits ke hashes naye.

## 8. Step-by-step working process

**Rebase:**

1. `git fetch origin`.
2. `git switch feature/x`.
3. `git rebase origin/main`.
4. Conflict ho to: file resolve → `git add` → `git rebase --continue` (har commit pe repeat ho sakta hai). Cancel: `git rebase --abort`.
5. Build + tests.
6. Pehle push ho chuki thi to `git push --force-with-lease`.

**Stash:**

1. `git stash push -u -m "message"`.
2. `git stash list`.
3. Doosra kaam.
4. `git stash pop` (ya `git stash apply stash@{0}`).
5. Conflict aaye to resolve; `pop` fail ho to stash drawer mein rehta hai — `git stash drop` manually.

## 9. Installation and configuration

Kuch install nahi. Useful settings:

```powershell
git config --global pull.rebase true
git config --global rebase.autoStash true
git config --global rerere.enabled true
```

- `pull.rebase true` — `git pull` merge ki jagah rebase kare (local commits remote ke upar) — bahut teams ka preference; team ke saath decide karo.
- `rebase.autoStash` — rebase se pehle uncommitted changes auto stash + baad mein pop.
- `rerere.enabled` — repeated conflicts ka resolution yaad rakhe.

Interactive rebase ka editor `core.editor` se aata hai (VS Code: `code --wait`).

## 10. Practical commands and code

```terminal
$ git log --oneline --graph --all
$ git rebase main
$ git log --oneline --graph --all
$ git push --force-with-lease
$ git stash push -u -m "payroll wip"
$ git stash list
$ git stash pop
```

```code-explain
git push --force-with-lease
1. git push           → remote branch update karo
2. --force-with-lease → history rewrite allow karo, LEKIN sirf tab jab remote branch abhi bhi wahi hai jo aapne last fetch mein dekhi thi
3. Fayda              → kisi teammate ka beech ka push galti se overwrite nahi hota (plain --force kar deta)
```

Interactive rebase ka editor kuch aisa dikhta hai (har line: action + hash + message):

```text
pick a67e584 feat: payroll calc
fixup 1b2c3d4 fix typo
pick cfa7467 test: payroll tests
```

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git log --oneline --graph --all
* cfa7467 test: payroll tests
* a67e584 feat: payroll calc
| * 175d6f7 docs: readme
|/  
* 47e21e0 feat: base
$ git rebase main
Successfully rebased and updated refs/heads/feature/payroll.
$ git log --oneline --graph --all
* b48fa65 test: payroll tests
* 0c62ff9 feat: payroll calc
* 175d6f7 docs: readme
* 47e21e0 feat: base
```

(Terminal mein "Rebasing (1/2)" jaise progress text bhi dikhta hai jo isi line pe overwrite hota hai.) Dhyan do: payroll commits ke hashes `a67e584 → 0c62ff9` aur `cfa7467 → b48fa65` badal gaye — rebase naye commits banata hai.

Stash:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git stash push -u -m "payroll wip"
Saved working directory and index state On feature/payroll: payroll wip
$ git status --short
$ git stash list
stash@{0}: On feature/payroll: payroll wip
$ git stash pop
On branch feature/payroll
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   payroll.cs

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	draft.cs

no changes added to commit (use "git add" and/or "git commit -a")
Dropped refs/stash@{0} (4c6435aafbd4b79937cf948e9f77794b002aa68c)
```

## 12. Common errors and solutions

```callout-mistake
Galti: main (shared branch) ko rebase karke force push
Kyun: Sabke clones mein purane hashes; teammates ke pull pe duplicate commits / chaos.
Solution: Shared branches kabhi rebase nahi; rulesets se main pe force push block karo.
```

```callout-mistake
Error: "! [rejected] feature/x -> feature/x (non-fast-forward)" rebase ke baad push pe
Kyun: Remote pe purani history hai, aapki local rewritten.
Solution: Apni personal branch ho to `git push --force-with-lease`; shared ho to rebase hi mat karo.
```

```callout-mistake
Problem: Rebase ke beech conflict aur samajh nahi aa raha kahan ho
Kyun: Rebase ek-ek commit replay karta hai; har step pe conflict aa sakta hai.
Solution: `git status` (batata hai kaunsa commit apply ho raha), resolve → `git add` → `git rebase --continue`; confuse ho to `git rebase --abort`.
```

```callout-mistake
Galti: Stash karke bhool jaana (mahino purane stashes)
Kyun: Stash naam/branch ke bina yaad nahi rehta.
Solution: Hamesha `-m "message"`; adhoora kaam zyada der ka ho to WIP commit apni branch pe better.
```

## 13. Industry-level usage

- Bahut teams GitHub pe **"Squash and merge"** use karti hain — PR ka poora kaam main pe ek commit; local rebase cleanup ki zarurat kam.
- Kuch teams "Rebase and merge" ya linear history ruleset ("Require linear history") enforce karti hain.
- `pull.rebase true` + `--force-with-lease` personal branches pe — common senior-dev habit.
- Stash hotfix / review ke liye quick switching mein; lambe kaam ke liye WIP commits ya `git worktree` (ek repo, kai folders, alag branches).

## 14. Best practices

- Golden rule: shared history rebase nahi.
- Force push sirf `--force-with-lease`, sirf apni branch pe.
- Rebase ke baad build + tests.
- PR cleanup ke liye `rebase -i` (fixup/squash/reword) ya GitHub squash merge — team ek tareeka decide kare.
- Stash ke saath message; lambi der ke liye stash nahi.
- Confusion = `--abort`; reflog safety net hai (undo lesson).

## 15. Beginner interview questions

### Q1. git rebase kya karta hai?
Current branch ke commits ko doosri branch ke latest commit ke upar dobara apply karta hai, linear history banti hai (commits ke naye hashes).

### Q2. git stash kab use karte hain?
Uncommitted changes ko temporarily side mein rakhne ke liye — branch switch, urgent kaam, ya pull se pehle.

### Q3. stash pop aur stash apply mein farak?
pop changes wapas laake stash entry delete karta hai; apply laata hai lekin entry rehne deta hai.

### Q4. Rebase ka "golden rule" kya hai?
Jo commits public/shared hain (doosre use kar rahe hain) unhe rebase mat karo.

## 16. Advanced interview questions

### Q1. Merge vs rebase — kab kya choose karoge?
Shared branches aur jab history ka "as-it-happened" record chahiye — merge. Apni local/feature branch ko latest main pe laana aur linear, reviewable history — rebase. Team ka PR merge style (squash/merge/rebase) bhi decide karta hai.

### Q2. `--force` vs `--force-with-lease`?
--force remote ko blindly overwrite karta hai; --force-with-lease tabhi push karta hai jab remote ref abhi bhi aapke last-known value pe ho, warna reject — beech mein kisi ka push overwrite nahi hota.

### Q3. Interactive rebase mein squash aur fixup mein farak?
Dono commit ko pichhle commit mein jodte hain; squash dono messages combine karne ka mauka deta hai, fixup naye commit ka message discard karta hai. `git commit --fixup <hash>` + `git rebase -i --autosquash` se automatic.

### Q4. Rebase ke dauraan "ours" aur "theirs" ulte kyun hote hain?
Rebase upstream ko base banake aapke commits ek-ek karke apply karta hai; us waqt HEAD upstream-based hota hai, to "ours" = upstream side aur "theirs" = aapka commit being replayed.

## 17. Hands-on assignment

- [ ] EMS repo mein feature branch pe 2 commits, main pe 1 commit banao; pehle `git merge main` karke graph dekho, phir (naye setup pe) `git rebase main` karke compare karo
- [ ] Rebase se pehle aur baad ke commit hashes note karo
- [ ] 3 chhote commits ("wip", "fix typo", "feat: ...") banao aur `git rebase -i` se ek commit mein squash karo
- [ ] Feature branch push karo, rebase karo, phir `--force-with-lease` se push karo
- [ ] Uncommitted changes + nayi file ke saath `git stash push -u -m "..."`, branch switch, wapas aake `stash pop`
- [ ] `pull.rebase` ke baare mein team ke liye 3-line recommendation likho

## 18. Revision notes

- Rebase = commits ko naye base pe replay; linear history; naye hashes
- Merge = merge commit; history as-it-happened
- Golden rule: shared commits rebase nahi
- Rebase conflict: resolve → git add → `git rebase --continue`; cancel `--abort`
- `git rebase -i`: pick, squash, fixup, reword, drop
- Force push sirf `--force-with-lease`, apni branch pe
- Stash: `git stash push -u -m "..."`, `list`, `pop`, `apply`, `drop`
- Config: pull.rebase, rebase.autoStash, rerere.enabled
