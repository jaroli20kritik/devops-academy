---
slug: disk-memory-network-troubleshooting
title: Troubleshooting — disk, memory, ports aur network
module: linux
difficulty: advanced
order: 2
estimatedMinutes: 50
prerequisites: [processes-and-signals, pipes-redirection-and-grep]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/coreutils/manual/html_node/df-invocation.html
  - https://manpages.ubuntu.com/manpages/noble/man8/ss.8.html
  - https://curl.se/docs/manpage.html
  - https://www.kernel.org/doc/html/latest/admin-guide/mm/concepts.html
lastVerified: 2026-12-10
---

## 1. What is it?

"Server / container slow hai ya API down hai" — ka systematic jawab chaar resources check karne se aata hai:

| Resource | Commands | Kya dekhna |
| --- | --- | --- |
| **Disk** | `df -h`, `du -sh`, `du --max-depth=1` | Disk full? Kaunsa folder bada? |
| **Memory** | `free -h`, `vmstat`, `top` | Available memory, swap, OOM |
| **CPU / load** | `top`, `vmstat`, `uptime` | CPU %, load average, I/O wait |
| **Network / ports** | `ss -tlnp`, `curl -v`, `nc -zv`, `lsof -i`, `getent hosts`, `ip addr` | App listen kar rahi? Port reachable? DNS? |

Saath mein logs (`journalctl`, app logs) — pichhle lessons.

## 2. Why do we need it?

DevOps on-call ke sabse common incidents:

- **"No space left on device"** — logs ya Docker images ne disk bhar di; app likh nahi paati, DB crash.
- **OOMKilled** — container memory limit cross; Kubernetes pod restart loop.
- **"Connection refused"** — app chal hi nahi rahi, ya galat port/address (`127.0.0.1` pe bind, bahar se nahi dikhti).
- **Timeout** — firewall / network policy / DNS issue.
- Kubernetes probes fail — health endpoint slow ya down.

## 3. What problem does it solve?

1. **Guesswork** → data se root cause (USE method: Utilization, Saturation, Errors).
2. **Disk full** → sabse bade folders dhoondh ke cleanup.
3. **Memory confusion** ("free memory kam hai!") → `available` column samajhna.
4. **Network errors** → refused vs timeout vs DNS ka farak.
5. **Port conflicts** → kaunsa process port le raha.

## 4. Simple Hinglish explanation

Doctor ki **checkup list** jaisa:

- **Disk = pet** — `df -h` batata hai kitna bhara; `du` batata hai kis cheez se bhara.
- **Memory = saans** — `free -h` mein **`available`** dekho (free nahi). Linux khaali RAM ko file cache (`buff/cache`) ke liye use karta hai; zarurat pe wapas de deta hai — isliye "free kam" normal hai.
- **CPU = dhadkan** — load average CPU cores se zyada lagataar = overload; `vmstat` ka `wa` (I/O wait) zyada = disk slow.
- **Network = nas (veins)** — pehle "kya app sun rahi hai?" (`ss -tlnp`), phir "kya pahunch sakte hain?" (`nc -zv`, `curl`), phir "naam resolve ho raha?" (`getent hosts`).

**Network errors ka matlab:**

| Error | Matlab |
| --- | --- |
| Connection refused | Host tak pahunche, lekin us port pe koi sun nahi raha (app down / galat port) |
| Timeout | Packets ka jawab nahi — firewall, network policy, galat IP, routing |
| Could not resolve host | DNS — naam ka IP nahi mila |
| 5xx HTTP | App tak pahunche, app ne error diya |

**Bind address:** `127.0.0.1:8080` = sirf usi machine se; `0.0.0.0:8080` = saare interfaces (containers mein zaroori — warna container ke bahar se nahi dikhegi).

## 5. Normal-life example

```analogy
Doctor checkup (normal life)                     → Linux troubleshooting
Pet kitna bhara                                  → df -h
Kya khaane se bhara                              → du -sh / --max-depth
Saans (asli capacity)                            → free -h "available"
Dhadkan                                          → load average / CPU %
Doctor ka darwaza band (koi nahi baitha)         → Connection refused
Raasta hi band (pahunch nahi sakte)              → Timeout (firewall)
Pata hi galat (address nahi mila)                → DNS failure
```

