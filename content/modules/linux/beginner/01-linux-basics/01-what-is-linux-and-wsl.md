---
slug: what-is-linux-and-wsl
title: Linux kya hai aur Windows pe WSL setup
module: linux
difficulty: beginner
order: 1
estimatedMinutes: 35
prerequisites: []
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/windows/wsl/install
  - https://learn.microsoft.com/en-us/windows/wsl/filesystems
  - https://documentation.ubuntu.com/release-notes/26.04/
  - https://ubuntu.com/about/release-cycle
lastVerified: 2026-12-10
---

## 1. What is it?

**Linux** ek open-source operating system **kernel** hai (1991, Linus Torvalds). Kernel OS ka core hai jo hardware (CPU, memory, disk, network) aur programs ke beech kaam karta hai. Kernel ke saath tools, shell aur package manager milkar ek **distribution (distro)** banta hai, jaise:

| Distro | Kahan common |
| --- | --- |
| Ubuntu | Cloud VMs, WSL, developers |
| Debian | Servers, Docker base images |
| Red Hat Enterprise Linux (RHEL) / Rocky / AlmaLinux | Enterprise data centres |
| Alpine | Bahut chhote Docker images |

**Shell** woh program hai jisme aap commands type karte ho — sabse common **bash**. **Terminal** woh window hai jisme shell chalta hai.

**WSL (Windows Subsystem for Linux)** Windows ka feature hai jisse Windows ke andar asli Linux distro (default Ubuntu) chalta hai — alag laptop ya dual boot ki zarurat nahi. WSL 2 ek halke virtual machine mein asli Linux kernel chalata hai.

Ubuntu ka latest LTS 26.04 ("Resolute Raccoon") hai, jo 23 April 2026 ko release hua aur April 2031 tak standard support mein hai. 24.04 LTS bhi abhi supported hai.

## 2. Why do we need it?

Aap Windows + Visual Studio pe kaam karte ho, lekin DevOps ki duniya ka bada hissa Linux pe chalta hai:

- **Docker containers** Linux kernel features (namespaces, cgroups) pe bane hain; .NET 10 ke official images Ubuntu based hain.
- **Kubernetes** nodes, cloud VMs (Azure, AWS) — zyada tar Linux.
- **GitHub Actions** ka sabse common runner `ubuntu-latest`.
- Production mein container crash ho to aap `kubectl exec` se Linux shell mein jaake debug karte ho.
- Dockerfile ka har `RUN` step Linux command hai.

Linux commands nahi aate = Docker, Kubernetes aur CI logs samajhna mushkil.

## 3. What problem does it solve?

1. **"Production Linux hai, main Windows pe hoon"** → WSL se same environment laptop pe.
2. **Server ke paas GUI nahi** → shell commands se sab kaam (aur automation scripts).
3. **Licence cost** → Linux distros free (enterprise support paid ho sakta hai, jaise RHEL subscription ya Ubuntu Pro).
4. **Automation** → shell scripts CI/CD aur servers pe repeatable kaam karte hain.

## 4. Simple Hinglish explanation

Car ka example:

- **Kernel** = engine (asli kaam karta hai, lekin aap seedha engine nahi chalaate).
- **Distro** = poori car ka model (engine + seats + dashboard + company ki service) — Ubuntu, RHEL, Alpine.
- **Shell (bash)** = steering aur pedals — jinse aap car ko instructions dete ho.
- **Terminal** = driver ki seat jahan baith ke steering pakadte ho.

**WSL 2** = Windows ke garage mein ek doosri car (Linux) khadi hai — aap dono ek hi garage se chala sakte ho, aur files dono ke beech share ho sakti hain:

- Windows ki C: drive Linux mein `/mnt/c` pe dikhti hai.
- Linux ki files Windows Explorer mein `\\wsl$\Ubuntu` (ya `\\wsl.localhost\Ubuntu`) se.

Tip: Linux tools se kaam (git, docker build, npm) karna ho to project Linux filesystem mein rakho (jaise `~/src/ems`) — `/mnt/c` cross-filesystem access slow hota hai. Microsoft docs bhi yahi salah dete hain.

## 5. Normal-life example

```analogy
Car (normal life)                         → Linux
Engine                                    → Kernel
Car ka model (Maruti, Hyundai)            → Distro (Ubuntu, RHEL, Alpine)
Steering aur pedals                       → Shell (bash)
Driver seat                               → Terminal
Ek garage mein do cars                    → Windows + WSL 2
Garage ka shared store room               → /mnt/c aur \\wsl$ file sharing
```

Farak: car ek waqt pe ek driver chalata hai; Linux multi-user hai — ek server pe kai log aur kai services ek saath, har ek apni permissions ke saath (agla chapter).

## 6. Software development example

EMS team ka typical din:

1. Code Visual Studio 2026 mein Windows pe likha.
2. GitHub Actions ka `ubuntu-latest` runner `dotnet test` aur `docker build` chalata hai — **Linux pe**.
3. Docker image `mcr.microsoft.com/dotnet/aspnet:10.0` (Ubuntu based) mein app chalti hai — **Linux**.
4. Production Kubernetes (AKS) ke nodes — **Linux**.
5. Bug: container mein file path `C:\logs` hardcode — Linux pe fail! Linux path `/app/logs`. Path case-sensitive bhi hai (`Logs` ≠ `logs`).

WSL mein local test:

```bash
cd ~/src/ems
dotnet test
docker build -t ems-api:dev -f src/Ems.Api/Dockerfile .
```

Is tarah "CI mein fail, mere laptop pe pass" wali problems pehle hi pakdi jaati hain.

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Win["Windows 11"]
        VS["Visual Studio 2026"]
        WT["Windows Terminal"]
        C["C:\\ drive"]
    end
    subgraph WSL["WSL 2 (light VM)"]
        K["Linux kernel"]
        U["Ubuntu distro<br/>bash, apt, git, dotnet"]
        FS["Linux filesystem<br/>~/src/ems"]
    end
    WT --> U
    U --> K
    U -- "/mnt/c" --> C
    VS -- "\\\\wsl$\\Ubuntu" --> FS
    DD["Docker Desktop<br/>(WSL 2 backend)"] --> K
```

Windows Terminal se aap Ubuntu ke bash mein jaate ho. WSL 2 asli Linux kernel chalata hai; Windows aur Linux ek doosre ki files dekh sakte hain. Docker Desktop bhi WSL 2 backend use karta hai.

## 8. Step-by-step working process

WSL install (Windows 10 version 2004+ build 19041+, ya Windows 11):

1. PowerShell **Run as administrator**.
2. `wsl --install` — WSL features enable + Ubuntu install.
3. Restart.
4. Ubuntu pehli baar khulega → Linux **username aur password** banao (ye Windows password se alag hai; `sudo` ke liye chahiye).
5. `sudo apt update && sudo apt upgrade` — packages update.
6. Windows Terminal mein Ubuntu profile se kholo.
7. VS Code use karte ho to "WSL" extension se `code .` Linux folder mein.

Agar `wsl --install` sirf help text dikhaye (WSL pehle se installed), to `wsl --list --online` aur `wsl --install -d <Distro>`.

## 9. Installation and configuration

PowerShell (admin):

```powershell
wsl --install
wsl --list --online
wsl --install -d Ubuntu-24.04
wsl --list --verbose
wsl --set-default-version 2
wsl --update
wsl --shutdown
```

- `--list --verbose` har distro ka WSL version (1 ya 2) aur state dikhata hai.
- `--shutdown` saare distros band (config badalne ke baad).
- Distro names (`Ubuntu`, `Ubuntu-24.04`, `Ubuntu-26.04`) `wsl --list --online` mein jo dikhe wahi use karo — list time ke saath badalti hai.

Memory/CPU limits `%UserProfile%\.wslconfig` file mein set kar sakte ho (`[wsl2]` section, `memory=6GB`) — Docker ke saath laptop slow ho to useful.

Cost: WSL aur Ubuntu free hain. Docker Desktop ki licence terms alag hain (Docker module).

## 10. Practical commands and code

Ubuntu terminal mein pehle commands:

```terminal
$ whoami
$ echo $SHELL
$ uname -s -r -m
$ grep -E '^(NAME|VERSION)=' /etc/os-release
```

```code-explain
grep -E '^(NAME|VERSION)=' /etc/os-release
1. grep            → file mein matching lines dhoondho
2. -E              → extended regular expressions
3. '^(NAME|VERSION)=' → line shuru (^) mein NAME= ya VERSION=
4. /etc/os-release → har modern distro ki file jo distro ka naam/version batati hai
```

Manual pages (offline help):

```terminal
$ man ls
$ ls --help
```

`man` page se `q` dabake bahar.

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ whoami
ravi
$ echo $SHELL
/bin/bash
$ uname -s -r -m
Linux 6.18.44-fc-v1478 x86_64
$ grep -E '^(NAME|VERSION)=' /etc/os-release
NAME="Ubuntu"
VERSION="24.04.5 LTS (Noble Numbat)"
```

Aapke WSL mein kernel version kuch aisa hoga `...-microsoft-standard-WSL2`, aur Ubuntu version jo install kiya (24.04 / 26.04). Username wahi jo setup mein banaya.

`wsl --list --verbose` (PowerShell, simulated):

```terminal
$ wsl --list --verbose
  NAME            STATE           VERSION
* Ubuntu-24.04    Running         2
  docker-desktop  Running         2
```

## 12. Common errors and solutions

```callout-mistake
Error: "WslRegisterDistribution failed with error: 0x80370102" / virtualization error
Kyun: BIOS/UEFI mein virtualization (Intel VT-x / AMD-V) off, ya "Virtual Machine Platform" feature off.
Solution: BIOS mein virtualization on; `wsl --install` dobara; Microsoft WSL troubleshooting page dekho.
```

