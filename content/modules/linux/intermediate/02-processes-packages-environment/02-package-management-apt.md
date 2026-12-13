---
slug: package-management-apt
title: Package management — apt, dpkg aur Dockerfile mein packages
module: linux
difficulty: intermediate
order: 2
estimatedMinutes: 40
prerequisites: [users-groups-and-sudo]
projectStep: null
officialDocs:
  - https://documentation.ubuntu.com/server/how-to/software/package-management/
  - https://manpages.ubuntu.com/manpages/noble/man8/apt.8.html
  - https://docs.docker.com/build/building/best-practices/#apt-get
  - https://learn.microsoft.com/en-us/dotnet/core/install/linux-ubuntu-install
lastVerified: 2026-12-10
---

## 1. What is it?

Linux mein software **packages** ke roop mein aata hai — program + uski files + metadata (version, dependencies). **Package manager** download, install, update, remove aur dependencies sambhalta hai.

| Distro family | Low-level | High-level | Package format |
| --- | --- | --- | --- |
| Debian / Ubuntu | `dpkg` | `apt` / `apt-get` | `.deb` |
| RHEL / Rocky / Fedora | `rpm` | `dnf` (purana `yum`) | `.rpm` |
| Alpine | — | `apk` | `.apk` |

**Repositories** = package servers jinke URLs `/etc/apt/sources.list.d/` mein hote hain. Packages GPG keys se signed hote hain (tampering se bachav).

`apt` interactive use ke liye (progress bar, colours); scripts / Dockerfiles mein `apt-get` (stable interface).

## 2. Why do we need it?

- Server/WSL pe tools: `git`, `curl`, `jq`, .NET SDK (Ubuntu repos mein .NET packages Ubuntu ke saath aate hain), Docker engine.
- **Dockerfile** mein: `RUN apt-get update && apt-get install -y --no-install-recommends curl` — image ka size aur security isi pe depend.
- **Security patching:** vulnerabilities ke fixes `apt upgrade` se; container images rebuild karke.
- CI runners pe extra tools install.

## 3. What problem does it solve?

1. **Dependency hell** → package manager dependencies khud install karta hai.
2. **Manual downloads / unknown sources** → trusted, signed repositories.
3. **Updates** → ek command se saare packages update.
4. **Kya installed hai, kis version mein** → dpkg/apt queries (audit, SBOM).

## 4. Simple Hinglish explanation

Package manager = **phone ka App Store**:

- **Repository** = store (Ubuntu ka official store, Microsoft ka store, Docker ka store).
- `apt update` = store ki **list refresh** karna ("kaunse naye versions aaye") — kuch install nahi karta!
- `apt upgrade` = installed apps update karna.
- `apt install X` = naya app install (dependencies ke saath).
- `apt remove X` = hatana (config rehti hai); `apt purge X` = config bhi.
- `apt search` / `apt show` = store mein dhoondhna / details.
- `dpkg -l` = phone mein installed apps ki list.

**Ubuntu repo components:** `main` (Canonical supported), `universe` (community), `restricted`, `multiverse`. Third-party repos (jaise Docker ka) unke docs ke steps se add karte hain — random scripts se nahi.

## 5. Normal-life example

```analogy
Phone App Store (normal life)          → apt
Store                                  → Repository
"Check for updates" list refresh       → apt update
Sab apps update                        → apt upgrade
App install                            → apt install
App ke saath zaroori add-ons           → Dependencies
App delete (settings bachi)            → apt remove
App + settings delete                  → apt purge
Verified developer badge               → GPG-signed packages
```

Farak: App Store har app ka sirf latest deta hai; Ubuntu LTS repos mein packages ka version release ke saath "freeze" rehta hai aur sirf security/bug fixes aate hain — isliye LTS stable hai, lekin bilkul latest version ke liye vendor repo chahiye ho sakta hai.

## 6. Software development example

**WSL / server pe EMS ke tools:**

```bash
sudo apt update
sudo apt install -y git curl jq unzip
sudo apt install -y dotnet-sdk-10.0     # Ubuntu repo mein availability Ubuntu version pe depend; Microsoft docs dekho
```

.NET install ke supported tareeke (Ubuntu repo, Microsoft package repo, ya install script) Ubuntu version ke hisaab se alag hain — Microsoft ki "Install .NET on Ubuntu" page pe apne version ki row dekho.

**Dockerfile best practice (Docker docs ke mutabiq):**

```dockerfile
FROM mcr.microsoft.com/dotnet/aspnet:10.0
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*
```

