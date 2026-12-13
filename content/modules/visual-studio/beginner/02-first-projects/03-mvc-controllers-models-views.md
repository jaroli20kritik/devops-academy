---
slug: mvc-controllers-models-views
title: Controllers, Models aur Views — EMS employee list
module: visual-studio
difficulty: beginner
order: 3
estimatedMinutes: 50
prerequisites: [solution-and-project-structure]
projectStep: 1
officialDocs:
  - https://learn.microsoft.com/en-us/aspnet/core/mvc/overview
  - https://learn.microsoft.com/en-us/aspnet/core/mvc/controllers/actions
  - https://learn.microsoft.com/en-us/aspnet/core/mvc/views/overview
lastVerified: 2026-12-10
---

## 1. What is it?

**MVC (Model-View-Controller)** ek design pattern hai jo app ko teen hisson mein baant-ta hai:

- **Model** — data aur business rules (jaise `Employee` class, validation attributes).
- **View** — UI; ASP.NET Core mein Razor (`.cshtml`) files jo HTML banati hain.
- **Controller** — request receive karta hai, model se data leta hai, aur view (ya JSON) return karta hai.

ASP.NET Core mein ek hi framework MVC (views ke saath) aur Web API (JSON) dono deta hai — API controllers `ControllerBase` se aur MVC controllers `Controller` se inherit karte hain.

Aap MVC 5 jaante ho, isliye is lesson ka focus ASP.NET Core ke farak aur EMS ke real code pe hai.

## 2. Why do we need it?

EMS ka core feature — employees ki list, add, edit — MVC aur API controllers se hi banega. Saath hi:

- Routing samajhna zaroori hai taaki URLs Kubernetes ingress aur health checks ke saath sahi kaam karein.
- Dependency injection (DI) samajhna zaroori hai — testing aur configuration ka base yahi hai.
- Model validation se bad data database tak nahi pahunchta.

## 3. What problem does it solve?

1. **Spaghetti code** — UI, data aur logic mixed ho to change karna risky hai. MVC separation deta hai.
2. **Testability** — controller aur services ko bina browser ke unit test kar sakte hain.
3. **Parallel kaam** — UI developer views pe, backend developer controllers/services pe.
4. **Reuse** — same service MVC controller aur API controller dono use kar sakte hain.

## 4. Simple Hinglish explanation

Ek **restaurant** socho:

- **Waiter (Controller)** — customer ka order leta hai, kitchen ko batata hai, plate customer tak laata hai.
- **Kitchen + recipe (Model / Service)** — asli khana (data, rules).
- **Plate ki presentation (View)** — customer ko kaise dikhega.

Request ka flow: URL `/Employees/Index` → routing batata hai `EmployeesController.Index()` → controller service se employees list leta hai → `View(employees)` → Razor view HTML banata hai → browser.

**ASP.NET Core ka DI:** MVC 5 mein aksar controller ke andar `new EmployeeRepository()` likhte the. ASP.NET Core mein `Program.cs` mein service register karte ho (`builder.Services.AddScoped<IEmployeeService, EmployeeService>()`) aur controller constructor mein maang lete ho — framework khud object deta hai. Isse testing mein fake service dena aasan.

**Routing:** do tareeke — conventional (`{controller=Home}/{action=Index}/{id?}`, MVC ke liye) aur attribute routing (`[Route("api/employees")]`, API ke liye).

## 5. Normal-life example

```analogy
Restaurant (normal life)                      → ASP.NET Core MVC
Customer ka order                             → HTTP request (/Employees/Index)
Host jo table assign kare                     → Routing
Waiter                                        → Controller
Kitchen / chef                                → Service (business logic)
Recipe aur ingredients                        → Model (Employee class)
Plate pe sajana                               → View (Razor .cshtml)
Kitchen staff ki duty roster                  → DI container (Program.cs)
Order form ki checking (sahi item, quantity)  → Model validation
```

