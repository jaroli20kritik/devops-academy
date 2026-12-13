---
slug: install-docker-desktop-wsl2
title: Docker Desktop install karna (WSL 2 ke saath)
module: docker
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [docker-vs-virtual-machine]
projectStep: null
officialDocs:
  - https://docs.docker.com/desktop/setup/install/windows-install/
  - https://learn.microsoft.com/en-us/windows/wsl/install
lastVerified: 2026-12-10
---

## 1. What is it?

**Docker Desktop** Windows (aur Mac) ke liye Docker ka official application hai. Isme Docker Engine, Docker CLI, Docker Compose, ek GUI dashboard aur optional Kubernetes cluster — sab ek package mein aata hai.

**WSL 2 (Windows Subsystem for Linux 2)** Windows ka feature hai jo ek lightweight virtual machine mein real Linux kernel chalata hai. Docker Desktop ka **WSL 2 backend** isi kernel pe Linux containers chalata hai.

Is lesson mein hum dono install karenge, verify karenge, aur Visual Studio ke saath kaam karne ke liye ready karenge.

## 2. Why do we need it?

Docker containers Linux kernel features (namespaces, cgroups) pe chalte hain. Windows ka kernel Linux nahi hai, isliye Windows pe Linux containers chalane ke liye ek Linux kernel chahiye — WSL 2 yahi deta hai.

Hamare course ke saare practical — ASP.NET Core app ko containerize karna, SQL Server container, Docker Compose, local Kubernetes — Docker Desktop ke bina nahi ho sakte. Visual Studio ka "Add → Docker Support" feature bhi Docker Desktop pe depend karta hai.

## 3. What problem does it solve?

1. **Linux kernel on Windows** — bina alag Linux machine ya manually VM banaye, Windows laptop pe Linux containers chalte hain.
2. **Ek installer mein sab tools** — Engine, CLI, Compose, credential helper, GUI — alag-alag install aur configure nahi karna padta.
3. **Fast file sharing aur performance** — WSL 2 backend purane Hyper-V backend se generally better performance deta hai, aur resource usage dynamically adjust hota hai.
4. **Team consistency** — har developer ka same setup, to "mere yahan Docker alag tarah chalta hai" wali problems kam.

## 4. Simple Hinglish explanation

Windows aur Linux do alag languages bolte hain. Containers "Linux language" mein baat karte hain. WSL 2 ek **translator ka office** hai jo Windows ke andar khul jata hai — lekin translator khud Linux hai (real Linux kernel). Docker Desktop is office mein apna Docker Engine bitha deta hai.

Jab aap PowerShell mein `docker run` likhte ho:

1. Windows pe chal raha `docker` CLI command ko Docker Engine tak bhejta hai.
2. Engine WSL 2 ke andar chal raha hai.
3. Container WSL 2 ke Linux kernel pe chalta hai.

Aapko WSL 2 mein login karne ya kuch configure karne ki zaroorat nahi — Docker Desktop apni `docker-desktop` distribution khud manage karta hai.

**Licensing (important):** Docker Desktop personal use, education, non-commercial open source aur small businesses ke liye free hai. Official page ke hisaab se "small business" matlab 250 se kam employees **aur** 10 million USD se kam annual revenue. Isse badi company mein professional use ke liye paid subscription chahiye. Office laptop pe install karne se pehle IT team se confirm karo.

## 5. Normal-life example

```analogy
Normal life                                  → Technical
Videsh mein local SIM card lagana            → WSL 2 install (Linux kernel milta hai)
Phone pe ek app jo sab services de           → Docker Desktop (Engine + CLI + Compose + GUI)
SIM activation ke liye ID verification       → BIOS mein virtualization enable hona
Phone restart karna activation ke baad       → wsl --install ke baad restart
Network signal bar dekhna                    → Docker Desktop ka "Engine running" status
```

SIM ke bina phone kaam karega, par local network nahi milega. Waise hi Windows bina WSL 2 ke chalega, par Linux containers nahi chalenge. Technical difference: WSL 2 ek proper VM hai jo memory aur CPU leta hai, isliye resources ki settings (Section 9) dhyan se karni chahiye.

