---
slug: port-mapping-and-environment-variables
title: Port mapping aur Environment variables
module: docker
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [essential-docker-commands]
projectStep: null
officialDocs:
  - https://docs.docker.com/get-started/docker-concepts/running-containers/publishing-ports/
  - https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/8.0/aspnet-port
  - https://learn.microsoft.com/en-us/aspnet/core/fundamentals/configuration/
lastVerified: 2026-12-10
---

## 1. What is it?

**Port mapping (port publishing)** host machine ke ek port ko container ke andar ke port se jodta hai. Syntax: `-p HOST_PORT:CONTAINER_PORT`. Iske bina container ke andar chal rahi web app browser se reachable nahi hoti.

**Environment variables** key-value settings hain jo container start hote waqt process ko di jati hain: `-e KEY=value`. ASP.NET Core inhe apne configuration system mein automatically padhta hai, isliye ek hi image ko dev, QA aur production mein alag settings ke saath chala sakte hain.

## 2. Why do we need it?

Har container ka apna network namespace hota hai — apna alag "localhost". Container ke andar app port 8080 pe sun rahi hai, lekin aapka browser host machine pe hai. Port mapping ye pul banata hai.

Environment variables isliye zaroori hain kyunki **image har environment mein same rehni chahiye** (build once, run anywhere). Connection string, log level, feature flags jaise settings environment ke hisaab se badalti hain. Agar ye image ke andar `appsettings.json` mein hardcode kiye to har environment ke liye alag image banani padegi — jo DevOps principle ke against hai.

## 3. What problem does it solve?

1. **Container tak pahunch** — bina mapping ke browser "connection refused" dega.
2. **Port conflicts** — teen containers andar port 8080 use kar sakte hain; bahar alag-alag ports (8081, 8082, 8083) pe map kar do.
3. **Config without rebuild** — connection string badli? Image dobara build nahi, bas naya env variable.
4. **Secrets bahar** — passwords image mein bake nahi hote (production mein aur bhi secure tareeke — Key Vault, Kubernetes Secrets — aage ke modules mein).

## 4. Simple Hinglish explanation

**Port mapping:** ek building (host) mein bahut flats (containers) hain. Har flat ke andar door number 8080 hai. Bahar wale visitor ko building ke gate pe bataana padta hai: "gate 8081 se aao to flat A ke 8080 pe pahunchoge, gate 8082 se flat B ke 8080 pe." `-p 8081:8080` yahi gate-to-door rule hai. **Left = host (gate), right = container (door).**

**.NET 8+ ka important change:** Microsoft ki .NET container images mein ASP.NET Core ka default port .NET 8 se **80 se badal ke 8080** ho gaya, taaki app non-root user ke saath chal sake (port 80 privileged port hai). Isliye .NET 10 app ke liye mapping `-p 5000:8080` jaisi hogi, `-p 5000:80` nahi. Port `ASPNETCORE_HTTP_PORTS` env variable se badla ja sakta hai.

**Environment variables aur ASP.NET Core:** ASP.NET Core configuration kai sources se padhta hai, aur **baad wala source pehle wale ko override karta hai**. Default order (simplified): `appsettings.json` → `appsettings.{Environment}.json` → user secrets (sirf Development) → **environment variables** → command-line arguments. Matlab env variable `appsettings.json` ki value ko override kar deta hai.

Nested settings ke liye **double underscore** `__` use hota hai, kyunki Linux env variable names mein `:` allowed nahi:

- `ConnectionStrings:Default` → `ConnectionStrings__Default`
- `Jwt:SigningKey` → `Jwt__SigningKey`

## 5. Normal-life example

```analogy
Normal life                                → Docker / ASP.NET Core
Mall ka gate number                        → Host port (8081)
Dukaan ka andar ka counter number          → Container port (8080)
Gate se counter tak ka direction board     → -p 8081:8080
Ek hi franchise menu card (fixed)          → Docker image (same har jagah)
Har shehar ka alag price sticker           → Environment variables (per environment)
Sticker menu ke printed price ko override   → Env variable appsettings.json ko override
```