Farak: restaurant ka waiter har customer ke saath same rehta hai, lekin ASP.NET Core mein "scoped" service har request ke liye naya object hota hai — DI lifetime (Singleton / Scoped / Transient) samajhna zaroori hai.

## 6. Software development example

**Model** (`Ems.Domain/Employee.cs`):

```csharp
using System.ComponentModel.DataAnnotations;

namespace Ems.Domain;

public class Employee
{
    public int Id { get; set; }

    [Required, StringLength(100)]
    public string FullName { get; set; } = "";

    [Required, EmailAddress]
    public string Email { get; set; } = "";

    [Range(0, 10_000_000)]
    public decimal Salary { get; set; }

    public string Department { get; set; } = "";
}
```

**Service** (abhi in-memory; Data lesson mein EF Core + SQL Server):

```csharp
public interface IEmployeeService
{
    IReadOnlyList<Employee> GetAll();
    void Add(Employee employee);
}

public class InMemoryEmployeeService : IEmployeeService
{
    private readonly List<Employee> _employees =
    [
        new() { Id = 1, FullName = "Ravi Kumar", Email = "ravi@ems.local", Department = "IT", Salary = 85000 },
        new() { Id = 2, FullName = "Priya Sharma", Email = "priya@ems.local", Department = "HR", Salary = 72000 },
    ];

    public IReadOnlyList<Employee> GetAll() => _employees;

    public void Add(Employee employee)
    {
        employee.Id = _employees.Max(e => e.Id) + 1;
        _employees.Add(employee);
    }
}
```

**Registration** (`Ems.Web/Program.cs`):

```csharp
builder.Services.AddControllersWithViews();
builder.Services.AddSingleton<IEmployeeService, InMemoryEmployeeService>();
```

(In-memory list ke liye Singleton, taaki requests ke beech data bana rahe. Database wali service Scoped hogi.)

**Controller** (`Ems.Web/Controllers/EmployeesController.cs`):

```csharp
public class EmployeesController(IEmployeeService service) : Controller
{
    public IActionResult Index() => View(service.GetAll());

    [HttpGet]
    public IActionResult Create() => View(new Employee());

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Create(Employee employee)
    {
        if (!ModelState.IsValid) return View(employee);
        service.Add(employee);
        return RedirectToAction(nameof(Index));
    }
}
```

**View** (`Ems.Web/Views/Employees/Index.cshtml`):

```cshtml
@model IReadOnlyList<Ems.Domain.Employee>
<h1>Employees</h1>
<a asp-action="Create">Naya employee</a>
<table class="table">
  <thead><tr><th>Naam</th><th>Email</th><th>Department</th></tr></thead>
  <tbody>
  @foreach (var e in Model)
  {
    <tr><td>@e.FullName</td><td>@e.Email</td><td>@e.Department</td></tr>
  }
  </tbody>
</table>
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as Routing
    participant C as EmployeesController
    participant S as IEmployeeService
    participant V as Index.cshtml
    B->>R: GET /Employees
    R->>C: Index()
    C->>S: GetAll()
    S-->>C: List of Employee
    C->>V: View(employees)
    V-->>B: HTML table
```

Request routing se controller tak, controller DI se mili service se data, aur view se HTML. Controller ko pata nahi data kahan se aaya (in-memory ya SQL Server) — isi se baad mein database lagana aasan hai.

## 8. Step-by-step working process

Form submit (`POST /Employees/Create`) pe:

1. **Routing** — URL + HTTP method se `Create(Employee employee)` (HttpPost wala) action chuna.
2. **Antiforgery check** — `[ValidateAntiForgeryToken]` hidden token verify karta hai (CSRF se bachav). Razor form tag helper token apne aap daalta hai.
3. **Model binding** — form fields (`FullName`, `Email`...) `Employee` object mein bharte hain.
4. **Validation** — data annotations (`[Required]`, `[EmailAddress]`) check; result `ModelState` mein.
5. **Action logic** — invalid to wahi view errors ke saath; valid to service.Add.
6. **Result** — `RedirectToAction(nameof(Index))` → browser ko 302 redirect (Post-Redirect-Get pattern, refresh pe duplicate submit nahi).

