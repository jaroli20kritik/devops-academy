---
slug: build-and-test-dotnet
title: EMS ka .NET CI — restore, build, unit + integration tests
module: github-actions
difficulty: beginner
order: 1
estimatedMinutes: 55
prerequisites: [first-workflow, unit-testing]
projectStep: 8
officialDocs:
  - https://docs.github.com/en/actions/tutorials/build-and-test-code/net
  - https://github.com/actions/setup-dotnet
  - https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-test
  - https://learn.microsoft.com/en-us/nuget/consume-packages/package-references-in-project-files#locking-dependencies
  - https://docs.github.com/en/actions/tutorials/use-containerized-services/use-docker-service-containers
lastVerified: 2026-12-11
---

## 1. What is it?

**EMS project step 8**: har push aur Pull Request pe EMS solution ko GitHub runner pe **restore → build → unit tests → integration tests** se guzaarna, aur test results ko artifact ke roop mein save karna.

File: `samples/ems-github-actions/.github/workflows/ci.yml`. Do jobs:

| Job | Kya karti hai | Kab |
| --- | --- | --- |
| `build-test` | .NET 10 SDK setup, locked restore, Release build, unit tests, TRX results upload, main pe `dotnet publish` package | Har push / PR |
| `integration-test` | SQL Server **service container** ke saath `Ems.IntegrationTests` | `build-test` pass hone ke baad |

Ye workflow `actionlint` se validate kiya gaya hai; is course workspace mein .NET SDK download blocked hai, isliye niche ke run logs **simulated** hain — apni repo pe pehla run zaroor dekhna.

## 2. Why do we need it?

- EMS mein Domain, Infrastructure, Api, Web aur tests ke kai projects hain — kisi ek project ka change doosre ko tod sakta hai. CI har PR pe poora solution build karta hai.
- Visual Studio module mein unit tests likhe the; CI ke bina woh tabhi chalte hain jab developer ko yaad aaye.
- SQL Server / DB2 wale repository code ke bugs sirf asli database ke saath dikhte hain — integration tests ke liye CI mein ek temporary SQL Server chahiye.
- NuGet package versions "mere machine pe alag the" wali problem lock file se khatam.

## 3. What problem does it solve?

1. **Broken main** → PR merge se pehle build + tests green hone chahiye (required check, agle chapter mein).
2. **SDK mismatch** → `global.json` + `setup-dotnet` se har jagah same .NET 10 SDK.
3. **Dependency drift** → `packages.lock.json` + `--locked-mode`: lock file se alag package aaya to restore fail.
4. **Test visibility** → TRX files artifact mein; fail hone pe bhi upload.
5. **Real DB testing** → service container har run mein naya, saaf SQL Server.

## 4. Simple Hinglish explanation

Pipeline ke stages ko aise samjho:

- **Checkout** — code runner pe laao.
- **setup-dotnet** — `global.json` padh ke wahi SDK install / select karo. `cache: true` se NuGet packages ka cache (lock files ke hash pe).
- **Restore** — `dotnet restore Ems.slnx --locked-mode`. Lock file enable karne ke liye projects mein `RestorePackagesWithLockFile=true` (Directory.Build.props mein ek baar).
- **Build** — `-c Release --no-restore` (restore dobara nahi).
- **Test** — `dotnet test ... --no-build --logger trx`. Koi test fail → exit code non-zero → step fail → job fail → PR pe red cross.
- **Publish** — sirf main push pe `dotnet publish` output artifact (deploy ke kaam aa sakta hai).

**Service container** = job ke saath GitHub ek Docker container (yahan SQL Server 2022) start karta hai. Job runner pe directly chal rahi ho to container `localhost:<mapped port>` pe milta hai. Health check pass hone tak steps shuru nahi hote.

**DB2 note:** IBM ka DB2 container (`icr.io/db2_community/db2`) privileged mode maangta hai aur start hone mein kai minute leta hai — CI mein aksar DB2 integration tests ko alag nightly job ya self-hosted runner pe rakha jaata hai. IBM ki Db2 Community Edition free hai lekin license terms apply hote hain.

## 5. Normal-life example

