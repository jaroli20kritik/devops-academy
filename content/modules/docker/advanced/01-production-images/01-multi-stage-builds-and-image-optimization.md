---
slug: multi-stage-builds-and-image-optimization
title: Multi-stage builds aur image optimisation
module: docker
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [dockerfile-line-by-line, build-tag-and-run-images]
projectStep: null
officialDocs:
  - https://docs.docker.com/build/building/multi-stage/
  - https://learn.microsoft.com/en-us/dotnet/core/docker/container-images
  - https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu
  - https://github.com/dotnet/dotnet-docker/blob/main/documentation/distroless.md
lastVerified: 2026-12-10
---

## 1. What is it?

**Image optimisation** ka matlab hai production image ko **chhota, fast-to-build aur kam attack surface** wala banana. Iske main tools:

- **Multi-stage builds** — build tools ek stage mein, runtime doosre mein (Dockerfile lesson mein basic dekha).
- **Sahi base image** — .NET ke liye kai variants: default Ubuntu, Alpine, Ubuntu **Chiseled** (distroless), Azure Linux distroless.
- **Layer ordering aur caching** — kam badalne wali cheezein upar.
- **Build cache mounts** — NuGet packages ko builds ke beech cache karna.
- **.dockerignore** — chhota build context.

Ye lesson production-grade EMS API image ko step-by-step optimise karta hai.

## 2. Why do we need it?

Image size aur contents seedha production ko affect karte hain:

- **Deploy speed** — Kubernetes naye node pe pod schedule kare to image pull hoti hai. Badi image = slow scale-out aur slow recovery.
- **Security** — image mein jitne zyada packages (shell, package manager, curl), utni zyada vulnerabilities (CVEs) aur attacker ke liye utne zyada tools.
- **Cost** — registry storage aur network egress ka paisa lagta hai.
- **CI time** — slow builds = slow feedback = developer ka time waste.

## 3. What problem does it solve?

1. **SDK production mein** — single-stage build mein ~ GB ka SDK final image mein chala jata hai. Multi-stage isse hata deta hai.
2. **Vulnerability noise** — security scanner sau CVEs dikhata hai jinmein se zyada tar un OS packages ke hain jo app use hi nahi karti. Distroless/chiseled images mein packages kam, CVEs kam.
3. **Slow builds** — har build pe poora NuGet restore. Layer ordering aur cache mounts se fix.
4. **"Works on Alpine, fails on Ubuntu"** jaisi surprises — base image choice samajh ke pehle se decide karna.

## 4. Simple Hinglish explanation

Image ko **travel bag** socho. Ek hafte ki trip pe poora almirah (SDK, compiler, shell, debugging tools) le jaoge to bag bhaari, airport pe security check lamba (vulnerabilities), aur baggage charge (storage) zyada. Smart traveller sirf zaroori kapde (runtime + app) le jata hai.

**.NET 10 base image options (mcr.microsoft.com/dotnet/aspnet):**

| Tag (example) | Base | Kya khaas |
| --- | --- | --- |
| `10.0` / `10.0-noble` | Ubuntu 24.04 | .NET 10 se default tags Ubuntu pe hain (pehle Debian the); shell + package manager hain |
| `10.0-alpine` | Alpine Linux | Chhota; musl libc — kuch native libraries ke saath compatibility check karna padta hai |
| `10.0-noble-chiseled` | Ubuntu Chiseled (distroless) | Sirf .NET ke zaroori packages; no shell, no package manager, non-root default; ICU/tzdata nahi |
| `10.0-noble-chiseled-extra` | Ubuntu Chiseled + ICU + tzdata | Globalization / timezone chahiye to ye |
| `10.0-azurelinux3.0-distroless` | Azure Linux | Microsoft ka distroless option |

**Chiseled ka important rule:** plain `-chiseled` images mein globalization data (ICU) aur timezone data nahi hota. Microsoft docs ke hisaab se aise size-optimised images sirf un apps ke saath kaam karti hain jo `<InvariantGlobalization>true</InvariantGlobalization>` set karti hain. EMS jaisi app jo dates, cultures aur SQL Server ke saath kaam karti hai, uske liye `-chiseled-extra` safe choice hai.

