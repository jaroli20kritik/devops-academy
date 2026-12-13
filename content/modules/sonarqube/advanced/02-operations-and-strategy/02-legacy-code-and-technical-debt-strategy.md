---
slug: legacy-code-and-technical-debt-strategy
title: Legacy code aur technical debt strategy — 5,000 issues se kaise nipte
module: sonarqube
difficulty: advanced
order: 2
estimatedMinutes: 50
prerequisites: [server-operations-and-upgrades]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/user-guide/about-new-code
  - https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates
  - https://docs.sonarsource.com/sonarqube-server/user-guide/code-metrics/metrics-definition
  - https://martinfowler.com/bliki/TechnicalDebtQuadrant.html
lastVerified: 2026-12-12
---

## 1. What is it?

Bank / insurance ka 12 saal purana ASP.NET MVC + DB2 system — pehla SonarQube analysis: 5,000 issues, coverage 8%, maintainability D. Ye lesson **strategy** ke baare mein hai: kya fix karna, kab, kitna, aur management ko kaise samjhana.

Core principles:

1. **Stop the bleeding** — Clean as You Code: naya debt nahi (gate on new code).
2. **Fix what hurts** — jo code sabse zyada badalta hai aur sabse complex / buggy hai, wahan refactor.
3. **Make it visible** — debt ko numbers, trends aur business risk mein dikhana.
4. **Pay continuously** — har sprint ka chhota hissa (jaise 15–20%), "refactor quarter" nahi.

## 2. Why do we need it?

- Sab issues ek saath fix karne ka plan kabhi approve nahi hota — aur hota bhi hai to features ruk jaate hain.
- Galat jagah refactoring (woh module jo 3 saal se kisi ne nahi chhua) = effort waste.
- Bina strategy ke team SonarQube ko "noise" maan ke ignore karne lagti hai.
- Audits / vendor reviews mein "debt plan" maanga jaata hai.

## 3. What problem does it solve?

1. **Prioritisation** → risk × change frequency.
2. **Sustainable pace** → features aur cleanup saath.
3. **Stakeholder buy-in** → data-driven conversation.
4. **Measurable progress** → trend graphs, targets.

## 4. Simple Hinglish explanation

**Triage buckets (pehle analysis ke baad):**

| Bucket | Kya | Kab |
| --- | --- | --- |
| A — Security vulnerabilities / Blocker reliability | Production risk | Turant (dedicated tickets) |
| B — Hotspots in sensitive code (auth, payments, SQL) | Review + fix | Next 1–2 sprints |
| C — Hot files: zyada churn + high complexity / low coverage | Refactor + tests | Jab us area mein feature aaye ("boy scout rule" + planned) |
| D — Cold legacy code ka maintainability debt | Chhoddo / Accepted with reason | Sirf jab chhuo |

**Hotspot (refactoring) analysis:** SonarQube complexity / coverage / issues + **git churn** (file kitni baar badli). High churn × high complexity = sabse zyada bugs aur slow development yahin. Cold code ka debt "interest" nahi bharta.

**Legacy ke liye gate tuning:** Sonar way new code pe hi hai — legacy pe bhi chalega. Sirf coverage (80%) mushkil lage to temporary custom gate (70%) date ke saath, aur testability refactoring (seams, dependency injection, characterization tests).

**Technical debt quadrant (Martin Fowler):** reckless / prudent × deliberate / inadvertent — har debt "galti" nahi; kabhi deadline ke liye jaan-boojh ke liya gaya prudent debt hota hai, lekin uska repayment plan chahiye.

## 5. Normal-life example

```analogy
Ghar ka purana loan + credit card bill                    → Technical debt
Naya kharcha card pe band karo                            → Clean as You Code (stop the bleeding)
Sabse zyada interest wala card pehle chukao               → High-churn hot files pehle
Har mahine salary ka fixed hissa EMI                      → Har sprint 15–20% debt work
Store room ka purana saman jo koi use nahi karta           → Cold legacy code — abhi chhodo
```

Farak: card ka interest exact pata hota hai; code ka "interest" (slow features, bugs) andaza hai — isliye churn / bug data se naapna padta hai.

## 6. Software development example

Churn × size se refactoring targets nikalne wala script (`samples/ems-sonarqube/scripts/churn_hotspots.sh`):

```bash
since=${1:-2025-01-01}; top=${2:-5}
git log --format= --name-only --since="$since" -- '*.cs' | grep -v '^$' | sort | uniq -c | sort -rn | head -20 |
while read -r churn file; do
  lines=$(git show "HEAD:$file" 2>/dev/null | wc -l) || lines=0
  [ "$lines" -gt 0 ] && echo "$((churn * lines)) $churn $lines $file"
done | sort -rn | head -"$top" | awk 'BEGIN{print "score churn lines file"} {print}'
```

