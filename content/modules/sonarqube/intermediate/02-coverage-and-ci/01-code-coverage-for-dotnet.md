---
slug: code-coverage-for-dotnet
title: Code coverage for .NET — dotnet-coverage, Coverlet aur SonarQube import
module: sonarqube
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [quality-profiles-and-rules-customization, unit-testing]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/test-coverage/dotnet-test-coverage
  - https://learn.microsoft.com/en-us/dotnet/core/additional-tools/dotnet-coverage
  - https://github.com/coverlet-coverage/coverlet
  - https://nodejs.org/api/test.html#collecting-code-coverage
lastVerified: 2026-12-12
---

## 1. What is it?

**Code coverage** = tests chalne pe production code ki kitni lines / branches **execute** huin. SonarQube khud tests nahi chalata aur coverage nahi naapta — woh tumhare CI ke tools ki **coverage report file import** karta hai.

.NET ke supported tools aur properties (SonarQube docs, Dec 2026):

| Tool | Report format | Sonar property |
| --- | --- | --- |
| **dotnet-coverage** (Microsoft) | XML | `sonar.cs.vscoveragexml.reportsPaths` |
| dotnet-coverage | Cobertura | `sonar.cs.cobertura.reportsPaths` |
| Visual Studio Code Coverage | XML | `sonar.cs.vscoveragexml.reportsPaths` |
| **Coverlet** | OpenCover | `sonar.cs.opencover.reportsPaths` |
| Coverlet | Cobertura | `sonar.cs.cobertura.reportsPaths` |
| dotCover (JetBrains) | — | `sonar.cs.dotcover.reportsPaths` |

VB.NET ke liye `sonar.vbnet.*`. JavaScript / TypeScript ke liye LCOV: `sonar.javascript.lcov.reportPaths`.

Coverage metrics: **line coverage**, **condition (branch) coverage**, aur SonarQube ka combined **coverage** — new code pe Sonar way gate 80% maangta hai.

## 2. Why do we need it?

- "Tests hain" ≠ "tests important code ko chhoote hain". EMS ka salary calculation 0% covered ho sakta hai jabki 200 tests pass.
- Sonar way gate coverage report ke bina new code coverage **0%** dikhayega → gate fail.
- Coverage path / order galat → "0% coverage" sabse common SonarQube support question.

## 3. What problem does it solve?

1. **Untested code visibility** → line by line, SonarQube code viewer mein red / green.
2. **PR discipline** → naye code ke saath tests.
3. **Risk focus** → complex + uncovered code = sabse risky.
4. **Trend** → coverage badh raha hai ya gir raha.

## 4. Simple Hinglish explanation

**Order sabse zaroori (docs):** begin → build → **test (coverage file banti hai)** → end. `end` coverage file padhta hai; agar test step end ke baad ho to file milegi hi nahi.

**Option A — dotnet-coverage (recommended simple):**

```bash
dotnet tool install --global dotnet-coverage
dotnet sonarscanner begin /k:"ems-api" /d:sonar.token="$SONAR_TOKEN" /d:sonar.cs.vscoveragexml.reportsPaths=coverage.xml
dotnet build --no-incremental
dotnet-coverage collect "dotnet test --no-build" -f xml -o "coverage.xml"
dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
```

**Option B — Coverlet collector (har test project mein `coverlet.collector` NuGet):**

```bash
dotnet test --no-build --collect:"XPlat Code Coverage" -- DataCollectionRunSettings.DataCollectors.DataCollector.Configuration.Format=opencover
# reports: tests/*/TestResults/<guid>/coverage.opencover.xml
/d:sonar.cs.opencover.reportsPaths="**/TestResults/**/coverage.opencover.xml"
```

**Line vs branch coverage:** `if (a && b)` wali line chal gayi (line covered) lekin `b` false wala case kabhi test nahi hua (branch uncovered). Condition coverage asli gaps dikhata hai.

## 5. Normal-life example

```analogy
Security guard ka patrol route                     → Tests
Building ke kaunse corridors patrol mein aaye       → Line coverage
Har darwaza dono taraf (khula / band) check hua?    → Branch coverage
Patrol log book (kahan gaye)                        → Coverage report file (XML / LCOV)
Manager log book padh ke map pe red / green         → SonarQube coverage import
```

Farak: guard corridor mein ghooma (line covered) iska matlab ye nahi ki usne har darwaza check kiya (assertion / branch) — coverage "chala" batata hai, "sahi check hua" nahi.

## 6. Software development example

Coverage concept ko is workspace mein asli chalane ke liye (yahan .NET SDK download blocked tha) EMS ke JS frontend ka chhota module + Node.js ka built-in test runner. Module (`web-sample/src/leave.js`):

```javascript
export function leaveBalance(entitled, taken, carryForward = 0) {
  if (entitled < 0 || taken < 0) {
    throw new Error("negative values not allowed");
  }
  const balance = entitled + Math.min(carryForward, 10) - taken;
  return balance < 0 ? 0 : balance;
}

export function leaveType(days) {
  if (days <= 1) return "casual";
  if (days <= 5) return "short";
  return "long";
}
```

