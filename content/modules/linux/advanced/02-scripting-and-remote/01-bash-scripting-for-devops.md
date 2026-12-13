---
slug: bash-scripting-for-devops
title: Bash scripting for DevOps — safe scripts, exit codes, cron
module: linux
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [environment-variables-and-shell-config, find-sed-awk-jq]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/bash/manual/bash.html
  - https://www.gnu.org/software/bash/manual/html_node/The-Set-Builtin.html
  - https://www.shellcheck.net/wiki/
  - https://manpages.ubuntu.com/manpages/noble/man5/crontab.5.html
lastVerified: 2026-12-10
---

## 1. What is it?

**Bash script** = commands ki file jo ek ke baad ek chalti hai, plus variables, conditions, loops, functions. DevOps mein scripts har jagah:

- CI/CD steps (GitHub Actions `run:` blocks andar bash hi hain on Linux runners).
- Deploy, backup, health check, cleanup scripts.
- Container entrypoint scripts.
- Cron / systemd timer jobs.

**Production-grade script ke basic rules:**

| Rule | Kyun |
| --- | --- |
| `#!/usr/bin/env bash` shebang | Sahi interpreter |
| `set -euo pipefail` | Error pe ruko, unset variable pe ruko, pipe failures pakdo |
| Variables hamesha `"$VAR"` quotes mein | Spaces/globbing bugs |
| Arguments validate (`${1:?usage}`) | Galat input pe saaf error |
| Meaningful **exit codes** (0 = success, non-zero = fail) | CI/cron/Kubernetes isi pe decide karte hain |
| **ShellCheck** se lint | Common bugs automatically pakde |

## 2. Why do we need it?

- CI pipeline step fail hona chahiye jab command fail ho — bina `set -e` / exit codes ke pipeline "green" dikhti hai jabki deploy toota.
- Deploy ke baad health check: "API 200 de rahi? nahi to rollback" — script ka exit code decide karta hai.
- `rm -rf $DIR/*` jaisi lines bina quotes/guards ke production data mita deti hain.
- Repetitive manual steps → script → automation → fewer mistakes.

## 3. What problem does it solve?

1. **Manual, error-prone steps** → repeatable script.
2. **Silent failures** → `set -euo pipefail` + exit codes.
3. **Dangerous edge cases** (khali variable, spaces) → quoting, guards, ShellCheck.
4. **Scheduled kaam** → cron / systemd timers.
5. **Flaky checks** → retries with delays.

## 4. Simple Hinglish explanation

Script = **recipe card** jo junior cook (computer) follow karta hai — bina sawaal poochhe. Isliye recipe mein safety rules:

- `set -e` = "koi step fail ho (doodh phat gaya) to aage mat badho".
- `set -u` = "recipe mein aisa ingredient likha jo list mein hi nahi (typo) — ruk jao, guess mat karo".
- `set -o pipefail` = "conveyor belt (pipe) ke beech kisi worker ne galti ki to bhi pakdo" — default mein sirf aakhri worker ka result dekha jaata hai.
- Exit code = cook ka final report: `0` = "dish taiyaar", `1`/non-zero = "fail". CI, cron, Kubernetes jobs, systemd — sab isi report pe decide karte hain.

Bash building blocks:

```bash
NAME="EMS"                       # variable (= ke aas-paas space nahi!)
echo "Hello $NAME"               # use (quotes mein)
if [[ -f "$FILE" ]]; then ...; fi        # condition (-f file, -d dir, -z empty, ==)
for f in logs/*.log; do ...; done        # loop
for ((i = 1; i <= 3; i++)); do ...; done # C-style loop
log() { echo "[$(date +%T)] $*"; }       # function
result=$(curl -s ...)                    # command substitution
"${1:?Usage: ...}"                       # required argument
"${2:-3}"                                # default value
```

`set -e` ke kuch exceptions hain (if conditions, `&&`/`||` lists mein fail hone pe script nahi rukti) — isliye ShellCheck aur explicit checks bhi.

## 5. Normal-life example

```analogy
Recipe card (normal life)                       → Bash script
Steps ek ke baad ek                             → Commands
"Doodh phat jaaye to ruk jao"                   → set -e
"List mein na ho aisa ingredient → ruko"        → set -u
Belt pe beech ke worker ki galti bhi pakdo      → set -o pipefail
Final report: dish ready / fail                 → Exit code 0 / non-zero
Head chef ka recipe review                      → ShellCheck
Roz subah 6 baje alarm se kaam                  → cron
```

