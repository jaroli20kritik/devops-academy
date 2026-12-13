---
slug: file-permissions-chmod-chown
title: File permissions — rwx, chmod, chown, umask
module: linux
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [users-groups-and-sudo]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/coreutils/manual/html_node/File-permissions.html
  - https://manpages.ubuntu.com/manpages/noble/man1/chmod.1.html
  - https://manpages.ubuntu.com/manpages/noble/man1/chown.1.html
  - https://kubernetes.io/docs/tasks/configure-pod-container/security-context/
lastVerified: 2026-12-10
---

## 1. What is it?

Har file/folder ke teen **permission sets** hote hain:

| Kiske liye | Symbol |
| --- | --- |
| **u**ser (owner) | pehle 3 characters |
| **g**roup | beech ke 3 |
| **o**thers (baaki sab) | aakhri 3 |

Har set mein teen permissions:

| Permission | File pe matlab | Folder pe matlab |
| --- | --- | --- |
| `r` (read, 4) | Content padhna | Andar ki list dekhna (`ls`) |
| `w` (write, 2) | Content badalna | Andar files banana/delete/rename |
| `x` (execute, 1) | Program/script chalana | Folder mein jaana (`cd`) / files access |

`ls -l` mein `-rwxrwxr-x` = file (`-`), owner `rwx`, group `rwx`, others `r-x`. Number form (octal): r=4, w=2, x=1 jodo → `rwx`=7, `r-x`=5, `rw-`=6 → `775`.

Commands: `chmod` (permissions badlo), `chown` (owner/group badlo), `umask` (nayi files ke default permissions), `stat` (detail).

## 2. Why do we need it?

DevOps mein roz ke errors:

- `./deploy.sh: Permission denied` — script pe execute permission nahi (Git/Windows se aayi script).
- Container: "Permission denied" `/app/logs` mein likhte waqt — non-root app user ka folder pe write nahi.
- SSH: `UNPROTECTED PRIVATE KEY FILE!` — private key ke permissions bahut khule (`chmod 600` chahiye).
- Secrets file (`.env`) sab ke liye readable — security issue.

## 3. What problem does it solve?

1. **Kaun kya kar sakta hai** — owner/group/others level pe control.
2. **Secrets protect** — `600` (sirf owner).
3. **Team shared folders** — group write + setgid.
4. **Scripts executable** — `chmod +x`.
5. **Least privilege containers** — app user ko sirf zaroori folders pe write.

## 4. Simple Hinglish explanation

Ghar ke kamre ke darwaze pe teen tarah ke logon ke liye rules:

- **Owner** (ghar ka maalik), **group** (family), **others** (mehmaan).
- **r** = andar jhaank sakte ho, **w** = saman badal sakte ho, **x** = andar ja sakte ho / machine chala sakte ho.

Common numbers yaad rakho:

| Number | Symbolic | Use |
| --- | --- | --- |
| `644` | `rw-r--r--` | Normal files (config, code) |
| `600` | `rw-------` | Secrets, SSH private keys |
| `755` | `rwxr-xr-x` | Scripts, programs, normal folders |
| `700` | `rwx------` | Private folders (`~/.ssh`) |
| `775` / `2775` | `rwxrwxr-x` / `rwxrwsr-x` | Team shared folders |
| `777` | `rwxrwxrwx` | **Almost kabhi nahi** — sab kuch sab ke liye |

**Symbolic chmod:** `chmod u+x file` (owner ko execute do), `chmod go-w file` (group, others se write hatao), `chmod a+r file` (sab ko read).

**umask** — nayi files se kaunse bits *hatane* hain. `umask 0022` → files `644`, folders `755`. `0002` → files `664`, folders `775` (group write — Ubuntu pe user-private-group setup mein common).

**setgid on folder** (`2775`, `s` group position mein) — folder ke andar nayi files ka group folder ka group ho jaata hai (team folders ke liye useful).

## 5. Normal-life example

```analogy
Ghar (normal life)                          → Linux permissions
Maalik / family / mehmaan                   → user / group / others
Jhaankna / saman badalna / andar jaana      → r / w / x
Locker sirf maalik ke liye                  → chmod 600 (.env, SSH key)
Sabke liye khula darwaza                    → chmod 777 (avoid!)
Ghar maalik badalna                         → chown
Naya kamra banate hi default lock setting   → umask
Family room mein jo bhi rakho, family ka    → setgid folder (2775)
```

Farak: ghar mein mehmaan ko "x" (andar aana) diye bina "r" (jhaankna) dena ajeeb hai; Linux folder pe `r` bina `x` ke — naam dikhte hain lekin files khol nahi sakte. Folder ke liye `x` hi entry pass hai.

## 6. Software development example

**EMS deploy script:**

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

Git mein executable bit bhi track hota hai. Windows pe bani script ko executable mark karna:

```bash
git update-index --chmod=+x deploy/deploy.sh
git commit -m "chore: make deploy script executable"
```

**Secrets:**

```bash
chmod 600 .env
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519
```

**Shared team folder (server pe):**

```bash
sudo mkdir -p /srv/ems
sudo chown ravi:emsdev /srv/ems
sudo chmod 2775 /srv/ems
```

**Container logs folder (Dockerfile):** non-root `app` user ko write chahiye:

```dockerfile
RUN mkdir -p /app/logs && chown $APP_UID /app/logs
USER $APP_UID
```

Kubernetes mein volume pe group ownership: `securityContext: { runAsNonRoot: true, fsGroup: 1654 }`.

## 7. Architecture diagram

```mermaid
flowchart LR
    LS["ls -l output:<br/>-rwxr-x--- 1 ravi emsdev deploy.sh"] --> T["- = file"]
    LS --> U["rwx = owner ravi:<br/>read, write, execute"]
    LS --> G["r-x = group emsdev:<br/>read, execute"]
    LS --> O["--- = others:<br/>kuch nahi"]
    U --> N["Octal: 7 5 0 → chmod 750"]
    G --> N
    O --> N
```

`ls -l` ke 10 characters: pehla type, phir owner, group, others ke 3-3 bits. Har set ko 4+2+1 se jod ke octal number banta hai — yahan 750.

## 8. Step-by-step working process

Permission denied debug karne ka checklist:

1. `id` — main kaun hoon, kaunse groups.
2. `ls -l file` (folder ke liye `ls -ld folder`) — owner, group, bits.
3. Main owner hoon? → owner bits. Group member? → group bits. Warna → others bits.
4. Folder chain check: path ke **har** parent folder pe `x` chahiye (`namei -l /path/to/file` poori chain dikhata hai).
5. Fix ka sahi tareeka choose karo: owner badlo (`chown`), group do (`chgrp`/group membership), ya specific bit (`chmod g+w`).
6. **777 nahi.**

## 9. Installation and configuration

Sab coreutils mein. Default permissions `umask` se — `~/.bashrc` / `~/.profile` mein set kar sakte ho:

```bash
umask 022
```

Recursive changes dhyan se:

```bash
sudo chown -R ravi:emsdev /srv/ems
find /srv/ems -type d -exec chmod 2775 {} +
find /srv/ems -type f -exec chmod 664 {} +
```

(`chmod -R 775` files ko bhi executable bana deta hai — isliye files aur folders alag.)

WSL note: `/mnt/c` (Windows drive) pe Linux permissions by default theek se apply nahi hote (metadata mount option ke bina) — scripts aur keys Linux filesystem mein rakho.

## 10. Practical commands and code

```terminal
$ ls -l deploy/deploy.sh
$ chmod +x deploy/deploy.sh
$ ls -l deploy/deploy.sh
$ ./deploy/deploy.sh
$ chmod 600 .env
$ stat -c '%A %a %U:%G %n' .env deploy/deploy.sh
$ umask
$ sudo chown ravi:emsdev /srv/ems
$ sudo chmod 2775 /srv/ems
$ ls -ld /srv/ems
```

```code-explain
sudo chmod 2775 /srv/ems
1. chmod → permissions badlo
2. 2     → special bit: setgid (folder mein nayi files folder ka group lengi)
3. 7     → owner: rwx
4. 7     → group: rwx
5. 5     → others: r-x
```

