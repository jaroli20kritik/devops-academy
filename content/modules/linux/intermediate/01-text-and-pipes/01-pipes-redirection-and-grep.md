---
slug: pipes-redirection-and-grep
title: Redirection, pipes aur grep — logs se jawab nikaalna
module: linux
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [working-with-files]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/bash/manual/html_node/Redirections.html
  - https://www.gnu.org/software/bash/manual/html_node/Pipelines.html
  - https://www.gnu.org/software/grep/manual/grep.html
  - https://www.gnu.org/software/coreutils/manual/html_node/uniq-invocation.html
lastVerified: 2026-12-10
---

## 1. What is it?

Har Linux command ke teen standard "streams" hote hain:

| Stream | Number | Default |
| --- | --- | --- |
| stdin (input) | 0 | Keyboard |
| stdout (normal output) | 1 | Screen |
| stderr (errors) | 2 | Screen |

**Redirection** se streams files mein bhejte hain: `>` (overwrite), `>>` (append), `2>` (errors), `2>&1` (errors bhi wahin jahan stdout), `<` (file se input).

**Pipe `|`** ek command ka stdout doosre ka stdin bana deta hai — chhote tools jod ke bada kaam: `grep ERROR app.log | wc -l`.

**grep** text mein pattern dhoondhta hai. Saath mein `sort`, `uniq -c`, `wc -l`, `cut`, `head` — log analysis ka basic toolkit. (`awk` aur `sed` agle lesson mein.)

## 2. Why do we need it?

Production incident, 2 baje raat: "API slow hai, errors aa rahe hain." Kibana/Grafana na ho ya container ke andar ho — tab:

- Kitne 500 errors? `grep -c " 500 " app.log`
- Kaunse endpoint? `grep " 500 " app.log | awk '{print $5}' | sort | uniq -c`
- CI script ka output aur errors file mein save karna: `./build.sh > build.log 2>&1`.
- `kubectl logs pod | grep -i exception` — wahi skills Kubernetes mein.

## 3. What problem does it solve?

1. **Hazaaron log lines mein sui dhoondhna** → grep.
2. **Counting / grouping** → `sort | uniq -c | sort -rn`.
3. **Output save karna** (CI artifacts, reports) → redirection.
4. **Errors alag karna** → `2>`.
5. **Ek-ek tool ki limit** → pipes se combine.

## 4. Simple Hinglish explanation

Pipes ko **factory ki conveyor belt** samjho: pehla worker (command) maal (text) belt pe daalta hai, agla worker usme se kuch chhaant ke aage bhejta hai:

```text
cat app.log  →  grep ERROR  →  awk '{print $5}'  →  sort  →  uniq -c
(saari lines)   (sirf errors)  (sirf endpoint)      (line up)  (gin lo)
```

Redirection = belt ka maal **godown (file)** mein bhejna instead of screen.

- `>` purana maal phenk ke naya rakhta hai (overwrite!).
- `>>` purane ke peeche jodta hai (append).
- `2>` sirf kharab maal (errors) ka alag godown.
- `> file 2>&1` — dono ek hi godown. **Order matter karta hai**: pehle `> file`, phir `2>&1`.
- `/dev/null` = blackhole: `command > /dev/null 2>&1` (output phenko).

**grep ke useful options:**

| Option | Kaam |
| --- | --- |
| `-i` | Case ignore |
| `-n` | Line numbers |
| `-c` | Sirf count |
| `-v` | Ulta — jo match **na** kare |
| `-E` | Extended regex (`a|b`, `+`, `()`) |
| `-r` / `-rn` | Folder mein recursive (+ line numbers) |
| `-l` | Sirf file names |
| `-A 3` / `-B 3` / `-C 3` | Match ke baad / pehle / dono taraf 3 lines (stack traces ke liye!) |

`uniq` sirf **lagataar** duplicate hataata hai, isliye pehle `sort` — combo `sort | uniq -c | sort -rn` = "sabse zyada kaunsa".

## 5. Normal-life example

```analogy
Factory (normal life)                       → Linux
Conveyor belt                               → Pipe |
Har station ka worker                       → Command (grep, sort, uniq)
Sirf laal tamatar chhaantna                 → grep ERROR
Ginti karna                                 → wc -l / uniq -c
Maal godown mein (purana hata ke)           → > file
Maal godown mein (purane ke saath)          → >> file
Kharab maal ka alag dabba                   → 2> errors.txt
Kachra (phenk do)                           → /dev/null
```

Farak: factory belt pe ek item ek waqt; Linux pipe mein commands saath-saath (parallel) chalte hain aur data stream hota hai — 10 GB log bhi memory mein poora load kiye bina process ho jaata hai.

## 6. Software development example

EMS API ka log (`logs/app.log`) format:

```text
2026-12-10 09:03:12 ERROR GET /api/employees/report 500 1503ms Timeout expired
  $1         $2      $3    $4  $5                    $6  $7     $8...
```

Incident questions aur commands:

```bash
# 1. Kitne errors?
grep -c ERROR logs/app.log
# 2. Timeout wale (case-insensitive, line no.)
grep -n -i "timeout" logs/app.log
# 3. INFO ke alawa sab (warnings + errors)
grep -v INFO logs/app.log
# 4. 404 ya 500 kitne?
grep -E " (404|500) " logs/app.log | wc -l
# 5. Level-wise count
awk '{print $3}' logs/app.log | sort | uniq -c | sort -rn
# 6. 500 kis endpoint pe?
grep " 500 " logs/app.log | awk '{print $5}' | sort | uniq -c
# 7. Code mein TODOs
grep -rn "TODO" src/
```

Exception ke saath stack trace dekhna (.NET logs multi-line): `grep -A 10 "Unhandled exception" app.log`.

CI step mein output save:

```bash
dotnet test > test-output.log 2>&1 || { tail -n 50 test-output.log; exit 1; }
```

## 7. Architecture diagram

```mermaid
flowchart LR
    F[("logs/app.log")] --> G["grep ' 500 '"]
    G -->|"stdout → stdin"| A["awk '{print $5}'<br/>(endpoint)"]
    A --> S["sort"]
    S --> U["uniq -c"]
    U --> OUT["screen:<br/>2 /api/employees/report"]
    U -.->|"> report.txt"| FILE[("report.txt")]
    G -.->|"stderr (2)"| ERR["screen / 2> err.txt"]
```

Har command ka stdout pipe se agle ka stdin banta hai. Final output screen pe ya `>` se file mein. Errors (stderr) pipe mein nahi jaate — alag dikhte hain jab tak `2>&1` na karo.

## 8. Step-by-step working process

Log investigation ka pattern:

1. **Overview:** `wc -l app.log`, `head`, `tail`.
2. **Filter:** `grep` (level, status, endpoint, request id).
3. **Narrow:** pipe mein doosra `grep` ya `grep -v` (noise hatao).
4. **Extract:** `awk '{print $N}'` ya `cut`.
5. **Aggregate:** `sort | uniq -c | sort -rn | head`.
6. **Context:** `grep -C 5` specific error ke aas-paas.
7. **Save:** `> incident-2026-12-10.txt` (postmortem ke liye).

## 9. Installation and configuration

Sab default installed (grep, coreutils). Useful extras:

- `grep --color=auto` (Ubuntu ke `.bashrc` mein alias pehle se).
- **ripgrep (`rg`)** — fast recursive search, `.gitignore` respect karta hai: `sudo apt install ripgrep`.
- Compressed rotated logs: `zgrep ERROR app.log.1.gz`.

Pipeline errors (scripts ke liye): `set -o pipefail` — pipe mein koi bhi command fail ho to poori pipeline fail (scripting lesson).

## 10. Practical commands and code

```terminal
$ echo "EMS deploy started" > deploy.log
$ echo "Step 1 done" >> deploy.log
$ ls /nahi-hai > out.txt 2> err.txt
$ ls /nahi-hai > all.txt 2>&1
$ grep -c ERROR logs/app.log
$ grep -n -i "timeout" logs/app.log
$ grep -E " (404|500) " logs/app.log | wc -l
$ awk '{print $3}' logs/app.log | sort | uniq -c | sort -rn
```

```code-explain
awk '{print $3}' logs/app.log | sort | uniq -c | sort -rn
1. awk '{print $3}' → har line ka 3rd field (log level)
2. sort             → same values ek saath (uniq ke liye zaroori)
3. uniq -c          → lagataar duplicates gin ke count ke saath
4. sort -rn         → count ke hisaab se: -n numeric, -r ulta (zyada pehle)
```

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ echo "EMS deploy started" > deploy.log
$ echo "Step 1 done" >> deploy.log
$ cat deploy.log
EMS deploy started
Step 1 done
$ ls /nahi-hai > out.txt 2> err.txt
$ cat err.txt
ls: cannot access '/nahi-hai': No such file or directory
$ grep ERROR logs/app.log
2026-12-10 09:03:12 ERROR GET /api/employees/report 500 1503ms Timeout expired
2026-12-10 09:04:02 ERROR POST /api/employees 500 30ms Cannot insert duplicate key
2026-12-10 09:07:45 ERROR GET /api/employees/report 500 1499ms Timeout expired
$ grep -c ERROR logs/app.log
3
$ grep -n -i "timeout" logs/app.log
5:2026-12-10 09:03:12 ERROR GET /api/employees/report 500 1503ms Timeout expired
10:2026-12-10 09:07:45 ERROR GET /api/employees/report 500 1499ms Timeout expired
$ grep -E " (404|500) " logs/app.log | wc -l
5
$ grep -rn "TODO" src/
src/Ems.Api/Employee.cs:1:// TODO: validate email
src/Ems.Api/EmployeesController.cs:2:public class EmployeesController { } // TODO: add paging
$ awk '{print $3}' logs/app.log | sort | uniq -c | sort -rn
      5 INFO
      3 ERROR
      2 WARN
$ grep " 500 " logs/app.log | awk '{print $5}' | sort | uniq -c
      1 /api/employees
      2 /api/employees/report
