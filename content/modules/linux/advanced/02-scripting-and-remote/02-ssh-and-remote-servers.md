---
slug: ssh-and-remote-servers
title: SSH aur remote servers — keys, config, scp
module: linux
difficulty: advanced
order: 2
estimatedMinutes: 45
prerequisites: [file-permissions-chmod-chown, bash-scripting-for-devops]
projectStep: null
officialDocs:
  - https://www.openssh.com/manual.html
  - https://manpages.ubuntu.com/manpages/noble/man5/ssh_config.5.html
  - https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_overview
  - https://learn.microsoft.com/en-us/azure/virtual-machines/linux/mac-create-ssh-keys
lastVerified: 2026-12-10
---

## 1. What is it?

**SSH (Secure Shell)** encrypted network protocol hai jisse aap remote Linux server pe login karte ho, commands chalate ho, aur files copy karte ho. Default port **22**. OpenSSH sabse common implementation (Linux, macOS, aur Windows mein bhi built-in client).

Authentication:

- **Password** — simple, lekin brute-force risk; production servers pe aksar disabled.
- **Key pair** (recommended) — **private key** aapke paas (`~/.ssh/id_ed25519`, kabhi share nahi), **public key** server ke `~/.ssh/authorized_keys` mein. Ed25519 modern default key type hai.

Tools:

| Tool | Kaam |
| --- | --- |
| `ssh user@host` | Login / remote command |
| `ssh-keygen` | Key pair banana, fingerprint dekhna |
| `ssh-copy-id` | Public key server pe daalna |
| `scp` / `rsync` | Files copy |
| `~/.ssh/config` | Host aliases aur settings |
| `~/.ssh/known_hosts` | Servers ki identity (host keys) yaad rakhna |

## 2. Why do we need it?

- Azure/AWS Linux VMs pe login (Azure module mein VM banate waqt SSH public key dete ho).
- Deploy scripts remote server pe commands chalate hain (`ssh server 'systemctl restart ems-api'`).
- GitHub ke saath SSH (Git module) — same keys concept.
- Jump host / bastion se private network ke servers tak.
- Kubernetes nodes debug (kabhi-kabhi), Ansible SSH pe hi chalta hai.

## 3. What problem does it solve?

1. **Remote access securely** — sab traffic encrypted.
2. **Password leaks / brute force** — key-based auth, password login off.
3. **Man-in-the-middle** — host key verification (`known_hosts`).
4. **Lambe commands type karna** — `~/.ssh/config` aliases.
5. **File transfer** — scp/rsync over SSH.

## 4. Simple Hinglish explanation

Key pair = **taala aur chabi**, lekin ulta set:

- **Public key** = taala. Aap kitne bhi servers pe laga sakte ho (`authorized_keys`), koi dekh le to problem nahi.
- **Private key** = chabi. Sirf aapke laptop pe, `chmod 600`, optional passphrase ke saath. Ye leak = aapki identity leak.

Login pe server challenge deta hai jo sirf private key se solve hota hai — private key network pe kabhi nahi jaati.

**Host key / known_hosts** = server ka ID card. Pehli baar connect pe SSH fingerprint dikhata hai aur `known_hosts` mein save karta hai. Agli baar ID card alag nikla to bada warning ("REMOTE HOST IDENTIFICATION HAS CHANGED") — ya to server rebuild hua, ya koi beech mein hai. Blindly ignore mat karo.

**`~/.ssh/config`** = phone ki contact list: `ssh ems-staging` likho, baaki (IP, port, user, key) config se.

## 5. Normal-life example

```analogy
Normal life                                   → SSH
Taala (kahin bhi lagao)                       → Public key (authorized_keys)
Chabi (sirf aapke paas)                       → Private key (chmod 600)
Society gate pe resident list                 → authorized_keys
Building ka ID card verify karna              → Host key / known_hosts
"ID card alag hai!" alarm                     → REMOTE HOST IDENTIFICATION HAS CHANGED
Phone contacts ("Staging server")             → ~/.ssh/config Host alias
Courier jo locked box le jaaye                → scp / rsync over SSH
```

