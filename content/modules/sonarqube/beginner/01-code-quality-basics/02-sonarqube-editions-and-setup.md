---
slug: sonarqube-editions-and-setup
title: SonarQube editions aur setup — Community Build (Docker) aur SonarQube Cloud
module: sonarqube
difficulty: beginner
order: 2
estimatedMinutes: 50
prerequisites: [what-is-static-analysis-and-sonarqube, docker-compose-multi-container]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-community-build/feature-comparison-table/
  - https://docs.sonarsource.com/sonarqube-server/server-installation/server-host-requirements
  - https://docs.sonarsource.com/sonarqube-server/server-installation/pre-installation/linux
  - https://hub.docker.com/_/sonarqube
  - https://www.sonarsource.com/products/sonarqube/cloud/pricing/
lastVerified: 2026-12-12
---

## 1. What is it?

SonarQube use karne ke do raaste:

1. **Self-hosted** — Community Build (free) ya SonarQube Server Developer / Enterprise / Data Center (paid) apne server / Docker / Kubernetes pe.
2. **SonarQube Cloud** — Sonar host karta hai; GitHub / Azure DevOps / GitLab / Bitbucket account se login.

Feature farak (Sonar ka feature comparison table, Dec 2026):

| Feature | Community Build | Cloud Free | Cloud Team / Enterprise, Server (Developer+) |
| --- | --- | --- | --- |
| Branch analysis | Sirf main branch | Sirf main branch | Saari branches |
| Pull request analysis | Nahi | Sirf jab PR ka target main ho | Haan |
| PR pe quality gate status / merge block | Nahi | Nahi | Haan |
| Injection (taint) vulnerability detection | Nahi | Haan | Haan |
| Custom quality gates | Haan | Nahi (default) | Haan |
| Cost | Free (apna server, apna ops) | Free: private 50k LOC tak, public unlimited | Cloud Team $34 / month se (100k LOC); Server editions per instance per year, LOC based |

Is lesson mein EMS ke liye **Community Build + PostgreSQL** Docker Compose file (`samples/ems-sonarqube/docker-compose.sonarqube.yml`) aur Cloud ka signup flow.

## 2. Why do we need it?

- Galat edition chuna to baad mein pata chalta hai ki PR pe Sonar comment aa hi nahi sakta (Community Build).
- SonarQube ke andar Elasticsearch chalta hai — Linux kernel settings galat hon to container start hote hi band ho jaata hai.
- Embedded / default database pe production chalaya to upgrade ke time data nahi bachta.
- Company policy: source code bahar (cloud) nahi ja sakta → self-hosted zaroori.

## 3. What problem does it solve?

1. **Right fit** → features, cost aur compliance ke hisaab se choice.
2. **Reproducible lab** → Docker Compose se ek command mein SonarQube + DB.
3. **Host readiness** → pre-check script se kernel limits pehle hi.
4. **Secure access** → tokens, default admin password change, permissions.

## 4. Simple Hinglish explanation

**Self-hosted ki zaroorat (docs, Dec 2026):**

- RAM: Developer edition ko start ke liye 4 GB, production ke liye 8 GB recommended; Enterprise 8 GB; badi installations 16 GB.
- CPU: 64-bit, chhote setup ke liye 2 cores.
- Java 21 ya 25 — sirf ZIP install ke liye (Docker image mein Java andar hai). ZIP install ab deprecated.
- Linux kernel (Elasticsearch ke liye): `vm.max_map_count ≥ 524288`, `fs.file-max ≥ 131072`, SonarQube user ke liye `ulimit -n ≥ 131072`, `ulimit -u ≥ 8192`. Docker mein bhi ye **host** ki settings hain (WSL ho to WSL VM ki).
- Database: production mein external DB (PostgreSQL common). DB2 SonarQube ka database ke roop mein use nahi hota — EMS ka DB2 sirf analyse hone wala code / SQL ka hissa hai.

**SonarQube Cloud:** sonarcloud.io pe GitHub se login → organization import → repos choose. Server maintain nahi karna; lekin code Sonar ke cloud pe analyse hota hai (company policy check karo). Private code free tier mein 50k LOC tak (Dec 2026 pricing page); members / features ki limits pricing page pe check karo.

