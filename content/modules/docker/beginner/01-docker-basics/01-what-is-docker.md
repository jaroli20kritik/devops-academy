---
slug: what-is-docker
title: Docker kya hai?
module: docker
difficulty: beginner
order: 1
estimatedMinutes: 40
prerequisites: []
projectStep: null
officialDocs:
  - https://docs.docker.com/get-started/docker-overview/
  - https://docs.docker.com/desktop/setup/install/windows-install/
lastVerified: 2026-12-10
---

## 1. What is it?

**Docker** ek open-source platform hai jo aapki application ko uski saari dependencies ke saath ek **container** mein pack karta hai. Container ek isolated process hai jiska apna filesystem, apna network aur apne processes ka view hota hai, lekin wo host machine ka operating system kernel share karta hai.

Docker ke saath do words baar-baar aayenge, inhe abhi yaad kar lo:

- **Image** — ek read-only template (blueprint). Isme OS ki zaroori files, .NET runtime, aapka compiled code aur start command hoti hai. Image kabhi change nahi hoti.
- **Container** — image ka chalta hua instance. Ek image se aap dus containers chala sakte ho, jaise ek class se dus objects bante hain.

Ek .NET developer ke liye sabse simple definition: **image = class, container = object**.

## 2. Why do we need it?

Har developer ne ye line suni hai: *"Mere machine pe to chal raha tha!"* Ye problem isliye aati hai kyunki developer ki machine, testing server aur production server teeno alag hote hain. Kisi pe .NET 8 runtime hai, kisi pe .NET 10; kisi pe SQL Server client library ka purana version hai; kisi pe environment variable missing hai.

Docker ki zaroorat isliye hai kyunki wo **environment ko bhi code ki tarah package kar deta hai**. Jo image aapke laptop pe bani, wahi exact image testing aur production pe chalti hai. Runtime, libraries, config sab image ke andar fix hote hain, to "kaunsa version install hai" wala sawaal khatam ho jata hai.

Doosra reason speed hai. Naye developer ko project setup karne mein pehle ek din lagta tha (SQL Server install, IIS config, connection strings). Docker ke saath ek `docker compose up` command se poora stack chal jata hai.

## 3. What problem does it solve?

Docker teen badi problems solve karta hai:

1. **Environment inconsistency** — dev, QA aur production mein alag versions ki wajah se bugs. Docker image har jagah same rehti hai, isliye "works on my machine" problem khatam.
2. **Dependency conflicts** — ek server pe do apps chahiye, ek ko .NET 8 aur doosre ko .NET 10 chahiye. Bina Docker ke dono runtimes ek saath manage karna mushkil hai. Docker mein har app apne container mein apna runtime le ke chalti hai, koi conflict nahi.
3. **Slow, heavy deployment** — Virtual Machine banane mein minutes lagte hain aur har VM ka apna poora OS hota hai (GBs mein). Container host ka kernel share karta hai, isliye seconds mein start hota hai aur size MBs mein hota hai.

## 4. Simple Hinglish explanation

Socho aapne ek ASP.NET Core Web API banayi hai. Usko chalane ke liye chahiye: .NET runtime, aapki DLLs, `appsettings.json`, aur ek command `dotnet EmployeeApi.dll`. Normally ye sab server pe manually install aur copy karna padta hai.

Docker kehta hai: "Ye sab ek dabbe mein daal do, aur dabbe pe likh do ki khulte hi kaunsi command chalani hai." Ye dabba hi **image** hai. Ab ye dabba kisi bhi machine pe bhejo jahan Docker installed hai, wahan `docker run` karo — dabba khulta hai aur app chalne lagti hai. Khula hua, chalta hua dabba **container** hai.

Important baat: container ke andar poora Windows ya poora Linux OS nahi hota. Container sirf user-space files rakhta hai (jaise libraries) aur host ka kernel use karta hai. Isi wajah se container halka aur fast hai. Windows laptop pe Linux containers chalane ke liye Docker Desktop **WSL 2** ke andar ek chhota Linux kernel use karta hai — ye detail installation chapter mein aayegi.

## 5. Normal-life example