Farak: asli chabi copy ho sakti hai aur pata nahi chalta; SSH private key ke saath passphrase + ssh-agent + server-side key rotation se risk kam karte hain — aur leak ho to us public key ko har server ke authorized_keys se hata do.

## 6. Software development example

EMS staging server pe deploy (is lesson mein "staging server" = same machine pe port 2222 pe chala `sshd`, user `priya`):

```bash
# 1. key (ek baar)
ssh-keygen -t ed25519 -C "ravi@ems-laptop"
# 2. public key server pe (Azure VM banate waqt bhi de sakte ho)
ssh-copy-id -p 2222 priya@127.0.0.1        # ya manually authorized_keys mein
# 3. alias
cat >> ~/.ssh/config <<'EOF'
Host ems-staging
  HostName 127.0.0.1
  Port 2222
  User priya
  IdentityFile ~/.ssh/id_ed25519
EOF
chmod 600 ~/.ssh/config
# 4. deploy
scp deploy/health-check.sh ems-staging:/home/priya/
ssh ems-staging 'bash ~/health-check.sh http://127.0.0.1:8080'
```

Real server pe step 4 mein publish folder `rsync -az --delete publish/ ems-staging:/opt/ems-api/` aur `ssh ems-staging 'sudo systemctl restart ems-api'`.

**Server hardening** (`/etc/ssh/sshd_config`, phir `sudo systemctl reload ssh`):

```text
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
```

Pehle ek doosre terminal mein key-based login confirm karo, tabhi password login band karo — warna lock out!

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant L as Ravi laptop (private key)
    participant S as ems-staging sshd
    L->>S: TCP connect (port 2222)
    S-->>L: host key (server ID)
    L->>L: known_hosts se verify (pehli baar: save)
    L->>S: "main priya hoon, ye public key hai"
    S->>S: ~priya/.ssh/authorized_keys mein hai?
    S-->>L: challenge
    L-->>S: private key se signature (key network pe nahi jaati)
    S-->>L: login OK → encrypted session (commands, scp)
```

Pehle server apni identity deta hai jo laptop verify karta hai. Phir laptop apni public key batata hai; server authorized_keys check karke challenge bhejta hai jise sirf private key sign kar sakti hai. Verify hone pe encrypted session shuru.

## 8. Step-by-step working process

1. `ssh-keygen -t ed25519 -C "<you>@<device>"` (passphrase recommended; ssh-agent se baar-baar type nahi).
2. Permissions: `~/.ssh` 700, private key 600.
3. Public key server pe: `ssh-copy-id`, cloud console (Azure VM create), ya authorized_keys manually.
4. Pehla connect: fingerprint verify (cloud console / admin se match) → known_hosts.
5. `~/.ssh/config` mein Host alias.
6. Remote commands: `ssh host 'cmd'`; scripts mein `ssh -n` / `-o BatchMode=yes`.
7. Files: `scp file host:/path` ya `rsync -az`.
8. Server: password login off, root login off, keys review.

## 9. Installation and configuration

- **Windows:** OpenSSH client Windows 10/11 mein built-in (`ssh` PowerShell se). WSL mein Ubuntu ka OpenSSH.
- **Ubuntu client:** `sudo apt install openssh-client`; server: `openssh-server`.

ssh-agent (passphrase ek baar):

```bash
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
```

Useful `~/.ssh/config` options:

```text
Host ems-*
  User ems-deploy
  IdentityFile ~/.ssh/id_ed25519
  ServerAliveInterval 30

Host ems-private-db
  HostName 10.0.2.15
  ProxyJump ems-bastion
