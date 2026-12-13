---
slug: images-and-containers
title: Images aur Containers detail mein
module: docker
difficulty: beginner
order: 3
estimatedMinutes: 40
prerequisites: [what-is-docker, docker-vs-virtual-machine]
projectStep: null
officialDocs:
  - https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-an-image/
  - https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/
lastVerified: 2026-12-10
---

## 1. What is it?

**Docker image** ek read-only package hai jisme app chalane ke liye sab kuch hota hai: OS ki zaroori files, runtime (jaise .NET), libraries, aapka compiled code, aur default start command. Image **layers** se bani hoti hai — har layer pichhli layer ke upar ek change hai.

**Container** image ka running instance hai. Container banate waqt Docker image ki saari read-only layers ke upar ek patli **writable layer** lagata hai. Container jo bhi file likhta ya badalta hai, wo isi writable layer mein jata hai; image khud kabhi nahi badalti.

Image ka poora naam aise padha jata hai: `registry/repository:tag` — jaise `mcr.microsoft.com/dotnet/aspnet:10.0`.

## 2. Why do we need it?

Pichhle lesson mein humne "image = class, container = object" kaha tha. Ab ye samajhna zaroori hai ki andar se ye kaise kaam karta hai, kyunki:

- Image ka size aur build speed layers pe depend karti hai. Layers samajh liye to Dockerfile optimize kar paoge.
- Tags aur versions galat samjhe to production mein galat code deploy ho sakta hai.
- Container ka data kahan jata hai ye pata ho to "data gayab kyun hua" jaisi problems nahi aayengi.

Ye concepts aage Dockerfile, multi-stage builds, Kubernetes deployments — sab jagah kaam aayenge.

## 3. What problem does it solve?

1. **Duplicate downloads aur storage** — 5 ASP.NET Core apps ek hi `aspnet:10.0` base image use karti hain. Layers share hoti hain, to base layer disk pe ek hi baar store hoti hai aur ek hi baar download hoti hai.
2. **Immutable deployments** — image badalti nahi, isliye jo image test hui, bilkul wahi production mein jati hai. "Kisi ne server pe file edit kar di" wali problem khatam.
3. **Fast builds** — Docker unchanged layers ko cache se reuse karta hai; sirf badli hui layers dobara banti hain.
4. **Isolation of changes** — container ke andar kuch bhi tod do, image safe hai. Container delete karo, naya banao — fresh start.

## 4. Simple Hinglish explanation

Image ko ek **transparent sheets ka stack** socho. Sabse neeche sheet pe Linux ki basic files, uske upar .NET runtime wali sheet, uske upar aapki app ki DLLs wali sheet. Upar se dekho to sab mila ke ek poora filesystem dikhta hai. Har sheet ek **layer** hai, aur sheets ko koi edit nahi kar sakta (read-only).

Jab aap container chalate ho, Docker sabse upar ek **khaali, likhne layak sheet** rakh deta hai. App koi log file likhe, to wo isi upar wali sheet pe likhi jati hai. Agar app neeche ki kisi file ko "badalti" hai, to Docker us file ki copy upar wali sheet pe le aata hai aur wahan badalta hai — isse **copy-on-write** kehte hain.

Container delete kiya → upar wali sheet phenk di. Neeche ki sheets (image) waisi ki waisi.

**Tag vs Digest:**

- **Tag** (`10.0`, `latest`, `1.4.2`) ek naam/label hai jo baad mein doosri image ko point kar sakta hai.
- **Digest** (`sha256:3f2c...`) image ke content ka fingerprint hai. Content badla to digest badlega. Digest se pull karo to guarantee hai ki exactly wahi image milegi.

## 5. Normal-life example

```analogy
Restaurant ki kitchen (normal life)     → Docker
Printed recipe book (badal nahi sakte)   → Image (read-only)
Recipe ke steps, ek ke baad ek          → Image layers
Recipe book ka edition number           → Tag (aspnet:10.0)
Book ka ISBN (unique, kabhi nahi badalta) → Digest (sha256:...)
Chef ka aaj ka cooking plate            → Container
Plate pe kiye gaye changes              → Writable layer
Plate dhona = sab changes khatam        → docker rm
```

Ek hi recipe book se 10 chefs 10 plates bana sakte hain — har plate alag, book same. Lekin technical difference yaad rakho: recipe book ke steps (layers) ko Docker cache bhi karta hai — agar sirf aakhri step badla, to pehle ke steps dobara "likhne" ki zaroorat nahi padti.

## 6. Software development example

EMS ki `Ems.Api` image socho. Iske layers kuch aise honge:

1. Debian/Ubuntu ki base files (Microsoft ki .NET image se)
2. ASP.NET Core runtime 10.0 (Microsoft ki image se)
3. Aapki published DLLs (`Ems.Api.dll`, dependencies)
4. Metadata: `ENTRYPOINT ["dotnet", "Ems.Api.dll"]`, port, user

