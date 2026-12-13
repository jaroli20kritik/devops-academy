---
slug: high-availability-and-disaster-recovery
title: High availability aur disaster recovery — zones, regions, RTO/RPO, backups aur restore drills
module: advanced-devops
difficulty: advanced
order: 1
estimatedMinutes: 65
prerequisites: [policy-as-code-and-secret-scanning, production-architecture-and-networking]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/reliability/overview
  - https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery
  - https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview
  - https://learn.microsoft.com/en-us/azure/aks/reliability-zone-resiliency-recommendations
  - https://velero.io/docs/
lastVerified: 2026-12-13
---

## 1. What is it?

Do related lekin alag cheezein:

- **High availability (HA)** — chhoti failures (ek pod, ek node, ek availability zone) ke bawajood service chalti rahe, **automatically**, users ko pata bhi na chale. Tools: multiple replicas, zones, load balancers, health probes, PDBs (Kubernetes module), zone-redundant services.
- **Disaster recovery (DR)** — badi failure (poora region down, data corruption, ransomware, galat `DROP TABLE`) ke baad service aur data **wapas laana**. Tools: backups, geo-replication, second region, runbooks, **tested restores**.

Do numbers har DR plan ki buniyad:

- **RTO** (Recovery Time Objective) — disaster ke baad kitni der mein service wapas chahiye (jaise 30 min).
- **RPO** (Recovery Point Objective) — kitna data loss acceptable (jaise last 5 min ka).

DR strategies (sasta → mehenga): **backup & restore**, **pilot light**, **warm standby**, **active-active**. EMS ke liye inka comparison `scripts/rto_rpo.py` se (real run section 11).

Azure building blocks: **availability zones** (ek region mein alag datacenters), zone-redundant services (AKS node pools across zones, ZRS storage, zone-redundant Azure SQL), **region pairs**, Azure SQL **PITR** (point-in-time restore) + **failover groups** (geo-replication with listener endpoint), Azure Backup, Velero (Kubernetes resources + PV backups; latest tag v1.19.0), Azure Front Door (global failover).

## 2. Why do we need it?

- Salary processing ke din region outage = payroll delay = business aur legal risk.
- Ransomware/accidental delete — backups hi ek raasta; aur **untested backup = backup nahi**.
- SLA ka gaṇit: ek single-zone VM/cluster ki availability limited; multi-zone design se SLA badhta hai.
- Auditors/regulators (banking/finance clients) RTO/RPO aur DR drill evidence maangte hain.

## 3. What problem does it solve?

1. **Fault tolerance** — node/zone failure automatic handle.
2. **Data protection** — backups, PITR, geo-replicas.
3. **Business continuity** — defined RTO/RPO, practiced runbooks.
4. **Cost-aware design** — requirement ke hisaab se strategy, gold-plating nahi.
5. **Confidence** — restore drills se proof.

## 4. Simple Hinglish explanation

**HA layers (EMS on AKS):**

- App: replicas ≥ 2–3, readiness/liveness, PDB, topology spread across zones.
- AKS: node pools 3 zones mein; Standard tier (uptime SLA).
- Data: Azure SQL zone-redundant (Business Critical / General Purpose zone redundancy options), Key Vault (built-in redundancy), ACR Premium zone redundancy (checkov finding yaad hai?).
- Edge: Gateway/Load Balancer zone-redundant; Front Door for multi-region.

**SLA composite maths:** serial dependencies ki availability multiply hoti hai: App 99.95% × SQL 99.99% × Gateway 99.95% ≈ 99.89%. Har dependency SLO ko neeche kheenchti hai — isliye critical path chhota rakho.

**DR strategies:**

- **Backup & restore** — sasta, RTO ghante/din. Nightly backup + IaC se rebuild.
- **Azure SQL PITR + IaC redeploy (same region)** — data corruption ke liye perfect (pichle point pe restore), region outage ke liye nahi.
- **Pilot light** — doosre region mein IaC + geo-replicated DB ready, compute minimal/zero; disaster pe scale up.
- **Warm standby** — doosre region mein chhota but running stack, failover group; RTO minutes.
- **Active-active** — dono regions traffic lete hain; RTO ~0 lekin complexity (data conflicts, latency) aur cost sabse zyada.