```

Insight: report endpoint do baar timeout (1.5 sec) — slow query ka signal (Visual Studio module ka profiling lesson). `ls ... 2> err.txt` ne screen pe kuch nahi dikhaya kyunki error file mein gaya.

## 12. Common errors and solutions

```callout-mistake
Galti: `command 2>&1 > file` (galat order)
Kyun: stderr pehle screen (purane stdout) pe point ho gaya, phir stdout file pe — errors screen pe hi aate hain.
Solution: `command > file 2>&1` (ya bash mein `&> file`).
```

```callout-mistake
Galti: `>` se important file overwrite (`> appsettings.json` typo)
Kyun: `>` file ko turant khali kar deta hai.
Solution: Append ke liye `>>`; bash mein `set -o noclobber` se accidental overwrite rokna; backups.
```

```callout-mistake
Galti: `uniq -c` bina `sort` ke
Kyun: uniq sirf lagataar same lines jodta hai; counts galat.
Solution: `sort | uniq -c`.
```

```callout-mistake
Galti: `grep 500 app.log` — 1500ms wali lines bhi match
Kyun: Pattern substring match karta hai.
Solution: Spaces ke saath `" 500 "`, `-w` (whole word), ya awk se exact field compare (`$6 == 500`).
```

## 13. Industry-level usage

- Centralised logging (ELK, Loki, Azure Monitor) normal hai, lekin container/server pe quick triage ke liye grep pipelines aaj bhi daily tool.
- Structured (JSON) logs ke saath `jq` (agla lesson) — .NET mein JSON console logging common.
- CI pipelines: `2>&1 | tee build.log` — screen pe bhi, file mein bhi.
- Runbooks mein ready-made grep commands incidents ke liye.

## 14. Best practices

- `> file 2>&1` order yaad rakho; `tee` jab dono chahiye.
- Patterns quote mein (`"..."`) — shell special characters se bachav.
- Exact match ke liye field-based filter (awk) ya `-w`.
- `sort | uniq -c | sort -rn | head` — top-N pattern.
- Bade logs pe pehle filter, phir sort (fast).
- Scripts mein `set -o pipefail`.

## 15. Beginner interview questions

### Q1. `>` aur `>>` mein farak?
`>` file overwrite karta hai; `>>` end mein append karta hai.

### Q2. Pipe `|` kya karta hai?
Pehle command ka stdout doosre command ke stdin mein bhejta hai.

### Q3. File mein kitni lines mein "ERROR" hai, kaise ginoge?
`grep -c ERROR file`.

### Q4. stderr ko file mein kaise bhejte hain?
`command 2> errors.txt`.

## 16. Advanced interview questions

### Q1. `> file 2>&1` aur `2>&1 > file` mein farak kyun?
Redirections left-to-right apply hote hain. Pehle mein stdout file pe, phir stderr "jahan stdout hai" (file). Doosre mein stderr purane stdout (terminal) pe duplicate hota hai, phir stdout file pe — errors terminal pe rehte hain.

### Q2. Pipeline ka exit code kya hota hai aur `pipefail` kyun?
Default: aakhri command ka exit code. `cmd_fail | tee log` success dikhayega. `set -o pipefail` se koi bhi command fail ho to pipeline non-zero — CI scripts mein zaroori.

### Q3. Multi-line .NET exception stack traces grep se kaise nikaaloge?
`grep -A 20 "Exception"` context ke saath; ya structured JSON logging + jq; ya log aggregator mein multiline parsing. Request/correlation ID se `grep <traceId>` poori request trace.

### Q4. 20 GB log file mein top 5 IPs — memory-efficient tareeka?
`awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -5` — sort external merge (temp files) use karta hai; ya `awk '{c[$1]++} END {for (i in c) print c[i], i}' | sort -rn | head -5` (unique keys memory mein).

## 17. Hands-on assignment

- [ ] Upar wala EMS log file banao aur saare 7 incident commands chalao
- [ ] `dotnet build > build.log 2>&1` (ya koi failing command) chala ke file mein errors dekho
- [ ] `2>&1 > file` aur `> file 2>&1` dono try karke farak note karo
- [ ] Log mein 3 aur lines (alag endpoints) jod ke "500 errors by endpoint" dobara nikaalo
- [ ] `grep -C 2 "duplicate" logs/app.log` se context dekho
- [ ] Apne EMS repo mein `grep -rn "TODO\|FIXME" src/` chala ke list banao

## 18. Revision notes

- Streams: stdin 0, stdout 1, stderr 2
- `>` overwrite, `>>` append, `2>` errors, `> file 2>&1` (order!), `&>`, `/dev/null`
- Pipe `|`: stdout → next stdin
- grep: -i, -n, -c, -v, -E, -r, -l, -w, -A/-B/-C
- Top-N: `sort | uniq -c | sort -rn | head`
- uniq ko sorted input chahiye
- Substring trap: `500` vs `1500ms` → `" 500 "` / -w / awk field
- `set -o pipefail` scripts mein
