---
slug: create-web-api
title: EMS ke liye Web API banana (CRUD + OpenAPI)
module: visual-studio
difficulty: intermediate
order: 2
estimatedMinutes: 55
prerequisites: [connect-sql-server-and-db2]
projectStep: 2
officialDocs:
  - https://learn.microsoft.com/en-us/aspnet/core/web-api/
  - https://learn.microsoft.com/en-us/aspnet/core/web-api/action-return-types
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview
  - https://learn.microsoft.com/en-us/aspnet/core/test/http-files
lastVerified: 2026-12-10
---

## 1. What is it?

**Web API** HTTP endpoints ka set hai jo data (JSON) lete-dete hain. REST style mein resources (jaise `employees`) pe HTTP methods se kaam hota hai:

| Method | URL | Kaam | Success status |
| --- | --- | --- | --- |
| GET | `/api/employees` | List | 200 OK |
| GET | `/api/employees/5` | Ek employee | 200 OK / 404 Not Found |
| POST | `/api/employees` | Naya banao | 201 Created |
| PUT | `/api/employees/5` | Poora update | 204 No Content |
| DELETE | `/api/employees/5` | Delete | 204 No Content |

ASP.NET Core mein API controller `ControllerBase` se inherit karta hai aur `[ApiController]` attribute lagata hai. Is lesson mein EMS ka `EmployeesController` banega jo SQL Server (EF Core) se data deta hai, aur Visual Studio ke **.http files** aur built-in **OpenAPI** se test hoga.

## 2. Why do we need it?

EMS ka backend (`Ems.Api`) Web API hai. Aage ke saare DevOps steps isi API pe hain:

- Docker image isi ki banegi.
- CI pipeline isi ke unit tests chalayegi.
- Kubernetes isi ke health endpoints probe karega.
- Prometheus isi ke metrics scrape karega.

Achhi API design (sahi status codes, validation, DTOs) se monitoring aur troubleshooting bhi aasan hoti hai — 500 aur 400 ka farak alerts mein bahut matter karta hai.

## 3. What problem does it solve?

1. **Multiple clients** — MVC app, mobile, React, doosri services — sab ek API use karein.
2. **Clear contract** — OpenAPI document batata hai kaunse endpoints, kya input/output.
3. **Validation consistency** — `[ApiController]` invalid input pe automatic 400 + ProblemDetails.
4. **Separation** — frontend aur backend alag deploy/scale.

## 4. Simple Hinglish explanation

API ko ek **bank ka counter** samjho:

- Har counter ka kaam fixed hai (endpoint): "cash jama", "balance check".
- Form bharna padta hai sahi format mein (request body / DTO); galat bhara to counter wapas kar deta hai (400 Bad Request).
- Account hi nahi mila → "ye account exist nahi karta" (404).
- Kaam ho gaya → receipt (201 Created + Location header) ya "done" (204).
- Bank ka system hi down → 500 (server error) — ye user ki galti nahi.

**DTO (Data Transfer Object):** API ka input/output shape, database entity se alag. Example: create request mein `Id` nahi aana chahiye (database banata hai), aur response mein internal fields nahi jaane chahiye. Isse over-posting attack aur accidental data leak dono rukte hain.

**Async:** database calls `async/await` ke saath — thread wait karte hue block nahi hota, server zyada requests handle karta hai.

## 5. Normal-life example

```analogy
Bank (normal life)                         → Web API
Counter ka kaam                            → Endpoint (GET /api/employees)
Bharne wala form                           → Request DTO
Galat form wapas                           → 400 Bad Request (validation)
"Account nahi mila"                        → 404 Not Found
Naye account ki passbook                   → 201 Created + Location header
"Kaam ho gaya", kuch dene ko nahi          → 204 No Content
Bank ka server down                        → 500 Internal Server Error
Bank ki service list board pe              → OpenAPI document
```

Farak: bank counter pe insaan judgement le sakta hai; API ko har case ka status code pehle se design karna padta hai — client (aur monitoring) unhi pe depend karta hai.

## 6. Software development example

**DTOs** (`Ems.Api/Contracts/EmployeeDtos.cs`):

```csharp
using System.ComponentModel.DataAnnotations;

public record CreateEmployeeRequest(
    [property: Required, StringLength(100)] string FullName,
    [property: Required, EmailAddress] string Email,
    [property: Range(0, 10_000_000)] decimal Salary,
    [property: Required] string Department);

public record EmployeeResponse(int Id, string FullName, string Email, string Department);
```

**Controller** (`Ems.Api/Controllers/EmployeesController.cs`):

