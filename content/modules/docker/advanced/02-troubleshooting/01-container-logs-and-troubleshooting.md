---
slug: container-logs-and-troubleshooting
title: Container logs aur systematic troubleshooting
module: docker
difficulty: advanced
order: 1
estimatedMinutes: 60
prerequisites: [essential-docker-commands, docker-networks, docker-compose-multi-container, docker-security]
projectStep: null
officialDocs:
  - https://docs.docker.com/engine/logging/
  - https://docs.docker.com/reference/cli/docker/container/logs/
  - https://docs.docker.com/reference/cli/docker/container/inspect/
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/logging/
lastVerified: 2026-12-10
---

## 1. What is it?

**Troubleshooting** ka matlab hai container ki problem ko andaaze se nahi, **evidence se** dhoondhna aur fix karna. Docker mein evidence ke main sources:

| Source | Command | Kya batata hai |
| --- | --- | --- |
| Status / exit code | `docker ps -a` | Chal raha hai, crash hua, kis code se |
| Logs | `docker logs` | App ne stdout/stderr pe kya likha |
| Config | `docker inspect` | Env vars, ports, mounts, network, health, restart count |
| Resources | `docker stats` | CPU / memory usage, limits |
| Events | `docker events` | Container start/die/OOM jaise events timeline |
| Inside view | `docker exec` / debug container | Files, DNS, connectivity andar se |
| Build | `docker build --progress=plain` | Build step ka poora output |

**Docker logs** woh hai jo container ka main process **stdout aur stderr** pe likhta hai. ASP.NET Core ka console logger by default yahi karta hai, isliye `docker logs` mein app ke logs dikhte hain.

## 2. Why do we need it?

Production mein "app nahi chal rahi" ka matlab sau cheezein ho sakti hain: galat image, galat port, DB unreachable, password galat, memory khatam, healthcheck fail, permission denied... Bina systematic approach ke developer ghanton random cheezein try karta hai.

Ek repeatable checklist (status → logs → inspect → network → resources → build) se zyada tar problems minutes mein pakdi jaati hain. Interviews mein bhi scenario questions aate hain: "Container baar-baar restart ho raha hai — kaise debug karoge?"

## 3. What problem does it solve?

1. **Crash loops** — container start hote hi exit; restart policy ki wajah se baar-baar restart.
2. **"Chal raha hai par browser mein nahi khulta"** — port / binding problems.
3. **Service-to-service connection failures** — DNS, network, startup order.
4. **Performance / OOM** — memory limit pe kill (exit 137).
5. **Build failures** — COPY paths, restore errors, cache problems.
6. **Distroless debugging** — shell nahi hai to bhi debug kaise karein.

## 4. Simple Hinglish explanation

Troubleshooting ko **doctor ka diagnosis** samjho. Doctor seedha operation nahi karta:

1. **Symptoms poochta hai** — kya ho raha hai, kab se (status, exit code).
2. **Reports dekhta hai** — blood test, X-ray (logs, inspect).
3. **Vital signs** — BP, pulse (docker stats: CPU, memory).
4. **Hypothesis banata hai aur test karta hai** — "lagta hai DB connection issue" → andar se DNS/port test.
5. **Ek time pe ek dawai** — ek change, phir result dekho. Paanch cheezein ek saath badli to pata nahi chalega kya kaam kiya.

**Exit codes yaad rakho:**

| Exit code | Matlab (common) |
| --- | --- |
| 0 | Process normally khatam (web app ke liye ye bhi problem hai — wo band kyun hui?) |
| 1 | App error / unhandled exception |
| 137 | SIGKILL (128+9) — aksar OOM (memory limit) ya force kill |
| 139 | SIGSEGV (128+11) — native crash |
| 143 | SIGTERM (128+15) — graceful stop (docker stop) |

## 5. Normal-life example

```analogy
Doctor diagnosis (normal life)             → Container troubleshooting
Patient ki shikayat                        → docker ps -a (status, exit code)
Medical history / reports                  → docker logs
Patient ki file (age, allergies, dawaiyan) → docker inspect (env, ports, mounts)
BP aur pulse                               → docker stats
Hospital register (kab admit, kab ICU)     → docker events
Test karke diagnosis confirm               → exec / debug container se DNS, port test
Ek baar mein ek dawai                      → ek change → observe
```