**Backups ke 3 rules:** (1) 3-2-1 jaisa — multiple copies, alag location, ek immutable/offline (ransomware); (2) **restore test** regularly (yahan real run); (3) backups ka bhi access control aur monitoring (backup job failed alert).

**Kubernetes DR:** GitOps se stateless state wapas (cluster rebuild + Argo CD sync = minutes); stateful/PV data Velero ya managed DB pe rakho. "Cluster is cattle" — rebuild-ability IaC + GitOps se aati hai.

## 5. Normal-life example

```analogy
Ghar mein inverter (bijli jaaye to turant backup)     → HA (automatic, chhoti failure)
Doosre shehar mein rishtedaar ka ghar + zaroori kaagaz copy → DR (badi failure)
"Kitni der mein wapas normal" ka target                → RTO
"Kitne din ke kaagaz kho sakte hain"                   → RPO
Locker mein documents ki photocopy jo kabhi check nahi ki → untested backup
Fire drill                                             → DR drill / restore test
```

Farak: inverter ka test bijli jaane pe apne aap ho jaata hai; DR ka test jaan-boojh ke karna padta hai — warna asli disaster mein pata chalta hai backup corrupt tha.

## 6. Software development example

EMS DR decision (target: RTO 30 min, RPO 5 min — HR/payroll ke saath agree kiya):

```bash
python3 scripts/rto_rpo.py 30 5
```

Script ke numbers **illustrative planning values** hain (har org apne drills se measure kare) — real run section 11 mein.

Azure SQL failover group (Bicep sketch):

```bicep
resource fog 'Microsoft.Sql/servers/failoverGroups@2023-08-01' = {
  parent: primarySqlServer
  name: 'fog-ems'
  properties: {
    readWriteEndpoint: { failoverPolicy: 'Automatic', failoverWithDataLossGracePeriodMinutes: 60 }
    partnerServers: [ { id: secondarySqlServer.id } ]
    databases: [ emsDb.id ]
  }
}
```

App connection string listener se: `Server=tcp:fog-ems.database.windows.net` — failover pe DNS automatic naye primary pe. (API version apne linter se verify karo — Azure module ka sabak.)

Restore drill (real, PostgreSQL — concept Azure SQL PITR jaisa): `pg_dump` → naye database mein `pg_restore` → data verify. Azure SQL mein equivalent: `az sql db restore --dest-name EmsDb-restore-test --time <ISO time>` aur app ka smoke test us copy pe.

## 7. Architecture diagram

Diagram EMS ka zone-redundant primary aur warm-standby secondary region dikhata hai.

```mermaid
flowchart TB
    FD["Azure Front Door (global, health-probe failover)"] --> P
    FD -.->|"failover"| S
    subgraph P["Primary region: Central India"]
        AKS1["AKS (3 zones, PDB, spread)"] --> FOG1["Azure SQL primary (zone-redundant)"]
        KV1["Key Vault"]
    end
    subgraph S["Secondary region: South India (warm standby)"]
        AKS2["AKS small (GitOps synced)"] --> FOG2["Azure SQL geo-secondary"]
        KV2["Key Vault (secondary)"]
    end
    FOG1 -->|"async geo-replication (RPO seconds)"| FOG2
    GIT["Git (IaC + GitOps)"] --> AKS1
    GIT --> AKS2
    BK["Backups: PITR (7–35 days), LTR, immutable copies"] --- FOG1
```

## 8. Step-by-step working process

