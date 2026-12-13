---
slug: dockerfile-line-by-line
title: ASP.NET Core ka Dockerfile — line by line
module: docker
difficulty: intermediate
order: 1
estimatedMinutes: 60
prerequisites: [images-and-containers, port-mapping-and-environment-variables]
projectStep: 5
officialDocs:
  - https://docs.docker.com/reference/dockerfile/
  - https://learn.microsoft.com/en-us/dotnet/core/docker/build-container
  - https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/8.0/app-user
lastVerified: 2026-12-10
---

## 1. What is it?

**Dockerfile** ek plain text file hai jisme step-by-step instructions likhe hote hain ki image kaise banani hai. Docker in instructions ko upar se neeche padh ke har step ki ek layer banata hai.

Common instructions:

| Instruction | Kaam |
| --- | --- |
| `FROM` | Base image choose karo (har stage ki shuruaat) |
| `WORKDIR` | Container ke andar working folder set karo |
| `COPY` | Host se files image mein copy karo |
| `RUN` | Build ke time command chalao (jaise `dotnet restore`) |
| `ENV` | Environment variable set karo |
| `EXPOSE` | Document karo ki app kaunsa port use karti hai |
| `USER` | Kaunse user se process chalega |
| `ENTRYPOINT` / `CMD` | Container start hone pe kaunsi command chalegi |

Is lesson mein hum EMS ki `Ems.Api` (ASP.NET Core Web API, .NET 10) ke liye production-style Dockerfile banayenge aur har line samjhenge.

## 2. Why do we need it?

Image banane ka sahi, repeatable tareeka Dockerfile hi hai. Ye file Git mein code ke saath rehti hai, to:

- Koi bhi developer ya CI pipeline same image bana sakti hai.
- Code review mein dikhta hai ki image mein kya ja raha hai.
- Version history milti hai — "base image kab badla" Git batayega.

`docker commit` se manually image banana is sab ke against hai. EMS project ka Step 5 ("Create a Dockerfile") yahi lesson hai.

## 3. What problem does it solve?

1. **Manual server setup** — "server pe .NET runtime install karo, files copy karo" jaise runbook steps code ban jaate hain.
2. **Build machine dependency** — build container ke andar SDK image mein hota hai, to developer ki machine pe kaunsa SDK hai fark nahi padta.
3. **Heavy images** — multi-stage Dockerfile se final image mein sirf runtime aur published DLLs jaate hain, SDK aur source code nahi.
4. **Security** — `USER` instruction se app root ki jagah non-root user se chalti hai.

## 4. Simple Hinglish explanation

Dockerfile ek **recipe** hai. Recipe ke do hisse hain:

- **Stage 1 — Kitchen (build):** bade bartan, gas, chopping board (yaani .NET SDK, ~ GB size). Yahan code restore, build aur publish hota hai.
- **Stage 2 — Serving plate (runtime):** sirf taiyar khana plate mein (ASP.NET Core runtime + published DLLs). Customer ko kitchen ke bartan nahi diye jaate.

Isi ko **multi-stage build** kehte hain: ek Dockerfile mein do `FROM`. Final image sirf aakhri stage ki hoti hai; pehle stage ki cheezein (SDK, source code, obj folders) final image mein nahi jaati — sirf wo files jaati hain jo `COPY --from=build` se explicitly copy ki.

Layer caching ka rule yaad rakho: **jo cheez kam badalti hai wo upar, jo zyada badalti hai wo neeche.** NuGet packages (`.csproj`) kam badalte hain, source code roz. Isliye pehle sirf `.csproj` copy karke `dotnet restore`, phir baaki code. Code badla to restore wali layer cache se aayegi — build fast.

## 5. Normal-life example

```analogy
Mithai ki dukaan (normal life)                → Dockerfile
Recipe card                                   → Dockerfile
Kitchen mein bade bartan aur gas              → Build stage (sdk image)
Pehle ingredients ki list mangwana            → .csproj copy + dotnet restore
Mithai banana                                 → dotnet publish
Sirf mithai dabbe mein pack karna             → COPY --from=build (runtime stage)
Dabba (bina kitchen ke saamaan)               → Final image (aspnet image + DLLs)
Dabbe pe "dukaan ka helper khole, malik nahi" → USER $APP_UID (non-root)
```

Ingredients ki list (csproj) roz nahi badalti, isliye agar wo same hai to dukaan purane mangwaye ingredients (cached restore layer) hi use karti hai — sirf mithai dobara banti hai.

## 6. Software development example

EMS solution ka structure (Visual Studio 2026):

```text
Ems/
├─ Ems.sln
├─ src/Ems.Api/Ems.Api.csproj
├─ src/Ems.Api/Program.cs, Controllers/...
└─ src/Ems.Api/Dockerfile
```