```callout-mistake
Galti: Project /mnt/c pe rakh ke Linux tools se build
Kyun: Cross-filesystem access slow; file watchers (npm, dotnet watch) theek se kaam nahi karte.
Solution: Code `~/src/...` (Linux filesystem) mein; Windows se `\\wsl$` ya VS Code WSL extension se kholo.
```

```callout-mistake
Galti: Linux username/password bhool jaana
Kyun: Setup ke waqt jaldi mein banaya.
Solution: PowerShell: `wsl -u root` se root shell, phir `passwd <username>` se naya password.
```

```callout-mistake
Galti: Windows path aur case-insensitivity ki aadat Linux code mein
Kyun: Windows pe `C:\Logs` aur `c:\logs` same; Linux pe `/app/Logs` aur `/app/logs` alag.
Solution: .NET mein `Path.Combine`, config se paths, aur exact case.
```

## 13. Industry-level usage

- Cloud VMs, containers, Kubernetes nodes — overwhelming majority Linux.
- CI runners: GitHub-hosted `ubuntu-latest` sabse common (Windows/macOS runners bhi hain).
- Dev environments: WSL 2, dev containers, GitHub Codespaces — sab Linux.
- Enterprises: RHEL / Ubuntu Pro jaise paid support subscriptions; Ubuntu LTS ke 5 saal standard updates aur Ubuntu Pro se extended security maintenance.

## 14. Best practices

- LTS releases use karo (servers aur WSL dono pe).
- `sudo apt update && sudo apt upgrade` regularly.
- Projects Linux filesystem mein.
- Commands copy-paste se pehle samjho (`man`, `--help`).
- Production server pe experiment nahi — WSL / VM / container pe practice.
- Root ki jagah normal user + `sudo` (agla chapter).

## 15. Beginner interview questions

### Q1. Linux kernel aur distribution mein farak?
Kernel OS ka core (hardware management); distribution = kernel + tools + package manager + config (Ubuntu, RHEL, Alpine).

### Q2. Shell aur terminal kya hain?
Shell commands samajh ke chalane wala program (bash); terminal woh window/app jisme shell chalta hai.

### Q3. WSL kya hai?
Windows feature jo Windows ke andar asli Linux distro chalata hai; WSL 2 lightweight VM mein real Linux kernel use karta hai.

### Q4. DevOps engineer ko Linux kyun aana chahiye?
Containers, Kubernetes nodes, cloud VMs aur CI runners zyada tar Linux pe; debugging aur automation ke liye shell zaroori.

## 16. Advanced interview questions

### Q1. Docker container aur VM mein Linux kernel ka kya role hai?
VM ka apna kernel hota hai (hypervisor ke upar). Containers host ka kernel share karte hain — isolation namespaces (process, network, mount) aur resource limits cgroups se. Isliye Linux containers ko Linux kernel chahiye (Windows/macOS pe Docker Desktop ek Linux VM/WSL 2 use karta hai).

### Q2. WSL 1 aur WSL 2 mein farak?
WSL 1 Linux system calls ko Windows kernel pe translate karta tha; WSL 2 real Linux kernel lightweight VM mein chalata hai — better compatibility (Docker), Linux filesystem pe fast I/O, lekin /mnt/c pe cross-OS I/O slow.

### Q3. Production base image ke liye Alpine vs Ubuntu/Debian?
Alpine chhota (musl libc) lekin kuch native libraries/glibc-dependent binaries mein issues; Ubuntu/Debian badi compatibility. .NET 10 ke official default images Ubuntu based hain; size ke liye chiseled images bhi hain (Docker module).

### Q4. LTS release kyun choose karte hain?
Lambi support window (Ubuntu LTS: 5 saal standard security updates), stable package versions, vendor certifications — servers aur enterprise ke liye predictable.

## 17. Hands-on assignment

- [ ] Apne laptop pe `wsl --install` se Ubuntu install karo (ya check karo already hai: `wsl --list --verbose`)
- [ ] Linux user banao aur `sudo apt update` chalao
- [ ] Upar ke 4 commands chala ke apna output note karo (kernel version mein "WSL2" dikha?)
- [ ] `~/src` folder banao aur Windows Explorer se `\\wsl$` ke through dhundho
- [ ] `man uname` padh ke 3 aur options try karo
- [ ] `.wslconfig` mein memory limit set karke `wsl --shutdown` ke baad effect dekho

## 18. Revision notes

- Linux = kernel; distro = kernel + tools (Ubuntu, Debian, RHEL, Alpine)
- Shell = bash; terminal = window
- DevOps: containers, Kubernetes, cloud VMs, CI runners → Linux
- WSL 2: `wsl --install` (Windows 10 2004+/build 19041+ ya Windows 11), default Ubuntu
- Windows drive Linux mein `/mnt/c`; Linux files Windows se `\\wsl$`
- Projects Linux filesystem mein rakho (fast)
- Ubuntu 26.04 LTS (Apr 2026, support Apr 2031 tak); 24.04 LTS bhi supported
- Linux paths case-sensitive; `/` separator
