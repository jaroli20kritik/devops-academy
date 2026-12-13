---
slug: branches-and-merging
title: Branches aur merging — fast-forward aur 3-way merge
module: git-github
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [github-remote-push-pull-clone]
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell
  - https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging
  - https://git-scm.com/docs/git-switch
  - https://git-scm.com/docs/git-merge
lastVerified: 2026-12-10
---

## 1. What is it?

**Branch** Git mein ek **movable pointer** hai jo kisi commit pe point karta hai. Naya commit karte ho to current branch ka pointer aage badh jaata hai. Branch banana Git mein bahut sasta hai — sirf ek chhoti file (pointer) banti hai, poore code ki copy nahi.

**Merge** do branches ki history ko jodta hai. Do tarah ke merge hote hain:

- **Fast-forward** — target branch pe koi naya commit nahi tha; Git bas pointer aage khisaka deta hai. Koi naya commit nahi banta.
- **3-way merge** — dono branches pe alag commits hain; Git common ancestor + dono tips dekh ke ek **merge commit** banata hai (do parents wala).

Commands: `git switch -c <naam>` (branch banao aur uspe jao), `git switch <naam>`, `git branch`, `git merge <branch>`, `git branch -d <naam>`. Purana `git checkout` bhi yahi karta hai, lekin `switch` (branches) aur `restore` (files) zyada clear hain.

## 2. Why do we need it?

- EMS mein Ravi "Department" feature bana raha hai, Priya "Email validation" — dono `main` pe kaam karein to adhoora code ek doosre ko tod dega.
- Har feature apni branch pe → `main` hamesha stable / deployable.
- Pull requests branches ke beech hote hain (agla chapter).
- CI har branch pe tests chala sakta hai; sirf green branches merge hon.
- Hotfix: production bug ke liye alag branch, feature ka adhoora kaam disturb kiye bina.

## 3. What problem does it solve?

1. **Parallel development** — kai log, kai features, ek repo.
2. **Unstable main** — adhoora kaam branch pe isolated.
3. **Safe experiments** — idea fail ho to branch delete; main pe koi asar nahi.
4. **Code review** — branch ka diff = review ka scope.
5. **Release management** — release / hotfix branches (strategies lesson).

## 4. Simple Hinglish explanation

Commits ko ek **railway track** pe stations samjho. Branch = ek **train** ka naam-board jo kisi station pe khadi hai. Naya commit = train agle station pe. `HEAD` = aap kis train mein baithe ho.

- `git switch -c feature/department` = naya board lagao isi station pe aur us train mein baitho.
- Feature branch pe commits = sirf us train ka aage badhna; `main` wahin khadi.
- `git switch main` + `git merge feature/department`:
  - Agar `main` us dauraan aage nahi badhi thi → `main` ki train bas feature wale station tak khisak jaati hai (**fast-forward**).
  - Agar `main` pe bhi naye stations bane → ek naya "junction" station (**merge commit**) banta hai jo dono tracks ko jodta hai (**3-way**).

**Branch naming conventions** (team mein common): `feature/employee-search`, `fix/null-department`, `hotfix/1.0.1`, `chore/update-packages`, `docs/readme-setup`. Slash se group, lowercase, hyphen.

Merge ke baad feature branch delete kar do (`git branch -d`) — commits history mein rehte hain, sirf naam-board hatta hai.

## 5. Normal-life example

```analogy
Railway (normal life)                     → Git branches
Stations                                  → Commits
Train ka naam-board                       → Branch (pointer)
Aap kis train mein ho                     → HEAD
Naya track bichhana                       → git switch -c feature/x
Train bas aage khiski (main ne wait kiya) → Fast-forward merge
Do tracks ko jodne wala junction          → Merge commit (3-way)
Purana naam-board hatana                  → git branch -d
```

Farak: asli naya track banana mehenga hai; Git branch banana milliseconds ka kaam — isliye har chhote feature ke liye branch normal hai.

## 6. Software development example

EMS mein do features:

**Feature 1 (fast-forward):** `Employee` model mein `Department` property.

```csharp
public class Employee
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    public string Department { get; set; } = "";
}
```

`feature/department` branch pe commit; is dauraan `main` pe koi commit nahi → merge fast-forward.

**Feature 2 (3-way):** `feature/email` branch pe `EmailRules.cs` add; usi time kisi ne `main` pe README add kiya → merge pe merge commit banta hai.