Farak: doctor ek baar mein sab dekh leta hai; production mein ye checks monitoring (Prometheus/Grafana module) continuously karta hai — commands tab jab alert aaye aur detail chahiye.

## 6. Software development example

Incident: "EMS API health check fail, disk alert bhi."

**1. Disk:**

```bash
df -h                                     # kaunsa mount bhara
du -h --max-depth=1 /var/log | sort -rh | head
du -h --max-depth=1 ~/ems | sort -rh | head
sudo journalctl --vacuum-size=500M        # journal limit
docker system df                          # Docker images/volumes (Docker host pe)
```

**2. Memory:**

```bash
free -h
vmstat 1 5
dmesg | grep -i -E "killed process|out of memory"   # OOM killer (root chahiye)
```

Kubernetes mein: `kubectl describe pod` → "Last State: Terminated, Reason: OOMKilled".

**3. Port / app:**

```bash
ss -tlnp | grep 8080          # sun raha hai? kis address pe?
curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" http://127.0.0.1:8080/health
nc -zv 127.0.0.1 8080
lsof -i :8080 -sTCP:LISTEN    # kaunsa process
```

**4. DNS / doosri service:**

```bash
getent hosts ems-sql.internal
nc -zv ems-sql.internal 1433
```

(Is lesson mein EMS API ki jagah ek chhota Python HTTP server 8080 pe `/health` ke saath chalaya gaya — commands same hain.)

## 7. Architecture diagram

```mermaid
flowchart TB
    A["Alert: API unhealthy"] --> D{"df -h: disk full?"}
    D -- "Haan" --> D2["du se bada folder → logs/images cleanup, retention"]
    D -- "Nahi" --> M{"free -h / OOMKilled?"}
    M -- "Haan" --> M2["memory leak / limits (profiling)"]
    M -- "Nahi" --> P{"ss -tlnp: port pe LISTEN?"}
    P -- "Nahi" --> P2["app down: journalctl / kubectl logs"]
    P -- "Haan" --> C{"curl localhost: 200?"}
    C -- "Nahi" --> C2["app error / slow: logs, dependencies (DB)"]
    C -- "Haan" --> N["bahar se fail: bind address, firewall, DNS, load balancer"]
```

Upar se neeche: resources (disk, memory), phir process sun raha hai ya nahi, phir local request, phir bahar ka network. Har step pichhle possibilities ko khatam karta hai.

## 8. Step-by-step working process

1. **Scope:** ek server / sab? kab se? kya change hua (deploy)?
2. **Disk:** `df -h` (aur `df -i` — inodes khatam ho sakte hain chhoti files se).
3. **Memory/CPU:** `free -h`, `uptime`, `vmstat 1 5`, `top`.
4. **Process:** service status / container status; logs.
5. **Port:** `ss -tlnp` — address (`127.0.0.1` vs `0.0.0.0`) aur port.
6. **Local test:** `curl -v http://127.0.0.1:PORT/health`.
7. **Remote test:** doosri machine se `nc -zv host port`, `curl`.
8. **DNS:** `getent hosts name` (ya `dig`/`nslookup` agar installed).
9. Fix + verify + postmortem notes.

## 9. Installation and configuration

Ubuntu pe `df`, `du`, `free`, `vmstat`, `curl` aksar pehle se. Extra (WSL/servers):

```bash
sudo apt install iproute2 netcat-openbsd lsof dnsutils
```

(`iproute2` → `ss`, `ip`; `dnsutils` → `dig`, `nslookup`.) Minimal containers mein ye tools nahi hote — `kubectl debug` se debugging image (jaise netshoot-type images, ya busybox) attach karna common pattern.

`ss` ko doosre users ke processes ke naam dikhane ke liye `sudo` chahiye.

## 10. Practical commands and code

```terminal
$ df -h / | head -n 2
$ du -h --max-depth=1 ~/ems | sort -rh | head -n 4
$ free -h
$ vmstat 1 3
$ ss -tlnp | grep -E ':(8080|2222) '
$ curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" http://127.0.0.1:8080/health
$ nc -zv 127.0.0.1 8081
$ lsof -i :8080 -sTCP:LISTEN
$ getent hosts localhost
```