```visual-steps
1. Business ke saath RTO/RPO per service (EMS payroll vs reports alag ho sakte hain)
2. Strategy chuno (rto_rpo.py jaisa comparison + cost)
3. HA: zones, replicas, PDB, zone-redundant data services
4. DR: geo-replication/failover group, secondary region IaC + GitOps, Front Door
5. Backups: PITR + long-term retention + immutable copy; backup monitoring alerts
6. Runbook: kaun declare karega, failover steps, DNS/Front Door, communication
7. Drills: har quarter restore test + saal mein region failover game day; RTO/RPO measure karke update
```

## 9. Installation and configuration

- Azure SQL: PITR built-in (retention 1–35 days configurable), LTR (weekly/monthly/yearly), failover groups (secondary DB ka cost lagta hai).
- AKS: zones create time pe (`--zones 1 2 3`), Standard tier SLA; Velero (free, open source) ya Azure Backup for AKS (paid).
- Front Door Standard/Premium (paid) global routing + WAF.
- Azure Site Recovery (VM workloads) — paid per instance.
- Region pairs / zones availability apne region ke liye Microsoft docs se confirm karo (Central India zones support karta hai).
- Is workspace mein: PostgreSQL backup/restore aur `rto_rpo.py` real; Azure resources simulated.

## 10. Practical commands and code

DR option comparison aur ek real restore drill:

```bash
python3 scripts/rto_rpo.py 30 5
pg_dump -Fc -d ems_migrations_demo -f /tmp/ems_backup.dump
psql -d postgres -c "CREATE DATABASE ems_restore_test"
pg_restore -d ems_restore_test /tmp/ems_backup.dump
psql -d ems_restore_test -Atc "SELECT count(*) FROM employees"
# Azure SQL (tumhari subscription mein):
az sql db restore -g rg-ems-prod -s sql-ems-prod -n EmsDb --dest-name EmsDb-drill --time "2026-12-13T03:00:00Z"
az sql failover-group set-primary -g rg-ems-dr -s sql-ems-dr -n fog-ems
```

## 11. Expected output

DR comparison — **real run** (numbers illustrative inputs hain, script ka logic real):

```terminal
#! recorded: scripts/rto_rpo.py (samples/ems-advanced), academy workspace, 13 Dec 2026
$ python3 scripts/rto_rpo.py 30 5
Target: RTO <= 30 min, RPO <= 5 min
  NO  Backup & restore (nightly backup, new region rebuild)      RTO    480m  RPO   1440m  cost x1
  NO  Azure SQL PITR + IaC redeploy in same region               RTO     60m  RPO     10m  cost x1.2
  NO  Pilot light (IaC + geo-replicated DB, scaled-down AKS)     RTO     45m  RPO      5m  cost x1.8
  OK  Warm standby (2nd region running small, failover group)    RTO     15m  RPO      1m  cost x2.5
  OK  Active-active (2 regions serving traffic)                  RTO      2m  RPO    0.1m  cost x3.5
Sabse sasta option jo target poora kare: Warm standby (2nd region running small, failover group) (cost x2.5)
```

Restore drill — **real run** (PostgreSQL 16.15; pichle lesson ka migrated `employees` table):

```terminal
#! recorded: pg_dump/pg_restore drill on PostgreSQL 16.15, academy workspace, 13 Dec 2026
$ cd /tmp
$ psql -q -d postgres -c "DROP DATABASE IF EXISTS ems_restore_test"
NOTICE:  database "ems_restore_test" does not exist, skipping
$ pg_dump -Fc -d ems_migrations_demo -f /tmp/ems_backup.dump && ls -l /tmp/ems_backup.dump | awk '{print $5, "bytes"}'
2363 bytes
$ psql -q -d postgres -c "CREATE DATABASE ems_restore_test"
$ pg_restore -d ems_restore_test /tmp/ems_backup.dump; echo "restore exit=$?"
restore exit=0
$ psql -d ems_restore_test -Atc "SELECT count(*) || ' employees restored, phone_number column: ' || (SELECT count(*) FROM information_schema.columns WHERE table_name='employees' AND column_name='phone_number') FROM employees"
4 employees restored, phone_number column: 1
```

