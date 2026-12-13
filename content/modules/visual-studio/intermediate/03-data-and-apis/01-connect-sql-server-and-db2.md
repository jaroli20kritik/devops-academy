---
slug: connect-sql-server-and-db2
title: SQL Server aur DB2 se connect karna (EF Core)
module: visual-studio
difficulty: intermediate
order: 1
estimatedMinutes: 60
prerequisites: [nuget-packages, mvc-controllers-models-views]
projectStep: 2
officialDocs:
  - https://learn.microsoft.com/en-us/ef/core/
  - https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/
  - https://www.nuget.org/packages/IBM.EntityFrameworkCore
  - https://community.ibm.com/community/user/blogs/vishwa-hs1/2020/07/12/db2-net-packages-download-and-configure
lastVerified: 2026-12-10
---

## 1. What is it?

**Entity Framework Core (EF Core)** .NET ka ORM (Object-Relational Mapper) hai — C# classes (jaise `Employee`) ko database tables se map karta hai, aur LINQ queries ko SQL mein badal deta hai. Database-specific kaam **provider** karta hai:

| Database | EF Core provider package | ADO.NET (direct) |
| --- | --- | --- |
| SQL Server / Azure SQL | `Microsoft.EntityFrameworkCore.SqlServer` | `Microsoft.Data.SqlClient` |
| IBM DB2 (Windows x64) | `IBM.EntityFrameworkCore` | `Net.IBM.Data.Db2` |
| IBM DB2 (Linux / Docker) | `IBM.EntityFrameworkCore-lnx` | `Net.IBM.Data.Db2-lnx` |

EMS project SQL Server use karega (Step 2: "Connect the application to the database"). DB2 ke concepts alag section mein hain, kyunki aap enterprise mein DB2 ke saath kaam kar chuke ho.

## 2. Why do we need it?

EMS ka data permanent storage chahiye. EF Core ke saath:

- Schema code se manage hota hai (**migrations**) — database changes bhi Git mein, review aur CI ke saath.
- Connection strings configuration se aati hain — dev mein local, Docker mein container, Azure mein Azure SQL; code same.
- DevOps pipeline mein migrations automatically apply ho sakti hain.

DB2 isliye: banking/insurance jaisi companies mein mainframe ya LUW DB2 pe purana data hota hai, aur naye ASP.NET Core services ko usse connect karna padta hai.

## 3. What problem does it solve?

1. **Boilerplate SQL** — CRUD ke liye har jagah `SqlCommand` aur mapping code nahi.
2. **Schema drift** — migrations se dev, QA, production ka schema same; "QA DB mein column missing" problems kam.
3. **Database portability (partial)** — provider badal ke same LINQ alag DB pe (DB-specific features ka dhyan rakhna padta hai).
4. **SQL injection** — EF Core parameterized queries banata hai.

## 4. Simple Hinglish explanation

EF Core ko ek **translator** samjho: aap C# mein bolte ho `db.Employees.Where(e => e.Department == "IT")`, translator database ki language (SQL) mein bolta hai `SELECT ... WHERE Department = @p0`. Har database ki boli thodi alag hai (SQL Server ka T-SQL, DB2 ka SQL dialect) — isliye har DB ke liye alag provider (alag translator).

Main pieces:

- **DbContext** — database session; `DbSet<Employee> Employees` = table.
- **Connection string** — kaunsa server, database, user, password / auth.
- **Migration** — model badla (naya column) → migration file (C# code jo `ALTER TABLE` banata hai) → `database update` se apply.

**SQL Server mein authentication:** local laptop pe Windows Authentication (`Trusted_Connection=True`), Docker SQL container mein SQL login (`User Id=sa;Password=...`), Azure SQL mein Microsoft Entra / managed identity (Azure module).

**DB2 ke liye important:** IBM ke DB2 .NET packages platform-specific hain — Windows x64 ke liye alag aur Linux AMD64 ke liye `-lnx` suffix wale. Matlab agar EMS API Docker (Linux container) mein chalegi to `-lnx` packages chahiye. DB2 for z/OS ya IBM i se connect karne ke liye aksar **Db2 Connect licence** file chahiye hoti hai jo package ke `clidriver/license` folder mein jati hai (IBM ke instructions ke hisaab se).

## 5. Normal-life example

```analogy
Normal life                                    → EF Core
Translator jo Hindi ko English mein bole       → EF Core LINQ → SQL
Alag-alag desh ke translators                  → Providers (SqlServer, IBM DB2)
Office ka phone directory number               → Connection string
Phone call ka session                          → DbContext
Ghar ke naksha mein badlav ka approved plan    → Migration
Plan ke hisaab se actual construction          → dotnet ef database update
```

Farak: translator kabhi-kabhi kuch cheezein translate nahi kar paata — EF Core bhi har LINQ ko SQL mein nahi badal sakta; tab runtime error aata hai ya aapko raw SQL likhna padta hai.

## 6. Software development example

**1. Packages** (`Ems.Infrastructure`, CPM ke saath versions `Directory.Packages.props` mein):

```xml
<PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" />
<PackageReference Include="Microsoft.EntityFrameworkCore.Design" PrivateAssets="all" />
```

**2. DbContext** (`Ems.Infrastructure/EmsDbContext.cs`):

```csharp
using Ems.Domain;
using Microsoft.EntityFrameworkCore;

namespace Ems.Infrastructure;

public class EmsDbContext(DbContextOptions<EmsDbContext> options) : DbContext(options)
{
    public DbSet<Employee> Employees => Set<Employee>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Employee>(e =>
        {
            e.Property(x => x.FullName).HasMaxLength(100).IsRequired();
            e.Property(x => x.Email).HasMaxLength(254).IsRequired();
            e.HasIndex(x => x.Email).IsUnique();
            e.Property(x => x.Salary).HasPrecision(18, 2);
        });
    }
}
```

**3. Registration** (`Ems.Api/Program.cs`):

```csharp
builder.Services.AddDbContext<EmsDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("Ems"),
        sql => sql.EnableRetryOnFailure()));
```

**4. Connection string** — local dev ke liye **User Secrets** (appsettings.json mein password nahi):

```powershell
dotnet user-secrets init --project src/Ems.Api
dotnet user-secrets set "ConnectionStrings:Ems" "Server=localhost,1433;Database=EmsDb;User Id=sa;Password=Ems_Dev_Pass123!;TrustServerCertificate=True" --project src/Ems.Api
```

(Ye Docker module ka SQL Server container hai. Laptop pe installed SQL Server Developer edition ho to `Server=localhost;Database=EmsDb;Trusted_Connection=True;TrustServerCertificate=True`.)

**5. Migration banao aur apply:**

```powershell
dotnet ef migrations add InitialCreate --project src/Ems.Infrastructure --startup-project src/Ems.Api
dotnet ef database update --project src/Ems.Infrastructure --startup-project src/Ems.Api
```

**DB2 version** (concept — agar EMS ko DB2 pe chalana ho):

```csharp
// Package: IBM.EntityFrameworkCore (Windows) / IBM.EntityFrameworkCore-lnx (Linux, Docker)
builder.Services.AddDbContext<EmsDbContext>(o =>
    o.UseDb2(builder.Configuration.GetConnectionString("EmsDb2"), db2 => { }));
```

DB2 connection string ka typical format: `Server=db2host:50000;Database=EMSDB;UID=emsapp;PWD=...;` (exact options IBM provider docs se check karo). DB2 mein schema aur naming conventions (aksar UPPERCASE table names, specific schema jaise `EMS.EMPLOYEE`) ko `ToTable("EMPLOYEE", "EMS")` se map karna padta hai. IBM ke NuGet package notes ke hisaab se EF Core Code First (migrations) support version 10.0.0.200 mein DB2 LUW aur z/OS ke liye aaya; purane versions sirf Database First the — isliye DB2 ke saath existing schema (Database First / scaffolding) enterprises mein zyada common hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    C["EmployeesController"] --> S["EmployeeService"]
    S --> CTX["EmsDbContext (EF Core)"]
    CTX --> PSQL["SqlServer provider<br/>(Microsoft.Data.SqlClient)"]
    CTX -. "alternative" .-> PDB2["IBM DB2 provider<br/>(IBM.EntityFrameworkCore / -lnx)"]
    PSQL --> SQL[("SQL Server<br/>Docker / local / Azure SQL")]
    PDB2 --> DB2[("IBM DB2<br/>LUW / z/OS / IBM i")]
    CFG["Configuration<br/>User Secrets (dev)<br/>env vars (Docker)<br/>Key Vault (Azure)"] --> CTX
    MIG["Migrations (C# files in Git)"] --> SQL
```

Controller → service → DbContext. DbContext provider ke through database se baat karta hai; provider badalne se database badalta hai. Connection string environment ke hisaab se alag source se aati hai, aur migrations schema ko Git se database tak le jaati hain.

## 8. Step-by-step working process

`db.Employees.Where(e => e.Department == "IT").ToListAsync()` pe:

1. LINQ expression tree banta hai.
2. EF Core query pipeline + provider usse SQL mein translate karte hain (parameters ke saath).
3. Connection pool se connection milta hai (connection string ke hisaab se).
4. SQL execute, results aate hain.
5. Rows → `Employee` objects (materialization); default mein change tracking ke saath.
6. `SaveChangesAsync()` pe tracked changes INSERT/UPDATE/DELETE commands mein, ek transaction mein.

Migrations: `migrations add` model aur pichhle snapshot ka diff nikal ke C# migration banata hai; `database update` pending migrations SQL mein badal ke chalata hai aur `__EFMigrationsHistory` table mein record karta hai.

## 9. Installation and configuration

**EF Core CLI tool:**

```powershell
dotnet tool install --global dotnet-ef
dotnet ef --version
```

**Visual Studio tools:**

- **SQL Server Object Explorer** (View menu) — `localhost,1433` add karke tables, data dekho.
- **Package Manager Console** mein `Add-Migration InitialCreate` / `Update-Database` (Microsoft.EntityFrameworkCore.Tools package ke saath) — CLI ke equivalent.

**DB2 setup notes:**

```visual-steps
1. Target platform decide karo: Windows dev → `IBM.EntityFrameworkCore`; Linux container → `IBM.EntityFrameworkCore-lnx`
2. NuGet se package install karo jiska version aapke .NET version ko support kare (package page pe supported frameworks dekho)
3. Package ke saath `clidriver` (IBM ka native driver) aata hai; Linux pe `LD_LIBRARY_PATH` / Windows pe `PATH` mein uska path chahiye ho sakta hai — IBM ke "Db2 .NET packages download and configure" blog ke steps follow karo
4. z/OS / IBM i ke liye Db2 Connect licence file `clidriver/license` folder mein (company ka DBA / licence team degi)
5. Connection test ke liye pehle ek chhota console app banao, phir EMS mein lagao
```

## 10. Practical commands and code

```terminal
$ dotnet ef migrations add InitialCreate --project src/Ems.Infrastructure --startup-project src/Ems.Api
$ dotnet ef migrations list --project src/Ems.Infrastructure --startup-project src/Ems.Api
$ dotnet ef database update --project src/Ems.Infrastructure --startup-project src/Ems.Api
```

```code-explain
dotnet ef migrations add InitialCreate --project ... --startup-project ...
1. migrations add InitialCreate → model ka snapshot se diff karke "InitialCreate" naam ki migration banao
2. --project                   → DbContext aur Migrations folder kis project mein hain
3. --startup-project           → connection string aur DI configuration kis project se padhni hai (Ems.Api)
```

CI/CD ke liye idempotent SQL script (DBA review ke liye ya pipeline mein):

```terminal
$ dotnet ef migrations script --idempotent -o migrations.sql --project src/Ems.Infrastructure --startup-project src/Ems.Api
```

Service (EF Core ke saath):

```csharp
public class EmployeeService(EmsDbContext db) : IEmployeeService
{
    public async Task<IReadOnlyList<Employee>> GetAllAsync(CancellationToken ct) =>
        await db.Employees.AsNoTracking().OrderBy(e => e.FullName).ToListAsync(ct);

    public async Task<Employee> AddAsync(Employee employee, CancellationToken ct)
    {
        db.Employees.Add(employee);
        await db.SaveChangesAsync(ct);
        return employee;
    }
}
```

Registration: `builder.Services.AddScoped<IEmployeeService, EmployeeService>();` (DbContext scoped hai, isliye service bhi Scoped).

## 11. Expected output

`migrations add` ke baad `src/Ems.Infrastructure/Migrations/` folder mein teen files: `<timestamp>_InitialCreate.cs`, `<timestamp>_InitialCreate.Designer.cs`, aur `EmsDbContextModelSnapshot.cs`.

`database update` output (kuch aisa):

```text
Build started...
Build succeeded.
Applying migration '20261210063000_InitialCreate'.
Done.
```

SQL Server Object Explorer mein `EmsDb` database, `dbo.Employees` table (Id, FullName, Email, Salary, Department columns) aur `__EFMigrationsHistory` table dikhegi. Timestamp aapke run ke time ka hoga.

## 12. Common errors and solutions

```callout-mistake
Error: "A network-related or instance-specific error occurred while establishing a connection to SQL Server"
Kyun: Server naam/port galat, SQL container band, ya firewall.
Solution: `docker ps` se SQL container check, `Server=localhost,1433` (comma se port), SSMS/Object Explorer se pehle connect karke verify.
```

```callout-mistake
Error: "The certificate chain was issued by an authority that is not trusted"
Kyun: Microsoft.Data.SqlClient default mein encrypted connection aur trusted certificate maangta hai; local/dev SQL ka certificate self-signed hai.
Solution: Dev mein `TrustServerCertificate=True`; production mein proper certificate (Azure SQL mein ye issue nahi).
```

```callout-mistake
Error: "Your startup project 'Ems.Infrastructure' doesn't reference Microsoft.EntityFrameworkCore.Design"
Kyun: `--startup-project` nahi diya ya Design package missing.
Solution: `--startup-project src/Ems.Api` do aur Design package add karo.
```

```callout-mistake
Error (DB2): "Unable to load DLL 'db2app64.dll'" / "libdb2.so: cannot open shared object file"
Kyun: Galat platform package (Windows package Linux container mein) ya clidriver path set nahi.
Solution: Linux/Docker ke liye `-lnx` packages, aur IBM ke instructions ke hisaab se library path set karo.
```

```callout-mistake
Galti: Connection string password `appsettings.json` mein commit karna
Kyun: Git history mein hamesha ke liye.
Solution: Dev: User Secrets; Docker: env variables / .env (gitignored); Azure: Key Vault / managed identity.
```

## 13. Industry-level usage

- Migrations Git mein; CI mein `migrations script --idempotent` artifact banta hai; DBA review ke baad ya pipeline step se apply.
- Production apps aksar `Database.Migrate()` startup pe nahi chalate (multiple replicas ek saath migrate karne ka risk) — alag migration job / pipeline step.
- Enterprises mein DB2 (mainframe) + SQL Server (naye apps) dono common; .NET services DB2 ke liye IBM providers ya existing stored procedures use karti hain.
- Azure mein Azure SQL + managed identity (password-less) standard ho raha hai.

## 14. Best practices

- DbContext Scoped; `AsNoTracking()` read-only queries ke liye.
- `EnableRetryOnFailure()` cloud / container DBs ke liye.
- Secrets kabhi appsettings.json / Git mein nahi.
- Migrations chhoti aur reviewable; production pe idempotent scripts.
- Indexes aur precision explicitly configure (`HasPrecision`, `HasIndex`).
- DB2: platform-specific package sahi choose karo; schema mapping explicit; DBA ke saath kaam karo.

## 15. Beginner interview questions

### Q1. EF Core kya hai?
.NET ka ORM jo C# classes ko database tables se map karta hai aur LINQ ko SQL mein translate karta hai.

### Q2. DbContext kya hai?
Database ke saath session/unit of work; DbSet properties tables represent karti hain; SaveChanges se changes database mein jaate hain.

### Q3. Migration kya hai?
Model changes ko database schema changes mein badalne wala versioned C# code; `database update` se apply hota hai.

### Q4. Local development mein connection string ka password kahan rakhna chahiye?
User Secrets (`dotnet user-secrets`) mein, appsettings.json mein nahi.

## 16. Advanced interview questions

### Q1. Production mein migrations apply karne ke safe tareeke?
Idempotent SQL script generate karke review + pipeline step / DBA se apply; ya alag migration bundle / job jo deployment se pehle ek baar chale. App startup pe Migrate() multiple replicas ke saath risky hai.

### Q2. EF Core ko SQL Server se DB2 pe shift karne mein kya challenges honge?
Provider-specific features (identity columns, sequences, data types, schema naming), LINQ translation differences, raw SQL / stored procedures, migrations support (DB2 provider ka version), native driver deployment (clidriver, platform packages), aur licensing (Db2 Connect).

### Q3. N+1 query problem kya hai aur kaise detect/fix karoge?
List load karke loop mein har item ka related data alag query se — N+1 queries. EF logging / profiler se detect; `Include()`, projection (`Select`) ya split queries se fix.

### Q4. Container mein chal rahi API ke liye DB2 provider ka kaunsa package chahiye aur kyun?
Linux container ke liye `-lnx` variant (jaise IBM.EntityFrameworkCore-lnx / Net.IBM.Data.Db2-lnx), kyunki IBM ke packages native clidriver ke saath platform-specific hain; Windows package Linux pe load nahi hoga.

## 17. Hands-on assignment

- [ ] Docker module ka SQL Server container chalao (volume ke saath)
- [ ] `EmsDbContext` banao, User Secrets mein connection string rakho
- [ ] `InitialCreate` migration banao, apply karo, SQL Server Object Explorer mein table dekho
- [ ] In-memory service ko EF Core service se replace karo; add + list test karo (app restart ke baad bhi data rahega)
- [ ] `Employee` mein `JoiningDate` property add karo, nayi migration banao, idempotent script generate karke padho
- [ ] DB2: apne office ke DB2 setup ke liye ek page ka note likho — kaunsa package (Windows/Linux), connection string format, licence requirement (DBA se poochho)

## 18. Revision notes

- EF Core = ORM; provider per database
- SQL Server: Microsoft.EntityFrameworkCore.SqlServer; DB2: IBM.EntityFrameworkCore (Windows) / -lnx (Linux, Docker)
- DbContext Scoped; AddDbContext + UseSqlServer / UseDb2
- Secrets: User Secrets (dev), env vars (Docker), Key Vault (Azure)
- `dotnet ef migrations add` / `database update` / `migrations script --idempotent`
- `TrustServerCertificate=True` sirf dev
- DB2 Code First support IBM provider 10.0.0.200 mein aaya; enterprises mein Database First common
- EMS Project Step 2 = database connection