Ye hai `src/Ems.Api/Dockerfile`. Build context solution root hoga (`docker build -f src/Ems.Api/Dockerfile .`):

```dockerfile
# syntax=docker/dockerfile:1

# ---------- Stage 1: build ----------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/Ems.Api/Ems.Api.csproj src/Ems.Api/
RUN dotnet restore src/Ems.Api/Ems.Api.csproj

COPY . .
RUN dotnet publish src/Ems.Api/Ems.Api.csproj -c Release -o /app/publish --no-restore

# ---------- Stage 2: runtime ----------
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
USER $APP_UID

ENTRYPOINT ["dotnet", "Ems.Api.dll"]
```

Section 10 mein har line ka matlab hai. Solution root pe ek `.dockerignore` bhi banana zaroori hai (Section 9).

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Ctx["Build context (solution folder)"]
        CS["Ems.Api.csproj"]
        SRC["Source code (.cs)"]
        DI[".dockerignore<br/>bin/ obj/ .vs/ excluded"]
    end
    subgraph S1["Stage 1: build (dotnet/sdk:10.0)"]
        R["COPY csproj → dotnet restore<br/>(cached layer)"]
        P["COPY . . → dotnet publish -c Release"]
        R --> P
    end
    subgraph S2["Stage 2: final (dotnet/aspnet:10.0)"]
        F["COPY --from=build /app/publish"]
        U["USER $APP_UID, EXPOSE 8080<br/>ENTRYPOINT dotnet Ems.Api.dll"]
        F --> U
    end
    CS --> R
    SRC --> P
    P -- "sirf published DLLs" --> F
    U --> IMG[("Image: ems-api:1.0")]
```

Build context se files stage 1 mein jaati hain jahan SDK restore aur publish karta hai. Stage 2 mein sirf `/app/publish` folder copy hota hai — SDK, source aur obj folders final image mein nahi pahunchte.

## 8. Step-by-step working process

`docker build -f src/Ems.Api/Dockerfile -t ems-api:1.0 .` chalane pe:

1. **Context bhejna** — CLI current folder (`.`) ki files (`.dockerignore` ke exclusions ke baad) BuildKit ko bhejta hai.
2. **Stage build start** — `sdk:10.0` image pull (pehli baar).
3. **csproj copy + restore** — agar csproj nahi badla aur pehle build ho chuka hai, to "CACHED" — restore skip.
4. **Source copy + publish** — code badla hai to ye step dobara chalta hai; Release build, output `/app/publish`.
5. **Stage final** — `aspnet:10.0` pull, publish folder copy.
6. **Metadata** — ENV, EXPOSE, USER, ENTRYPOINT image config mein likhe jaate hain (inki layer size ~0).
7. **Tag** — final image ko `ems-api:1.0` naam milta hai. Build stage ki layers build cache mein rehti hain, final image mein nahi.

## 9. Installation and configuration

Visual Studio 2026 mein (VS 2022 mein bhi same menu hai): project pe right-click → **Add → Docker Support** → Target OS **Linux** → (Container build type: Dockerfile). VS ek Dockerfile bana deta hai jo upar wale jaisa hi hota hai (VS ka version `base`/`build`/`publish`/`final` chaar stages use karta hai, debugging ke liye). Dono approaches theek hain; humara version seekhne ke liye simple hai.

**.dockerignore** (solution root pe) — ye build context se faltu files hata deta hai, build fast karta hai aur galti se secrets image mein jaane se rokta hai:

```text
**/bin/
**/obj/
**/.vs/
**/.vscode/
**/*.user
**/node_modules/
**/appsettings.Development.json
**/*.env
.git/
Dockerfile*
```

```code-explain
**/bin/ **/obj/ ... .git/
1. **/bin/ **/obj/        → local build output; container mein fresh restore/publish hoga, inki zaroorat nahi
2. **/.vs/ *.user         → Visual Studio ki local settings
3. appsettings.Development.json → developer ki local settings production image mein nahi jaani chahiye
4. *.env                  → secrets wali env files
5. .git/                  → poori Git history — bada aur sensitive
```

## 10. Practical commands and code

Dockerfile ki har line:

```code-explain
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
1. FROM          → base image; har stage FROM se shuru hota hai
2. sdk:10.0      → .NET 10 SDK image: compiler, NuGet, dotnet CLI — build ke liye
3. AS build      → is stage ka naam, taaki aage COPY --from=build likh sakein
```

```code-explain
WORKDIR /src
1. WORKDIR /src → container ke andar /src folder banao (agar nahi hai) aur aage ki commands yahin chalengi — `cd` jaisa, lekin permanent
```

```code-explain
COPY src/Ems.Api/Ems.Api.csproj src/Ems.Api/
1. COPY <source> <dest> → build context se image mein copy
2. sirf .csproj pehle    → taaki agla restore step cache ho sake jab tak dependencies na badlein
```

```code-explain
RUN dotnet restore src/Ems.Api/Ems.Api.csproj
1. RUN            → image build ke time command chalao, result ek nayi layer
2. dotnet restore → NuGet packages download; ye layer tab tak cached rahegi jab tak csproj same hai
```

```code-explain
RUN dotnet publish src/Ems.Api/Ems.Api.csproj -c Release -o /app/publish --no-restore
1. -c Release     → optimized Release build (Debug nahi)
2. -o /app/publish → output folder
3. --no-restore   → restore pehle ho chuka hai, dobara mat karo
```

```code-explain
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
1. naya FROM   → naya stage, khaali shuruaat; pichhle stage ka kuch bhi automatically nahi aata
2. aspnet:10.0 → sirf ASP.NET Core runtime — SDK se kaafi chhota
```

```code-explain
COPY --from=build /app/publish .
1. --from=build  → host se nahi, "build" stage se copy karo
2. /app/publish  → sirf published output
3. .             → current WORKDIR (/app) mein
```

```code-explain
ENV ASPNETCORE_ENVIRONMENT=Production
1. ENV → image mein default env variable; `docker run -e` se override ho sakta hai
```

```code-explain
EXPOSE 8080
1. EXPOSE 8080 → documentation: app 8080 pe sunti hai (.NET 8+ images ka default). Port publish -p se hi hoga
```

```code-explain
USER $APP_UID
1. USER     → aage ki instructions aur container process is user se chalenge
2. $APP_UID → .NET 8+ images mein built-in non-root "app" user ki UID ka env variable (Microsoft ke docs ke hisaab se 1654); UID se set karna Kubernetes runAsNonRoot check ke liye zaroori hai
```

```code-explain
ENTRYPOINT ["dotnet", "Ems.Api.dll"]
1. ENTRYPOINT    → container start hone pe yahi process chalega (PID 1)
2. JSON array form (exec form) → shell ke bina directly process chalta hai, isliye SIGTERM sahi se app tak pahunchta hai
```

Build aur run:

```terminal
$ docker build -f src/Ems.Api/Dockerfile -t ems-api:1.0 .
$ docker run -d --name ems-api -p 5000:8080 ems-api:1.0
$ docker exec ems-api whoami
```

## 11. Expected output

`docker build` (BuildKit) ka output kuch aisa — step numbers aur timings alag honge:

```text
[+] Building 48.2s (14/14) FINISHED
 => [build 3/6] COPY src/Ems.Api/Ems.Api.csproj src/Ems.Api/
 => [build 4/6] RUN dotnet restore src/Ems.Api/Ems.Api.csproj
 => [build 6/6] RUN dotnet publish ... -o /app/publish --no-restore
 => [final 3/3] COPY --from=build /app/publish .
 => naming to docker.io/library/ems-api:1.0
