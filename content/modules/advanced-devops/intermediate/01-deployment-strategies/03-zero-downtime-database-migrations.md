---
slug: zero-downtime-database-migrations
title: Zero-downtime database migrations — expand/contract, EF Core bundles aur rollback-safe schema changes
module: advanced-devops
difficulty: intermediate
order: 3
estimatedMinutes: 60
prerequisites: [progressive-delivery-with-argo-rollouts, azure-sql-database]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying
  - https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/managing
  - https://martinfowler.com/bliki/ParallelChange.html
  - https://www.postgresql.org/docs/16/sql-createtrigger.html
  - https://learn.microsoft.com/en-us/sql/relational-databases/tables/rename-columns-database-engine
lastVerified: 2026-12-13
---

## 1. What is it?

Rolling update, blue-green, canary — sab mein **purana aur naya app version ek saath chalte hain**, aur dono **same database** use karte hain. Agar naya version deploy ke saath DB column rename/drop kar de, to purane pods (jo abhi traffic le rahe hain) turant crash. Aur rollback bhi impossible — purana version naye schema ke saath nahi chal sakta.

**Expand/contract** (parallel change) pattern se schema change teen phases mein:

1. **Expand** — naya structure add karo **bina purana tode** (naya column/table, dono sync). Dono app versions kaam karte hain.
2. **Migrate** — app ka naya version deploy (canary → 100%), data backfill; rollback window ke dauraan purana version bhi chal sakta hai.
3. **Contract** — sab naye version pe stable hone ke baad (alag release!) purana column/trigger hatao.

Is lesson ka demo **real** hai: PostgreSQL 16.15 pe EMS `employees.mobile` → `phone_number` rename, jahan "old app" aur "new app" dono expand phase mein likhte hain aur data consistent rehta hai. (EMS production Azure SQL/SQL Server hai — pattern same, syntax alag; SQL Server equivalents section 6 mein.)

## 2. Why do we need it?

- `ALTER TABLE ... RENAME COLUMN` ek second mein ho jaata hai — aur usi second mein purane pods ki queries fail.
- Lambi migrations (bade table pe index/backfill) table lock karke poori app rok sakti hain.
- DB rollback (down migration) aksar data loss wala hota hai — production mein practically use nahi hota.
- DB2/SQL Server legacy systems mein downtime windows mehenge aur rare hain.

## 3. What problem does it solve?

1. **Mixed-version compatibility** — rolling/canary ke dauraan.
2. **Safe rollback** — app rollback ke liye schema rollback zaroori nahi.
3. **No big-bang locks** — batched backfills, online index operations.
4. **Decoupled releases** — schema change aur code change alag releases.
5. **Auditability** — migrations versioned, reviewed, idempotent.

## 4. Simple Hinglish explanation

**Common changes aur safe tareeka:**

| Change | Unsafe (ek step) | Safe (expand/contract) |
| --- | --- | --- |
| Column rename | `RENAME COLUMN` | Naya column + sync (trigger/dual-write) + backfill → app switch → purana drop |
| Column drop | `DROP COLUMN` same release | App pehle use band kare (release N), drop release N+1 |
| NOT NULL add | Seedha constraint | Nullable add → backfill → app likhe → constraint (validate) |
| Table split | Ek migration | Naya table + dual write → read switch → purana hatao |
| Index on bada table | Normal create (lock) | `CREATE INDEX CONCURRENTLY` (Postgres) / `ONLINE = ON` (SQL Server Enterprise/Azure SQL) |

**Sync kaise karein (expand ke dauraan):**

- **DB trigger** — app code badle bina dono columns sync (demo yahi karta hai). Simple, lekin logic DB mein chhupta hai — contract mein hatana yaad rakho.
- **Dual-write in app** — naya version dono columns likhe; purana version sirf purana — backfill job baaki sambhale.
- **Computed column / view** — kuch cases mein.

**EF Core ke saath:**

- `dotnet ef migrations add AddPhoneNumber` — expand migration; contract alag migration, alag release.
- Production apply: app startup mein `Database.Migrate()` **nahi** (Kubernetes module — multiple replicas race). Use **migration bundle**: `dotnet ef migrations bundle --self-contained -r linux-x64` → `efbundle` executable, Kubernetes Job / pipeline step se ek baar chalao, ya idempotent SQL script (`dotnet ef migrations script --idempotent`) DBA review ke saath.
- EF Core rename detect karke `RenameColumn` generate karta hai — expand/contract ke liye isse manually do steps mein todna padta hai.

## 5. Normal-life example

```analogy
Office ka naya phone number lena hai                         → column rename
Galat: purana number band, naya shuru same din               → RENAME in one release (calls fail)
Sahi: naya number lo, purane pe aayi calls naye pe forward    → expand (trigger sync)
Business cards, website dheere-dheere update                  → app versions migrate
6 mahine baad purana number band                              → contract
```