Visual Studio 2026 mein: status bar / Git menu mein branch name pe click → **New Branch**; Git Repository window (`Ctrl+0, Ctrl+R`) mein graph; branch pe right-click → **Merge into current branch**.

## 7. Architecture diagram

```mermaid
gitGraph
    commit id: "Employee model"
    branch feature/department
    commit id: "add Department"
    checkout main
    merge feature/department id: "fast-forward ho sakta tha" type: HIGHLIGHT
    branch feature/email
    commit id: "email rules"
    checkout main
    commit id: "readme"
    merge feature/email id: "merge commit"
```

Mermaid gitGraph har merge ko merge-node ke roop mein dikhata hai; asli Git mein pehla merge fast-forward tha (koi naya commit nahi bana) kyunki `main` aage nahi badhi thi. Doosre merge mein dono taraf commits the, isliye asli merge commit bana.

## 8. Step-by-step working process

1. `git switch main` aur `git pull` — latest se shuru.
2. `git switch -c feature/department`.
3. Code + commits (chhote).
4. `git push -u origin feature/department` (team ke liye / PR ke liye).
5. Merge (local practice ke liye): `git switch main` → `git pull` → `git merge feature/department`.
6. Team mein normally merge GitHub pe Pull Request se hota hai (agla chapter), local merge nahi.
7. `git branch -d feature/department` (local) aur `git push origin --delete feature/department` (remote) — ya GitHub PR merge ke baad "Delete branch" button.

## 9. Installation and configuration

Kuch install nahi. Useful config:

```powershell
git config --global merge.conflictstyle zdiff3
git config --global fetch.prune true
```

- `merge.conflictstyle zdiff3` (Git 2.35+) — conflict markers mein common ancestor ka version bhi dikhata hai; conflicts samajhna aasan (agla lesson).
- `fetch.prune true` — remote pe delete hui branches ke `origin/...` pointers fetch pe saaf.

Visual Studio 2026: Tools → Options → Source Control → Git Global Settings mein "Prune remote branches during fetch" option bhi milta hai.

## 10. Practical commands and code

```terminal
$ git switch -c feature/department
$ git commit -am "feat: add Department to Employee"
$ git branch
$ git switch main
$ git merge feature/department
$ git branch -d feature/department
$ git merge --no-edit feature/email
$ git log --oneline --graph
```

```code-explain
git switch -c feature/department
1. git switch          → branch badlo (sirf branches ke liye, checkout se zyada clear)
2. -c                  → create: nayi branch banao current commit se
3. feature/department  → naam: type/short-description
```

Merge commit force karna (fast-forward possible ho tab bhi, history mein feature ka group dikhe): `git merge --no-ff feature/x`.

Branches list with last commit: `git branch -v`; merged branches: `git branch --merged main`.

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git switch -c feature/department
Switched to a new branch 'feature/department'
$ git branch
* feature/department
  main
$ git switch main
Switched to branch 'main'
$ git merge feature/department
Updating 845385a..836694c
Fast-forward
 Employee.cs | 1 +
 1 file changed, 1 insertion(+)
$ git branch -d feature/department
Deleted branch feature/department (was 836694c).
```

3-way merge (dono taraf commits):

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git merge --no-edit feature/email
Merge made by the 'ort' strategy.
 EmailRules.cs | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 EmailRules.cs
$ git log --oneline --graph
*   c315500 Merge branch 'feature/email'
|\  
| * fece28f feat: add email rules
* | 9e0b8c9 docs: add readme
|/  
* 836694c feat: add Department to Employee
* 845385a feat: add Employee model
```

