---
slug: find-sed-awk-jq
title: find, sed, awk aur jq — files dhoondhna aur text badalna
module: linux
difficulty: intermediate
order: 2
estimatedMinutes: 50
prerequisites: [pipes-redirection-and-grep]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/findutils/manual/html_mono/find.html
  - https://www.gnu.org/software/sed/manual/sed.html
  - https://www.gnu.org/software/gawk/manual/gawk.html
  - https://jqlang.org/manual/
lastVerified: 2026-12-10
---

## 1. What is it?

Chaar power tools:

| Tool | Kaam | Example |
| --- | --- | --- |
| `find` | Files/folders dhoondhna (naam, type, size, time) aur un pe action | `find . -name "*.cs"` |
| `xargs` | Input lines ko doosre command ke arguments banana | `find ... \| xargs grep -l TODO` |
| `sed` | Stream editor — text replace/delete, lines print | `sed 's/localhost/db/'` |
| `awk` | Columns/fields wala text process, calculations | `awk '$6 == 500 {print $5}'` |
| `jq` | JSON padhna/filter karna/badalna | `jq '.ConnectionStrings.Ems'` |

`sed -i` file ko **in-place** badalta hai — CI/CD mein config placeholders replace karne ke liye common (lekin dhyan se).

## 2. Why do we need it?

- "Kaunsi log files 7 din se purani hain? Delete karo" → `find -mtime +7 -delete`.
- Deploy script mein `appsettings.json` ka port / connection string environment ke hisaab se badalna → `sed -i` ya `jq`.
- Log se average latency, slow requests → `awk`.
- Kubernetes / Azure CLI / GitHub API JSON output deti hain → `jq` se specific field.
- Repo mein saari `.csproj` files dhoondh ke unka TargetFramework check → `find` + `grep`.

## 3. What problem does it solve?

1. **Files kahan hain** (deep folder trees) → find.
2. **Bulk actions** (delete, chmod, grep across files) → find -exec / xargs.
3. **Config edit bina editor** (scripts/pipelines) → sed, jq.
4. **Column calculations** (sum, avg, filter by value) → awk.
5. **JSON parsing in shell** → jq (grep se JSON parse karna fragile hai).

## 4. Simple Hinglish explanation

- **find** = ghar mein dhoondhne wala jo rules samajhta hai: "naam `.log` se khatam, 1 hafte se purana, 10 MB se bada" — aur mile to us pe kaam bhi kar de (`-delete`, `-exec`).
- **xargs** = list ko ek-ek karke (ya batch mein) kisi worker ko dena.
- **sed** = "find and replace" machine jo text ki stream pe chalti hai: `s/purana/naya/` (pehla match), `s/purana/naya/g` (har match).
- **awk** = Excel jaisa: har line ek row, spaces se columns (`$1`, `$2` ... `$NF` = aakhri), condition + action: `condition {action}`. `END {}` block saari lines ke baad (totals).
- **jq** = JSON ka GPS: `.ConnectionStrings.Ems` path se seedha value.

**find ke common tests:**

| Test | Matlab |
| --- | --- |
| `-name "*.log"` | Naam pattern (case-sensitive; `-iname` insensitive) |
| `-type f` / `-type d` | File / directory |
| `-mtime +7` | 7 din se zyada purana (modified) |
| `-mmin -60` | Pichhle 60 minute mein modified |
| `-size +100M` | 100 MB se bada |
| `-exec cmd {} +` | Mili files pe command |
| `-delete` | Delete (sabse aakhir mein rakho!) |

## 5. Normal-life example

```analogy
Normal life                                       → Tool
Ghar mein "purani, badi, .log files" dhoondhna    → find
Mili cheezon ki list ek helper ko dena            → xargs
Word document ka Find & Replace                   → sed
Excel sheet: column filter + SUM/AVERAGE          → awk
Google Maps pe exact address se jagah             → jq '.a.b.c'
```