Farak: phone forward kuch din chal sakta hai; DB trigger/dual-write ka extra load aur complexity hai — contract ko bhoolna nahi.

## 6. Software development example

Expand (`samples/ems-advanced/db-migrations/001_expand.sql`, PostgreSQL):

```sql
ALTER TABLE employees ADD COLUMN phone_number text;
UPDATE employees SET phone_number = mobile WHERE phone_number IS NULL;   -- badi table pe batches

CREATE FUNCTION employees_sync_phone() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.phone_number := COALESCE(NEW.phone_number, NEW.mobile);
        NEW.mobile       := COALESCE(NEW.mobile, NEW.phone_number);
    ELSIF NEW.phone_number IS DISTINCT FROM OLD.phone_number THEN
        NEW.mobile := NEW.phone_number;            -- naya app ne likha
    ELSIF NEW.mobile IS DISTINCT FROM OLD.mobile THEN
        NEW.phone_number := NEW.mobile;            -- purane app ne likha
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_employees_sync_phone BEFORE INSERT OR UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION employees_sync_phone();
```

Contract (`002_contract.sql`) — alag release mein: trigger, function, `mobile` column drop.

SQL Server / Azure SQL equivalent (concept, yahan test nahi hua): `ALTER TABLE dbo.Employees ADD PhoneNumber nvarchar(20) NULL;` + batched `UPDATE TOP (5000) ...` loop + `AFTER INSERT, UPDATE` trigger using `inserted`/`deleted` tables (recursion se bachne ke liye `TRIGGER_NESTLEVEL()` check), contract mein `DROP TRIGGER`, `ALTER TABLE ... DROP COLUMN Mobile`.

EF Core bundle Job (Kubernetes module ka pattern):

```bash
dotnet ef migrations bundle --project src/Ems.Data --self-contained -r linux-x64 -o efbundle
./efbundle --connection "$EMS_DB_CONNECTION"
```

## 7. Architecture diagram

Diagram teen releases mein schema aur app versions ka timeline dikhata hai.

```mermaid
flowchart LR
    R0["Release N: app v1.4 uses mobile"] --> E["Expand migration: + phone_number, backfill, sync trigger"]
    E --> R1["Release N+1: canary v1.5 uses phone_number; v1.4 still running — both OK"]
    R1 -->|"100% v1.5 + rollback window over"| C["Contract migration: drop trigger + mobile"]
    C --> R2["Release N+2: only phone_number"]
    R1 -.->|"rollback to v1.4 safe (mobile still synced)"| R0
```

## 8. Step-by-step working process

```visual-steps
1. Change ko classify karo: additive (safe) ya destructive (expand/contract chahiye)
2. Expand migration likho (nullable column, sync, batched backfill); staging pe dono versions ke saath test
3. Migration Job/pipeline step se apply (app deploy se pehle)
4. App canary/rolling — dono versions verify; rollback test karo
5. Rollback window (din/hafte) ke baad contract migration — alag PR, alag release
6. Monitoring: query latency, locks, trigger overhead
```

## 9. Installation and configuration

- EF Core tools: `dotnet tool install --global dotnet-ef`; bundles ke liye same.
- Migration tools alternatives: DbUp, Flyway (Redgate; community edition free), Liquibase (open source core), SQL Server Data Tools (dacpac) — DB2 ke liye Flyway/Liquibase support available (editions check karo).
- Azure SQL: online index operations supported; long backfills ke liye batching + `WAITFOR DELAY`.
- PostgreSQL 16 demo: Ubuntu package (is workspace mein real), `psql` client.

## 10. Practical commands and code

Poora demo ek script se — baseline → expand → dono app versions likhte hain → contract:

```bash
cd db-migrations
./run_demo.sh
# Script ke andar:
#   psql -d ems_migrations_demo -f 000_baseline.sql
#   psql -d ems_migrations_demo -f 001_expand.sql
#   psql -d ems_migrations_demo -f demo.sql        (v1.4 aur v1.5 dono insert/update)
#   psql -d ems_migrations_demo -f 002_contract.sql
#   psql -d ems_migrations_demo -c '\d employees'
```

## 11. Expected output

**Real run** (PostgreSQL 16.15, Ubuntu package):