Franchise ka menu card har city mein same print hota hai, sirf price sticker alag. Image bhi har environment mein same, sirf env variables alag. Technical difference: env variables process start hone pe hi padhe jaate hain — container chalte waqt badalne ke liye container recreate karna padta hai.

## 6. Software development example

EMS API ki `appsettings.json`:

```json
{
  "ConnectionStrings": {
    "Default": "Server=localhost;Database=Ems;Trusted_Connection=True;TrustServerCertificate=True"
  },
  "Logging": { "LogLevel": { "Default": "Information" } }
}
```

Laptop pe Visual Studio se chalate waqt ye theek hai. Lekin container mein SQL Server `localhost` nahi hai (container ka localhost wo khud hai). QA pe SQL Server ka naam `qa-sql.company.local` hai.

Image change kiye bina QA pe:

```bash
docker run -d --name ems-api-qa -p 5000:8080 \
  -e ASPNETCORE_ENVIRONMENT=Staging \
  -e ConnectionStrings__Default="Server=qa-sql.company.local;Database=Ems;User Id=ems_app;Password=***;TrustServerCertificate=True" \
  -e Logging__LogLevel__Default=Warning \
  ems-api:1.4.2
```

Same `ems-api:1.4.2` image production mein production ke variables ke saath chalegi. Real projects mein password command line pe type nahi karte (shell history mein reh jata hai) — `--env-file` ya secret store use karte hain.

## 7. Architecture diagram

```mermaid
flowchart LR
    B["Browser<br/>http://localhost:5000"] --> HP["Host port 5000"]
    HP -- "-p 5000:8080" --> CP["Container port 8080"]
    subgraph C["Container: ems-api-qa"]
        CP --> K["Kestrel (ASP.NET Core)"]
        ENV["Env variables<br/>ASPNETCORE_ENVIRONMENT=Staging<br/>ConnectionStrings__Default=..."] --> CFG["IConfiguration"]
        JSON["appsettings.json (image ke andar)"] --> CFG
        CFG --> K
    end
    K --> SQL[("qa-sql.company.local")]
```

Request browser se host port 5000 pe aati hai, Docker usse container ke port 8080 tak forward karta hai jahan Kestrel sun raha hai. Configuration mein `appsettings.json` aur env variables dono aate hain, aur env variable ki value jeet-ti hai — isliye app QA ke SQL Server se connect hoti hai.

## 8. Step-by-step working process

**Port mapping ke andar:**

1. `docker run -p 5000:8080` pe Docker host pe port 5000 reserve karta hai.
2. Docker networking rules (Linux pe iptables / Docker Desktop pe uska proxy) banata hai: host:5000 → container_IP:8080.
3. Browser request host:5000 pe aati hai → forward → container ke 8080 pe Kestrel.

**Environment variables ke andar:**

1. `-e` values container config mein store hoti hain (`docker inspect` mein dikhti hain).
2. Container start hone pe ye main process (`dotnet Ems.Api.dll`) ke environment mein set hoti hain.
3. ASP.NET Core `WebApplication.CreateBuilder` startup pe configuration sources padhta hai, `__` ko `:` maan ke nested keys banata hai.
4. Aapka code `builder.Configuration.GetConnectionString("Default")` se final value padhta hai.

## 9. Installation and configuration

Kuch install nahi. Ek useful cheez: **env file**. Bahut saare variables ho to file mein rakho:

```ini
# ems-qa.env  (is file ko Git mein commit mat karna)
ASPNETCORE_ENVIRONMENT=Staging
ConnectionStrings__Default=Server=qa-sql.company.local;Database=Ems;User Id=ems_app;Password=change-me;TrustServerCertificate=True
Logging__LogLevel__Default=Warning
```

```powershell
docker run -d --name ems-api-qa -p 5000:8080 --env-file ems-qa.env ems-api:1.4.2
```

`.gitignore` mein `*.env` daal do, aur team ke liye `ems.env.example` (bina asli password) commit karo.

## 10. Practical commands and code

