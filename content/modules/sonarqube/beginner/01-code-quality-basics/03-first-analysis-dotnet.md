---
slug: first-analysis-dotnet
title: Pehla .NET analysis — dotnet-sonarscanner begin, build, end
module: sonarqube
difficulty: beginner
order: 3
estimatedMinutes: 45
prerequisites: [sonarqube-editions-and-setup, solution-and-project-structure]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/scanners/dotnet/introduction
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/scanners/dotnet/installing
  - https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/scanners/dotnet/using
  - https://www.nuget.org/packages/dotnet-sonarscanner
  - https://community.sonarsource.com/t/sonarscanner-for-net-12-breaking-changes-to-know-before-you-upgrade/189881
lastVerified: 2026-12-12
---

## 1. What is it?

.NET projects ka analysis baaki languages se alag hai. C# ke rules **Roslyn analyzers** hain jo **compile ke saath** chalte hain, isliye SonarScanner for .NET build ke "aas-paas" chalta hai — teen steps mein:

```text
dotnet sonarscanner begin  →  dotnet build (+ tests)  →  dotnet sonarscanner end
```

- **begin**: server se quality profile (rules), settings laata hai; MSBuild ko batata hai ki build ke dauraan Sonar analyzers lagao. Files `.sonarqube/` folder mein.
- **build**: tumhara normal build — analyzers har project pe issues likhte hain.
- **end**: saari info (issues, metrics, coverage reports) pack karke server ko upload.

Tool: **`dotnet-sonarscanner`** (.NET global / local tool, NuGet pe), Dec 2026 latest **12.1.0**.

Is lesson ka analysis EMS solution (`Ems.slnx`) pe hai. Course workspace mein NuGet aur SonarQube server download blocked the, isliye is lesson ke scanner outputs **SIMULATED** hain — apni machine pe chala ke compare karna.

## 2. Why do we need it?

- `sonar-scanner` CLI (generic) C# code ko theek se analyse nahi karta — compile info chahiye. Isliye .NET ke liye alag scanner.
- Local analysis se CI setup se pehle samajh aata hai ki project kitna "saaf" hai.
- Steps ka order galat hua to zero issues / missing coverage jaise confusing results aate hain.

## 3. What problem does it solve?

1. **Accurate C# analysis** → semantic model (types, flows) Roslyn se.
2. **Multi-project solution** → har project ka analysis ek report mein.
3. **Test vs production code** → test projects automatically "test code" ke roop mein (coverage / issue rules alag).
4. **Multi-language** → solution ke andar ki JS / CSS / JSON / Dockerfile bhi (multi-language analysis default on).

## 4. Simple Hinglish explanation

**Install:**

```bash
dotnet tool install --global dotnet-sonarscanner --version 12.1.0
# ya repo mein local tool (version team ke liye fixed):
dotnet new tool-manifest
dotnet tool install dotnet-sonarscanner --version 12.1.0
```

**Version compatibility (v12 breaking changes):** v12 ko SonarQube Server 2025.1 LTA+ ya Community Build 25.1+ chahiye. `dotnet tool install` bina version ke chalaya to automatically v12 milega — purane server pe pipeline toot sakti hai. Isliye version pin karo.

**JRE:** scanner 7.0 se alag Java install karne ki zarurat nahi (docs) — scanner zarurat pe server se Java runtime le aata hai.

**Zaroori parameters (`begin` pe):**

- `/k:"ems-api"` — project key (server pe jo banaya)
- `/n:"EMS API"` — display name (optional)
- `/d:sonar.host.url=...` — server URL (Cloud: `https://sonarcloud.io` + `/o:<organization>`)
- `/d:sonar.token=...` — token (command line pe dikhega — CI mein env variable se do)

**`sonar-project.properties` .NET scanner use nahi karta** — settings command line ya SonarQube UI (project settings) se.

**Build ke rules:** `begin` aur `end` ke beech **ek hi** build, aur woh **full rebuild** ho (`--no-incremental`) — incremental build mein jo projects compile nahi hue unka analysis chhoot jaata hai.

## 5. Normal-life example

```analogy
Exam hall: invigilator pehle question paper + rules deta hai   → begin (rules download)
Students exam likhte hain                                     → dotnet build (analyzers chal rahe)
Invigilator answer sheets collect karke board bhejta hai      → end (report upload)
Board result banata hai                                       → Server Compute Engine
Purani answer sheet photocopy karke jama karna                → Incremental build (analysis adhoora)
```

Farak: exam mein ek galti se ek sawaal kat-ta hai; begin / end ke beech build skip hua to poore projects ka analysis gayab ho sakta hai, bina error ke.

