---
slug: docker-hub-and-registries
title: Docker Hub aur Container Registries
module: docker
difficulty: beginner
order: 2
estimatedMinutes: 35
prerequisites: [images-and-containers]
projectStep: null
officialDocs:
  - https://docs.docker.com/docker-hub/usage/
  - https://learn.microsoft.com/en-us/azure/container-registry/container-registry-intro
lastVerified: 2026-12-10
---

## 1. What is it?

**Container registry** ek server hai jahan Docker images store hoti hain, taaki doosri machines unhe download (**pull**) kar sakein aur aap apni images upload (**push**) kar sako.

Registry ke andar **repositories** hoti hain (ek app ki saari versions ka folder, jaise `dotnet/aspnet`), aur har repository mein **tags** (versions, jaise `10.0`).

Common registries:

- **Docker Hub** (`docker.io`) — Docker ki default public registry. `docker pull nginx` yahin se aata hai.
- **Microsoft Artifact Registry** (`mcr.microsoft.com`) — Microsoft ki official images: .NET, SQL Server.
- **Azure Container Registry (ACR)** — Azure mein aapki company ki private registry (`<naam>.azurecr.io`). Hum EMS project ki images yahin push karenge.
- **GitHub Container Registry** (`ghcr.io`).

## 2. Why do we need it?

Image aapke laptop pe bani, lekin chalni chahiye test server, CI pipeline, aur Kubernetes cluster pe. Image ko ek machine se doosri tak pahunchane ka standard tareeka registry hai — bilkul jaise code ke liye GitHub hai, waise images ke liye registry.

Bina registry ke aapko image ko file mein save karke (`docker save`) manually copy karna padega — slow, error-prone, aur versioning ka koi system nahi.

## 3. What problem does it solve?

1. **Image distribution** — ek baar push, kahin bhi pull. Kubernetes nodes khud registry se image le aate hain.
2. **Versioning** — har version ek tag; rollback ka matlab purana tag dobara deploy karna.
3. **Access control** — private registry mein sirf authorized log/pipelines push-pull kar sakte hain. Company ka code public nahi hota.
4. **Layer de-duplication** — registry bhi layers store karti hai; jo layers pehle se hain wo dobara upload/download nahi hoti.

## 4. Simple Hinglish explanation

Registry ko **image ka GitHub** samjho:

| Git / GitHub | Docker / Registry |
| --- | --- |
| Repository | Repository |
| Commit / tag | Image tag |
| `git push` | `docker push` |
| `git pull` / clone | `docker pull` |
| Private repo + permissions | Private registry + login |

Image ka poora naam padhne ka tareeka:

`ghcr.io/mycompany/ems-api:1.4.2` = registry `ghcr.io` + namespace `mycompany` + repository `ems-api` + tag `1.4.2`.

Jab registry ka naam nahi likhte (`nginx`), Docker maan leta hai ki `docker.io/library/nginx:latest` chahiye. `library` Docker Hub ki official images ka namespace hai.

