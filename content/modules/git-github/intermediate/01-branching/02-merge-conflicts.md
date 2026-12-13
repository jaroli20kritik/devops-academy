---
slug: merge-conflicts
title: Merge conflicts — samajhna aur resolve karna
module: git-github
difficulty: intermediate
order: 2
estimatedMinutes: 40
prerequisites: [branches-and-merging]
projectStep: null
officialDocs:
  - https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging#_basic_merge_conflicts
  - https://git-scm.com/docs/git-merge#_how_conflicts_are_presented
  - https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/addressing-merge-conflicts/about-merge-conflicts
  - https://learn.microsoft.com/en-us/visualstudio/version-control/git-resolve-conflicts
lastVerified: 2026-12-10
---

## 1. What is it?

**Merge conflict** tab hota hai jab Git do branches ke changes ko apne aap nahi jod paata — aksar kyunki **dono branches ne same file ki same lines alag tarah se badli**, ya ek ne file delete ki aur doosre ne edit.

Git conflict wali jagah file mein **conflict markers** daal deta hai aur merge rok deta hai:

```text
<<<<<<< HEAD
(aapki current branch ka version)
=======
(merge ho rahi branch ka version)
>>>>>>> feature/default-department
```

Aapka kaam: sahi final code decide karna, markers hatana, `git add`, aur `git commit` (ya `git merge --abort` se merge cancel). Conflict koi error ya "bug" nahi — Git bas insaan se decision maang raha hai.

## 2. Why do we need it?

Team mein conflicts **normal** hain — roz aate hain. Jo developer conflicts se darta hai wo:

- Branches lambi rakhta hai (aur bade conflicts banata hai),
- ya doosre ka code galti se overwrite kar deta hai ("mera version rakh do").

DevOps angle: PR pe GitHub "This branch has conflicts that must be resolved" dikhata hai aur merge button disable — conflict resolve kiye bina CI/CD aage nahi badhti. Galat resolution = production bug, isliye resolve ke baad build + tests zaroori.

## 3. What problem does it solve?

Conflict mechanism khud ek problem solve karta hai: **Git kabhi chupke se kisi ka kaam overwrite nahi karta**. Jab automatic decision unsafe ho, wo rukta hai.

Ye lesson solve karta hai:

1. Markers padhna aur samajhna.
2. Sahi resolution (ek side, doosri side, ya dono ka combination).
3. Merge abort karke safe state pe wapas.
4. Conflicts kam karne ki habits.

## 4. Simple Hinglish explanation

Socho do log ek hi **Google Doc ki printed copy** pe kaam kar rahe the. Ravi ne line 4 mein "Unassigned" likha, Priya ne usi line mein "General". Ab copies jodni hain — editor (Git) kehta hai: "Line 4 pe do alag baatein hain, aap batao kaunsi sahi hai."

Markers ka matlab:

- `<<<<<<< HEAD` se `=======` tak → **current** branch (jahan aap khade ho, jisme merge ho raha hai).
- `=======` se `>>>>>>> feature/...` tak → **incoming** branch (jo merge ho rahi hai).
- `zdiff3` style on ho to beech mein `||||||| base` section bhi — dono ne kis original line ko badla tha.

Resolution ke teen options:

1. **Current rakho** (HEAD).
2. **Incoming rakho**.
3. **Dono combine / naya likho** — aksar yahi sahi hota hai (dono ka intent samajh ke).

Resolution business decision ho sakta hai — "default department General hona chahiye ya Unassigned?" — tab teammate / product owner se poochho, guess mat karo.

## 5. Normal-life example

```analogy
Normal life                                         → Git conflict
Do log same paragraph alag-alag edit karte hain     → Same lines dono branches mein badli
Editor kehta hai "aap decide karo"                  → CONFLICT, merge ruka
Dono versions highlight karke dikhana               → <<<<<<< ======= >>>>>>> markers
Final paragraph likhna                              → Resolve + markers hatana
"Ho gaya" mark karna                                → git add
Final copy save                                     → git commit
"Rehne do, pehle jaisa"                             → git merge --abort
```

Farak: Google Docs real-time hai to conflicts turant dikhte hain; Git mein branches din bhar alag rehti hain, isliye conflict merge ke waqt dikhta hai — branch jitni lambi, conflict utna bada.

## 6. Software development example

EMS mein `Employee.cs`:

```csharp
public class Employee
{
    public int Id { get; set; }
    public string Department { get; set; } = "";
}
```

- `feature/default-department` branch: default `"General"`.
- `main` pe kisi ne default `"Unassigned"` kar diya.

Merge pe conflict. Team decision: "Unassigned" rakhna hai (HR reports isi pe filter karti hain). Resolved file:

```csharp
public class Employee
{
    public int Id { get; set; }
    public string Department { get; set; } = "Unassigned";
}
```

Resolve ke baad **build + tests** chalao (`dotnet build`, `dotnet test`) — syntax sahi aur behaviour sahi, dono confirm.