Farak: doctor ke paas patient bol sakta hai; container sirf logs se bolta hai — isliye app mein achhe, structured logs likhna troubleshooting ka aadha kaam hai.

## 6. Software development example

**Scenario:** `docker compose up` ke baad EMS API baar-baar restart ho rahi hai (`restart: unless-stopped` laga hai).

1. **Status:**
   `docker compose ps` → `ems-api-1  Restarting (1) 5 seconds ago`. Exit code 1 = app error.
2. **Logs:**
   `docker compose logs --tail 50 api` → `Unhandled exception. Microsoft.Data.SqlClient.SqlException: Login failed for user 'sa'.`
3. **Hypothesis:** password mismatch. `docker compose config` mein dekha — API ki connection string `${SQL_PASSWORD}` use kar rahi hai jabki `.env` mein variable ka naam `SQL_SA_PASSWORD` hai. Variable khaali substitute hua (Compose ne warning bhi di thi: "The SQL_PASSWORD variable is not set").
4. **Fix:** naam theek kiya, `docker compose up -d`.
5. **Verify:** `docker compose ps` → `Up (healthy)`, API endpoint 200.

**Doosra scenario:** API chal rahi hai, lekin `http://localhost:5000` pe "connection reset".

- `docker ps` → PORTS `0.0.0.0:5000->80/tcp` — mapping container port 80 pe hai.
- `docker logs` → `Now listening on: http://[::]:8080`. App 8080 pe hai!
- Fix: `5000:8080`.

## 7. Architecture diagram

```mermaid
flowchart TD
    S["Problem report: app kaam nahi kar rahi"] --> A{"docker ps -a: status?"}
    A -- "Exited / Restarting" --> B["docker logs --tail 100<br/>exit code dekho"]
    B --> B1{"Exit 137?"}
    B1 -- "haan" --> M["docker inspect: OOMKilled?<br/>docker stats → memory limit badhao / leak fix"]
    B1 -- "nahi" --> E["Exception message se fix:<br/>config, connection string, missing file"]
    A -- "Up but not reachable" --> P["docker port / docker ps PORTS<br/>logs mein 'Now listening on'"]
    P --> P1["Port mapping ya binding fix"]
    A -- "Up but dependency fails" --> N["Network check:<br/>same network? service naam? DB healthy?"]
    N --> N1["debug container se DNS + port test"]
    A -- "Image build fail" --> D["docker build --progress=plain<br/>COPY path, restore, .dockerignore"]
```

Har branch ek evidence source se shuru hoti hai. Pehla sawaal hamesha status hai; uske hisaab se logs, ports, network ya build ki taraf jao.

## 8. Step-by-step working process

**Systematic checklist:**

1. **Status aur exit code** — `docker ps -a`, `docker inspect <c> --format "{{.State.ExitCode}} {{.State.OOMKilled}} {{.RestartCount}}"`.
2. **Logs** — `docker logs --tail 100 <c>`; restart loop mein `--since 5m`; Compose mein `docker compose logs <service>`.
3. **Config** — `docker inspect` mein Env, Mounts, Ports, Networks; Compose mein `docker compose config`.
4. **Health** — `docker inspect <c> --format "{{json .State.Health}}"`.
5. **Network** — same network? naam sahi? Andar se test (Section 10).
6. **Resources** — `docker stats --no-stream`, memory limit vs usage.
7. **Events** — `docker events --since 10m` (die, oom, health_status events).
8. **Reproduce locally** — same image, same env file; `--rm -it` se interactive.
9. **Ek change, verify, document.**

## 9. Installation and configuration

Kuch extra install nahi. Do configurations jo troubleshooting aasan banati hain:

**1. Log rotation** (bina iske default json-file logs disk bhar sakte hain). Compose mein:

```yaml
services:
  api:
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
```

**2. ASP.NET Core logs container-friendly** — console pe, aur zaroorat ho to JSON format (log systems ke liye parse karna aasan). `Program.cs`:

```csharp
builder.Logging.ClearProviders();
builder.Logging.AddJsonConsole(o => o.IncludeScopes = true);
```

```code-explain
builder.Logging.AddJsonConsole(o => o.IncludeScopes = true);
1. ClearProviders()   → default providers hatao, sirf jo chahiye wo add karo
2. AddJsonConsole     → har log line JSON mein stdout pe — docker logs aur Azure Monitor / ELK dono ke liye
3. IncludeScopes      → request-level scope info (jaise RequestId) bhi log mein
```