**Docker Hub pull limits:** free usage pe limits hain. 10 Dec 2026 ko [Docker docs](https://docs.docker.com/docker-hub/usage/) ke hisaab se unauthenticated users ko har IP address pe 6 ghante mein 100 pulls, aur free Personal account se login karke 200 pulls milte hain; paid plans pe unlimited. Isliye CI pipelines mein Docker Hub login ya apni registry use karna best hai.

## 5. Normal-life example

```analogy
Library (normal life)                     → Container registry
Public library (koi bhi book le sakta)    → Docker Hub public repositories
Company ki internal library               → Azure Container Registry (private)
Book ka naam                              → Repository (ems-api)
Book ka edition                           → Tag (1.4.2)
Library card                              → docker login (credentials)
Book wapas jama karna / nayi book dena    → docker push
Book issue karana                         → docker pull
Ek din mein limited books issue           → Docker Hub pull rate limit
```

Farak: library mein ek book ek time pe ek hi insaan le sakta hai. Registry se image ek saath hazaar machines pull kar sakti hain — copy banti hai, original wahi rehta hai.

## 6. Software development example

EMS project mein image ka safar:

1. Developer laptop pe `docker build -t ems-api:dev .` — local test.
2. GitHub Actions pipeline har merge pe image banati hai aur tag karti hai: `emsregistry.azurecr.io/ems-api:3f2c1a9` (commit SHA).
3. Pipeline `docker push` se ACR mein bhejti hai. Login GitHub Secrets / managed identity se hota hai, password code mein nahi.
4. AKS (Kubernetes) ka deployment YAML kehta hai `image: emsregistry.azurecr.io/ems-api:3f2c1a9`. Nodes ACR se image pull karte hain.
5. Bug aaya? Purane tag pe wapas jao — rollback.

Base images kahan se? .NET ke liye `mcr.microsoft.com/dotnet/aspnet:10.0` (Microsoft), SQL Server ke liye `mcr.microsoft.com/mssql/server:2022-latest`. Ye Docker Hub ki pull limit mein count nahi hoti kyunki MCR alag registry hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    Dev["Developer laptop<br/>docker build"] -- "docker push (test images)" --> ACR[("Azure Container Registry<br/>emsregistry.azurecr.io")]
    CI["GitHub Actions<br/>build + tag :sha"] -- "docker push" --> ACR
    MCR[("mcr.microsoft.com<br/>.NET, SQL Server base images")] -- "docker pull (base)" --> CI
    Hub[("Docker Hub<br/>nginx, redis ...")] -- "docker pull" --> CI
    ACR -- "image pull" --> AKS["AKS worker nodes"]
    ACR -- "image pull" --> QA["QA server"]
```

Base images public registries (MCR, Docker Hub) se aati hain, aapki banayi images private ACR mein jaati hain, aur production / QA unhi ko ACR se pull karte hain. Developers aur CI dono push karte hain, servers sirf pull.

## 8. Step-by-step working process

`docker push emsregistry.azurecr.io/ems-api:1.0` ke andar:

1. **Name check** — image ka naam registry host se shuru hona chahiye; nahi to Docker push Docker Hub pe karne ki koshish karega.
2. **Authentication** — Docker CLI stored credentials (`docker login` se) registry ko bhejta hai; registry token deta hai.
3. **Layer check** — har layer ka digest bhej ke poochha jata hai "ye pehle se hai?". Jo hain, unhe skip.
4. **Upload** — nayi layers upload hoti hain.
5. **Manifest** — aakhir mein image manifest (kaunsi layers, config) upload hota hai aur tag us manifest ko point karta hai.

Pull mein ulta: manifest download → missing layers download → local image ready.

## 9. Installation and configuration

Kuch install nahi karna — Docker CLI mein sab hai. Bas accounts:

**Docker Hub account (free, recommended):**

```visual-steps
1. hub.docker.com pe sign up karo (Personal plan free hai)
2. Account Settings → Personal access tokens → naya token banao (read-only scope practice ke liye kaafi)
3. Terminal mein `docker login` chalao, username aur password ki jagah token do
4. Token password manager mein rakho; kabhi code ya screenshot mein mat daalo
```

**Azure Container Registry:** Azure module mein banayenge (Basic SKU paid hai, Azure free account mein 12 months tak Standard registry free list mein hai — Azure module mein current offer check karenge). Login aise hota hai:

```powershell
az acr login --name emsregistry
```

## 10. Practical commands and code

```terminal
$ docker login
```

Docker Hub mein login (username + personal access token).

```terminal
$ docker pull mcr.microsoft.com/dotnet/aspnet:10.0
```

Microsoft registry se pull — naam mein registry host likha hai.

```terminal
$ docker tag mcr.microsoft.com/dotnet/aspnet:10.0 myname/aspnet-practice:v1
$ docker push myname/aspnet-practice:v1
```

```code-explain
docker tag <source-image> <target-name>
1. docker tag                              → existing image ko naya naam (alias) do; copy nahi banti
2. mcr.microsoft.com/dotnet/aspnet:10.0     → source image
3. myname/aspnet-practice:v1                → target: Docker Hub username/repository:tag
4. docker push myname/aspnet-practice:v1    → is naam ko registry pe upload karo
```

`myname` ki jagah apna Docker Hub username likho. Practice ke baad repository delete kar dena ya private bana dena.

```terminal
$ docker search nginx --limit 5
```

Docker Hub pe images search karta hai (sirf Docker Hub).

```terminal
$ docker logout
```

Stored credentials hatata hai — shared machine pe kaam ke baad zaroor karo.

## 11. Expected output

`docker login` successful hone pe:

```text
Login Succeeded
```

`docker push` ka output kuch aisa (layer IDs alag honge):

```text
The push refers to repository [docker.io/myname/aspnet-practice]
5f70bf18a086: Mounted from dotnet/aspnet
...
v1: digest: sha256:[digest] size: [size]
```

"Mounted from" ka matlab layer registry pe pehle se thi — upload ki zaroorat nahi padi. Aakhri line ka digest is image ka permanent fingerprint hai.

## 12. Common errors and solutions

```callout-mistake
Error: "denied: requested access to the resource is denied"
Kyun: Login nahi kiya, ya image naam mein apna username/registry nahi hai (jaise sirf `ems-api:1.0` push kiya).
Solution: `docker login` karo aur image ko `username/ems-api:1.0` ya `registry.azurecr.io/ems-api:1.0` se tag karo.
```

```callout-mistake
Error: "toomanyrequests: You have reached your pull rate limit"
Kyun: Docker Hub ki free pull limit (6 ghante ki window) khatam.
Solution: `docker login` karo (zyada limit), CI mein authenticated pulls use karo, ya base images apni registry mein mirror karo.
```

```callout-mistake
Galti: Password ko script ya Dockerfile mein likhna
Kyun: Git history mein password hamesha ke liye reh jata hai.
Solution: Personal access token use karo, CI mein GitHub Secrets, Azure mein managed identity.
```

## 13. Industry-level usage

- Companies production images **private registry** (ACR, ECR, GCR, ghcr private) mein rakhti hain, aur aksar public base images ko bhi apni registry mein mirror karti hain taaki Docker Hub limits aur outages se bachein.
- Registry pe **vulnerability scanning** chalti hai (jaise Microsoft Defender for Containers ACR ke saath).
- **Retention policies** purane tags ko auto-delete karti hain, taaki storage cost control mein rahe.
- Pull access ke liye Kubernetes ko registry credentials ya managed identity di jati hai; AKS aur ACR ko seedhe "attach" bhi kiya ja sakta hai (Azure module mein).

## 14. Best practices

- Official / verified publisher images hi base ke liye use karo (Docker Official Images, Microsoft images).
- CI mein hamesha authenticated pulls.
- Production images ko commit SHA aur version dono se tag karo.
- Tokens / passwords kabhi commit mat karo; least-privilege tokens (sirf pull, ya sirf push) banao.
- Purane, unused tags ke liye retention policy rakho.

## 15. Beginner interview questions

### Q1. Container registry kya hai?
Registry ek server hai jo Docker images store aur distribute karta hai. Examples: Docker Hub, Azure Container Registry, GitHub Container Registry.

### Q2. `docker push` aur `docker pull` kya karte hain?
Push local image ko registry pe upload karta hai; pull registry se image download karta hai.

### Q3. `nginx` image ka poora naam kya hai?
`docker.io/library/nginx:latest` — registry Docker Hub, namespace `library` (official images), tag default `latest`.

### Q4. Private registry kyun use karte hain?
Company ki images public nahi honi chahiye; private registry mein access control, scanning, retention policies aur cloud services ke saath integration milta hai.

## 16. Advanced interview questions

### Q1. Push ke time "Mounted from" ya "Layer already exists" kyun aata hai?
Registry layers ko digest se identify karti hai. Agar same layer registry mein pehle se hai (kisi aur repository se bhi), to upload skip hota hai — isse push fast aur storage efficient hota hai.

### Q2. Docker Hub rate limit se CI pipelines ko kaise bachaoge?
Authenticated pulls, base images ko private registry mein mirror / cache karna (pull-through cache), aur Microsoft jaisi images ko unki apni registry (MCR) se lena.

### Q3. Kubernetes private registry se image kaise pull karta hai?
`imagePullSecrets` mein registry credentials dekar, ya cloud integration se (AKS ko ACR attach karna, jisme managed identity ko pull role milta hai). Credentials pod spec mein plain text nahi hote.

### Q4. Image manifest kya hota hai?
Manifest ek JSON document hai jo batata hai image kin layers (digests) aur config se bani hai. Multi-architecture images ke liye "manifest list / index" hota hai jo har platform (amd64, arm64) ke manifest ko point karta hai.

## 17. Hands-on assignment

- [ ] Docker Hub account banao, personal access token se `docker login` karo
- [ ] `mcr.microsoft.com/dotnet/aspnet:10.0` pull karke apne username se tag karo aur push karo; output mein "Mounted from" dhundo
- [ ] Docker Hub website pe apni repository kholo, tag aur digest match karo
- [ ] Practice repository delete karo aur `docker logout` karo

## 18. Revision notes

- Registry = images ka server; repository = ek app ki images; tag = version
- Default registry Docker Hub (`docker.io`); official images `library` namespace mein
- .NET aur SQL Server images `mcr.microsoft.com` se aati hain
- Docker Hub free limits (10 Dec 2026): unauthenticated 100 pulls / 6 ghante / IP, Personal login 200
- Push se pehle image ko registry/username wale naam se tag karo
- Layers digest se identify hoti hain — duplicate upload/download nahi
- Production images private registry (ACR) mein; credentials kabhi code mein nahi
