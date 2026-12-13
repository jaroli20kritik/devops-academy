---
slug: docker-compose-multi-container
title: Docker Compose — EMS API + SQL Server ek command se
module: docker
difficulty: intermediate
order: 1
estimatedMinutes: 60
prerequisites: [docker-volumes, docker-networks, build-tag-and-run-images]
projectStep: 7
officialDocs:
  - https://docs.docker.com/compose/
  - https://docs.docker.com/reference/compose-file/services/
  - https://docs.docker.com/reference/compose-file/version-and-name/
lastVerified: 2026-12-10
---

## 1. What is it?

**Docker Compose** ek tool hai jo multi-container application ko ek YAML file (`compose.yaml` ya `docker-compose.yml`) mein describe karta hai aur ek command se chala deta hai: `docker compose up`.

Pichhle lessons mein humne EMS chalane ke liye alag-alag commands likhi: network create, volume create, SQL container run (lambe env variables ke saath), API container run. Compose in sab ko ek file mein **declarative** tarike se likhta hai — "mujhe ye services, ye network, ye volume chahiye" — aur Compose khud sahi order mein bana deta hai.

Compose ab Docker CLI ka plugin hai: command `docker compose` (space ke saath). Purana standalone `docker-compose` (hyphen) legacy hai.

## 2. Why do we need it?

- Lambi `docker run` commands yaad rakhna aur team ke saath share karna mushkil hai. Compose file Git mein code ke saath rehti hai.
- Naya developer project clone kare aur `docker compose up` — poora environment (API + DB + cache) ready. Onboarding ghanton se minutes mein.
- Services ke beech dependencies (API ko SQL ke ready hone ka wait) declaratively handle hoti hain.

EMS project ka Step 7 ("Run the application locally") isi se hoga.

## 3. What problem does it solve?

1. **Repetitive manual commands** — ek file, ek command.
2. **Networking setup** — Compose har project ke liye apna network banata hai; services ek doosre ko **service naam** se reach karti hain.
3. **Startup order** — `depends_on` + healthcheck se API tab start hoti hai jab SQL actually ready ho.
4. **Environment drift** — sab developers same versions, same config.
5. **Cleanup** — `docker compose down` se sab containers aur network ek saath hat jaate hain.

## 4. Simple Hinglish explanation

Compose file ek **wedding planner ki checklist** jaisi hai. Aap planner ko batate ho: "Caterer chahiye, decorator chahiye, DJ chahiye; DJ tab aaye jab stage ready ho." Planner khud sabko sahi order mein bulata hai. Aapko har vendor ko alag phone nahi karna.

Compose file ke main parts:

- **services** — har container ka description (image ya build, ports, environment, volumes).
- **volumes** — named volumes jo services use karengi.
- **networks** — optional; nahi likha to Compose ek default network bana deta hai.

Service ka naam hi network pe uska hostname hai. Agar service `sqlserver` hai to API ki connection string mein `Server=sqlserver,1433`.

**`version:` key:** purani Compose files mein top pe `version: "3.8"` likha hota tha. Docker ke docs ke hisaab se ye ab obsolete aur sirf informational hai; Compose latest specification se validate karta hai aur `version` likhne pe warning deta hai. Isliye nayi files mein `version` mat likho.

## 5. Normal-life example

```analogy
Wedding planning (normal life)               → Docker Compose
Planner ki checklist                         → compose.yaml
Har vendor (caterer, DJ, decorator)          → services (api, sqlserver)
Vendor ka contact aur requirements           → image / build, ports, environment
"DJ tab aaye jab stage ready ho"             → depends_on + condition: service_healthy
Stage ready hai ya nahi, check karna         → healthcheck
Godown jahan saamaan safe rehta hai          → volumes
Event khatam, sab vendors wapas              → docker compose down
```

Farak: planner ek baar plan karke chala jata hai, lekin Compose file baar-baar same result deta hai — `up` dobara chalao, Compose sirf badli hui services ko recreate karta hai.

## 6. Software development example

EMS solution root pe `compose.yaml`:

```yaml
services:
  sqlserver:
    image: mcr.microsoft.com/mssql/server:2022-latest
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_SA_PASSWORD: ${SQL_SA_PASSWORD}
    volumes:
      - ems-sqldata:/var/opt/mssql
    healthcheck:
      test: ["CMD-SHELL", "/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P \"$$MSSQL_SA_PASSWORD\" -Q 'SELECT 1' || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 20s

  api:
    build:
      context: .
      dockerfile: src/Ems.Api/Dockerfile
    image: ems-api:local
    ports:
      - "5000:8080"
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ConnectionStrings__Default: "Server=sqlserver,1433;Database=EmsDb;User Id=sa;Password=${SQL_SA_PASSWORD};TrustServerCertificate=True"
    depends_on:
      sqlserver:
        condition: service_healthy

volumes:
  ems-sqldata:
```

Aur `.env` (Git mein commit **nahi**, `.gitignore` mein daalo):

