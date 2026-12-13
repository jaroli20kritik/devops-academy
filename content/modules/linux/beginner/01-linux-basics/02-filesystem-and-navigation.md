---
slug: filesystem-and-navigation
title: Linux filesystem aur navigation — pwd, ls, cd, paths
module: linux
difficulty: beginner
order: 2
estimatedMinutes: 35
prerequisites: [what-is-linux-and-wsl]
projectStep: null
officialDocs:
  - https://refspecs.linuxfoundation.org/FHS_3.0/fhs/index.html
  - https://www.gnu.org/software/coreutils/manual/html_node/ls-invocation.html
  - https://www.gnu.org/software/bash/manual/html_node/Bash-Builtins.html
  - https://manpages.ubuntu.com/manpages/noble/man7/hier.7.html
lastVerified: 2026-12-10
---

## 1. What is it?

Linux mein **ek hi directory tree** hota hai jo **root `/`** se shuru hota hai — Windows jaise alag drives (`C:`, `D:`) nahi. Doosre disks bhi isi tree ke kisi folder pe "mount" hote hain.

Standard folders (Filesystem Hierarchy Standard — FHS):

| Path | Kya rehta hai | DevOps mein kab dikhta hai |
| --- | --- | --- |
| `/home/<user>` | Users ki files (`~`) | Aapka kaam, scripts |
| `/root` | root user ka home | Containers mein aksar default |
| `/etc` | System aur app configuration | nginx config, `/etc/hosts` |
| `/var/log` | Logs | Service logs |
| `/var/lib` | App ka data | Docker ka data `/var/lib/docker` |
| `/tmp` | Temporary files (reboot pe saaf ho sakti hain) | Build scratch |
| `/usr/bin`, `/usr/local/bin` | Programs | `dotnet`, `git` |
| `/opt` | Third-party software | Kuch vendor apps |
| `/proc`, `/sys` | Kernel ki live info (virtual files) | CPU, memory, process info |
| `/dev` | Devices | Disks, `/dev/null` |
| `/mnt`, `/media` | Mount points | WSL mein `/mnt/c` |

Navigation commands: `pwd` (main kahan hoon), `ls` (kya hai), `cd` (jao), aur `tree` (structure dekhna, alag install).

## 2. Why do we need it?

- Dockerfile mein `WORKDIR /app`, `COPY . /app` — paths samajhne chahiye.
- Container mein config kahan hai (`/etc/...`), logs kahan (`/var/log` ya app folder), data kahan (`/var/lib/...`).
- Kubernetes volumes `mountPath: /app/data` — galat path = data kho jaana.
- CI logs mein "No such file or directory" — relative/absolute path ki galti.

## 3. What problem does it solve?

1. **"File kahan hai?"** → standard layout pata ho to andaza aasan.
2. **Path errors** → absolute vs relative ka saaf concept.
3. **Hidden config files** (`.bashrc`, `.gitconfig`, `.env`) → `ls -a`.
4. **Permission / owner details** → `ls -l` (agle chapter mein detail).

## 4. Simple Hinglish explanation

Filesystem ko ek **badi building** samjho:

- `/` = building ka main gate (root).
- `/home/ravi` = Ravi ka flat.
- `/etc` = building office ki files (rules, settings).
- `/var/log` = security guard ka register (kya hua, kab hua).
- `/tmp` = common area — koi bhi saman rakh sakta hai, kabhi bhi saaf ho sakta hai.

**Absolute path** `/` se shuru — poora address: `/home/ravi/ems/logs/app.log`.
**Relative path** current folder se: agar aap `/home/ravi/ems` mein ho to `logs/app.log`.

Special symbols:

| Symbol | Matlab |
| --- | --- |
| `.` | Current folder |
| `..` | Ek level upar (parent) |
| `~` | Aapka home (`/home/ravi`) |
| `-` | (`cd -` mein) pichhla folder |
| `.name` | Naam `.` se shuru = hidden file |

`ls -l` ka har column: permissions, links, owner, group, size, date, name. `ls -a` hidden files bhi; `ls -la` dono; `ls -lh` human-readable size (K, M, G).

**Tab completion:** path aadha likh ke `Tab` dabao — bash poora kar deta hai. Do baar `Tab` = options list. Typos aur time dono bachta hai.

## 5. Normal-life example

```analogy
Building (normal life)                 → Linux filesystem
Main gate                              → / (root)
Aapka flat                             → ~ (/home/ravi)
Building office ki files               → /etc (config)
Guard ka register                      → /var/log
Common area                            → /tmp
Poora address (city se)                → Absolute path /home/ravi/ems
"Do darwaze aage" (yahan se)           → Relative path ../logs
```

