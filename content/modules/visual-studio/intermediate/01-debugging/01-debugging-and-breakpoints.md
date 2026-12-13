---
slug: debugging-and-breakpoints
title: Debugging aur Breakpoints — professional tareeka
module: visual-studio
difficulty: intermediate
order: 1
estimatedMinutes: 55
prerequisites: [mvc-controllers-models-views]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/visualstudio/debugger/debugger-feature-tour
  - https://learn.microsoft.com/en-us/visualstudio/debugger/using-breakpoints
  - https://learn.microsoft.com/en-us/visualstudio/debugger/managing-exceptions-with-the-debugger
lastVerified: 2026-12-10
---

## 1. What is it?

**Debugging** ka matlab hai chalti hui app ko rok ke uske andar dekhna — variables ki values, kaunsi line chal rahi hai, kis method ne kisko call kiya — taaki bug ki asli wajah mile.

Visual Studio debugger ke main tools:

| Tool | Kaam |
| --- | --- |
| **Breakpoint** (F9) | Is line pe execution roko |
| **Conditional breakpoint** | Sirf jab condition true ho (jaise `employee.Id == 42`) |
| **Tracepoint** (Actions) | Roke bina Output window mein message log karo |
| **Step Over / Into / Out** (F10 / F11 / Shift+F11) | Line by line chalana |
| **Locals / Autos / Watch** | Variables ki values |
| **Call Stack** | Kis raaste se is line tak pahunche |
| **Immediate Window** | Paused state mein C# expressions chalana |
| **Exception Settings** | Exception throw hote hi rokna |
| **Diagnostic Tools** | Memory / CPU live graph |

## 2. Why do we need it?

`Console.WriteLine` aur log statements se debugging slow hai — har baar code badlo, rebuild, run. Debugger se aap ek hi run mein poori state dekh sakte ho.

DevOps ke context mein: production mein debugger attach nahi karte, wahan logs aur metrics kaam aate hain (Docker troubleshooting aur Monitoring modules). Lekin local aur test environments mein debugger sabse fast tareeka hai bug **reproduce aur samajhne** ka — aur achhi debugging skill se aap samajhte ho ki production mein kaunse logs chahiye.

## 3. What problem does it solve?

1. **"Value kahan galat hui?"** — Watch aur step through se exact line milti hai.
2. **Intermittent bugs** — conditional breakpoints sirf problem wale case pe rokte hain (10,000 employees mein se ek).
3. **Swallowed exceptions** — Exception Settings se exception throw hote hi pakad sakte ho, chahe kahin `catch` mein chhupi ho.
4. **Performance hints** — Diagnostic Tools mein memory badhti dikhe to leak ka shak.
5. **Unknown codebase** — Call Stack se samajh aata hai code kaise flow karta hai.

## 4. Simple Hinglish explanation

Debugger ko **cricket match ki replay** samjho. Live match (app run) mein sab bahut fast hota hai. Replay mein aap:

- kisi bhi ball pe **pause** kar sakte ho (breakpoint),
- **frame by frame** dekh sakte ho (F10 / F11),
- **scorecard** dekh sakte ho — kis player ke kitne run (Locals / Watch),
- dekh sakte ho **ye ball kis over mein, kis bowler ne** (Call Stack),
- aur "sirf wicket wali balls dikhao" filter (conditional breakpoint).

**Step commands samjho:**

- **F10 Step Over** — current line chalao; agar method call hai to uske andar mat jao.
- **F11 Step Into** — method call ke andar jao.
- **Shift+F11 Step Out** — current method khatam karke caller pe wapas.
- **F5 Continue** — agle breakpoint tak chalao.

**Debug vs Release:** debugging Debug configuration mein hoti hai — compiler optimizations off hote hain, isliye har line aur variable debugger ko sahi dikhta hai. Release build mein optimizations ki wajah se kuch variables "optimized away" ho sakte hain.

## 5. Normal-life example