**Tokens:** analysis ke liye **project analysis token** (sirf ek project) ya global analysis token; personal user token kam use karo. Token sirf ek baar dikhta hai — seedha GitHub secret `SONAR_TOKEN` mein daalo.

## 5. Normal-life example

```analogy
Ghar ka water purifier khud lagana (maintenance tumhari)     → Self-hosted Community Build / Server
Purifier rent pe, service company ki                         → SonarQube Cloud
Basic model vs premium model (extra filters)                  → Community vs Developer / Enterprise
Plumber ka pre-check: pressure, pipe size                     → Kernel limits pre-check
Ghar ki chaabi sirf ek kamre ki                               → Project analysis token
```

Farak: purifier ka filter nikal ke dekh sakte ho; Cloud mein infrastructure dikhta nahi — data policy padh ke decision lo.

## 6. Software development example

`docker-compose.sonarqube.yml` (lab ke liye):

```yaml
services:
  sonarqube:
    image: sonarqube:community
    depends_on:
      db:
        condition: service_healthy
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: ${SONAR_DB_PASSWORD:?set SONAR_DB_PASSWORD in .env}
    ports:
      - "9000:9000"
    volumes:
      - sonarqube_data:/opt/sonarqube/data
      - sonarqube_extensions:/opt/sonarqube/extensions
      - sonarqube_logs:/opt/sonarqube/logs
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: ${SONAR_DB_PASSWORD:?set SONAR_DB_PASSWORD in .env}
      POSTGRES_DB: sonar
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U sonar -d sonar"]
      interval: 10s
      timeout: 5s
      retries: 10
    volumes:
      - postgresql:/var/lib/postgresql/data
volumes:
  sonarqube_data:
  sonarqube_extensions:
  sonarqube_logs:
  postgresql:
```

`${SONAR_DB_PASSWORD:?...}` = variable na ho to compose error de — password kabhi file mein hard-code nahi.

Host pre-check script (`samples/ems-sonarqube/scripts/precheck.sh`):

```bash
check() { if [ "$2" -ge "$3" ]; then echo "ok    $1 = $2 (min $3)"; else echo "FIX   $1 = $2 (min $3)"; fi; }
check vm.max_map_count "$(sysctl -n vm.max_map_count)" 524288
check fs.file-max      "$(sysctl -n fs.file-max)" 131072
check "ulimit -n"      "$(ulimit -n)" 131072
```

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Host["Linux host / WSL (vm.max_map_count 524288)"]
      subgraph Compose["docker compose"]
        SQ["sonarqube:community :9000 (web + Compute Engine + Elasticsearch)"]
        PG[("postgres:17 (sonar DB)")]
        SQ -->|JDBC| PG
      end
      V1[("volume: sonarqube_data")] --- SQ
      V2[("volume: postgresql")] --- PG
    end
    Browser["Browser: http://localhost:9000"] --> SQ
    CI["GitHub Actions scanner (SONAR_TOKEN)"] -->|HTTPS| SQ
    Cloud["Alternative: SonarQube Cloud (sonarcloud.io)"] -.-> CI
