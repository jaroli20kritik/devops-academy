---
slug: server-operations-and-upgrades
title: SonarQube server operations — backups, monitoring, permissions aur LTA upgrades
module: sonarqube
difficulty: advanced
order: 1
estimatedMinutes: 55
prerequisites: [sonarqube-for-ide-connected-mode]
projectStep: null
officialDocs:
  - https://docs.sonarsource.com/sonarqube-server/server-update-and-maintenance/update/release-cycle-model
  - https://docs.sonarsource.com/sonarqube-server/server-update-and-maintenance/update/determine-path
  - https://docs.sonarsource.com/sonarqube-server/server-installation/server-host-requirements
  - https://docs.sonarsource.com/sonarqube-server/instance-administration/user-management/security/
  - https://www.postgresql.org/docs/current/app-pgdump.html
lastVerified: 2026-12-12
---

## 1. What is it?

Self-hosted SonarQube ek production service hai — CI ke saare pipelines uspe depend karte hain. Agar woh down hai to `sonar.qualitygate.wait` wale saare builds fail. Operations ke main kaam:

| Area | Kya |
| --- | --- |
| **Release cycle** | Server har 2 mahine naya version (`YYYY.Release.Patch`), saal mein 2 **LTA** |
| **Upgrades** | LTA-to-LTA path rules ke saath, DB backup pehle |
| **Backups** | Database (sabse zaroori) + config / extensions |
| **Monitoring** | Health / status APIs, logs, disk, Compute Engine queue |
| **Security** | Authentication (SSO / LDAP), Force authentication, permissions, tokens |
| **Capacity** | RAM / CPU / disk, Elasticsearch kernel settings, DB tuning |

Release facts (Sonar docs, Dec 2026):

- 6 releases per year; 2 LTA (pehle "LTS" kehte the). Current LTA line: **2026.5**.
- **2026.5 se** LTA ko Developer / Enterprise / Data Center customers ke liye release se **12 mahine patches** (Enterprise Support wale Enterprise / DC ke liye 18 mahine).
- Patches sirf latest version aur active LTAs ko; non-LTA sirf tab tak jab woh latest ho.
- **Community Build mein LTA concept nahi** — latest pe rehna padta hai.

## 2. Why do we need it?

- SonarQube upgrade bina backup ke fail hua → saari project history gayi.
- 9.9 LTA se seedha 2026.5 pe jump → migration fail (path rules todey).
- Disk full (Elasticsearch / DB) → Compute Engine tasks fail, gates "pending".
- Default admin password / anonymous access → code issues (security vulnerabilities ki list!) public.

## 3. What problem does it solve?

1. **Availability** → CI pipelines ka dependency stable.
2. **Data safety** → history, issue triage decisions, profiles bachte hain.
3. **Security** → source code findings sirf authorized log dekhein.
4. **Supported versions** → security patches milte rahein.

## 4. Simple Hinglish explanation

**Upgrade path rules (docs ka "Determining the update path"):**

- Ek LTA se **agle consecutive LTA** pe seedha jaa sakte ho (2025.1 → 2026.1).
- LTA skip kiya to har beech wale LTA pe rukna padega (2025.1 → 2026.1 → 2026.5; 9.9 → 2025.1 → 2026.1 → 2026.5).
- LTA pe jaao to uska **latest patch** lo.
- Latest LTA se latest non-LTA pe seedha jaa sakte ho.

**Backup kya:** SonarQube ka asli data **database** mein hai (projects, issues, history, profiles, users). Elasticsearch indexes DB se dobara ban jaate hain. Isliye: DB backup (PostgreSQL ke liye `pg_dump`) + `sonar.properties` / Helm values + `extensions/` (plugins) folder. Backup ka **restore test** bhi karo — untested backup = koi backup nahi.

**Upgrade steps (high level):** release notes padho → staging pe test upgrade (prod DB ke copy ke saath) → prod: maintenance window, backup, purana stop, naya version (same DB), `/setup` page pe DB migration trigger → health check → scanner compatibility (SonarScanner for .NET 12 ko 2025.1+ chahiye).

**Monitoring:** `api/system/status` (UP / STARTING / DB_MIGRATION_NEEDED...), `api/system/health` (GREEN / YELLOW / RED — system passcode / admin se), Compute Engine background tasks queue (Administration → Projects → Background Tasks), logs (`web.log`, `ce.log`, `es.log`).

**Security basics:** "Force user authentication" on, admin password changed, SSO (SAML / OIDC) ya LDAP, permission templates (naye projects ko default permissions), token expiry policy.

**HA:** sirf **Data Center edition** clustering deta hai; baaki editions single instance — backup / restore + infra-level recovery (VM snapshot, Kubernetes) pe depend.

## 5. Normal-life example

```analogy
Society ka lift: regular service, AMC                  → Patches / upgrades
Lift company ka "long-term supported model"            → LTA
Model 2 generation purana → beech wala upgrade zaroori  → LTA path rules
Lift ki logbook copy alag rakhna                       → DB backup
Fire drill: backup se sach mein utar ke dekhna          → Restore test
Lift ki chaabi sirf authorised technician               → Permissions, Force authentication
```

