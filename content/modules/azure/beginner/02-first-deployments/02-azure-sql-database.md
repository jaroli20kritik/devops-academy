---
slug: azure-sql-database
title: Azure SQL Database — free offer, Entra-only auth, firewall aur EF Core migrations
module: azure
difficulty: beginner
order: 2
estimatedMinutes: 55
prerequisites: [app-service-for-aspnet-core, connect-sql-server-and-db2]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/azure-sql/database/free-offer
  - https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication
  - https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview
  - https://learn.microsoft.com/en-us/sql/connect/ado-net/sql/azure-active-directory-authentication
  - https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure SQL Database** = managed SQL Server engine (PaaS). Backups, patching, high availability, point-in-time restore Azure karta hai; tum database, schema, queries, security config.

Do resources:

- **Logical SQL server** (`sql-ems-stg-xxxx.database.windows.net`) — login / auth settings, firewall, admin. Ye VM nahi, ek management boundary hai.
- **Database** (`emsdb`) — tier choose: **vCore** (General Purpose / Business Critical / Hyperscale; provisioned ya **serverless**) ya purana **DTU** model.

EMS ke liye (Dec 2026 verified):

- **Free offer** — har subscription mein 10 General Purpose **serverless** databases tak, har DB ko har mahine 100,000 vCore-seconds + 32 GB data + 32 GB backup free; limit khatam hone pe **auto-pause** (agle mahine tak) ya **continue with charges**.
- **Microsoft Entra-only authentication** — SQL logins / passwords band; users, groups aur **managed identities** se login.

DB2: Azure pe DB2 ka koi PaaS equivalent nahi — EMS ka DB2 on-prem rahega (hybrid connectivity production lesson mein) ya Azure VMs pe IBM ka DB2 (IaaS, licensing IBM se).

## 2. Why do we need it?

- On-prem SQL Server ki patching, backup jobs, HA cluster — DBA ka bada time.
- Dev / staging DB ke liye pura server licence aur VM mehenga — free offer / serverless sasta.
- Connection strings mein `sa` password — sabse common security finding.
- Restore drill: "kal 3 baje ka data chahiye" — PITR ek command.

## 3. What problem does it solve?

1. **Managed ops** → backups (PITR, default retention 7 din, configurable), patching, HA built-in.
2. **Cost fit** → serverless auto-pause, free offer.
3. **Passwordless security** → Entra-only auth + managed identity.
4. **Same SQL Server skills** → T-SQL, SSMS, EF Core wahi.

## 4. Simple Hinglish explanation

**Serverless:** compute min–max vCores ke beech auto-scale; inactivity ke baad (autoPauseDelay, jaise 60 min) **pause** — tab sirf storage ka charge. Pehli query pe resume (kuch seconds delay). Dev / staging ke liye perfect, latency-sensitive prod ke liye provisioned better.

**Networking:** default mein server public endpoint pe hota hai lekin **firewall** sab block karta hai. Rules: specific IPs (tumhara office / laptop), "Allow Azure services" (0.0.0.0 rule — **saare** Azure customers ke services ke liye khulta hai, sirf tumhare nahi — dev mein ok, prod mein **private endpoint**).

**Entra auth flow:** admin = Entra **group** (`ems-sql-admins`). App ke liye managed identity ko DB ke andar contained user banao:

```sql
CREATE USER [ems-stg-api-id] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [ems-stg-api-id];
ALTER ROLE db_datawriter ADD MEMBER [ems-stg-api-id];
```

Connection string (Microsoft.Data.SqlClient) — password nahi:

```text
Server=tcp:sql-ems-stg-xxxx.database.windows.net,1433;Database=emsdb;
Authentication=Active Directory Managed Identity;User Id=<user-assigned identity client id>;Encrypt=True;
```

Local dev mein `Authentication=Active Directory Default` — Visual Studio / `az login` ka account use hota hai.

**Migrations:** EF Core `dotnet ef migrations bundle` se ek executable bundle banao, pipeline mein Entra identity ke saath chalao — app startup pe `Database.Migrate()` prod mein avoid (kai instances race karte hain).

## 5. Normal-life example

```analogy
Apna generator, diesel, mechanic                    → On-prem SQL Server
Bijli company ka connection (meter, maintenance unki) → Azure SQL Database
Bijli tabhi jab switch on                            → Serverless auto-pause / resume
Society gate pe sirf ID card se entry (no password)   → Entra-only auth
"Sab delivery wale aa sakte hain" ka board            → Allow Azure services (0.0.0.0) rule
Private gali jo sirf society walon ke liye            → Private endpoint
```

Farak: bijli cut pe tum generator laga sakte ho; managed DB ka control plane Azure ka hai — maintenance windows aur SLAs ke hisaab se plan karna padta hai.

## 6. Software development example

EMS ka SQL module (`samples/ems-azure/infra/modules/sql.bicep`):