Farak: Find & Replace mein undo hota hai; `sed -i` aur `find -delete` mein undo nahi — pehle bina `-i` / bina `-delete` chala ke output dekho.

## 6. Software development example

**1. Cleanup — 7 din purani logs:**

```bash
find /var/log/ems -type f -name "*.log" -mtime +7 -print     # pehle dekho
find /var/log/ems -type f -name "*.log" -mtime +7 -delete    # phir delete
```

**2. Deploy-time config change (CI/CD):**

```bash
# simple text replace
sed -i 's/"Port": 8080/"Port": 9090/' src/Ems.Api/appsettings.json
# JSON-safe (jq): value replace karke nayi file
jq '.ConnectionStrings.Ems = "Server=prod-sql;Database=EmsDb"' appsettings.json > tmp.json && mv tmp.json appsettings.json
```

(Real projects mein ASP.NET Core environment variables — `ConnectionStrings__Ems` — se override zyada clean hai; file edit tab jab tool ko file hi chahiye.)

**3. Log analytics (awk):**

```bash
# 500 errors: time, endpoint, latency
awk '$6 == 500 {print $2, $5, $7}' logs/app.log
# average latency (sirf request lines)
awk '$4 ~ /^(GET|POST)$/ {gsub("ms","",$7); sum+=$7; n++} END {printf "avg=%.1fms over %d requests\n", sum/n, n}' logs/app.log
```

**4. Azure CLI / kubectl JSON (aage ke modules):**

```bash
kubectl get pods -o json | jq -r '.items[] | "\(.metadata.name) \(.status.phase)"'
```

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Find["Files level"]
        F1["find src -name '*.cs'"] --> X["xargs grep -l TODO"]
        F2["find logs -mtime +7"] --> D["-delete / -exec gzip {} +"]
    end
    subgraph Text["Text level"]
        L[("app.log")] --> AWK["awk: fields filter + sum/avg"]
        C[("appsettings.json")] --> SED["sed -i: text replace"]
        C --> JQ["jq: JSON path read/update"]
    end
```

find + xargs files ke level pe kaam karte hain (kaunsi files, un pe kya action). sed, awk, jq file ke andar ke text pe: sed replace, awk columns/calculations, jq JSON-aware read/update.

## 8. Step-by-step working process

1. **find dry run:** pehle sirf list (`-print`), result check.
2. Action add karo (`-exec ... {} +` / `-delete` aakhir mein).
3. **sed:** pehle bina `-i` (output screen pe), sahi lage to `-i` (ya `-i.bak` backup ke saath).
4. **awk:** pehle `{print $1, $2, ...}` se fields ka number confirm karo (double spaces bhi ek separator hi gine jaate hain, lekin har line ka format same hai ya nahi check karo).
5. **jq:** `jq .` se pretty-print, phir path; `-r` raw string (quotes ke bina) scripts ke liye.

## 9. Installation and configuration

`find`, `xargs`, `sed`, `awk` (Ubuntu pe `mawk` default; GNU `gawk` alag package) pehle se. `jq`:

```bash
sudo apt install jq gawk
```

macOS vs Linux: BSD `sed -i` ko extension argument chahiye (`sed -i '' ...`) — scripts jo dono pe chalein unme dhyan. CI (ubuntu-latest) pe GNU versions.

Filenames mein spaces: `find ... -print0 | xargs -0 ...` ya seedha `-exec ... {} +`.

## 10. Practical commands and code

```terminal
$ find . -name "*.cs"
$ find . -type f -name "*.log" -size -10k
$ find src -name "*.cs" | xargs grep -l "TODO"
$ sed -n '2,3p' logs/app.log
$ sed 's/localhost/db-server/' src/Ems.Api/appsettings.json | grep Server
$ sed -i 's/"Port": 8080/"Port": 9090/' src/Ems.Api/appsettings.json
$ awk '$6 == 500 {print $2, $5, $7}' logs/app.log
$ jq '.ConnectionStrings.Ems' src/Ems.Api/appsettings.json
```

```code-explain
sed -i 's/"Port": 8080/"Port": 9090/' src/Ems.Api/appsettings.json
1. sed     → stream editor
2. -i      → in-place: file ko hi badal do (-i.bak se backup bhi)
3. s/A/B/  → substitute: pehla "A" → "B" har line mein (g flag se har occurrence)
4. file    → kis file pe
```

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ find . -name "*.cs"
./src/Ems.Api/Program.cs
./src/Ems.Api/Employee.cs
./src/Ems.Api/EmployeesController.cs
$ find . -type f -name "*.log" -size -10k
./logs/app.log
./deploy.log
$ find src -name "*.cs" | xargs grep -l "TODO"
src/Ems.Api/Employee.cs
src/Ems.Api/EmployeesController.cs
$ sed -n '2,3p' logs/app.log
2026-12-10 09:00:05 INFO  GET /api/employees 200 12ms
2026-12-10 09:01:10 WARN  GET /api/employees/42 404 3ms
$ sed 's/localhost/db-server/' src/Ems.Api/appsettings.json | grep Server
  "ConnectionStrings": { "Ems": "Server=db-server;Database=EmsDb" },
$ sed -i 's/"Port": 8080/"Port": 9090/' src/Ems.Api/appsettings.json
$ grep Port src/Ems.Api/appsettings.json
  "Port": 9090
$ jq '.ConnectionStrings.Ems' src/Ems.Api/appsettings.json
"Server=localhost;Database=EmsDb"
```