Practice ke liye Microsoft ka sample ASP.NET Core image use karte hain (`mcr.microsoft.com/dotnet/samples:aspnetapp`):

```terminal
$ docker run -d --name aspnet1 -p 5000:8080 mcr.microsoft.com/dotnet/samples:aspnetapp
```

Browser mein `http://localhost:5000` kholo — sample app ka page dikhega.

```terminal
$ docker port aspnet1
```

Container ki port mappings list karta hai.

```terminal
$ docker run -d --name aspnet2 -p 5001:80 mcr.microsoft.com/dotnet/samples:aspnetapp
```

Ye jaan-boojh ke galat hai: app 8080 pe sun rahi hai, mapping 80 pe. `http://localhost:5001` fail hoga. Fix:

```terminal
$ docker run -d --name aspnet3 -p 5002:80 -e ASPNETCORE_HTTP_PORTS=80 mcr.microsoft.com/dotnet/samples:aspnetapp
```

Ab app khud port 80 pe sunegi, to mapping match karti hai. (Production mein 8080 hi rakhna behtar hai — non-root ke liye.)

Env variables dekhna:

```terminal
$ docker run --rm -e GREETING=Namaste -e App__Name=EMS alpine env
$ docker inspect aspnet1 --format "{{json .Config.Env}}"
```

Cleanup:

```terminal
$ docker rm -f aspnet1 aspnet2 aspnet3
```

## 11. Expected output

`docker port aspnet1`:

```text
8080/tcp -> 0.0.0.0:5000
```

`docker run --rm -e ... alpine env` mein baaki variables ke saath ye lines dikhengi:

```text
GREETING=Namaste
App__Name=EMS
```

`docker inspect aspnet1 --format "{{json .Config.Env}}"` ek JSON array dikhata hai — image ke apne variables bhi isme honge (jaise `ASPNETCORE_HTTP_PORTS=8080`, `DOTNET_RUNNING_IN_CONTAINER=true`; exact list image version pe depend karti hai).

`http://localhost:5001` (aspnet2) browser mein "connection was reset" ya "can't reach" error dega.

## 12. Common errors and solutions

```callout-mistake
Error: "Bind for 0.0.0.0:5000 failed: port is already allocated"
Kyun: Host ka port 5000 pehle se kisi container ya app (IIS Express, doosra Kestrel) ke paas hai.
Solution: `docker ps` se dhundo, ya doosra host port lo (`-p 5005:8080`). Windows pe `netstat -ano | findstr :5000` se process dekh sakte ho.
```

```callout-mistake
Galti: .NET 8+ app ke liye `-p 5000:80` likhna
Kyun: .NET 8 se container images mein default port 8080 hai, 80 nahi.
Solution: `-p 5000:8080` use karo, ya `ASPNETCORE_HTTP_PORTS` explicitly set karo.
```

```callout-mistake
Galti: `-e ConnectionStrings:Default=...` likhna
Kyun: Linux env variable names mein `:` portable nahi; ASP.NET Core nested keys ke liye `__` expect karta hai.
Solution: `ConnectionStrings__Default` likho.
```

```callout-mistake
Galti: Container ke andar connection string mein `Server=localhost` rakhna
Kyun: Container ka localhost container khud hai, host ya SQL container nahi.
Solution: SQL container ka naam (same Docker network), ya Docker Desktop pe host ke liye `host.docker.internal`.
```

## 13. Industry-level usage

- **12-Factor App** principle: config environment mein, code mein nahi. Cloud platforms (Azure App Service, Container Apps, Kubernetes) sab env variables ke through config dete hain.
- Kubernetes mein env variables **ConfigMap** (normal settings) aur **Secret** (passwords) se aate hain; Azure mein **Key Vault** references.
- Production mein containers aksar seedhe host port pe publish nahi hote — load balancer / ingress traffic route karta hai. Port mapping zyada tar local dev aur simple servers pe use hoti hai.
- Ek hi image ko dev → QA → prod promote karna standard practice hai; environment-specific images banana red flag hai.

