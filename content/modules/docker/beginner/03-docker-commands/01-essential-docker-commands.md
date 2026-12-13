---
slug: essential-docker-commands
title: Roz kaam aane wali Docker commands
module: docker
difficulty: beginner
order: 1
estimatedMinutes: 50
prerequisites: [images-and-containers, install-docker-desktop-wsl2]
projectStep: null
officialDocs:
  - https://docs.docker.com/reference/cli/docker/
  - https://docs.docker.com/reference/cli/docker/container/run/
lastVerified: 2026-12-10
---

## 1. What is it?

Docker CLI (`docker`) ek command-line tool hai jisse aap images aur containers manage karte ho. Ye lesson un commands ko cover karta hai jo ek developer roz use karta hai:

| Kaam | Command |
| --- | --- |
| Container chalana | `docker run` |
| List dekhna | `docker ps`, `docker images` |
| Logs dekhna | `docker logs` |
| Container ke andar command | `docker exec` |
| Rokna / chalana / hatana | `docker stop`, `docker start`, `docker rm` |
| Images hatana | `docker rmi` |
| Detail dekhna | `docker inspect` |
| Safai | `docker system prune` |

Docker ki commands do style mein likhi ja sakti hain: purani short style (`docker ps`) aur nayi grouped style (`docker container ls`). Dono same kaam karti hain; is course mein short style zyada use hogi kyunki wo common hai.

## 2. Why do we need it?

Visual Studio aur Docker Desktop GUI bahut kuch kar dete hain, lekin:

- CI/CD pipelines, Linux servers aur Kubernetes debugging mein GUI nahi hota — sirf terminal.
- Production issue mein sabse pehle `docker logs` aur `docker exec` hi kaam aate hain.
- Interviews mein in commands aur unke flags ke baare mein seedhe sawaal aate hain.

Ye commands Docker ka "alphabet" hain — inke bina aage ke lessons (Dockerfile, Compose, troubleshooting) samajhna mushkil hoga.

## 3. What problem does it solve?

1. **Container ki state samajhna** — kaunsa chal raha hai, kaunsa crash hua, kab se — `docker ps -a`.
2. **Debugging** — app kya print kar rahi hai (`docker logs`), andar files/config sahi hain ya nahi (`docker exec`).
3. **Lifecycle control** — bina restart kiye container rokna-chalana, purane hatana.
4. **Disk management** — unused images/containers dheere-dheere GBs kha jaate hain; prune se saafai.

## 4. Simple Hinglish explanation

Docker CLI ko ek **TV remote** samjho:

- `docker run` = naya channel lagana (image se naya container, aur start bhi)
- `docker ps` = abhi kya chal raha hai (running containers); `-a` lagao to pehle dekhe gaye channels bhi (stopped)
- `docker stop` = pause nahi, TV band (process ko graceful shutdown signal)
- `docker start` = band TV dobara on (same container, purana data ke saath)
- `docker rm` = channel list se hata do (container delete)
- `docker logs` = recording dekho — app ne console pe kya likha
- `docker exec` = TV ke andar jaake setting badlo — running container ke andar command

Ek important rule: **container tab tak zinda hai jab tak uska main process chal raha hai.** ASP.NET Core app ka main process `dotnet Ems.Api.dll` hai; wo crash hua to container exit.

## 5. Normal-life example

```analogy
Office ka meeting room (normal life)       → Docker command
Room book karke meeting shuru              → docker run
Booking list dekhna                        → docker ps / docker ps -a
Meeting ki minutes padhna                  → docker logs
Chalti meeting mein jaake kuch poochna     → docker exec
Meeting khatam karna (sab ko bata ke)      → docker stop
Wahi room dobara same setup se kholna      → docker start
Booking cancel, room khaali                → docker rm
Purani bookings ki safai                   → docker container prune
```

Technical farak: `docker stop` pehle process ko SIGTERM bhejta hai (graceful shutdown, ASP.NET Core requests complete karne ka mauka paata hai), aur default 10 second ke baad bhi band na ho to SIGKILL (zabardasti).

## 6. Software development example

Maan lo QA ne bola "EMS API container chal nahi raha". Aapka debugging flow:

1. `docker ps -a` → dikha `ems-api` ka status `Exited (139) 2 minutes ago`. Container crash hua hai.
2. `docker logs ems-api` → last lines mein `SqlException: A network-related or instance-specific error ...` — database connect nahi ho raha.
3. `docker inspect ems-api` → Env section mein connection string dekhi; server name `localhost` likha tha. Container ke andar `localhost` matlab container khud, SQL Server nahi!
4. Connection string theek karke `docker rm ems-api` aur sahi env variable ke saath `docker run` dobara.

Ye flow (ps → logs → inspect → fix) aapko production mein bhi bahut baar karna padega. Container networking ki detail "Docker Networks" lesson mein hai.

## 7. Architecture diagram

