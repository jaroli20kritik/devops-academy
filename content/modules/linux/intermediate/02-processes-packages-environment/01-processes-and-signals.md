---
slug: processes-and-signals
title: Processes aur signals — ps, top, kill, graceful shutdown
module: linux
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [pipes-redirection-and-grep]
projectStep: null
officialDocs:
  - https://manpages.ubuntu.com/manpages/noble/man1/ps.1.html
  - https://manpages.ubuntu.com/manpages/noble/man7/signal.7.html
  - https://www.gnu.org/software/bash/manual/html_node/Job-Control-Basics.html
  - https://learn.microsoft.com/en-us/dotnet/core/extensions/generic-host#host-shutdown
lastVerified: 2026-12-10
---

## 1. What is it?

**Process** = chalta hua program. Har process ki:

- **PID** (process ID), **PPID** (parent ka PID),
- **user** (kiske naam se chal raha),
- **state** (R running, S sleeping, Z zombie, T stopped),
- CPU / memory usage.

**Signals** processes ko bheje jaane wale chhote messages:

| Signal | Number | Matlab | Process rok sakta / handle kar sakta? |
| --- | --- | --- | --- |
| SIGTERM | 15 | "Please band ho jao" (default `kill`) | Haan — cleanup karke band |
| SIGINT | 2 | Ctrl+C | Haan |
| SIGKILL | 9 | Turant maaro | **Nahi** — koi cleanup nahi |
| SIGHUP | 1 | Terminal band / config reload (kai daemons) | Haan |
| SIGSTOP / SIGCONT | 19 / 18 | Pause / resume | STOP nahi rok sakte |

Tools: `ps`, `pgrep`, `top` / `htop`, `kill`, `pkill`, jobs (`&`, `jobs`, `fg`, `bg`, `Ctrl+Z`), `nohup`.

## 2. Why do we need it?

DevOps mein seedha connection:

- **Docker / Kubernetes stop = SIGTERM, phir grace period ke baad SIGKILL.** Kubernetes default grace period 30 second. App ne SIGTERM handle na kiya to in-flight requests toot jaati hain, DB transactions adhoore.
- Container mein app **PID 1** hoti hai — PID 1 ke liye signal handling ke special rules (neeche).
- Server pe "CPU 100%" — `top` se kaunsa process.
- Hung process — `kill`, aur kab `kill -9`.

ASP.NET Core ka Generic Host SIGTERM pe graceful shutdown karta hai (hosted services stop, requests drain) — agar process ko signal mile.

## 3. What problem does it solve?

1. **Kya chal raha hai, kitna resource le raha** → ps, top.
2. **Hung / runaway process** → kill / pkill.
3. **Zero-downtime deploys** → SIGTERM pe graceful shutdown.
4. **Background kaam** → `&`, jobs, nohup (aur production mein systemd — Advanced chapter).

## 4. Simple Hinglish explanation

Process ko ek **restaurant ka waiter** samjho:

- **SIGTERM** = manager kehta hai "shift khatam, haath ke orders poore karke ghar jao" — waiter table saaf karta hai, bill deta hai, phir jaata hai (graceful).
- **SIGKILL** = waiter ko turant bahar nikaal do — haath mein tray ho to bhi. Customers ka order adhoora.
- **SIGINT** = Ctrl+C — "ruk jao" (interactive).
- **Ctrl+Z** = waiter ko pause (SIGTSTP); `bg` se background mein kaam jaari, `fg` se wapas saamne.

**Parent-child:** shell (parent) se chalaya command child process hai. Parent mar jaaye to orphans ko init (PID 1) apna leta hai. Child khatam ho gaya lekin parent ne uska status "collect" nahi kiya = **zombie** (Z).

**PID 1 problem in containers:** Linux PID 1 ko woh signals by default nahi milte jinke liye usne handler register nahi kiya. Isliye shell-form `CMD dotnet Ems.Api.dll` (jo `/bin/sh -c` ke andar chalta hai) se SIGTERM shell ko jaata hai, app ko nahi → 30 sec baad SIGKILL. **Exec form** `ENTRYPOINT ["dotnet", "Ems.Api.dll"]` se app khud PID 1 hai aur .NET SIGTERM handle karta hai. Zombies/signal forwarding ke liye `docker run --init` (tini) bhi option hai.