Drill ka asli point: sirf "backup file bani" nahi — **naye database mein restore karke data aur schema verify** kiya (4 rows, contracted schema with `phone_number`). Production drill mein app smoke test bhi us restored copy pe, aur poore process ka time = measured RTO.

## 12. Common errors and solutions

```callout-mistake
Galti: Backups roz bante the, restore kabhi try nahi kiya — disaster pe file corrupt/incomplete
Kyun: Untested backup.
Solution: Scheduled restore drills, automated verification queries, time measure.
```

```callout-mistake
Galti: Multi-region plan, lekin secrets/Key Vault aur container images sirf primary region mein
Kyun: Failover ke baad app start hi nahi hui (image pull / secret fetch fail).
Solution: ACR geo-replication (Premium), Key Vault strategy secondary ke liye, dependencies ki poori list DR runbook mein.
```

```callout-mistake
Galti: Geo-replication ko "backup" maan liya
Kyun: Galat `DELETE` bhi turant secondary pe replicate ho jaata hai.
Solution: Replication (availability) + PITR/LTR/immutable backups (data protection) dono.
```

## 13. Industry-level usage

- Tiered services: Tier-0 (payments/payroll) warm/active, Tier-2 (reports) backup & restore.
- Azure Well-Architected reliability pillar reviews; failure mode analysis per component.
- Quarterly DR drills audit requirement (finance/healthcare).
- Ransomware-aware backups: immutable vaults, separate tenant/subscription for backups.

## 14. Best practices

- RTO/RPO business ke saath, per service.
- Zones by default; regions jahan RTO/RPO maange.
- Replication + backups dono; immutable copy.
- IaC + GitOps se rebuildable infra.
- Runbooks + regular drills, measured RTO/RPO.
- Dependencies (DNS, secrets, images, identity) DR plan mein.

## 15. Beginner interview questions

### Q1. HA aur DR mein farak?
HA chhoti failures automatically jhelta hai (zones, replicas); DR badi failure (region, corruption) ke baad recovery karta hai.

### Q2. RTO aur RPO kya hain?
RTO: service wapas aane ka max time; RPO: max acceptable data loss (time ke roop mein).

### Q3. Availability zone kya hai?
Ek Azure region ke andar physically alag datacenter(s) with independent power/cooling/network.

### Q4. Backup test kyun zaroori hai?
Bina restore test ke pata nahi backup kaam karega; drill RTO bhi measure karta hai.

## 16. Advanced interview questions

### Q1. Warm standby vs pilot light trade-off?
Pilot light sasta (compute minimal) lekin RTO zyada (scale up, warm-up); warm standby running stack — RTO minutes, cost zyada; dono mein data geo-replicated.

### Q2. Azure SQL failover group ke saath app kaise design karoge?
Listener endpoint connection string mein, retry logic (transient faults), read-only routing secondary pe reports ke liye, failover policy aur grace period RPO ke hisaab se, DR drills mein planned failover.

### Q3. Kubernetes cluster ka DR?
Cluster disposable: IaC se naya cluster + GitOps sync; stateful data managed services pe ya Velero se PV snapshots; secrets external (Key Vault); DNS/Front Door switch.

## 17. Hands-on assignment

- [ ] EMS ke teen services (payroll, employee search, reports) ke liye RTO/RPO decide karo aur `rto_rpo.py` se strategies chuno.
- [ ] Postgres/Docker pe backup → restore drill karo aur time measure karo.
- [ ] Azure SQL (free offer) pe PITR restore try karo.
- [ ] Ek DR runbook likho: roles, steps, communication, rollback.

## 18. Revision notes

- HA (automatic, small failures) vs DR (big failures, recovery).
- RTO = time, RPO = data loss.
- Strategies: backup/restore → pilot light → warm standby → active-active.
- Azure: zones, SQL PITR + failover groups, Front Door, Velero/Azure Backup.
- Real: rto_rpo.py → warm standby for 30m/5m; pg_dump/restore drill verified 4 rows.
- Replication ≠ backup; drills mandatory.
