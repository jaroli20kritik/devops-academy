---
slug: docker-networks
title: Docker Networks — containers ko aapas mein jodna
module: docker
difficulty: intermediate
order: 2
estimatedMinutes: 45
prerequisites: [docker-volumes, port-mapping-and-environment-variables]
projectStep: null
officialDocs:
  - https://docs.docker.com/engine/network/
  - https://docs.docker.com/engine/network/drivers/bridge/
  - https://docs.docker.com/desktop/features/networking/
lastVerified: 2026-12-10
---

## 1. What is it?

**Docker network** ek virtual network hai jisse containers ek doosre se baat karte hain. Har container ko network pe ek IP milta hai, aur **user-defined networks** pe containers ek doosre ko **naam se** dhoondh sakte hain (Docker ka built-in DNS).

Main network drivers:

| Driver | Kya hai |
| --- | --- |
| `bridge` | Default; ek host ke containers ke liye private network |
| `host` | Container host ka network seedha use karta hai (Linux pe; isolation nahi) |
| `none` | Koi network nahi |
| `overlay` | Multiple hosts ke beech (Swarm); Kubernetes apna networking use karta hai |

Is lesson ka focus: **user-defined bridge network**, jisse EMS API container SQL Server container se `Server=ems-sql` likh ke connect ho.

## 2. Why do we need it?

Pichhle lessons mein dekha: container ke andar `localhost` container khud hai. To EMS API container SQL Server container tak kaise pahunche?

- IP address use karo? Container recreate hone pe IP badal jata hai — har baar connection string badalni padegi.
- Host ke port se jao? Kaam karega, lekin database ko bahar expose karna padega — unnecessary aur insecure.

Sahi tareeka: dono containers ek user-defined network pe, aur API connection string mein SQL container ka **naam**. Docker DNS naam ko current IP mein resolve karta hai.

## 3. What problem does it solve?

1. **Service discovery** — naam se connect, IP yaad rakhne ki zaroorat nahi.
2. **Isolation** — alag projects alag networks pe; EMS ke containers doosre project ke containers ko dekh nahi sakte.
3. **Security** — database ko host pe publish (`-p 1433:1433`) karne ki zaroorat nahi; sirf network ke andar reachable.
4. **Microservices communication** — API, worker, cache, database — sab ek network pe naam se baat karte hain.

## 4. Simple Hinglish explanation

User-defined network ko ek **office ka internal phone system (intercom)** samjho:

- Office ke andar log ek doosre ko extension ke **naam** se call karte hain: "Accounts ko lagao" — operator (Docker DNS) sahi extension (IP) se jod deta hai.
- Bahar wale (host / internet) intercom pe seedhe call nahi kar sakte — unhe main reception number (published port) pe aana padta hai.
- Doosri company (doosra network) ka intercom alag hai.

**Default bridge network** (agar `--network` nahi diya) purana intercom hai jisme naam se dialing nahi hoti — sirf IP. Isliye hamesha apna network banao.

**Container se host tak:** Docker Desktop pe special naam `host.docker.internal` host machine ko point karta hai — jaise container se aapke laptop pe chal rahe SQL Server (jo container mein nahi hai) tak jaana ho.

## 5. Normal-life example

```analogy
Office (normal life)                        → Docker networking
Office ka intercom system                   → User-defined bridge network
Extension ka naam ("Accounts")              → Container naam (ems-sql)
Operator jo naam se number milata hai       → Docker embedded DNS
Main reception number                       → Published port (-p 5000:8080)
Doosri company ka intercom                  → Doosra Docker network (isolated)
Office se apne ghar call karna              → host.docker.internal
```

Farak: office ka extension number fixed hota hai, lekin container ka IP recreate hone pe badal sakta hai — isliye naam se connect karna aur bhi zaroori hai.

## 6. Software development example

EMS API + SQL Server, bina Docker Compose ke (Compose agle lesson mein yahi kaam aasan karega):

```bash
docker network create ems-net

docker run -d --name ems-sql --network ems-net \
  -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=Ems_Dev_Pass123!" \
  -v ems-sqldata:/var/opt/mssql \
  mcr.microsoft.com/mssql/server:2022-latest

docker run -d --name ems-api --network ems-net -p 5000:8080 \
  -e "ConnectionStrings__Default=Server=ems-sql,1433;Database=EmsDb;User Id=sa;Password=Ems_Dev_Pass123!;TrustServerCertificate=True" \
  ems-api:local
```

Dhyan do:

- SQL container pe `-p` nahi — database sirf `ems-net` ke andar reachable hai. (Laptop ke SSMS se connect karna ho tab `-p 1433:1433` add karo.)
- Connection string mein `Server=ems-sql,1433` — container ka naam.
- API pe `-p 5000:8080` — browser / Postman ke liye.

Production mein `sa` user nahi, app ke liye alag least-privilege SQL login hota hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    Browser["Browser / Postman<br/>(host)"] -- "localhost:5000" --> PP["Published port 5000"]
    subgraph Net["User-defined bridge network: ems-net"]
        API["ems-api<br/>:8080"]
        SQL["ems-sql<br/>:1433"]
        DNS["Docker DNS<br/>ems-sql → 172.x.x.x"]
        API -- "Server=ems-sql,1433" --> SQL
        API -.-> DNS
    end
    PP --> API
    Other["Container on other network"] -. "blocked" .-> SQL
```

Browser sirf published port se API tak pahunchta hai. API, SQL container ko naam se dhoondhti hai (Docker DNS IP batata hai). SQL ka koi port host pe published nahi, aur doosre network ke containers isse reach nahi kar sakte.

## 8. Step-by-step working process

1. `docker network create ems-net` — Docker ek virtual bridge aur subnet banata hai, saath mein embedded DNS server.
2. `--network ems-net` ke saath container start — usse subnet se ek IP milta hai, aur uska naam DNS mein register hota hai.
3. API code SQL se connect karta hai `ems-sql` hostname pe → container ke andar DNS query Docker ke embedded DNS (127.0.0.11) pe jati hai → current IP milta hai.
4. TCP connection bridge network ke andar hi rehta hai; host ka port involved nahi.
5. Bahar se request → published port → Docker NAT → API container.

## 9. Installation and configuration

Kuch install nahi. Docker Desktop specifics:

- `host.docker.internal` — container se host machine tak (jaise laptop pe installed SQL Server Developer edition ya Visual Studio se chal rahi API).
- `--network host` Docker Desktop pe Linux jaisa behave nahi karta (host network mode Docker Desktop ke latest versions mein optional feature hai); is course mein bridge networks hi use karenge.

Agar laptop pe installed SQL Server se container connect karna ho, SQL Server Configuration Manager mein TCP/IP enable aur firewall mein port 1433 allow hona chahiye.

## 10. Practical commands and code

```terminal
$ docker network create ems-net
$ docker network ls
```

Naam se connectivity test (chhote images ke saath):

```terminal
$ docker run -d --name web --network ems-net nginx
$ docker run --rm --network ems-net alpine wget -qO- http://web
```

```code-explain
docker run --rm --network ems-net alpine wget -qO- http://web
1. --network ems-net → naya container usi network pe
2. alpine            → chhota image jisme wget hai
3. wget -qO- http://web → "web" naam se HTTP request; -q quiet, -O- output screen pe
```

Default bridge pe naam kaam nahi karta — compare karo:

```terminal
$ docker run -d --name web2 nginx
$ docker run --rm alpine wget -qO- http://web2
```

Network inspect:

```terminal
$ docker network inspect ems-net --format "{{range .Containers}}{{.Name}} {{.IPv4Address}}{{println}}{{end}}"
```

Chalte container ko network se jodna / hatana:

```terminal
$ docker network connect ems-net web2
$ docker network disconnect ems-net web2
```

Cleanup:

```terminal
$ docker rm -f web web2
$ docker network rm ems-net
```

## 11. Expected output

`wget -qO- http://web` (same network) Nginx ka HTML print karega:

```text
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
...
```

Default bridge wala `wget -qO- http://web2`:

```text
wget: bad address 'web2'
```

Yani naam resolve hi nahi hua. `docker network inspect` ka output kuch aisa (IPs alag honge):

```text
web 172.18.0.2/16
ems-api 172.18.0.3/16
```

## 12. Common errors and solutions

```callout-mistake
Error: API logs mein "A network-related or instance-specific error occurred while establishing a connection to SQL Server"
Kyun: Connection string mein `localhost` hai, ya API aur SQL alag networks pe hain, ya SQL abhi start ho raha hai.
Solution: Dono ko same user-defined network pe rakho, `Server=<sql-container-naam>,1433` likho, aur SQL ke ready hone ka wait (Compose mein healthcheck — agla lesson).
```

```callout-mistake
Error: "wget: bad address" / "Name or service not known"
Kyun: Containers default bridge pe hain (naam-based DNS nahi) ya naam galat hai.
Solution: User-defined network banao aur `--network` se dono ko us pe chalao.
```

```callout-mistake
Error: "network ems-net has active endpoints" (network rm pe)
Kyun: Abhi bhi containers network se jude hain.
Solution: Pehle containers remove ya `docker network disconnect` karo.
```