## 6. Software development example

Aap ek naye project mein join karte ho jahan Employee Management System containers mein chalta hai. README kehta hai: "`docker compose up` chalao". Bina setup ke ye command fail hogi.

Setup ke baad aapka workflow:

- Visual Studio 2026 mein `Ems.Api` kholo → Solution Explorer mein project pe right-click → **Add → Docker Support** → Target OS **Linux**. VS ek Dockerfile bana deta hai.
- Debug dropdown mein **Container (Dockerfile)** choose karo → F5. VS image build karta hai, container chalata hai, aur breakpoints container ke andar ke code pe bhi kaam karte hain.
- SQL Server ke liye laptop pe install ki zaroorat nahi — `mcr.microsoft.com/mssql/server` container chalao.

Ye sab Docker Desktop + WSL 2 pe depend karta hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Windows["Windows 11 Host"]
        VS["Visual Studio 2026"]
        PS["PowerShell / Terminal<br/>docker CLI"]
        DD["Docker Desktop app<br/>(GUI, settings)"]
        subgraph WSL["WSL 2 lightweight VM"]
            K["Linux kernel"]
            subgraph DDD["docker-desktop distro"]
                E["Docker Engine (dockerd)"]
                C1["Container: ems-api"]
                C2["Container: sqlserver"]
            end
        end
    end
    VS --> E
    PS --> E
    DD --> E
    E --> C1
    E --> C2
    C1 --- K
    C2 --- K
```

Visual Studio, PowerShell aur Docker Desktop GUI — teeno Windows pe chalte hain aur ek hi Docker Engine se baat karte hain jo WSL 2 ke andar hai. Containers WSL 2 ke Linux kernel ko share karte hain.

## 8. Step-by-step working process

Install ke time ye hota hai:

1. **Virtualization check** — CPU mein hardware virtualization (Intel VT-x / AMD-V) BIOS se enabled hona chahiye.
2. **WSL install** — `wsl --install` Windows features enable karta hai (Virtual Machine Platform, WSL) aur WSL 2 kernel install karta hai.
3. **Restart** — Windows features activate hone ke liye.
4. **Docker Desktop installer** — Docker Engine ke liye apni WSL distribution (`docker-desktop`) banata hai.
5. **First start** — Docker Desktop license terms dikhata hai, phir Engine start karta hai.
6. **CLI ready** — `docker` command PATH mein aa jati hai; ab terminal se containers chala sakte ho.

## 9. Installation and configuration

Requirements Docker ke official page pe change hote rehte hain. 10 Dec 2026 ko [Windows install page](https://docs.docker.com/desktop/setup/install/windows-install/) pe WSL 2 backend ke liye ye likha tha:

- Windows 11 64-bit Pro / Enterprise / Education, version 23H2 (build 22631) ya baad ka — ya Windows 10 64-bit 22H2 (build 19045). Home edition pe ho to official page pe us edition ki current support zaroor check karo
- Windows Server editions supported nahi hain
- WSL version 2.1.5 ya baad ka
- 8 GB system RAM
- 64-bit processor with SLAT, aur BIOS/UEFI mein hardware virtualization enabled

Install se pehle page dobara check karo.

```visual-steps
1. Task Manager → Performance → CPU → "Virtualization: Enabled" check karo. Disabled ho to BIOS/UEFI settings mein Intel VT-x / AMD-V on karo
2. PowerShell ko "Run as administrator" se kholo aur `wsl --install` chalao
3. Computer restart karo
4. Restart ke baad `wsl --version` chalao — WSL version 2.1.5 ya naya hona chahiye; purana ho to `wsl --update`
5. docker.com se "Docker Desktop for Windows" installer download karo (official site se hi)
6. Installer mein "Use WSL 2 instead of Hyper-V" ticked rehne do, Install karo
7. Docker Desktop kholo, terms padho aur accept karo (Docker account sign-in optional hai, lekin Docker Hub pull limits ke liye helpful)
8. Bottom-left mein "Engine running" ka green status aane do
9. Naya terminal kholo aur `docker version` chalao
```

**Resources config (recommended):** WSL 2 default mein machine ki RAM ka bada hissa le sakta hai. Limit set karne ke liye apne user folder mein `.wslconfig` file banao (`C:\Users\<aapka-naam>\.wslconfig`):

```ini
[wsl2]
memory=6GB
processors=4
```

```code-explain
[wsl2] memory=6GB processors=4
1. [wsl2]       → ye settings WSL 2 VM pe lagti hain (Docker Desktop ka backend bhi isi mein hai)
2. memory=6GB   → WSL 2 VM zyada se zyada 6 GB RAM le; SQL Server container ko kam se kam 2 GB chahiye, isliye bahut kam mat rakho
3. processors=4 → max 4 logical CPUs
```

File save karne ke baad `wsl --shutdown` chalao aur Docker Desktop restart karo.

## 10. Practical commands and code

```terminal
$ wsl --version
```

WSL, kernel aur Windows version dikhata hai.

```terminal
$ wsl --list --verbose
```

Saari WSL distributions aur unka version (1 ya 2). `docker-desktop` dikhni chahiye.

```terminal
$ docker version
```

Client aur Server (Engine) dono ka version. Server part aana chahiye.

```terminal
$ docker info
```

Engine ki detail: kitne containers/images hain, storage driver, OS (Docker Desktop), CPUs, total memory.

```terminal
$ docker run --rm hello-world
```

End-to-end test: pull, create, run, output, aur `--rm` se auto-cleanup.

## 11. Expected output

`wsl --list --verbose` ka output kuch aisa:

```text
  NAME              STATE           VERSION
