---
slug: what-is-static-analysis-and-sonarqube
title: Static analysis kya hai aur SonarQube kya karta hai
module: sonarqube
difficulty: beginner
order: 1
estimatedMinutes: 35
prerequisites: [build-and-test-dotnet]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/
  - https://docs.sonarsource.com/sonarqube-community-build/
  - https://www.sonarsource.com/products/sonarqube/downloads/
  - https://github.com/SonarSource/eslint-plugin-sonarjs
lastVerified: 2026-12-12
---

## 1. What is it?

**Static analysis** = code ko **chalaye bina** padh ke problems dhoondhna. Compiler sirf ye batata hai ki code compile hota hai ya nahi; static analyzer batata hai ki code mein bug ka khatra, security hole, ya aisa complicated logic hai jise koi maintain nahi kar paayega.

**SonarQube** (SonarSource company ka product) static analysis ka sabse common platform hai. Ye:

- 30+ languages ke rules chalata hai (C#, VB.NET, JavaScript / TypeScript, SQL dialects, Dockerfile, Terraform, etc.).
- Har analysis ke results ek **server / cloud dashboard** pe save karta hai — history, trends, kis commit ne kya badla.
- **Quality gate** deta hai: "naye code mein koi naya issue nahi, coverage ≥ 80%..." — fail ho to CI / PR red.

Teen roop (Dec 2026):

| Product | Kahan chalta hai | Cost |
| --- | --- | --- |
| **SonarQube Community Build** | Tumhara server (Docker / ZIP / Kubernetes) | Free, open source |
| **SonarQube Server** — Developer / Enterprise / Data Center | Tumhara server | Paid (lines of code ke hisaab se, per instance per year) |
| **SonarQube Cloud** (pehle SonarCloud) | Sonar ka hosted service | Free tier (private code 50k LOC tak, public unlimited) + paid Team / Enterprise |

Saath mein **SonarQube for IDE** (pehle SonarLint) — Visual Studio / VS Code ka free extension jo type karte waqt hi issues dikhata hai (advanced chapter).

## 2. Why do we need it?

ASP.NET / DB2 projects ki asli problems jo tests aksar nahi pakadte:

- `"... WHERE LAST_NAME = '" + name + "'"` jaisi SQL string — SQL injection.
- 200 line ka `if-else` wala salary calculation — koi chhoona nahi chahta.
- Copy-paste kiye report methods — ek mein bug fix, doosre mein bhool gaye.
- `catch (Exception) { }` — error nigal liya, production mein silent failure.
- Hard-coded connection string / password.

Code review mein insaan ye sab har PR mein consistently nahi dekh pata. SonarQube har baar, har file pe, same rules lagata hai.

## 3. What problem does it solve?

1. **Early detection** → bug / vulnerability merge se pehle (PR analysis) ya likhte waqt (IDE).
2. **Objective review** → "mujhe ye code pasand nahi" ki jagah rule ID aur explanation.
3. **Technical debt visibility** → kitna kachra hai, kahan hai, kitna time lagega — management ko numbers.
4. **Quality gate** → standard tootne pe pipeline ruk jaati hai.
5. **Trend** → har release ke baad quality behtar ho rahi hai ya kharab.

## 4. Simple Hinglish explanation

SonarQube ke chaar hisse samjho:

- **Scanner** — tumhare CI / laptop pe chalta hai, code + build info padh ke analysis karta hai. .NET ke liye **SonarScanner for .NET** (`dotnet-sonarscanner`, Dec 2026: v12.1.0), baaki languages ke liye SonarScanner CLI / GitHub Action.
- **Analyzers / rules** — har language ke rules (C# ke liye Roslyn-based SonarAnalyzer). Har rule ka ID hota hai, jaise `S2077` (SQL query formatting — security hotspot).
- **Server / Cloud** — results store, UI, quality gates, users, permissions.
- **Database** — server ka data (production mein PostgreSQL jaisa external DB).

Flow: `begin` (scanner server se rules / settings laata hai) → tumhara normal `dotnet build` + tests → `end` (results upload) → server **Compute Engine** report process karta hai → dashboard + quality gate status.

**Clean as You Code** — Sonar ki philosophy: purane code ke 5,000 issues se ghabrao mat; **naye / badle code** ko saaf rakho. Quality gate default mein sirf "new code" pe conditions lagata hai.

## 5. Normal-life example

```analogy
Building ka safety inspector (bina building giraye check)   → Static analysis
Building code rulebook (fire exit, wiring rules)            → SonarQube rules
Inspection report + rating                                  → Dashboard, ratings A–E
"Naye floor mein koi naya violation nahi"                    → Quality gate on new code
Purane floors ki repair list                                → Technical debt backlog
Electrician ka tester jo wire chhoote hi beep kare           → SonarQube for IDE
```

Farak: inspector saal mein ek baar aata hai; SonarQube har commit / PR pe aata hai.

## 6. Software development example

EMS ke JS frontend ka ek module (`samples/ems-sonarqube/web-sample/src/salary.js`) jaan-boojh ke kuch problems ke saath likha:

```javascript
export function calculateBonus(employee, rating, isManager, yearsOfService) {
  let bonus = 0;
  if (employee) {
    if (rating === "A") {
      if (isManager) { bonus = employee.salary * 0.2; } else { bonus = employee.salary * 0.15; }
    } else if (rating === "B") {
      if (isManager) { bonus = employee.salary * 0.1; } else { bonus = employee.salary * 0.1; }
    } else {
      for (let i = 0; i < yearsOfService; i++) { if (i > 5) { bonus += 100; } }
    }
  }
  return bonus;
}
```

Is course workspace mein SonarQube server nahi chal sakta (download host blocked, Docker daemon nahi). Lekin Sonar ke JavaScript rules ka ek hissa **`eslint-plugin-sonarjs`** (SonarSource ka open-source ESLint plugin) ke roop mein bhi milta hai — usse asli analysis neeche chalaya.

## 7. Architecture diagram

```mermaid
flowchart LR
    Dev["Developer (Visual Studio + SonarQube for IDE)"] -->|push / PR| CI["GitHub Actions"]
    CI --> B["dotnet sonarscanner begin"]
    B --> Build["dotnet build + test (coverage)"]
    Build --> E["dotnet sonarscanner end (upload report)"]
    E --> SQ["SonarQube Server / Cloud"]
    SQ --> CE["Compute Engine: issues, metrics, quality gate"]
    CE --> DB[("PostgreSQL")]
    CE -->|"quality gate OK / ERROR"| CI
    SQ -->|"rules + issues sync"| Dev
```

Scanner CI mein chalta hai, server results rakhta hai aur gate decide karta hai; IDE extension same rules developer ke editor tak le aata hai.

## 8. Step-by-step working process

1. Admin SonarQube (ya Cloud org) setup karta hai, project `ems-api` banata hai, token generate.
2. CI mein `begin` — project key, server URL, token, coverage report path.
3. Build — SonarScanner for .NET MSBuild targets inject karta hai, Roslyn analyzers compile ke saath chalte hain.
4. Tests + coverage file.
5. `end` — saari info pack karke server ko.
6. Server ka Compute Engine background mein process karta hai (kuch seconds–minutes).
7. Quality gate evaluate; `sonar.qualitygate.wait=true` ho to scanner result ka intezaar karke pass / fail exit code deta hai.
8. Developer dashboard / PR comment / IDE mein issue dekh ke fix karta hai.

## 9. Installation and configuration

Is lesson mein sirf concept; setup agle lesson mein. Versions (Dec 2026, Sonar ki download / release pages se):

- SonarQube Server latest **LTA** (Long-Term Active) line: **2026.5** (patch releases aate rehte hain).
- Community Build: 26.x releases (monthly-ish).
- SonarScanner for .NET: **12.1.0** — v12 ko SonarQube Server **2025.1 LTA+** ya Community Build **25.1+** chahiye (purane server pe fail).
- ZIP install of SonarQube Server **deprecated** hai (2026.5 se) — Docker / Helm prefer karo.

Local practice ke liye (bina server) JS rules:

```bash
npm i -D eslint eslint-plugin-sonarjs
```

## 10. Practical commands and code

`eslint.config.mjs`:

```javascript
import sonarjs from "eslint-plugin-sonarjs";
export default [
  sonarjs.configs.recommended,
  { languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { fetch: "readonly" } } },
];
```

```terminal
$ npx eslint --version; node -p "require('eslint-plugin-sonarjs/package.json').version"
$ npx eslint src; echo "exit: $?"
```

## 11. Expected output

```terminal
#! recorded: ESLint 9.39.5 + eslint-plugin-sonarjs 4.2.3 on samples/ems-sonarqube/web-sample (course workspace, Ubuntu 24.04), 12 Dec 2026
$ npx eslint --version; node -p "require('eslint-plugin-sonarjs/package.json').version"
v9.39.5
4.2.3
$ npx eslint src; echo "exit: $?"

/tmp/sonarlab/web-sample/src/salary.js
   4:17  error  Refactor this function to reduce its Cognitive Complexity from 20 to the 15 allowed         sonarjs/cognitive-complexity
  14:7   error  Remove this conditional structure or edit its code blocks so that they're not all the same  sonarjs/no-all-duplicated-branches
  31:9   error  Remove the declaration of the unused 'unused' variable                                      sonarjs/no-unused-vars
  31:9   error  The value assigned to "unused" is never read. Use it or remove this assignment              sonarjs/no-dead-store

✖ 4 problems (4 errors, 0 warnings)

exit: 1
```

Padhna:

- **Cognitive Complexity 20 > 15** — nested if / else / loop ne function ko samajhna mushkil bana diya.
- **All duplicated branches** — rating "B" mein manager ho ya na ho, dono branches same (`0.1`) — ya to bug hai ya bekaar code.
- **Unused variable / dead store** — `const unused = emp.id`.

Aur ek baat jo **nahi** pakdi gayi: file mein `const apiPassword = "Admin@123"` hai. Is plugin config ne use flag nahi kiya. Har tool ki apni coverage hai — SonarQube server ke secrets detection / C# rules alag cheez hain, aur review phir bhi zaroori hai.

SonarQube server pe yahi issues dashboard mein aise dikhte (SIMULATED):

```terminal
$ # SonarQube UI → ems-web → Issues (new code)
Maintainability  High    salary.js:4   Refactor this function to reduce its Cognitive Complexity from 20 to the 15 allowed.
Maintainability  Medium  salary.js:14  Remove this conditional structure or edit its code blocks so that they're not all the same.
```

## 12. Common errors and solutions

```callout-mistake
Galti: "SonarQube = linter, CI mein ESLint / Roslyn warnings kaafi hain"
Kyun: Linters per-file feedback dete hain; SonarQube history, new-code tracking, quality gate, security hotspots review aur cross-project dashboards deta hai.
Solution: IDE / linter (fast feedback) + SonarQube (team standard + gate) dono.
```

```callout-mistake
Galti: Pehle din purane code ke 3,000 issues dekh ke team ne SonarQube band kar diya
Kyun: Poora backlog ek saath fix karne ki koshish.
Solution: Clean as You Code — gate sirf new code pe; purana debt dheere-dheere (strategy lesson).
```

```callout-mistake
Galti: Tool "0 issues" bole to code secure maan lena
Kyun: Static analysis sab nahi pakadta (upar recorded run mein hard-coded password miss hua).
Solution: SonarQube + code review + tests + dependency scanning, layers mein.
```

## 13. Industry-level usage

- Banks / insurance / government projects mein SonarQube quality gate aksar release checklist ka hissa hota hai.
- Vendors / outsourcing contracts mein "SonarQube rating A, coverage ≥ X" jaise clauses.
- Platform teams ek central SonarQube instance chalaati hain, saare repos CI se report bhejte hain.
- AI-generated code badhne ke saath "verification layer" ke roop mein static analysis ka use badh raha hai (Sonar ka 2026 product messaging bhi isi pe hai).

## 14. Best practices

- Pehle din se CI mein analysis, chhote project se shuru.
- Default "Sonar way" quality gate + profile se start; customize baad mein, data dekh ke.
- Gate sirf new code pe (Clean as You Code).
- Developers ke liye IDE extension (same rules editor mein).
- Issues ko "Won't fix / False positive" tabhi mark karo jab reason likha ho.
- Edition / plan choose karne se pehle zaroorat likho: PR analysis chahiye? Private code kitna?

## 15. Beginner interview questions

### Q1. Static analysis kya hai?
Code ko execute kiye bina analyze karke bugs, vulnerabilities, code smells dhoondhna.

### Q2. SonarQube ke main components?
Scanner (CI / local), language analyzers / rules, server (UI, quality gates), database.

### Q3. Quality gate kya hai?
Conditions ka set (jaise new code pe 0 naye issues, coverage ≥ 80%) jo analysis ko pass / fail karta hai.

### Q4. SonarQube for IDE kya hai?
Free IDE extension (pehle SonarLint) jo type karte waqt hi Sonar rules ke issues dikhata hai.

## 16. Advanced interview questions

### Q1. Static analysis aur dynamic testing (unit / integration / DAST) mein trade-offs?
Static: saare code paths bina chalaye, early aur sasta, lekin false positives aur runtime context (config, data) ki kami. Dynamic: asli behaviour, lekin sirf jo paths execute hue. Dono complementary.

### Q2. "Clean as You Code" kyun kaam karta hai legacy systems mein?
Har change wala code saaf hota jaata hai, aur zyada badalne wala code hi sabse zyada matter karta hai; poora backlog freeze ki zarurat nahi. Gate sirf new code pe hone se teams pe asambhav target nahi aata.

### Q3. Community Build, Server editions aur Cloud mein kaise choose karoge?
Data residency / on-prem requirement → Server; PR analysis + decoration chahiye → Developer+ ya Cloud Team; sirf main branch analysis aur budget zero → Community Build; chhote private project (50k LOC tak) → Cloud free tier. Ops capacity (DB, upgrades) bhi factor.

## 17. Hands-on assignment

- [ ] `samples/ems-sonarqube/web-sample` mein `eslint-plugin-sonarjs` install karke analysis chalao
- [ ] `calculateBonus` ko refactor karke cognitive complexity 15 se neeche lao (lookup table / early return)
- [ ] Duplicated branch ka business owner se poochho: bug hai ya intended?
- [ ] Apni team ke last 5 production bugs likho — kaunse static analysis pakad sakta tha?

## 18. Revision notes

- Static analysis = code chalaye bina problems dhoondhna
- SonarQube: scanner → server (Compute Engine) → DB → dashboard + quality gate
- Products: Community Build (free), Server Developer / Enterprise / Data Center (paid), Cloud (free 50k private LOC + paid)
- SonarScanner for .NET 12.1.0 (Server 2025.1+ / CB 25.1+); Server LTA 2026.5; ZIP install deprecated
- Clean as You Code: gate new code pe
- Tools sab nahi pakadte — layers mein security