Farak: insaan cook "thoda namak kam" samajh ke adjust kar leta hai; script bilkul literal hai — khali variable ke saath `rm -rf "$DIR"/` bhi chala dega agar guards na hon.

## 6. Software development example

**EMS health-check script** (`deploy/health-check.sh`) — CD pipeline deploy ke baad chalati hai; fail pe rollback:

```bash
#!/usr/bin/env bash
# EMS API health check — CI/CD ya cron se chalane ke liye
set -euo pipefail

URL="${1:?Usage: health-check.sh <base-url> [retries]}"
RETRIES="${2:-3}"

log() { printf '%s [health] %s\n' "$(date '+%H:%M:%S')" "$*"; }

check_once() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$URL/health" || true)
  [[ "$code" == "200" ]]
}

for ((i = 1; i <= RETRIES; i++)); do
  if check_once; then
    log "OK: $URL healthy (attempt $i)"
    exit 0
  fi
  log "attempt $i/$RETRIES failed"
  (( i < RETRIES )) && sleep 2
done

log "FAIL: $URL unhealthy after $RETRIES attempts"
exit 1
```

Points:

- `curl ... || true` — curl fail (connection refused) pe `set -e` script ko beech mein na maare; hum code check karte hain.
- `check_once` function ka exit status `[[ ... ]]` se — `if` mein use.
- `--max-time 5` — hang na ho.
- Final `exit 0` / `exit 1` — pipeline ka faisla.

GitHub Actions mein (aage ke module):

```yaml
- name: Smoke test
  run: ./deploy/health-check.sh "https://ems-staging.example.com" 5
```

**Cleanup script — buggy vs safe:**

```bash
# BUGGY
LOG_DIR=$1
cd $LOG_DIR
rm -rf $LOG_DIR/*.log
```

```bash
# SAFE
set -euo pipefail
LOG_DIR="${1:?Usage: cleanup.sh <log-dir>}"
cd "$LOG_DIR" || exit 1
find . -maxdepth 1 -name '*.log' -mtime +7 -print -delete
```

Buggy version mein argument na diya to `cd` home pe chala jaata (khali `cd`) aur `rm -rf /*.log` chalta!

## 7. Architecture diagram

```mermaid
flowchart LR
    T["Trigger:<br/>CI step / cron / systemd timer"] --> S["health-check.sh URL 3"]
    S --> V{"args valid?<br/>${1:?}"}
    V -- "Nahi" --> E2["usage error, exit 1"]
    V -- "Haan" --> L["loop: curl /health"]
    L -- "200" --> OK["log OK, exit 0"]
    L -- "fail, retries baaki" --> W["sleep 2"] --> L
    L -- "fail, retries khatam" --> F["log FAIL, exit 1"]
    OK --> NEXT["pipeline aage"]
    F --> RB["pipeline fail → rollback / alert"]
```

Script arguments validate karta hai, phir retries ke saath health endpoint check karta hai. Exit code 0 pe pipeline aage badhti hai; 1 pe pipeline fail hoti hai aur rollback/alert trigger hota hai.

## 8. Step-by-step working process

1. Shebang + `set -euo pipefail`.
2. Arguments/env vars validate (`${1:?}`, `${VAR:?}`).
3. Small functions (`log`, `check_once`), `local` variables.
4. Har external command ka failure soch ke handle (`|| true` jahan intentional, warna fail hone do).
5. Clear exit codes.
6. `chmod +x` + Git mein executable bit.
7. **`shellcheck script.sh`** — saare warnings fix.
8. Happy path + failure path dono test karo (galat URL, missing args).
9. Schedule: cron ya systemd timer; output log file mein.

## 9. Installation and configuration

ShellCheck (free, open source) — local + CI:

```bash
sudo apt install shellcheck
shellcheck deploy/*.sh
```

VS Code mein ShellCheck extension; GitHub Actions ke ubuntu runners pe shellcheck aksar pehle se hota hai (runner image docs check karo).

**cron** (`crontab -e`) format:

```text
┌ minute (0-59)
│ ┌ hour (0-23)
│ │ ┌ day of month (1-31)
│ │ │ ┌ month (1-12)
│ │ │ │ ┌ day of week (0-7, 0/7 = Sunday)
* * * * *  command
```

`*/5 * * * *` = har 5 minute; `0 2 * * *` = roz 2 baje. Cron ka environment minimal hota hai (PATH chhota, `.bashrc` nahi) — absolute paths use karo, output redirect karo. Server ka timezone dhyan rakho (cron system time se chalta hai).

## 10. Practical commands and code