```csharp
[ApiController]
[Route("api/employees")]
public class EmployeesController(EmsDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IEnumerable<EmployeeResponse>> GetAll(CancellationToken ct) =>
        await db.Employees.AsNoTracking()
            .OrderBy(e => e.FullName)
            .Select(e => new EmployeeResponse(e.Id, e.FullName, e.Email, e.Department))
            .ToListAsync(ct);

    [HttpGet("{id:int}")]
    public async Task<ActionResult<EmployeeResponse>> GetById(int id, CancellationToken ct)
    {
        var e = await db.Employees.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (e is null) return NotFound();
        return new EmployeeResponse(e.Id, e.FullName, e.Email, e.Department);
    }

    [HttpPost]
    public async Task<ActionResult<EmployeeResponse>> Create(CreateEmployeeRequest req, CancellationToken ct)
    {
        if (await db.Employees.AnyAsync(x => x.Email == req.Email, ct))
            return Conflict(new ProblemDetails { Title = "Is email ka employee pehle se hai." });

        var e = new Employee { FullName = req.FullName, Email = req.Email, Salary = req.Salary, Department = req.Department };
        db.Employees.Add(e);
        await db.SaveChangesAsync(ct);

        var body = new EmployeeResponse(e.Id, e.FullName, e.Email, e.Department);
        return CreatedAtAction(nameof(GetById), new { id = e.Id }, body);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var deleted = await db.Employees.Where(x => x.Id == id).ExecuteDeleteAsync(ct);
        return deleted == 0 ? NotFound() : NoContent();
    }
}
```

(Simplicity ke liye controller seedha DbContext use kar raha hai; bade projects mein service layer — pichhla lesson.)

**Program.cs** mein `builder.Services.AddControllers();`, `builder.Services.AddOpenApi();`, `app.MapOpenApi();` (development), `app.MapControllers();` — template se pehle se.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant Client as Client (.http)
    participant MW as Middleware
    participant AC as EmployeesController
    participant DB as DbContext + SQL
    Client->>MW: POST /api/employees (JSON)
    MW->>AC: Routing + model binding
    AC-->>Client: 400 (validation fail)
    AC->>DB: Email exists?
    DB-->>AC: false
    AC->>DB: Add + SaveChanges
    DB-->>AC: Id = 3
    AC-->>Client: 201 Created + Location
```

Request middleware aur routing se controller tak aati hai. `[ApiController]` invalid input pe controller code chalne se pehle hi 400 lauta deta hai. Valid request pe duplicate check, insert, aur 201 Created ke saath naye resource ka URL.

## 8. Step-by-step working process

POST request pe:

1. Kestrel request receive → middleware (HTTPS redirection, auth...).
2. Routing: `POST api/employees` → `Create` action.
3. Model binding: JSON body → `CreateEmployeeRequest` (`[ApiController]` complex types ko body se maanta hai).
4. Validation: data annotations; fail → automatic **400** with `ValidationProblemDetails`.
5. Action: business checks (duplicate email → 409 Conflict), insert.
6. `CreatedAtAction` → **201**, `Location` header (`/api/employees/3`), body JSON.
7. Response serialization (System.Text.Json, camelCase).

## 9. Installation and configuration

**.http files (Visual Studio built-in):** project mein `Ems.Api.http` file (template ke saath aati hai) — requests likho aur "Send request" link dabao. Postman ki zaroorat nahi, aur file Git mein commit hoti hai (team ke saath share).

```http
@baseUrl = http://localhost:5080

### List
GET {{baseUrl}}/api/employees

### Create
POST {{baseUrl}}/api/employees
Content-Type: application/json

{
  "fullName": "Ravi Kumar",
  "email": "ravi@ems.local",
  "salary": 85000,
  "department": "IT"
}

### Invalid (validation check)
POST {{baseUrl}}/api/employees
Content-Type: application/json

{ "fullName": "", "email": "not-an-email", "salary": -5, "department": "" }
```

`@baseUrl` ka port apne `launchSettings.json` se match karo. Visual Studio ka **Endpoints Explorer** (View → Other Windows) API ke saare endpoints list karta hai aur unke liye requests generate kar sakta hai.

## 10. Practical commands and code

CLI se test (PowerShell mein `curl.exe` likho, kyunki `curl` PowerShell alias hai):

```terminal
$ curl.exe -s http://localhost:5080/api/employees
$ curl.exe -s -i -X POST http://localhost:5080/api/employees -H "Content-Type: application/json" -d "{\"fullName\":\"Priya Sharma\",\"email\":\"priya@ems.local\",\"salary\":72000,\"department\":\"HR\"}"
$ curl.exe -s -i http://localhost:5080/api/employees/999
```

```code-explain
curl.exe -s -i -X POST <url> -H "Content-Type: application/json" -d "<json>"
1. -s       → silent (progress bar nahi)
2. -i       → response headers bhi dikhao (status code, Location)
3. -X POST  → HTTP method
4. -H       → header: body JSON hai
5. -d       → request body
```

OpenAPI document:

```terminal
$ curl.exe -s http://localhost:5080/openapi/v1.json
```

## 11. Expected output

POST ka response (`-i` ke saath, kuch aisa):

```text
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Location: http://localhost:5080/api/employees/2

{"id":2,"fullName":"Priya Sharma","email":"priya@ems.local","department":"HR"}
```

Invalid request ka response:

```text
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8

