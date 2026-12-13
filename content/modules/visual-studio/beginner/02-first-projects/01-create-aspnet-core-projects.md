---
slug: create-aspnet-core-projects
title: ASP.NET Core MVC aur Web API project banana
module: visual-studio
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [install-and-configure-visual-studio]
projectStep: 1
officialDocs:
  - https://learn.microsoft.com/en-us/aspnet/core/tutorials/first-mvc-app/start-mvc
  - https://learn.microsoft.com/en-us/aspnet/core/tutorials/first-web-api
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview
lastVerified: 2026-12-10
---

## 1. What is it?

Visual Studio mein naya project **templates** se banta hai. Template ek ready-made starting point hai — files, folders, NuGet packages aur basic code ke saath. Hamare course ke liye do templates sabse important hain:

| Template | Kya banata hai | EMS mein |
| --- | --- | --- |
| **ASP.NET Core Web App (Model-View-Controller)** | Server-side HTML pages: Controllers + Views (Razor) + Models | `Ems.Web` (frontend) |
| **ASP.NET Core Web API** | JSON return karne wale HTTP endpoints | `Ems.Api` (backend) |

Aap ASP.NET MVC (.NET Framework, MVC 5) pehle use kar chuke ho. ASP.NET Core uska modern, cross-platform version hai — Linux, Docker aur cloud pe chalta hai. Concepts (Controller, Action, View, Model) same hain, lekin startup, configuration aur hosting badal gaye hain.

## 2. Why do we need it?

EMS project ki shuruaat yahin se hoti hai. Sahi template aur options (framework version, authentication, HTTPS, Docker, OpenAPI) shuru mein choose karna baad ka kaam bachata hai.

Saath hi, DevOps ke liye zaroori hai ki aap har option ka matlab samjho — "Enable container support" tick kiya to Dockerfile banega, "Configure for HTTPS" se development certificate juda hai, waghairah. Inke effects CI/CD aur Docker mein dikhte hain.

## 3. What problem does it solve?

1. **Boilerplate** — routing, dependency injection, logging, configuration pehle se setup.
2. **Best-practice structure** — Microsoft ka recommended folder layout; naye developer ko samajhna aasan.
3. **Consistency** — team ke saare projects same template se → same structure.
4. **Fast start** — 1 minute mein chalti hui app.

## 4. Simple Hinglish explanation

Template ek **naya flat jisme basic furniture pehle se laga ho** jaisa hai — bed, kitchen, lights. Aapko sirf apna saamaan (business logic) lana hai.

**MVC vs Web API — kab kya?**

- **MVC**: server HTML page banake browser ko bhejta hai. User seedha page dekhta hai. Example: EMS ka admin portal jahan HR employees ki list dekhta hai.
- **Web API**: server sirf data (JSON) bhejta hai. Koi doosra client (React app, mobile app, doosri service) us data ko dikhata hai. Example: EMS ka `/api/employees` endpoint.

Ek system mein dono ho sakte hain: `Ems.Web` (MVC) andar se `Ems.Api` ko call kare.

**ASP.NET MVC 5 (.NET Framework) se kya badla:**

| ASP.NET MVC 5 | ASP.NET Core |
| --- | --- |
| `Global.asax`, `Web.config` | `Program.cs`, `appsettings.json` |
| Sirf Windows + IIS | Windows, Linux, macOS, Docker |
| `System.Web` | Naya, modular pipeline (middleware) |
| Packages.config | csproj ke andar `PackageReference` |

**OpenAPI note:** .NET 9 se Web API template mein Swagger UI (Swashbuckle) default nahi aata. Template built-in `Microsoft.AspNetCore.OpenApi` package use karta hai — `AddOpenApi()` aur `MapOpenApi()`; development mein API ka description `/openapi/v1.json` pe milta hai.

## 5. Normal-life example

```analogy
Restaurant (normal life)                   → ASP.NET Core
Dine-in: khana plate mein sajakar milta    → MVC (poora HTML page)
Takeaway / delivery: sirf khana dabbe mein → Web API (sirf JSON data)
Delivery app jo dabba khol ke dikhaye      → Frontend / mobile app jo API call kare
Restaurant ka ready-made setup             → Project template
Menu card (kya order kar sakte ho)         → OpenAPI document (/openapi/v1.json)
```

Farak: restaurant mein dine-in aur takeaway same kitchen se aate hain — ASP.NET Core mein bhi ek hi app mein MVC controllers aur API controllers dono ho sakte hain, lekin EMS mein clear separation ke liye do projects rakhenge.

## 6. Software development example

EMS solution ka initial setup (Visual Studio 2026):

1. **File → New → Project** → "ASP.NET Core Web API" → Next.
2. Project name: `Ems.Api`, Location: `C:\src\ems\src`, Solution name: `Ems`.
3. Additional information:
   - Framework: **.NET 10.0 (Long Term Support)**
   - Authentication type: None (auth baad mein)
   - Configure for HTTPS: ✔
   - Enable container support: ✔, Container OS: Linux (Docker module mein ye Dockerfile use karenge)
   - Enable OpenAPI support: ✔
   - Use controllers: ✔ (Minimal APIs ki jagah — aapke MVC background ke saath familiar)