```terminal
#! recorded: db-migrations/run_demo.sh on PostgreSQL 16.15 (academy workspace), 13 Dec 2026
$ cd ems-advanced/db-migrations
$ ./run_demo.sh
NOTICE:  database "ems_migrations_demo" does not exist, skipping
--- v1.4 (old app) insert: sirf mobile
--- v1.5 (new app) insert: sirf phone_number
--- v1.4 update via mobile, v1.5 update via phone_number
 id |  full_name   |   mobile   | phone_number 
----+--------------+------------+--------------
  1 | Asha Verma   | 9999900001 | 9999900001
  2 | Ravi Kumar   | 9999900002 | 9999900002
  3 | Old App User | 9810000003 | 9810000003
  4 | New App User | 9810000004 | 9810000004
(4 rows)

                           Table "public.employees"
    Column    |  Type   | Collation | Nullable |           Default            
--------------+---------+-----------+----------+------------------------------
 id           | integer |           | not null | generated always as identity
 full_name    | text    |           | not null | 
 phone_number | text    |           |          | 
Indexes:
    "employees_pkey" PRIMARY KEY, btree (id)
```

Padhna seekho:

- Row 3: purane app ne sirf `mobile` diya → trigger ne `phone_number` bhar diya.
- Row 4: naye app ne sirf `phone_number` diya → `mobile` bhi bhar gaya (purana app isse padh sakta hai).
- Row 1 (old app ne `mobile` update kiya) aur row 2 (new app ne `phone_number` update kiya) — dono columns sync.
- Contract ke baad table mein sirf `phone_number` — clean.

Expand phase ke dauraan koi bhi app version (rollback samet) sahi data dekhta hai — yahi zero-downtime ka core.

## 12. Common errors and solutions

```callout-mistake
Galti: EF Core migration jisme RenameColumn hai, same release mein deploy
Kyun: Rolling update ke dauraan purane pods "invalid column name 'Mobile'" se fail.
Solution: Migration ko expand (add + sync) aur contract (drop) mein manually split.
```

```callout-mistake
Galti: 2 crore rows pe ek `UPDATE` backfill
Kyun: Lambi transaction, locks, log growth, replication lag.
Solution: Batches (5k–50k rows), commit per batch, off-peak, progress tracking.
```

```callout-mistake
Galti: Contract migration bhool gaye — trigger saalon chalta raha
Kyun: Expand ke baad "kaam ho gaya" maan liya.
Solution: Expand PR mein hi contract ticket + date; checklist.
```

## 13. Industry-level usage

- Expand/contract (parallel change) continuous delivery wali teams ka standard.
- Schema changes separate PRs/releases, DBA review, automated idempotent scripts.
- Online schema change tools (gh-ost for MySQL, pg_repack), Azure SQL online operations.
- Feature flags + DB: naya code path flag ke peeche, schema pehle ready.

## 14. Best practices

- Har release backward-compatible schema ke saath.
- Destructive changes hamesha alag, baad wali release mein.
- Migrations app startup mein nahi — Job/pipeline, ek baar.
- Batched backfills; locks monitor.
- Down migrations pe bharosa nahi — forward fixes.
- Staging pe mixed-version test (old + new pods).

## 15. Beginner interview questions

### Q1. Expand/contract pattern kya hai?
Schema change ko backward-compatible expand, app migration, aur baad mein contract (purana hatana) mein todna.

### Q2. Rolling update mein column rename kyun problem hai?
Purane aur naye pods ek saath chalte hain; rename se purane pods ki queries fail.

### Q3. EF Core migrations production mein kaise apply karein?
Migration bundle ya idempotent script, Job/pipeline step se ek baar — app startup mein nahi.

### Q4. Contract kab karte hain?
Jab sab traffic naye version pe ho aur rollback window khatam ho.

## 16. Advanced interview questions

### Q1. Trigger vs app dual-write — trade-offs?
Trigger: app change nahi, consistent, lekin hidden logic aur write overhead, DB-specific. Dual-write: explicit, testable, lekin purane version ko cover nahi karta (backfill chahiye) aur partial failure handling.

### Q2. NOT NULL column bina downtime kaise add karoge?
Nullable add → app likhna shuru (default) → batched backfill → constraint add (Postgres `NOT VALID` phir `VALIDATE`, SQL Server `WITH NOCHECK` considerations) → app assume kare.

### Q3. Blue-green ke saath DB migration?
Shared DB pe expand pehle (dono colors compatible), switch, rollback window, contract; separate DBs ke saath replication/sync complex — mostly avoid.

## 17. Hands-on assignment

- [ ] `run_demo.sh` chalao (Postgres/Docker) aur output match karo.
- [ ] SQL Server/Azure SQL ke liye same expand trigger likho (`inserted`/`deleted`) aur test karo.
- [ ] EF Core mein `RenameColumn` migration ko do migrations mein split karo.
- [ ] Ek 1 lakh rows ke table pe batched backfill script likho aur time measure karo.

## 18. Revision notes

- Mixed versions + same DB → schema backward-compatible hona chahiye.
- Expand (add + sync + backfill) → migrate (app) → contract (drop) — alag releases.
- Real Postgres demo: old/new app writes dono columns sync; contract ke baad sirf phone_number.
- EF Core: bundles/idempotent scripts via Job; rename ko split karo.
- Batched backfills, online indexes, contract ticket.