`stat -c '%A %a %U:%G %n'` = symbolic, octal, owner:group, naam — ek line mein.

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ ls -l deploy/deploy.sh
-rw-rw-r-- 1 ravi ravi 36 Dec 10 20:55 deploy/deploy.sh
$ chmod +x deploy/deploy.sh
$ ls -l deploy/deploy.sh
-rwxrwxr-x 1 ravi ravi 36 Dec 10 20:55 deploy/deploy.sh
$ ./deploy/deploy.sh
Deploying EMS...
$ chmod 600 .env
$ ls -l .env
-rw------- 1 ravi ravi 54 Dec 10 20:55 .env
$ stat -c '%A %a %U:%G %n' .env deploy/deploy.sh
-rw------- 600 ravi:ravi .env
-rwxrwxr-x 775 ravi:ravi deploy/deploy.sh
$ umask
0002
$ sudo chown ravi:emsdev /srv/ems
$ sudo chmod 2775 /srv/ems
$ ls -ld /srv/ems
drwxrwsr-x 2 ravi emsdev 4096 Dec 10 20:55 /srv/ems
$ sudo -u priya cat /home/ravi/ems/.env
cat: /home/ravi/ems/.env: Permission denied
```

`chmod +x` se pehle script chalane pe normal terminal mein ye error aata hai:

```terminal
$ ./deploy/deploy.sh
bash: ./deploy/deploy.sh: Permission denied
```

Dhyan do: `/srv/ems` ke group bits mein `s` (setgid). Priya `emsdev` group mein hai, phir bhi `.env` nahi padh paayi — kyunki file `600` hai (sirf owner).

## 12. Common errors and solutions

```callout-mistake
Galti: "Permission denied" aaya to `chmod -R 777`
Kyun: Jaldi fix; har user/process sab badal sakta hai — security hole.
Solution: Sahi owner/group (`chown`), minimum bits (`g+w`, `u+x`).
```

```callout-mistake
Error: "WARNING: UNPROTECTED PRIVATE KEY FILE!" (ssh)
Kyun: Private key doosron ke liye readable.
Solution: `chmod 600 ~/.ssh/id_ed25519`, `chmod 700 ~/.ssh`.
```

```callout-mistake
Problem: CI mein "./build.sh: Permission denied" lekin local pe chalta hai
Kyun: Script Windows pe bani, Git mein executable bit nahi.
Solution: `git update-index --chmod=+x build.sh` + commit; ya pipeline mein `bash build.sh`.
```

```callout-mistake
Problem: Folder pe r hai phir bhi files nahi khulti
Kyun: Folder pe x nahi (traverse permission).
Solution: Folder pe x do (`chmod o+x dir` / `g+x`) — ya path ka koi parent folder block kar raha; `namei -l` se check.
```

## 13. Industry-level usage

- Containers: app files root-owned + read-only, sirf specific folders writable (logs/temp) app user ke liye; read-only root filesystem (Kubernetes `readOnlyRootFilesystem: true`).
- Secrets mounted files Kubernetes mein specific `defaultMode` (jaise 0400).
- CIS benchmarks / security scanners world-writable files flag karte hain.
- Config management (Ansible) har file ka owner/mode declare karta hai.

## 14. Best practices

- Files 644, scripts/folders 755, secrets 600, private dirs 700.
- 777 kabhi nahi (rare `/tmp` jaise sticky-bit cases alag).
- Ownership pehle theek karo, bits baad mein.
- Recursive changes mein files/folders alag (`find -type f/-type d`).
- Executable bit Git mein commit karo.
- Containers non-root + minimum writable paths.

## 15. Beginner interview questions

### Q1. `-rw-r--r--` ka matlab?
Regular file; owner read+write, group read, others read (644).

### Q2. Script ko executable kaise banate hain?
`chmod +x script.sh` (ya `chmod 755`).

### Q3. `chown ravi:emsdev file` kya karta hai?
File ka owner ravi aur group emsdev set karta hai.

### Q4. Secret file ke liye kaunsa permission?
600 — sirf owner read/write.

## 16. Advanced interview questions

### Q1. Folder pe r, w, x ka exact matlab?
r: entries list; w: entries create/delete/rename (x ke saath); x: traverse/entries access. w + x ho to aap folder ki kisi bhi file ko delete kar sakte ho chahe file aapki na ho (sticky bit ke bina).

### Q2. Sticky bit, setuid, setgid kya hain?
Sticky (1, `t`, jaise /tmp 1777): folder mein sirf file owner apni file delete kar sake. setuid (4) executable owner ke privileges se chale (jaise passwd). setgid (2): file pe group privileges, folder pe nayi files folder ka group inherit karein.

### Q3. umask 027 ke saath nayi file aur folder ke permissions?
Files default 666 − 027 → 640; folders 777 − 027 → 750 (bits mask hote hain, subtraction jaisa dikhta hai).

### Q4. Kubernetes mein non-root container ko volume pe write chahiye — options?
securityContext.fsGroup (volume ka group set + group write), init container se chown (root ke saath, sirf setup), image mein folder ownership, ya volume type ke supported permission options.

## 17. Hands-on assignment

- [ ] Ek `deploy.sh` banao, bina +x chala ke error dekho, phir `chmod +x` karke chalao
- [ ] `.env` ko 600 karo aur doosre user (priya) se padh ke dekho
- [ ] `/srv/ems` shared folder 2775 ke saath banao; priya se andar file banao aur `ls -l` mein group dekho
- [ ] `umask 027` set karke nayi file/folder banao, permissions predict karo phir check
- [ ] `namei -l ~/ems/.env` se path ke har level ke permissions dekho
- [ ] Ek script ka executable bit Git mein `git update-index --chmod=+x` se commit karo

## 18. Revision notes

- `-rwxr-x---`: type + owner/group/others ke rwx
- r=4, w=2, x=1; 644 files, 755 scripts/dirs, 600 secrets, 700 private dirs
- `chmod u+x`, `chmod 640`, `chown user:group`, `chgrp`
- Folder pe x = andar jaane/access ki permission
- umask: nayi files ke default (0022 → 644/755, 0002 → 664/775)
- setgid folder (2775) → group inherit; sticky (/tmp)
- 777 avoid; ownership fix karo
- Git executable bit: `git update-index --chmod=+x`
