---
slug: build-tag-and-run-images
title: Image build, tag, run aur push — EMS API
module: docker
difficulty: intermediate
order: 2
estimatedMinutes: 45
prerequisites: [dockerfile-line-by-line, docker-hub-and-registries]
projectStep: 6
officialDocs:
  - https://docs.docker.com/reference/cli/docker/buildx/build/
  - https://docs.docker.com/build/cache/
lastVerified: 2026-12-10
---

## 1. What is it?

Dockerfile likhne ke baad teen kaam hote hain:

1. **Build** — `docker build` Dockerfile + build context se image banata hai (Docker ka modern builder **BuildKit** hai, jo Docker Desktop mein default hai).
2. **Tag** — image ko meaningful naam aur version dena: `ems-api:1.0`, `ems-api:3f2c1a9`, `myregistry.azurecr.io/ems-api:1.0`.
3. **Run / Push** — locally container chala ke test karna, phir registry pe push karna taaki doosre environments use kar sakein.

Ye EMS project ke Step 6 (Build the Docker image) aur Step 7 (Run the application locally) hain.

## 2. Why do we need it?

Dockerfile sirf recipe hai — khana tab banta hai jab build chalta hai. Aur build ke saath **tagging strategy** decide karti hai ki production mein kaunsa version chal raha hai, rollback kaise hoga, aur bug report aaye to code ka kaunsa commit dekhna hai.

Galat tagging (sab kuch `latest`) real teams mein sabse common DevOps galtiyon mein se ek hai.

## 3. What problem does it solve?

1. **Traceability** — image tag mein version / commit SHA ho to production issue seedha Git commit tak trace hota hai.
2. **Fast feedback** — build cache samajh ke builds seconds mein, minutes mein nahi.
3. **Local = Production** — locally wahi image test hoti hai jo push hogi.
4. **Build arguments** — ek Dockerfile se alag configurations (jaise Debug/Release) bina file copy kiye.

## 4. Simple Hinglish explanation

`docker build` ka basic format:

`docker build -f <Dockerfile path> -t <naam:tag> <build context>`

- **Build context** (aakhri `.`) — wo folder jiski files Docker ko bheji jaati hain. Dockerfile ke `COPY` isi folder ke relative chalte hain.
- **-f** — Dockerfile kahan hai (default: context mein `Dockerfile`).
- **-t** — naam aur tag. Ek build mein multiple `-t` de sakte ho.

**Tagging strategy (recommended):**

| Tag | Kab | Example |
| --- | --- | --- |
| Commit SHA | Har CI build | `ems-api:3f2c1a9` |
| Semantic version | Release pe | `ems-api:1.4.2` |
| Environment pointer | Optional, sirf convenience | `ems-api:staging` |
| `latest` | Local experiments only | `ems-api:latest` |

Ek hi image ke kai tags ho sakte hain — `docker tag` copy nahi banata, sirf naya naam jodta hai (same image ID).

**Build arguments:** `ARG` Dockerfile mein variable declare karta hai jo sirf build time pe milta hai: `docker build --build-arg CONFIGURATION=Debug`. Runtime config ke liye ARG nahi, ENV / env variables use karo, aur secrets ARG se kabhi mat do (image history mein dikh jaate hain).

## 5. Normal-life example

```analogy
Book publishing (normal life)                 → Docker
Manuscript + printing instructions            → Source code + Dockerfile
Printing press chalana                        → docker build
ISBN number                                   → Commit SHA tag (unique, permanent)
"2nd Edition" label                           → Version tag (1.4.2)
"Bestseller" sticker (baad mein badal sakta)  → latest / staging tag
Bookstore mein bhejna                         → docker push
Print se pehle proof copy padhna              → docker run locally
```

Ek book pe ISBN aur edition dono hote hain — waise hi ek image pe SHA aur version dono tags. Technical farak: Docker image ka "ISBN" asal mein digest hai; SHA tag Git commit se juda human label hai.

## 6. Software development example

EMS API ke liye developer ka local flow (PowerShell, solution root pe):

```powershell
$sha = git rev-parse --short HEAD
docker build -f src/Ems.Api/Dockerfile -t ems-api:$sha -t ems-api:local .
docker run -d --name ems-api -p 5000:8080 -e ASPNETCORE_ENVIRONMENT=Development ems-api:local
```

Postman se `GET http://localhost:5000/api/employees` call karo. Sab theek ho to Docker Hub (practice) pe push:

```powershell
docker tag ems-api:$sha myname/ems-api:$sha
docker push myname/ems-api:$sha
```