Size (lines) yahan complexity ka saste proxy hai; EMS pe isko SonarQube ke `cognitive_complexity` / `coverage` measures (API `api/measures/component_tree`) se replace karna better hai.

EMS ka 6-mahine plan (example):

```text
Month 0   : Sonar way gate on new code; baseline note (5,000 issues, cov 8%, maint D, sec E)
Month 0-1 : Bucket A — 14 security vulnerabilities + 3 blocker bugs fixed (security rating target A)
Month 1-2 : Saare new-code hotspots review; DB2 raw SQL → parameters (sensitive modules)
Month 2-6 : Top 5 churn hot files: characterization tests → refactor; har sprint 15% capacity
Monthly   : Activity graph: overall debt trend, new code gate pass rate
```

**Characterization test kaise likhte hain (EMS payroll):** jo method samajh nahi aa raha (`PayrollEngine.Calculate`), usko asli production jaise inputs (anonymised) ke saath chalao, jo output aaye use **expected** maan ke test mein lock karo — chahe woh output "galat" lage. Ab refactor ke baad behaviour badla to test turant batayega. Business-rule bugs alag tickets mein, behaviour change product owner ki approval se. Ye technique Michael Feathers ki "Working Effectively with Legacy Code" approach ka core hai.

**Progress kaise report karoge:** har mahine teen numbers — new code gate pass rate (target 95%+), Bucket A open count (target 0), hot files ka coverage / complexity. Overall debt ka graph flat ya neeche ho to strategy kaam kar rahi hai, chahe absolute number abhi bhi bada ho.

## 7. Architecture diagram

```mermaid
flowchart TB
    A["First analysis: 5,000 issues"] --> G["Gate on new code (stop the bleeding)"]
    A --> T{"Triage"}
    T --> BA["A: vulnerabilities / blockers → fix now"]
    T --> BB["B: sensitive hotspots → review"]
    T --> BC["C: hot files (churn × complexity) → refactor with tests"]
    T --> BD["D: cold code → leave / accept"]
    BC --> S["Sprint capacity 15–20%"]
    G --> TR["Trend: debt flat / down, gate pass rate up"]
    S --> TR
```

Gate naye debt ko rokta hai; triage aur sprint capacity purane debt ko dheere chukati hai.

## 8. Step-by-step working process

```visual-steps
1. Baseline: pehle analysis ke numbers (issues by quality / severity, coverage, ratings, debt) document karo
2. Gate: Sonar way (new code) project pe assign, CI mein enforce
3. Triage: Bucket A ke issues ke tickets, owners, deadlines
4. Hot files list: churn script + Sonar measures (complexity, coverage) se top 10
5. Har hot file ke liye: characterization tests → refactor → coverage badhao
6. Sprint planning mein fixed debt capacity, product owner ke saath agree
7. Monthly review: Activity graphs, bucket progress, gate pass rate
8. Quarterly: strategy adjust (naye hot files, rules / gate tuning)
```

## 9. Installation and configuration

- SonarQube **Activity** page (trends) aur **Measures** (folder / file drill-down) — kisi extra tool ki zarurat nahi.
- Portfolios / applications (kai projects ka combined view) Enterprise edition mein; Community / Developer mein per-project.
- API: `api/measures/component_tree?component=ems-api&metricKeys=cognitive_complexity,coverage,violations&qualifiers=FIL&s=metric&metricSort=cognitive_complexity&asc=false` — top complex files.
- Git history ke liye full clone (`fetch-depth: 0`) CI mein bhi zaroori.

## 10. Practical commands and code

Asli open-source .NET repo (`dotnet/eShop`, partial clone — sirf history, files on demand) pe churn × size analysis:

```terminal
$ git log -1 --format='HEAD %h %cs (dotnet/eShop)'
$ /tmp/churn_hotspots.sh 2025-01-01 5
```

SonarQube se top complex files (lab):

```bash
curl -s -u "$SONAR_TOKEN:" "http://localhost:9000/api/measures/component_tree?component=ems-api&metricKeys=cognitive_complexity,coverage&qualifiers=FIL&s=metric&metricSort=cognitive_complexity&asc=false&ps=10"
```

## 11. Expected output