Visual Studio 2026 mein conflict wali file kholne pe **Merge Editor** khulta hai: Incoming | Current | Result — checkboxes se lines chuno, "Accept Merge" dabao.

## 7. Architecture diagram

```mermaid
flowchart TB
    M["git merge feature/x"] --> C{"Same lines dono taraf<br/>alag badli?"}
    C -- "Nahi" --> OK["Auto merge → merge commit"]
    C -- "Haan" --> CF["CONFLICT<br/>markers file mein, merge ruka"]
    CF --> D{"Aage badhna hai?"}
    D -- "Nahi" --> AB["git merge --abort<br/>(pehle jaisa)"]
    D -- "Haan" --> R["File edit: sahi code,<br/>markers hatao"]
    R --> B["dotnet build + test"]
    B --> A["git add file"]
    A --> CM["git commit (merge commit)"]
```

Git pehle khud merge karne ki koshish karta hai; same lines pe alag changes hon to rukta hai. Aap abort kar sakte ho, ya resolve → build/test → add → commit.

## 8. Step-by-step working process

1. `git merge <branch>` → "CONFLICT (content): Merge conflict in Employee.cs".
2. `git status` → "Unmerged paths: both modified".
3. Conflict files list: `git diff --name-only --diff-filter=U`.
4. Har file kholo (Visual Studio Merge Editor ya VS Code), markers ke beech dono versions padho.
5. Sahi final code likho; **saare** markers hatao.
6. `dotnet build` / `dotnet test`.
7. `git add <file>` har resolved file ke liye.
8. `git commit` (default message "Merge branch ..." theek hai) → merge complete.
9. Confused ho to kisi bhi step pe `git merge --abort`.

PR pe conflict ho (GitHub): apni branch locally update karo — `git switch feature/x`, `git merge main` (ya rebase), resolve, push. Simple conflicts GitHub ke web editor ("Resolve conflicts") mein bhi ho jaate hain.

## 9. Installation and configuration

Tools (sab free):

- **Visual Studio 2026** — built-in Merge Editor.
- **VS Code** — inline "Accept Current / Incoming / Both" aur 3-way merge editor.
- Git ka `zdiff3` conflict style (base dikhata hai):

```powershell
git config --global merge.conflictstyle zdiff3
```

- VS Code ko Git ka merge tool banana (optional):

```powershell
git config --global merge.tool vscode
git config --global mergetool.vscode.cmd "code --wait --merge $REMOTE $LOCAL $BASE $MERGED"
```

Phir conflict pe `git mergetool`.

## 10. Practical commands and code

```terminal
$ git merge feature/default-department
$ git status
$ git diff --name-only --diff-filter=U
$ git add Employee.cs
$ git commit --no-edit
$ git merge --abort
```

```code-explain
git diff --name-only --diff-filter=U
1. git diff       → differences dikhao
2. --name-only    → sirf file names, content nahi
3. --diff-filter=U→ sirf Unmerged (conflict wali) files
```

Poori file ek side se lena (jaise generated / lock file): `git checkout --ours <file>` (current) ya `git checkout --theirs <file>` (incoming), phir `git add`. Dhyan: code files mein blindly ek side lene se doosre ka kaam ud jaata hai.

## 11. Expected output

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git merge feature/default-department
Auto-merging Employee.cs
CONFLICT (content): Merge conflict in Employee.cs
Automatic merge failed; fix conflicts and then commit the result.
$ git status
On branch main
You have unmerged paths.
  (fix conflicts and run "git commit")
  (use "git merge --abort" to abort the merge)

Unmerged paths:
  (use "git add <file>..." to mark resolution)
	both modified:   Employee.cs

no changes added to commit (use "git add" and/or "git commit -a")
```

File ke andar (default conflict style):

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ cat Employee.cs
public class Employee
{
    public int Id { get; set; }
<<<<<<< HEAD
    public string Department { get; set; } = "Unassigned";
=======
    public string Department { get; set; } = "General";
>>>>>>> feature/default-department
}
```

Wahi merge `git -c merge.conflictstyle=zdiff3 merge feature/default-department` se karo to file mein beech mein base (original) bhi dikhta hai — yahan dikh raha hai ki dono ne khali `""` ko badla tha:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ cat Employee.cs
public class Employee
{
    public int Id { get; set; }
<<<<<<< HEAD
    public string Department { get; set; } = "Unassigned";
||||||| fee6925
    public string Department { get; set; } = "";
=======
    public string Department { get; set; } = "General";
>>>>>>> feature/default-department
}
```

Bhoole hue markers pakadna:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git diff --check
Employee.cs:4: leftover conflict marker
Employee.cs:6: leftover conflict marker
Employee.cs:8: leftover conflict marker
```

Resolve + add + commit ke baad:

```terminal
#! recorded: git 2.43.0, Linux, 10 Dec 2026
$ git commit --no-edit
[main 76f6975] Merge branch 'feature/default-department'
$ git log --oneline --graph
*   76f6975 Merge branch 'feature/default-department'
|\  
| * db0da79 feat: default department General
* | 453d54d feat: default department Unassigned
|/  
* fee6925 feat: add Employee model
```

