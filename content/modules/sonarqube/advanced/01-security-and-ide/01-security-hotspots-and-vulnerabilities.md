---
slug: security-hotspots-and-vulnerabilities
title: Security hotspots, vulnerabilities aur taint analysis — EMS ka SQL injection
module: sonarqube
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [sonarqube-in-github-actions, connect-sql-server-and-db2]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/user-guide/security-hotspots
  - https://docs.sonarsource.com/sonarqube-community-build/feature-comparison-table/
  - https://rules.sonarsource.com/csharp/type/Security%20Hotspot/
  - https://owasp.org/Top10/
  - https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
lastVerified: 2026-12-12
---

## 1. What is it?

SonarQube security findings do tarah ke:

| | **Vulnerability (security issue)** | **Security Hotspot** |
| --- | --- | --- |
| Matlab | Analyzer ko bharosa hai ki ye exploitable problem hai | Security-sensitive code — **insaan review kare** ki safe hai ya nahi |
| Example | User input seedha SQL query tak pahunchta hai (data-flow se proven) | SQL string formatting ho rahi hai — input trusted hai ya nahi, context pe depend |
| Action | Fix karo | Review: Safe / Fixed / Acknowledged |
| Gate | "No new issues" condition | "Hotspots reviewed = 100%" condition |

**Taint analysis** (injection detection) = untrusted source (HTTP request, query string) se dangerous sink (SQL command, file path, shell) tak data-flow trace karna — kai methods / classes ke paar. Feature table (Dec 2026): injection vulnerabilities detection **Community Build mein nahi**; SonarQube Cloud (Free plan bhi) aur SonarQube Server (Developer+) mein hai.

Saath mein **secrets detection**: Community Build ke downloads page pe "basic secrets detection" likha hai (hard-coded usernames, passwords, cloud keys); custom secret patterns Enterprise / Data Center editions mein.

## 2. Why do we need it?

- EMS DB2 / SQL Server pe raw SQL bahut hai (legacy stored-proc calls, dynamic search) — SQL injection classic risk.
- Security team har PR manually review nahi kar sakti — hotspots unka focus list banate hain.
- Compliance (OWASP Top 10, PCI DSS) ke liye evidence ki "security-sensitive code review hua".
- Ek Blocker security issue = Security rating E (metrics lesson) — release pe asar.

## 3. What problem does it solve?

1. **Injection bugs early** (SQL, LDAP, path traversal, command).
2. **Review workflow** → hotspots ka owner, status, comment.
3. **Prioritisation** → vulnerability (fix) vs hotspot (review).
4. **Compliance mapping** → findings OWASP / CWE categories se (security reports Enterprise edition mein).

## 4. Simple Hinglish explanation

**Hotspot review statuses:** To review → Acknowledged (risk hai, plan ke saath), Fixed (code badla), Safe (review kiya, khatra nahi — reason likho). Acknowledged / Fixed / Safe "reviewed" ginte hain.

**C# rules jo EMS pe lagte hain:**

- `S2077` — SQL queries ki formatting security-sensitive hai (hotspot): string concatenation / interpolation se `CommandText`.
- `S3649` — Database queries injection se vulnerable nahi honi chahiye (taint vulnerability): jab analyzer prove kare ki request data SQL tak pahuncha.
- Hard-coded credentials, weak cryptography, insecure cookie settings, CORS `*` jaisi hotspots bhi.

**Fix pattern (SQL):** parameterised queries (`Db2Parameter` / `SqlParameter`), EF Core LINQ, stored procedures with parameters — kabhi user input ko SQL text mein mat jodo. Dynamic column / sort names ho to **allow-list**.

## 5. Normal-life example

```analogy
Airport X-ray: "is bag mein bomb hai" (pakka)              → Vulnerability
Airport X-ray: "liquid hai, officer khol ke dekhe"         → Security hotspot
Officer: "dawai hai, theek" / "zabt"                       → Safe / Fixed
Ek bag ki journey: check-in → belt → plane                  → Taint analysis (source → sink)
```

Farak: officer bag ek baar kholta hai; SonarQube har analysis pe naye hotspots dikhata hai aur purane reviewed ka status yaad rakhta hai.

## 6. Software development example

EMS ka insecure repository (`samples/ems-sonarqube/csharp-sample/EmployeeSearchRepository.cs`):