Farak: lift ka logbook dobara likh nahi sakte; SonarQube ka search index dobara ban jaata hai — lekin DB gaya to history gayi.

## 6. Software development example

EMS lab SonarQube (PostgreSQL) ka backup + restore test script idea:

```bash
#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date +%F)
pg_dump -Fc -d sonar -f "/backups/sonar-$STAMP.dump"
createdb sonar_restore_test
pg_restore -d sonar_restore_test "/backups/sonar-$STAMP.dump"
psql -d sonar_restore_test -Atc "select count(*) from projects"   # sanity check
dropdb sonar_restore_test
```

Docker Compose setup mein (`docker-compose.sonarqube.yml`) yahi `docker compose exec db pg_dump ...` se.

Upgrade runbook ka hissa (EMS ka SonarQube Developer 2026.1 LTA → 2026.5 LTA):

```text
1. Release notes 2026.1 → 2026.5 (LTA to LTA notes) padho — breaking changes, Helm chart changes
2. Staging: prod DB copy restore → 2026.5 latest patch start → /setup → DB migration → smoke analysis
3. Prod window (Sat 2 AM IST): CI ko announce, backup + restore test, stop 2026.1
4. Image tag 2026.5.x, same DB → /setup migration → api/system/status = UP
5. Smoke: ems-api pipeline re-run, gate result, IDE connected mode check
6. Rollback plan: purana image + backup restore (migration ke baad DB downgrade nahi hota)
```

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Prod["SonarQube production"]
      Web["Web server + Compute Engine"] --> ES["Elasticsearch (rebuildable index)"]
      Web --> DB[("PostgreSQL: projects, issues, history")]
    end
    DB -->|"nightly pg_dump"| BK[("Backups (off-host)")]
    BK -->|"weekly restore test"| RT["Restore test DB"]
    Mon["Monitoring: api/system/health, CE queue, disk"] --> Web
    CI["CI pipelines"] -->|"analysis + gate wait"| Web
    Up["Upgrade: LTA → next LTA (latest patch)"] -.-> Web