## 12. Common errors and solutions

```callout-mistake
Galti: Markers (<<<<<<< ======= >>>>>>>) file mein chhod ke commit
Kyun: Jaldi mein ek hi jagah resolve kiya, baaki bhool gaye.
Solution: Commit se pehle `git diff --check` aur search "<<<<<<<"; build fail bhi pakad leta hai (C# mein markers syntax error).
```

```callout-mistake
Galti: "Accept Current" sab pe click
Kyun: Doosre developer ka zaroori change chupke se gayab.
Solution: Har conflict padho; doubt ho to us commit ke author se poochho (`git log -p -- <file>`).
```

```callout-mistake
Error: "error: Merging is not possible because you have unmerged files"
Kyun: Pichhla merge adhoora hai.
Solution: Resolve + add + commit, ya `git merge --abort`.
```

```callout-mistake
Galti: Conflict resolve karke tests nahi chalaye
Kyun: Dono changes syntactically jud gaye lekin logic toot gaya (semantic conflict).
Solution: Resolve ke baad hamesha build + tests; CI bhi PR pe dobara chalega.
```

## 13. Industry-level usage

- Chhote PRs aur frequent merges = chhote conflicts (trunk-based development ka ek bada fayda).
- Formatting-only changes alag PR mein (warna har line conflict).
- Lock files / generated files ke conflicts: regenerate karo (jaise `npm install` se `package-lock.json`), manually edit nahi.
- GitHub "Update branch" button PR branch ko base se sync karta hai; conflicts ho to local resolve.
- Code owners resolve review karte hain jahan unka area ho.

## 14. Best practices

- Roz `main` se apni branch update karo — conflicts jaldi aur chhote.
- Chhote, focused commits aur PRs.
- Resolve ke baad build + test, phir commit.
- Business decision wale conflicts mein team se poochho.
- `zdiff3` style on.
- Panic? `git merge --abort` — sab pehle jaisa.

## 15. Beginner interview questions

### Q1. Merge conflict kab hota hai?
Jab dono branches ne same file ki same lines alag badli hon (ya ek ne delete, doosre ne edit), aur Git automatically decide na kar sake.

### Q2. Conflict markers ka matlab?
`<<<<<<< HEAD` se `=======` current branch; `=======` se `>>>>>>> branch` incoming branch ka version.

### Q3. Conflict resolve karne ke baad kya karte hain?
Markers hata ke sahi code, `git add <file>`, phir `git commit`.

### Q4. Merge cancel kaise karte hain?
`git merge --abort`.

## 16. Advanced interview questions

### Q1. Semantic conflict kya hai?
Git ke hisaab se koi text conflict nahi (alag lines), lekin dono changes milke logic tod dete hain — jaise ek ne method rename kiya, doosre ne purane naam se naya call add kiya. Build/tests hi pakadte hain.

### Q2. `--ours` / `--theirs` merge aur rebase mein ulte kyun lagte hain?
Merge mein ours = current branch, theirs = incoming. Rebase mein Git aapke commits ko upstream ke upar replay karta hai, to "ours" = upstream (jiske upar replay), "theirs" = aapka commit — isliye confusing.

### Q3. Bade conflicts se kaise bachoge (process level)?
Short-lived branches, daily sync with main, small PRs, formatting/refactor alag PR, feature flags, code ownership aur communication (do log ek file pe bada refactor parallel mein na karein).

### Q4. `git rerere` kya hai?
"Reuse recorded resolution" — same conflict dobara aaye (jaise baar-baar rebase) to pichhla resolution automatically apply; `git config --global rerere.enabled true`.

## 17. Hands-on assignment

- [ ] EMS repo mein jaan-boojh ke conflict banao (do branches, same line alag value) aur merge karo
- [ ] `git status` aur `git diff --name-only --diff-filter=U` ka output dekho
- [ ] Ek baar `git merge --abort` karo, phir dobara merge karke Visual Studio Merge Editor se resolve karo
- [ ] `zdiff3` on karke wahi conflict dobara banao aur base section dekho
- [ ] Resolve ke baad `dotnet build` + `dotnet test` chala ke commit karo
- [ ] Ek semantic conflict ka example soch ke likho (Git ko conflict nahi dikhega lekin build/test fail)

## 18. Revision notes

- Conflict = same lines alag-alag badli; Git insaan se decision maangta hai
- Markers: `<<<<<<< HEAD` (current) / `=======` / `>>>>>>> branch` (incoming); zdiff3 mein `|||||||` base
- Steps: status → files resolve → build/test → git add → git commit
- Cancel: `git merge --abort`
- List: `git diff --name-only --diff-filter=U`
- Tools: Visual Studio Merge Editor, VS Code 3-way editor
- Semantic conflicts sirf build/tests pakadte hain
- Prevention: chhoti branches, daily sync, small PRs