```csharp
// BAD: user input string concatenation se SQL — SQL injection
public Db2DataReader SearchByName(string name)
{
    var cmd = connection.CreateCommand();
    cmd.CommandText = "SELECT EMP_CODE, FIRST_NAME FROM EMS.EMPLOYEE WHERE LAST_NAME = '" + name + "'";
    return cmd.ExecuteReader();
}

// GOOD: parameter
public Db2DataReader SearchByNameSafe(string name)
{
    var cmd = connection.CreateCommand();
    cmd.CommandText = "SELECT EMP_CODE, FIRST_NAME FROM EMS.EMPLOYEE WHERE LAST_NAME = @name";
    cmd.Parameters.Add(new Db2Parameter("@name", name));
    return cmd.ExecuteReader();
}
```

Agar `name` controller ke `[FromQuery] string name` se aata hai to taint analysis (Developer+ / Cloud) ise `S3649` vulnerability ke roop mein dikhayega; Community Build pe `S2077` hotspot milega jise insaan review karega.

DB2 is course workspace mein nahi chal sakta, isliye attack ka asar **SQLite** pe same pattern ke Python script se dikhaya (`scripts/sqli_demo.py`) — DB engine alag, concept same:

```python
bad_sql = "SELECT emp_code, first_name, salary FROM employee WHERE last_name = '" + name + "'"
db.execute(bad_sql).fetchall()
db.execute("SELECT emp_code, first_name, salary FROM employee WHERE last_name = ?", (name,)).fetchall()
```

## 7. Architecture diagram

```mermaid
flowchart LR
    S["Source: HTTP query ?name=... (untrusted)"] --> C["EmployeesController.Search(name)"]
    C --> SV["EmployeeService.Find(name)"]
    SV --> R["Repository.SearchByName(name)"]
    R --> K["Sink: Db2Command.CommandText concatenation"]
    K --> V["S3649 vulnerability (taint path dikhata hai)"]
    R2["SearchByNameSafe: Db2Parameter"] --> OK["No issue"]
    K -.-> H["Community Build: S2077 hotspot → human review"]
```

Taint analysis poora raasta (secondary locations) dikhata hai; parameter use karne se sink safe ho jaata hai.

## 8. Step-by-step working process

```visual-steps
1. Project → Security Hotspots tab → filter "To review", new code pehle
2. Har hotspot: "What's the risk?", "Assess the risk", "How can I fix it?" padho
3. Code path check karo: input kahan se aata hai? validation / parameterisation hai?
4. Safe ho to "Safe" + reason comment; risk ho to fix karke "Fixed" (ya ticket ke saath Acknowledged)
5. Issues tab → Software quality: Security → vulnerabilities (taint) ke secondary locations follow karo
6. Fix: parameterised query / allow-list; unit test jo malicious input se behaviour check kare
7. Re-analyse: gate ka "hotspots reviewed 100%" aur "no new issues" green
8. Security team ke saath monthly review: Acknowledged items aur trends
```

## 9. Installation and configuration

- Hotspot review permission: "Administer Security Hotspots" project permission (security champions / leads).
- Edition features: taint (injection) — Developer+ / Cloud; security reports (OWASP / CWE / PCI DSS) aur custom secret patterns — Enterprise / Data Center (feature table). Paid features ke liye pehle zarurat likho.
- Dependency vulnerabilities (NuGet packages) SonarQube ka core analysis nahi hai — SCA ke liye `dotnet list package --vulnerable`, GitHub Dependabot alerts (Git module), ya Sonar ka Advanced Security add-on jahan licensed.
- OWASP SQL Injection Prevention Cheat Sheet team training ke liye.

## 10. Practical commands and code

Normal input aur injection payload dono se demo:

```terminal
$ python3 sqli_demo.py "Rao"
$ python3 sqli_demo.py "x' OR '1'='1"
```

Hotspots API (lab server):

```bash
curl -s -u "$SONAR_TOKEN:" "http://localhost:9000/api/hotspots/search?projectKey=ems-api&status=TO_REVIEW"
```

.NET mein NuGet vulnerabilities (SonarQube ke alawa):

```bash
dotnet list Ems.slnx package --vulnerable --include-transitive
```

## 11. Expected output

```terminal
#! recorded: Python 3 + SQLite in-memory, sqli_demo.py (course workspace, Ubuntu 24.04), 12 Dec 2026
$ python3 sqli_demo.py "Rao"
BAD  sql : SELECT emp_code, first_name, salary FROM employee WHERE last_name = 'Rao'
BAD  rows: [('E002', 'Anita', 120000)]
SAFE rows: [('E002', 'Anita', 120000)]
$ python3 sqli_demo.py "x' OR '1'='1"
BAD  sql : SELECT emp_code, first_name, salary FROM employee WHERE last_name = 'x' OR '1'='1'
BAD  rows: [('E001', 'Ravi', 90000), ('E002', 'Anita', 120000), ('E003', 'John', 75000)]
SAFE rows: []
```