Real project mein push CI pipeline (GitHub Actions) karegi, Azure Container Registry pe — Module 4 aur 6 mein. Developer aksar sirf local build + run karta hai.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant CLI as docker CLI
    participant BK as BuildKit
    participant Cache as Build cache
    participant Reg as Registry
    Dev->>CLI: docker build -t ems-api:3f2c1a9 .
    CLI->>BK: Dockerfile + build context
    BK->>Cache: Is step ka cache hai?
    Cache-->>BK: restore CACHED, publish naya
    BK-->>CLI: Image ID sha256:...
    Dev->>CLI: docker run -p 5000:8080 ems-api:3f2c1a9
    Dev->>CLI: docker push myname/ems-api:3f2c1a9
    CLI->>Reg: Sirf missing layers upload
```

Build ke time BuildKit har step ka cache check karta hai; jo step aur uske inputs nahi badle wo cache se aata hai. Push ke time sirf wo layers upload hoti hain jo registry pe nahi hain.

## 8. Step-by-step working process

1. **Context transfer** — `.` folder (minus `.dockerignore`) BuildKit ko jata hai. Bada context = slow build; isliye `.dockerignore`.
2. **Dockerfile parse** — stages aur instructions ka graph banta hai. BuildKit independent stages parallel bhi chala sakta hai.
3. **Cache lookup** — har instruction ke liye: instruction text + parent layer + (COPY ke liye) files ka checksum. Match hua to CACHED.
4. **Execute** — cache miss pe instruction chalti hai; uske baad ki saari instructions bhi dobara chalti hain (cache chain toot jati hai).
5. **Export** — final stage ki image local image store mein, tags ke saath.
6. **Run** — image se container (pichhle lessons jaisa).
7. **Push** — tag ke registry host pe layers + manifest upload.

## 9. Installation and configuration

BuildKit Docker Desktop mein default hai — kuch configure nahi karna.

Build cache bahut jagah le sakta hai. Dekhne aur saaf karne ke liye:

```powershell
docker buildx du
docker builder prune
```

`docker builder prune` unused build cache hata deta hai (agla build thoda slow hoga kyunki cache rebuild hoga).

## 10. Practical commands and code

```terminal
$ docker build -f src/Ems.Api/Dockerfile -t ems-api:1.0 -t ems-api:latest .
```

```code-explain
docker build -f src/Ems.Api/Dockerfile -t ems-api:1.0 -t ems-api:latest .
1. -f src/Ems.Api/Dockerfile → Dockerfile ka path
2. -t ems-api:1.0             → pehla tag
3. -t ems-api:latest          → doosra tag, same image
4. .                          → build context = current folder (solution root)
```

```terminal
$ docker image ls ems-api
```

Dono tags ki IMAGE ID same hogi.

```terminal
$ docker build --no-cache -f src/Ems.Api/Dockerfile -t ems-api:clean .
```

`--no-cache` cache ignore karke sab steps dobara chalata hai — cache ki wajah se ajeeb problems lag rahi hon tab use karo.

```terminal
$ docker build --progress=plain -f src/Ems.Api/Dockerfile -t ems-api:debug .
```

`--progress=plain` har step ka poora output dikhata hai (RUN commands ka output debug karne ke liye).

ARG ka example (Dockerfile mein):

```dockerfile
ARG CONFIGURATION=Release
RUN dotnet publish src/Ems.Api/Ems.Api.csproj -c $CONFIGURATION -o /app/publish --no-restore
```

```terminal
$ docker build --build-arg CONFIGURATION=Debug -f src/Ems.Api/Dockerfile -t ems-api:debug .
```

Run aur verify:

```terminal
$ docker run -d --name ems-api -p 5000:8080 ems-api:1.0
$ docker logs ems-api
```

## 11. Expected output

`docker image ls ems-api`:

```text
REPOSITORY   TAG       IMAGE ID       CREATED          SIZE
ems-api      1.0       a1b2c3d4e5f6   2 minutes ago    [size]
ems-api      latest    a1b2c3d4e5f6   2 minutes ago    [size]
```

Same IMAGE ID = ek hi image, do naam. Size aapki app aur .NET image version pe depend karega.

`docker logs ems-api` mein ASP.NET Core ka startup log, kuch aisa:

```text
info: Microsoft.Hosting.Lifetime[14]
      Now listening on: http://[::]:8080
info: Microsoft.Hosting.Lifetime[0]
      Application started. Press Ctrl+C to shut down.
info: Microsoft.Hosting.Lifetime[0]
      Hosting environment: Production