## 5. Normal-life example

```analogy
Restaurant (normal life)                       → Processes
Waiter (employee number)                       → Process (PID)
Waiter ko lane wala supervisor                 → Parent process (PPID)
"Orders poore karke shift khatam karo"         → SIGTERM (graceful)
"Abhi ke abhi bahar"                           → SIGKILL (-9)
Waiter ko 5 min ka break                       → Ctrl+Z (stop), bg/fg
Shift khatam lekin attendance register nahi    → Zombie process
30 min notice, phir zabardasti                 → Kubernetes grace period → SIGKILL
```

Farak: waiter ko bahar nikaalne pe woh complain karega; SIGKILL pe process ko pata bhi nahi chalta — isliye apps mein SIGTERM handling hi graceful shutdown ka ek mauka hai.

## 6. Software development example

Ek chhota "EMS worker" script jo SIGTERM handle karta hai (`deploy/ems-worker.sh`):

```bash
#!/bin/bash
trap 'echo "SIGTERM mila: graceful shutdown..."; exit 0' TERM
echo "EMS worker started (PID $$)"
while true; do sleep 1; done
```

- `kill <pid>` (SIGTERM) → trap chalta hai → cleanup message.
- `kill -9 <pid>` (SIGKILL) → trap **nahi** chalta.

.NET (ASP.NET Core) mein same idea — app khud handle karta hai; extra cleanup:

```csharp
var lifetime = app.Services.GetRequiredService<IHostApplicationLifetime>();
lifetime.ApplicationStopping.Register(() =>
    app.Logger.LogInformation("SIGTERM: draining requests, closing connections"));
```

Shutdown timeout set karna (default value apne .NET version ke HostOptions docs mein dekho; Kubernetes grace period se kam rakho):

```csharp
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(25));
```

Kubernetes `terminationGracePeriodSeconds` isse zyada rakho (jaise 30).

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant K as Kubernetes / docker stop
    participant P as App (PID 1, exec form)
    participant DB as Database
    K->>P: SIGTERM
    P->>P: stop accepting new requests
    P->>DB: finish in-flight work, close connections
    P-->>K: exit 0 (graceful)
    Note over K,P: Grace period (default 30s) ke andar exit na ho to
    K->>P: SIGKILL (force)
```

Stop hone pe pehle SIGTERM aata hai; app nayi requests band karke chal rahi requests poori karti hai aur exit karti hai. Grace period khatam hone tak exit na ho to SIGKILL — bina cleanup.

## 8. Step-by-step working process

High CPU / hung process troubleshooting:

1. `top` (ya `htop`) — `P` CPU se sort, `M` memory se; `q` exit.
2. PID nikaalo: `pgrep -f <naam>` ya `ps aux | grep <naam>`.
3. Detail: `ps -o pid,ppid,user,stat,etime,cmd -p <pid>`.
4. Pehle **`kill <pid>`** (SIGTERM), kuch second ruko.
5. Abhi bhi zinda? Tab **`kill -9 <pid>`** — aur root cause dhoondho (kyun graceful band nahi hua).
6. Background jobs: `cmd &`, `jobs`, `fg %1`, `bg %1`, `kill %1`.
7. Terminal band hone pe bhi chalna ho: `nohup cmd > out.log 2>&1 &` (production mein systemd service better).

## 9. Installation and configuration

`ps`, `top`, `kill`, `pgrep` (procps package) pehle se. `htop` (colourful, interactive):

```bash
sudo apt install htop
```

Container ke andar aksar `ps` bhi nahi hota (slim/chiseled images). Options: `/proc/<pid>/` padhna, `kubectl debug` se debug container, ya host se `docker top <container>`.

Docker mein init process:

```bash
docker run --init ems-api:dev
```

## 10. Practical commands and code

```terminal
$ ./deploy/ems-worker.sh > worker.log 2>&1 &
$ jobs
$ pgrep -f ems-worker.sh
$ ps -o pid,ppid,user,stat,etime,cmd -p $(pgrep -f ems-worker.sh)
$ kill $(pgrep -f ems-worker.sh)
$ cat worker.log
$ top -b -n 1 | head -n 5
```

```code-explain
ps -o pid,ppid,user,stat,etime,cmd -p $(pgrep -f ems-worker.sh)
1. ps -o ...         → sirf ye columns: PID, parent PID, user, state, kitni der se chal raha, command
2. -p <pid>          → sirf is process ki info
3. $(pgrep -f ...)   → command substitution: pgrep ka output (PID) yahan bhar do
4. pgrep -f          → poori command line mein naam match karo
```

## 11. Expected output

SIGTERM (graceful):

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ ./deploy/ems-worker.sh > worker.log 2>&1 &
$ jobs
[1]+  Running                 ./deploy/ems-worker.sh > worker.log 2>&1 &
$ pgrep -f ems-worker.sh
1203
$ ps -o pid,ppid,user,stat,etime,cmd -p $(pgrep -f ems-worker.sh)
  PID  PPID USER     STAT     ELAPSED CMD
 1203  1202 ravi     S          00:01 /bin/bash ./deploy/ems-worker.sh
$ kill $(pgrep -f ems-worker.sh)
$ cat worker.log
EMS worker started (PID 1203)
SIGTERM mila: graceful shutdown...
```