```callout-mistake
Galti: Database ka port har jagah `-p 1433:1433` se publish karna
Kyun: Database bina zaroorat host network / LAN pe expose hota hai.
Solution: App aur DB same network pe; port sirf tab publish karo jab host ke tools (SSMS) se connect karna ho, aur tab `-p 127.0.0.1:1433:1433`.
```

## 13. Industry-level usage

- Docker Compose har project ke liye apne aap ek network banata hai aur services ko unke naam se reachable karta hai — isliye real projects mein manual `docker network create` kam hota hai.
- Kubernetes mein ye concept **Service** aur cluster DNS ban jata hai (`http://ems-api` ya `ems-api.namespace.svc.cluster.local`) — Module 7.
- Production mein database private network / private endpoint pe hota hai, internet se direct reachable nahi.
- Microservices mein network segmentation (frontend network, backend network) security ke liye kiya jata hai.

## 14. Best practices

- Hamesha user-defined network (ya Compose) — default bridge pe naam-based discovery nahi.
- Connection strings mein container / service naam, IP kabhi nahi.
- Sirf wahi ports publish karo jo bahar se chahiye; local dev mein `127.0.0.1:` prefix.
- Har project ka alag network.
- Retry logic rakho: EF Core mein `EnableRetryOnFailure()` taaki DB thodi der baad ready ho to bhi app chal jaye.

## 15. Beginner interview questions

### Q1. Docker containers ek doosre se kaise baat karte hain?
Same Docker network pe hone se. User-defined network pe container naam se ek doosre ko reach kar sakte hain kyunki Docker DNS naam ko IP mein resolve karta hai.

### Q2. Default bridge aur user-defined bridge network mein farak?
User-defined bridge mein automatic DNS (naam se discovery) aur better isolation hai; default bridge pe containers sirf IP se baat kar sakte hain.

### Q3. Container se host machine ki service tak kaise pahunchte hain Docker Desktop pe?
`host.docker.internal` hostname se.

### Q4. Kya database container ka port publish karna zaroori hai?
Nahi, agar sirf doosre containers use karte hain to same network kaafi hai. Publish sirf host ke tools ke liye.

## 16. Advanced interview questions

### Q1. Docker embedded DNS kaise kaam karta hai?
User-defined networks pe har container ka resolver Docker ke embedded DNS server (127.0.0.11) ko point karta hai. Wo network ke containers ke naam / aliases ko unke current IPs mein resolve karta hai aur baaki queries host ke DNS ko forward karta hai.

### Q2. Published port host se container tak kaise pahunchta hai?
Linux pe Docker iptables NAT rules (aur zaroorat pe docker-proxy) banata hai jo host:port traffic ko container_IP:port pe forward karte hain. Docker Desktop pe Windows se WSL 2 VM tak bhi ek port forwarding layer hoti hai.

### Q3. Network segmentation ka example do.
Frontend network pe web + API, backend network pe API + database. API dono networks pe hai; web container database tak directly nahi pahunch sakta — ek layer compromise hone pe blast radius kam.

### Q4. App DB se pehle start ho jaye to kya hoga, aur kaise handle karoge?
Shuru ki connection attempts fail hongi. Fix: Compose `depends_on` + `condition: service_healthy`, aur app mein retry (EF Core `EnableRetryOnFailure`), Kubernetes mein readiness probes. Sirf start order pe bharosa nahi karna chahiye.

## 17. Hands-on assignment

- [ ] `ems-net` banao, nginx + alpine se naam-based connectivity test karo; default bridge pe fail hote dekho
- [ ] SQL Server (volume ke saath, bina -p) aur EMS API ko `ems-net` pe chalao, connection string mein `Server=ems-sql,1433`
- [ ] API endpoint call karke confirm karo ki data DB se aa raha hai
- [ ] `docker network inspect ems-net` se dono containers ke IPs note karo, SQL container recreate karke dekho ki IP badla lekin API phir bhi connect ho gayi
- [ ] Bonus: `host.docker.internal` se container ke andar se host pe chal rahi kisi service ko call karo

## 18. Revision notes

- User-defined bridge network = naam-based discovery (Docker DNS)
- Default bridge pe naam se connect nahi hota
- Connection string mein container naam: `Server=ems-sql,1433`
- Database port publish karna zaroori nahi; sirf host tools ke liye, `127.0.0.1:` ke saath
- `host.docker.internal` = Docker Desktop pe host machine
- Container IP badal sakta hai; naam stable hai
- Compose automatically network banata hai; Kubernetes mein Services + DNS
- DB ready hone ka wait: healthchecks + retry logic