## 10. Practical commands and code

Status aur exit detail:

```terminal
$ docker ps -a --filter name=ems
$ docker inspect ems-api --format "ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}} Restarts={{.RestartCount}}"
```

Logs:

```terminal
$ docker logs --since 10m --tail 100 ems-api
$ docker logs -t ems-api
```

`-t` har line ke saath timestamp dikhata hai.

OOM ko jaan-boojh ke reproduce karna (seekhne ke liye):

```terminal
$ docker run --name oom-demo --memory 20m alpine sh -c "tail /dev/zero"
$ docker inspect oom-demo --format "{{.State.ExitCode}} {{.State.OOMKilled}}"
```

Network debugging — distroless/chiseled container ke andar shell nahi hai, isliye **usi network pe ek debug container** chalao:

```terminal
$ docker run --rm -it --network ems_default alpine sh
```

Andar se:

```terminal
$ nslookup sqlserver
$ nc -zv sqlserver 1433
$ wget -qO- http://api:8080/api/v1/health/live
```

```code-explain
docker run --rm -it --network ems_default alpine sh
1. --network ems_default → Compose project ka network (naam `docker network ls` se dekho)
2. alpine sh             → chhota image jisme nslookup, nc, wget hain
3. nslookup sqlserver    → DNS se service naam resolve hota hai?
4. nc -zv sqlserver 1433 → TCP port khula hai?
5. wget .../health/live  → API andar se respond karti hai?
```

Events timeline:

```terminal
$ docker events --since 10m --filter container=ems-api
```

Health detail:

```terminal
$ docker inspect ems-sqlserver-1 --format "{{json .State.Health}}"
```

## 11. Expected output

OOM demo:

```text
137 true
```

Exit code 137 aur `OOMKilled=true` — memory limit (20 MB) cross hua aur kernel ne process kill kiya.

Debug container se `nslookup sqlserver` (IP alag hoga):

```text
Name:      sqlserver
Address 1: 172.19.0.2
```

`nc -zv sqlserver 1433`:

```text
sqlserver (172.19.0.2:1433) open
```

Agar DNS fail ho (`bad address`), to containers alag networks pe hain ya service naam galat. Agar DNS chale lekin port `Connection refused` de, to SQL abhi start ho raha hai ya crash hua — uske logs dekho.

`docker events` mein `container die`, `container start`, `container oom` jaisi lines timestamps ke saath — restart loop ka pattern saaf dikhta hai.

## 12. Common errors and solutions

```callout-mistake
Error: Container "Restarting" loop, exit code 1
Kyun: App startup pe exception (missing config, DB login fail, migration error).
Solution: `docker logs --tail 100` mein pehla exception dhundo (sirf aakhri line nahi); `docker compose config` / `docker inspect` mein env verify karo.
```

```callout-mistake
Error: Exit 137, OOMKilled=true
Kyun: Memory limit kam hai ya app mein memory leak / bahut bada data load.
Solution: `docker stats` se pattern dekho; limit realistic karo; .NET mein container-aware GC hota hai lekin leaks code mein fix karne padte hain (dotnet-counters / dumps — Monitoring module).
```

```callout-mistake
Error: Container "Up" lekin bahar se "connection refused / reset"
Kyun: Galat container port mapping, ya app sirf 127.0.0.1 pe sun rahi hai.
Solution: `docker port`, logs mein "Now listening on" dekho; mapping ko actual port se match karo; app ko 0.0.0.0 / [::] pe bind karo.
```

```callout-mistake
Error: "no space left on device"
Kyun: Images, build cache, stopped containers, unrotated logs ne disk bhar di.
Solution: `docker system df`, phir dhyan se `docker image prune`, `docker builder prune`, log rotation (`max-size`).
```

```callout-mistake
Galti: Production container mein `docker exec` karke fix kar dena
Kyun: Container recreate hote hi fix gayab; koi record nahi; doosre replicas mein fix nahi.
Solution: Root cause Dockerfile / config / code mein fix karo aur nayi image deploy karo.
```

## 13. Industry-level usage