Tests sirf do (`test/leave.test.js`):

```javascript
test("balance with carry forward cap", () => {
  assert.equal(leaveBalance(20, 5, 15), 25);
});
test("short leave", () => {
  assert.equal(leaveType(3), "short");
});
```

Negative values ka error path, "balance < 0" wala branch, aur "long" leave kabhi test nahi hue.

## 7. Architecture diagram

```mermaid
flowchart LR
    B["dotnet sonarscanner begin (reportsPaths set)"] --> BU["dotnet build --no-incremental"]
    BU --> T["dotnet-coverage collect 'dotnet test' → coverage.xml"]
    T --> E["dotnet sonarscanner end"]
    E -->|"issues + coverage.xml"| SQ["SonarQube"]
    SQ --> V["Code viewer: green / red lines"]
    SQ --> G["Gate: new code coverage ≥ 80%?"]
    JS["Node / Jest / Vitest → lcov.info"] -->|"sonar.javascript.lcov.reportPaths"| SQ
```

SonarQube sirf file import karta hai; coverage banana CI ka kaam hai, aur end se pehle.

## 8. Step-by-step working process

1. Coverage tool choose (dotnet-coverage ya coverlet) — team mein ek.
2. Local pe coverage file banao aur kholo (XML / HTML report) — path note karo.
3. `begin` mein sahi property + path (wildcards allowed).
4. Order: begin → build → test+coverage → end.
5. End ke logs mein "Coverage report ... found / parsed" jaisi line dhoondho.
6. Dashboard → Coverage → new code % aur uncovered lines.
7. Test projects ko coverage se bahar (automatic detection; naam se na ho to `SonarQubeTestProject`).

**Coverage files kahan milti hain (debug ke liye):**

- dotnet-coverage: jahan `-o` diya (`coverage.xml`, repo root).
- Coverlet collector: har test project ke `TestResults/<random-guid>/coverage.opencover.xml` — isliye property mein wildcard (`**/TestResults/**/coverage.opencover.xml`).
- Node / Vitest / Jest: `lcov.info` ya `coverage/lcov.info`.

CI mein `end` se pehle ek debug step `find . -name "coverage*.xml" -o -name "lcov.info"` chala lo — 0% coverage ke 80% cases yahin solve ho jaate hain. Windows agent pe yahi kaam `Get-ChildItem -Recurse -Filter coverage*.xml` se.

**Kaunse tests gine:** gate ke liye aksar sirf unit tests (fast, deterministic). Integration tests (SQL Server / DB2 containers) ka coverage useful hai lekin slow aur flaky ho sakta hai — unhe nightly job mein rakho aur merge karke report karo, PR gate unke bharose mat rakho.

## 9. Installation and configuration

- `dotnet-coverage`: Microsoft ka free global tool; cross-platform.
- Coverlet: open source; `coverlet.collector` package (VSTest data collector) ya `coverlet.console` tool.
- Visual Studio Enterprise ki built-in coverage tools paid edition mein; CI ke liye dotnet-coverage / coverlet free hain.
- Report dekhne ke liye local HTML: ReportGenerator (free, `dotnet tool install -g dotnet-reportgenerator-globaltool`).
- Node.js: `node --test --experimental-test-coverage` (Node 22 built-in), Jest / Vitest ke apne providers.

## 10. Practical commands and code

Node built-in runner se coverage table aur LCOV file:

```terminal
$ node --test --experimental-test-coverage --test-coverage-include='src/leave.js' test/*.test.js 2>&1 | grep -E "^# (pass|fail)|leave.js|all files|file  "
$ node --test --experimental-test-coverage --test-coverage-include='src/leave.js' --test-reporter=lcov --test-reporter-destination=lcov.info test/*.test.js; grep -E "^(SF|LF|LH|BRF|BRH|DA:[0-9]+,0)" lcov.info
```

`sonar-project.properties` (JS frontend, `web-sample/`):

```ini
sonar.projectKey=ems-web
sonar.sources=src
sonar.tests=test
sonar.javascript.lcov.reportPaths=lcov.info
```

## 11. Expected output

```terminal
#! recorded: Node.js 22.23.5 built-in test runner on web-sample (course workspace, Ubuntu 24.04), 12 Dec 2026
$ node --test --experimental-test-coverage --test-coverage-include='src/leave.js' test/*.test.js 2>&1 | grep -E "^# (pass|fail)|leave.js|all files|file  "
# pass 2
# fail 0
# file      | line % | branch % | funcs % | uncovered lines
#  leave.js |  78.57 |    42.86 |  100.00 | 4-5 13
# all files |  78.57 |    42.86 |  100.00 | 
$ node --test --experimental-test-coverage --test-coverage-include='src/leave.js' --test-reporter=lcov --test-reporter-destination=lcov.info test/*.test.js; grep -E "^(SF|LF|LH|BRF|BRH|DA:[0-9]+,0)" lcov.info
SF:src/leave.js
BRF:7
BRH:3
DA:4,0
DA:5,0
DA:13,0
LH:11
LF:14
```