## 14. Best practices

- .NET 8+ images mein port 8080 rakho aur non-root chalao.
- Secrets command line pe type mat karo (shell history); `--env-file` (gitignored) ya secret stores.
- `appsettings.json` mein sirf safe defaults; environment-specific values env variables se.
- Local dev mein `-p 127.0.0.1:5000:8080` likh ke port sirf apni machine tak limit kar sakte ho (network ke baaki log access na kar sakein).
- Env variable names consistent rakho aur ek `.env.example` file mein document karo.

## 15. Beginner interview questions

### Q1. `-p 8081:8080` ka matlab kya hai?
Host machine ka port 8081 container ke port 8080 se juda hai. Browser `localhost:8081` pe jayega to request container ke 8080 pe pahunchegi.

### Q2. Container mein environment variable kaise pass karte hain?
`-e KEY=value` flag se, ya bahut saare variables ke liye `--env-file file.env`.

### Q3. ASP.NET Core mein nested config key ko env variable se kaise set karte hain?
Double underscore se: `ConnectionStrings__Default`, `Logging__LogLevel__Default`.

### Q4. .NET 8+ container images ka default port kya hai?
8080. Pehle 80 tha; change isliye hua taaki app non-root user ke saath chal sake.

## 16. Advanced interview questions

### Q1. ASP.NET Core configuration precedence explain karo.
Default builder sources is order mein add karta hai: appsettings.json, appsettings.{Environment}.json, user secrets (Development), environment variables, command-line args. Baad wale sources pehle walon ko override karte hain, isliye env variables JSON files se upar hain.

### Q2. EXPOSE instruction aur -p mein kya farak hai?
Dockerfile ka EXPOSE sirf documentation/metadata hai ki container kaunsa port use karta hai; ye port publish nahi karta. Asli publish `-p` (ya Compose `ports`) se hota hai. `-P` (capital) saare EXPOSE kiye ports ko random host ports pe publish karta hai.

### Q3. Secrets ko env variables mein rakhne ke risks?
`docker inspect` aur process environment se dikh jaate hain, logs/crash dumps mein leak ho sakte hain, child processes inherit karte hain. Production mein mounted secret files, Key Vault, ya managed identity (password hi na ho) behtar hain.

### Q4. Kestrel ko container mein kaunse address pe sunna chahiye aur kyun?
Saare interfaces (`http://+:8080` / `0.0.0.0`) pe, kyunki Docker ka port forwarding container ke network interface pe aata hai. Agar app sirf `127.0.0.1` pe sune to bahar se (port mapping ke through) connection nahi aayega. .NET images ka `ASPNETCORE_HTTP_PORTS` saare interfaces pe bind karta hai.

## 17. Hands-on assignment

- [ ] `mcr.microsoft.com/dotnet/samples:aspnetapp` ko teen alag host ports (5000, 5001, 5002) pe teen containers mein chalao, teeno browser mein kholo
- [ ] Jaan-boojh ke galat port mapping (`:80`) karke error dekho, phir `ASPNETCORE_HTTP_PORTS` se fix karo
- [ ] Ek `practice.env` file banao jisme `ASPNETCORE_ENVIRONMENT=Staging` aur ek custom setting ho; `--env-file` se container chalao aur `docker inspect` se verify karo
- [ ] Apne kisi ASP.NET Core project ki `appsettings.json` dekho aur list banao: kaunsi settings env variables mein shift honi chahiye aur unke `__` wale naam kya honge

## 18. Revision notes

- `-p HOST:CONTAINER` — left host, right container
- .NET 8+ images: default port 8080; badalna ho to `ASPNETCORE_HTTP_PORTS`
- `-e KEY=value` ya `--env-file`; nested keys ke liye `__`
- ASP.NET Core: env variables appsettings.json ko override karte hain
- Same image har environment mein; config env variables se
- Container mein `localhost` = container khud
- EXPOSE sirf documentation; publish `-p` se
- Secrets command line ya Git mein nahi — env file (gitignored) / Key Vault / Kubernetes Secret