- `update` aur `install` **ek hi RUN** mein (warna cached purani list se install).
- `--no-install-recommends` — sirf zaroori dependencies (chhoti image).
- `rm -rf /var/lib/apt/lists/*` — package lists hatao (size kam).
- Chiseled images mein `apt` nahi hota — wahan packages build stage mein ya alag approach (Docker module).

## 7. Architecture diagram

```mermaid
flowchart LR
    SRC["/etc/apt/sources.list.d/<br/>repo URLs + GPG keys"] --> UPD["apt update<br/>(package lists download)"]
    UPD --> CACHE[("/var/lib/apt/lists")]
    CACHE --> INS["apt install curl"]
    INS --> DEP["dependency resolve"]
    DEP --> DL["download .deb (signed)"]
    DL --> DPKG["dpkg: files install<br/>/usr/bin, /etc, ..."]
    DPKG --> DB[("dpkg database<br/>dpkg -l")]
```

`apt update` repos se package lists laata hai. `apt install` dependencies resolve karke signed `.deb` files download karta hai aur dpkg unhe system pe install karke apni database mein record rakhta hai.

## 8. Step-by-step working process

1. `sudo apt update` — lists refresh.
2. `apt search <word>` / `apt show <pkg>` — sahi package.
3. `sudo apt install -y <pkg>`.
4. Verify: `which <cmd>`, `<cmd> --version`, `dpkg -l <pkg>`.
5. Updates: `apt list --upgradable` → `sudo apt upgrade`.
6. Cleanup: `sudo apt autoremove` (unused dependencies).
7. Version pin (zarurat ho): `sudo apt install pkg=<version>`; `apt-mark hold pkg`.

## 9. Installation and configuration

Useful commands:

```bash
apt-cache policy <pkg>     # installed vs candidate version, kaunse repo se
dpkg -L <pkg>              # package ne kaunsi files install ki
dpkg -S /usr/bin/jq        # ye file kis package ki hai
apt list --installed | wc -l
```

Automatic security updates (servers): `unattended-upgrades` package (Ubuntu Server pe aksar default) — config `/etc/apt/apt.conf.d/50unattended-upgrades`.

Third-party repo add karna (pattern): vendor ki GPG key `/etc/apt/keyrings/` mein + `.list`/`.sources` file `signed-by=` ke saath — vendor ke official docs ke exact steps use karo.

## 10. Practical commands and code

```terminal
$ apt-cache policy jq | head -n 3
$ dpkg -l jq | tail -n 1
$ sudo apt-get install -y htop | tail -n 3
$ which htop
$ htop --version
$ apt-cache show htop | grep -E '^(Package|Version|Section|Homepage):'
$ dpkg -L htop | grep bin/
```

```code-explain
sudo apt-get install -y --no-install-recommends curl
1. sudo                       → root chahiye (system mein install)
2. apt-get install            → package install (scripts ke liye stable CLI)
3. -y                         → saare prompts ka "yes" (non-interactive, CI/Docker)
4. --no-install-recommends    → sirf required dependencies, "recommended" extras nahi
5. curl                       → package naam
```

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ apt-cache policy jq | head -n 3
jq:
  Installed: 1.7.1-3ubuntu0.24.04.3
  Candidate: 1.7.1-3ubuntu0.24.04.3
