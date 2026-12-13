---
slug: systemd-services-and-logs
title: systemd services aur journalctl — EMS API ko Linux service banana
module: linux
difficulty: advanced
order: 1
estimatedMinutes: 50
prerequisites: [processes-and-signals, users-groups-and-sudo, environment-variables-and-shell-config]
projectStep: null
officialDocs:
  - https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html
  - https://www.freedesktop.org/software/systemd/man/latest/journalctl.html
  - https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/linux-nginx
  - https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html
lastVerified: 2026-12-10
---

## 1. What is it?

**systemd** zyada tar modern Linux distros (Ubuntu, Debian, RHEL) ka **init system** aur service manager hai — boot pe PID 1 ban ke saari services start karta hai, crash pe restart karta hai, aur logs collect karta hai.

- **Unit file** — service ki definition (`/etc/systemd/system/ems-api.service`): kya chalana hai, kis user se, kab restart.
- **`systemctl`** — services start/stop/restart/enable/status.
- **`journalctl`** — systemd journal se logs padhna.
- **Timers** — cron ka systemd alternative (`.timer` units).

Microsoft docs ASP.NET Core ko Linux pe (bina containers ke) systemd service + Nginx reverse proxy ke roop mein host karne ka tareeka dete hain.

**Note:** Containers ke andar aam taur pe systemd nahi chalta (ek container = ek process). systemd VMs/bare-metal servers pe services ke liye hai, aur Kubernetes nodes pe kubelet/containerd khud systemd services hote hain. WSL mein systemd `/etc/wsl.conf` se on hota hai (naye Ubuntu WSL installs mein aksar default on).

## 2. Why do we need it?

`nohup dotnet Ems.Api.dll &` production ke liye theek nahi:

- Server reboot → app band, koi start nahi karega.
- Crash → koi restart nahi.
- Logs kahan? Rotation?
- Kis user se chal rahi? Root se?

systemd ye sab declaratively deta hai: boot pe start, crash pe restart, non-root user, environment, security sandboxing, central logs. Kubernetes nodes debug karte waqt (`systemctl status kubelet`, `journalctl -u containerd`) bhi yahi skills.

## 3. What problem does it solve?

1. **Auto-start on boot** → `systemctl enable`.
2. **Crash recovery** → `Restart=on-failure`.
3. **Least privilege** → `User=emsapi`, sandboxing options.
4. **Logs** → journal (stdout/stderr automatically capture), `journalctl -u`.
5. **Graceful stop** → SIGTERM + `TimeoutStopSec` (processes lesson).
6. **Config separation** → `Environment=` / `EnvironmentFile=`.

## 4. Simple Hinglish explanation

systemd = **building ka facility manager**:

- Unit file = har machine (service) ka **instruction card**: "ye machine kaun chalayega (User), kahan rakhi hai (WorkingDirectory), kaise chalu karni hai (ExecStart), band ho jaaye to 5 sec baad dobara chalu karo (Restart)".
- `enable` = "building khulte hi (boot) ye machine chalu karna".
- `start` / `stop` / `restart` = abhi ke abhi.
- `status` = machine ka current haal + aakhri log lines.
- journal = facility manager ka logbook — har machine ki entries, time ke saath.

Common `systemctl` commands:

| Command | Kaam |
| --- | --- |
| `systemctl status ems-api` | State + last logs |
| `systemctl start/stop/restart ems-api` | Abhi start/stop/restart |
| `systemctl enable --now ems-api` | Boot pe start + abhi start |
| `systemctl daemon-reload` | Unit file badalne ke baad reload |
| `systemctl list-units --type=service --state=failed` | Failed services |

`journalctl` options: `-u <unit>` (service), `-f` (follow), `--since "10 min ago"`, `-p err` (sirf errors), `-n 50`, `-o json`.

## 5. Normal-life example

```analogy
Building facility (normal life)                  → systemd
Facility manager                                 → systemd (PID 1)
Machine ka instruction card                      → Unit file (.service)
"Building khulte hi chalu karo"                  → systemctl enable
Machine band ho jaaye to dobara chalu            → Restart=on-failure
Machine operator (owner nahi)                    → User=emsapi
Logbook                                          → journal (journalctl)
Card badla to manager ko batao                   → systemctl daemon-reload
```

Farak: facility manager ko card badalne ka khud pata chal jaata; systemd ko unit file badalne ke baad `daemon-reload` batana padta hai — warna purani config se hi chalega.

## 6. Software development example

EMS API ko VM pe service (publish output `/opt/ems-api` mein):

`/etc/systemd/system/ems-api.service`:

```ini
[Unit]
Description=EMS API (ASP.NET Core)
After=network-online.target
Wants=network-online.target

[Service]
Type=exec
User=emsapi
Group=emsapi
WorkingDirectory=/opt/ems-api
ExecStart=/usr/bin/dotnet /opt/ems-api/Ems.Api.dll
Environment=ASPNETCORE_ENVIRONMENT=Production
Environment=ASPNETCORE_URLS=http://0.0.0.0:8080
EnvironmentFile=-/etc/ems-api/ems-api.env
Restart=on-failure
RestartSec=5
KillSignal=SIGTERM
TimeoutStopSec=30
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/log/ems-api

[Install]
WantedBy=multi-user.target
```