```bicep
resource server 'Microsoft.Sql/servers@2025-01-01' = {
  name: serverName
  location: location
  properties: {
    minimalTlsVersion: '1.2'
    administrators: {
      administratorType: 'ActiveDirectory'
      azureADOnlyAuthentication: true
      login: sqlAdminGroupName
      sid: sqlAdminGroupObjectId
      tenantId: subscription().tenantId
      principalType: 'Group'
    }
  }
}

resource db 'Microsoft.Sql/servers/databases@2025-01-01' = {
  parent: server
  name: databaseName
  location: location
  sku: { name: 'GP_S_Gen5_1', tier: 'GeneralPurpose' }
  properties: {
    useFreeLimit: true
    freeLimitExhaustionBehavior: 'AutoPause'
    autoPauseDelay: 60
    minCapacity: json('0.5')
  }
}
```

`GP_S_Gen5_1` = General Purpose, **S**erverless, Gen5 hardware, max 1 vCore.

EF Core migration bundle (CI mein):

```bash
dotnet ef migrations bundle --project src/Ems.Infrastructure --startup-project src/Ems.Api -o efbundle --self-contained -r linux-x64
./efbundle --connection "Server=tcp:sql-ems-stg-xxxx.database.windows.net,1433;Database=emsdb;Authentication=Active Directory Default;Encrypt=True;"
```

(GitHub Actions mein `azure/login` OIDC ke baad `Active Directory Default` us identity se token le leta hai — identity ko DB mein `db_ddladmin` jaisa role chahiye.)

## 7. Architecture diagram

```mermaid
flowchart LR
    App["Container App / App Service (managed identity)"] -->|"Entra token, TLS 1.2"| FW{"Firewall / private endpoint"}
    Dev["Developer (az login / VS account)"] -->|"Active Directory Default"| FW
    CI["GitHub Actions (OIDC) → EF migration bundle"] --> FW
    FW --> SRV["Logical server sql-ems-stg (Entra-only auth, admin = ems-sql-admins group)"]
    SRV --> DB[("emsdb: GP serverless, free offer, auto-pause")]
    DB --> BK["Automatic backups → point-in-time restore"]
```

Koi bhi password nahi — sab Entra tokens; network access firewall / private endpoint se.

## 8. Step-by-step working process

```visual-steps
1. Entra group `ems-sql-admins` banao (DBA / leads), apne aap ko add karo
2. SQL server Entra-only auth ke saath (Bicep / CLI), admin = woh group
3. Database: serverless GP, free offer apply (portal mein "Free offer applied" banner / Bicep useFreeLimit)
4. Firewall: apna client IP (dev); app ke liye "Allow Azure services" (stg) ya private endpoint (prod)
5. SSMS / Azure Data Studio / VS se Entra (MFA) login karke connect
6. App identity ke liye `CREATE USER ... FROM EXTERNAL PROVIDER` + roles
7. EF migrations bundle pipeline se apply
8. Metrics mein "Free amount remaining" pe alert (10% bachne pe)
```

## 9. Installation and configuration

- Tools: SSMS (Windows), VS Code ka MSSQL extension, `sqlcmd` (go-sqlcmd) — sab Entra auth support karte hain.
- CLI: `az sql server create --enable-ad-only-auth --external-admin-principal-type Group ...`, `az sql db create ... --use-free-limit --free-limit-exhaustion-behavior AutoPause` (flags CLI 2.94 mein hain — pichle lesson ka recorded help output).
- Free offer region: subscription ke saare free DBs **ek region** mein (pehle DB ka region lock ho jaata hai — Microsoft blog).
- Backups: PITR default retention 7 din (1–35 configurable), long-term retention alag.

## 10. Practical commands and code

SQL module ko build karke ARM mein security / free-offer settings verify karna:

```terminal
$ bicep build modules/sql.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=R.values() if isinstance(R,dict) else R;[print(r['type'], r['apiVersion'], json.dumps({k:v for k,v in r.get('properties',{}).items() if k in ('administrators','minimalTlsVersion','useFreeLimit','freeLimitExhaustionBehavior','autoPauseDelay','startIpAddress')}), r.get('sku','')) for r in R]"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 build of modules/sql.bicep (course workspace), 12 Dec 2026
$ bicep build modules/sql.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=R.values() if isinstance(R,dict) else R;[print(r['type'], r['apiVersion'], json.dumps({k:v for k,v in r.get('properties',{}).items() if k in ('administrators','minimalTlsVersion','useFreeLimit','freeLimitExhaustionBehavior','autoPauseDelay','startIpAddress')}), r.get('sku','')) for r in R]"
Microsoft.Sql/servers 2025-01-01 {"minimalTlsVersion": "1.2", "administrators": {"administratorType": "ActiveDirectory", "azureADOnlyAuthentication": true, "login": "[parameters('sqlAdminGroupName')]", "sid": "[parameters('sqlAdminGroupObjectId')]", "tenantId": "[subscription().tenantId]", "principalType": "Group"}} 
Microsoft.Sql/servers/firewallRules 2025-01-01 {"startIpAddress": "0.0.0.0"} 
Microsoft.Sql/servers/databases 2025-01-01 {"useFreeLimit": true, "freeLimitExhaustionBehavior": "AutoPause", "autoPauseDelay": 60} {'name': 'GP_S_Gen5_1', 'tier': 'GeneralPurpose'}
```