4. Create.

Phir Solution Explorer mein solution pe right-click → **Add → New Project** → "ASP.NET Core Web App (Model-View-Controller)" → `Ems.Web` (.NET 10.0).

Ab solution mein do projects hain. Solution pe right-click → **Configure Startup Projects** → "Multiple startup projects" → dono ko "Start" — F5 pe dono ek saath chalenge.

## 7. Architecture diagram

```mermaid
flowchart LR
    Browser["Browser (HR user)"] -- "HTML pages" --> Web["Ems.Web<br/>ASP.NET Core MVC"]
    Web -- "HTTP JSON<br/>/api/employees" --> Api["Ems.Api<br/>ASP.NET Core Web API"]
    Mobile["Future: mobile / React app"] -- "HTTP JSON" --> Api
    Api --> DB[("SQL Server<br/>(Data lesson)")]
    Api -. "/openapi/v1.json" .-> Docs["API description<br/>(OpenAPI)"]
```

HR user browser mein MVC app (`Ems.Web`) se HTML pages dekhta hai. MVC app data ke liye Web API (`Ems.Api`) ko call karti hai, jo database se baat karti hai. Kal mobile app bhi same API use kar sakti hai — isliye data logic API mein rakha.

## 8. Step-by-step working process

`dotnet new webapi` / Visual Studio template "Create" dabane pe:

1. Template engine project folder mein files banata hai (`Program.cs`, `Controllers/`, `appsettings.json`, `Properties/launchSettings.json`, `.csproj`).
2. Chosen options ke hisaab se files add/remove (Dockerfile, HTTPS settings, OpenAPI code).
3. Solution file (`.slnx` / `.sln`) mein project add hota hai.
4. NuGet restore chalta hai (template ke packages, jaise `Microsoft.AspNetCore.OpenApi`).
5. F5 pe `launchSettings.json` ka profile (http / https) choose hota hai, Kestrel us port pe chalta hai.

## 9. Installation and configuration

Pichhle lesson ka install kaafi hai. HTTPS development certificate pehli baar trust karna padta hai — Visual Studio poochta hai, "Yes" karo. Command line se:

```powershell
dotnet dev-certs https --trust
```

`launchSettings.json` (Properties folder) mein ports aur environment:

```json
{
  "profiles": {
    "http": {
      "commandName": "Project",
      "launchBrowser": false,
      "applicationUrl": "http://localhost:5080",
      "environmentVariables": { "ASPNETCORE_ENVIRONMENT": "Development" }
    },
    "https": {
      "commandName": "Project",
      "applicationUrl": "https://localhost:7080;http://localhost:5080",
      "environmentVariables": { "ASPNETCORE_ENVIRONMENT": "Development" }
    }
  }
}
```

Port numbers template randomly choose karta hai — aapke alag honge. Ye file sirf local development ke liye hai; Docker / Azure mein iska use nahi hota.

## 10. Practical commands and code

Visual Studio ke bina, CLI se same kaam (CI aur scripting ke liye important):

```terminal
$ dotnet new sln -n Ems
$ dotnet new webapi -n Ems.Api -o src/Ems.Api --use-controllers
$ dotnet new mvc -n Ems.Web -o src/Ems.Web
$ dotnet sln add src/Ems.Api src/Ems.Web
$ dotnet build
```

```code-explain
dotnet new webapi -n Ems.Api -o src/Ems.Api --use-controllers
1. dotnet new webapi   → Web API template
2. -n Ems.Api          → project / assembly ka naam
3. -o src/Ems.Api      → output folder
4. --use-controllers   → Minimal APIs ki jagah Controllers wala template
```

Template ka generated `Program.cs` (Web API, controllers ke saath — mukhya lines):

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseAuthorization();
app.MapControllers();

app.Run();
```

Chalao:

```terminal
$ dotnet run --project src/Ems.Api --launch-profile http
```

## 11. Expected output

`dotnet new sln -n Ems` .NET 10 mein `Ems.slnx` banata hai (naya XML format). `dotnet build` ke end mein "Build succeeded" aur 0 errors.

`dotnet run` ka output kuch aisa:

```text
info: Microsoft.Hosting.Lifetime[14]
      Now listening on: http://localhost:5080
info: Microsoft.Hosting.Lifetime[0]
      Application started. Press Ctrl+C to shut down.
info: Microsoft.Hosting.Lifetime[0]
      Hosting environment: Development
```

Browser mein `http://localhost:5080/weatherforecast` (template ka sample controller) JSON array dikhayega, aur `http://localhost:5080/openapi/v1.json` API ka OpenAPI document. Port aapke `launchSettings.json` ke hisaab se hoga.

## 12. Common errors and solutions

```callout-mistake
Error: Browser mein "Your connection is not private" (localhost HTTPS)
Kyun: ASP.NET Core development certificate trusted nahi.
Solution: `dotnet dev-certs https --trust` chalao, browser restart karo.
```