## 9. Installation and configuration

Kuch extra install nahi. Visual Studio mein scaffolding se controller + views generate kar sakte ho: `Controllers` folder pe right-click → **Add → Controller** → "MVC Controller with views, using Entity Framework" (EF Core wale lesson ke baad). Abhi manually likhna seekho, taaki samjho kya generate hota hai.

`Program.cs` mein MVC ki default route (template mein pehle se):

```csharp
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");
```

**Hot Reload:** debugging ke dauran `.cshtml` ya C# code badal ke Hot Reload button (🔥 icon, ya Alt+F10) dabao — bahut cases mein app restart kiye bina change dikhta hai.

## 10. Practical commands and code

`Create.cshtml` (validation ke saath):

```cshtml
@model Ems.Domain.Employee
<h1>Naya employee</h1>
<form asp-action="Create" method="post">
  <div asp-validation-summary="ModelOnly"></div>
  <label asp-for="FullName"></label>
  <input asp-for="FullName" />
  <span asp-validation-for="FullName"></span>

  <label asp-for="Email"></label>
  <input asp-for="Email" />
  <span asp-validation-for="Email"></span>

  <label asp-for="Department"></label>
  <input asp-for="Department" />

  <button type="submit">Save</button>
</form>
```

```code-explain
<input asp-for="Email" /> / <span asp-validation-for="Email"></span>
1. asp-for            → Tag Helper: model property se id, name, value aur validation attributes generate
2. asp-validation-for → us property ka validation error message dikhata hai
3. form asp-action    → sahi URL + antiforgery hidden token automatically
```

CLI se chalana aur check:

```terminal
$ dotnet run --project src/Ems.Web
$ curl -s http://localhost:5090/Employees
```

(Port aapke `launchSettings.json` ke hisaab se.)

## 11. Expected output

Browser mein `/Employees`:

```text
Employees
Naya employee
Naam          Email              Department
Ravi Kumar    ravi@ems.local     IT
Priya Sharma  priya@ems.local    HR
```

Create form khaali submit karne pe:

```text
The FullName field is required.
The Email field is required.
```

Valid data submit karne pe browser `/Employees` pe redirect hota hai aur naya row dikhta hai. App restart karne pe naya row gayab — kyunki data in-memory hai (EF Core lesson mein SQL Server se permanent banayenge).

## 12. Common errors and solutions

```callout-mistake
Error: "InvalidOperationException: The view 'Index' was not found. The following locations were searched: /Views/Employees/Index.cshtml ..."
Kyun: View file galat folder / naam mein hai.
Solution: View `Views/<ControllerName without "Controller">/<ActionName>.cshtml` mein rakho.
```

```callout-mistake
Error: "Unable to resolve service for type 'IEmployeeService' while attempting to activate 'EmployeesController'"
Kyun: Service `Program.cs` mein register nahi ki.
Solution: `builder.Services.AddScoped/AddSingleton<IEmployeeService, ...>()` add karo.
```

```callout-mistake
Error: POST pe "400 Bad Request"
Kyun: `[ValidateAntiForgeryToken]` laga hai lekin form mein token nahi (plain HTML form, Tag Helper nahi).
Solution: `<form asp-action="...">` Tag Helper use karo jo token daalta hai.
```

```callout-mistake
Galti: ModelState check kiye bina data save karna
Kyun: Validation attributes sirf ModelState mein errors daalte hain, khud request nahi rokte (MVC controllers mein).
Solution: Hamesha `if (!ModelState.IsValid) return View(model);` (API controllers mein `[ApiController]` ye automatic karta hai).
```