```

Sirf ek `.cs` file badal ke dobara build karo to restore step ke saamne `CACHED` dikhega aur build kaafi fast hoga:

```text
 => CACHED [build 4/6] RUN dotnet restore src/Ems.Api/Ems.Api.csproj
```

`docker exec ems-api whoami` ka output `app` hona chahiye (root nahi). Aapka koi API endpoint (jaise `http://localhost:5000/api/employees`) browser / Postman se respond karega. (.NET 9 se Web API template mein Swagger UI default nahi aata; built-in OpenAPI document development mein `/openapi/v1.json` pe milta hai.)

## 12. Common errors and solutions

```callout-mistake
Error: "COPY failed: file not found in build context" / "failed to compute cache key: ... not found"
Kyun: COPY ka path build context ke relative hai, Dockerfile ke nahi; ya .dockerignore ne file exclude kar di.
Solution: Build solution root se chalao (`docker build -f src/Ems.Api/Dockerfile .`) aur paths context ke hisaab se likho.
```

```callout-mistake
Error: Container start hote hi exit — logs mein "Could not execute because the specified command or file was not found" / "The application 'Ems.Api.dll' does not exist"
Kyun: ENTRYPOINT mein DLL ka naam galat (assembly name project name se alag ho sakta hai).
Solution: `docker run --rm --entrypoint ls ems-api:1.0 /app` se files dekho aur sahi DLL naam likho.
```

```callout-mistake
Error: "Access to the path '/app/...' is denied" (runtime pe)
Kyun: Non-root user ko /app mein likhne ki permission nahi; app logs ya uploads wahan likh rahi hai.
Solution: App ko read-only folder mein likhne mat do — logs stdout pe, files volume / blob storage mein. Zaroori ho to specific folder ki ownership `--chown=$APP_UID` se set karo.
```

```callout-mistake
Galti: .dockerignore na banana
Kyun: bin/obj aur .git context mein jaate hain — build slow, cache baar-baar toot-ta, aur local secrets image mein aa sakte hain.
Solution: Upar wali .dockerignore solution root pe rakho.
```