- Production logs centralized platforms mein jaate hain (Azure Monitor / Log Analytics, ELK, Grafana Loki) — `docker logs` sirf first look ke liye. Module 8 (Prometheus + Grafana) aur Azure module mein detail.
- **Structured logging** (JSON, correlation IDs) industry standard hai — ek request ko API se DB tak trace karna.
- Incident response mein **runbooks** hote hain — upar jaisi checklist likhi hui, taaki raat 2 baje bhi same steps follow hon.
- Kubernetes mein same concepts: `kubectl get pods` (status), `kubectl logs --previous` (crash se pehle ke logs), `kubectl describe` (events), `kubectl debug` (ephemeral debug container).

## 14. Best practices

- Pehle evidence, phir fix — status → logs → inspect → network → resources.
- Ek time pe ek change; har step note karo.
- App logs stdout/stderr pe, structured (JSON), meaningful messages ke saath; secrets kabhi log mein nahi.
- Log rotation configure karo.
- Distroless images ke liye debug container pattern use karo, production image mein shell mat daalo.
- Healthchecks rakho — "running" aur "healthy" alag cheezein hain.
- Har incident ke baad root cause aur fix document karo (postmortem).

## 15. Beginner interview questions

### Q1. Crash hue container ke logs kaise dekhoge?
`docker logs <container>` — stopped containers ke logs bhi milte hain jab tak container remove na ho. `--tail` aur `--since` se filter.

### Q2. `docker inspect` kya batata hai?
Container ki poori config aur state — env variables, ports, mounts, networks, exit code, OOMKilled, restart count, health status.

### Q3. Exit code 137 ka kya matlab hai?
Process ko SIGKILL mila (128+9) — aksar memory limit pe OOM kill ya force kill.

### Q4. Container running hai lekin browser se nahi khul raha — kya check karoge?
`docker ps` mein port mapping, logs mein app kis port pe sun rahi hai, aur mapping ka container port wahi hai ya nahi.

## 16. Advanced interview questions

### Q1. Restart loop wale container ka debug kaise karoge jab wo turant exit ho jata hai?
`docker logs` (previous runs ke logs), `docker inspect` (ExitCode, OOMKilled, RestartCount), restart policy temporarily hata ke same image ko `--rm -it` aur entrypoint override (jahan shell ho) ke saath chalana, aur `docker events` se timeline.

### Q2. Chiseled / distroless container mein network issue kaise debug karoge?
Same network pe ek tools wala debug container (alpine / netshoot) chala ke DNS (`nslookup`) aur TCP (`nc -zv`) test karna; Kubernetes mein `kubectl debug` ephemeral container. Production image mein tools nahi daalte.

### Q3. "Running" aur "healthy" mein farak, aur kyun matter karta hai?
Running = process zinda hai. Healthy = app actually requests serve kar sakti hai (healthcheck pass). Deadlocked app running ho sakti hai lekin unhealthy; orchestrators traffic aur restart decisions health pe lete hain.

### Q4. Production mein logging strategy kya hogi containerized ASP.NET Core ke liye?
stdout pe structured JSON logs, correlation/trace IDs, appropriate log levels per environment (env variables se), log rotation / centralized collection (Azure Monitor, Loki), secrets/PII masking, aur logs se alerts.

## 17. Hands-on assignment

- [ ] EMS Compose stack mein jaan-boojh ke teen bugs daalo (galat env variable naam, galat port mapping, SQL ka galat password) aur har ek ko checklist se dhoondh ke fix karo; har step ki command notes mein likho
- [ ] OOM demo chala ke 137 + OOMKilled verify karo
- [ ] Debug container se `nslookup` aur `nc -zv` se SQL service tak connectivity test karo
- [ ] API mein `AddJsonConsole` lagao aur `docker logs` mein JSON logs dekho
- [ ] Compose file mein log rotation (`max-size`, `max-file`) add karo
- [ ] Apna ek-page "EMS container troubleshooting runbook" likho

## 18. Revision notes

- Checklist: status → logs → inspect → health → network → resources → events → build
- `docker logs --tail/--since/-t`; Compose: `docker compose logs <service>`
- `docker inspect`: ExitCode, OOMKilled, RestartCount, Health, Env, Ports
- Exit codes: 0, 1 (app error), 137 (SIGKILL/OOM), 139 (crash), 143 (SIGTERM)
- Distroless debug: same network pe debug container (alpine) se nslookup / nc
- Running ≠ healthy
- Logs stdout pe, structured JSON, rotation on
- Fix image/config mein karo, `docker exec` se nahi
