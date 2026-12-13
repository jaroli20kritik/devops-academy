---
slug: unit-testing
title: Unit Testing — xUnit aur Test Explorer
module: visual-studio
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [create-web-api]
projectStep: 5
officialDocs:
  - https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-csharp-with-xunit
  - https://learn.microsoft.com/en-us/visualstudio/test/run-unit-tests-with-test-explorer
  - https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-code-coverage
  - https://xunit.net/
lastVerified: 2026-12-10
---

## 1. What is it?

**Unit test** chhota automated code hai jo aapke code ke ek chhote hisse (ek method, ek class) ko isolation mein check karta hai: "is input pe ye output aana chahiye". .NET mein teen popular frameworks hain — **xUnit**, **NUnit**, **MSTest** — sab free aur open source. EMS project mein hum xUnit use karenge (ASP.NET Core ke apne repos aur bahut saari teams ka common choice).

Visual Studio ka **Test Explorer** (Test → Test Explorer, ya `Ctrl+E, T`) saare tests discover karta hai, chalata hai, pass/fail dikhata hai, aur failed test ko debug karne deta hai. Command line pe yahi kaam `dotnet test` karta hai — jo CI pipeline (GitHub Actions module) mein chalega.

## 2. Why do we need it?

DevOps ka core idea hai **frequently aur confidently deploy karna**. Confidence aata hai automated checks se:

- Har push pe CI tests chalayegi; test fail → merge/deploy ruk jayega.
- Refactoring (code saaf karna) bina darr ke — tests batayenge kuch toota ya nahi.
- Bug fix ke saath test likho → wahi bug dobara nahi aayega (regression).
- SonarQube module mein **code coverage** (kitna code tests se chala) quality gate ka hissa banega.

Manual testing har release pe repeat karna slow aur error-prone hai; automated tests seconds mein chalte hain.

## 3. What problem does it solve?

1. **Regression bugs** — naya feature purana feature tod de aur pata production mein chale.
2. **Fear of change** — legacy code ko koi chhoota nahi kyunki "kuch toot jayega".
3. **Late feedback** — QA ke paas jaake pata chalna ki salary calculation galat hai; unit test seconds mein bata deta.
4. **Living documentation** — test padh ke samajh aata hai ki method se kya expected hai.

## 4. Simple Hinglish explanation

Har unit test ka structure **AAA** hai:

- **Arrange** — setup: objects banao, input taiyar karo.
- **Act** — jis method ko test karna hai use call karo.
- **Assert** — result check karo: expected = actual?

xUnit mein:

- `[Fact]` — ek fixed test case.
- `[Theory]` + `[InlineData(...)]` — same test alag-alag inputs ke saath (data-driven).
- Har test ke liye test class ka **naya instance** banta hai — tests ek doosre ko affect nahi karte (isolation).

**Unit vs integration test:**

| | Unit test | Integration test |
| --- | --- | --- |
| Scope | Ek class / method | Kai components ek saath (API + DB) |
| Dependencies | Fake / in-memory | Real ya near-real (SQLite, test container) |
| Speed | Milliseconds | Seconds |
| Kitne | Bahut saare | Kam, important flows |

Dependencies (database, email, time) ko unit test mein **fake** karte hain — interface ke through (`IEmployeeRepository`), taaki test sirf business logic check kare. Fakes haath se likh sakte ho ya library (jaise Moq, NSubstitute) se — dono ke licence aur maintenance status project mein add karne se pehle check karo.

## 5. Normal-life example

```analogy
Normal life                                       → Unit testing
Car factory mein har part ki alag testing         → Har class/method ka unit test
Brake ko test bench pe check karna (car bina)     → Dependencies fake karke isolation mein test
Poori car ki test drive                           → Integration / end-to-end test
Checklist: "brake dabao → 2 sec mein ruke"        → Arrange / Act / Assert
Har naye batch pe same checklist                  → CI mein har push pe tests
```

Farak: factory mein part test ho ke ship ho jata hai; software mein code roz badalta hai, isliye tests bhi roz chalte hain aur unhe code ke saath maintain karna padta hai.

## 6. Software development example

EMS mein ek business rule: **annual bonus** — performance rating ke hisaab se salary ka percentage, aur rating 1–5 ke bahar ho to error.

`Ems.Domain/BonusCalculator.cs`:

```csharp
namespace Ems.Domain;

public static class BonusCalculator
{
    public static decimal Calculate(decimal annualSalary, int rating)
    {
        if (annualSalary < 0) throw new ArgumentOutOfRangeException(nameof(annualSalary));
        var percent = rating switch
        {
            5 => 0.20m,
            4 => 0.12m,
            3 => 0.05m,
            1 or 2 => 0m,
            _ => throw new ArgumentOutOfRangeException(nameof(rating), "Rating 1-5 honi chahiye")
        };
        return Math.Round(annualSalary * percent, 2);
    }
}
```

`tests/Ems.UnitTests/BonusCalculatorTests.cs`:

```csharp
using Ems.Domain;

namespace Ems.UnitTests;

public class BonusCalculatorTests
{
    [Theory]
    [InlineData(1_000_000, 5, 200_000)]
    [InlineData(1_000_000, 4, 120_000)]
    [InlineData(1_000_000, 3, 50_000)]
    [InlineData(1_000_000, 2, 0)]
    public void Calculate_returns_expected_bonus(int salary, int rating, int expected)
    {
        // Act
        var bonus = BonusCalculator.Calculate(salary, rating);

        // Assert
        Assert.Equal((decimal)expected, bonus);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public void Calculate_throws_for_invalid_rating(int rating)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => BonusCalculator.Calculate(500_000, rating));
    }
}
```

(Note: C# attributes mein `decimal` constant nahi de sakte, isliye `[InlineData]` mein `int` values hain aur assert se pehle `(decimal)` cast. Paise wale fractional cases ke liye `[MemberData]` ya `TheoryData<decimal, int, decimal>` use karo.)

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Solution["EMS.slnx"]
        D["Ems.Domain<br/>BonusCalculator"]
        A["Ems.Api"]
        UT["Ems.UnitTests (xUnit)<br/>ProjectReference → Ems.Domain"]
        IT["Ems.IntegrationTests<br/>WebApplicationFactory"]
    end
    UT --> D
    IT --> A
    TE["VS Test Explorer"] --> UT
    TE --> IT
    CLI["dotnet test (local / CI)"] --> UT
    CLI --> IT
    CLI --> R["Results (.trx) + coverage (cobertura XML)"]
    R --> GA["GitHub Actions / SonarQube (aage ke modules)"]
```

Test projects production projects ko reference karte hain (ulta nahi). Test Explorer aur `dotnet test` dono same tests chalate hain; CI mein results aur coverage files aage SonarQube tak jaati hain.

## 8. Step-by-step working process

1. Solution Explorer → Solution pe right-click → **Add → New Project → "xUnit Test Project"** → naam `Ems.UnitTests`, folder `tests/`.
2. `Ems.UnitTests` → Add → **Project Reference** → `Ems.Domain`.
3. Test class likho (upar wala code).
4. **Build** — Test Explorer tests discover karta hai (test project build hone ke baad hi dikhte hain).
5. Test Explorer mein **Run All** (`Ctrl+R, A`) → green tick / red cross.
6. Failed test pe click → error message, stack trace, "Debug" option.
7. Code fix → dobara run → sab green → commit.

## 9. Installation and configuration

- Visual Studio Installer mein **ASP.NET and web development** workload ke saath test tools aate hain; test project templates .NET SDK ke saath.
- CLI se test project:

```powershell
dotnet new xunit -n Ems.UnitTests -o tests/Ems.UnitTests
dotnet sln add tests/Ems.UnitTests
dotnet add tests/Ems.UnitTests reference src/Ems.Domain
```

- Template ke packages (test SDK, xunit, xunit runner, coverlet.collector) apne aap aate hain; exact package names aur versions SDK version ke hisaab se badal sakte hain — generated `.csproj` dekho. CPM use kar rahe ho to versions `Directory.Packages.props` mein move karo.
- **Test Explorer settings:** gear icon → "Run Tests After Build" option (chhote projects ke liye useful).
- **Live Unit Testing** (code type karte hi tests chalana) Visual Studio Enterprise feature hai — paid edition. Community mein Test Explorer + "Run Tests After Build" kaafi hai.

## 10. Practical commands and code

```terminal
$ dotnet test
$ dotnet test --filter "FullyQualifiedName~BonusCalculator"
$ dotnet test --logger "trx;LogFileName=test-results.trx"
$ dotnet test --collect:"XPlat Code Coverage"
```

```code-explain
dotnet test --collect:"XPlat Code Coverage"
1. dotnet test     → solution/projects build karke saare tests chalao
2. --collect:...   → coverlet data collector se code coverage collect karo
3. Output          → TestResults/<guid>/coverage.cobertura.xml (CI aur SonarQube padh sakte hain)
```

`--filter` se sirf matching tests chalte hain — bade solutions mein fast feedback ke liye. Visual Studio mein **Test → Analyze Code Coverage for All Tests** se coverage results window mein dekhte ho (Visual Studio Docs ke hisaab se ye feature edition pe depend karta tha; apne version ke docs check karo).

## 11. Expected output

`dotnet test` (kuch aisa — format SDK version ke hisaab se thoda alag hoga):

```text
Restore complete
  Ems.Domain succeeded
  Ems.UnitTests succeeded

Test summary: total: 6, failed: 0, succeeded: 6, skipped: 0
Build succeeded
```

Test Explorer mein `BonusCalculatorTests` ke neeche `Calculate_returns_expected_bonus` ke 4 data rows aur `Calculate_throws_for_invalid_rating` ke 2 — sab green.

Agar `rating 5` ka percent galti se `0.02m` likh do, to:

```text
Assert.Equal() Failure: Values differ
Expected: 200000
Actual:   20000
```

Ye tests is course mein run karke verify nahi kiye gaye; apne machine pe chala ke output compare karo.

## 12. Common errors and solutions

```callout-mistake
Problem: Test Explorer mein tests dikh hi nahi rahe
Kyun: Test project build nahi hua, ya test SDK / adapter package missing.
Solution: Solution build karo; Output window → "Tests" pane mein discovery errors dekho; template wale packages check karo.
```

```callout-mistake
Galti: Tests ek doosre pe depend karte hain (shared static state, order pe dependency)
Kyun: Ek test ka data doosre ko affect karta hai; parallel run pe random failures ("flaky tests").
Solution: Har test apna data khud banaye; static mutable state avoid karo.
```

```callout-mistake
Galti: Unit test mein real database / real email / DateTime.Now
Kyun: Slow, flaky, aur environment pe depend.
Solution: Interface ke through dependency inject karo, test mein fake do (TimeProvider .NET 8+ mein time ke liye).
```

```callout-mistake
Galti: 100% coverage ko goal banana
Kyun: Coverage batata hai code chala, ye nahi ki sahi assert hua.
Solution: Important business logic aur edge cases pe focus; meaningful asserts.
```

## 13. Industry-level usage

- Test pyramid: bahut saare unit tests, kam integration tests, bahut kam end-to-end UI tests.
- CI mein tests required check — fail hone pe pull request merge nahi hota (branch protection, GitHub module).
- Coverage report SonarQube mein; quality gate "new code coverage ≥ X%" jaisa rule.
- Integration tests `WebApplicationFactory` (Microsoft.AspNetCore.Mvc.Testing) ke saath — API ko in-memory host karke HTTP calls.
- Flaky tests track karke fix karna — warna team tests pe bharosa kho deti hai.

## 14. Best practices

- Naming: `Method_Scenario_ExpectedResult` ya readable sentence-style naam.
- Ek test, ek behaviour; AAA structure.
- Fast aur deterministic — no sleep, no real network.
- Bug fix ke saath pehle failing test, phir fix.
- Test projects `tests/` folder mein, production code `src/` mein.
- `dotnet test` CI mein wahi command jo local pe — "mere machine pe pass" problem kam.

## 15. Beginner interview questions

### Q1. Unit test kya hai?
Code ke chhote unit (method/class) ko isolation mein automatically check karne wala test.

### Q2. AAA pattern kya hai?
Arrange (setup), Act (method call), Assert (result check).

### Q3. xUnit mein [Fact] aur [Theory] ka farak?
Fact ek fixed test case; Theory parameterized test jo [InlineData]/[MemberData] ke har data set ke liye chalta hai.

### Q4. Visual Studio mein tests kahan chalate hain?
Test Explorer (Ctrl+E, T) — Run All, failed tests debug; CLI pe `dotnet test`.

## 16. Advanced interview questions

### Q1. Unit aur integration tests mein farak, aur dono kab?
Unit: ek component, fakes, milliseconds — business logic. Integration: kai components real-ish dependencies ke saath (API + DB) — wiring, configuration, queries. Pyramid: zyada unit, kam integration.

### Q2. Flaky test kya hota hai aur kaise handle karoge?
Kabhi pass kabhi fail bina code change ke — shared state, time, network, ordering, race conditions. Root cause fix (isolation, fakes, TimeProvider); temporary quarantine with tracking, ignore permanently nahi.

### Q3. Code coverage 90% hai phir bhi production bug — kaise possible?
Coverage sirf execution measure karta hai; asserts weak ho sakte hain, edge cases/data combinations miss, integration issues (config, DB) unit tests cover nahi karte.

### Q4. Time-dependent logic (jaise "probation 6 mahine") ko test kaise karoge?
DateTime.Now direct use nahi; TimeProvider (ya IClock) inject karo aur test mein fake time do (Microsoft.Extensions.TimeProvider.Testing ka FakeTimeProvider ek option).

## 17. Hands-on assignment

- [ ] `Ems.UnitTests` xUnit project banao aur `Ems.Domain` reference karo
- [ ] `BonusCalculator` aur uske tests likho; Test Explorer mein sab green karo
- [ ] Ek test jaan-boojh ke fail karo, Test Explorer se debug karke reason dekho
- [ ] `dotnet test --collect:"XPlat Code Coverage"` chalao aur coverage XML file dhundo
- [ ] Negative salary ka test khud likho
- [ ] Bonus: `Ems.IntegrationTests` mein `WebApplicationFactory` se `GET /api/employees` ka 200 test

## 18. Revision notes

- Unit test = isolation mein chhota automated check; AAA pattern
- xUnit: [Fact], [Theory] + [InlineData]/[MemberData]; har test naya class instance
- Test Explorer: Ctrl+E, T; Run All Ctrl+R, A; failed test debug
- CLI: `dotnet test`, `--filter`, `--logger trx`, `--collect:"XPlat Code Coverage"`
- Live Unit Testing = Enterprise (paid)
- Fakes via interfaces; TimeProvider for time
- Coverage ≠ quality; meaningful asserts
- CI (GitHub Actions) aur SonarQube isi test output ko use karenge — EMS Step 5