```analogy
Cricket replay (normal life)                → Visual Studio debugger
Pause button                                → Breakpoint (F9)
"Sirf wicket wali balls dikhao"             → Conditional breakpoint
Commentator jo bina roke note likhe         → Tracepoint
Frame by frame                              → F10 / F11
Scorecard                                   → Locals / Watch
Is over ki history                          → Call Stack
Third umpire ka review                      → Immediate Window (expression evaluate)
```

Farak: replay mein aap match badal nahi sakte, lekin debugger mein Locals / Immediate Window se variable ki value badal ke "what if" test kar sakte ho (dhyan se — side effects ho sakte hain).

## 6. Software development example

**Bug report:** EMS mein "Salary hike" feature — kuch employees ki nayi salary negative aa rahi hai.

Code:

```csharp
public decimal CalculateNewSalary(Employee e, decimal hikePercent)
{
    var hike = e.Salary * hikePercent / 100;
    var deduction = GetPenalty(e);
    return e.Salary + hike - deduction;
}
```

Debugging steps:

1. `return` line pe breakpoint (F9). Right-click → **Conditions** → `e.Salary + hike - deduction < 0` → sirf negative cases pe rukega.
2. F5 se app chalao, hike process trigger karo.
3. Breakpoint hit: **Locals** mein `deduction = 120000`, `e.Salary = 45000`. Penalty salary se zyada!
4. **Call Stack** dekha: `SalaryController.ApplyHike` → `SalaryService.CalculateNewSalary`.
5. `GetPenalty(e)` pe dobara breakpoint, F11 se andar gaye — penalty **annual** amount return ho raha hai, jabki salary **monthly** hai. Units ka bug!
6. Fix: penalty ko monthly mein convert, aur ek unit test jo is case ko cover kare (Testing lesson).

Bina conditional breakpoint ke aapko hazaar employees ke liye F5 dabana padta.

## 7. Architecture diagram

```mermaid
flowchart LR
    F5["F5: Start Debugging"] --> BUILD["Debug build<br/>(+ .pdb symbols)"]
    BUILD --> RUN["App process (Kestrel)"]
    VSD["VS Debugger"] -. "attach" .-> RUN
    RUN -- "breakpoint hit / exception" --> PAUSE["Paused state"]
    PAUSE --> W["Locals / Watch"]
    PAUSE --> CS["Call Stack"]
    PAUSE --> IW["Immediate Window"]
    PAUSE -- "F10 / F11 / F5" --> RUN
    PDB[".pdb file<br/>(code line ↔ machine code map)"] --> VSD
```

F5 Debug build banata hai jisme `.pdb` symbol files hoti hain — ye debugger ko batati hain ki compiled code ki kaunsi instruction source ki kaunsi line hai. Debugger process se attach hota hai aur breakpoint / exception pe process ko pause karke state dikhata hai.

## 8. Step-by-step working process

1. **Debug build** — compiler optimizations off, `.pdb` (Program Database) symbol file banti hai.
2. **Launch + attach** — VS app start karke debugger jodta hai (ya **Debug → Attach to Process** se already chalti app se).
3. **Breakpoints set** — debugger har breakpoint line ke liye process mein ek trap lagata hai.
4. **Hit** — execution us line tak pahunchi → saare threads pause → VS window aage aati hai, yellow arrow current line pe.
5. **Inspect** — Locals/Watch values runtime memory se padhi jaati hain.
6. **Continue / step** — trap hata ke aage chalao.
7. **Stop (Shift+F5)** — debugging band, process khatam.

## 9. Installation and configuration

Kuch extra install nahi. Useful settings:

- **Just My Code** (Tools → Options → Debugging → General) — default on; sirf aapka code step karta hai, framework ka nahi. Framework ke andar debug karna ho to off karo aur Microsoft symbol servers enable karo.
- **Exception Settings** (Debug → Windows → Exception Settings, Ctrl+Alt+E) — "Common Language Runtime Exceptions" tick karo to har .NET exception throw hote hi rukega (chahe baad mein catch ho).
- **Diagnostic Tools** (Debug → Windows → Show Diagnostic Tools) — debugging ke time memory/CPU graph.