Normal input pe dono same. Payload pe concatenated query ne **saare employees ki salary** de di; parameterised query ne payload ko sirf ek ajeeb last name maana aur 0 rows. Yahi bug SonarQube `S2077` / `S3649` se pehle hi pakadna chahta hai.

SonarQube UI (SIMULATED, Developer edition):

```terminal
$ # Issues → Security → Blocker
csharpsquid:S3649  Change this code to not construct SQL queries directly from user-controlled data.
  EmployeesController.cs:21  source: query parameter 'name'
  EmployeeService.cs:14      flows to Find(name)
  EmployeeSearchRepository.cs:12  sink: Db2Command.CommandText
```

## 12. Common errors and solutions

```callout-mistake
Galti: Gate pass karwane ke liye saare hotspots "Safe" mark
Kyun: Review ka matlab khatam; audit mein pakda jaata hai.
Solution: Har Safe pe concrete reason (input source, validation); security champion review.
```

```callout-mistake
Galti: Input pe `.Replace("'", "''")` karke "escape" kiya
Kyun: Encoding / DB-specific edge cases, second-order injection — escaping fragile hai.
Solution: Parameters; dynamic identifiers (column / sort) ke liye allow-list.
```

```callout-mistake
Galti: Community Build pe taint vulnerabilities expect kiye, "0 vulnerabilities" dekh ke secure maana
Kyun: Injection detection Community Build mein available nahi.
Solution: Hotspots review seriously; zarurat ho to Developer+ / Cloud; plus code review aur DAST.
```

## 13. Industry-level usage

- Security champions program: har team ka ek dev hotspots review karta hai.
- Enterprise edition ki OWASP / CWE reports audits (PCI DSS, ISO 27001) ke evidence mein.
- SAST (SonarQube) + SCA (dependencies) + secrets scanning + DAST (running app) — layered AppSec pipeline.
- Legacy apps mein pehle "taint vulnerabilities = 0" target, phir hotspots backlog.

## 14. Best practices

- Vulnerabilities turant fix; hotspots new code pe 100% review.
- Safe / Acknowledged hamesha reason ke saath.
- Data access mein ORM / parameters by default; raw SQL code review checklist mein.
- Security tests (malicious input) unit / integration tests mein.
- Edition limits team ko pata hon (taint, reports).
- Dependency aur secrets scanning alag tools se bhi.

## 15. Beginner interview questions

### Q1. Vulnerability aur security hotspot mein farak?
Vulnerability = analyzer-confirmed exploitable issue (fix); hotspot = security-sensitive code jo insaan review kare.

### Q2. Hotspot ke review statuses?
To review, Acknowledged, Fixed, Safe.

### Q3. SQL injection se kaise bachte ho?
Parameterised queries / ORM; user input ko SQL text mein concatenate nahi karna.

### Q4. Sonar way gate hotspots ke liye kya maangta hai?
New code ke 100% hotspots reviewed.

## 16. Advanced interview questions

### Q1. Taint analysis kaise kaam karta hai aur limitations kya hain?
Sources (request data), sanitizers aur sinks ke models ke saath inter-procedural data-flow trace karta hai. Limitations: unknown framework / custom wrappers (config chahiye), reflection / dynamic code, aur cross-service flows nahi dikhte.

### Q2. Dynamic `ORDER BY` column user se lena hai — safe tareeka?
Column names parameter nahi ho sakte; allow-list (enum / dictionary) se map karo aur sirf known column names SQL mein jodo; direction bhi enum se.

### Q3. Security rating E hai lekin release kal hai — kya karoge?
Severity aur exploitability triage (public endpoint? auth ke peeche?), fix ya mitigation (WAF rule, feature flag off), risk acceptance documented by security owner, aur gate bypass nahi — exception process ke through decision.

## 17. Hands-on assignment

- [ ] `sqli_demo.py` chala ke payload ka asar khud dekho, ek aur payload try karo
- [ ] EMS code mein `CommandText = ... +` / `$"..."` search karke list banao
- [ ] Har jagah parameterised query mein convert karo, tests likho
- [ ] Lab SonarQube pe hotspots review karo (Safe / Fixed reasons ke saath)
- [ ] `dotnet list package --vulnerable` chala ke result note karo

## 18. Revision notes

- Vulnerability (fix) vs Hotspot (review: Acknowledged / Fixed / Safe)
- Taint = source → sink data-flow; Community Build mein nahi, Cloud (Free bhi) + Server Developer+ mein
- C#: S2077 (SQL formatting hotspot), S3649 (SQL injection taint)
- Fix: parameters / ORM; identifiers ke liye allow-list
- Recorded: `x' OR '1'='1` ne concatenation se saari salaries di, parameter ne 0 rows
- SAST + SCA + secrets + DAST layers
