---
slug: professional-development-workflow
title: Professional Development Workflow — Git, code style, analyzers, reviews
module: visual-studio
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [unit-testing]
projectStep: 3
officialDocs:
  - https://learn.microsoft.com/en-us/visualstudio/version-control/git-with-visual-studio
  - https://learn.microsoft.com/en-us/visualstudio/ide/create-portable-custom-editor-options
  - https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/overview
  - https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-format
lastVerified: 2026-12-10
---

## 1. What is it?

Professional development workflow ka matlab hai woh **repeatable tareeka** jisse team code likhti, check karti, review karti aur merge karti hai — taaki har developer ka code same quality aur style mein ho, aur CI/CD pipeline ko "saaf" input mile. Visual Studio mein iske building blocks:

- **Git integration** — Git Changes window (`Ctrl+0, Ctrl+G`), Git Repository window, branches, commit, push, pull — Visual Studio ke andar hi.
- **`.editorconfig`** — code style rules (indentation, naming, `var` usage) ek file mein, repo ke saath commit — har IDE (VS, VS Code, Rider) aur `dotnet format` follow karte hain.
- **Roslyn analyzers** — compiler ke saath chalne wale code-quality aur security checks (CAxxxx rules), aur code style rules (IDExxxx).
- **Code review** — pull requests, jahan doosra developer change dekhta hai (Git + GitHub module mein detail).

## 2. Why do we need it?

Akele kaam karte waqt "mera style" chalta hai; team mein 10 log hon to:

- Har PR mein tabs vs spaces aur `var` jaisi baaton pe behes — time waste.
- Ek developer ka warning ignore karna doosre ke liye bug ban jata hai.
- CI pipeline mein build alag behave kare kyunki local settings alag the.

DevOps ka principle: **jo check machine kar sakti hai, wo machine kare** — formatting, analyzers, tests — aur insaan review mein logic, design aur risk pe focus kare. Ye lesson EMS Step 3 ("Initialise Git") ko professional level pe le jata hai.

## 3. What problem does it solve?

1. **Inconsistent code style** → `.editorconfig` + `dotnet format`.
2. **Common bugs/security issues late milna** → analyzers build ke time warning/error.
3. **"Works on my machine"** → settings repo mein, CI mein same checks.
4. **Bade, unreviewable changes** → chhote branches/commits, PR review.
5. **Secrets ya build output commit ho jana** → `.gitignore`, review, secret scanning (GitHub module).

## 4. Simple Hinglish explanation

Ise ek **restaurant kitchen** jaisa samjho:

- **Recipe card (`.editorconfig`)** — har cook same tarah se dish banaye.
- **Food safety inspector (analyzers)** — kachcha chicken (null reference risk), expired item (obsolete API) turant pakde.
- **Head chef tasting (code review)** — plate bahar jaane se pehle doosra experienced banda check kare.
- **Order slip system (Git branches)** — har order (feature) alag ticket pe, mix-up nahi.

**Analyzer severity levels:** `none`, `silent`, `suggestion` (dots), `warning` (green squiggle, build mein warning), `error` (build fail). `.editorconfig` mein rule-by-rule set kar sakte ho.

**Project-level switches** (`Directory.Build.props` mein, poore solution ke liye):

- `AnalysisLevel` — kaunse version ke default analyzer rules (`latest`, `latest-recommended`, `latest-all`).
- `EnforceCodeStyleInBuild` — IDE style rules ko build mein bhi chalao (CI mein bhi pakde jayein).
- `TreatWarningsAsErrors` — warnings pe build fail (naye projects mein strict; purane projects mein dheere-dheere).
- `Nullable` = `enable` — nullable reference types; null-related warnings (.NET templates mein default on).

## 5. Normal-life example

```analogy
Restaurant kitchen                          → Software team workflow
Recipe card sab cooks ke liye               → .editorconfig (repo mein commit)
Food safety inspector                       → Roslyn analyzers (CA/IDE rules)
Ticket pe ek order                          → Feature branch
Head chef ka taste test                     → Pull request review
Kitchen ki daily cleaning checklist         → CI: format check + build + tests
Plate counter pe tabhi jaaye jab sab OK     → Branch protection: checks pass → merge
```