```terminal
$ ./deploy/health-check.sh http://127.0.0.1:8080; echo "exit code: $?"
$ ./deploy/health-check.sh http://127.0.0.1:8081 2; echo "exit code: $?"
$ ./deploy/health-check.sh; echo "exit code: $?"
$ shellcheck deploy/cleanup-buggy.sh
$ bash -c 'set -u; echo "dir=$UNDEFINED_DIR"'
$ bash -c 'set -o pipefail; false | true; echo "with pipefail: $?"'
$ crontab -l
```

```code-explain
set -euo pipefail
1. -e          → koi command fail (non-zero) ho to script turant exit (kuch exceptions ke saath)
2. -u          → unset variable use hone pe error
3. -o pipefail → pipeline ka exit code = kisi bhi failed command ka (sirf aakhri ka nahi)
```

## 11. Expected output

Health check — success, failure, aur missing argument:

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ ./deploy/health-check.sh http://127.0.0.1:8080; echo "exit code: $?"
21:05:12 [health] OK: http://127.0.0.1:8080 healthy (attempt 1)
exit code: 0
$ ./deploy/health-check.sh http://127.0.0.1:8081 2; echo "exit code: $?"
21:05:12 [health] attempt 1/2 failed
21:05:14 [health] attempt 2/2 failed
21:05:14 [health] FAIL: http://127.0.0.1:8081 unhealthy after 2 attempts
exit code: 1
$ ./deploy/health-check.sh; echo "exit code: $?"
./deploy/health-check.sh: line 5: 1: Usage: health-check.sh <base-url> [retries]
exit code: 1
$ shellcheck deploy/health-check.sh && echo "shellcheck: clean"
shellcheck: clean
```

(8080 pe chhota test HTTP server tha; 8081 pe kuch nahi.) ShellCheck buggy cleanup script pe:

```terminal
#! recorded: ShellCheck (Ubuntu 24.04 package), 10 Dec 2026
$ shellcheck deploy/cleanup-buggy.sh

In deploy/cleanup-buggy.sh line 3:
cd $LOG_DIR
^---------^ SC2164 (warning): Use 'cd ... || exit' or 'cd ... || return' in case cd fails.
   ^------^ SC2086 (info): Double quote to prevent globbing and word splitting.

Did you mean: 
cd "$LOG_DIR" || exit


In deploy/cleanup-buggy.sh line 4:
rm -rf $LOG_DIR/*.log
       ^------^ SC2086 (info): Double quote to prevent globbing and word splitting.

Did you mean: 
rm -rf "$LOG_DIR"/*.log


In deploy/cleanup-buggy.sh line 5:
echo Cleaned $LOG_DIR
             ^------^ SC2086 (info): Double quote to prevent globbing and word splitting.

Did you mean: 
echo Cleaned "$LOG_DIR"

For more information:
  https://www.shellcheck.net/wiki/SC2164 -- Use 'cd ... || exit' or 'cd ... |...
  https://www.shellcheck.net/wiki/SC2086 -- Double quote to prevent globbing ...
```

Strict mode ka asar:

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ bash -c 'set -u; echo "dir=$UNDEFINED_DIR"'
bash: line 1: UNDEFINED_DIR: unbound variable
$ bash -c 'false | true; echo "without pipefail: $?"'
without pipefail: 0
$ bash -c 'set -o pipefail; false | true; echo "with pipefail: $?"'
with pipefail: 1
$ crontab -l
*/5 * * * * /home/ravi/ems/deploy/health-check.sh http://127.0.0.1:8080 >> /home/ravi/ems/logs/health.log 2>&1
```

Ek asli galti jo is lesson ko record karte waqt hui: pehle `./script` aur `echo "exit code: $?"` alag-alag chalaye to har baar `0` aaya — kyunki beech mein ek aur command (recorder ka print) chal gaya tha aur `$?` usi ka exit code tha. `$?` hamesha **turant pichhle** command ka hota hai — isliye usi line mein `; echo $?` ya variable mein save: `rc=$?`.

## 12. Common errors and solutions

```callout-mistake
Galti: `NAME = "EMS"` (= ke aas-paas spaces)
Kyun: Bash ise `NAME` command ke saath arguments samajhta hai → "command not found".
Solution: `NAME="EMS"`.
```

```callout-mistake
Galti: Variables bina quotes (`rm -rf $DIR/*`)
Kyun: Khali ya space wala value → galat files / root path pe action.
Solution: Hamesha `"$DIR"`, guards `${DIR:?}`; ShellCheck SC2086.
```

```callout-mistake
Problem: Script manually chalti hai lekin cron mein fail
Kyun: Cron ka PATH/env alag, relative paths, output kahin nahi.
Solution: Absolute paths, script mein zaroori env set, `>> log 2>&1`, `MAILTO` ya monitoring.
```

```callout-mistake
Problem: CI pipeline green lekin deploy step fail hua tha
Kyun: Script mein `set -e` nahi / pipe mein failure chhupa (`cmd | tee log`).
Solution: `set -euo pipefail`, explicit `exit 1`; GitHub Actions bash steps default `-e` ke saath chalte hain lekin pipefail ke liye `shell: bash` (jo `-eo pipefail` use karta hai) docs check karo.
```

## 13. Industry-level usage

- CI/CD ke chhote glue steps bash mein; bade logic ke liye Python/PowerShell/Go (readability, testing).
- Container entrypoint scripts: config render, migrations wait, phir `exec dotnet ...` (PID 1 signals).
- Linting (ShellCheck) CI mein required check.
- Cron se zyada systemd timers (logging, dependencies) servers pe; Kubernetes mein CronJobs.
- Idempotent scripts — do baar chalne pe bhi same result (deploys, setup).

## 14. Best practices

- `#!/usr/bin/env bash` + `set -euo pipefail`.
- Quotes everywhere; `${VAR:?}` guards; `local` in functions.
- Meaningful exit codes; errors stderr pe (`>&2`).
- Retries + timeouts network calls pe.
- ShellCheck clean.
- Destructive actions ke liye dry-run mode (`--dry-run` flag) aur logging.
- 100+ lines / complex data → doosri language consider karo.

