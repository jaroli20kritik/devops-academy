---
slug: users-groups-and-sudo
title: Users, groups aur sudo
module: linux
difficulty: beginner
order: 1
estimatedMinutes: 35
prerequisites: [working-with-files]
projectStep: null
officialDocs:
  - https://manpages.ubuntu.com/manpages/noble/man8/useradd.8.html
  - https://manpages.ubuntu.com/manpages/noble/man8/usermod.8.html
  - https://manpages.ubuntu.com/manpages/noble/man8/sudo.8.html
  - https://documentation.ubuntu.com/server/how-to/security/user-management/
lastVerified: 2026-12-10
---

## 1. What is it?

Linux **multi-user** system hai. Har process aur har file kisi **user** ki hoti hai, aur users **groups** mein hote hain.

- **User** — naam + **UID** (number). `root` ka UID `0` hai: system ka super-admin, koi permission check nahi.
- **Group** — users ka set + **GID**. Permissions group ko di ja sakti hain (jaise `emsdev` team).
- **System users** — insaan nahi, services ke liye (jaise `www-data`, `nobody`; .NET container images ka `app` user).
- **sudo** — normal user ko ek command root ki taqat se chalane deta hai (agar allowed ho), aur log bhi rakhta hai.

Files: `/etc/passwd` (users list), `/etc/group` (groups), `/etc/shadow` (password hashes — sirf root padh sakta hai), `/etc/sudoers` + `/etc/sudoers.d/` (sudo rules).

## 2. Why do we need it?

- **Security:** app ko root se chalana = app hack hui to attacker ko poora server/container. Isliye .NET 8+ images non-root `app` user deti hain aur Dockerfile mein `USER $APP_UID` likhte hain (Docker module).
- **Team access:** servers pe har engineer ka apna account — kisne kya kiya, logs mein trace.
- **Kubernetes:** `securityContext.runAsNonRoot: true` aur `runAsUser` — Linux users ki samajh chahiye.
- **Volume permission errors:** container user (UID 1654 jaisa) aur host folder ka owner match na ho to "Permission denied".

## 3. What problem does it solve?

1. **Sab ek admin account se** → individual accounts, accountability.
2. **Har kaam root se** → least privilege; zarurat pe `sudo`.
3. **Team ko shared folder** → group + group permissions.
4. **Services isolation** → har service apne system user se.

## 4. Simple Hinglish explanation

Office building:

- **User** = employee ka ID card (naam + employee number = UID).
- **Group** = department (HR, IT) — department ko kamron ki chabi milti hai.
- **root** = building ka owner — har darwaza khul jaata hai. Owner ka card roz use karna khatarnak (kho gaya to sab gaya).
- **sudo** = "manager approval slip" — normal employee ek specific kaam ke liye owner-level access maangta hai, aur register mein entry hoti hai.

`id` command batata hai aap kaun ho: UID, primary group (GID), aur saare groups.

Groups mein add karne ke baad **naya login / naya shell** chahiye tab groups update hote hain (ya `newgrp emsdev`).

Ubuntu pe pehla user (WSL setup wala) `sudo` group mein hota hai, isliye `sudo` chala sakta hai. Containers mein aksar `sudo` installed hi nahi hota — wahan root ya specific user hi hota hai.

## 5. Normal-life example

```analogy
Office (normal life)                       → Linux users
Employee ID card + number                  → User + UID
Department                                 → Group + GID
Building owner (har darwaza)               → root (UID 0)
Manager approval slip + register entry     → sudo (+ auth log)
Department ko meeting room ki chabi        → Group permissions
Security guard ka apna card (insaan nahi)  → System user (www-data, app)
```

Farak: office card kho jaaye to naya ban jaata hai; root access leak = poora system compromise. Isliye root login aur roz ka root use avoid.

## 6. Software development example

EMS server (VM) setup:

```bash
# team group
sudo groupadd emsdev
# naye developer ka account, emsdev group ke saath
sudo useradd -m -s /bin/bash -G emsdev priya
sudo passwd priya
# existing user ko group mein add (-a zaroori!)
sudo usermod -aG emsdev ravi
# service user (login nahi kar sakta)
sudo useradd --system --no-create-home --shell /usr/sbin/nologin emsapi
```

`emsapi` user se EMS API service chalegi (systemd lesson). Container mein same idea Dockerfile se:

```dockerfile
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY ./publish/ .
USER $APP_UID     # image ka non-root "app" user
ENTRYPOINT ["dotnet", "Ems.Api.dll"]
```

