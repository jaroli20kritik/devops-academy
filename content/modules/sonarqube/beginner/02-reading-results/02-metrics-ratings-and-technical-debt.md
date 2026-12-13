---
slug: metrics-ratings-and-technical-debt
title: Metrics, ratings aur technical debt — A se E tak ka hisaab
module: sonarqube
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [issues-rules-and-software-qualities]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/user-guide/code-metrics/metrics-definition
  - https://www.sonarsource.com/resources/cognitive-complexity/
  - https://docs.sonarsource.com/sonarqube-server/user-guide/about-new-code
  - https://github.com/kucherenko/jscpd
lastVerified: 2026-12-12
---

## 1. What is it?

SonarQube dashboard numbers se bhara hota hai. Sabse kaam ke metrics:

| Metric | Matlab |
| --- | --- |
| **Lines of code (LOC / ncloc)** | Asli code lines (comments, blank nahi). Licensing bhi isi pe |
| **Issues** (by quality / severity) | Kitne rules toote |
| **Ratings A–E** | Security, Reliability, Maintainability ka grade |
| **Technical debt** | Saare maintainability issues fix karne ka estimated time |
| **Technical debt ratio** | Debt ÷ (poora code dobara likhne ka estimated cost) |
| **Coverage** | Tests ne kitne lines / conditions execute kiye |
| **Duplications** | Copy-paste code ka % |
| **Cognitive Complexity** | Code samajhna kitna mushkil (insaan ke nazariye se) |
| **Security Hotspots reviewed** | Kitne % hotspots review hue |

Har metric do roop mein: **overall code** aur **new code** (pichle reference / new code period ke baad ka). Quality gate aksar new code pe.

## 2. Why do we need it?

- "Code quality kaisa hai?" ka jawab feeling nahi, number chahiye — management, audits, vendor contracts.
- Technical debt ko **time / paisa** mein dikhana refactoring ka budget maangne mein madad karta hai.
- Ratings se ek nazar mein pata: security D hai to release rukni chahiye.
- Trend (har version ke saath) dikhata hai team behtar ho rahi hai ya nahi.

## 3. What problem does it solve?

1. **Objective health score** → A–E ratings.
2. **Debt quantification** → minutes / days.
3. **Focus** → new code metrics se current kaam pe dhyan.
4. **Early warning** → duplication / complexity badh rahi hai to refactor.

## 4. Simple Hinglish explanation

**Ratings (SonarQube docs ka default grid, Dec 2026):**

- **Maintainability** (dono modes): technical debt ratio — A: 0–5%, B: 5% se <10%, C: 10% se <20%, D: 20% se <50%, E: 50%+.
- **Reliability** (MQR mode): A = sirf info issues ya koi nahi; B = kam se kam ek Low; C = ek Medium; D = ek High; E = ek Blocker. (Standard Experience mein bugs ki minor / major / critical / blocker severity se same pattern.)
- **Security** (MQR): reliability jaisa grid, security issues ki severity se.

Matlab reliability / security rating **sabse bure issue** pe depend karti hai — ek Blocker = E, chahe baaki code perfect ho.

**Technical debt ratio formula:**

```text
debt ratio = technical debt / (cost to develop 1 line × lines of code)
default cost to develop 1 line = 30 minutes
```

Example: 12,000 LOC × 30 min = 360,000 min "rebuild cost". Debt 9,000 min ho to ratio 2.5% → A.