```mermaid
stateDiagram-v2
    [*] --> Created: docker create
    [*] --> Running: docker run
    Created --> Running: docker start
    Running --> Exited: docker stop / process exits
    Running --> Paused: docker pause
    Paused --> Running: docker unpause
    Exited --> Running: docker start
    Exited --> Removed: docker rm
    Running --> Removed: docker rm -f
    Removed --> [*]
```

Har arrow ek command hai. Dhyan do: `docker run` = create + start ek saath. `Exited` state mein container abhi bhi disk pe hai — `docker start` se wapas aa sakta hai. `docker rm -f` running container ko bhi zabardasti hata deta hai.

## 8. Step-by-step working process

`docker run -d --name ems-api -p 8080:8080 ems-api:1.0` likhne pe:

1. CLI request Docker Engine ko bhejta hai.
2. Engine `ems-api:1.0` image local mein dhundhta hai; nahi mili to registry se pull.
3. Container **create** hota hai — naam `ems-api`, writable layer, network, port mapping config.
4. Container **start** hota hai — image ka ENTRYPOINT/CMD (jaise `dotnet Ems.Api.dll`) chalta hai.
5. `-d` (detached) ki wajah se CLI turant container ID print karke wapas aa jata hai; container background mein chalta rehta hai.
6. App ka console output Docker ke logging driver mein jata hai — `docker logs` se padh sakte ho.

## 9. Installation and configuration

Kuch install nahi — Docker Desktop ke saath CLI aata hai. Do useful baatein:

- Kisi bhi command ki help: `docker <command> --help`, jaise `docker run --help`.
- PowerShell mein line todne ke liye backtick (`` ` ``) aur bash mein backslash (`\`) use hota hai. Is course mein commands ek line mein ya bash style mein hain; Windows pe Git Bash ya WSL terminal bhi use kar sakte ho.

## 10. Practical commands and code

**Container chalana:**

```terminal
$ docker run -d --name web1 -p 8081:80 nginx
```

```code-explain
docker run -d --name web1 -p 8081:80 nginx
1. -d         → detached: background mein chalao
2. --name web1 → container ka naam (warna Docker random naam deta hai)
3. -p 8081:80 → host port 8081 → container port 80
4. nginx      → image
```

**List:**

```terminal
$ docker ps
$ docker ps -a --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

`--format` se sirf kaam ke columns dikhte hain.

**Logs:**

```terminal
$ docker logs web1
$ docker logs -f --tail 20 web1
```

`-f` (follow) naye logs live dikhata hai (Ctrl+C se bahar), `--tail 20` sirf last 20 lines.

**Andar jaana:**

```terminal
$ docker exec -it web1 sh
```

```code-explain
docker exec -it web1 sh
1. exec  → already running container mein naya process chalao
2. -i    → interactive: input (keyboard) container tak jaaye
3. -t    → terminal (TTY) allocate karo, taaki prompt sahi dikhe
4. sh    → shell chalao (Alpine / minimal images mein bash nahi hota, sh hota hai)
```

Andar `ls /usr/share/nginx/html` chalao, phir `exit` se bahar.

**Detail:**

```terminal
$ docker inspect web1 --format "{{.State.Status}} {{.NetworkSettings.IPAddress}}"
```

**Lifecycle:**

```terminal
$ docker stop web1
$ docker start web1
$ docker restart web1
$ docker rm -f web1
```

**Safai:**

```terminal
$ docker container prune
$ docker image prune
$ docker system df
```

`container prune` saare stopped containers hatata hai, `image prune` dangling (bina tag ki) images. Har prune confirm poochta hai.

## 11. Expected output

`docker run -d ...` sirf container ID print karta hai:

```text
4b9c1e0f7a2d8c3e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e
```

`docker ps -a --format "table ..."` kuch aisa:

```text
NAMES     STATUS                      PORTS
web1      Up 2 minutes                0.0.0.0:8081->80/tcp
demo      Exited (0) 10 minutes ago
```

`docker logs web1` mein Nginx ke startup messages aur har browser request ki access log line dikhegi (jaise `"GET / HTTP/1.1" 200`). `docker system df` mein `TYPE  TOTAL  ACTIVE  SIZE  RECLAIMABLE` columns aate hain — RECLAIMABLE batata hai prune se kitni jagah bachegi.

## 12. Common errors and solutions

```callout-mistake
Error: "Conflict. The container name "/web1" is already in use"
Kyun: Same naam ka container (shayad stopped) pehle se hai.
Solution: `docker rm web1` (ya `-f` agar chal raha hai), ya doosra naam do.
```

```callout-mistake
Error: "Error response from daemon: Container ... is not running" (docker exec ke time)
Kyun: exec sirf running container mein kaam karta hai.
Solution: `docker ps -a` se status dekho, `docker logs` se crash ki wajah dhundo, phir `docker start`.
```

```callout-mistake
Error: "OCI runtime exec failed: exec: "bash": executable file not found"
Kyun: Image mein bash installed nahi (Alpine, chiseled images).
Solution: `sh` try karo; .NET chiseled images mein shell hi nahi hota — wahan logs aur inspect pe depend karo.
```

```callout-mistake
Galti: `docker run` baar-baar chalana aur sochna ki purana container restart ho raha hai
Kyun: Har `docker run` NAYA container banata hai.
Solution: Purana container dobara chalana ho to `docker start <naam>`.
```

## 13. Industry-level usage

- Production servers pe log aksar centralized system (Azure Monitor, ELK) mein jaate hain, lekin first-level debugging `docker logs` / `kubectl logs` se hi hoti hai.
- `docker exec` production mein carefully use hota hai — andar kiye changes temporary hain aur audit mushkil hai. Kai companies production containers mein shell hi nahi rakhti (chiseled / distroless images).
- CI runners pe har job ke baad `docker system prune` chalaya jata hai taaki disk full na ho.
- `--format` aur `--filter` flags scripts aur monitoring mein bahut use hote hain.

## 14. Best practices

- Hamesha `--name` do — debugging aur scripts mein aasani.
- Temporary/test containers ke liye `--rm` lagao, apne aap saaf ho jayenge.
- `docker exec` se kiye changes ko fix mat samjho; asli fix Dockerfile ya config mein karo.
- `docker rm -f` aur `prune` commands chalane se pehle `docker ps -a` dekh lo — galat container delete na ho.
- `docker logs` mein `--tail` aur `--since 10m` use karo, poore din ke logs ek saath mat kholo.

## 15. Beginner interview questions

### Q1. `docker run` aur `docker start` mein kya farak hai?
`docker run` image se naya container banata hai aur start karta hai. `docker start` pehle se bane (stopped) container ko dobara chalata hai.

### Q2. `docker ps` aur `docker ps -a` mein farak?
`docker ps` sirf running containers dikhata hai; `-a` stopped/exited containers bhi.

### Q3. Container ke logs kaise dekhte hain?
`docker logs <naam>`; live dekhne ke liye `-f`, last lines ke liye `--tail N`.

### Q4. `-it` flags ka kya matlab hai?
`-i` interactive (stdin open), `-t` TTY allocate — dono milke terminal jaisa interactive session dete hain, jaise `docker exec -it web1 sh`.

## 16. Advanced interview questions

### Q1. `docker stop` aur `docker kill` mein kya farak hai?
`stop` pehle SIGTERM bhejta hai aur grace period (default 10s) ke baad SIGKILL. `kill` default mein seedha SIGKILL bhejta hai. ASP.NET Core SIGTERM pe graceful shutdown karta hai, isliye `stop` behtar hai.

### Q2. Exit code 137 aur 139 kya batate hain?
137 = 128 + 9 (SIGKILL) — aksar memory limit cross hone pe OOM killer ya `docker kill`. 139 = 128 + 11 (SIGSEGV) — process crash (segmentation fault). Exit 0 = normal successful exit.

### Q3. Container ke andar `localhost` kis ko point karta hai?
Container ke khud ke network namespace ko — host machine ya doosre container ko nahi. Isliye container se host ka SQL Server ya doosra container `localhost` se nahi milta; container naam (same network) ya `host.docker.internal` (Docker Desktop) use karte hain.

### Q4. `docker system prune -a --volumes` kab dangerous hai?
`-a` saari unused images (sirf dangling nahi) hata deta hai aur `--volumes` unused volumes bhi — jisme database ka data ho sakta hai. Production ya important local data wali machine pe bina soche nahi chalana chahiye.

## 17. Hands-on assignment

- [ ] Do nginx containers `web1` (8081) aur `web2` (8082) chalao, dono browser mein kholo, `docker ps` ka output save karo
- [ ] `docker logs -f web1` chalate hue browser refresh karo aur access log lines dekho
- [ ] `docker exec -it web1 sh` se andar jaake `/usr/share/nginx/html/index.html` mein apna naam likho (`echo "<h1>Namaste</h1>" > /usr/share/nginx/html/index.html`), browser refresh karo
- [ ] `web1` ko `docker rm -f` karke dobara `docker run` karo — kya aapka change bacha? Kyun nahi? Notes mein likho
- [ ] `docker system df` → `docker container prune` → `docker system df` — kitni jagah bachi

## 18. Revision notes

- `run` = create + start (naya container); `start` = purana container dobara
- `ps` running, `ps -a` sab; `--format` se clean table
- `logs -f --tail N` live + last N lines
- `exec -it <naam> sh` = running container ke andar shell
- `stop` = SIGTERM → grace period → SIGKILL; `kill` = seedha SIGKILL
- Exit codes: 0 success, 137 killed (aksar OOM), 139 crash
- Container ke andar `localhost` = container khud
- `--rm` temporary containers ke liye; prune commands dhyan se