- `EnvironmentFile=-...` — secrets wali env file (`chmod 600`, root/emsapi only); `-` = file na ho to error nahi.
- `ProtectSystem=strict` — poora filesystem read-only, sirf `ReadWritePaths` writable (sandboxing).
- Production mein aage Nginx (reverse proxy, TLS) — Microsoft docs ka "Host ASP.NET Core on Linux with Nginx" guide.

Deploy steps:

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin emsapi
sudo mkdir -p /opt/ems-api /var/log/ems-api /etc/ems-api
sudo cp -r ./publish/. /opt/ems-api/
sudo chown -R root:root /opt/ems-api && sudo chown emsapi:emsapi /var/log/ems-api
sudo cp ems-api.service /etc/systemd/system/
sudo systemd-analyze verify /etc/systemd/system/ems-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now ems-api
systemctl status ems-api
```

## 7. Architecture diagram

```mermaid
flowchart TB
    BOOT["Boot"] --> SD["systemd (PID 1)"]
    SD -->|"multi-user.target wants"| SVC["ems-api.service"]
    SVC -->|"User=emsapi<br/>ExecStart"| APP["dotnet Ems.Api.dll :8080"]
    APP -->|"stdout/stderr"| J[("systemd journal")]
    J --> JC["journalctl -u ems-api"]
    APP -->|"crash (exit != 0)"| SD
    SD -->|"Restart=on-failure, 5s"| APP
    NG["Nginx :443 (TLS)"] -->|"proxy_pass"| APP
```

Boot pe systemd service start karta hai (enable kiya ho to). App ka stdout/stderr journal mein jaata hai. Crash pe systemd 5 second baad restart karta hai. Users Nginx (TLS) ke through app tak pahunchte hain.

## 8. Step-by-step working process

1. System user aur folders banao (owner/permissions sahi).
2. App publish (`dotnet publish -c Release`) karke `/opt/ems-api` mein copy.
3. Unit file likho → **`systemd-analyze verify`** se check.
4. `sudo systemctl daemon-reload`.
5. `sudo systemctl enable --now ems-api`.
6. `systemctl status ems-api` → `active (running)`?
7. `curl http://localhost:8080/health`.
8. Logs: `journalctl -u ems-api -f`.
9. Update deploy: naye files copy → `sudo systemctl restart ems-api` → health check.
10. Crash test: `sudo kill -9 <pid>` → status mein restart dikhna chahiye.

## 9. Installation and configuration

Ubuntu Server pe systemd default hai. WSL mein check / enable:

```bash
ps -p 1 -o comm=          # "systemd" hona chahiye
cat /etc/wsl.conf
```

```ini
[boot]
systemd=true
```

Phir PowerShell: `wsl --shutdown`, aur Ubuntu dobara kholo.

Journal size limits: `/etc/systemd/journald.conf` (`SystemMaxUse=500M`). Persistent journal ke liye `/var/log/journal` folder.

## 10. Practical commands and code

```terminal
$ sudo systemd-analyze verify /etc/systemd/system/ems-api.service
$ sudo systemctl daemon-reload
$ sudo systemctl enable --now ems-api
$ systemctl status ems-api
$ journalctl -u ems-api --since "10 min ago" -p warning
$ journalctl -u ems-api -f
$ systemctl list-units --type=service --state=failed
```

```code-explain
journalctl -u ems-api --since "10 min ago" -p warning
1. journalctl          → systemd journal padho
2. -u ems-api          → sirf is unit (service) ke logs
3. --since "10 min ago"→ time filter (ya "2026-12-10 09:00")
4. -p warning          → priority warning aur usse serious (err, crit...)
```

## 11. Expected output

Is course ke cloud workspace mein systemd PID 1 nahi hai, isliye service chalayi nahi ja saki. Lekin unit file ka static check asli chala — aur usne asli problem pakdi (workspace mein `dotnet` installed nahi tha):

```terminal
#! recorded: systemd-analyze, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ systemd-analyze verify /tmp/ems-api.service
ems-api.service: Command /usr/bin/dotnet is not executable: No such file or directory
```

Yahi `verify` ka fayda hai: service start karne se pehle galat path, typos aur unknown options pakad leta hai. .NET install wale server pe ye output khali hoga.

Sahi setup pe `systemctl status` kuch aisa dikhta hai (illustrative, simulated):

```terminal
$ systemctl status ems-api
● ems-api.service - EMS API (ASP.NET Core)
     Loaded: loaded (/etc/systemd/system/ems-api.service; enabled; preset: enabled)
     Active: active (running) since Thu 2026-12-10 09:00:01 IST; 5min ago
   Main PID: 2345 (dotnet)
     Memory: 62.4M
     CGroup: /system.slice/ems-api.service
             └─2345 /usr/bin/dotnet /opt/ems-api/Ems.Api.dll

Dec 10 09:00:01 ems-vm dotnet[2345]: info: Microsoft.Hosting.Lifetime[14]
Dec 10 09:00:01 ems-vm dotnet[2345]:       Now listening on: http://0.0.0.0:8080
```