Farak: building mein ek gate hota hai lekin naye blocks (disks) bhi baad mein jud sakte hain — Linux mein naya disk kisi folder pe mount karke isi tree ka hissa ban jaata hai.

## 6. Software development example

EMS ka Dockerfile (Docker module se) — har path ka matlab:

```dockerfile
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app                 # container ke andar /app pe jao (nahi hai to banao)
COPY ./publish/ .            # host ka ./publish -> container ka /app (relative ".")
USER $APP_UID
ENTRYPOINT ["dotnet", "Ems.Api.dll"]   # /app/Ems.Api.dll (WORKDIR se relative)
```

Debug karte waqt container ke andar:

```bash
pwd            # /app
ls -la         # dll, appsettings.json dikh rahe?
cat /etc/os-release
ls /app/logs   # logs folder bana?
```

Bug example: `appsettings.json` mein `"LogPath": "logs\\app.log"` — Windows backslash Linux pe folder separator nahi. Fix: `"logs/app.log"` ya `Path.Combine`.

## 7. Architecture diagram

```mermaid
flowchart TB
    R["/ (root)"] --> H["/home"]
    R --> E["/etc<br/>config"]
    R --> V["/var"]
    R --> T["/tmp"]
    R --> U["/usr/bin<br/>programs"]
    R --> M["/mnt<br/>(WSL: /mnt/c)"]
    R --> P["/proc<br/>kernel info"]
    H --> RV["/home/ravi (~)"]
    RV --> EMS["ems/"]
    EMS --> SRC["src/Ems.Api/Program.cs"]
    EMS --> LOGS["logs/app.log"]
    V --> VL["/var/log"]
    V --> VLIB["/var/lib (app data)"]
```

Sab kuch `/` se shuru hota hai. Ravi ka kaam `/home/ravi` (`~`) ke andar; config `/etc`, logs `/var/log`, programs `/usr/bin`. WSL mein Windows ki C: drive `/mnt/c` pe judi hoti hai.

## 8. Step-by-step working process

1. Terminal kholte hi aap home (`~`) mein hote ho — `pwd` se confirm.
2. `ls` → kya hai; `ls -la` → hidden + details.
3. `cd ems` (relative) ya `cd /home/ravi/ems` (absolute).
4. `cd ..` upar, `cd ../..` do level upar.
5. `cd ~` ya sirf `cd` → home.
6. `cd -` → pichhle folder pe (do folders ke beech switch).
7. Path type karte waqt `Tab` se autocomplete.
8. Structure dekhna: `tree` (install: `sudo apt install tree`) ya `ls -R`.

## 9. Installation and configuration

Ye commands har Linux mein pehle se (coreutils + bash builtins). `tree` alag package:

```bash
sudo apt install tree
```

Aliases (shortcuts) `~/.bashrc` mein — Ubuntu mein kuch pehle se hote hain (`ll`, `la`):

```bash
alias ll='ls -alF'
alias ..='cd ..'
```

`source ~/.bashrc` ke baad active (environment lesson mein detail).

## 10. Practical commands and code

```terminal
$ pwd
$ ls
$ cd ems
$ ls -l
$ ls -la
$ tree
$ cd src/Ems.Api
$ cd ../..
$ cd ~
$ cd /var/log
$ cd -
```

```code-explain
ls -la
1. ls → directory ki list
2. -l → long format: permissions, owner, group, size, date
3. -a → all: hidden files (naam . se shuru) aur . / .. entries bhi
```

Useful variations: `ls -lh` (size K/M/G), `ls -lt` (naye pehle), `ls -ltr` (purane pehle — log folders ke liye), `ls -d */` (sirf folders).

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ pwd
/home/ravi
$ ls
ems
$ cd ems
$ ls -la
total 24
drwxrwxr-x 5 ravi ravi 4096 Dec 10 20:51 .
drwxr-x--- 3 ravi ravi 4096 Dec 10 20:51 ..
-rw-rw-r-- 1 ravi ravi    6 Dec 10 20:51 README.md
drwxrwxr-x 2 ravi ravi 4096 Dec 10 20:51 deploy
drwxrwxr-x 2 ravi ravi 4096 Dec 10 20:51 logs
drwxrwxr-x 3 ravi ravi 4096 Dec 10 20:51 src
$ tree
.
├── README.md
├── deploy
├── logs
│   └── app.log
└── src
    └── Ems.Api
        └── Program.cs