## 13. Industry-level usage

- Controllers "thin" rakhe jaate hain — business logic services mein, taaki unit test aur reuse ho sake.
- ViewModels / DTOs: database entity seedha view ya API mein expose nahi karte (security + flexibility).
- Validation dono jagah: client-side (UX) aur server-side (security). Server-side kabhi skip nahi.
- Enterprise apps mein DI lifetimes ki galti (Scoped service ko Singleton mein inject) common production bug hai — `ValidateScopes` development mein ye pakadta hai.

## 14. Best practices

- Thin controllers, logic services mein.
- Constructor injection (primary constructor syntax `EmployeesController(IEmployeeService service)` .NET 8+ mein).
- Har POST action pe antiforgery (MVC) aur `ModelState.IsValid` check.
- Post-Redirect-Get pattern.
- Entities ki jagah ViewModels jab UI aur DB shape alag ho.
- DI lifetimes soch ke: DbContext = Scoped, stateless helpers = Singleton/Transient.

## 15. Beginner interview questions

### Q1. MVC pattern ke teen parts aur unka role?
Model (data + rules), View (UI), Controller (request handle karke model aur view ko jodna).

### Q2. ASP.NET Core mein controller ko service kaise milti hai?
Dependency injection: `Program.cs` mein `builder.Services.Add...` se register, aur controller constructor parameter mein maango.

### Q3. `[HttpPost]` aur `[ValidateAntiForgeryToken]` kyun lagate hain?
HttpPost action ko sirf POST requests ke liye limit karta hai; antiforgery token CSRF attacks se bachata hai.

### Q4. `RedirectToAction` save ke baad kyun?
Post-Redirect-Get: browser refresh karne pe form dobara submit nahi hota.

## 16. Advanced interview questions

### Q1. DI lifetimes — Singleton, Scoped, Transient mein farak aur galti ka example?
Singleton: poori app mein ek instance. Scoped: har HTTP request ke liye ek. Transient: har baar naya. Galti: Scoped DbContext ko Singleton service mein inject karna — concurrency bugs aur stale data ("captive dependency").

### Q2. `Controller` aur `ControllerBase` mein farak?
`ControllerBase` API ke liye base (no view support); `Controller` usse inherit karke View(), ViewBag, TempData jaise view features add karta hai.

### Q3. Model binding over-posting attack kya hai aur kaise rokoge?
User form mein extra fields (jaise `Salary`, `IsAdmin`) bhej ke unintended properties set kar sakta hai. Bachav: ViewModels/DTOs jisme sirf allowed fields hon, ya `[Bind]` attribute.

### Q4. `[ApiController]` attribute kya automatic karta hai?
Invalid ModelState pe automatic 400 (ProblemDetails), binding source inference ([FromBody] waghairah), attribute routing requirement.

## 17. Hands-on assignment

- [ ] `Employee` model, `IEmployeeService` + in-memory implementation banao
- [ ] `EmployeesController` (Index, Create GET/POST) aur dono views banao
- [ ] Khaali aur galat email ke saath form submit karke validation errors dekho
- [ ] Service registration hata ke error message padho, phir theek karo
- [ ] Hot Reload se view mein ek column (Salary) add karo bina app restart kiye
- [ ] Bonus: `Ems.Api` mein `EmployeesController : ControllerBase` banao jo same service se JSON return kare

## 18. Revision notes

- Model = data/rules, View = Razor UI, Controller = request handler
- MVC controller: `Controller`; API controller: `ControllerBase` + `[ApiController]`
- DI: Program.cs mein register, constructor mein inject
- Lifetimes: Singleton / Scoped (DbContext) / Transient
- Routing: conventional (MVC) aur attribute (`[Route]`, API)
- POST: antiforgery + ModelState.IsValid + Redirect (PRG)
- View location: Views/{Controller}/{Action}.cshtml
- Thin controllers, logic services mein