```code-explain
ss -tlnp
1. ss → sockets dikhao (netstat ka modern replacement)
2. -t → TCP
3. -l → sirf LISTEN (server sockets)
4. -n → numeric (ports/IPs naam mein convert mat karo — fast)
5. -p → process (naam, PID) — doosre users ke liye sudo
```

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ df -h / | head -n 2
Filesystem      Size  Used Avail Use% Mounted on
/dev/vda        252G   14G   59G  20% /
$ du -sh ~/ems
51M	/home/ravi/ems
$ du -h --max-depth=1 ~/ems | sort -rh | head -n 4
51M	/home/ravi/ems/logs
51M	/home/ravi/ems
24K	/home/ravi/ems/src
24K	/home/ravi/ems/deploy
$ free -h
               total        used        free      shared  buff/cache   available
Mem:           7.8Gi       329Mi       7.4Gi        15Mi       334Mi       7.5Gi
Swap:             0B          0B          0B
$ vmstat 1 3
procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st gu
 0  0      0 7765428   9944 332428    0    0  1040   193  119    0  1  0 98  0  0  0
 0  0      0 7765320   9944 332576    0    0     0   212   74   61  0  0 100  0  0  0
 0  0      0 7765320   9944 332576    0    0     0     0   56   75  0  1 100  0  0  0