```ini
SQL_SA_PASSWORD=Ems_Dev_Pass123!
```

Team ke liye `.env.example` commit karo jisme placeholder value ho. Compose `.env` file ko automatically padh ke `${SQL_SA_PASSWORD}` replace karta hai.

## 7. Architecture diagram

```mermaid
flowchart TB
    Dev["Developer: docker compose up --build"] --> Compose["Docker Compose"]
    Compose --> Net["Network: ems_default"]
    Compose --> Vol[("Volume: ems_ems-sqldata")]
    subgraph Net2["ems_default network"]
        SQL["sqlserver<br/>healthcheck: SELECT 1"]
        API["api (build: src/Ems.Api/Dockerfile)<br/>:8080"]
    end
    Compose -- "1. start" --> SQL
    SQL -- "2. healthy" --> API
    API -- "Server=sqlserver,1433" --> SQL
    SQL --- Vol
    Browser["Browser / Postman"] -- "localhost:5000" --> API
```

Compose project naam (default: folder naam, yahan `ems`) se network aur volume ke naam prefix hote hain. SQL pehle start hota hai; jab healthcheck pass hota hai tab API start hoti hai aur service naam `sqlserver` se connect karti hai.

## 8. Step-by-step working process

`docker compose up --build -d` pe:

1. Compose `compose.yaml` aur `.env` padhta hai, variables substitute karta hai, file validate karta hai.
2. Project ka default network banata hai (`<project>_default`) aur named volumes (`<project>_ems-sqldata`) agar nahi hain.
3. `build:` wali services ki images build karta hai (`--build` flag se hamesha rebuild).
4. Dependency order: `sqlserver` pehle start; healthcheck har 10s chalta hai.
5. `sqlserver` **healthy** hone pe `api` start.
6. `-d` ki wajah se terminal free; `docker compose logs -f` se logs dekh sakte ho.
7. Dobara `up` chalane pe Compose sirf un services ko recreate karta hai jinka config ya image badla.

## 9. Installation and configuration

Docker Desktop ke saath Compose plugin aata hai. Version check:

```powershell
docker compose version
```

Visual Studio mein bhi Compose support hai: solution mein project pe right-click → **Add → Container Orchestrator Support → Docker Compose**. VS ek `docker-compose.dcproj` project aur compose files banata hai, aur F5 se poora stack debug hota hai. Seekhne ke liye pehle CLI se samjho, phir VS integration use karo.

`.gitignore` mein add karo:

```text
.env
```

## 10. Practical commands and code

```terminal
$ docker compose up --build -d
```

```code-explain
docker compose up --build -d
1. docker compose → current folder ki compose.yaml use karo
2. up             → network, volumes, containers banao aur start karo
3. --build        → build wali services ki images dobara build karo
4. -d             → detached: background mein chalao
```

```terminal
$ docker compose ps
$ docker compose logs -f api
```

Services ka status (health ke saath) aur ek service ke live logs.

```terminal
$ docker compose exec sqlserver /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "Ems_Dev_Pass123!" -Q "SELECT name FROM sys.databases"
```

Service ke andar command — container naam ki jagah service naam.

```terminal
$ docker compose config
```

Variables substitute hone ke baad final config dikhata hai — galtiyan pakadne ke liye best command. (Dhyan do: isme passwords bhi dikhte hain — screenshot share mat karna.)

```terminal
$ docker compose restart api
$ docker compose down
$ docker compose down -v
```

`down` containers aur network hatata hai, volumes rakhta hai. `down -v` volumes bhi hata deta hai — **database data delete!**

## 11. Expected output

`docker compose up --build -d` ke end mein kuch aisa:

```text
[+] Running 4/4
 ✔ Network ems_default          Created
 ✔ Volume "ems_ems-sqldata"     Created
 ✔ Container ems-sqlserver-1    Healthy
 ✔ Container ems-api-1          Started
```

`docker compose ps`:

```text
NAME              IMAGE                                        SERVICE     STATUS                    PORTS
ems-api-1         ems-api:local                                api         Up 30 seconds             0.0.0.0:5000->8080/tcp
ems-sqlserver-1   mcr.microsoft.com/mssql/server:2022-latest   sqlserver   Up 50 seconds (healthy)   1433/tcp
```

Dhyan do: sqlserver ke ports column mein `1433/tcp` hai bina `0.0.0.0:` ke — matlab port host pe published nahi, sirf network ke andar. Project naam aapke folder ke naam pe depend karega.

## 12. Common errors and solutions

```callout-mistake
Error: API logs mein "Cannot open database "EmsDb" requested by the login"
Kyun: SQL Server ready hai lekin EmsDb database abhi bana nahi (migrations apply nahi hui).
Solution: Startup pe EF Core migrations apply karo (dev mein `db.Database.Migrate()`) ya `dotnet ef database update` connection string ko container ke published port pe point karke.
```