5 directories, 3 files
$ cd src/Ems.Api
$ pwd
/home/ravi/ems/src/Ems.Api
$ cd ~
$ cd /var/log
$ cd -
/home/ravi
```

`ls -la` mein pehla character: `d` = directory, `-` = normal file. `cd` aur `cd ~` kuch print nahi karte; `cd -` naya folder print karta hai.

## 12. Common errors and solutions

```callout-mistake
Error: "bash: cd: Logs: No such file or directory"
Kyun: Linux case-sensitive hai (`logs` ≠ `Logs`), ya galat current folder.
Solution: `pwd` aur `ls` se check; Tab completion use karo.
```

```callout-mistake
Error: spaces wale naam: `cd My Projects` → "too many arguments"
Kyun: Shell space ko argument separator maanta hai.
Solution: Quotes `cd "My Projects"` ya escape `cd My\ Projects`; naye folders ke naam mein spaces avoid karo.
```

```callout-mistake
Galti: Windows style path `cd C:\Users\ravi` WSL mein
Kyun: Linux mein `\` escape character hai, drives nahi.
Solution: `cd /mnt/c/Users/ravi`.
```

```callout-mistake
Galti: /tmp mein zaroori data rakhna
Kyun: Reboot ya cleanup pe ud sakta hai; containers mein bhi temporary.
Solution: Persistent data app folder / volume mein (`/var/lib/<app>` ya mounted volume).
```

## 13. Industry-level usage

- Containers mein convention: app `/app`, config env vars ya `/app/appsettings.*.json`, data volume pe.
- Kubernetes ConfigMaps/Secrets files ke roop mein mount (`/etc/ems/config`).
- Servers pe logs `/var/log/<app>/` aur log rotation (logrotate).
- `/proc` se live info: `cat /proc/cpuinfo`, `cat /proc/meminfo` — monitoring agents bhi yahi padhte hain.

## 14. Best practices

- `pwd` se pehle confirm karo, phir destructive commands.
- Scripts mein absolute paths ya script ke folder se relative (`$(dirname "$0")`).
- Naam mein spaces avoid; lowercase-with-hyphens.
- Tab completion ki aadat.
- Config `/etc` ya app config folder mein, data `/var/lib` / volumes mein, temp `/tmp` mein.

## 15. Beginner interview questions

### Q1. Linux ka root directory kya hai?
`/` — poora filesystem tree yahin se shuru hota hai.

### Q2. Absolute aur relative path mein farak?
Absolute `/` se shuru poora path; relative current directory se (jaise `logs/app.log`, `../src`).

### Q3. Hidden files kaise dekhte hain?
`ls -a` (ya `ls -la`); hidden files ke naam `.` se shuru hote hain.

### Q4. `cd ~` aur `cd ..` kya karte hain?
`~` home directory pe le jaata hai; `..` parent directory pe.

## 16. Advanced interview questions

### Q1. `/proc` kya hai aur DevOps mein kaise kaam aata hai?
Virtual filesystem jo kernel live data files ke roop mein dikhata hai (processes `/proc/<pid>`, `/proc/meminfo`, `/proc/cpuinfo`); tools (ps, top, monitoring agents, cAdvisor) yahin se padhte hain.

### Q2. `/var/lib` aur `/tmp` mein data rakhne ka farak?
/var/lib persistent application state (databases, docker data) ke liye; /tmp temporary — reboot/cleanup pe hat sakta hai, aur kai systems pe tmpfs (RAM) hota hai.

### Q3. Container mein WORKDIR aur relative paths kaise interact karte hain?
WORKDIR baad ke RUN/COPY/CMD/ENTRYPOINT ka current directory set karta hai; COPY ka destination "." WORKDIR hai; ENTRYPOINT mein relative dll path WORKDIR se resolve hota hai.

### Q4. Ek disk "mount" karne ka kya matlab hai?
Disk/partition ka filesystem kisi existing directory (mount point) pe attach karna, taaki uski files usi tree mein dikhe; Kubernetes volumes bhi container ke andar paths pe mount hote hain.

## 17. Hands-on assignment

- [ ] WSL mein `~/ems` jaisa structure banao (src, logs, deploy) aur `tree` se dekho
- [ ] `cd` ke saath absolute aur relative dono tareeke se 5 jagah jao
- [ ] `ls -la ~` se apni hidden files (`.bashrc`, `.profile`) dhundho
- [ ] `/etc/os-release`, `/proc/meminfo` ki pehli 5 lines padho (`head -n 5`)
- [ ] `cd -` se do folders ke beech switch karo
- [ ] Windows ka ek folder `/mnt/c/...` se kholo

## 18. Revision notes

- Ek tree, root `/`; drives mount points pe
- FHS: /home, /etc (config), /var/log (logs), /var/lib (data), /tmp, /usr/bin, /proc
- `pwd`, `ls` (-l, -a, -h, -t, -r), `cd`, `tree`
- `.` current, `..` parent, `~` home, `cd -` previous
- Absolute `/...` vs relative
- Case-sensitive paths; `/` separator; spaces ke liye quotes
- Tab completion
- Containers: WORKDIR /app; data volumes pe