**Docker container mein debugging:** Visual Studio ke "Container (Dockerfile)" launch profile se F5 karne pe VS container ke andar debugger attach karta hai — breakpoints same tarike se kaam karte hain.

## 10. Practical commands and code

Debugging Visual Studio UI ka kaam hai, lekin kuch code-level tools bhi hain:

```csharp
using System.Diagnostics;

public IActionResult Details(int id)
{
    Debug.WriteLine($"Details called with id={id}");   // sirf Debug build mein, Output window mein

    if (id == 42)
    {
        Debugger.Break();   // yahan code se breakpoint — debugger attached ho to rukega
    }

    var employee = service.GetById(id);
    return employee is null ? NotFound() : View(employee);
}
```

```code-explain
Debug.WriteLine(...) / Debugger.Break()
1. Debug.WriteLine → Output window mein message; Release build mein compile hi nahi hota
2. Debugger.Break  → programmatic breakpoint; production code mein mat chhodo
3. Tracepoint      → yahi kaam bina code badle: breakpoint → Actions → "Log a message" → {id} likh ke Continue execution tick
```

Immediate Window mein (paused state mein, Debug → Windows → Immediate):

```csharp
employee.FullName
service.GetAll().Count(e => e.Department == "IT")
employee.Salary = 50000
```

Command line pe chalti app se attach (jab app VS se start nahi hui) — process ID nikalna:

```terminal
$ Get-Process -Name Ems.Api | Select-Object Id, ProcessName
```

Phir Visual Studio: **Debug → Attach to Process (Ctrl+Alt+P)** → us ID wala process.

## 11. Expected output

Tracepoint message ("Details called with id={id}") Output window (Debug pane) mein kuch aisa:

```text
Details called with id=42
```

Conditional breakpoint ki tooltip mein condition dikhegi, aur sirf condition true hone pe red circle pe "+" wala icon wala breakpoint hit hoga.

Immediate Window mein `service.GetAll().Count(e => e.Department == "IT")` ka output ek number (jaise `1`) hoga. Exception Settings mein CLR exceptions on hon to `NullReferenceException` jaisi exception throw hote hi "Exception Thrown" dialog aayega — exact line aur message ke saath.

`Get-Process` output:

```text
   Id ProcessName
   -- -----------
14236 Ems.Api
```

## 12. Common errors and solutions

```callout-mistake
Error: Breakpoint hollow (khaali circle) — "The breakpoint will not currently be hit. No symbols have been loaded for this document"
Kyun: Release build chal raha hai, purani DLL chal rahi hai, ya galat process attach hai.
Solution: Debug configuration choose karo, Rebuild, aur sahi startup project / process confirm karo.
```

```callout-mistake
Galti: Locals mein value "optimized away" / "Cannot evaluate expression because the code of the current method is optimized"
Kyun: Release build (optimizations on) debug ho raha hai.
Solution: Debugging Debug configuration mein karo.
```

```callout-mistake
Galti: Exception catch mein swallow ho rahi hai aur pata nahi chalta kahan aayi
Kyun: Debugger default mein sirf unhandled exceptions pe rukta hai.
Solution: Exception Settings mein "Common Language Runtime Exceptions" tick karo.
```

```callout-mistake
Galti: Debugger.Break() ya Debug-only hacks production code mein chhod dena
Kyun: Code review skip.
Solution: Tracepoints use karo (code change nahi hota); code review checklist mein Debugger.Break search.
```

## 13. Industry-level usage