```analogy
Car factory ki quality line                          → .NET CI
Parts store se same batch ke parts lena               → locked NuGet restore
Assembly                                              → dotnet build
Har part ka chhota test (brake, light)                → unit tests
Test track pe poori car chalana                       → integration test (SQL Server container)
Inspection report file mein rakhna                    → TRX results artifact
Line pe ek bhi test fail → car bahar nahi jaati       → PR pe red check, merge block
```

Farak: factory mein test track permanent hai; CI mein SQL Server container har run ke liye banta hai aur run ke baad hata diya jaata hai — koi purana data nahi bachta.

## 6. Software development example

Lock files enable karo (`Directory.Build.props`, repo root):

```xml
<Project>
  <PropertyGroup>
    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

`global.json`:

```json
{ "sdk": { "version": "10.0.100", "rollForward": "latestFeature" } }
```

Workflow ka main hissa (`ci.yml`):

```yaml
      - name: Setup .NET (global.json se version)
        uses: actions/setup-dotnet@v6
        with:
          global-json-file: global.json
          cache: true
          cache-dependency-path: "**/packages.lock.json"

      - name: Restore
        run: dotnet restore Ems.slnx --locked-mode

      - name: Build
        run: dotnet build Ems.slnx -c Release --no-restore

      - name: Unit tests
        run: >
          dotnet test tests/Ems.UnitTests -c Release --no-build
          --logger "trx;LogFileName=unit.trx"
          --results-directory TestResults
```

Integration job ka service container:

```yaml
    services:
      sql:
        image: mcr.microsoft.com/mssql/server:2022-latest
        env:
          ACCEPT_EULA: "Y"
          MSSQL_SA_PASSWORD: ${{ secrets.CI_SQL_SA_PASSWORD }}
        ports:
          - 1433:1433
```

Test project connection string `ConnectionStrings__Default` environment variable se padhta hai (ASP.NET Core configuration mein `__` = `:`).

## 7. Architecture diagram

```mermaid
flowchart LR
    PR["push / pull_request"] --> BT["job: build-test"]
    subgraph BT_steps["build-test (ubuntu-latest)"]
      C["checkout"] --> SD["setup-dotnet (global.json, NuGet cache)"] --> R["restore --locked-mode"] --> B["build Release"] --> UT["unit tests → TRX"] --> UP["upload test-results"]
    end
    BT --> IT["job: integration-test"]
    subgraph IT_box["integration-test"]
      SQL[("service: SQL Server 2022 :1433")]
      T2["dotnet test Ems.IntegrationTests"] --> SQL
    end
    UT -->|fail| X["PR red check"]
    IT -->|pass| OK["PR green check"]
```

Unit tests pehle (fast, sasti); integration tests sirf tab jab unit tests pass hon — `needs: build-test`.

## 8. Step-by-step working process

```visual-steps
1. EMS repo mein `Directory.Build.props` mein `RestorePackagesWithLockFile` true karo, local `dotnet restore` chalao — har project mein `packages.lock.json` banegi; inhe commit karo
2. Repo root mein `global.json` (SDK 10.0.100, rollForward latestFeature) commit karo
3. `samples/ems-github-actions/.github/workflows/ci.yml` ko apni repo ke `.github/workflows/` mein copy karo; paths (`Ems.slnx`, `tests/Ems.UnitTests`) apne structure se milao
4. Repo → Settings → Secrets and variables → Actions → New repository secret: `CI_SQL_SA_PASSWORD` (strong, sirf CI ke liye, production se koi lena-dena nahi)
5. Feature branch pe push karo, PR kholo — Checks tab mein "build + test (.NET 10)" aur integration job dekho
6. Ek unit test jaan-boojh ke fail karo, push karo, red check aur TRX artifact download karke dekho
7. Test theek karo, green hone ke baad merge
```

## 9. Installation and configuration

- **Runner:** `ubuntu-latest` (Ubuntu 26.04 image, Nov 2026 image readme ke hisaab se .NET SDK 8, 9, 10 aur 11 preinstalled). Phir bhi `setup-dotnet` + `global.json` use karo — image update hone pe build change na ho.
- **Action versions (Dec 2026 latest majors):** `actions/checkout@v7`, `actions/setup-dotnet@v6`, `actions/upload-artifact@v7`. Teeno Node 24 pe chalte hain; self-hosted runners ko v2.327.1+ chahiye.
- **Secrets:** `CI_SQL_SA_PASSWORD` repo secret. Dhyan do: **fork se aaye PRs ko secrets nahi milte** — open-source repo mein integration job forks pe skip / fail hogi.
- **Cost:** public repo free; private repo mein ye do jobs mil ke roughly 4–8 Linux minutes per run (repo size pe depend) — plan ka included compute isi se kharch hota hai.

## 10. Practical commands and code

CI jaise hi commands local chalao (CI fail hone pe pehla debugging step):

```bash
dotnet restore Ems.slnx --locked-mode
dotnet build Ems.slnx -c Release --no-restore
dotnet test tests/Ems.UnitTests -c Release --no-build --logger "trx;LogFileName=unit.trx" --results-directory TestResults
```

Lock file update (jab jaan-boojh ke package badla ho):

```bash
dotnet add src/Ems.Api package Serilog.AspNetCore
dotnet restore --force-evaluate     # lock file regenerate
git add '**/packages.lock.json'
```

```terminal
$ dotnet test tests/Ems.UnitTests -c Release --no-build --logger "trx;LogFileName=unit.trx" --results-directory TestResults
```

## 11. Expected output

GitHub runner pe "Unit tests" step ka log aisa dikhta hai (SIMULATED — asli run is workspace mein nahi hua; numbers EMS ke example tests ke hain):

```terminal
$ dotnet test tests/Ems.UnitTests -c Release --no-build --logger "trx;LogFileName=unit.trx" --results-directory TestResults
Test run for /home/runner/work/ems/ems/tests/Ems.UnitTests/bin/Release/net10.0/Ems.UnitTests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.
Results File: /home/runner/work/ems/ems/TestResults/unit.trx

