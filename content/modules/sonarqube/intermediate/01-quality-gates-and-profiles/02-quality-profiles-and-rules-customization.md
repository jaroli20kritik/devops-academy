---
slug: quality-profiles-and-rules-customization
title: Quality profiles aur rules customization — kaunse rules, kitne sakht
module: sonarqube
difficulty: intermediate
order: 2
estimatedMinutes: 45
prerequisites: [quality-gates-and-clean-as-you-code]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-profiles/introduction-to-quality-profiles
  - https://docs.sonarsource.com/sonarqube-server/project-administration/adjusting-analysis/setting-analysis-scope/introduction
  - https://www.nuget.org/packages/SonarAnalyzer.CSharp
  - https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/configuration-files
lastVerified: 2026-12-12
---

## 1. What is it?

**Quality profile** = ek language ke liye **active rules ki list** (aur unke parameters / severities). Har project har language ke liye ek profile use karta hai.

- Built-in **"Sonar way"** profile har language ka — Sonar ki recommended set, **read-only**, har SonarQube upgrade ke saath naye rules aate hain.
- Custom profile do tareeke se:
  - **Extend (inheritance)** — "Sonar way" ka child; parent ke saare rules + tumhare changes. Parent update ho to naye rules apne aap.
  - **Copy** — snapshot; parent ke future updates nahi milte.

Quality **gate** decide karta hai "pass / fail"; quality **profile** decide karta hai "kya check hoga". Dono alag cheezein — interview mein confuse mat karna.

Aur **analysis scope** settings: kaunsi files analyse hon (exclusions, test file patterns, coverage exclusions, duplication exclusions).

## 2. Why do we need it?

- EMS mein ek rule bahut false positives de raha hai → poori team frustrated.
- Company ka coding standard (jaise "async methods ka naam Async se khatam") ek extra rule chahiye.
- Cognitive complexity 15 legacy payroll module pe har function pe toot-ti hai — threshold ya scope decision.
- Generated code (EF migrations, gRPC stubs) ke issues team ke nahi.

## 3. What problem does it solve?

1. **Signal vs noise** → irrelevant rules hatao, relevant on.
2. **Org standards** → ek inherited profile saare .NET projects pe.
3. **Upgrade-safe** → inheritance se Sonar ke naye rules automatically.
4. **Accurate metrics** → generated / vendor code bahar.

## 4. Simple Hinglish explanation

**Profile hierarchy (recommended):**

```text
Sonar way (C#, built-in, read-only)
  └── Company C# (extend)      ← org-wide changes
        └── EMS C# (extend)    ← sirf zaroori project-specific changes
```

**Rule changes ke types:**

- Rule **activate / deactivate**.
- **Parameters** badalna (jaise cognitive complexity threshold 15 → 20).
- **Severity** override (profile level pe).

**Scope settings (project ya global):**

- `sonar.exclusions` — files analysis se bahar (issues bhi nahi, LOC bhi nahi).
- `sonar.coverage.exclusions` — sirf coverage calculation se bahar (jaise `Program.cs`, DTOs).
- `sonar.cpd.exclusions` — sirf duplication se bahar.
- `sonar.issue.ignore.multicriteria` — specific rule ko specific path pe ignore (narrow!).

**.NET specifics:**

- SonarScanner analysis ke dauraan server ka quality profile authoritative hai.
- Developer machine pe bina server ke same rules chahiye to **`SonarAnalyzer.CSharp`** NuGet package (free) — build warnings ke roop mein. Ya better: SonarQube for IDE connected mode (advanced chapter).
- `.editorconfig` se Roslyn severity: `dotnet_diagnostic.S1172.severity = warning` — local build behaviour ke liye.

## 5. Normal-life example

```analogy
School ka central syllabus (board)                  → Sonar way profile
School ne extra chapter joda, ek chapter optional   → Company profile (extend)
Ek class ka special project                         → EMS profile (child)
Exam paper ka marking scheme (pass marks)           → Quality gate (alag cheez)
"Is chapter ke sawaal sirf Science walon ke liye"   → Exclusions / scope
```

Farak: syllabus copy karke chhapa to board ke naye chapters nahi milenge — wahi "Copy vs Extend" ka farak hai.

## 6. Software development example

Rule parameter ka asar dikhane ke liye wahi `salary.js` (cognitive complexity 20) — ESLint mein rule ka threshold badalna, bilkul SonarQube profile mein parameter badalne jaisa:

```bash
npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 25]}'
npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 10]}'
```

EMS ke .NET exclusions (`dotnet sonarscanner begin` pe):