```callout-mistake
Galti: `/swagger` URL khol ke "404" milna
Kyun: .NET 9+ templates mein Swagger UI default nahi; built-in OpenAPI document `/openapi/v1.json` pe hai.
Solution: Document dekhne ke liye `/openapi/v1.json` kholo, ya UI chahiye to Swashbuckle / Scalar jaisa package consciously add karo.
```

```callout-mistake
Error: "Failed to bind to address http://127.0.0.1:5080: address already in use"
Kyun: Same port pe pehle se doosri app (ya purana instance) chal rahi hai.
Solution: Purana process band karo ya `launchSettings.json` mein port badlo.
```

```callout-mistake
Galti: Naya project .NET Framework wale "ASP.NET Web Application" template se bana dena
Kyun: Naam milte-julte hain; wo purana MVC 5 / Web Forms hai, Linux/Docker pe nahi chalega.
Solution: Hamesha template naam mein "ASP.NET Core" dekho.
```

## 13. Industry-level usage

- Naye enterprise projects ASP.NET Core pe bante hain; purane MVC 5 apps dheere-dheere migrate kiye jaate hain (Visual Studio 2026 mein modernization tools bhi hain).
- Backend aksar Web API, aur frontend alag (React/Angular SPA ya MVC/Razor Pages).
- Teams apne **custom templates** (`dotnet new install`) banati hain jisme company ka logging, auth, health checks pehle se laga ho.
- OpenAPI document se client code generate karna aur API contract review karna common practice hai.

## 14. Best practices

- Template choose karte waqt "ASP.NET Core" aur sahi .NET version (10.0 LTS) confirm karo.
- Solution structure shuru se clean: `src/` aur `tests/` folders.
- Project names namespace jaise: `Ems.Api`, `Ems.Web`, `Ems.Tests`.
- Jo projects CLI se bhi bana sako unhe CLI se banake dekho — CI scripts samajh aati hain.
- Template ke sample code (WeatherForecast) ko jaldi hata do.

## 15. Beginner interview questions

### Q1. ASP.NET Core MVC aur Web API mein farak?
MVC server-side HTML views return karta hai; Web API data (aksar JSON) return karta hai jise koi client use karta hai.

### Q2. ASP.NET MVC 5 aur ASP.NET Core mein kya badla?
Core cross-platform hai (Linux, Docker), `Program.cs` + middleware pipeline, `appsettings.json` configuration, built-in dependency injection; MVC 5 sirf Windows/IIS aur `System.Web` pe tha.

### Q3. `launchSettings.json` kya hai?
Local development ke liye launch profiles — URLs/ports, environment variables, browser launch. Production/Docker mein use nahi hota.

### Q4. .NET 10 Web API template mein API documentation kahan milti hai?
Built-in OpenAPI: development mein `/openapi/v1.json`. Swagger UI default nahi aata.

## 16. Advanced interview questions

### Q1. Controllers vs Minimal APIs — kab kya choose karoge?
Controllers: bade APIs, filters, model binding conventions, MVC background wali teams. Minimal APIs: chhote services, kam ceremony, high performance focus. Dono ek app mein bhi chal sakte hain.

### Q2. "Enable container support" option kya generate karta hai aur production mein kya dhyan rakhoge?
Ek multi-stage Dockerfile (aur VS debugging integration). Production ke liye usse review karna — base image tag, non-root user, .dockerignore, secrets — Docker module ke best practices.

### Q3. MVC 5 app ko ASP.NET Core pe migrate karte waqt common challenges?
`System.Web` dependencies (HttpContext.Current, session), Web.config settings, authentication (Forms/Windows), bundling, Entity Framework 6 → EF Core differences, aur third-party libraries ka .NET support.

### Q4. Ek solution mein multiple startup projects kab aur kaise?
Jab frontend aur backend saath debug karne hon. Solution properties → Multiple startup projects. Docker Compose orchestration (VS ka Compose support) ek aur option hai.

## 17. Hands-on assignment

- [ ] Visual Studio 2026 mein `Ems` solution banao: `Ems.Api` (Web API, controllers, .NET 10) aur `Ems.Web` (MVC)
- [ ] Dono ko multiple startup projects set karke F5; `/weatherforecast` aur `/openapi/v1.json` kholo
- [ ] Same structure CLI se doosre folder mein banao (`dotnet new sln`, `webapi`, `mvc`, `sln add`) aur compare karo
- [ ] Note karo: solution file `.slnx` hai ya `.sln`? Andar kya likha hai?
- [ ] Template ka WeatherForecast code hata ke ek khaali `EmployeesController` banao (agle lesson mein bharenge)

## 18. Revision notes

- Templates: ASP.NET Core Web App (MVC) aur ASP.NET Core Web API
- MVC = HTML pages; Web API = JSON data
- Core = cross-platform, Program.cs, appsettings.json, middleware, built-in DI
- .NET 9+ Web API: built-in OpenAPI (`AddOpenApi`, `MapOpenApi`, `/openapi/v1.json`); Swagger UI default nahi
- `launchSettings.json` sirf local dev
- CLI: `dotnet new sln/webapi/mvc`, `dotnet sln add`
- .NET 10 `dotnet new sln` → `.slnx`
- EMS Step 1: Ems.Api + Ems.Web solution