"ort" Git ka default merge strategy hai. Graph mein `|\` aur `|/` branch ka alag hona aur wapas judna dikhate hain.

## 12. Common errors and solutions

```callout-mistake
Error: "error: Your local changes to the following files would be overwritten by checkout"
Kyun: Uncommitted changes hain jo doosri branch pe switch karne se overwrite hote.
Solution: Commit karo, ya `git stash` (rebase-stash lesson), phir switch.
```

```callout-mistake
Error: "error: The branch 'feature/x' is not fully merged"
Kyun: `git branch -d` us branch ko delete nahi karta jiske commits kahin merge nahi hue.
Solution: Pehle merge karo; sach mein phenkna ho to `git branch -D` (commits khone ka risk samajh ke).
```

```callout-mistake
Galti: Galat branch pe commit (main pe seedha)
Kyun: Switch karna bhool gaye.
Solution: Push se pehle: `git switch -c feature/x` (commit nayi branch pe aa gaya), phir main ko `git branch -f main origin/main` se wapas. Undo lesson mein detail.
```

```callout-mistake
Galti: Mahino purani "long-lived" feature branch
Kyun: main bahut aage nikal jaati hai; merge pe bade conflicts.
Solution: Chhote features, jaldi merge; beech mein main ko apni branch mein merge/rebase karte raho.
```

## 13. Industry-level usage

- Har change branch + PR se; `main` pe direct push rulesets se blocked.
- Short-lived branches (1–3 din) — continuous integration ka asli matlab.
- Branch naming conventions CI mein bhi use (jaise `release/*` pe alag pipeline).
- Feature flags — adhoora feature main mein merge ho sakta hai lekin users ke liye off (trunk-based development).
- GitHub pe merge options: merge commit, squash merge, rebase merge — team ek standard choose karti hai (PR lesson).

## 14. Best practices

- Kaam shuru: `git switch main && git pull && git switch -c feature/...`.
- Branch chhoti aur ek purpose ki.
- Clear naming (`feature/`, `fix/`, `hotfix/`).
- Merge ke baad branch delete (local + remote).
- Long-running branch ho to regularly main se sync.
- `main` pe kabhi direct kaam nahi.

## 15. Beginner interview questions

### Q1. Git branch kya hai?
Ek commit ki taraf point karne wala movable pointer; naye commits ke saath aage badhta hai.

### Q2. Nayi branch kaise banate hain aur uspe kaise jaate hain?
`git switch -c <naam>` (ya purana `git checkout -b <naam>`).

### Q3. Fast-forward merge kya hai?
Jab target branch pe koi naya commit nahi tha, Git bas uska pointer source branch ke latest commit tak le jaata hai; merge commit nahi banta.

### Q4. Merged branch kaise delete karte hain?
Local: `git branch -d <naam>`; remote: `git push origin --delete <naam>`.

## 16. Advanced interview questions

### Q1. 3-way merge mein "3" kaun se hain?
Common ancestor (merge base), aur dono branches ke tip commits. Git ancestor se har side ka diff nikal ke combine karta hai.

### Q2. `--no-ff` kab use karoge?
Jab fast-forward possible ho lekin history mein feature ke commits ko ek merge commit ke andar group dikhana ho (feature boundary clear, ek revert se poora feature wapas).

### Q3. `git switch`/`git restore` aur `git checkout` mein relation?
checkout do kaam karta tha (branch badalna aur files restore). Git 2.23 mein switch (branches) aur restore (files) alag kiye gaye taaki galti se file changes kho na jaayein; checkout ab bhi chalta hai.

### Q4. Detached HEAD kya hai aur risk?
HEAD branch ki jagah seedha commit pe (jaise `git switch --detach <hash>` ya tag checkout). Is state ke commits kisi branch pe nahi; switch karne pe "kho" sakte hain (reflog se milenge). Kaam karna ho to `git switch -c <naam>` se branch bana lo.

## 17. Hands-on assignment

- [ ] EMS repo mein `feature/department` branch banao, `Employee` mein Department add karke commit, main mein fast-forward merge karo
- [ ] `feature/email` branch pe commit, beech mein main pe ek alag commit, phir merge — merge commit dekho
- [ ] `git log --oneline --graph --all` ka screenshot lo aur dono merges pehchano
- [ ] Ek branch `--no-ff` ke saath merge karke graph compare karo
- [ ] Merged branches delete karo (local + remote)
- [ ] `merge.conflictstyle zdiff3` aur `fetch.prune true` configure karo

## 18. Revision notes

- Branch = commit pe movable pointer; HEAD = current position
- `git switch -c <naam>` create + switch; `git switch <naam>` switch
- Fast-forward: pointer aage, koi merge commit nahi
- 3-way merge: base + dono tips → merge commit (2 parents); default strategy "ort"
- `--no-ff` = hamesha merge commit
- Delete: `git branch -d` (safe), `-D` (force), `git push origin --delete`
- Naming: feature/, fix/, hotfix/, chore/
- Short-lived branches; main hamesha stable