Farak: kitchen mein inspection kabhi-kabhi hota hai; software mein har commit pe automatic — isliye standards strict rakh sakte hain bina team ko thakaye.

## 6. Software development example

EMS repo root pe `.editorconfig` (chhota starting version):

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true

[*.cs]
indent_style = space
indent_size = 4

# Style
csharp_style_namespace_declarations = file_scoped:warning
csharp_style_var_when_type_is_apparent = true:suggestion
dotnet_style_qualification_for_field = false:warning

# Naming: private fields _camelCase
dotnet_naming_rule.private_fields_underscore.symbols = private_fields
dotnet_naming_rule.private_fields_underscore.style = underscore_camel
dotnet_naming_rule.private_fields_underscore.severity = warning
dotnet_naming_symbols.private_fields.applicable_kinds = field
dotnet_naming_symbols.private_fields.applicable_accessibilities = private
dotnet_naming_style.underscore_camel.required_prefix = _
dotnet_naming_style.underscore_camel.capitalization = camel_case

# Analyzer severity examples
dotnet_diagnostic.CA2007.severity = none      # ConfigureAwait — ASP.NET Core mein zaroorat nahi
dotnet_diagnostic.CA1062.severity = suggestion
```

`Directory.Build.props` (solution root):

```xml
<Project>
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <AnalysisLevel>latest-recommended</AnalysisLevel>
    <EnforceCodeStyleInBuild>true</EnforceCodeStyleInBuild>
    <TreatWarningsAsErrors Condition="'$(CI)' == 'true'">true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

`TreatWarningsAsErrors` sirf CI mein (GitHub Actions `CI=true` environment variable set karta hai) — local pe developer experiment kar sake, lekin merge se pehle warnings clean hon. Ye ek team choice hai; kuch teams local pe bhi strict rakhti hain.

## 7. Architecture diagram

```mermaid
flowchart TB
    Dev["Developer<br/>Visual Studio 2026"] -->|"feature/employee-bonus"| Local["Local checks<br/>analyzers (live)<br/>dotnet format<br/>Test Explorer"]
    Local -->|"commit + push (Git Changes)"| GH["GitHub repo"]
    GH --> PR["Pull Request"]
    PR --> CI["CI pipeline<br/>format --verify-no-changes<br/>build (warnings = errors)<br/>dotnet test"]
    PR --> Rev["Code review<br/>(teammate)"]
    CI -->|"green"| Merge["Merge to main"]
    Rev -->|"approved"| Merge
    Merge --> CD["CD: Docker image → deploy (aage ke modules)"]
```

Developer local checks ke saath branch pe kaam karta hai, PR kholta hai; CI aur reviewer dono approve karein tabhi main mein merge, aur main se aage deployment.

## 8. Step-by-step working process

Ek feature ("employee bonus") ka professional flow Visual Studio mein:

1. **Pull latest:** Git Changes → Pull (main updated).
2. **Branch:** Git → New Branch → `feature/employee-bonus` (base: main).
3. **Code + tests:** analyzers ke squiggles fix karo (light bulb `Ctrl+.` quick fixes).
4. **Format:** Analyze → Code Cleanup (`Ctrl+K, Ctrl+E`) ya CLI `dotnet format`.
5. **Tests:** Test Explorer → Run All → green.
6. **Review own diff:** Git Changes mein har file pe double-click → diff dekho; debug code, secrets, extra files hatao.
7. **Commit:** chhota, clear message (`feat: add annual bonus calculation`).
8. **Push** → GitHub pe Pull Request (Visual Studio "Create a Pull Request" link de deta hai GitHub/Azure DevOps ke liye).
9. **Review comments** address karo → naya commit → CI phir green → merge.

## 9. Installation and configuration

- **Git:** Visual Studio installer ke saath Git for Windows aata hai; pehli baar identity set karo:

```powershell
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

- **GitHub account:** Visual Studio → File → Account Settings → GitHub account add (push/PR ke liye).
- **`.gitignore`:** Visual Studio "Create Git repository" ke time .NET ke liye `.gitignore` add kar deta hai; CLI se `dotnet new gitignore`.
- **`.editorconfig`:** Solution pe right-click → Add → New EditorConfig (ya CLI `dotnet new editorconfig`), phir team ke hisaab se edit.
- **Code Cleanup profile:** Analyze → Code Cleanup → Configure Code Cleanup — kaunse fixers chalein (format, usings sort, etc.); Tools → Options mein "Run Code Cleanup profile on Save" option bhi milta hai.
- **AI assistance:** GitHub Copilot Visual Studio mein integrated hai; free aur paid plans alag limits ke saath aate hain — current plans GitHub ki site pe check karo, aur company code ke liye apni organisation ki policy follow karo.

## 10. Practical commands and code

```terminal
$ dotnet new editorconfig
$ dotnet format --verify-no-changes
$ dotnet format
$ dotnet build -warnaserror
```

```code-explain
dotnet format --verify-no-changes
1. dotnet format          → .editorconfig ke hisaab se whitespace, style aur analyzer fixes apply karo
2. --verify-no-changes    → kuch change mat karo, sirf check karo; formatting galat ho to non-zero exit code (CI fail)
```

`dotnet build -warnaserror` local pe wahi check jo CI karega. Git basics (Visual Studio ke buttons ke CLI equivalents):

```terminal
$ git switch -c feature/employee-bonus
$ git add .
$ git commit -m "feat: add annual bonus calculation"
$ git push -u origin feature/employee-bonus
```

## 11. Expected output

Formatting issue hone pe `dotnet format --verify-no-changes` (kuch aisa):

```text
src/Ems.Domain/BonusCalculator.cs(12,1): error WHITESPACE: Fix whitespace formatting. Replace 2 characters with '\n\s\s\s\s'.
```

aur exit code non-zero. `dotnet format` chalane ke baad dobara verify → koi output nahi, exit code 0.

Analyzer warning ka example build mein:

```text
warning CA1822: Member 'GetTotal' does not access instance data and can be marked as static
```

Visual Studio mein yahi Error List window mein, code pe squiggle ke saath, aur light bulb (`Ctrl+.`) se fix. Exact messages SDK version ke hisaab se thode alag ho sakte hain.

## 12. Common errors and solutions

```callout-mistake
Galti: Purane bade project pe ek saath TreatWarningsAsErrors on karna
Kyun: Hazaaron warnings → build fail → team setting hi hata deti hai.
Solution: Pehle warnings count dekho, high-value rules pehle, baaki dheere-dheere; naye projects mein shuru se strict.
```

```callout-mistake
Galti: `.editorconfig` sirf apni machine pe (repo mein commit nahi)
Kyun: Doosre developers aur CI ke paas rules hi nahi.
Solution: Solution root pe rakho aur commit karo; `root = true` top pe.
```

```callout-mistake
Galti: Ek PR mein feature + poore repo ka reformat
Kyun: Reviewer ko asli change dikhta hi nahi.
Solution: Formatting-only changes alag PR mein, pehle.
```

```callout-mistake
Galti: `bin/`, `obj/`, `.vs/`, `appsettings.Development.json` with secrets commit karna
Kyun: Repo heavy, merge conflicts, secrets leak.
Solution: `.gitignore` check karo, commit se pehle Git Changes ka diff padho; secrets User Secrets mein.
```

## 13. Industry-level usage

- Branch protection: main pe direct push band, PR + required checks + kam se kam 1 approval.
- CI mein `dotnet format --verify-no-changes`, build with warnings-as-errors, tests, aur SonarQube quality gate.
- Conventional Commits (`feat:`, `fix:`, `chore:`) — changelog aur versioning automation mein help.
- CODEOWNERS file — specific folders ke liye specific reviewers.
- Shared `Directory.Build.props` aur `.editorconfig` organisation-level template repos mein.

## 14. Best practices

- Chhote branches, chhote PRs (review 30 minute mein ho sake).
- Commit se pehle apna diff khud review karo.
- Machine checks (format, analyzers, tests) automate karo; human review logic aur design pe.
- Analyzer rules ko suppress karna ho to reason ke saath (`.editorconfig` comment ya `[SuppressMessage(Justification = ...)]`).
- Main hamesha deployable rakho.
- Review comments mein respectful aur specific raho — code ke baare mein, insaan ke baare mein nahi.

## 15. Beginner interview questions

### Q1. `.editorconfig` kya hai?
Repo mein commit hone wali file jo code style aur formatting rules define karti hai; IDEs aur `dotnet format` follow karte hain.

### Q2. Visual Studio mein Git changes kahan dekhte hain?
Git Changes window (View → Git Changes, `Ctrl+0, Ctrl+G`) — stage, commit, push, pull.

### Q3. Feature branch kyun banate hain?
Kaam main se alag rahe, review ho sake, aur adhoora kaam main ko na tode.

### Q4. `dotnet format` kya karta hai?
`.editorconfig` ke hisaab se code formatting aur style fixes apply karta hai; `--verify-no-changes` se sirf check.

## 16. Advanced interview questions

### Q1. IDE (IDExxxx) style rules aur CA rules mein farak, aur CI mein dono kaise enforce karoge?
IDE rules code style (Roslyn code style analyzers), CA rules code quality/security (.NET analyzers). CI: `EnforceCodeStyleInBuild=true` + `.editorconfig` severities + `TreatWarningsAsErrors`/`-warnaserror`, aur `dotnet format --verify-no-changes`.

### Q2. Legacy solution mein 5,000 warnings hain. Analyzers ko kaise introduce karoge?
Baseline lo; naye code ke liye strict (new rules warning→error sirf important ones), category-wise cleanup PRs, `.editorconfig` se gradual severity increase, warnings count CI mein track karke badhne na do.

### Q3. Achha pull request kaisa hota hai?
Chhota aur focused, clear title/description (kya, kyun, kaise test kiya), tests ke saath, CI green, formatting-only changes alag, screenshots/logs jahan relevant, risk aur rollback note.

### Q4. Code review mein insaan ko kin cheezon pe focus karna chahiye jo tools nahi pakadte?
Business logic correctness, design/architecture fit, naming aur readability, edge cases, security implications (authorization logic), performance (N+1), observability (logging/metrics), aur backward compatibility.

## 17. Hands-on assignment

- [ ] EMS repo mein `.editorconfig` add karo (upar wale rules) aur commit karo
- [ ] `Directory.Build.props` mein `AnalysisLevel` aur `EnforceCodeStyleInBuild` set karo; build karke naye warnings dekho
- [ ] Ek warning light bulb (`Ctrl+.`) se fix karo, ek ko justification ke saath suppress karo
- [ ] `dotnet format --verify-no-changes` chalao; galat indentation daal ke fail hote dekho
- [ ] `feature/employee-bonus` branch banao, commit karo, push karo aur GitHub pe PR description likho (kya, kyun, testing)
- [ ] Ek teammate (ya khud) ka PR review checklist banao: 8 points

## 18. Revision notes

- Workflow = branch → code + tests → format/analyzers → own diff review → commit → push → PR → CI + review → merge
- Git Changes: Ctrl+0, Ctrl+G; Code Cleanup: Ctrl+K, Ctrl+E; quick fix: Ctrl+.
- `.editorconfig` repo mein; `root = true`
- Analyzers: IDE (style) + CA (quality/security); severity none/silent/suggestion/warning/error
- `Directory.Build.props`: AnalysisLevel, EnforceCodeStyleInBuild, TreatWarningsAsErrors, Nullable
- CLI: `dotnet format`, `--verify-no-changes`, `dotnet build -warnaserror`
- Machine checks automate karo; humans logic aur design review karein
- EMS Step 3 (Git) ki professional base; Git + GitHub module mein aage