SIGKILL (trap nahi chala — sirf start message):

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ ./deploy/ems-worker.sh > worker2.log 2>&1 &
$ kill -9 $(pgrep -f ems-worker.sh)
$ cat worker2.log
EMS worker started (PID 1227)
```

`top` ka header (system summary):

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ top -b -n 1 | head -n 5
top - 21:00:29 up 9 min,  0 user,  load average: 0.02, 0.02, 0.00
Tasks:  81 total,   1 running,  80 sleeping,   0 stopped,   0 zombie
%Cpu(s):  0.0 us,  8.7 sy,  0.0 ni, 91.3 id,  0.0 wa,  0.0 hi,  0.0 si,  0.0 st 
MiB Mem :   8023.7 total,   7729.4 free,    318.7 used,    194.6 buff/cache     
MiB Swap:      0.0 total,      0.0 free,      0.0 used.   7705.0 avail Mem 
```

(Recording ke beech ke `sleep 1` commands yahan nahi dikhaye.) PIDs aapke alag honge. `STAT S` = sleeping (`sleep 1` loop mein wait). Load average = 1, 5, 15 minute ka average runnable processes.

## 12. Common errors and solutions

```callout-mistake
Galti: Har baar seedha `kill -9`
Kyun: App ko cleanup ka mauka nahi — adhoori writes, temp files, locks, open DB transactions.
Solution: Pehle `kill` (SIGTERM), wait, phir zarurat ho to -9; aur investigate.
```

```callout-mistake
Problem: `docker stop` 10 second lagta hai aur app logs mein shutdown message nahi
Kyun: Shell-form CMD — SIGTERM `/bin/sh` ko gaya, app tak nahi; timeout ke baad SIGKILL.
Solution: Exec form `ENTRYPOINT ["dotnet", "Ems.Api.dll"]`; wrapper script ho to aakhir mein `exec dotnet ...`.
```

```callout-mistake
Galti: SSH session mein lamba kaam bina nohup/tmux ke
Kyun: Connection toote to SIGHUP se process mar jaata hai.
Solution: `nohup ... &`, `tmux`/`screen`, ya systemd service / job.
```

```callout-mistake
Galti: `pkill dotnet` production server pe
Kyun: Saare dotnet processes (doosre services bhi) mar jaate hain.
Solution: Exact PID ya `pgrep -f "Ems.Api.dll"` se pehle list dekho; services ke liye `systemctl restart ems-api`.
```

## 13. Industry-level usage