```

Self-hosted mein SonarQube aur DB dono tumhare; Cloud chuno to sirf scanner tumhare CI mein chalta hai.

## 8. Step-by-step working process

```visual-steps
1. Host pe pre-check chalao; FIX aaye to `sudo sysctl -w vm.max_map_count=524288` (permanent: /etc/sysctl.d/99-sonarqube.conf)
2. Folder mein `.env` banao: `SONAR_DB_PASSWORD=<strong password>` (.gitignore mein)
3. `docker compose -f docker-compose.sonarqube.yml config --quiet` se file validate
4. `docker compose -f docker-compose.sonarqube.yml up -d`, phir `docker compose logs -f sonarqube` mein "SonarQube is operational" ka wait
5. Browser: http://localhost:9000 → login admin / admin → turant naya password
6. Create project → Manually → key `ems-api`, main branch `main` → "Locally" / "With GitHub Actions" choose
7. Project analysis token generate karo, GitHub repo secret `SONAR_TOKEN` mein save; `SONAR_HOST_URL` variable (public URL / tunnel chahiye agar hosted runner use karna hai)
8. Cloud alternative: sonarcloud.io → GitHub se login → organization + repo import
```

## 9. Installation and configuration

- **Docker Desktop / Docker Engine** (Docker module). Windows pe WSL 2 backend: `vm.max_map_count` WSL ke andar set karna hota hai (`wsl -d docker-desktop sysctl -w vm.max_map_count=524288` jaisa command, ya `.wslconfig` kernel parameter) — Docker Desktop version ke hisaab se docs dekho.
- **Image tags:** Docker Hub official image — `sonarqube:community` (Community Build); paid editions ke alag tags (`...-developer`, `...-enterprise`) license key ke saath.
- **Hosted GitHub runner + localhost SonarQube** kaam nahi karega — runner internet pe hai. Options: company ka reachable SonarQube URL, self-hosted runner (GitHub Actions module), ya SonarQube Cloud.
- **Practice ke baad:** `docker compose down` (data volume rakho) ya `down -v` (sab delete).

## 10. Practical commands and code

Pehle host pre-check, phir compose file ko bina password aur password ke saath validate karo (`config` command daemon ke bina bhi chalti hai):

```terminal
$ ./precheck.sh
$ docker compose -f docker-compose.sonarqube.yml config --quiet; echo "exit: $?"
$ SONAR_DB_PASSWORD=ChangeMe-Lab-Only docker compose -f docker-compose.sonarqube.yml config --quiet; echo "exit: $?"
```

```bash
docker compose -f docker-compose.sonarqube.yml up -d
docker compose -f docker-compose.sonarqube.yml logs -f sonarqube
curl -s http://localhost:9000/api/system/status
```

## 11. Expected output

```terminal
#! recorded: precheck.sh on the course workspace container (Ubuntu 24.04), 12 Dec 2026
$ ./precheck.sh
FIX   vm.max_map_count = 65530 (min 524288)
ok    fs.file-max = 818941 (min 131072)
FIX   ulimit -n = 20000 (min 131072)
ok    ulimit -u = 32015 (min 8192)
```

Is machine pe SonarQube seedha chalta to Elasticsearch bootstrap check pe fail hota — `vm.max_map_count` default 65530 hai.

```terminal
#! recorded: Docker Compose v5.8.1 (CLI only, no daemon) in samples/ems-sonarqube, 12 Dec 2026
$ docker compose -f docker-compose.sonarqube.yml config --quiet; echo "exit: $?"
error while interpolating services.db.environment.POSTGRES_PASSWORD: required variable SONAR_DB_PASSWORD is missing a value: set SONAR_DB_PASSWORD in .env
error while interpolating services.sonarqube.environment.SONAR_JDBC_PASSWORD: required variable SONAR_DB_PASSWORD is missing a value: set SONAR_DB_PASSWORD in .env
exit: 1
$ SONAR_DB_PASSWORD=ChangeMe-Lab-Only docker compose -f docker-compose.sonarqube.yml config --quiet; echo "exit: $?"
exit: 0
$ SONAR_DB_PASSWORD=ChangeMe-Lab-Only docker compose -f docker-compose.sonarqube.yml config --services
db
sonarqube
$ docker info --format '{{.ServerVersion}}' 2>&1 | tail -1
failed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory
```

File valid hai aur password ke bina chalne se mana karti hai. Aakhri line dikhati hai ki yahan Docker daemon nahi tha — isliye `up` ka output neeche SIMULATED hai.

```terminal
$ curl -s http://localhost:9000/api/system/status
{"id":"...","version":"26.12.0.136340","status":"UP"}
```

## 12. Common errors and solutions

```callout-mistake
Error: Logs mein Elasticsearch bootstrap check fail — "max virtual memory areas vm.max_map_count ... is too low"
Kyun: Elasticsearch bootstrap check; host kernel setting kam.
Solution: Host / WSL pe `sysctl -w vm.max_map_count=524288` aur permanent config.
```

```callout-mistake
Galti: Bina external DB ke production SonarQube chalaya
Kyun: Embedded DB sirf evaluation ke liye hota hai; upgrade / migration support nahi.
Solution: PostgreSQL (ya supported DB) shuru se, volumes + backups ke saath.
```

```callout-mistake
Galti: GitHub hosted runner se `http://localhost:9000` pe analysis bhejna
Kyun: Runner tumhari machine pe nahi, internet pe hai.
Solution: Reachable HTTPS URL, self-hosted runner, ya SonarQube Cloud.
```

```callout-mistake
Galti: Admin ka global token sab repos ke CI mein
Kyun: Leak hua to poora server control.
Solution: Har project ka project analysis token, minimum permissions.
```

## 13. Industry-level usage

- Enterprises: SonarQube Server (Enterprise / Data Center) Kubernetes pe Helm chart se, PostgreSQL managed DB, SSO (SAML / OIDC).
- Startups / open source: SonarQube Cloud (public repos free).
- Regulated (bank, govt): self-hosted, network ke andar, LDAP / SSO, audit logs.
- LTA versions pe rehna aur saal mein ek-do baar LTA-to-LTA upgrade common pattern (operations lesson).

## 14. Best practices

- Edition decision likhit: PR analysis zaroorat, LOC, data policy, ops capacity.
- Docker / Helm install (ZIP deprecated), external DB, named volumes.
- Kernel limits automation (Ansible / cloud-init) mein.
- Admin password turant change, anonymous access band (Force user authentication).
- Project-level tokens, secrets mein; expiry date set.
- Lab aur production alag instances.

## 15. Beginner interview questions

### Q1. SonarQube Community Build aur Developer edition ka sabse bada farak?
Developer edition branch aur pull request analysis + PR decoration deta hai; Community Build sirf main branch.

### Q2. SonarQube Cloud free tier mein kya milta hai?
Public projects unlimited, private projects 50k lines of code tak (Dec 2026 pricing).

### Q3. Docker pe SonarQube start nahi ho raha, logs mein vm.max_map_count error — kya karoge?
Host pe `sysctl -w vm.max_map_count=524288` set karke permanent config.

### Q4. CI ke liye kaunsa token use karna chahiye?
Project analysis token, GitHub secret mein.

## 16. Advanced interview questions

### Q1. Self-hosted vs Cloud — compliance aur cost trade-offs?
Self-hosted: data network ke andar, customization, lekin server, DB, upgrades, backups, HA ka kharcha / effort. Cloud: zero ops, fast updates, lekin code third-party pe analyse hota hai, LOC-based subscription, network policies. Total cost of ownership mein ops time ginna zaroori.

### Q2. Elasticsearch ki wajah se SonarQube ke host requirements kya badalte hain?
Memory-mapped files (`vm.max_map_count`), file descriptors, threads, seccomp, writable /tmp — ye host / node level settings hain; Kubernetes mein init containers ya node tuning se set karne padte hain.

### Q3. Hosted CI se private network ka SonarQube kaise use karoge?
Self-hosted runners network ke andar, ya SonarQube ko secure HTTPS endpoint (reverse proxy, IP allow-list) pe expose karna; tunnel / VPN short-term. Tokens scope-limited rakhna.

## 17. Hands-on assignment

- [ ] Apni machine / WSL pe `precheck.sh` chalao aur FIX wali settings theek karo
- [ ] `.env` mein password rakh ke compose `config` aur `up -d` chalao
- [ ] admin password badlo, "Force user authentication" check karo
- [ ] `ems-api` project banao aur project analysis token generate karo
- [ ] (Alternative) SonarQube Cloud pe GitHub se login karke EMS repo import karo
- [ ] Edition decision ki ek chhoti note likho (EMS ke liye)

## 18. Revision notes

- Community Build: free, main branch only, no PR analysis
- Cloud Free: private 50k LOC, PR analysis sirf main target, no custom gates
- Developer+ / Cloud Team: branches, PR decoration
- Host: vm.max_map_count 524288, fs.file-max 131072, nofile 131072, nproc 8192
- RAM: 4 GB start, 8 GB production (Developer); Java 21 / 25 sirf ZIP (deprecated)
- Compose: sonarqube:community + postgres, volumes, `${VAR:?}` for secrets
- Tokens: project analysis token → GitHub secret