## 15. Beginner interview questions

### Q1. Shebang kya hai?
Script ki pehli line (`#!/usr/bin/env bash`) jo batati hai kaunsa interpreter chalana hai.

### Q2. Exit code 0 aur non-zero ka matlab?
0 = success; non-zero = failure (alag numbers alag reasons). `$?` se last command ka code.

### Q3. Script ko argument kaise milta hai?
`$1`, `$2`, ... ; `$@` saare; `$#` count.

### Q4. Har 5 minute script chalani hai — kaise?
cron: `*/5 * * * * /full/path/script.sh >> /path/log 2>&1` (`crontab -e`), ya systemd timer.

## 16. Advanced interview questions

### Q1. `set -e` kab kaam nahi karta?
if/while conditions mein, `&&`/`||` lists ke non-final commands mein, `!` ke saath, command substitution ke andar kuch cases mein, aur functions jo condition context mein call hon. Isliye important checks explicit likho.

### Q2. Pipe mein failure kaise pakdoge?
`set -o pipefail` (pipeline ka status kisi bhi failed command ka), ya `${PIPESTATUS[@]}` array se har command ka exit code.

### Q3. Script idempotent kaise banate ho?
Action se pehle state check (`mkdir -p`, `id user || useradd`, "already deployed version?"), `ln -sfn`, upserts; do baar chalane pe same end state.

### Q4. Cron vs systemd timer vs Kubernetes CronJob?
Cron: simple, har jagah; logging/dependencies weak. systemd timer: journal logs, dependencies, missed runs (Persistent=true), resource limits. Kubernetes CronJob: containerized jobs, retries, history, cluster scheduling — cloud-native workloads ke liye.

## 17. Hands-on assignment

- [ ] `health-check.sh` banao, `chmod +x`, aur ek local server (`python3 -m http.server`) ke saath success + failure dono test karo (exit codes note)
- [ ] Buggy cleanup script pe ShellCheck chalao aur saare warnings fix karo
- [ ] `set -u` aur `pipefail` ke demos khud chalao
- [ ] Script mein `--dry-run` flag add karo jo sirf batata hai kya delete hoga
- [ ] crontab mein har 5 minute health check add karo aur log file check karo (WSL mein cron service on karni pad sakti hai)
- [ ] Wahi job systemd timer se banao (`.service` + `.timer`) aur `systemctl list-timers` mein dekho

## 18. Revision notes

- `#!/usr/bin/env bash`, `set -euo pipefail`
- Variables: `X="v"` (no spaces), use `"$X"`, `${1:?usage}`, `${2:-default}`
- `if [[ ... ]]`, `for`, functions + `local`, `$(...)`
- Exit codes: 0 success; `exit 1`; `$?` turant pichhle command ka
- curl in scripts: `-s -o /dev/null -w '%{http_code}' --max-time`, `|| true` jahan intentional
- ShellCheck (SC2086 quotes, SC2164 cd || exit)
- cron: `m h dom mon dow cmd`, absolute paths, redirect output
- Bade/complex scripts → Python/PowerShell