```analogy
Ghar shift karna (normal life)        → Docker (technical)
Saamaan ki list                        → Dockerfile (kya-kya pack karna hai)
Packed, sealed box                     → Image (read-only, badalta nahi)
Box pe label "Kitchen - Fragile"       → Image tag (employee-api:1.0)
Transport company ka godown            → Registry (Docker Hub, Azure Container Registry)
Naye ghar mein box khol ke use karna   → Container (image ka running instance)
```

Jab aap ghar shift karte ho, to har cheez alag-alag truck mein nahi bhejte. Sab kuch boxes mein pack karte ho, label lagate ho, aur boxes kisi bhi truck mein jaa sakte hain — truck ko andar ka saamaan samajhne ki zaroorat nahi. Naye ghar pe box kholo, saamaan same milta hai jaise pack kiya tha.

Docker bhi yahi karta hai: server (truck) ko aapki app ke andar ki details nahi pata honi chahiye. Bas Docker installed ho, image kahin se bhi aaye, container same tarike se chalega. Analogy yahan khatam hoti hai — ek farak yaad rakho: real box khulne ke baad change ho sakta hai, par Docker image kabhi change nahi hoti. Container jo bhi likhta hai wo ek alag writable layer mein jata hai, aur container delete karne pe wo data bhi chala jata hai (isliye database ke liye **volumes** chahiye — wo aage ke chapter mein).

## 6. Software development example

Hamare course project **Employee Management System (EMS)** mein ek ASP.NET Core Web API hai jo SQL Server se employees padhti hai.

**Docker ke bina:** QA server pe .NET runtime install karo, IIS ya Kestrel configure karo, publish folder copy karo, connection string set karo. Production pe ye sab dobara, aur agar kisi step mein version alag ho gaya to bug sirf production mein aayega.

**Docker ke saath:** ek `Dockerfile` likho jo batata hai: "`mcr.microsoft.com/dotnet/aspnet:10.0` base image lo, published DLLs copy karo, `dotnet Ems.Api.dll` chalao." Build karke image banao: `employee-api:1.0`. Ab yahi image:

- aapke laptop pe `docker run` se chalegi,
- GitHub Actions pipeline isko build karke Azure Container Registry mein push karegi,
- Kubernetes (AKS) isi image ke 3 containers production mein chalayega.

Teeno jagah **byte-for-byte same image** hai — isliye jo laptop pe test hua, wahi production mein chalega. SQL Server bhi ek container mein chal sakta hai (`mcr.microsoft.com/mssql/server`), to naya developer bina SQL Server install kiye project chala sakta hai.

## 7. Architecture diagram

Docker ek **client-server architecture** use karta hai. Aap terminal mein jo `docker` command likhte ho wo **Docker client** hai. Asli kaam **Docker daemon** (`dockerd`) karta hai — wo images build karta hai, containers chalata hai, aur registry se images download karta hai.

```mermaid
flowchart LR
    subgraph Client["Docker Client (aapka terminal)"]
        C1["docker build"]
        C2["docker pull"]
        C3["docker run"]
    end
    subgraph Host["Docker Host (aapki machine / WSL 2)"]
        D["Docker Daemon<br/>(dockerd)"]
        subgraph Images
            I1["employee-api:1.0"]
            I2["mssql/server"]
        end
        subgraph Containers
            K1["container: api-1"]
            K2["container: sql-1"]
        end
    end
    R[("Registry<br/>Docker Hub / ACR")]
    C1 -- REST API --> D
    C2 -- REST API --> D
    C3 -- REST API --> D
    D -- pull / push --> R
    D --> I1
    D --> I2
    I1 -. run .-> K1
    I2 -. run .-> K2
```

Diagram ko aise padho: client sirf request bhejta hai (REST API ke through). Daemon decide karta hai ki image local mein hai ya registry se pull karni hai. Image se container banta hai — dotted arrow ka matlab "is image se ye container chala". Registry ek online godown hai jahan images store hoti hain; Docker Hub default public registry hai, aur hum course mein Azure Container Registry (ACR) bhi use karenge.

## 8. Step-by-step working process

Jab aap `docker run -p 8080:8080 employee-api:1.0` likhte ho, andar ye hota hai:

1. **Client request bhejta hai** — `docker` CLI aapki command ko REST API call mein badal ke daemon ko bhejta hai.
2. **Image check** — daemon dekhta hai ki `employee-api:1.0` local image cache mein hai ya nahi.
3. **Pull (agar zaroori ho)** — image local mein nahi hai to daemon registry se uski layers download karta hai. Jo layers pehle se hain (jaise .NET runtime layer) wo dobara download nahi hoti.
4. **Container create** — image ki read-only layers ke upar ek patli writable layer lagti hai. Container ko apna filesystem, hostname aur network interface milta hai.
5. **Network setup** — `-p 8080:8080` ka matlab hai host ka port 8080 container ke port 8080 se jod do, taaki browser se `http://localhost:8080` khul sake.
6. **Process start** — image mein likhi start command (jaise `dotnet Ems.Api.dll`) container ke andar chalti hai. Container tab tak zinda rehta hai jab tak ye process chal raha hai.
7. **Stop / remove** — process khatam ya `docker stop` → container stop ho jata hai. `docker rm` karne pe writable layer bhi delete ho jati hai.

## 9. Installation and configuration

Windows pe hum **Docker Desktop with WSL 2 backend** use karenge. Requirements badalti rehti hain, isliye install se pehle [official Windows install page](https://docs.docker.com/desktop/setup/install/windows-install/) zaroor check karo. 10 Dec 2026 ko page pe ye requirements thi: Windows 11 23H2 ya baad ka (ya Windows 10 22H2), WSL 2.1.5 ya baad ka, 8 GB RAM, aur BIOS/UEFI mein hardware virtualization enabled.

**Licensing:** Docker Desktop personal use, education aur small businesses (250 se kam employees aur 10 million USD se kam revenue) ke liye free hai. Badi company mein kaam ke liye paid subscription chahiye — office laptop pe install karne se pehle apne IT team se poochho.

```visual-steps
1. PowerShell (Admin) kholo → `wsl --install` chalao → restart karo
2. `wsl --version` se check karo ki WSL 2.1.5+ hai
3. docker.com se "Docker Desktop for Windows" installer download karo
4. Installer mein "Use WSL 2 instead of Hyper-V" option tick rehne do
5. Install ke baad Docker Desktop kholo, terms accept karo, whale icon taskbar mein "running" dikhna chahiye
6. Naya terminal kholo aur `docker version` chalao (Section 10 dekho)
```

## 10. Practical commands and code

Neeche ki commands Docker Desktop install hone ke baad apne terminal mein chalao. Website ke andar inhe **simulated terminal** mein bhi practice kar sakte ho (wahan kuch real execute nahi hota).

```terminal
$ docker version
```

Ye command client aur daemon (server) dono ka version dikhati hai. Agar "Server" part nahi aata, to daemon chal nahi raha — Section 12 dekho.

```terminal
$ docker run hello-world
```

Ye Docker ka "Hello World" hai: image local mein nahi hai to pull hogi, container chalega, message print karega aur exit ho jayega.

```terminal
$ docker ps
$ docker ps -a
```

`docker ps` sirf running containers dikhata hai. `-a` (all) stopped containers bhi dikhata hai — `hello-world` wala container yahin dikhega kyunki wo message print karke ruk gaya.

```terminal
$ docker images
```

Local machine pe kaunsi images download hui hain, unka size aur tag.

```terminal
$ docker run -d -p 8080:80 --name my-nginx nginx
$ docker stop my-nginx
$ docker rm my-nginx
```

```code-explain
docker run -d -p 8080:80 --name my-nginx nginx
1. docker run      → image se naya container banao aur start karo
2. -d              → detached mode: container background mein chale, terminal free rahe
3. -p 8080:80      → host port 8080 ko container port 80 se jodo (format: HOST:CONTAINER)
4. --name my-nginx → container ko yaad rakhne layak naam do, warna Docker random naam deta hai
5. nginx           → image ka naam (tag nahi diya to "latest" maana jata hai)
```

Is command ke baad browser mein `http://localhost:8080` kholo — Nginx ka welcome page dikhega. Ye pehla web server hai jo aapne bina install kiye chalaya.

## 11. Expected output

`docker run hello-world` ka output kuch aisa dikhega (pull ki lines aur digest aapki machine pe alag honge):

```text
Unable to find image 'hello-world:latest' locally
latest: Pulling from library/hello-world
...
Status: Downloaded newer image for hello-world:latest

Hello from Docker!
This message shows that your installation appears to be working correctly.
...
```

Pehli line batati hai ki image local mein nahi thi, isliye Docker ne Docker Hub se pull ki. "Hello from Docker!" ka matlab hai client, daemon, registry aur container — chaaron ne sahi kaam kiya. Dobara same command chalaoge to pull wali lines nahi aayengi, kyunki image ab cache mein hai.

`docker ps -a` ka output kuch aisa hoga (ID aur naam random hote hain):

```text
CONTAINER ID   IMAGE         COMMAND    CREATED          STATUS                      PORTS     NAMES
3f2c1a9b8d7e   hello-world   "/hello"   10 seconds ago   Exited (0) 9 seconds ago              eager_turing
```

`Exited (0)` ka matlab container ka process successfully khatam hua (exit code 0 = success).

## 12. Common errors and solutions

```callout-mistake
Error: "Cannot connect to the Docker daemon ... Is the docker daemon running?"
Kyun: Docker Desktop start nahi hua, ya abhi start ho raha hai.
Solution: Docker Desktop kholo, whale icon "running" hone tak ruko, phir command dobara chalao.
```

```callout-mistake
Error: "WSL 2 installation is incomplete" ya "Virtualization support not detected"
Kyun: WSL install nahi hua ya BIOS mein virtualization (Intel VT-x / AMD-V) off hai.
Solution: Admin PowerShell mein `wsl --install` aur `wsl --update` chalao; Task Manager → Performance → CPU mein "Virtualization: Enabled" check karo, nahi to BIOS mein on karo.
```

```callout-mistake
Error: "Bind for 0.0.0.0:8080 failed: port is already allocated"
Kyun: Host ka port 8080 pehle se koi aur app (ya purana container) use kar raha hai.
Solution: `docker ps` se purana container dhundo aur stop karo, ya doosra port use karo: `-p 8081:80`.
```

```callout-mistake
Galti: Container mein data save kiya aur `docker rm` ke baad data gayab
Kyun: Container ki writable layer container ke saath delete hoti hai.
Solution: Database ya files ke liye volume use karo — Docker Volumes chapter mein detail.
```

## 13. Industry-level usage

Aaj enterprise mein naye ASP.NET Core services ka standard tareeka container hai. Typical flow:

- **Development** — developers SQL Server, Redis, RabbitMQ jaise dependencies `docker compose` se local chalate hain, kuch install nahi karte.
- **CI/CD** — GitHub Actions ya Azure DevOps har commit pe image build karti hai, image tag mein commit SHA ya version hota hai, aur image company ki private registry (jaise Azure Container Registry) mein jati hai.
- **Production** — images Kubernetes (AKS), Azure Container Apps ya Azure App Service for Containers pe chalti hain. Ek hi image dev → QA → production promote hoti hai; har environment ka sirf configuration (environment variables, secrets) alag hota hai.

Banks aur badi companies mein images ko security scanners se bhi check kiya jata hai, aur sirf approved base images (jaise Microsoft ki official `mcr.microsoft.com/dotnet/aspnet`) allow hoti hain.

## 14. Best practices

- **Official base images use karo** — .NET ke liye `mcr.microsoft.com/dotnet/...` images Microsoft maintain karta hai aur security patches dete rehta hai.
- **Tag hamesha specific do** — production mein `latest` tag mat use karo; `employee-api:1.4.2` ya commit SHA use karo, taaki pata rahe kaunsa code chal raha hai aur rollback easy ho.
- **Ek container, ek kaam** — API aur SQL Server alag containers mein, ek hi container mein sab nahi.
- **Secrets image mein mat daalo** — connection string ka password `appsettings.json` mein bake mat karo; environment variable ya secret store se do.
- **Unused cheezein saaf karo** — `docker system df` se disk usage dekho; purani images disk bhar deti hain.

## 15. Beginner interview questions

### Q1. Docker kya hai aur kyun use karte hain?
Docker ek containerization platform hai jo application aur uski dependencies ko image mein pack karta hai, taaki wo har environment mein same tarike se chale. Iska main fayda consistency, fast startup aur easy deployment hai.

### Q2. Image aur container mein kya difference hai?
Image read-only template hai (blueprint); container us image ka running instance hai. Ek image se multiple containers chal sakte hain. .NET analogy: image = class, container = object.

### Q3. Docker Hub kya hai?
Docker Hub ek public registry hai jahan images store aur share hoti hain. `docker pull nginx` by default Docker Hub se image laata hai. Companies private registries bhi use karti hain jaise Azure Container Registry.

### Q4. `docker ps` aur `docker ps -a` mein kya farak hai?
`docker ps` sirf running containers dikhata hai; `docker ps -a` stopped (exited) containers bhi dikhata hai.

## 16. Advanced interview questions

### Q1. Container aur Virtual Machine mein architecture level pe kya difference hai?
VM ka apna poora guest OS aur kernel hota hai jo hypervisor pe chalta hai, isliye wo heavy hai aur boot hone mein time leta hai. Container host ka kernel share karta hai aur Linux features (namespaces isolation ke liye, cgroups resource limits ke liye) se isolate hota hai, isliye seconds mein start hota hai. Trade-off: VM ka isolation zyada strong hai.

### Q2. Windows laptop pe Linux container kaise chalta hai jab container host ka kernel share karta hai?
Docker Desktop WSL 2 ke through ek lightweight Linux VM chalata hai jisme real Linux kernel hota hai. Linux containers usi kernel ko share karte hain. Isliye Windows pe bhi Linux-based .NET images chal jati hain.

### Q3. Image layers kya hain aur caching kaise kaam karti hai?
Image multiple read-only layers ka stack hai; Dockerfile ki har instruction (jaise `COPY`, `RUN`) ek layer banati hai. Jo layer change nahi hui wo cache se reuse hoti hai, aur same base layers multiple images share karti hain. Isliye Dockerfile mein rarely-change hone wali cheezein (jaise `dotnet restore`) upar rakhte hain — ye Multi-stage Builds chapter mein detail mein aayega.

### Q4. Production mein `latest` tag kyun avoid karte hain?
`latest` ek moving pointer hai — aaj ek image, kal doosri. Isse pata nahi chalta kaunsa version deploy hai, aur rollback ke time galat image aa sakti hai. Immutable, specific tags (version ya commit SHA) traceability aur safe rollback dete hain.

## 17. Hands-on assignment

Docker Desktop apni machine pe install karo aur ye tasks khud karo. Har task ke baad output ka screenshot apne notes mein rakho.

- [ ] Docker Desktop install karo aur `docker version` mein Client aur Server dono dikhne chahiye
- [ ] `docker run hello-world` chalao aur output ki har line ka matlab apne words mein likho
- [ ] `nginx` container port 8080 pe chalao, browser mein kholo, phir stop aur remove karo
- [ ] Do Nginx containers ek saath chalao (ports 8081 aur 8082) — ye sabit karta hai ki ek image se multiple containers bante hain
- [ ] Bonus: `docker images` aur `docker system df` chala ke dekho kitni disk use hui

## 18. Revision notes

- Docker = app + dependencies ko image mein pack karke har jagah same tarike se chalana
- Image read-only blueprint hai; container uska running instance (image = class, container = object)
- Container host ka kernel share karta hai, isliye VM se halka aur fast hai; VM ka isolation zyada strong hai
- Architecture: Docker client → REST API → Docker daemon (`dockerd`) → registry (Docker Hub / ACR)
- Windows pe Linux containers WSL 2 ke Linux kernel pe chalte hain
- `docker run` = pull (agar zaroori) + create + start
- `-p HOST:CONTAINER` port mapping, `-d` background, `--name` naam
- Container delete = uska likha hua data delete; permanent data ke liye volumes
- Production mein specific tags use karo, `latest` nahi
- Docker Desktop badi companies ke liye paid hai — license check karo