## 6. Software development example

EMS solution root (jahan `Ems.slnx` hai) se, SonarQube local Docker pe:

```bash
export SONAR_TOKEN="<project analysis token>"   # PowerShell: $env:SONAR_TOKEN="..."

dotnet sonarscanner begin /k:"ems-api" /n:"EMS API" \
  /d:sonar.host.url="http://localhost:9000" \
  /d:sonar.token="$SONAR_TOKEN" \
  /d:sonar.exclusions="**/Migrations/**,**/wwwroot/lib/**"

dotnet build Ems.slnx -c Release --no-incremental

dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
```

Exclusions kyun: EF Core migrations generated code hain; `wwwroot/lib` mein third-party jQuery / Bootstrap — inke issues EMS team ke nahi.

Project ko analysis se bahar rakhna (jaise ek tools project):

```xml
<PropertyGroup>
  <SonarQubeExclude>true</SonarQubeExclude>
</PropertyGroup>
```

Test project ko explicitly test mark karna (naam se detect na ho to):

```xml
<PropertyGroup>
  <SonarQubeTestProject>true</SonarQubeTestProject>
</PropertyGroup>
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant Dev as Developer / CI
    participant Sc as dotnet-sonarscanner
    participant MS as MSBuild + Roslyn
    participant SQ as SonarQube Server
    Dev->>Sc: begin /k:ems-api
    Sc->>SQ: quality profile + settings maango
    SQ-->>Sc: rules (Sonar way C#)
    Sc->>Sc: .sonarqube/ config + MSBuild targets
    Dev->>MS: dotnet build --no-incremental
    MS->>MS: har project compile + Sonar analyzers → issues files
    Dev->>Sc: end
    Sc->>SQ: report upload
    SQ->>SQ: Compute Engine: issues, metrics, gate
    SQ-->>Dev: dashboard link
```

Build ke beech analyzers chalte hain; end ke baad server background task mein report process karta hai.

## 8. Step-by-step working process

```visual-steps
1. SonarQube (lab) chal raha ho, `ems-api` project aur token ready (pichla lesson)
2. EMS repo root pe terminal; `dotnet --version` .NET 10 SDK dikhaye (global.json)
3. Scanner install (version pinned) aur `dotnet sonarscanner --help` se check
4. `begin` chalao — output mein "Pre-processing succeeded" dhoondho
5. `dotnet build Ems.slnx -c Release --no-incremental`
6. `end` chalao — "Analysis report uploaded" aur dashboard URL
7. Browser mein project kholo: Overview → Issues → har issue pe "Why is this an issue?" padho
8. `.sonarqube/` folder ko `.gitignore` mein daalo
```

## 9. Installation and configuration

- **.NET SDK**: global tool ke liye scanner ko .NET runtime chahiye (EMS ke liye .NET 10 SDK already hai).
- **Proxy / corporate network**: scanner server se JRE aur analyzers download karta hai — proxy settings (`SONAR_SCANNER_OPTS` / standard proxy env) docs ke "Using SonarScanner for .NET with a proxy" section se.
- **Cache**: analyzers `~/.sonar/cache` mein — CI mein cache karne se tez.
- **Visual Studio**: yahi command Developer PowerShell mein bhi chalti hai; .NET Framework (purane WebForms / MVC 5) projects ke liye scanner ka .NET Framework flavour + MSBuild use hota hai.

## 10. Practical commands and code

```terminal
$ dotnet sonarscanner begin /k:"ems-api" /d:sonar.host.url="http://localhost:9000" /d:sonar.token="$SONAR_TOKEN"
$ dotnet build Ems.slnx -c Release --no-incremental
$ dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
```

`.gitignore`:

```text
.sonarqube/
coverage.xml
```

## 11. Expected output

Typical output ke important hisse (SIMULATED — is workspace mein NuGet / SonarQube download blocked the; exact lines version ke saath badalti hain):

```terminal
$ dotnet sonarscanner begin /k:"ems-api" /d:sonar.host.url="http://localhost:9000" /d:sonar.token="$SONAR_TOKEN"
SonarScanner for .NET 12.1
Using the .NET Core version of the Scanner for .NET
Pre-processing started.
...
Pre-processing succeeded.
$ dotnet build Ems.slnx -c Release --no-incremental
  Ems.Domain -> /src/ems/src/Ems.Domain/bin/Release/net10.0/Ems.Domain.dll
  Ems.Api -> /src/ems/src/Ems.Api/bin/Release/net10.0/Ems.Api.dll
    3 Warning(s)
    0 Error(s)
$ dotnet sonarscanner end /d:sonar.token="$SONAR_TOKEN"
Post-processing started.
...
INFO: ANALYSIS SUCCESSFUL, you can find the results at: http://localhost:9000/dashboard?id=ems-api
Post-processing succeeded.
```