- Local / dev environment: Visual Studio debugger primary tool.
- Test / staging: **Remote debugging** (remote tools) ya containers mein VS container tools — carefully, kyunki process pause hone se doosre users affect hote hain.
- Production: debugger nahi — structured logs, traces (Application Insights), metrics, aur zaroorat pe **memory dumps** (`dotnet-dump`) jinhe baad mein Visual Studio mein khol ke analyse karte hain.
- Bug fix ke baad us scenario ka unit test likhna standard practice hai, taaki bug wapas na aaye (regression).

## 14. Best practices

- Bug fix se pehle reproduce karo; debugger se root cause dhoondo, sirf symptom nahi.
- Conditional breakpoints aur tracepoints use karo, code mein temporary `Console.WriteLine` mat bharo.
- Exception Settings se first-chance exceptions dekho.
- Debug configuration mein debug karo.
- Fix ke saath regression unit test.
- Production mein debugger attach mat karo — logs / dumps use karo.

## 15. Beginner interview questions

### Q1. Breakpoint kya hai aur kaise lagate hain?
Code ki line jahan debugger execution rok deta hai. Line pe F9 dabao ya left margin pe click karo.

### Q2. F10 aur F11 mein farak?
F10 (Step Over) current line chalata hai bina method ke andar gaye; F11 (Step Into) method call ke andar jata hai.

### Q3. Call Stack window kya dikhata hai?
Current line tak pahunchne ka method calls ka chain — kisne kisko call kiya.

### Q4. Watch window ka use?
Specific variables ya expressions ki values track karna jab code step karte ho.

## 16. Advanced interview questions

### Q1. Conditional breakpoint aur tracepoint ka use case batao.
Conditional: sirf specific data pe rokna (jaise `id == 42` ya `total < 0`) — bade loops mein. Tracepoint: execution roke bina message log karna — timing-sensitive code ya production-like flows mein jahan pause se behaviour badal jata hai.

### Q2. .pdb files kya hain aur deployment mein unka kya karte ho?
Program database: compiled code ko source lines se map karti hain (debugging aur stack traces mein line numbers). Release builds mein bhi generate karte hain (portable PDB), aur symbol server / artifacts mein store karte hain taaki production crash dumps analyse ho sakein; aksar app ke saath ship nahi karte ya embed karte hain — team policy.

### Q3. Production issue jo local pe reproduce nahi hota — approach?
Logs aur traces se request ka path, correlation IDs; same data/config ke saath staging pe reproduce; zaroorat ho to `dotnet-dump`/`dotnet-trace` se dump/trace lekar Visual Studio mein analyse; feature flags se extra logging.

### Q4. First-chance aur unhandled exception mein farak?
First-chance: exception throw hote hi debugger ko notification, catch hone se pehle. Unhandled: kisi catch ne handle nahi kiya, app crash ya error response. Exception Settings se first-chance pe rokna swallowed bugs pakadta hai.

## 17. Hands-on assignment

- [ ] EMS Web mein `Index` action pe breakpoint lagao, F10/F11 se service ke andar jao, Locals aur Call Stack ka screenshot lo
- [ ] Ek conditional breakpoint (`e.Department == "HR"`) loop mein lagao
- [ ] Tracepoint se `{employee.FullName}` log karo bina code badle
- [ ] Jaan-boojh ke `null` reference bug daalo, ek `try/catch` se swallow karo, phir Exception Settings se pakdo
- [ ] Immediate Window mein ek LINQ query chalao
- [ ] `Ctrl+F5` se app chalao aur Attach to Process (Ctrl+Alt+P) se debugger jodo

## 18. Revision notes

- F9 breakpoint, F5 start/continue, F10 over, F11 into, Shift+F11 out, Shift+F5 stop
- Conditional breakpoint = sirf condition pe; tracepoint = roke bina log
- Locals / Autos / Watch values; Call Stack path; Immediate Window expressions
- Exception Settings → CLR exceptions = throw pe hi roko
- Debug build + .pdb symbols; Release mein variables optimized away
- Attach to Process (Ctrl+Alt+P) chalti app ke liye
- Production: debugger nahi, logs / traces / dumps
- Har bug fix ke saath regression test
