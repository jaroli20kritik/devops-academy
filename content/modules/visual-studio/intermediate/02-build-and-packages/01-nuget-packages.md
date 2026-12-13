---
slug: nuget-packages
title: NuGet packages — libraries manage karna
module: visual-studio
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [solution-and-project-structure]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/nuget/what-is-nuget
  - https://learn.microsoft.com/en-us/nuget/consume-packages/central-package-management
  - https://learn.microsoft.com/en-us/nuget/concepts/auditing-packages
lastVerified: 2026-12-10
---

## 1. What is it?

**NuGet** .NET ka package manager hai. Package ek zip file (`.nupkg`) hai jisme compiled DLLs aur metadata hota hai — jaise EF Core, Serilog, xUnit. Packages **nuget.org** (public feed) ya company ke private feed se aate hain.

Modern .NET projects mein package `.csproj` ke andar **PackageReference** se jude hote hain:

```xml
<PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" Version="10.0.0" />
```

Teen tareeke se add karte hain:

1. Visual Studio: project pe right-click → **Manage NuGet Packages** (GUI)
2. **Package Manager Console** (`Install-Package`)
3. CLI: `dotnet add package`

## 2. Why do we need it?

Koi bhi real app saari functionality khud nahi likhti — database access (EF Core), logging, JSON, testing, DB2 provider — sab packages se aata hai. Lekin packages ke saath responsibility bhi aati hai:

- **Versions** — team ke sab developers aur CI same version use karein.
- **Security** — purane packages mein known vulnerabilities hoti hain.
- **Licence** — har package ka licence company policy ke hisaab se allowed hona chahiye.
- **Restore in CI** — pipeline ko packages download karne ke liye feed access chahiye.

## 3. What problem does it solve?

1. **DLL hell** — purane zamane mein DLLs `lib` folder mein copy karke Git mein rakhte the. NuGet version aur dependencies automatically manage karta hai.
2. **Transitive dependencies** — EF Core apne saath 10+ packages laata hai; NuGet sab resolve karta hai.
3. **Updates** — ek jagah version badlo, restore karo.
4. **Vulnerability awareness** — NuGet audit known vulnerable packages pe warning deta hai.

## 4. Simple Hinglish explanation

NuGet ko **Amazon for .NET libraries** samjho. Aap order karte ho (PackageReference), Amazon (nuget.org) delivery karta hai (restore), aur agar ek product ke saath accessories bhi chahiye (transitive dependencies) to wo bhi aa jaati hain.

**Restore** = csproj padh ke saare packages download karke local cache (`%USERPROFILE%\.nuget\packages`) mein rakhna. Build se pehle automatically hota hai.

**Versioning (SemVer):** `MAJOR.MINOR.PATCH` — `10.0.1`:

- PATCH (10.0.**1**) — bug fixes, safe
- MINOR (10.**1**.0) — naye features, backward compatible
- MAJOR (**11**.0.0) — breaking changes, dhyan se upgrade

**Central Package Management (CPM):** solution bade ho to har csproj mein versions likhna mess hai. `Directory.Packages.props` mein saare versions ek jagah, aur csproj mein sirf `<PackageReference Include="..." />` bina version. (Is course ki website ka API isi tareeke se bana hai.)

## 5. Normal-life example

```analogy
Online shopping (normal life)             → NuGet
Amazon store                              → nuget.org (public feed)
Company ka internal store                 → Private feed (Azure Artifacts, GitHub Packages)
Order list                                → PackageReference in csproj
Product ke saath free accessories         → Transitive dependencies
Ghar ka store room                        → Local package cache (~/.nuget/packages)
Product recall notice                     → NuGet vulnerability audit warning
Sab family members ki common shopping list → Directory.Packages.props (CPM)
```

Farak: Amazon pe har order alag delivery hai, lekin NuGet cache se ek hi package version machine pe saare projects share karte hain — dobara download nahi.

## 6. Software development example

EMS `Ems.Infrastructure` ko SQL Server aur EF Core chahiye.

**Visual Studio GUI:**

1. `Ems.Infrastructure` pe right-click → **Manage NuGet Packages** → Browse tab.
2. Search: `Microsoft.EntityFrameworkCore.SqlServer` → Version: 10.0.x → Install.
3. Licence accept dialog aaye to licence padho.
4. **Installed** tab mein dekho; **Updates** tab mein available updates.

**Central Package Management ke saath (recommended for EMS):**

`Directory.Packages.props` (solution root):

```xml
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Microsoft.EntityFrameworkCore.SqlServer" Version="10.0.0" />
    <PackageVersion Include="Microsoft.EntityFrameworkCore.Design" Version="10.0.0" />
    <PackageVersion Include="xunit" Version="2.9.3" />
  </ItemGroup>
</Project>
```

`Ems.Infrastructure.csproj`:

```xml
<ItemGroup>
  <PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" />
</ItemGroup>
```

Ab EF Core upgrade karna = ek file mein ek line. (Version numbers yahan example hain — install ke time NuGet pe latest stable patch dekho.)

## 7. Architecture diagram

```mermaid
flowchart LR
    CSPROJ["Ems.Infrastructure.csproj<br/>PackageReference"] --> RESTORE["dotnet restore / VS restore"]
    CPM["Directory.Packages.props<br/>versions"] --> RESTORE
    CFG["nuget.config<br/>(feeds)"] --> RESTORE
    RESTORE --> CACHE[("Local cache<br/>~/.nuget/packages")]
    RESTORE -- "missing packages" --> PUB[("nuget.org")]
    RESTORE -- "company packages" --> PRIV[("Private feed<br/>Azure Artifacts / GitHub Packages")]
    RESTORE --> ASSETS["obj/project.assets.json<br/>(resolved graph)"]
    ASSETS --> BUILD["Build"]
    RESTORE -. "audit" .-> VULN["Vulnerability warnings<br/>(NU1901-NU1904)"]
```

Restore csproj + central versions + feed config padh ke packages cache se ya feeds se laata hai, poora dependency graph `obj/project.assets.json` mein likhta hai, aur build usi ko use karta hai. Restore ke time vulnerability audit warnings bhi dikhata hai.

## 8. Step-by-step working process

1. **Read** — har project ke PackageReferences + CPM versions.
2. **Resolve graph** — direct + transitive dependencies; version conflicts mein NuGet ke rules ("lowest applicable version", nearest wins).
3. **Download** — jo cache mein nahi, feeds (`nuget.config` order) se.
4. **Verify** — package signatures (nuget.org packages signed hote hain).
5. **Audit** — known vulnerabilities ke against check, warnings.
6. **Write assets** — `obj/project.assets.json`.
7. **Build** — compiler references in packages ki DLLs se lete hain.

## 9. Installation and configuration

**nuget.config** (solution root) — feeds define karna:

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <packageSources>
    <clear />
    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />
    <!-- <add key="company" value="https://pkgs.dev.azure.com/<org>/_packaging/<feed>/nuget/v3/index.json" /> -->
  </packageSources>
</configuration>
```

```code-explain
<clear /> ... <add key=... value=... />
1. <clear />       → machine-level ke extra feeds hata do; sirf yahan likhe feeds use hon (reproducible builds)
2. nuget.org       → public feed
3. company feed    → private packages; credentials kabhi is file mein commit nahi — credential provider / CI secret se
```

Visual Studio: Tools → Options → NuGet Package Manager → Package Sources mein bhi feeds dikhte hain.

## 10. Practical commands and code

```terminal
$ dotnet add src/Ems.Infrastructure package Microsoft.EntityFrameworkCore.SqlServer
$ dotnet list src/Ems.Infrastructure package
$ dotnet list package --outdated
$ dotnet list package --vulnerable --include-transitive
$ dotnet remove src/Ems.Infrastructure package Microsoft.EntityFrameworkCore.SqlServer
```

```code-explain
dotnet list package --vulnerable --include-transitive
1. list package          → solution/project ke packages
2. --vulnerable          → known security vulnerabilities wale packages
3. --include-transitive  → indirect (dependency ki dependency) packages bhi check karo
```

Package Manager Console (Tools → NuGet Package Manager → Package Manager Console) mein:

```powershell
Install-Package Serilog.AspNetCore -ProjectName Ems.Api
Update-Package Serilog.AspNetCore -ProjectName Ems.Api
```

Cache clear (corrupt package ka shak ho tab):

```terminal
$ dotnet nuget locals all --clear
```

## 11. Expected output

`dotnet list package` (kuch aisa, versions alag ho sakte hain):

```text
Project 'Ems.Infrastructure' has the following package references
   [net10.0]:
   Top-level Package                          Requested   Resolved
   > Microsoft.EntityFrameworkCore.SqlServer  10.0.0      10.0.0
```

`--outdated` agar naye versions hain:

```text
   Top-level Package                          Requested   Resolved   Latest
   > Microsoft.EntityFrameworkCore.SqlServer  10.0.0      10.0.0     10.0.x