Build warnings mein Sonar ke issues bhi dikh sakte hain (S-prefixed IDs, jaise `S1172` unused parameter) — wahi dashboard pe jaate hain.

## 12. Common errors and solutions

```callout-mistake
Error: "No analysable projects were found" / dashboard pe 0 lines
Kyun: begin aur end ke beech build nahi hua, alag folder se build, ya incremental build ne compile skip kiya.
Solution: Same folder, begin → `dotnet build --no-incremental` → end.
```

```callout-mistake
Error: Scanner 12 ke saath "api/v2/analysis/version ... NotFound" jaisa failure
Kyun: Purana SonarQube server (2025.1 se pehle); scanner v12 support nahi karta.
Solution: Server upgrade (LTA), ya tab tak scanner version 11.x pin karo.
```

```callout-mistake
Galti: sonar-project.properties banake usme exclusions likhe, kuch effect nahi
Kyun: SonarScanner for .NET ye file use nahi karta.
Solution: `/d:sonar.exclusions=...` begin pe ya project settings UI mein.
```

```callout-mistake
Galti: Token command history / CI logs mein plain
Kyun: `/d:sonar.token=abc123` literal likha.
Solution: Environment variable / CI secret se, aur `history` saaf.
```

## 13. Industry-level usage

- Local analysis mostly ek baar setup samajhne ke liye; roz ka feedback IDE extension se aur gate CI se.
- Bade solutions mein (100+ projects) analysis time badhta hai — exclusions, analyzer cache, aur sirf zaroori projects.
- Legacy .NET Framework apps (WebForms, WCF) bhi analyse hote hain — Windows build agent + .NET Framework scanner.

## 14. Best practices

- Scanner version pin (global.json jaisa hi discipline).
- Generated code, migrations, third-party libs exclude.
- `--no-incremental` aur ek hi build begin / end ke beech.
- Token sirf env / secret se.
- `.sonarqube/` git mein nahi.
- Pehla analysis ke baad baseline note karo (issues, coverage) — progress naapne ke liye.

## 15. Beginner interview questions

### Q1. .NET analysis ke teen steps kya hain?
`dotnet sonarscanner begin`, `dotnet build`, `dotnet sonarscanner end`.

### Q2. Project key kahan diya jaata hai?
`begin` pe `/k:"<key>"`.

### Q3. Kya .NET scanner sonar-project.properties padhta hai?
Nahi; parameters command line ya UI se.

### Q4. Generated files ko kaise exclude karte ho?
`/d:sonar.exclusions="**/Migrations/**"` ya project file mein `SonarQubeExclude`.

## 16. Advanced interview questions

### Q1. .NET ko generic scanner se analyse kyun nahi karte?
C# rules Roslyn semantic model pe based hain jo compilation ke dauraan milta hai; build ke bina types / symbol info nahi milti, isliye accuracy aur coverage girti hai.

### Q2. Scanner major upgrade (11 → 12) ko safely kaise roll out karoge?
Server compatibility check (12 ko 2025.1+), ek pipeline pe pinned version se test, release notes ke breaking changes, phir templates mein version update — bina version ke install avoid.

### Q3. Monorepo mein .NET + React dono ko kaise analyse karoge?
Do Sonar projects (ems-api via .NET scanner, ems-web via CLI / GitHub action) ya .NET scanner ke multi-language analysis se JS files include; LOC-based licensing aur gate ownership ke hisaab se decide.

## 17. Hands-on assignment

- [ ] Scanner 12.1.0 local tool ke roop mein install karo (tool manifest commit)
- [ ] EMS pe local analysis chalao aur dashboard kholo
- [ ] Migrations aur wwwroot/lib exclude karke dobara analysis — LOC aur issues ka farak note karo
- [ ] Ek issue ka "Why is this an issue?" padh ke fix karo, re-analyse
- [ ] `.sonarqube/` `.gitignore` mein daalo

## 18. Revision notes

- begin → build (--no-incremental) → end
- dotnet-sonarscanner 12.1.0; v12 needs Server 2025.1+ / CB 25.1+; version pin
- /k, /n, /d:sonar.host.url, /d:sonar.token (env se)
- sonar-project.properties .NET pe use nahi hota
- Exclusions: sonar.exclusions, SonarQubeExclude; test projects: SonarQubeTestProject
- Analyzers cache: ~/.sonar/cache