```

`ProxyJump` = bastion ke through private server tak.

## 10. Practical commands and code

```terminal
$ ssh-keygen -t ed25519 -C "ravi@ems-laptop" -f ~/.ssh/id_ed25519 -N "" -q
$ ls -l ~/.ssh
$ ssh-keygen -lf ~/.ssh/id_ed25519.pub
$ ssh -p 2222 -o StrictHostKeyChecking=accept-new priya@127.0.0.1 'whoami; pwd'
$ ssh -n ems-staging 'uptime -p'
$ scp -q deploy/health-check.sh ems-staging:/home/priya/
$ ssh -n ems-staging 'bash ~/health-check.sh http://127.0.0.1:8080'
$ ssh -n -o BatchMode=yes -p 2222 ravi@127.0.0.1 true; echo "exit code: $?"
```

```code-explain
ssh-keygen -t ed25519 -C "ravi@ems-laptop" -f ~/.ssh/id_ed25519 -N "" -q
1. -t ed25519      → key type (modern, chhoti, fast)
2. -C "..."        → comment: key kiski/kis device ki (authorized_keys mein pehchaan)
3. -f path         → file location
4. -N ""           → khali passphrase (sirf demo/automation; personal keys pe passphrase do)
5. -q              → quiet
```

## 11. Expected output

Is lesson ke liye workspace mein `sshd` port 2222 pe chalaya gaya aur `priya` user ke `authorized_keys` mein Ravi ki public key daali gayi:

```terminal
#! recorded: OpenSSH (Ubuntu 24.04), sshd on 127.0.0.1:2222, 10 Dec 2026
$ ssh-keygen -t ed25519 -C "ravi@ems-laptop" -f ~/.ssh/id_ed25519 -N "" -q
$ ls -l ~/.ssh
total 8
-rw------- 1 ravi ravi 411 Dec 10 21:05 id_ed25519
-rw-r--r-- 1 ravi ravi  97 Dec 10 21:05 id_ed25519.pub
$ ssh-keygen -lf ~/.ssh/id_ed25519.pub
256 SHA256:JSkm0jB18fvD3CbP87yiKVtU2SpFpoxo1jen21FWgfU ravi@ems-laptop (ED25519)
$ ssh -p 2222 -o StrictHostKeyChecking=accept-new priya@127.0.0.1 'whoami; pwd'
Warning: Permanently added '[127.0.0.1]:2222' (ED25519) to the list of known hosts.
priya
/home/priya
```

`~/.ssh/config` alias ke saath:

```terminal
#! recorded: OpenSSH (Ubuntu 24.04), sshd on 127.0.0.1:2222, 10 Dec 2026
$ ssh -n ems-staging 'uptime -p'
up 14 minutes
$ scp -q deploy/health-check.sh ems-staging:/home/priya/
$ ssh -n ems-staging 'ls -l ~/health-check.sh'
-rwxr-xr-x 1 priya priya 624 Dec 10 21:05 /home/priya/health-check.sh
$ ssh -n ems-staging 'bash ~/health-check.sh http://127.0.0.1:8080'
21:05:34 [health] OK: http://127.0.0.1:8080 healthy (attempt 1)
$ ssh -n -o BatchMode=yes -p 2222 ravi@127.0.0.1 true; echo "exit code: $?"
ravi@127.0.0.1: Permission denied (publickey).
exit code: 255
```

Private key `-rw-------` (600) — ssh isse kam strict permissions pe key use karne se mana karta hai. Aakhri command: `ravi` user ke authorized_keys mein key nahi, server pe password login band → "Permission denied (publickey)", exit code 255 (ssh ka connection/auth error code). Aapka fingerprint alag hoga.

## 12. Common errors and solutions

```callout-mistake
Galti (asli, is lesson ko record karte waqt): script ke loop mein `ssh host 'cmd'` ke baad baaki commands chale hi nahi
Kyun: ssh ne script/loop ka stdin (baaki lines) padh liya.
Solution: Scripts/loops mein `ssh -n` (stdin /dev/null) ya `ssh host 'cmd' < /dev/null`.
```

```callout-mistake
Error: "Permission denied (publickey)"
Kyun: Public key server ke us user ke authorized_keys mein nahi, galat user/key, ya server pe ~/.ssh / authorized_keys ke permissions bahut khule.
Solution: `ssh -v` se dekho kaunsi key try hui; server pe `~/.ssh` 700, `authorized_keys` 600, owner sahi.
```

```callout-mistake
Error: "WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!"
Kyun: Server rebuild (naya host key) — ya man-in-the-middle.
Solution: Admin/cloud console se naya fingerprint confirm karo, phir `ssh-keygen -R <host>`; bina verify kiye StrictHostKeyChecking=no mat karo.
```

```callout-mistake
Galti: Private key Git repo / Slack / email mein share
Kyun: Jisko mili wo aap ban ke login kar sakta hai.
Solution: Har insaan/device ki alag key; leak pe us public key ko saare authorized_keys se hatao; CI ke liye alag deploy keys / secrets store.
```

## 13. Industry-level usage

- Cloud VMs: SSH keys VM create time pe; Azure Bastion / just-in-time access se port 22 internet pe band.
- Short-lived SSH certificates (SSH CA) aur SSO-based access badi companies mein.
- Ansible jaise tools SSH pe hi config management karte hain.
- Immutable infrastructure / containers ke saath SSH ki zarurat kam ho rahi hai (deploys pipelines se, debugging `kubectl exec`).

## 14. Best practices

- Ed25519 keys, passphrase + ssh-agent.
- `~/.ssh` 700, private keys 600.
- Har device ki alag key; comment mein device naam.
- Server: PasswordAuthentication no, PermitRootLogin no.
- Host key changes verify karo; known_hosts ignore mat karo.
- Scripts mein `-n`, `BatchMode=yes`, timeouts.
- Port 22 public internet pe na kholo — bastion / VPN / JIT.

## 15. Beginner interview questions

### Q1. SSH kya hai?
Remote machine pe secure (encrypted) login, commands aur file transfer ka protocol; default port 22.

### Q2. Public aur private key mein farak?
Public key servers pe (authorized_keys) — share kar sakte ho; private key sirf aapke paas, kabhi share nahi.

### Q3. SSH key kaise banate hain?
`ssh-keygen -t ed25519 -C "comment"`.

### Q4. Remote server pe file kaise copy karte hain?
`scp file user@host:/path` ya `rsync -az src/ user@host:/path/`.

## 16. Advanced interview questions

### Q1. Key-based auth mein private key network pe kyun nahi jaati?
Server challenge (session data) bhejta hai; client private key se signature banata hai; server public key se verify karta hai — sirf signature jaata hai.

### Q2. known_hosts aur authorized_keys mein farak?
known_hosts client pe: servers ki host keys (server ki identity verify). authorized_keys server pe: kaunsi user public keys us account mein login kar sakti hain.

### Q3. Private network ke DB server tak kaise pahunchoge?
Bastion/jump host: `ssh -J bastion db-server` ya config mein ProxyJump; port forwarding: `ssh -L 1433:db-server:1433 bastion` se local port pe tunnel; ya cloud bastion service.

### Q4. CI/CD pipeline ko server pe deploy ke liye SSH access kaise doge?
Dedicated deploy key (sirf deploy user, limited sudo), private key pipeline secret mein, host key pre-pinned (known_hosts secret), command restrictions (authorized_keys options), rotation; better: pull-based deploys ya managed services jahan SSH na chahiye.

## 17. Hands-on assignment

- [ ] WSL mein Ed25519 key passphrase ke saath banao aur ssh-agent mein add karo
- [ ] `ls -l ~/.ssh` se permissions verify karo (700 / 600)
- [ ] Ek Linux VM (Azure free credit / local VM) ya WSL mein `openssh-server` pe key-based login setup karo
- [ ] `~/.ssh/config` mein Host alias banao aur `scp` se ek file bhejo
- [ ] Ek loop script likho jo 3 servers (ya ek hi, 3 baar) pe `ssh -n host uptime` chalaye — `-n` ke bina farak dekho
- [ ] `sshd_config` mein PasswordAuthentication no karne ka safe procedure (doosra session khula rakh ke) likho

## 18. Revision notes

- SSH = encrypted remote shell (port 22); OpenSSH
- Keys: `ssh-keygen -t ed25519 -C ...`; private 600, `~/.ssh` 700
- Public key → server `~/.ssh/authorized_keys` (`ssh-copy-id`)
- known_hosts = server identity; "identification changed" ko verify karo
- `~/.ssh/config`: Host, HostName, Port, User, IdentityFile, ProxyJump
- `scp`, `rsync -az`; remote command `ssh host 'cmd'`
- Scripts: `ssh -n`, `-o BatchMode=yes`; exit code 255 = ssh error
- Server: password + root login off; bastion/JIT