`enabled` = boot pe start hoga; `active (running)` = abhi chal raha.

## 12. Common errors and solutions

```callout-mistake
Problem: Unit file badli lekin koi asar nahi ("Warning: unit file changed on disk")
Kyun: daemon-reload nahi kiya.
Solution: `sudo systemctl daemon-reload` phir `restart`.
```

```callout-mistake
Error: status mein "code=exited, status=203/EXEC"
Kyun: ExecStart ka path galat / executable nahi (jaise dotnet kahin aur installed — `which dotnet`).
Solution: Absolute sahi path; `systemd-analyze verify`; permissions.
```

```callout-mistake
Error: status=200/CHDIR ya app "Permission denied" logs folder pe
Kyun: WorkingDirectory exist nahi / emsapi user ko access nahi; ProtectSystem=strict ke saath ReadWritePaths missing.
Solution: Folders banao, ownership do, writable paths list karo.
```

```callout-mistake
Galti: Service ko `User=root` se chalana "kyunki chal jaata hai"
Kyun: App compromise = server compromise.
Solution: Dedicated system user + sandboxing options (NoNewPrivileges, ProtectSystem, ProtectHome).
```

## 13. Industry-level usage

- VM-based deployments: systemd service + Nginx/HAProxy; config management (Ansible) unit files deploy karta hai.
- Kubernetes nodes: `kubelet`, `containerd` systemd services — node issues mein `journalctl -u kubelet`.
- Logs journal se central system (Loki, Azure Monitor agent, Fluent Bit) mein forward.
- `systemd-analyze security ems-api` se service ka sandboxing score dekh ke hardening.

## 14. Best practices

- Har service ka dedicated non-login user.
- `Restart=on-failure` + `RestartSec`; crash loops monitor karo.
- Secrets `EnvironmentFile` (600) ya secret manager — unit file mein nahi (unit files sab padh sakte hain).
- `systemd-analyze verify` deploy pipeline mein.
- Graceful stop: `KillSignal=SIGTERM`, `TimeoutStopSec` app shutdown se zyada.
- Sandboxing options (`ProtectSystem`, `NoNewPrivileges`, `PrivateTmp`).

## 15. Beginner interview questions

### Q1. systemd kya hai?
Linux ka init system aur service manager — boot pe services start, monitor, restart, aur logs (journal).

### Q2. Service ko boot pe start kaise karwaate hain?
`sudo systemctl enable <service>` (`--now` se abhi bhi start).

### Q3. Service ke logs kaise dekhte hain?
`journalctl -u <service>` (`-f` follow).

### Q4. Unit file badalne ke baad kya karna zaroori hai?
`sudo systemctl daemon-reload`, phir service restart.

## 16. Advanced interview questions

### Q1. `Restart=always` vs `on-failure`?
always — kisi bhi exit pe restart (clean exit bhi); on-failure — non-zero exit, signal se death, timeout pe. Web APIs ke liye on-failure common; crash loops ke liye StartLimitIntervalSec/StartLimitBurst.

### Q2. Containers ke andar systemd kyun nahi chalate?
Container ek process/service ke liye design hai; lifecycle, restart, logs container runtime/Kubernetes sambhalta hai. systemd PID 1 ko extra privileges/cgroup setup chahiye — complexity aur security cost.

### Q3. Service ko harden kaise karoge?
Non-root User, NoNewPrivileges, ProtectSystem=strict + ReadWritePaths, ProtectHome, PrivateTmp, CapabilityBoundingSet minimal; `systemd-analyze security` se check.

### Q4. Service "active (running)" hai lekin users ko 502 mil raha (Nginx). Debug?
`curl localhost:8080/health` server pe; app kis address/port pe bind (`ss -tlnp`); ASPNETCORE_URLS; Nginx `proxy_pass` aur error logs; firewall; journal mein app errors.

## 17. Hands-on assignment

- [ ] WSL mein systemd enabled hai check karo (`ps -p 1 -o comm=`); nahi hai to wsl.conf se on karo
- [ ] EMS API publish karke upar wali unit file ke saath service banao
- [ ] `systemd-analyze verify` chalao; ek typo daal ke error dekho
- [ ] `enable --now`, `status`, `curl /health`, `journalctl -u ems-api -f` practice karo
- [ ] `sudo kill -9 <pid>` se crash simulate karke auto-restart dekho
- [ ] `systemd-analyze security ems-api` ka score note karo aur ek hardening option add karke dobara dekho

## 18. Revision notes

- systemd = init (PID 1) + service manager + journal
- Unit file: [Unit] (After), [Service] (User, WorkingDirectory, ExecStart, Environment, Restart), [Install] (WantedBy)
- `systemctl status/start/stop/restart/enable --now/daemon-reload`
- `journalctl -u svc -f --since -p`
- `systemd-analyze verify` pehle; `security` se hardening score
- Non-root user + EnvironmentFile (600) for secrets
- Containers mein systemd nahi; VMs aur Kubernetes nodes pe zaroor
- ASP.NET Core on Linux: systemd service + Nginx reverse proxy