```bash
/d:sonar.exclusions="**/Migrations/**,**/wwwroot/lib/**,**/*.Designer.cs"
/d:sonar.coverage.exclusions="**/Program.cs,**/Dtos/**"
```

Ek specific rule ko ek folder pe ignore (narrow, documented):

```bash
/d:sonar.issue.ignore.multicriteria=e1
/d:sonar.issue.ignore.multicriteria.e1.ruleKey=csharpsquid:S1192
/d:sonar.issue.ignore.multicriteria.e1.resourceKey="**/Legacy/PayrollConstants.cs"
```

`.editorconfig` (local build feedback):

```ini
[*.cs]
dotnet_diagnostic.S1172.severity = warning
dotnet_diagnostic.S3776.severity = warning
```

## 7. Architecture diagram

```mermaid
flowchart TB
    SW["Sonar way (C#) built-in"] -->|extend| CO["Company C# profile"]
    CO -->|extend| EP["EMS C# profile"]
    EP --> P["Project ems-api (C# files)"]
    SWJ["Sonar way (JS)"] --> PJ["Project ems-web"]
    Scope["Scope: exclusions, coverage exclusions"] --> P
    P --> A["Analysis: active rules × in-scope files"]
    A --> I["Issues"]
    I --> G["Quality gate (alag config)"]
```

Profile = kaunse rules; scope = kaunsi files; gate = pass / fail.

## 8. Step-by-step working process

```visual-steps
1. Quality Profiles → C# → Sonar way → "Extend" → naam "Company C#"
2. Company C# ko "Set as default" (agar org-wide chahiye)
3. Data dekho: Issues → Rules facet → kaunse rules ke sabse zyada FP / Accepted
4. Rule kholo → parameter badlo ya deactivate (reason profile changelog mein note)
5. EMS-specific change zaroori ho tabhi "EMS C#" child profile; project settings mein assign
6. Project Settings → Analysis Scope → exclusions / coverage exclusions set
7. Re-analyse karo; "Changelog" tab mein profile changes ki history dekho
8. Profile backup: Quality Profiles → Back up (XML) — version control mein rakho
```

**Rule change ka decision table** (EMS team ke liye):

| Situation | Action |
| --- | --- |
| Rule sahi hai, code galat | Code fix karo — profile mat chhuo |
| Rule kabhi-kabhi galat (specific pattern) | Us jagah False positive + comment; pattern common ho to narrow ignore |
| Rule hamare context mein irrelevant (jaise kisi framework ka convention) | Company profile mein deactivate, reason ke saath |
| Threshold team ke liye bahut sakht | Parameter badlo, review date ke saath |
| Generated / vendor code | Scope exclusion, rule wahi |

Is table ko team wiki pe rakho taaki "issue band karne" ka tareeka har developer ka alag na ho.

## 9. Installation and configuration

- Permission: "Administer Quality Profiles" (global) ya per-profile edit permissions.
- Profiles backup / restore XML (migration ke kaam aata hai).
- Cloud Free plan mein bhi profiles hain, lekin custom quality gates nahi (feature table).
- `SonarAnalyzer.CSharp` NuGet: free, open source (sonar-dotnet repo, Dec 2026 latest 10.38). CI mein server analysis ke saath double-reporting se bachne ke liye ise sirf local / non-Sonar builds tak rakho, ya connected mode prefer karo.

## 10. Practical commands and code

Parameter tuning ka asar (recorded):

```terminal
$ npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 25]}' | grep -E "cognitive|problems"
$ npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 10]}' | grep -E "cognitive|problems"
```

SonarQube API se profile backup (lab):

```bash
curl -s -u "$SONAR_TOKEN:" "http://localhost:9000/api/qualityprofiles/backup?language=cs&qualityProfile=Company%20C%23" > company-cs-profile.xml
```

## 11. Expected output

```terminal
#! recorded: ESLint 9.39.5 + eslint-plugin-sonarjs 4.2.3 on web-sample (course workspace, Ubuntu 24.04), 12 Dec 2026
$ npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 25]}' | grep -E "cognitive|problems"
✖ 3 problems (3 errors, 0 warnings)
$ npx eslint src --rule '{"sonarjs/cognitive-complexity": ["error", 10]}' | grep -E "cognitive|problems"
   4:17  error  Refactor this function to reduce its Cognitive Complexity from 20 to the 10 allowed         sonarjs/cognitive-complexity
✖ 4 problems (4 errors, 0 warnings)
```

Threshold 25 pe complexity issue gayab (3 problems bache), 10 pe wapas. Code wahi — sirf "standard" badla. Isliye parameter badalna ek team decision hai, problem chhupane ka shortcut nahi.