awk (sahi fields ke saath):

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ awk '$6 == 500 {print $2, $5, $7}' logs/app.log
09:03:12 /api/employees/report 1503ms
09:04:02 /api/employees 30ms
09:07:45 /api/employees/report 1499ms
$ awk '$4 ~ /^(GET|POST)$/ {gsub("ms","",$7); sum+=$7; n++} END {printf "avg=%.1fms over %d requests\n", sum/n, n}' logs/app.log
avg=342.8ms over 9 requests
$ awk '$4 ~ /^(GET|POST)$/ {gsub("ms","",$7); if ($7+0 > 1000) print $2, $5, $7 "ms"}' logs/app.log
09:03:12 /api/employees/report 1503ms
09:07:45 /api/employees/report 1499ms
```

`sed` bina `-i` ke sirf screen pe badla hua text dikhata hai — file same rehti hai (isliye `jq` abhi bhi `localhost` dikha raha hai). `jq` string ko quotes ke saath dikhata hai; `jq -r` se bina quotes.

## 12. Common errors and solutions

```callout-mistake
Galti (asli, is lesson banate waqt hui): galat field number
Kyun: Maana ki status $4 hai; asal mein "INFO  GET ..." mein status $6 aur latency $7 thi — galat field se galat average.
Solution: Pehle `awk '{print NR": "$1" | "$2" | "$3" | "$4" | "$5" | "$6" | "$7}' | head` se fields confirm karo.
```

```callout-mistake
Galti (asli): awk mein gsub ke baad `$7 > 1000` ne har line print kar di
Kyun: gsub ke baad field string ban gaya, comparison string-wise hua.
Solution: Numeric banao: `$7+0 > 1000`; aur non-request lines filter karo (`$4 ~ /^(GET|POST)$/`).
```

```callout-mistake
Galti: `find . -size -1k` — chhoti files expect ki, kuch nahi mila
Kyun: find size ko units mein round up karta hai; `-1k` ka matlab practically 0 bytes.
Solution: `-size -10k` jaisa realistic limit, ya bytes mein `-size -1000c`.
```

```callout-mistake
Galti: JSON ko `sed` se badalna jab structure complex ho
Kyun: Same text kai jagah, escaping, formatting badle to sed toot jaata hai.
Solution: `jq` (JSON-aware) ya app config env vars se override.
```

## 13. Industry-level usage

- Log retention cron jobs: `find ... -mtime +N -delete` (ya logrotate).
- Pipelines mein `jq` se API responses (GitHub, Azure, kubectl) parse karna.
- `sed` se version placeholders (`__VERSION__`) replace — lekin Helm/Kustomize/Bicep jaise tools zyada structured.
- `awk` one-liners runbooks mein (latency, error rates) jab dashboard na ho.

## 14. Best practices

- find: pehle `-print`, phir action; `-delete` hamesha last.
- sed: pehle bina `-i`; production files pe `-i.bak`.
- awk: fields confirm karo; numeric comparison mein `+0`.
- JSON ke liye jq, YAML ke liye `yq` (separate tool).
- Spaces wale filenames: `-print0 | xargs -0` ya `-exec {} +`.
- Complex logic ho to Python/PowerShell script — unreadable one-liner nahi.

## 15. Beginner interview questions

### Q1. Saari .cs files kaise dhoondhoge?
`find . -name "*.cs"`.

### Q2. sed se text replace kaise karte hain?
`sed 's/old/new/g' file` (screen pe); file badalni ho to `sed -i`.

### Q3. awk mein `$1` aur `$NF` kya hain?
Pehla field aur aakhri field (whitespace separated by default).

### Q4. jq kya hai?
Command-line JSON processor — JSON se fields nikaalna, filter, transform.

## 16. Advanced interview questions

### Q1. `find -exec cmd {} \;` aur `-exec cmd {} +` mein farak?
`\;` har file ke liye ek baar command (slow); `+` kai files ek command mein batch (xargs jaisa, fast).

### Q2. 30 din purani `.log` files compress karni hain, 90 din purani delete — ek script?
`find /var/log/ems -name '*.log' -mtime +30 -exec gzip {} +` aur `find /var/log/ems -name '*.log.gz' -mtime +90 -delete`; cron/systemd timer se roz; pehle dry-run; ya logrotate config.

### Q3. CI pipeline mein appsettings ka connection string replace karne ke options aur trade-offs?
sed (simple, fragile), jq (JSON-safe), environment variables (`ConnectionStrings__Ems`, best for .NET — file untouched, secrets store se), Kubernetes secrets/ConfigMaps. Secrets kabhi file mein commit nahi.

### Q4. `xargs` filenames mein spaces ke saath kyun toot-ta hai aur fix?
xargs default whitespace pe split karta hai; `find -print0 | xargs -0` null-separated use karta hai, ya `-exec {} +`.

## 17. Hands-on assignment

- [ ] EMS folder mein `find` se saari `.cs`, `.json` aur 1 ghante mein badli files dhoondho
- [ ] `find src -name "*.cs" -exec grep -l TODO {} +` aur xargs version compare karo
- [ ] `sed -n` se log ki lines 3–6 print karo; `sed -i.bak` se port badlo aur `.bak` file dekho
- [ ] awk se: (a) har endpoint ki request count, (b) average latency, (c) 1000ms+ requests
- [ ] `jq` se appsettings.json mein naya key add karo (`.FeatureManagement.EmployeeSearch = false`)
- [ ] Log retention script ka dry-run version likho (`-print` ke saath)

## 18. Revision notes

- find: -name/-iname, -type f/d, -mtime/-mmin, -size, -exec {} +, -delete (last)
- xargs: list → arguments; spaces ke liye -print0 | xargs -0
- sed: `s/a/b/g`, `-n 'X,Yp'`, `-i` (in-place), `-i.bak`
- awk: `cond {action}`, $1..$NF, END {}, printf; numeric `+0`
- jq: `.path`, `-r`, update `.a = "b"`
- Pehle dry-run (bina -i / -delete)
- Fields confirm karo — galat field = galat analysis
- JSON → jq; .NET config → env vars best