ARM mein dikh raha hai: Entra-only auth (`azureADOnlyAuthentication: true`, koi `administratorLoginPassword` nahi), TLS 1.2, free offer + auto-pause. `0.0.0.0` firewall rule = "Allow Azure services" — staging ke liye; production design mein private endpoint (advanced lesson).

App ka pehla connect (SIMULATED):

```terminal
$ az containerapp logs show -g rg-ems-stg -n ems-stg-api --tail 3
info: Ems.Api[0] Database connection OK (Azure SQL, Active Directory Managed Identity)
```

## 12. Common errors and solutions

```callout-mistake
Error: "Login failed for user '<token-identified principal>'"
Kyun: Managed identity ka contained user DB mein nahi bana, ya roles nahi diye.
Solution: Entra admin se `CREATE USER [<identity-name>] FROM EXTERNAL PROVIDER` + roles.
```

```callout-mistake
Error: "Cannot open server ... requested by the login. Client with IP address ... is not allowed"
Kyun: Firewall mein tumhara IP nahi.
Solution: `az sql server firewall-rule create` (dev IP) ya VPN / private endpoint.
```

```callout-mistake
Galti: Free DB pe CI ke integration tests 24×7 — mahine ke beech DB pause
Kyun: 100,000 vCore-seconds jaldi khatam, exhaustion behaviour AutoPause.
Solution: "Free amount remaining" alert, tests ke liye container SQL Server (GitHub Actions service container), ya paid tier.
```

## 13. Industry-level usage

- Most .NET migrations: SQL Server → Azure SQL Database (compatibility check Azure Migrate / DMA se); instance-level features chahiye (SQL Agent, cross-DB) to Azure SQL Managed Instance.
- Entra-only auth + managed identity enterprise security baseline mein.
- Prod: zone redundancy, failover groups (geo DR), private endpoints, auditing to Log Analytics, Defender for SQL.
- Hyperscale badi databases (100 TB+ scale) ke liye.

## 14. Best practices

- Entra-only auth; admin = group, individual nahi.
- Managed identity se apps; least-privilege DB roles.
- Dev / staging serverless + auto-pause; prod sizing load test se.
- Private endpoint prod mein, "Allow Azure services" avoid.
- Migrations pipeline se (bundle), startup pe nahi.
- Restore drill (PITR) quarterly.

## 15. Beginner interview questions

### Q1. Azure SQL Database kis type ki service hai?
PaaS — managed SQL Server engine database.

### Q2. Serverless tier ka fayda?
Auto-scale aur auto-pause — idle pe compute charge nahi.

### Q3. Entra-only authentication kya hai?
SQL logins / passwords disable; sirf Microsoft Entra identities se login.

### Q4. Managed identity ko DB access kaise dete ho?
`CREATE USER [name] FROM EXTERNAL PROVIDER` aur DB roles assign.

## 16. Advanced interview questions

### Q1. Azure SQL Database vs Managed Instance vs SQL Server on VM?
DB: single database PaaS, sabse kam ops. MI: near-100% SQL Server compatibility (Agent, cross-DB, CLR), VNet-native. VM: full control, sab ops tumhare. Choose by compatibility needs aur ops capacity.

### Q2. "Allow Azure services" firewall rule risky kyun?
Ye saare Azure customers ke Azure-hosted IPs se connection allow karta hai (auth phir bhi chahiye) — network layer pe broad. Private endpoint / VNet rules se sirf apne network.

### Q3. Multiple app instances ke saath EF migrations kaise safely chalaoge?
Ek pipeline step (bundle / idempotent SQL script) deploy se pehle, ek identity ke saath; app startup pe migrate nahi; backward-compatible migrations (expand / contract) taaki purana aur naya version dono chal sakein during rollout.

## 17. Hands-on assignment

- [ ] `sql.bicep` build karke ARM properties padho
- [ ] (Account ho to) free offer serverless DB Entra-only auth ke saath banao
- [ ] SSMS / VS Code se Entra login karke EMS schema banao (migration bundle)
- [ ] App identity ka contained user + roles
- [ ] "Free amount remaining" metric alert

## 18. Revision notes

- Logical server + database; vCore (GP / BC / Hyperscale; serverless) ya DTU
- Free offer: 10 DBs / subscription, 100k vCore-s + 32 GB + 32 GB backup / month; AutoPause ya continue
- Entra-only auth; admin = group; managed identity contained users
- Connection: `Authentication=Active Directory Managed Identity` (app), `Active Directory Default` (dev / CI)
- Firewall: client IP; 0.0.0.0 = Allow Azure services (broad); prod = private endpoint
- Migrations: EF bundle in pipeline
- DB2: Azure PaaS nahi — on-prem / VM