LCOV padhna: `LF:14 / LH:11` = 14 lines mein 11 hit (78.57%); `BRF:7 / BRH:3` = 7 branches mein sirf 3 (42.86%); `DA:4,0` = line 4 kabhi nahi chali (error throw), line 13 = "long" return. **Line coverage 79% achha lagta hai, branch coverage 43% asli kahani batata hai.** Ye `lcov.info` SonarQube JS analysis seedha import karta.

.NET pe `dotnet sonarscanner end` ke log mein (SIMULATED):

```terminal
$ dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
...
INFO: Sensor C# Tests Coverage Report Import
INFO: Parsing the Visual Studio coverage XML report /src/ems/coverage.xml
INFO: Sensor C# Tests Coverage Report Import (done)
```

## 12. Common errors and solutions

```callout-mistake
Galti: Dashboard pe coverage 0.0% jabki tests chal rahe hain
Kyun: Coverage file `end` ke baad bani, path / property galat, ya format aur property mismatch (opencover file ko vscoveragexml property).
Solution: Order check, file `ls` karke path confirm, format ke hisaab se property.
```

```callout-mistake
Galti: `dotnet test` ne build dobara kiya aur coverage mein analysis files mix
Kyun: `--no-build` nahi diya.
Solution: Build ek baar (begin ke baad), test `--no-build` ke saath.
```

```callout-mistake
Galti: 100% line coverage ka target, tests mein assertions hi nahi
Kyun: Coverage execution naapta hai, correctness nahi.
Solution: Meaningful assertions, branch coverage dekho, mutation testing (Stryker.NET) advanced teams ke liye.
```

```callout-mistake
Galti: Test project ka coverage bhi gine — coverage 95% dikhta hai
Kyun: Test project production code ke saath analyse hua (naam pattern match nahi hua).
Solution: Test projects ka naam `*.Tests` rakho ya `<SonarQubeTestProject>true</SonarQubeTestProject>`; dashboard pe "Tests" count check karo.
```

## 13. Industry-level usage

- New code coverage 80% gate common; overall coverage legacy mein trend metric.
- Coverage + complexity mila ke "risky hotspots" (high complexity, low coverage).
- Integration tests ka coverage alag report / merge (dotnet-coverage merge) — ya sirf unit tests coverage gate mein.
- Coverage report artifacts CI mein 7 din, HTML reports reviewers ke liye.

## 14. Best practices

- Ek coverage tool, team-wide.
- begin → build → test(coverage) → end order, scripts mein fixed.
- Test projects coverage se bahar.
- Boilerplate (Program.cs, DTOs, migrations) coverage exclusions mein.
- Branch / condition coverage pe dhyan.
- Coverage drop pe PR discussion, blame nahi.

## 15. Beginner interview questions

### Q1. SonarQube coverage khud naapta hai?
Nahi, CI ke coverage tool ki report import karta hai.

### Q2. Coverlet OpenCover report ke liye kaunsi property?
`sonar.cs.opencover.reportsPaths`.

### Q3. Coverage report kab banni chahiye?
begin aur build ke baad, end se pehle.

### Q4. Line aur branch coverage mein farak?
Line = kaunsi lines chali; branch = har condition ke dono raaste test hue ya nahi.

## 16. Advanced interview questions

### Q1. Unit aur integration tests ka coverage kaise combine karoge?
Dono runs mein coverage collect, `dotnet-coverage merge` se ek report, ya Sonar property mein multiple paths (comma-separated / wildcard). Decide karo gate kis pe — aksar unit coverage stable aur fast hai.

### Q2. High coverage ke baad bhi bugs kyun?
Coverage assertions ki quality, edge cases, integration behaviour, concurrency nahi naapta. Mutation testing (Stryker.NET) tests ki "pakadne ki taaqat" naapta hai.

### Q3. Monorepo mein .NET aur React ka coverage alag projects mein kyun rakhte hain?
Alag toolchains / formats (XML vs LCOV), alag ownership aur gates; ek Sonar project mein mix karne se metrics confusing aur gates ek team ki wajah se doosri team ka PR block.

## 17. Hands-on assignment

- [ ] EMS pe dotnet-coverage ke saath local analysis, coverage dashboard pe dekho
- [ ] Coverlet OpenCover alternative try karo, property badal ke
- [ ] `leave.js` ke missing branches ke tests likh ke branch coverage 100% karo
- [ ] ReportGenerator se HTML report banao
- [ ] Coverage exclusions mein sirf boilerplate rakho

## 18. Revision notes

- SonarQube coverage import karta hai, banata nahi
- .NET: dotnet-coverage (vscoveragexml / cobertura), Coverlet (opencover / cobertura), dotCover
- JS: `sonar.javascript.lcov.reportPaths`
- Order: begin → build → test+coverage → end
- LCOV: LF/LH lines, BRF/BRH branches, DA:line,0 = uncovered
- Recorded: line 78.57% vs branch 42.86% — branch coverage asli gaps