**Cognitive Complexity** — har `if`, `else if`, loop, `catch`, `&&`/`||` sequence ka +1, aur **nesting** pe extra +1 per level. Isliye deep nesting sabse zyada mehenga. Default threshold function pe 15 (JS / C# rules mein).

**Duplications** — same token sequence kai jagah. SonarQube ke Sonar way gate mein new code pe max 3%.

## 5. Normal-life example

```analogy
Car ki service report: brakes, engine, body               → Security, Reliability, Maintainability ratings
Ek brake fail = car unsafe, chahe paint naya ho          → Ek Blocker = E rating
Pending repairs ka total labour time                     → Technical debt (minutes)
Repair cost ÷ nayi car ki keemat                         → Debt ratio
Odometer (kitne km chali)                                → LOC
Naye parts pe warranty check                             → New code metrics
```

Farak: car ki repair list mechanic ki raay hai; Sonar ka debt rules ke fixed remediation estimates ka jod hai — andaza hai, exact nahi.

## 6. Software development example

Rating ka hisaab ek chhote script se (`samples/ems-sonarqube/scripts/debt_rating.py`):

```python
def rating(ratio):
    for limit, grade in [(0.05, "A"), (0.10, "B"), (0.20, "C"), (0.50, "D")]:
        if ratio < limit or (grade == "A" and ratio <= limit):
            return grade
    return "E"

def main(loc, debt_minutes, cost_per_line=30):
    ratio = debt_minutes / (cost_per_line * loc)
    print(f"LOC={loc} debt={debt_minutes} min ({debt_minutes/60/8:.1f} dev-days) "
          f"ratio={ratio*100:.2f}% rating={rating(ratio)}")
```

EMS ki report service mein copy-paste (`csharp-sample/EmployeeReportService.cs`): `BuildDepartmentReport` aur `BuildLocationReport` ka loop body same hai. Duplication ko open-source tool `jscpd` (copy-paste detector) se naapa — SonarQube ka apna duplication engine isi tarah token sequences compare karta hai.

Refactor:

```csharp
public string BuildDepartmentReport(IEnumerable<Employee> e, string dept) =>
    BuildReport(e.Where(x => x.Department == dept));

public string BuildLocationReport(IEnumerable<Employee> e, string loc) =>
    BuildReport(e.Where(x => x.Location == loc));

private static string BuildReport(IEnumerable<Employee> employees)
{
    var lines = employees.Select(e =>
        $"{e.EmployeeCode},{$"{e.FirstName} {e.LastName}".Trim()},{e.Salary:N2},{(e.IsActive ? "Active" : "Inactive")}");
    return string.Join(Environment.NewLine, lines.Prepend("Code,Name,Salary,Status"));
}
```

## 7. Architecture diagram

```mermaid
flowchart LR
    I["Maintainability issues (har ek ka remediation effort)"] --> TD["Technical debt (minutes)"]
    L["Lines of code × 30 min"] --> RC["Rebuild cost"]
    TD --> R["Debt ratio = TD / RC"]
    RC --> R
    R --> MR["Maintainability rating A–E"]
    SI["Worst security issue severity"] --> SR["Security rating"]
    RI["Worst reliability issue severity"] --> RR["Reliability rating"]
    MR --> G["Quality gate (new code conditions)"]
    SR --> G
    RR --> G
```

Maintainability ratio-based hai; security / reliability "sabse bura issue" based.

## 8. Step-by-step working process

Dashboard padhne ka order:

1. **Quality gate status** (Passed / Failed) aur kaunsi condition fail.
2. **New code** tab: naye issues, coverage, duplication — aaj ka kaam.
3. **Overall code**: ratings aur debt — long-term health.
4. **Activity** tab: graphs — debt / coverage ka trend versions ke saath.
5. **Measures** tab: folder / file level drill-down (kaunsa project / folder sabse kharab).
6. Hotspots + Security rating ko alag dekhna (security team ke saath).

## 9. Installation and configuration

- Dev cost per line (default 30 min) aur rating grid Administration → Configuration → General Settings → Technical Debt mein badal sakte ho (admin). Badalne se ratings ka meaning badalta hai — team ko batao.
- **New code definition**: project settings mein — previous version, number of days, reference branch, ya specific analysis. EMS ke liye "previous version" (har release `sonar.projectVersion` badle) ya reference branch `main`.
- Local duplication check (optional, free): `npx jscpd` — kai languages support karta hai.

## 10. Practical commands and code

Teen projects ke rating examples aur EMS report service pe duplication:

```terminal
$ python3 debt_rating.py 12000 9000
$ python3 debt_rating.py 12000 54000
$ npx jscpd --min-lines 5 --min-tokens 40 --reporters console csharp-sample 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -v "^$"
```

SonarQube API se metrics (lab server):

```bash
curl -s -u "$SONAR_TOKEN:" "http://localhost:9000/api/measures/component?component=ems-api&metricKeys=ncloc,sqale_index,sqale_debt_ratio,sqale_rating,coverage,duplicated_lines_density"
```

## 11. Expected output

```terminal
#! recorded: Python 3 debt_rating.py (course workspace, Ubuntu 24.04), 12 Dec 2026
$ python3 debt_rating.py 12000 9000
LOC=12000 debt=9000 min (18.8 dev-days) ratio=2.50% rating=A
$ python3 debt_rating.py 12000 54000
LOC=12000 debt=54000 min (112.5 dev-days) ratio=15.00% rating=C
$ python3 debt_rating.py 12000 200000
LOC=12000 debt=200000 min (416.7 dev-days) ratio=55.56% rating=E
```

(dev-days = minutes ÷ 60 ÷ 8 ghante.) 112 dev-days ka debt bhi sirf "C" hai kyunki 12,000 lines ka rebuild cost bahut bada hai — ratio relative hai.

```terminal
#! recorded: jscpd 5.4.3 on samples/ems-sonarqube/csharp-sample (course workspace, Ubuntu 24.04), 12 Dec 2026
$ npx jscpd --version
jscpd 5.4.3
$ npx jscpd --min-lines 5 --min-tokens 40 --reporters console csharp-sample 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -v "^$"
Clone found (csharp)
 - EmployeeReportService.cs [9:74 - 18:6] (10 lines, 67 tokens)
   EmployeeReportService.cs [23:70 - 32:6]
┌────────┬────────────────┬─────────────┬──────────────┬──────────────┬──────────────────┬───────────────────┐
│ Format │ Files analyzed │ Total lines │ Total tokens │ Clones found │ Duplicated lines │ Duplicated tokens │
├────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ csharp │ 1              │ 33          │ 233          │ 1            │ 10 (30.30%)      │ 67 (28.76%)       │
├────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ Total: │ 1              │ 33          │ 233          │ 1            │ 10 (30.30%)      │ 67 (28.76%)       │
└────────┴────────────────┴─────────────┴──────────────┴──────────────┴──────────────────┴───────────────────┘
Found 1 clones.
time: 2.921ms
```

30% duplicated lines — ye file naye code mein aati to Sonar way gate (new code duplication ≤ 3%) fail hota. jscpd ke numbers SonarQube ke duplication engine se exactly same nahi honge (alag thresholds / algorithm), concept same hai.

## 12. Common errors and solutions

```callout-mistake
Galti: "Maintainability A hai, matlab code achha hai"
Kyun: Ratio relative hai; bade codebase mein bhi bahut debt chhup sakta hai, aur security / coverage alag metrics hain.
Solution: Ratings + absolute debt + new code metrics + hotspots saath dekho.
```

```callout-mistake
Galti: Ek Blocker security issue — "baaki code toh A hai"
Kyun: Security rating sabse bure issue se banti hai; ek Blocker = E.
Solution: Blocker / High security pehle fix; gate mein new code security rating A.
```

```callout-mistake
Galti: New code definition "number of days = 30" aur release cycle 3 mahine
Kyun: Release ke beech hi "naya code" purana ban jaata hai, gate ka matlab kho jaata hai.
Solution: Previous version / reference branch definition, release process ke hisaab se.
```

## 13. Industry-level usage

- Steering / quarterly reviews mein debt aur ratings ke trends; portfolio view (Enterprise edition) kai projects ka ek saath.
- Contracts: "release ke time new code coverage ≥ 80%, security rating A".
- Refactoring budget: "module X ka 40 dev-days debt, 60% bugs yahin se" — data-driven pitch.
- Complexity hotspots + git churn (zyada badalne wali files) milake refactoring targets.

## 14. Best practices

- New code metrics ko daily focus, overall ko monthly trend.
- Debt ko story points / tickets mein todo, ek "refactor sprint" nahi.
- Complexity threshold (15) pe function chhote, early returns, lookup tables.
- Duplication: common helpers, lekin galat abstraction se bachne ke liye "rule of three".
- Admin settings (dev cost, grid) badle to document karo.

## 15. Beginner interview questions

### Q1. Technical debt ratio kya hai?
Technical debt ÷ (ek line develop karne ka cost × LOC); default cost 30 minute per line.

### Q2. Maintainability rating A ke liye ratio kitna?
0–5%.

### Q3. Reliability rating E kab hoti hai?
Kam se kam ek Blocker reliability issue ho (MQR mode).

### Q4. Cognitive Complexity kis cheez ko zyada penalise karti hai?
Nesting — har nested level pe extra increment.

## 16. Advanced interview questions

### Q1. Cyclomatic aur Cognitive Complexity mein farak?
Cyclomatic independent paths ginti hai (testability), saare branches same weight; Cognitive insaan ke padhne ki mushkil naapti hai — nesting pe extra, `switch` / shorthand structures ko kam penalty. Refactoring decisions ke liye cognitive zyada practical.

### Q2. Technical debt estimate ki limitations?
Har rule ka fixed remediation time andaza hai; architecture debt, outdated dependencies, missing tests, design problems isme nahi aate. Isliye ise indicator maano, exact budget nahi.

### Q3. Overall ratings kharab hain lekin new code clean — management ko kaise explain karoge?
Clean as You Code se naya debt nahi jud raha; trend graph dikhao (debt flat / gir raha), aur zyada churn wali legacy files pe targeted refactoring plan with timeline.

## 17. Hands-on assignment

- [ ] `debt_rating.py` se apne project ke numbers (LOC, debt) ka rating nikalo aur dashboard se match karo
- [ ] `jscpd` se EMS code mein duplication dhoondho, ek clone refactor karo
- [ ] EMS ka new code definition "previous version" set karo
- [ ] Sabse zyada cognitive complexity wale 3 methods list karo aur ek refactor karo
- [ ] Activity tab ka screenshot (debt trend) team ko share karo

## 18. Revision notes

- Metrics: LOC, issues, ratings, debt, debt ratio, coverage, duplications, complexity, hotspots reviewed
- Debt ratio = debt / (30 min × LOC); A ≤5%, B <10%, C <20%, D <50%, E ≥50%
- Reliability / Security rating = worst issue severity (Blocker → E)
- Cognitive complexity: nesting penalty, threshold 15
- New code vs overall; new code definition release process se match
- jscpd (recorded): 30% duplication EMS sample mein