- Kubernetes rolling updates: `preStop` hook + SIGTERM handling + readiness probe fail → traffic hatna → graceful exit.
- Containers mein exec-form ENTRYPOINT standard; wrapper scripts `exec` se.
- Monitoring (Prometheus node/process exporters) CPU/memory per process — top ka automated version.
- On-call runbooks: "pehle thread dump/diagnostics lo (dotnet-dump), phir restart".

## 14. Best practices

- SIGTERM pehle, SIGKILL last resort.
- Apps graceful shutdown implement karein (.NET Host already karta hai; custom background services `StopAsync` sahi likhein).
- Dockerfile mein exec form; wrapper script mein `exec`.
- Grace period > app shutdown timeout.
- Production background processes = systemd / Kubernetes, `nohup` nahi.
- Kill se pehle diagnostics (logs, dump) save.

## 15. Beginner interview questions

### Q1. PID kya hai?
Har process ka unique number jisse OS use pehchaanta hai.

### Q2. `kill` aur `kill -9` mein farak?
kill default SIGTERM bhejta hai (graceful, handle ho sakta); -9 SIGKILL (turant, handle nahi ho sakta).

### Q3. Running processes kaise dekhte hain?
`ps aux`, `top` / `htop`, `pgrep <naam>`.

### Q4. Command ko background mein kaise chalate hain?
End mein `&`; `jobs` se list, `fg` se wapas foreground.

## 16. Advanced interview questions

### Q1. Kubernetes pod delete pe kya sequence hota hai?
Pod Terminating; endpoints se hataya jaata hai; preStop hook (ho to); container ko SIGTERM; terminationGracePeriodSeconds (default 30) tak wait; phir SIGKILL.

### Q2. Container mein PID 1 kyun special hai?
Kernel PID 1 ko un signals ke liye default action (jaise terminate) nahi deta jinka handler nahi; PID 1 ko orphans/zombies reap karne hote hain. Shell form CMD mein shell PID 1 ban ke signal forward nahi karta. Fix: exec form, `exec` in scripts, ya tini (`--init`).

### Q3. Zombie process kya hai aur kaise saaf hota hai?
Khatam process jiska exit status parent ne `wait()` se collect nahi kiya; process table entry rehti hai. Parent fix/restart karo; parent mare to init reap kar leta hai. Zombie ko kill nahi kar sakte (pehle hi mara hua).

### Q4. Load average 8 hai 4-core machine pe — matlab?
Average 8 runnable (ya uninterruptible I/O wait) tasks — CPU saturation ya I/O bottleneck; `top` mein %wa, `vmstat` se CPU vs I/O pata karo.

## 17. Hands-on assignment

- [ ] `ems-worker.sh` (trap ke saath) banao; background mein chala ke `kill` aur `kill -9` dono ka farak log mein dekho
- [ ] `sleep 300` chalao, `Ctrl+Z`, `bg`, `jobs`, `fg`, `Ctrl+C` ka cycle practice karo
- [ ] `top` mein `P` aur `M` se sort karke top 3 processes note karo; `htop` install karke compare
- [ ] Ek Dockerfile ka shell form vs exec form CMD likho aur `docker stop` time compare karo (Docker module setup ke saath)
- [ ] ASP.NET Core app mein `ApplicationStopping` log add karke Ctrl+C pe message dekho
- [ ] `nohup` se ek lambi command chala ke terminal band karke check karo zinda hai

## 18. Revision notes

- Process: PID, PPID, user, state (R, S, Z, T)
- `ps -o ... -p`, `pgrep -f`, `top`/`htop` (P, M, q)
- Signals: TERM 15 (graceful, default kill), INT 2 (Ctrl+C), KILL 9 (force), HUP 1
- Pehle `kill`, phir `kill -9`
- Jobs: `&`, `jobs`, `fg`, `bg`, Ctrl+Z, `nohup`
- Docker/Kubernetes: SIGTERM → grace (30s default) → SIGKILL
- Container PID 1: exec form ENTRYPOINT, `exec` in scripts, `--init`
- .NET Host SIGTERM pe graceful shutdown; ShutdownTimeout < grace period