{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.1","title":"One or more validation errors occurred.","status":400,"errors":{"Email":["The Email field is not a valid e-mail address."],"FullName":["The FullName field is required."], ...}}
```

`GET /api/employees/999`:

```text
HTTP/1.1 404 Not Found
```

Response mein `salary` nahi hai — DTO ki wajah se (design choice). Exact JSON formatting aur `type` URL .NET version ke hisaab se thoda alag ho sakta hai.

## 12. Common errors and solutions

```callout-mistake
Error: 415 Unsupported Media Type
Kyun: Request mein `Content-Type: application/json` header nahi.
Solution: Header add karo (.http file / curl -H).
```

```callout-mistake
Galti: Har error pe 500 ya 200 return karna
Kyun: Status codes ka design nahi socha.
Solution: Not found → 404, invalid input → 400, duplicate → 409, success create → 201; 500 sirf unexpected server failures — monitoring alerts isi pe depend karte hain.
```

```callout-mistake
Galti: Entity (Employee) seedha API se lena aur dena
Kyun: Over-posting (client Id / Salary set kar de) aur internal fields leak.
Solution: Request/Response DTOs.
```

```callout-mistake
Error: PowerShell mein curl JSON ke saath ajeeb errors
Kyun: PowerShell ka `curl` alias Invoke-WebRequest hai, aur quotes ka escaping alag hai.
Solution: `curl.exe` likho, ya Visual Studio ki .http file use karo.
```

## 13. Industry-level usage

- **ProblemDetails** (RFC 9457 style) standard error format — clients aur logs consistent.
- API versioning (`/api/v1/...` ya headers) — breaking changes ke liye.
- OpenAPI document se client SDK generate karna aur contract tests.
- Health endpoints (`/health/live`, `/health/ready`) aur metrics (`/metrics`) API ke saath — Kubernetes aur Prometheus modules mein.
- Pagination (`?page=1&pageSize=50`) lists ke liye — 1 lakh employees ek response mein nahi.

## 14. Best practices

- `[ApiController]` + attribute routing + DTOs.
- Sahi status codes; `CreatedAtAction` POST pe.
- Async + `CancellationToken` har DB call pe.
- `AsNoTracking()` aur projection (`Select`) read endpoints pe.
- .http files repo mein — manual tests reproducible.
- Validation server-side hamesha; business rules (duplicate email) explicit.

## 15. Beginner interview questions

### Q1. REST mein GET, POST, PUT, DELETE ka use?
GET read, POST create, PUT update (replace), DELETE remove.

### Q2. `[ApiController]` attribute kya karta hai?
Automatic model validation (400 ProblemDetails), binding source inference, attribute routing requirement.

### Q3. 201 Created ke saath Location header kyun?
Client ko naye resource ka URL batane ke liye (`/api/employees/2`).

### Q4. Visual Studio mein API test karne ka built-in tareeka?
`.http` files (Send request) aur Endpoints Explorer.

## 16. Advanced interview questions

### Q1. DTO aur entity alag kyun rakhte hain?
Over-posting se bachav, internal/sensitive fields leak na hon, API contract database schema se independent rahe (DB badle to API na toote), aur validation API ke hisaab se.

### Q2. 400, 404, 409, 500 mein farak aur monitoring pe asar?
400 client input galat, 404 resource nahi, 409 conflict (duplicate / state), 500 server failure. Alerts aksar 5xx rate pe hote hain; 4xx ko 500 bana diya to false alarms, 500 ko 200 bana diya to real failures chhup jaate hain.

### Q3. CancellationToken ka API mein kya fayda?
Client ne request cancel ki (browser band, timeout) to database query bhi cancel ho jati hai — server resources bachte hain.

### Q4. Bulk delete ke liye `ExecuteDeleteAsync` aur load-then-Remove mein farak?
ExecuteDeleteAsync seedha `DELETE ... WHERE` SQL chalata hai (ek round trip, entities load nahi). Load + Remove + SaveChanges entities ko memory mein laata hai — chhote cases mein theek, bulk mein slow.

## 17. Hands-on assignment

- [ ] `EmployeesController` (GET all, GET by id, POST, DELETE) EF Core ke saath banao
- [ ] Request/Response DTOs banao; Salary response mein mat bhejo
- [ ] `Ems.Api.http` mein valid, invalid aur duplicate requests likh ke chalao; status codes note karo
- [ ] `/openapi/v1.json` kholo aur apne endpoints dhundo
- [ ] PUT endpoint khud likho (404 agar nahi mila, 204 success)
- [ ] Bonus: `GET /api/employees?department=IT` filter add karo

## 18. Revision notes

- Web API = HTTP + JSON; `ControllerBase` + `[ApiController]` + `[Route]`
- Status: 200, 201 (+Location), 204, 400, 404, 409, 500
- DTOs entity se alag (over-posting, leak, contract)
- `[ApiController]` invalid input pe automatic 400 ProblemDetails
- Async + CancellationToken; AsNoTracking + Select for reads
- Testing: .http files, Endpoints Explorer, curl.exe
- OpenAPI: `/openapi/v1.json`
- EMS backend = ye API; aage Docker, CI, Kubernetes isi pe