Jab aap code mein ek line badal ke nayi image banate ho (`ems-api:1.1`), to sirf layer 3 badalti hai. Server pe deploy karte waqt Docker sirf layer 3 download karta hai, kyunki layer 1 aur 2 pehle se cache mein hain. Isliye deployments fast hote hain.

Ab teen containers chalao isi image se: `ems-api-1`, `ems-api-2`, `ems-api-3` (load balancing ke liye). Teeno same read-only layers share karte hain, aur har ek ki apni chhoti writable layer hai. Disk pe image sirf ek baar hai.

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Image["Image: ems-api:1.1 (read-only)"]
        L1["Layer 1: OS base files"]
        L2["Layer 2: ASP.NET Core runtime 10.0"]
        L3["Layer 3: Ems.Api published DLLs"]
        L1 --> L2 --> L3
    end
    L3 --> W1["Writable layer: container ems-api-1"]
    L3 --> W2["Writable layer: container ems-api-2"]
    L3 --> W3["Writable layer: container ems-api-3"]
```

Teeno containers ek hi image ke upar bane hain. Har container ki writable layer alag hai, isliye ek container ki log file doosre ko nahi dikhti. Image layers disk pe ek hi baar store hoti hain.

## 8. Step-by-step working process

Container ka **lifecycle** (states) samjho:

1. **Created** — `docker create` ya `docker run` ka pehla step: filesystem aur config ready, process abhi start nahi hua.
2. **Running** — main process (jaise `dotnet Ems.Api.dll`) chal raha hai.
3. **Paused** — `docker pause` se process freeze (rarely use hota hai).
4. **Exited / Stopped** — main process khatam ho gaya (khud se ya `docker stop` se). Writable layer abhi bhi disk pe hai; `docker start` se dobara chala sakte ho.
5. **Removed** — `docker rm` ke baad container aur uski writable layer delete.

Image ke saath ka flow:

1. `docker pull` → registry se layers download (jo pehle se hain wo skip).
2. `docker run` → image + writable layer = container.
3. `docker commit` (avoid karo) ya Dockerfile + `docker build` → nayi image banana. Professional tareeka hamesha Dockerfile hai.

## 9. Installation and configuration

Is lesson ke liye sirf Docker Desktop chahiye (install guide alag lesson mein hai). Koi extra configuration nahi.

Ek useful setting: Docker Desktop → Settings → Resources mein disk image ka size dekh sakte ho. Images aur containers dheere-dheere disk bharte hain, isliye ye command yaad rakho:

```powershell
docker system df
```

Ye batata hai images, containers, volumes aur build cache kitni jagah le rahe hain.

## 10. Practical commands and code

```terminal
$ docker pull mcr.microsoft.com/dotnet/aspnet:10.0
```

.NET 10 ASP.NET Core runtime image download karta hai. Output mein har layer ka download dikhega.

```terminal
$ docker image history mcr.microsoft.com/dotnet/aspnet:10.0
```

Image ki har layer, kis instruction se bani aur kitni badi hai — ye dikhata hai.

```terminal
$ docker image inspect mcr.microsoft.com/dotnet/aspnet:10.0 --format "{{.Id}} {{.RepoDigests}}"
```

```code-explain
docker image inspect <image> --format "{{.Id}} {{.RepoDigests}}"
1. docker image inspect → image ki poori JSON metadata
2. --format             → Go template se sirf chosen fields nikalo
3. {{.Id}}              → local image ID
4. {{.RepoDigests}}     → registry digest (sha256), jo content ka fingerprint hai
```

Ab writable layer ko action mein dekho:

```terminal
$ docker run -d --name demo nginx
$ docker exec demo sh -c "echo hello > /tmp/note.txt"
$ docker diff demo
```

`docker diff` batata hai container ne image ke comparison mein kaunsi files add (A), change (C) ya delete (D) ki.

```terminal
$ docker rm -f demo
$ docker run -d --name demo nginx
$ docker exec demo cat /tmp/note.txt
```

Naye container mein `note.txt` nahi milegi — purani writable layer container ke saath delete ho chuki thi.

## 11. Expected output

`docker diff demo` ka output kuch aisa (nginx khud bhi kuch files banata hai, isliye list lambi ho sakti hai):

```text
C /tmp
A /tmp/note.txt
C /var/cache/nginx
...
```

`A /tmp/note.txt` = humari added file. Naye container mein `cat /tmp/note.txt` ka output:

```text
cat: can't open '/tmp/note.txt': No such file or directory
```

`docker image history` ka output columns: `IMAGE  CREATED  CREATED BY  SIZE  COMMENT` — har row ek layer hai; sizes aur dates version ke hisaab se alag honge.

## 12. Common errors and solutions

```callout-mistake
Galti: Container ke andar file edit karke sochna ki image update ho gayi
Kyun: Changes sirf writable layer mein jaate hain; image read-only hai.
Solution: Badlav Dockerfile ya source code mein karo aur nayi image build karo.
```

```callout-mistake
Error: "conflict: unable to remove repository reference ... container is using its referenced image"
Kyun: Koi container (chahe stopped ho) abhi bhi us image ko use kar raha hai.
Solution: Pehle `docker ps -a` se container dhundo aur `docker rm` karo, phir `docker rmi`.
```

```callout-mistake
Galti: `latest` tag ka matlab "sabse naya version" samajhna
Kyun: `latest` sirf ek default tag naam hai; publisher usse kisi bhi image pe point kar sakta hai, aur local cache purana ho sakta hai.
Solution: Specific version tag use karo; strict reproducibility ke liye digest (@sha256:...) use karo.
```

## 13. Industry-level usage

- Companies **approved base images** maintain karti hain (jaise Microsoft ki official .NET images) aur sab teams unhi pe build karti hain, taaki layers share hon aur security patches ek jagah se aayein.
- CI pipeline har build pe image ko **commit SHA** se tag karti hai (`ems-api:3f2c1a9`) aur release pe version tag bhi lagati hai (`ems-api:1.4.2`).
- Kubernetes manifests mein kai teams **digest pinning** karti hain (`image: ...@sha256:...`) taaki koi tag silently badal na sake.
- Image scanning tools layers ke andar ke packages check karte hain — kis layer mein vulnerable package hai ye bhi batate hain.

## 14. Best practices

- Containers ko **disposable** maano — kabhi bhi delete karke naya banana safe hona chahiye.
- Important data writable layer mein mat rakho; volumes use karo.
- Production deploy mein `latest` nahi, specific tag ya digest.
- Same base image poori team / company mein use karo, layer sharing ka fayda milega.
- `docker image prune` aur `docker system df` se regular cleanup karo.

## 15. Beginner interview questions

### Q1. Docker image layers kya hain?
Image multiple read-only layers ka stack hai. Har layer filesystem mein ek change represent karti hai (jaise files add karna). Layers cache aur share hoti hain.

### Q2. Container ka writable layer kya hai?
Container banate waqt image ke upar ek thin writable layer lagti hai. Container ke saare file changes isi mein jaate hain aur container delete hone pe ye bhi delete ho jati hai.

### Q3. Tag aur digest mein kya farak hai?
Tag ek human-friendly naam hai jo badal sakta hai (`1.0`, `latest`). Digest image content ka sha256 hash hai jo kabhi nahi badalta — same digest matlab exactly same image.

### Q4. Stopped container aur removed container mein kya farak hai?
Stopped container ki writable layer aur config disk pe rehti hai; `docker start` se dobara chala sakte ho. Removed container poori tarah delete ho jata hai.

## 16. Advanced interview questions

### Q1. Copy-on-write kaise kaam karta hai containers mein?
Read-only image layers ko container directly use karta hai. Jab container kisi existing file ko modify karta hai, storage driver (jaise overlay2) us file ko writable layer mein copy karta hai aur wahan change karta hai. Isse image untouched rehti hai aur multiple containers layers share kar paate hain.

### Q2. Layer caching build time ko kaise affect karti hai?
Dockerfile ki har instruction ek layer banati hai. Agar instruction aur uske inputs nahi badle to Docker cached layer reuse karta hai. Ek layer badli to uske baad ki saari layers dobara banti hain — isliye rarely change hone wale steps (dependency restore) pehle aur frequently change hone wale (source code copy) baad mein rakhte hain.

### Q3. Production mein digest pinning ke fayde aur nuksaan?
Fayda: exact, immutable image — supply-chain attacks aur accidental tag changes se bachav, reproducible rollbacks. Nuksaan: security patches automatically nahi milte; digests update karne ke liye automation (jaise Renovate/Dependabot) chahiye.

### Q4. `docker commit` production mein kyun avoid karte hain?
Commit se bani image ka koi recipe (Dockerfile) nahi hota — reproduce nahi kar sakte, review nahi kar sakte, aur usme galti se temporary files/secrets aa sakte hain. Dockerfile version-controlled aur repeatable hai.

## 17. Hands-on assignment

- [ ] `mcr.microsoft.com/dotnet/aspnet:10.0` pull karo aur `docker image history` se uski layers note karo
- [ ] Nginx container mein ek file banao, `docker diff` se dekho, container delete karke prove karo ki file chali gayi
- [ ] `docker image inspect` se ek image ka digest nikalo aur us digest se dobara pull karo (`docker pull nginx@sha256:...`)
- [ ] `docker system df` chalao aur `docker image prune` se unused images saaf karo

## 18. Revision notes

- Image = read-only layers ka stack; container = image + writable layer
- Copy-on-write: modify ki gayi file writable layer mein copy hoti hai
- Container delete = writable layer delete; permanent data ke liye volumes
- Image naam: registry/repository:tag
- Tag badal sakta hai; digest (sha256) content ka fixed fingerprint hai
- Layers cache aur share hoti hain — same base image = kam download, kam disk
- Container states: created → running → exited → removed
- Image hamesha Dockerfile se banao, `docker commit` se nahi