```

DB hi asli state hai; uska backup aur restore test ops ka core.

## 8. Step-by-step working process

Monthly ops checklist:

```visual-steps
1. Version check: current LTA patch latest hai? release notes / security advisories
2. Backups: nightly pg_dump successful? is mahine ka restore test kiya?
3. Disk: data (ES) aur DB growth; housekeeping settings (purane branches / snapshots cleanup)
4. Background tasks: failed CE tasks ki list aur wajah
5. Security: inactive users, purane / bina expiry tokens, admin accounts review
6. Permissions: permission templates sahi; private projects public to nahi
7. Capacity: RAM / CPU, analysis queue time trend
8. Scanner compatibility: CI templates ke scanner versions supported server ke saath
```

## 9. Installation and configuration

- **Install methods:** Docker / Helm recommended; ZIP install 2026.5 se deprecated. Helm chart release notes padho (2026.5 chart mein ingress-nginx related removal jaise changes the).
- **DB:** external PostgreSQL (managed: Azure Database for PostgreSQL jaisa) — backups / PITR provider se bhi.
- **Licensing:** paid editions mein license key LOC limit ke saath; LOC limit cross ho to analysis issues — LOC trend monitor karo.
- **Auth:** SAML / OIDC / LDAP (editions ke hisaab se features); GitHub authentication bhi possible.
- **Costs:** Community Build free (lekin server + ops time); Developer / Enterprise / DC per instance per year, LOC based (Sonar sales / pricing page).

## 10. Practical commands and code

PostgreSQL backup aur **restore test** (lab DB `sonar` mein ek demo `projects` table — ye SonarQube ka asli schema nahi, sirf backup / restore mechanics dikhane ke liye):

```terminal
$ pg_dump -Fc -d sonar -f /tmp/sqbak/sonar-$(date +%F).dump && ls -l /tmp/sqbak | awk 'NR>1{print $5, $9}'
$ createdb sonar_restore_test && pg_restore -d sonar_restore_test /tmp/sqbak/sonar-*.dump && psql -d sonar_restore_test -Atc "select kee, name from projects order by kee"
```

Health checks (running server pe):

```bash
curl -s http://localhost:9000/api/system/status
curl -s -H "X-Sonar-Passcode: $SONAR_WEB_SYSTEMPASSCODE" http://localhost:9000/api/system/health
```

## 11. Expected output

```terminal
#! recorded: PostgreSQL 16.15 (apt) on the course workspace, demo DB "sonar" with a toy table, 12 Dec 2026
$ psql --version
psql (PostgreSQL) 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
$ pg_dump -Fc -d sonar -f /tmp/sqbak/sonar-$(date +%F).dump && ls -l /tmp/sqbak | awk 'NR>1{print $5, $9}'
1639 sonar-2026-12-12.dump
$ createdb sonar_restore_test && pg_restore -d sonar_restore_test /tmp/sqbak/sonar-*.dump && psql -d sonar_restore_test -Atc "select kee, name from projects order by kee"
ems-api|EMS API
ems-web|EMS Web
$ dropdb sonar_restore_test && echo "restore test DB dropped"
restore test DB dropped
```

Backup bana, alag DB mein restore hua aur data padha gaya — yahi "restore test". Asli SonarQube DB GBs mein hota hai; schema SonarQube manage karta hai, tum sirf poora DB backup / restore karte ho.

Running SonarQube pe health (SIMULATED):

```terminal
$ curl -s -H "X-Sonar-Passcode: $SONAR_WEB_SYSTEMPASSCODE" http://localhost:9000/api/system/health
{"health":"GREEN","causes":[]}
```

## 12. Common errors and solutions

```callout-mistake
Galti: 9.9 LTA se seedha 2026.5 pe upgrade
Kyun: Path rules: beech ke LTAs (2025.1, 2026.1) pe rukna zaroori.
Solution: Update path calculator / docs, har LTA ke latest patch se hote hue.
```

```callout-mistake
Galti: Upgrade fail, rollback ke liye sirf purana image
Kyun: DB migration ho chuka; naye schema pe purana version nahi chalta.
Solution: Upgrade se pehle tested DB backup; rollback = purana version + backup restore.
```

```callout-mistake
Galti: Community Build pe "LTA" pe rukne ka plan
Kyun: Community Build mein LTA nahi; purana version patches nahi paata.
Solution: Regular upgrades schedule, ya paid edition LTA chahiye to.
```

```callout-mistake
Galti: Anonymous access on — sab project issues (security findings) bina login dikhte the
Kyun: Default / galat settings.
Solution: Force user authentication, private projects, permission templates.
```

## 13. Industry-level usage

- Platform team SonarQube ko "tier-1 internal service" ki tarah chalati hai: SLOs, on-call, runbooks.
- Kubernetes pe Helm, managed PostgreSQL, GitOps (Argo CD) se version upgrades.
- Data Center edition sirf bahut badi orgs (HA zaroori); baaki single instance + achhe backups.
- Saal mein 1–2 planned LTA upgrades, quarterly patch updates.

## 14. Best practices

- Paid editions: LTA pe raho, latest patch; Community Build: regular latest updates.
- Upgrade = staging test + backup + restore test + runbook.
- DB off-host backups, encrypted, retention policy.
- Health / status monitoring alerts; CE queue aur disk alerts.
- SSO + Force authentication + least privilege permissions.
- Scanner aur server compatibility CI templates mein track.

## 15. Beginner interview questions

### Q1. SonarQube ka sabse zaroori backup kya hai?
Database (projects, issues, history, profiles, users).

### Q2. LTA kya hai?
Long-Term Active version — saal mein do; lambe time tak patches milte hain (2026.5 se 12 mahine, Enterprise Support ke saath 18).

### Q3. Kya Community Build mein LTA hota hai?
Nahi.

### Q4. Server healthy hai ya nahi kaise check karoge?
`api/system/status` aur `api/system/health` (passcode / admin ke saath).

## 16. Advanced interview questions

### Q1. 2025.1 LTA se 2026.5 LTA upgrade plan?
Path: 2025.1 → 2026.1 (latest patch) → 2026.5 (latest patch). Har step pe staging test, backup, DB migration, smoke analysis; scanners / plugins compatibility; LTA-to-LTA release notes.

### Q2. SonarQube HA ka strategy agar Data Center edition nahi hai?
Single instance + managed DB (HA / PITR), infra automation (Helm / IaC) se fast rebuild, ES index rebuild time ka estimate, CI ko degrade gracefully (gate wait timeout + clear error), RTO / RPO documented.

### Q3. DB migration ke baad issue mila — rollback kaise?
Schema migration irreversible hai; purana version + pre-upgrade DB backup restore. Isliye upgrade window ke dauraan analyses (CI) freeze karo taaki backup ke baad ka data lost na ho, ya accept karo.

## 17. Hands-on assignment

- [ ] Lab compose SonarQube ka `pg_dump` backup aur restore test karo
- [ ] `api/system/status` / `health` checks ko ek monitoring script mein daalo
- [ ] Apne SonarQube ka current version note karke next LTA tak ka path likho
- [ ] Force user authentication + permission template configure karo
- [ ] EMS SonarQube ke liye 1-page upgrade runbook banao

## 18. Revision notes

- 6 releases / year, 2 LTA; current LTA 2026.5; 12 months patches (18 with Enterprise Support)
- Community Build: no LTA
- Path: consecutive LTA direct; skip kiya to beech ke LTAs pe ruko; latest patch
- Backup: DB (pg_dump) + config + extensions; restore test
- Health: api/system/status, api/system/health; CE background tasks; logs
- Security: Force auth, SSO / LDAP, permission templates, token expiry
- HA: sirf Data Center edition