$ dpkg -l jq | tail -n 1
ii  jq             1.7.1-3ubuntu0.24.04.3 amd64        lightweight and flexible command-line JSON processor
$ sudo apt-get install -y htop | tail -n 3
debconf: delaying package configuration, since apt-utils is not installed
Setting up htop (3.3.0-4build1) ...
Processing triggers for hicolor-icon-theme (0.17-2) ...
Processing triggers for libc-bin (2.39-0ubuntu8.12) ...
$ which htop
/usr/bin/htop
$ htop --version
htop 3.3.0
$ apt-cache show htop | grep -E '^(Package|Version|Section|Homepage):'
Package: htop
Version: 3.3.0-4build1
Section: utils
Homepage: https://htop.dev/
$ dpkg -L htop | grep bin/
/usr/bin/htop
```

`ii` = desired: install, status: installed. `debconf: delaying...` line stderr se aayi (pipe sirf stdout tail kar raha tha) — minimal container images mein common warning, harmless. Versions aapke Ubuntu release ke hisaab se alag honge (26.04 pe naye).

## 12. Common errors and solutions

```callout-mistake
Error: "E: Unable to locate package xyz"
Kyun: `apt update` nahi kiya (khali/purani lists — Docker mein common), galat naam, ya package us repo/component (universe) mein nahi.
Solution: `sudo apt update`, `apt search`, sahi naam/repo.
```

```callout-mistake
Error: "Could not get lock /var/lib/dpkg/lock-frontend"
Kyun: Doosra apt process (ya unattended-upgrades) chal raha.
Solution: Wait karo / `ps aux | grep apt`; lock file manually delete mat karo jab tak confirm na ho ki koi process nahi.
```

```callout-mistake
Galti: Dockerfile mein `RUN apt-get update` aur `RUN apt-get install` alag lines
Kyun: Docker layer cache purani update layer reuse karta hai; naye package versions / lists nahi milte, "Unable to locate" ya stale versions.
Solution: Ek RUN mein `update && install && rm -rf /var/lib/apt/lists/*`.
```

```callout-mistake
Galti: Internet se `curl ... | sudo bash` bina padhe
Kyun: Unknown script root se — supply chain risk.
Solution: Official repos / docs; script pehle download karke padho; checksums verify.
```

## 13. Industry-level usage

- Golden images / base images regular rebuild (security patches) — CI mein weekly.
- Container scanning (Docker Scout, Trivy, Defender) packages ki CVEs dikhate hain — fix = base image update + rebuild.
- Version pinning reproducible builds ke liye (trade-off: patches manually laane padte hain).
- Internal mirrors / proxies (Artifactory, Nexus) companies mein — internet access controlled.

## 14. Best practices

- `apt update` pehle; scripts/Dockerfile mein `apt-get -y`.
- Dockerfile: ek RUN, `--no-install-recommends`, lists cleanup.
- Sirf trusted repos; GPG keys `signed-by` ke saath.
- Servers pe automatic security updates (ya patch process).
- Unused packages hatao (`autoremove`) — kam attack surface.
- Container images mein minimum packages (chiseled/distroless jahan possible).

## 15. Beginner interview questions

### Q1. `apt update` aur `apt upgrade` mein farak?
update package lists refresh karta hai (kuch install nahi); upgrade installed packages ko naye versions pe le jaata hai.

### Q2. Package kaise install karte hain?
`sudo apt install <package>`.

### Q3. dpkg aur apt mein relation?
dpkg low-level .deb installer (dependencies resolve nahi karta); apt high-level, repos se dependencies ke saath install karta hai aur andar dpkg use karta hai.

### Q4. Kaunsa package installed hai kaise check karoge?
`dpkg -l <pkg>`, `apt list --installed`, `apt-cache policy <pkg>`.

## 16. Advanced interview questions

### Q1. Dockerfile mein apt best practices kyun?
Single RUN (cache staleness se bachav), --no-install-recommends (size, attack surface), lists cleanup (size), version pin jab reproducibility zaroori, non-interactive (`DEBIAN_FRONTEND=noninteractive` sirf us RUN ke liye).

### Q2. Container scan mein base image ki OpenSSL CVE aayi — fix kaise?
Base image ka patched tag pull karke rebuild (ya `apt-get upgrade` build mein — kam preferred), redeploy; scheduled rebuilds; minimal images se exposure kam.

### Q3. `apt-mark hold` kab use karoge?
Jab kisi package ka version upgrade se rokna ho (compatibility testing tak) — lekin security patches bhi ruk jaate hain, isliye temporary aur tracked.

### Q4. Ubuntu LTS mein package versions purane kyun lagte hain?
LTS release pe versions freeze; stability ke liye sirf security/bug fixes backport hote hain. Naye versions ke liye vendor repos, snaps, ya newer release.

## 17. Hands-on assignment

- [ ] WSL mein `sudo apt update` aur `apt list --upgradable` chalao
- [ ] `jq`, `htop`, `tree` install karo aur `dpkg -L` se unki files dekho
- [ ] `dpkg -S $(which curl)` se curl kis package ka hai pata karo
- [ ] `apt-cache policy git` se installed vs candidate version samjho
- [ ] Ek Dockerfile likho jo galat (alag RUN) aur sahi (single RUN + cleanup) tareeke se curl install kare; image size compare karo (`docker images`)
- [ ] Microsoft ki "Install .NET on Ubuntu" page pe apne Ubuntu version ke liye recommended tareeka note karo

## 18. Revision notes

- Ubuntu/Debian: apt + dpkg (.deb); RHEL: dnf + rpm; Alpine: apk
- `apt update` (lists) vs `apt upgrade` (packages)
- install / remove / purge / autoremove / search / show
- Queries: `dpkg -l`, `dpkg -L`, `dpkg -S`, `apt-cache policy`
- Scripts/Docker: `apt-get -y`
- Dockerfile: ek RUN + `--no-install-recommends` + `rm -rf /var/lib/apt/lists/*`
- Trusted signed repos; `curl | sudo bash` avoid
- Security patching = updates + image rebuilds