## 13. Industry-level usage

- Har service ke repo mein uska Dockerfile hota hai aur CI pipeline wahi Dockerfile use karti hai — "jo developer ne banaya, wahi CI banata hai".
- Companies base image versions control karti hain (`sdk:10.0`, `aspnet:10.0` jaise major tags ya pinned digests) aur automation (Dependabot/Renovate) se update PRs aate hain.
- Non-root (`USER $APP_UID`) ab industry default hai; Kubernetes policies root containers ko block kar sakti hain.
- .NET SDK mein `dotnet publish /t:PublishContainer` se bina Dockerfile ke bhi image ban sakti hai — kuch teams ye use karti hain; Dockerfile zyada flexible aur universal hai, isliye course mein Dockerfile seekh rahe hain.

## 14. Best practices

- Multi-stage build: SDK sirf build stage mein.
- Pehle `.csproj` copy + restore, phir source — layer caching.
- `.dockerignore` hamesha.
- Exec form ENTRYPOINT (`["dotnet", "App.dll"]`), shell form nahi.
- `USER $APP_UID` — root se mat chalao.
- Secrets kabhi `ENV` ya `COPY` se image mein mat daalo; image ki history se nikale ja sakte hain.
- Ek container = ek process; Dockerfile mein multiple services start mat karo.

## 15. Beginner interview questions

### Q1. Dockerfile kya hai?
Text file jisme instructions hain ki image kaise banegi — base image, files copy, build commands, aur start command. `docker build` ise padh ke image banata hai.

### Q2. RUN, CMD aur ENTRYPOINT mein farak?
RUN build time pe chalta hai aur layer banata hai. CMD aur ENTRYPOINT container start hone pe chalne wali command define karte hain; ENTRYPOINT main executable hai, CMD default arguments (jo `docker run` pe override ho sakte hain).

### Q3. COPY aur WORKDIR kya karte hain?
WORKDIR container ke andar current directory set karta hai; COPY build context se files image mein copy karta hai.

### Q4. .dockerignore kyun zaroori hai?
Build context se faltu aur sensitive files (bin, obj, .git, local env files) hata deta hai — build fast, image chhoti aur safe.

## 16. Advanced interview questions

### Q1. Multi-stage build ke fayde explain karo .NET ke context mein.
SDK image sirf build stage mein use hoti hai; final image mein sirf ASP.NET runtime aur published output. Image chhoti hoti hai, attack surface kam (compiler, source code nahi), aur build tools production mein nahi jaate.

### Q2. csproj ko alag se pehle copy kyun karte hain?
Layer cache ke liye. Restore layer ka cache key csproj file ke content pe depend karta hai. Code badalne se csproj nahi badalta, to restore cache se aata hai aur sirf publish dobara hota hai.

### Q3. Exec form aur shell form ENTRYPOINT mein farak, aur kyun matter karta hai?
Exec form (`["dotnet","App.dll"]`) process ko directly PID 1 banata hai. Shell form (`dotnet App.dll`) `/bin/sh -c` ke through chalta hai, to shell PID 1 hota hai aur SIGTERM app tak nahi pahunchta — graceful shutdown toot-ta hai aur `docker stop` 10 second ke baad force kill karta hai.

### Q4. `USER app` ki jagah `USER $APP_UID` kyun recommend kiya jata hai?
Kubernetes ka `runAsNonRoot` check image metadata mein numeric UID dekhta hai; username se wo verify nahi kar sakta. `$APP_UID` numeric UID deta hai bina magic number hardcode kiye.

## 17. Hands-on assignment

- [ ] Visual Studio mein ek ASP.NET Core Web API (.NET 10) banao ya EMS API use karo
- [ ] Upar wala Dockerfile aur .dockerignore likho (VS ka generated Dockerfile bhi compare karo — kya farak hai?)
- [ ] `docker build` chalao, phir ek controller mein chhota change karke dobara build karo aur `CACHED` restore step dekho
- [ ] Container chalao, API endpoint call karo, `docker exec ems-api whoami` se non-root verify karo
- [ ] `docker image ls` mein `ems-api:1.0` ka size aur `mcr.microsoft.com/dotnet/sdk:10.0` ka size compare karo

## 18. Revision notes

- Dockerfile = image ki recipe; har instruction ek layer (metadata wale ~0 size)
- Multi-stage: `sdk` image mein build/publish, `aspnet` image mein sirf output
- Pehle csproj + restore, phir source → fast cached builds
- Build context ke relative paths; `.dockerignore` se bin/obj/.git/secrets bahar
- .NET 8+ images: port 8080, non-root `USER $APP_UID`
- Exec form ENTRYPOINT taaki SIGTERM app tak pahunche
- Secrets kabhi image mein nahi
- EMS project Step 5 = ye Dockerfile