$ ss -tlnp | grep -E ':(8080|2222) '
LISTEN 0      128          0.0.0.0:2222       0.0.0.0:*                                     
LISTEN 0      5          127.0.0.1:8080       0.0.0.0:*    users:(("python3",pid=1650,fd=3))
$ curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" http://127.0.0.1:8080/health
200 0.008024s
$ curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8081/health
000
$ nc -zv 127.0.0.1 8080
Connection to 127.0.0.1 8080 port [tcp/http-alt] succeeded!
$ nc -zv 127.0.0.1 8081
nc: connect to 127.0.0.1 port 8081 (tcp) failed: Connection refused
$ lsof -i :8080 -sTCP:LISTEN
COMMAND  PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
python3 1650 ravi    3u  IPv4   5782      0t0  TCP localhost:http-alt (LISTEN)
$ getent hosts localhost
127.0.0.1       localhost
```

Padhna:

- `du`: 50 MB ki `big-old.log` ne `logs/` bhara (jaan-boojh ke banayi).
- `free`: `available` 7.5 GiB — memory theek. `vmstat` ke pehle row ki values boot se average hoti hain; baad ki rows live.
- `ss`: 8080 sirf `127.0.0.1` pe — bahar/container ke bahar se nahi dikhega. 2222 (sshd) ka process naam nahi dikha kyunki wo root ka hai aur command `sudo` ke bina chali.
- `curl` 8081 pe `000` = koi HTTP response nahi (connection refused) — `nc` ne confirm kiya.

## 12. Common errors and solutions

```callout-mistake
Galti: "free memory sirf 200 MB, server mein memory problem!"
Kyun: Linux cache ke liye RAM use karta hai; free column chhota dikhta hai.
Solution: `available` column dekho; asli pressure = available kam + swap use + OOM events.
```

```callout-mistake
Problem: Container mein app chal rahi lekin `docker run -p 8080:8080` se bahar "connection reset/refused"
Kyun: App `127.0.0.1` (localhost) pe bind — container ke andar ka localhost.
Solution: `0.0.0.0` pe bind (.NET: `ASPNETCORE_HTTP_PORTS=8080` / `ASPNETCORE_URLS=http://+:8080`; .NET 8+ images default 8080 sab interfaces pe).
```

```callout-mistake
Problem: `df` mein space hai lekin "No space left on device"
Kyun: Inodes khatam (bahut saari chhoti files), ya deleted-but-open files.
Solution: `df -i`; `lsof | grep deleted`; chhoti files cleanup / process restart.
```

```callout-mistake
Galti: Refused aur timeout ko same samajhna
Kyun: Dono "connect nahi hua" lagte hain.
Solution: Refused = host mila, port pe koi nahi (app/port issue). Timeout = raasta block (firewall, NSG, network policy, galat IP).
```

## 13. Industry-level usage

- Runbooks mein yahi checklist; monitoring alerts (disk > 85%, memory, probe failures) se trigger.
- Kubernetes: `kubectl top`, `kubectl describe` (OOMKilled, probe failures), `kubectl debug` ephemeral containers.
- Log retention aur journal size limits — disk incidents ka prevention.
- Cloud: NSGs / security groups / network policies — "timeout" ka common reason.

## 14. Best practices

- Order follow karo: resources → process → local → remote → DNS.
- Commands ka output incident notes mein save (time ke saath).
- Disk: retention policies, log rotation, Docker prune schedule.
- Memory: container limits + requests sahi; app ka GC/memory profile (VS profiling lesson).
- Apps containers mein `0.0.0.0` pe; health endpoints fast aur dependency-aware (readiness vs liveness).
- Ek baar fix ke baad monitoring/alert add karo taaki agli baar pehle pata chale.

## 15. Beginner interview questions

### Q1. Disk usage kaise check karte hain?
`df -h` (filesystems), `du -sh <folder>` (folder size).

### Q2. Memory kaise dekhoge aur kaunsa column important hai?
`free -h`; `available` column (cache reclaim karke kitni memory mil sakti).

### Q3. Kaunsa process port 8080 use kar raha hai?
`ss -tlnp | grep 8080` ya `sudo lsof -i :8080`.

### Q4. "Connection refused" ka matlab?
Host tak pahunche lekin us port pe koi process listen nahi kar raha.

## 16. Advanced interview questions

### Q1. Pod baar-baar restart, Reason: OOMKilled. Approach?
`kubectl describe pod` (limits, last state), memory metrics trend; app memory profile (leak vs genuinely zyada need); limits/requests adjust; .NET mein GC settings (container-aware) aur memory dumps; load test se verify.

### Q2. API latency badhi, CPU normal hai. Kya check karoge?
I/O wait (`vmstat` wa), disk latency, DB dependency (slow queries, connection pool exhaustion), network latency/DNS, thread pool starvation (dotnet-counters), downstream timeouts.

### Q3. `df -h` 100% dikha raha lekin `du -sh /` kam total deta hai — kyun?
Deleted files jo processes ne open rakhi hain (du files nahi dekhta), ya kisi mount point ke neeche chhupa data (mount ke peeche ki files), ya reserved blocks. `lsof +L1` / `lsof | grep deleted`.

### Q4. Service A ko B (port 1433) se "timeout" mil raha. Debug steps?
A ke andar se `getent hosts B` (DNS), `nc -zv B 1433` (TCP), B pe `ss -tlnp` (sun raha, kis address pe), B ka firewall/NSG/network policy, routing; refused aata to app/port issue, timeout = network path block.

## 17. Hands-on assignment

- [ ] WSL mein `df -h`, `df -i`, `free -h`, `vmstat 1 5` chalao aur har column samjho
- [ ] 50 MB ki dummy log file banao aur `du --max-depth=1 | sort -rh` se dhundho
- [ ] `python3 -m http.server 8080 --bind 127.0.0.1` chala ke `ss -tlnp`, `curl`, `nc -zv`, `lsof -i` practice karo
- [ ] Same server `0.0.0.0` pe chala ke Windows browser se `localhost:8080` kholo (WSL networking)
- [ ] Ek band port pe `nc -zv` (refused) aur ek non-routable IP (jaise 10.255.255.1) pe `nc -zv -w 3` (timeout) ka farak dekho
- [ ] Apni team ke liye 1-page "API down" runbook likho is lesson ke flow se

## 18. Revision notes

- Disk: `df -h`, `df -i`, `du -sh`, `du --max-depth=1 | sort -rh`
- Memory: `free -h` → available; `vmstat`; OOM (`dmesg`, Kubernetes OOMKilled)
- CPU: `top`, `uptime` load average, `vmstat` wa
- Ports: `ss -tlnp`, `lsof -i :port`
- Reachability: `curl -v`, `curl -w "%{http_code} %{time_total}"`, `nc -zv`
- DNS: `getent hosts`, dig/nslookup
- Refused (port pe koi nahi) vs timeout (path blocked) vs DNS
- Containers: bind `0.0.0.0`; minimal images mein tools nahi → `kubectl debug`