SDK images ke chiseled variants nahi hote — chiseled sirf runtime stage ke liye hai.

## 5. Normal-life example

```analogy
Travel packing (normal life)               → Image optimisation
Ghar pe saamaan pack karne ki jagah        → Build stage (sdk image)
Sirf zaroori kapde bag mein                → Final stage (runtime + published app)
Bina extra jebon wala locked bag           → Chiseled image (no shell, no package manager)
Charger + adapter wala extra pouch         → -extra variant (ICU + tzdata)
Har trip pe naya saamaan kharidna          → Cache ke bina har build pe NuGet restore
Ghar pe permanent "travel kit" rakhna      → BuildKit cache mount (NuGet cache)
Airport security check                     → Vulnerability scan
```

Farak: travel bag mein bhool gaye to dukaan se khareed lo; chiseled container mein shell nahi hai, to "andar jaake curl install karke debug" possible hi nahi — debugging ka tareeka badalna padta hai (Troubleshooting lesson).

## 6. Software development example

EMS API ka optimised Dockerfile:

```dockerfile
# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src

COPY src/Ems.Api/Ems.Api.csproj src/Ems.Api/
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet restore src/Ems.Api/Ems.Api.csproj

COPY src/ src/
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet publish src/Ems.Api/Ems.Api.csproj -c Release -o /app/publish \
    --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra AS final
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENTRYPOINT ["dotnet", "Ems.Api.dll"]
```

Pichhle version se farak:

- Build stage aur final stage dono same OS family (Ubuntu Noble) — native dependency mismatch ka risk kam.
- `--mount=type=cache` — NuGet packages BuildKit ke cache mein; csproj badalne pe bhi sirf naye packages download.
- `COPY src/ src/` — sirf source folder, poora repo nahi.
- `/p:UseAppHost=false` — native launcher executable nahi banta; hum `dotnet Ems.Api.dll` se chalate hain, to uski zaroorat nahi.
- Final image chiseled-extra: non-root by default (alag `USER` line ki zaroorat nahi, phir bhi likhna harmless hai), no shell.

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Before["Single-stage (unoptimised)"]
        B1["sdk image<br/>(compiler, NuGet, shell, apt)"]
        B2["Source code + obj/bin"]
        B3["Published app"]
        B1 --> B2 --> B3
    end
    subgraph After["Multi-stage + chiseled"]
        A1["Stage build: sdk:10.0-noble<br/>restore (cache mount) + publish"]
        A2["Stage final: aspnet:10.0-noble-chiseled-extra"]
        A3["Sirf /app/publish"]
        A1 -- "COPY --from=build" --> A3
        A2 --> A3
    end
    Before -. "bada image, zyada CVEs" .-> X["Production"]
    After -- "chhota image, kam CVEs, no shell" --> X
```

Upar wala single-stage image SDK, source aur build tools sab production tak le jata hai. Neeche wala sirf runtime aur published output le jata hai, aur chiseled base mein shell / package manager bhi nahi.

## 8. Step-by-step working process

Optimisation ka systematic process:

1. **Measure** — `docker image ls` (size) aur `docker history` (kaunsi layer badi).
2. **Multi-stage** — SDK ko final image se bahar.
3. **Base image choose** — default → chiseled-extra → (agar InvariantGlobalization possible) chiseled. Har change ke baad app test.
4. **Layer order** — csproj + restore pehle, source baad mein.
5. **Cache mounts** — NuGet cache BuildKit mein.
6. **Context chhota** — `.dockerignore`, aur `COPY` mein sirf zaroori folders.
7. **Scan** — vulnerability scanner (`docker scout quickview`) se before/after compare.
8. **Re-measure** — size aur build time note karo.

## 9. Installation and configuration

BuildKit cache mounts ke liye Dockerfile ki pehli line `# syntax=docker/dockerfile:1` rakho (latest stable Dockerfile syntax). Docker Desktop mein BuildKit default hai.

Docker Scout CLI Docker Desktop ke saath aata hai. Local image ki summary:

```powershell
docker scout quickview ems-api:optimised
```

Scout ke kuch features Docker account sign-in maangte hain; ye free plan ke andar basic analysis deta hai — current plan limits Docker ki site pe check karo.

## 10. Practical commands and code

Do versions build karke compare karo (pehla Dockerfile lesson wala, doosra optimised):

```terminal
$ docker build -f src/Ems.Api/Dockerfile -t ems-api:basic .
$ docker build -f src/Ems.Api/Dockerfile.optimised -t ems-api:optimised .
$ docker image ls ems-api
```

Layers ka size:

```terminal
$ docker history ems-api:optimised --format "table {{.CreatedBy}}\t{{.Size}}"
```

Chiseled image mein shell nahi hai — verify:

```terminal
$ docker run --rm --entrypoint sh ems-api:optimised
```

User check (image config se, kyunki andar `whoami` command nahi hai):

```terminal
$ docker image inspect ems-api:optimised --format "{{.Config.User}}"
```

Vulnerabilities compare:

```terminal
$ docker scout quickview ems-api:basic
$ docker scout quickview ems-api:optimised
```

InvariantGlobalization (agar plain chiseled use karna ho) — `Ems.Api.csproj` mein:

```xml
<PropertyGroup>
  <InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup>
```

```code-explain
<InvariantGlobalization>true</InvariantGlobalization>
1. InvariantGlobalization → app culture-specific data (ICU) ke bina chalegi; sab cultures invariant ki tarah behave karenge
2. kab theek → jab app ko Hindi/Indian date-number formatting, culture-aware sorting jaise features nahi chahiye
3. risk      → culture-specific formatting badal sakti hai; poori testing ke baad hi
```

## 11. Expected output

`docker image ls ems-api` mein `optimised` ka size `basic` se kam hoga (exact MB aapki app aur image versions pe depend karenge, isliye yahan numbers nahi likh rahe — khud measure karo aur notes mein likho).

`docker run --rm --entrypoint sh ems-api:optimised` fail hoga:

```text
docker: Error response from daemon: failed to create task for container: ... exec: "sh": executable file not found in $PATH
```

Ye error yahan **achhi** khabar hai — attacker ko bhi shell nahi milega.

`docker image inspect ... {{.Config.User}}` ek non-root UID / user dikhayega (root ya khaali nahi). `docker scout quickview` dono images ke vulnerabilities severity-wise (Critical / High / Medium / Low) dikhata hai; optimised image mein typically kam OS-package findings hoti hain — apne actual numbers compare karo.

## 12. Common errors and solutions

```callout-mistake
Error: Plain chiseled image pe app crash — "Couldn't find a valid ICU package installed on the system"
Kyun: Plain -chiseled mein ICU nahi; app globalization mode mein hai.
Solution: `-chiseled-extra` image use karo, ya testing ke baad `InvariantGlobalization=true` set karo.
```

```callout-mistake
Error: Timezone conversion fail / galat time (TimeZoneInfo.FindSystemTimeZoneById "India Standard Time" not found)
Kyun: Plain chiseled mein tzdata nahi.
Solution: `-chiseled-extra` use karo; app mein UTC store karo aur display pe convert karo.
```

```callout-mistake
Error: Dockerfile mein `RUN apt-get install ...` final chiseled stage mein fail
Kyun: Chiseled image mein package manager (aur shell) nahi hai.
Solution: Jo cheez chahiye wo build stage mein taiyar karke `COPY --from=build` karo; ya non-chiseled base lo.
```

```callout-mistake
Galti: Alpine pe switch karke sochna "bas size kam ho gaya"
Kyun: Alpine musl libc use karta hai; kuch native NuGet packages (jaise kuch image/PDF libraries) glibc expect karte hain.
Solution: Alpine pe poori test suite chalao; doubt ho to Ubuntu chiseled.
```

## 13. Industry-level usage