## 7. Architecture diagram

```mermaid
flowchart TB
    ROOT["root (UID 0)<br/>sab kuch"]
    subgraph G1["group: emsdev"]
        RAVI["ravi (UID 1000)"]
        PRIYA["priya (UID 1001)"]
    end
    SVC["emsapi (system user)<br/>shell: nologin"]
    RAVI -- "sudo <command>" --> ROOT
    G1 -- "group rw" --> DIR["/srv/ems (owner ravi, group emsdev)"]
    SVC -- "runs" --> APP["EMS API process"]
    SUD["/etc/sudoers.d/"] -. "kaun sudo kar sakta hai" .-> RAVI
```

Ravi aur Priya `emsdev` group mein hain, isliye `/srv/ems` mein dono kaam kar sakte hain. Ravi `sudo` se root-level command chala sakta hai (sudoers rule ke hisaab se). API ek alag system user se chalti hai jo login nahi kar sakta.

## 8. Step-by-step working process

1. `id` / `whoami` — main kaun hoon.
2. Group banao: `sudo groupadd emsdev`.
3. User banao: `sudo useradd -m -s /bin/bash -G emsdev priya` → `sudo passwd priya`.
4. Existing user add: `sudo usermod -aG emsdev ravi` (`-a` bhoole to baaki groups hat jaate hain!).
5. Verify: `id priya`, `getent group emsdev`.
6. Ravi naya shell khole (ya `newgrp emsdev`) tab naya group active.
7. User hatana: `sudo userdel -r priya` (`-r` home bhi hatata hai — dhyan se).

## 9. Installation and configuration

Ubuntu pe `adduser` (interactive, friendly) aur `useradd` (low-level, scripts ke liye) dono milte hain.

sudo rules ko **`visudo`** se edit karo (syntax check karta hai; galat sudoers file = koi sudo nahi chala payega):

```bash
sudo visudo -f /etc/sudoers.d/emsdev
```

Example rule (emsdev group sirf EMS service restart kar sake):

```text
%emsdev ALL=(root) /usr/bin/systemctl restart ems-api, /usr/bin/systemctl status ems-api
```

Kaun kya sudo kar sakta hai: `sudo -l`. sudo usage Ubuntu pe auth log / journal mein record hoti hai.

## 10. Practical commands and code

```terminal
$ id
$ groups
$ sudo whoami
$ cat /etc/shadow
$ sudo groupadd emsdev
$ sudo useradd -m -s /bin/bash -G emsdev priya
$ sudo usermod -aG emsdev ravi
$ id priya
$ getent group emsdev
$ grep -E '^(ravi|priya):' /etc/passwd
```

```code-explain
sudo useradd -m -s /bin/bash -G emsdev priya
1. sudo       → root ki taqat se chalao
2. useradd    → naya user banao
3. -m         → home folder (/home/priya) banao
4. -s /bin/bash → login shell
5. -G emsdev  → supplementary group(s)
6. priya      → username
```