Passed!  - Failed:     0, Passed:    24, Skipped:     0, Total:    24, Duration: 1 s - Ems.UnitTests.dll (net10.0)
```

Fail hone pe (SIMULATED):

```terminal
$ dotnet test tests/Ems.UnitTests -c Release --no-build
  Failed Ems.UnitTests.SalaryCalculatorTests.Bonus_IsCapped_At20Percent [12 ms]
  Error Message:
   Assert.Equal() Failure: Values differ
Expected: 24000
Actual:   30000
Failed!  - Failed:     1, Passed:    23, Skipped:     0, Total:    24
Error: Process completed with exit code 1.
```

`Process completed with exit code 1` = runner ne step fail mark kiya; aage ke normal steps skip, `!cancelled()` wala upload chalega.

**Pipe ka jaal:** GitHub docs ke hisaab se Linux pe shell na likho to step `bash -e {0}` se chalta hai, aur `shell: bash` likho to `bash --noprofile --norc -eo pipefail {0}`. Farak asli bash pe (fail hone wale test ko ek chhoti function se imitate karke):

```terminal
#! recorded: bash 5.2 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ bash -e -c 'dotnet-test-fail() { echo "Failed: 1"; return 1; }; dotnet-test-fail | tail -1; echo "step PASS maana gaya"'; echo "exit: $?"
Failed: 1
step PASS maana gaya
exit: 0
$ bash --noprofile --norc -eo pipefail -c 'dotnet-test-fail() { echo "Failed: 1"; return 1; }; dotnet-test-fail | tail -1; echo "step PASS maana gaya"'; echo "exit: $?"
Failed: 1
exit: 1
```

Bina pipefail ke `dotnet test | tail` fail test ke baad bhi **green** ho jaata! Isliye EMS `ci.yml` mein top pe `defaults: run: shell: bash` likha hai.

## 12. Common errors and solutions

```callout-mistake
Error: NU1004 — lock file project dependencies se match nahi karti, isliye locked mode restore fail
Kyun: Kisi ne package add / update kiya lekin packages.lock.json commit nahi ki.
Solution: Local `dotnet restore --force-evaluate`, lock files commit karo.
```

```callout-mistake
Error: "A compatible .NET SDK was not found. Requested SDK version: 10.0.100"
Kyun: setup-dotnet nahi lagaya, ya global.json path galat (`global-json-file`).
Solution: `actions/setup-dotnet@v6` with `global-json-file: global.json` (monorepo mein `api/global.json`).
```

```callout-mistake
Galti: Integration tests local pe pass, CI pe "Login failed for user 'sa'" ya connection timeout
Kyun: Secret set nahi (fork PR), password policy weak (SQL Server complexity rule), ya container healthy hone se pehle connect.
Solution: Strong password secret, health-cmd options, fork PRs pe job skip (`if: github.event.pull_request.head.repo.fork == false`).
```

```callout-mistake
Galti: Tests case-sensitive file paths ki wajah se sirf Linux runner pe fail
Kyun: Windows file system case-insensitive, Linux nahi (`Templates/Report.html` vs `templates/report.html`).
Solution: Paths ka case sahi rakho; zarurat ho to matrix mein `windows-latest` bhi chalao (agla chapter).
```

## 13. Industry-level usage

- .NET teams CI mein `--locked-mode` aur `TreatWarningsAsErrors` dono lagati hain — "warning" wali tech debt jama nahi hoti.
- Unit tests har PR pe; slow integration / UI tests (Playwright) aksar parallel jobs ya nightly schedule pe.
- Test results ko PR comment / check annotations mein dikhane ke liye third-party actions (dorny/test-reporter jaise) common hain — permissions dhyan se do.
- Code coverage (`--collect:"XPlat Code Coverage"`) SonarQube module mein quality gate ke saath judega (EMS step 10).

## 14. Best practices

- `dotnet build` ke saath `--no-restore`, `dotnet test` ke saath `--no-build` — har cheez ek baar.
- Unit aur integration tests alag projects / jobs mein.
- CI database credentials kabhi production jaise nahi; throwaway container.
- Test results hamesha upload (`!cancelled()`), retention chhota (7 din).
- `timeout-minutes` lagao — atke tests runner minutes kha jaate hain.
- Pehle local wahi commands chalao jo CI chalata hai.

## 15. Beginner interview questions

### Q1. GitHub Actions mein .NET SDK ka version kaise fix karte ho?
`global.json` mein version aur `actions/setup-dotnet` mein `global-json-file: global.json`.

### Q2. `dotnet test` fail hone pe workflow ko kaise pata chalta hai?
Command non-zero exit code deti hai; runner step ko fail mark karta hai.

### Q3. `--no-build` kyun lagate hain?
Build pichle step mein ho chuka; dobara build time waste aur alag output ka risk.

### Q4. Service container kya hai?
Job ke saath GitHub dwara chalaya gaya Docker container (jaise SQL Server) jo tests ke liye temporary dependency deta hai.

## 16. Advanced interview questions

### Q1. NuGet lock file aur `--locked-mode` kya guarantee dete hain?
Transitive dependencies ke exact versions + content hash lock file mein; locked mode mein restore lock file se alag kuch resolve kare to fail — reproducible builds aur supply-chain surprises kam.

### Q2. Fork PRs pe integration tests (secrets wale) kaise handle karoge?
Fork PRs ko secrets nahi milte; job ko fork pe skip karo ya bina secret ke ephemeral password generate karo (container ke liye random password step mein bana ke dono jagah use). `pull_request_target` se secrets dena unsafe hai jab tak fork code nahi chalaya jaata.

### Q3. Container job (`container:`) aur runner pe job + service container mein networking ka farak?
Job runner pe ho to service `localhost:<published port>` pe. Job khud container mein ho to service ka naam (`sql`) hostname hota hai aur container port seedha milta hai, port publish ki zarurat nahi.

## 17. Hands-on assignment

- [ ] EMS repo mein lock files enable karke commit karo
- [ ] `ci.yml` ko apni repo pe chalao; pehle run ka total time note karo
- [ ] `CI_SQL_SA_PASSWORD` secret banao aur integration job green karo
- [ ] Ek test fail karke TRX artifact download karo aur Visual Studio Test Explorer mein kholo
- [ ] Lock file commit kiye bina package add karke `--locked-mode` error khud dekho
- [ ] `README.md` mein CI status badge lagao (Actions → workflow → "Create status badge")

## 18. Revision notes

- EMS step 8: `ci.yml` = restore → build → unit tests → TRX upload → (main) publish
- `setup-dotnet@v6` + `global-json-file` + `cache: true`
- Lock files: `RestorePackagesWithLockFile` + `--locked-mode`
- `--no-restore`, `--no-build`, `--logger trx`
- Upload with `if: ${{ !cancelled() }}`
- Integration: `services:` SQL Server 2022, health-cmd, secret password
- Fork PRs ko secrets nahi milte
- DB2 container heavy → nightly / self-hosted