```callout-mistake
Error: "dependency failed to start: container ems-sqlserver-1 is unhealthy"
Kyun: Healthcheck fail — galat sqlcmd path, galat password, ya SQL ko kam memory (2 GB se kam).
Solution: `docker compose logs sqlserver` dekho; `docker inspect --format "{{json .State.Health}}" ems-sqlserver-1` se healthcheck ka output dekho.
```

```callout-mistake
Galti: `$` wala password healthcheck mein toot jana
Kyun: Compose `$` ko variable samajhta hai.
Solution: Container ke env variable ko refer karne ke liye `$$MSSQL_SA_PASSWORD` likho (double $ = literal $ jo container shell tak jaata hai).
```

```callout-mistake
Galti: `docker compose down -v` se database ka data ud jana
Kyun: `-v` named volumes bhi delete kar deta hai.
Solution: Normal shutdown ke liye sirf `docker compose down`; `-v` tabhi jab fresh database chahiye.
```

## 13. Industry-level usage

- Local development aur integration tests ke liye Compose industry standard hai (API + DB + Redis + message broker).
- CI pipelines mein Compose se dependencies chala ke integration tests run kiye jaate hain.
- Production mein Compose kam use hota hai (single host); production ke liye Kubernetes, Azure Container Apps jaise orchestrators. Lekin chhote internal tools ek VM pe Compose se bhi chalte hain.
- Multiple compose files (`compose.yaml` + `compose.override.yaml`) se dev-only settings alag rakhi jaati hain.

## 14. Best practices

- `version:` key mat likho.
- Secrets `.env` (gitignored) mein; `.env.example` commit karo.
- Database pe healthcheck + `depends_on: condition: service_healthy`, aur app mein retry logic bhi.
- Database port publish mat karo jab tak host tools ke liye zaroorat na ho.
- Image tags pin karo (`2022-latest` dev ke liye theek; reproducibility ke liye specific CU tag).
- `docker compose config` se file verify karo, lekin uska output share karte waqt secrets ka dhyan.

## 15. Beginner interview questions

### Q1. Docker Compose kya hai?
Multi-container applications ko ek YAML file mein define karke ek command (`docker compose up`) se chalane ka tool.

### Q2. Compose mein ek service doosri ko kaise reach karti hai?
Compose project ka default network banata hai aur har service apne service naam se resolvable hoti hai — jaise `Server=sqlserver,1433`.

### Q3. `docker compose down` aur `docker compose down -v` mein farak?
`down` containers aur network hatata hai; `-v` named volumes bhi hata deta hai, yani database data bhi.

### Q4. Compose file mein `build` aur `image` dono kyun likhte hain?
`build` batata hai image kaise banani hai; `image` build hui image ko naam/tag deta hai (aur agar build na ho to wahi image pull hoti hai).

## 16. Advanced interview questions

### Q1. `depends_on` akela kaafi kyun nahi hai?
Default `depends_on` sirf container start hone ka order guarantee karta hai, service ready hone ka nahi. `condition: service_healthy` + healthcheck readiness ka wait karta hai; phir bhi app mein retry logic rakhna chahiye kyunki baad mein bhi DB restart ho sakta hai.

### Q2. Compose variable substitution aur container environment mein farak?
`${VAR}` Compose file parse karte waqt host / `.env` se substitute hota hai. `environment:` section ki values container ke andar env variables banti hain. `$$VAR` literal `$VAR` container tak bhejta hai jise container ka shell runtime pe resolve karta hai.

### Q3. Compose project name kya hai aur kyun matter karta hai?
Default folder naam; resources (network, volumes, containers) isi se prefix hote hain. Same compose file do alag project names se do isolated stacks chala sakti hai (`docker compose -p ems-test up`).

### Q4. Production ke liye Compose ki limitations?
Single host — multi-node scheduling, automatic failover, rolling updates, autoscaling, aur advanced secret management nahi. Isliye production mein Kubernetes / Container Apps.

## 17. Hands-on assignment

- [ ] EMS solution root pe upar wali `compose.yaml`, `.env` aur `.env.example` banao; `.env` ko `.gitignore` mein daalo
- [ ] `docker compose up --build -d`, phir `docker compose ps` mein sqlserver ka `(healthy)` status dekho
- [ ] API se employees endpoint call karo (EF Core migration apply karke)
- [ ] `docker compose down` aur dobara `up` — data bacha? Phir `down -v` aur `up` — kya hua? Notes likho
- [ ] `docker compose config` chala ke final config padho; jaan-boojh ke `.env` se variable hatao aur error/warning dekho

## 18. Revision notes

- Compose = multi-container app ek YAML mein; `docker compose up`
- `version:` key obsolete — mat likho
- Service naam = hostname (`Server=sqlserver,1433`)
- Compose apne aap project network banata hai; volumes top-level `volumes:` mein
- `depends_on` + `condition: service_healthy` + healthcheck = readiness ka wait
- `${VAR}` host / `.env` se; `$$VAR` container ke andar resolve
- `down` volumes rakhta hai; `down -v` data delete
- `.env` gitignored, `.env.example` commit
- EMS Project Step 7 = local stack Compose se