* docker-desktop    Running         2
```

(Agar aapne Ubuntu jaisi distribution bhi install ki hai to wo bhi list mein dikhegi.)

`docker version` ka output (versions aapke install ke hisaab se alag honge):

```text
Client:
 Version:           [client version]
 OS/Arch:           windows/amd64
 Context:           desktop-linux

Server: Docker Desktop [version]
 Engine:
  Version:          [engine version]
  OS/Arch:          linux/amd64
```

Dhyan do: Client `windows/amd64` hai aur Server `linux/amd64` — yahi WSL 2 architecture ka proof hai. `docker run --rm hello-world` mein "Hello from Docker!" message aana chahiye.

## 12. Common errors and solutions

```callout-mistake
Error: "WSL 2 installation is incomplete" ya "WSL kernel version too low"
Kyun: WSL install / update nahi hua.
Solution: Admin PowerShell mein `wsl --install`, phir `wsl --update`, phir restart.
```

```callout-mistake
Error: "Virtualization support not detected" / "Hardware assisted virtualization ... must be enabled in the BIOS"
Kyun: BIOS/UEFI mein Intel VT-x ya AMD-V (SVM) off hai.
Solution: Laptop restart karke BIOS setup kholo (aksar F2 / F10 / Del), Virtualization Technology enable karo, save karke restart.
```

```callout-mistake
Error: "Cannot connect to the Docker daemon" / "docker_engine: The system cannot find the file specified"
Kyun: Docker Desktop band hai ya engine abhi start ho raha hai.
Solution: Docker Desktop kholo, "Engine running" status ka wait karo. Problem bani rahe to Troubleshoot menu se "Restart Docker Desktop".
```

```callout-mistake
Galti: Laptop slow ho gaya, Vmmem process bahut RAM le raha hai
Kyun: WSL 2 VM ko memory limit nahi di gayi.
Solution: `.wslconfig` mein memory limit set karo, phir `wsl --shutdown` aur Docker Desktop restart.
```

## 13. Industry-level usage

- Developers ki machines pe Docker Desktop standard hai; CI servers (GitHub Actions runners) pe Docker Engine directly Linux pe chalta hai — Desktop ki zaroorat nahi.
- Badi companies (250+ employees ya 10M USD+ revenue) Docker subscription leti hain, ya alternatives use karti hain. Ye legal / procurement decision hai — developer ko khud decide nahi karna chahiye.
- Corporate laptops pe aksar proxy aur custom certificates hote hain; Docker Desktop ke Settings → Resources → Proxies mein configure karna padta hai.
- Teams `.wslconfig` ke recommended values ko onboarding doc mein likhti hain taaki sab ka setup same ho.

## 14. Best practices

- Docker Desktop sirf official docker.com se download karo.
- Installer aur WSL dono ko regular update rakho (security fixes aate hain).
- `.wslconfig` mein memory limit zaroor set karo; SQL Server container ke liye kam se kam 2 GB chhodo.
- Projects WSL filesystem ke andar ya Windows pe — dono chalte hain, lekin bind mounts mein performance farak padta hai; bade projects ke liye WSL filesystem behtar hota hai (Volumes lesson mein detail).
- Company laptop pe licence confirm kiye bina install mat karo.

## 15. Beginner interview questions

### Q1. WSL 2 kya hai aur Docker Desktop ko iski zaroorat kyun hai?
WSL 2 Windows pe lightweight VM mein real Linux kernel chalata hai. Linux containers ko Linux kernel chahiye, isliye Docker Desktop WSL 2 backend pe Docker Engine chalata hai.

### Q2. Docker Desktop mein kya-kya aata hai?
Docker Engine, Docker CLI, Docker Compose, credential helpers, GUI dashboard aur optional single-node Kubernetes.

### Q3. Kaise verify karoge ki Docker sahi install hua hai?
`docker version` mein Client aur Server dono dikhne chahiye, aur `docker run --rm hello-world` "Hello from Docker!" print kare.

### Q4. Kya Docker Desktop har company ke liye free hai?
Nahi. Personal, education, non-commercial open source aur small businesses (250 se kam employees aur 10M USD se kam revenue) ke liye free hai; baaki professional use ke liye paid subscription chahiye.

## 16. Advanced interview questions

### Q1. `docker version` mein Client windows/amd64 aur Server linux/amd64 kyun dikhta hai?
CLI Windows binary hai jo Windows pe chalti hai; Engine WSL 2 ke Linux VM ke andar chalta hai. CLI Engine se API (named pipe/socket) ke through baat karta hai — yahi client-server architecture hai.

### Q2. CI server pe Docker Desktop kyun nahi use karte?
CI runners aksar Linux machines hain jahan Docker Engine natively chalta hai — VM layer ki zaroorat nahi. Docker Desktop developer workstation ke liye GUI aur VM management deta hai, server ke liye nahi.

### Q3. Docker context kya hai?
Docker context batata hai CLI kis Engine se baat kare — local Desktop engine, remote server, ya cloud. `docker context ls` se list, `docker context use` se switch. Docker Desktop mein default context aksar `desktop-linux` hota hai.

### Q4. WSL 2 memory problem ko kaise debug aur fix karoge?
Task Manager mein Vmmem / VmmemWSL process ki memory dekho, `docker stats` se container usage dekho, `.wslconfig` mein `memory` limit lagao, unused containers/images clean karo, aur `wsl --shutdown` se VM restart karo.

## 17. Hands-on assignment

- [ ] Virtualization status check karo aur screenshot notes mein rakho
- [ ] WSL 2 aur Docker Desktop install karo; `wsl --version`, `wsl --list --verbose`, `docker version` ke outputs save karo
- [ ] `.wslconfig` banao (memory=6GB ya apni RAM ke hisaab se), `wsl --shutdown` karke Docker Desktop restart karo, `docker info` mein "Total Memory" check karo
- [ ] `docker run --rm hello-world` chalao
- [ ] Bonus: `docker context ls` chalao aur active context note karo

## 18. Revision notes

- Docker Desktop = Engine + CLI + Compose + GUI (+ optional Kubernetes)
- WSL 2 = Windows pe lightweight VM mein real Linux kernel; Linux containers isi pe chalte hain
- Pehle BIOS virtualization check, phir `wsl --install`, restart, phir Docker Desktop
- Requirements (10 Dec 2026): WSL 2.1.5+, 8 GB RAM, Windows 11 23H2+ / Windows 10 22H2 — install se pehle official page dekho
- Verify: `docker version` (Client + Server) aur `docker run --rm hello-world`
- `.wslconfig` se WSL 2 ki memory/CPU limit
- Licence: badi companies ke liye paid
- CI servers pe Docker Engine directly, Desktop nahi