```

`--vulnerable` agar kuch nahi mila:

```text
The given project `Ems.Infrastructure` has no vulnerable packages given the current sources.
```

Agar mila to package naam, resolved version, severity aur advisory URL dikhega.

## 12. Common errors and solutions

```callout-mistake
Error: "NU1101: Unable to find package X. No packages exist with this id in source(s): nuget.org"
Kyun: Package naam galat, ya private feed configure nahi.
Solution: Naam nuget.org pe verify karo; private package ke liye nuget.config mein feed + credentials (credential provider).
```

```callout-mistake
Error: "NU1605: Detected package downgrade"
Kyun: Ek project ko higher version chahiye lekin doosri reference chain lower version laa rahi hai.
Solution: Direct PackageReference / CPM mein higher version explicitly set karo.
```

```callout-mistake
Warning: "NU1903: Package 'X' has a known high severity vulnerability"
Kyun: NuGet audit ne vulnerable version pakda.
Solution: Fixed version pe upgrade karo; transitive hai to us package ko CPM mein explicit (transitive pinning) karo. Warning ignore mat karo.
```

```callout-mistake
Galti: Har project mein alag version (EF Core 10.0.0 ek jagah, 9.0.x doosri jagah)
Kyun: Version manually har csproj mein likha.
Solution: Central Package Management (Directory.Packages.props).
```

## 13. Industry-level usage

- Companies **private feeds** (Azure Artifacts, GitHub Packages, JFrog) use karti hain — internal libraries ke liye aur public packages ka "upstream proxy" ke liye.
- CI mein `dotnet restore` ke saath **lock files** (`packages.lock.json`, `RestorePackagesWithLockFile`) se exact versions guarantee.
- Dependabot / Renovate automatic update PRs banate hain; CI tests pass hon to merge.
- **Licence compliance** tools (SBOM ke saath) check karte hain ki koi GPL jaisa licence policy violate na kare.
- Vulnerability warnings ko CI mein error banana (`TreatWarningsAsErrors` for NU1903/NU1904) security gate hai.

## 14. Best practices

- Central Package Management bade solutions mein.
- `nuget.config` solution ke saath, `<clear />` ke saath — reproducible restore.
- Credentials kabhi nuget.config mein commit nahi.
- Regular `--outdated` aur `--vulnerable` checks (CI mein bhi).
- Sirf trusted, maintained packages; download count, last update, licence dekho.
- MAJOR version upgrade se pehle release notes / breaking changes padho.

## 15. Beginner interview questions

### Q1. NuGet kya hai?
.NET ka package manager jo libraries (packages) download, version aur reference manage karta hai.

### Q2. PackageReference kya hai?
csproj mein entry jo batati hai ki project ko kaunsa NuGet package aur version chahiye.

### Q3. `dotnet restore` kya karta hai?
csproj ke packages aur unki dependencies download karke local cache mein rakhta hai aur dependency graph banata hai.

### Q4. Transitive dependency kya hai?
Package ki apni dependency — aapne directly add nahi ki, lekin aapke package ko chahiye (jaise EF Core SqlServer ke saath Microsoft.Data.SqlClient).

## 16. Advanced interview questions

### Q1. Central Package Management kaise kaam karta hai?
`Directory.Packages.props` mein `ManagePackageVersionsCentrally=true` aur `PackageVersion` entries; projects mein version-less `PackageReference`. Saare projects ek version use karte hain, upgrades ek jagah.

### Q2. Transitive vulnerable package ko kaise fix karoge jab direct package ka naya version abhi nahi aaya?
Transitive package ko directly (ya CPM transitive pinning se) higher, fixed version pe reference karo — NuGet direct reference ko prefer karta hai. Phir tests chalao.

### Q3. Private NuGet feed ko CI pipeline mein securely kaise use karoge?
nuget.config mein feed URL (bina credentials), CI mein credentials secret / token se (Azure Artifacts credential provider, GitHub token), Docker builds mein BuildKit secret mount.

### Q4. Lock files (packages.lock.json) ka fayda?
Exact resolved versions (transitive bhi) record hote hain; CI mein `--locked-mode` se restore exactly wahi versions use karta hai — "kal tak chal raha tha" wali surprises nahi.

## 17. Hands-on assignment

- [ ] EMS solution mein `Directory.Packages.props` banao aur CPM enable karo
- [ ] `Ems.Infrastructure` mein EF Core SqlServer package VS GUI se add karo, aur `Serilog.AspNetCore` CLI se `Ems.Api` mein
- [ ] `dotnet list package --outdated` aur `--vulnerable --include-transitive` chala ke output save karo
- [ ] Solution root pe `nuget.config` (`<clear />` + nuget.org) banao
- [ ] Ek purana (vulnerable) version jaan-boojh ke install karke NuGet audit warning dekho (kis package ka purana version vulnerable hai, nuget.org pe "vulnerable" tag dekho), phir upgrade karo

## 18. Revision notes

- NuGet = .NET package manager; feed = nuget.org / private
- PackageReference csproj mein; restore → ~/.nuget/packages
- SemVer: MAJOR.MINOR.PATCH
- CPM: Directory.Packages.props mein versions, csproj mein version-less references
- nuget.config `<clear />` se reproducible feeds; credentials commit nahi
- `dotnet list package --outdated / --vulnerable --include-transitive`
- NU1903/NU1904 vulnerability warnings ko seriously lo
- Lock files + CI = exact versions