```

"Now listening on: http://[::]:8080" confirm karta hai ki app saare interfaces pe port 8080 pe sun rahi hai — isliye `-p 5000:8080` kaam karta hai.

## 12. Common errors and solutions

```callout-mistake
Error: "error MSB1009: Project file does not exist" (RUN dotnet restore step pe)
Kyun: COPY ne csproj ko us path pe nahi rakha jahan restore dhoond raha hai.
Solution: `--progress=plain` se build chalao, WORKDIR + COPY destination ko restore path se match karo.
```

```callout-mistake
Error: "NU1301: Unable to load the service index for source https://api.nuget.org/v3/index.json"
Kyun: Build container ko internet / company proxy access nahi, ya private NuGet feed ke credentials nahi.
Solution: Docker Desktop ke proxy settings check karo; private feed ke liye BuildKit secret mount use karo (credentials image mein bake mat karo).
```

```callout-mistake
Galti: Har baar code change pe poora restore dobara hona (build bahut slow)
Kyun: Dockerfile mein `COPY . .` restore se pehle hai, to har code change cache tod deta hai.
Solution: Pehle sirf csproj COPY + restore, phir `COPY . .`.
```

```callout-mistake
Galti: Purana container chal raha tha, naya image build kiya, browser mein change nahi dikha
Kyun: Chalta container purani image se bana hai; build se running container update nahi hota.
Solution: `docker rm -f ems-api` aur naye tag se `docker run` dobara.
```

## 13. Industry-level usage

- CI pipelines image ko commit SHA se tag karti hain aur release branch / Git tag pe semantic version bhi.
- **Build once, promote everywhere:** QA mein test hui image ka digest hi production mein deploy hota hai — production ke liye dobara build nahi.
- CI mein build cache registry ya GitHub Actions cache mein store kiya jata hai taaki fresh runners pe bhi builds fast hon (Module 4).
- Multi-platform images (`linux/amd64` + `linux/arm64`) `docker buildx build --platform` se banti hain — ARM servers ke liye.

## 14. Best practices

- Har image pe immutable tag (SHA / version); `latest` sirf local.
- Push se pehle locally run karke basic smoke test.
- `--progress=plain` debugging ke liye yaad rakho.
- ARG mein secrets nahi; BuildKit secret mounts use karo.
- Purane local images aur build cache regular prune karo.

## 15. Beginner interview questions

### Q1. `docker build` command ke main parts kya hain?
`-f` (Dockerfile path), `-t` (naam:tag), aur aakhri argument build context (folder jiski files Docker ko milti hain).

### Q2. Build context kya hai?
Wo folder jiski files build ke time Docker ko bheji jaati hain. COPY instructions isi ke relative paths use karti hain.

### Q3. Ek image ke multiple tags ho sakte hain?
Haan. `docker tag` ya multiple `-t` se ek hi image ID ko kai naam diye ja sakte hain; storage double nahi hota.

### Q4. Code change ke baad running container mein change kyun nahi dikhta?
Container purani image se bana hai. Nayi image build karke container ko recreate (rm + run) karna padta hai.

## 16. Advanced interview questions

### Q1. Docker build cache invalidation kaise kaam karta hai?
Har instruction ka cache key uske text, parent layer aur COPY/ADD ke liye files ke checksums se banta hai. Kisi step ka cache miss hua to uske baad ke saare steps dobara chalte hain.

### Q2. ARG aur ENV mein farak?
ARG sirf build time pe available hai (final image ke environment mein nahi, lekin image history mein value dikh sakti hai). ENV image mein store hota hai aur runtime pe container ko milta hai. Secrets dono mein nahi.

### Q3. "Build once, deploy many" kyun important hai?
Har environment ke liye dobara build karne se alag dependencies / base image versions aa sakte hain — tested artifact aur deployed artifact alag ho jate hain. Ek hi digest promote karne se guarantee hai ki tested image hi production mein hai.

### Q4. Private NuGet feed ke credentials Docker build mein safely kaise doge?
BuildKit secret mounts (`RUN --mount=type=secret,id=nuget ...` aur `docker build --secret id=nuget,src=...`) — secret sirf us RUN step ke time file ki tarah milta hai aur kisi layer mein save nahi hota.

## 17. Hands-on assignment

- [ ] EMS API (ya apni ASP.NET Core API) ko commit SHA aur `local` — do tags ke saath build karo
- [ ] Container chalao, Postman se ek endpoint call karo, `docker logs` mein "Now listening on" line dhundo
- [ ] Ek controller mein change karo, rebuild karo — `CACHED` steps note karo; phir `COPY . .` ko restore se upar le jaake rebuild karo aur time compare karo (phir wapas theek kar do)
- [ ] `ARG CONFIGURATION` add karke Debug build banao
- [ ] Image ko apne Docker Hub account pe push karo aur doosre folder mein `docker pull` karke chalao

## 18. Revision notes

- `docker build -f <Dockerfile> -t <naam:tag> <context>`
- Build context ke relative COPY paths; `.dockerignore` se chhota context
- Ek image, kai tags (same IMAGE ID)
- Tagging: commit SHA + version; `latest` sirf local
- Cache miss ke baad ke saare steps dobara chalte hain
- `--no-cache` aur `--progress=plain` debugging ke liye
- ARG = build time, ENV = runtime; secrets dono mein nahi
- Naya image → container recreate karo
- Build once, promote everywhere