`/etc/passwd` ka format: `name:x:UID:GID:comment:home:shell` (`x` = password `/etc/shadow` mein).

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ id
uid=30033(ravi) gid=30033(ravi) groups=30033(ravi)
$ sudo whoami
root
$ cat /etc/shadow
cat: /etc/shadow: Permission denied
$ sudo groupadd emsdev
$ sudo useradd -m -s /bin/bash -G emsdev priya
$ sudo usermod -aG emsdev ravi
$ id priya
uid=30034(priya) gid=30035(priya) groups=30035(priya),30034(emsdev)
$ getent group emsdev
emsdev:x:30034:priya,ravi
$ grep -E '^(ravi|priya):' /etc/passwd
ravi:x:30033:30033::/home/ravi:/bin/bash
priya:x:30034:30035::/home/priya:/bin/bash
```

Is workspace mein UIDs 30000+ hain; normal Ubuntu / WSL pe pehla user aam taur pe UID **1000** hota hai. Dhyan do: `usermod` ke baad bhi ravi ke current shell ka `id` purana dikhayega jab tak naya login na ho. `sudo whoami` = `root`, matlab command root ke roop mein chali.

## 12. Common errors and solutions

```callout-mistake
Galti: `usermod -G docker ravi` (bina -a)
Kyun: -G list ko replace karta hai; ravi ke baaki groups (sudo bhi!) hat jaate hain.
Solution: Hamesha `usermod -aG group user`.
```

```callout-mistake
Error: "ravi is not in the sudoers file. This incident will be reported."
Kyun: User sudo group / sudoers rule mein nahi.
Solution: Admin se `sudo usermod -aG sudo ravi`; WSL mein `wsl -u root` se fix.
```

```callout-mistake
Problem: Group mein add kiya phir bhi "Permission denied"
Kyun: Current session mein purane groups; naya group login pe load hota hai.
Solution: Logout/login, `newgrp emsdev`, ya WSL mein `wsl --shutdown`.
```

```callout-mistake
Galti: Container app root se chalana "kyunki permission errors aa rahe the"
Kyun: Asli problem folder ownership thi; root se security hole.
Solution: Folder/volume ka owner app user ko do (`chown`), ya Kubernetes `fsGroup`; `USER $APP_UID` rakho.
```

## 13. Industry-level usage

- Servers pe direct root SSH login disabled; individual accounts + sudo.
- Central identity (LDAP / Entra ID / SSO) se Linux login enterprises mein.
- Containers non-root; Kubernetes Pod Security Standards ("restricted") root containers block karte hain.
- sudo rules minimal (specific commands), aur audit logs SIEM mein.

## 14. Best practices

- Roz ka kaam normal user se; `sudo` sirf zarurat pe.
- `usermod -aG` (a ke saath).
- sudoers sirf `visudo` se, `/etc/sudoers.d/` mein alag files.
- Service ke liye `--system` user, shell `nologin`.
- Containers mein `USER` non-root.
- Unused accounts hatao/lock karo (`usermod -L`).

## 15. Beginner interview questions

### Q1. root user kya hai?
UID 0 wala superuser jiske liye permission checks lagbhag nahi hote; system ka full control.

### Q2. sudo kya karta hai?
Allowed user ko ek command doosre user (default root) ke roop mein chalane deta hai, aur usage log karta hai.

### Q3. Apni identity aur groups kaise dekhte hain?
`id` (UID, GID, groups) ya `whoami` / `groups`.

### Q4. User ko group mein kaise add karte hain?
`sudo usermod -aG <group> <user>`.

## 16. Advanced interview questions

### Q1. Container ko root se chalana risky kyun hai, aur .NET images ise kaise handle karti hain?
Container escape / app compromise pe attacker root privileges paata hai (host volumes, kernel attack surface). .NET 8+ images non-root `app` user (UID 1654) ship karti hain; `USER $APP_UID` se switch; port 8080 default isliye ki non-root 1024 se neeche ports bind nahi karta (by default).

### Q2. `/etc/passwd` aur `/etc/shadow` alag kyun hain?
passwd sab padh sakte hain (UID → naam mapping ke liye zaroori); password hashes shadow mein sirf root-readable — offline cracking se bachav.

### Q3. Volume mount pe container mein "Permission denied" — debug kaise?
Container mein `id` (UID/GID), host/volume pe `ls -ln` (numeric owner); mismatch fix: chown to container UID, Kubernetes `securityContext.fsGroup`, ya image user align. Root se chalana fix nahi.

### Q4. sudo aur su mein farak?
su doosre user ka poora shell (us user ka password chahiye; root ke liye root password); sudo apne password se specific commands, fine-grained rules aur per-command logging — shared root password ki zarurat nahi.

## 17. Hands-on assignment

- [ ] WSL mein `id`, `groups`, `sudo -l` chalao aur output samjho
- [ ] `emsdev` group aur `priya` user banao; `getent group emsdev` se verify
- [ ] Ravi (apne user) ko `emsdev` mein `-aG` se add karo, naya shell khol ke `id` dekho
- [ ] `/etc/passwd` mein apni line dhundho aur har field likho
- [ ] `visudo -f /etc/sudoers.d/emsdev` se ek limited rule likho (sirf ek command)
- [ ] `emsapi` system user (`nologin`) banao aur `su - emsapi` try karke dekho kya hota hai

## 18. Revision notes

- Har file/process ka owner user; users groups mein
- root = UID 0; roz use nahi
- `id`, `whoami`, `groups`, `getent group`
- `useradd -m -s /bin/bash -G grp user`, `passwd`, `usermod -aG` (a zaroori), `userdel -r`
- Files: /etc/passwd, /etc/group, /etc/shadow (root only), /etc/sudoers.d/
- sudo rules: `visudo`; `sudo -l`
- System users: `--system`, shell nologin
- Containers: non-root (`USER $APP_UID`), Kubernetes runAsNonRoot