- Enterprises mein "golden base images" policy hoti hai — jaise sirf Microsoft ke chiseled/distroless images production ke liye approved.
- CI pipelines mein image scan gate: Critical/High CVEs mile to build fail (Module 4 aur 5 mein SonarQube + scanning).
- Image size budgets: kuch teams PR mein image size badhne pe warning deti hain.
- Microsoft ki .NET images base OS update hone ke kuch ghanton mein rebuild hoti hain, isliye teams apni images regularly rebuild karti hain (sirf code change pe nahi) taaki OS patches mil jaayein.

## 14. Best practices

- Multi-stage hamesha; final stage mein sirf runtime + app.
- Production ke liye chiseled-extra (ya chiseled + InvariantGlobalization) consider karo — lekin poori testing ke baad.
- Build aur runtime stages ka OS family same rakho.
- NuGet ke liye cache mounts; csproj pehle copy.
- Images regularly rebuild karo (base image patches ke liye), chahe code na badla ho.
- Har optimisation ke baad size + scan results measure karke record karo — andaaze pe nahi.

## 15. Beginner interview questions

### Q1. Multi-stage build kya hai?
Ek Dockerfile mein multiple `FROM` stages; ek stage mein build, aur final stage mein sirf zaroori output copy hota hai. Final image chhoti aur safe hoti hai.

### Q2. Image size kyun matter karta hai?
Pull time (deploy/scale speed), storage cost, aur security (zyada packages = zyada vulnerabilities).

### Q3. Chiseled image kya hai?
Ubuntu ka distroless style image jisme sirf app ke zaroori packages hote hain — shell aur package manager nahi, aur default mein non-root user.

### Q4. .NET 10 ke default container images kis OS pe hain?
Ubuntu (24.04 "Noble") pe. .NET 9 tak default tags Debian based the.

## 16. Advanced interview questions

### Q1. Plain chiseled aur chiseled-extra mein farak, aur kab kaunsa?
Plain chiseled mein ICU (globalization) aur tzdata nahi — sirf `InvariantGlobalization=true` wali apps ke liye. Extra variant mein ICU + tzdata hai, culture-aware formatting aur timezones wali business apps ke liye.

### Q2. BuildKit cache mount layer cache se kaise alag hai?
Layer cache poori layer reuse karta hai jab inputs same hon; input badla to layer dobara. Cache mount ek persistent folder hai (jaise NuGet packages) jo builds ke beech share hota hai aur image mein nahi jata — csproj badalne pe bhi purane packages dobara download nahi hote.

### Q3. Distroless image mein production issue kaise debug karoge?
Logs aur metrics (stdout, Application Insights), `docker inspect`, ephemeral debug containers (Kubernetes `kubectl debug` se same pod mein tools wala container), ya same app ka non-chiseled debug image alag environment mein. Production image mein shell wapas nahi daalte.

### Q4. Image ko regularly rebuild kyun karna chahiye jab code na badla ho?
Base images mein OS/runtime security patches aate rehte hain. Purani image purane vulnerable packages ke saath chalti rehti hai. Scheduled rebuild + redeploy se patches production tak pahunchte hain.

## 17. Hands-on assignment

- [ ] EMS API ke liye `Dockerfile.optimised` banao (upar jaisa) aur dono versions build karo
- [ ] `docker image ls` aur `docker history` se size table banao: basic vs optimised
- [ ] Chiseled image mein shell na hone ko verify karo aur `{{.Config.User}}` check karo
- [ ] `docker scout quickview` se dono images ke vulnerabilities compare karke screenshot / notes rakho
- [ ] App ke saare endpoints optimised image pe test karo — date formatting aur SQL connection khaas taur pe

## 18. Revision notes

- Optimise = chhota, fast build, kam attack surface
- Multi-stage: SDK sirf build stage mein
- .NET 10 default tags = Ubuntu 24.04 Noble
- Chiseled = no shell, no package manager, non-root; plain chiseled = no ICU/tzdata
- `-chiseled-extra` = ICU + tzdata (business apps ke liye safe)
- InvariantGlobalization=true sirf testing ke baad
- `RUN --mount=type=cache` se NuGet cache
- Measure (size, scan) → optimise → measure
- Images regularly rebuild karo base patches ke liye