```terminal
#! recorded: git 2.43 partial clone of github.com/dotnet/eShop + churn_hotspots.sh (course workspace, Ubuntu 24.04), 12 Dec 2026
$ git log -1 --format='HEAD %h %cs (dotnet/eShop)'
HEAD f75cb1d 2026-11-30 (dotnet/eShop)
$ /tmp/churn_hotspots.sh 2025-01-01 5
score churn lines file
2535 5 507 tests/Catalog.FunctionalTests/CatalogApiTests.cs
2340 5 468 src/Catalog.API/Apis/CatalogApi.cs
1630 10 163 src/eShop.AppHost/Extensions.cs
955 5 191 src/eShop.ServiceDefaults/OpenApiOptionsExtensions.cs
868 7 124 src/WebApp/Extensions/Extensions.cs
```

Padhna: `Extensions.cs` sabse zyada baar badli (10) lekin chhoti hai; `CatalogApi.cs` (468 lines, 5 changes) bada aur active — refactoring / tests ka achha candidate. Test file bhi top pe hai — test code ka debt bhi real hai. (eShop ek sample app hai; ye numbers sirf technique dikhate hain, us project ki quality ke baare mein koi claim nahi.)

## 12. Common errors and solutions

```callout-mistake
Galti: "Sonar cleanup sprint" — 2 hafte saare issues fix, features ruk gaye
Kyun: Big-bang approach; cold code pe effort, regression risk, business frustration.
Solution: Gate on new code + hot files pe continuous refactoring.
```

```callout-mistake
Galti: Legacy ke saare issues bulk "Accepted"
Kyun: Asli security / reliability issues bhi chhup gaye.
Solution: Sirf Bucket D bulk-accept (reason ke saath), A / B kabhi nahi.
```

```callout-mistake
Galti: Bina tests ke legacy payroll logic refactor
Kyun: Behaviour badal gaya, production bug.
Solution: Pehle characterization tests (current behaviour lock), phir refactor.
```

## 13. Industry-level usage

- "Debt budget" per sprint aur quarterly debt review — engineering managers ka standard tool.
- Large orgs: portfolio dashboards (Enterprise) se business units compare.
- Modernisation projects (WebForms → ASP.NET Core) mein SonarQube metrics before / after evidence.
- AI-assisted refactoring tools ke saath bhi gate + tests hi safety net.

## 14. Best practices

- Stop the bleeding pehle (gate on new code).
- Risk-first: security / blockers, phir hot files.
- Data: churn + complexity + coverage + bug history.
- Tests before refactor.
- Continuous small payments, visible trend.
- Strategy document aur quarterly review.

## 15. Beginner interview questions

### Q1. Legacy project pe SonarQube adopt karne ka pehla step?
Baseline lena aur quality gate ko sirf new code pe enforce karna.

### Q2. Kaunse issues pehle fix karoge?
Security vulnerabilities aur Blocker / High reliability issues.

### Q3. Code churn kya hai?
File kitni baar badli (commits) ek period mein.

### Q4. Refactor se pehle kya zaroori hai?
Tests (characterization tests) jo current behaviour lock karein.

## 16. Advanced interview questions

### Q1. Churn × complexity analysis kyun effective hai?
Bugs aur development slowness un files mein concentrate hote hain jo complex hain aur baar-baar badalti hain; wahan refactoring ka ROI sabse zyada. Cold complex code ka "interest" kam hai.

### Q2. Management ko technical debt ka business case kaise doge?
Debt ko lead time, incident / bug counts, onboarding time se jodo; hot files pe kitne bugs aaye; proposed capacity aur expected improvement (trend) — dev-days estimate (Sonar debt) supporting data ke roop mein, absolute truth nahi.

### Q3. Gate ko legacy ke liye relax karna kab theek hai?
Sirf time-bound aur specific condition (jaise coverage threshold) ke liye, testability plan ke saath; security / reliability "no new issues" kabhi relax nahi.

## 17. Hands-on assignment

- [ ] EMS (ya apni koi purani repo) pe `churn_hotspots.sh` chalao
- [ ] SonarQube API se top complex files nikaalo aur churn list se cross-match karo
- [ ] Issues ko A / B / C / D buckets mein baanto (top 30)
- [ ] Ek hot file ke liye characterization tests + chhota refactor
- [ ] 6-mahine debt plan (1 page) banao aur team / manager ke saath review

## 18. Revision notes

- Stop the bleeding: gate on new code
- Buckets: A (security / blocker) → B (sensitive hotspots) → C (hot files) → D (cold code)
- Hot files = churn × complexity (recorded: eShop pe churn × size demo)
- Tests before refactor; sprint mein 15–20% debt capacity
- Trend > absolute numbers; debt estimates indicator hain
- Gate relax sirf time-bound, security kabhi nahi