SonarQube profile changelog (SIMULATED):

```terminal
$ # Quality Profiles → Company C# → Changelog
2026-12-12  ravi  Parameter changed  S3776 Cognitive Complexity: threshold 15 → 20  (reason: legacy payroll, review 2027-Q2)
```

## 12. Common errors and solutions

```callout-mistake
Galti: Sonar way ko "Copy" karke custom profile banaya
Kyun: Copy snapshot hai; SonarQube upgrade ke naye rules kabhi activate nahi hue.
Solution: Extend (inheritance) use karo.
```

```callout-mistake
Galti: Poore `src/` ko sonar.exclusions mein daal diya kyunki issues zyada the
Kyun: Analysis hi khatam; dashboard green lekin jhootha.
Solution: Sirf generated / vendor code exclude; legacy ke liye Clean as You Code.
```

```callout-mistake
Galti: Coverage kam thi isliye business logic folder `sonar.coverage.exclusions` mein
Kyun: Coverage metric meaningless ho gaya.
Solution: Coverage exclusions sirf boilerplate (Program.cs, DTOs, migrations) ke liye.
```

```callout-mistake
Galti: Har developer apne `.editorconfig` se Sonar rules "none" kar raha
Kyun: Local aur CI results alag; PR pe surprise.
Solution: `.editorconfig` repo mein shared, profile changes centrally, connected mode.
```

## 13. Industry-level usage

- Platform team "Company <language>" profiles maintain karti hai, quarterly review ke saath.
- Profile backups Git mein (settings as code); changes PR se review.
- Security-focused orgs extra security rules activate karte hain (jahan available).
- Monorepos mein per-language profiles, aur project-level exclusions sirf generated code ke liye.

## 14. Best practices

- Extend, copy nahi.
- Rule deactivate karne se pehle data (FP count) aur reason.
- Parameter changes temporary ho to review date.
- Exclusions narrow; coverage exclusions boilerplate tak.
- `sonar.issue.ignore.multicriteria` last resort, specific rule + path.
- Profile / gate config ko document aur version karo.

## 15. Beginner interview questions

### Q1. Quality profile aur quality gate mein farak?
Profile = kaunse rules active (kya check hoga); gate = analysis ke results pe pass / fail conditions.

### Q2. Sonar way profile ko edit kar sakte hain?
Nahi, built-in read-only hai; extend ya copy karke custom banate hain.

### Q3. Extend aur Copy mein farak?
Extend parent ke future updates inherit karta hai; copy ek snapshot hai.

### Q4. Generated code ko kaise exclude karte ho?
`sonar.exclusions` patterns (jaise `**/Migrations/**`).

## 16. Advanced interview questions

### Q1. `sonar.exclusions`, `sonar.coverage.exclusions` aur `sonar.cpd.exclusions` kab kaunsa?
Poori tarah bahar (no issues, no LOC) → exclusions; code analyse ho lekin coverage na gine → coverage exclusions; sirf duplication calculation se bahar (jaise generated mappings) → cpd exclusions.

### Q2. Local Roslyn analyzers (StyleCop / NetAnalyzers) aur SonarQube rules overlap ko kaise manage karoge?
Ek source of truth decide karo; overlapping rules ek jagah off; external analyzer issues SonarQube mein external issues ke roop mein import hote hain (profile se control nahi hote) — `.editorconfig` se unki severity manage karo.

### Q3. Org-wide profile change (naya strict rule) ko roll out kaise karoge?
Pehle ek pilot project pe, impact (new issues count) naapo, docs / training, phir default profile mein; Clean as You Code ki wajah se sirf naye code pe enforce hoga, isliye legacy pe sudden fail kam.

## 17. Hands-on assignment

- [ ] "Company C#" profile extend karke banao aur EMS ko assign karo
- [ ] Ek rule ka parameter badlo, reason changelog / doc mein
- [ ] EMS ke exclusions aur coverage exclusions set karo, LOC ka farak note karo
- [ ] Profile backup XML Git repo mein commit karo
- [ ] ESLint mein threshold experiment khud chala ke dekho

## 18. Revision notes

- Profile = active rules per language; gate = pass / fail
- Sonar way read-only; Extend (inherit) > Copy
- Scope: sonar.exclusions, sonar.coverage.exclusions, sonar.cpd.exclusions, issue.ignore.multicriteria
- .NET: server profile authoritative in CI; SonarAnalyzer.CSharp NuGet local; .editorconfig severities
- Parameter change = standard change (recorded: threshold 25 → issue gayab)
- Profiles backup XML, changes reviewed
