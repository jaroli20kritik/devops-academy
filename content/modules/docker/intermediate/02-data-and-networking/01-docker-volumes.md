---
slug: docker-volumes
title: Docker Volumes — data ko permanent rakhna
module: docker
difficulty: intermediate
order: 1
estimatedMinutes: 45
prerequisites: [images-and-containers, essential-docker-commands]
projectStep: null
officialDocs:
  - https://docs.docker.com/engine/storage/volumes/
  - https://docs.docker.com/engine/storage/bind-mounts/
  - https://learn.microsoft.com/en-us/sql/linux/quickstart-install-connect-docker
lastVerified: 2026-12-10
---

## 1. What is it?

Container ki writable layer container ke saath delete ho jati hai. Data ko container ki life se alag (permanent) rakhne ke Docker teen tareeke deta hai:

| Type | Kya hai | Kab use karein |
| --- | --- | --- |
| **Named volume** | Docker-managed storage, naam se (`sqldata`) | Database data, production-like persistent data |
| **Bind mount** | Host ka koi folder seedha container mein (`C:\code\ems` → `/src`) | Local development: source code, config files |
| **tmpfs mount** | Sirf memory mein, disk pe kabhi nahi | Temporary sensitive files (Linux containers) |

Volume ko container ke ek path pe **mount** kiya jata hai, jaise `-v sqldata:/var/opt/mssql`. Container us path pe jo likhta hai wo volume mein jata hai.

## 2. Why do we need it?

SQL Server ko container mein chalaya, EMS ke 500 employees insert kiye, phir `docker rm` — sab data gayab. Microsoft ki SQL Server container documentation bhi warning deti hai ki container remove karne pe uska data permanently delete ho jata hai, jab tak persistence ya backup use na karo.

Volumes isliye zaroori hain:

- Database containers upgrade karne ke liye (naya image, purana data).
- Container crash / recreate hone pe data bachane ke liye.
- Development mein code edit karke bina rebuild ke result dekhne ke liye (bind mount).

## 3. What problem does it solve?

1. **Data loss** — container delete hone pe bhi volume rehta hai.
2. **Upgrade** — `mssql/server:2022-latest` se naye version pe jaana: purana container hatao, naya same volume ke saath chalao.
3. **Sharing** — ek volume multiple containers mount kar sakte hain (dhyan se — concurrent writes app ko handle karne honge).
4. **Performance** — writable layer (copy-on-write) heavy writes ke liye slow hai; volumes directly host filesystem pe likhte hain.

## 4. Simple Hinglish explanation

Container ko ek **hotel room** samjho. Room mein aap jo bhi rakhte ho, checkout pe housekeeping saaf kar deti hai (container delete = writable layer delete). Important saamaan ke liye hotel ka **locker** use karte ho — room badlo, locker wahi rehta hai. **Named volume = locker.**

**Bind mount** aisa hai jaise aap apna ghar ka almirah hotel room mein le aaye — room mein jo rakha, wo asal mein aapke ghar ke almirah mein hai. Host folder aur container path **ek hi jagah** hain: host pe file edit karo, container turant dekhta hai.

Syntax do tarah ke:

- Short: `-v sqldata:/var/opt/mssql` (left side naam ho to named volume, path ho to bind mount)
- Long (clear, recommended): `--mount type=volume,source=sqldata,target=/var/opt/mssql`

Named volumes Docker Desktop pe WSL 2 ke Linux filesystem mein rehte hain — Windows Explorer mein seedhe nahi dikhte, aur yahi theek hai (Docker manage karta hai).

## 5. Normal-life example

```analogy
Hotel (normal life)                           → Docker storage
Room ka saamaan (checkout pe saaf)            → Container writable layer
Hotel ka locker (room badlo, locker wahi)     → Named volume
Apna almirah room mein lana                   → Bind mount (host folder)
Room ka whiteboard (sirf stay tak, kahin save nahi) → tmpfs mount
Locker ka number                              → Volume ka naam (sqldata)
```

Farak ye hai ki hotel locker ek hi guest ka hota hai, lekin Docker volume ko kai containers ek saath mount kar sakte hain — isliye do SQL Server containers ko ek hi data volume pe kabhi mat chalana (data corrupt ho sakta hai).

## 6. Software development example

EMS ke liye SQL Server container, data volume ke saath:

```bash
docker volume create ems-sqldata

docker run -d --name ems-sql \
  -e "ACCEPT_EULA=Y" \
  -e "MSSQL_SA_PASSWORD=Ems_Dev_Pass123!" \
  -p 1433:1433 \
  -v ems-sqldata:/var/opt/mssql \
  mcr.microsoft.com/mssql/server:2022-latest
```

Ab Visual Studio ke SQL Server Object Explorer ya SSMS se `localhost,1433` (user `sa`) se connect karo, `EmsDb` banao, employees table mein data daalo. Phir:

```bash
docker rm -f ems-sql
# same command dobara (same volume)
```

Data wapas milega. SQL Server ka password policy yaad rakho: kam se kam 8 characters aur uppercase, lowercase, digits, symbols mein se teen types — warna container start hi nahi hoga (`docker logs` mein error dikhega).

Development mein **bind mount** ka example: `appsettings.Development.json` ko container mein mount karna taaki rebuild ke bina config badal sako:

```bash
docker run -d -p 5000:8080 \
  -v "${PWD}/src/Ems.Api/appsettings.Development.json:/app/appsettings.Development.json:ro" \
  -e ASPNETCORE_ENVIRONMENT=Development ems-api:local
```

`:ro` = read-only — container us file ko badal nahi sakta.

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph Host["Host (WSL 2 / Linux)"]
        V[("Named volume<br/>ems-sqldata<br/>(Docker managed)")]
        B["Host folder<br/>./src/Ems.Api/appsettings.Development.json"]
    end
    subgraph C1["Container: ems-sql"]
        P1["/var/opt/mssql<br/>(database files)"]
        W1["Writable layer<br/>(container ke saath delete)"]
    end
    subgraph C2["Container: ems-api"]
        P2["/app/appsettings.Development.json (ro)"]
    end
    V <--> P1
    B --> P2
```

SQL container ka `/var/opt/mssql` named volume pe hai — container delete ho, data volume mein bacha rehta hai. API container mein host ki ek file read-only bind mount hai. Baaki sab writable layer mein hai jo container ke saath jata hai.

## 8. Step-by-step working process

`docker run -v ems-sqldata:/var/opt/mssql ...` pe:

1. Docker check karta hai ki `ems-sqldata` volume hai; nahi hai to automatically bana deta hai.
2. Agar volume **khaali** hai aur image ke us path pe pehle se files hain, Docker un files ko volume mein copy kar deta hai (named volumes ka behaviour; bind mounts mein ye nahi hota — bind mount host folder se path ko dhak deta hai).
3. Container start; `/var/opt/mssql` pe likhi har file volume ke storage mein jati hai.
4. Container delete → volume untouched. `docker volume ls` mein dikhta rahega.
5. Volume tabhi delete hota hai jab aap explicitly `docker volume rm` ya `docker volume prune` karo (ya `docker rm -v` anonymous volumes ke liye).

## 9. Installation and configuration

Kuch install nahi. Docker Desktop pe bind mounts ke liye ek performance tip: Windows folder (`C:\...`) ko Linux container mein mount karna WSL 2 filesystem ke andar ke folder se slow hota hai, khaas kar bahut saari chhoti files (jaise `node_modules`) ke saath. Heavy development ke liye project ko WSL filesystem mein rakhna (`\\wsl$\Ubuntu\home\<user>\ems`) faster hota hai.

Backup ka simple tareeka (volume ko tar file mein):

```bash
docker run --rm -v ems-sqldata:/data -v "${PWD}:/backup" alpine tar czf /backup/ems-sqldata.tgz -C /data .
```

Database ke liye asli backup SQL Server ka apna `BACKUP DATABASE` command hai — file-level copy sirf jab SQL Server band ho tab safe hai.

## 10. Practical commands and code

```terminal
$ docker volume create ems-sqldata
$ docker volume ls
$ docker volume inspect ems-sqldata
```

`inspect` volume ka Mountpoint (Docker ke andar ka path) aur driver dikhata hai.

Data persistence prove karna (chhote example se):

```terminal
$ docker run --rm -v demo-data:/data alpine sh -c "echo 'Employee: Ravi' > /data/emp.txt"
$ docker run --rm -v demo-data:/data alpine cat /data/emp.txt
```

```code-explain
docker run --rm -v demo-data:/data alpine sh -c "echo ... > /data/emp.txt"
1. --rm                → container kaam ke baad delete
2. -v demo-data:/data  → demo-data named volume ko /data pe mount (nahi hai to ban jayega)
3. sh -c "..."         → shell command chalao: file likho
4. doosra container    → naya container, same volume — file wahan milti hai
```

SQL Server ke andar check (sqlcmd image ke andar `/opt/mssql-tools18/bin` mein hai):

```terminal
$ docker exec -it ems-sql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "Ems_Dev_Pass123!" -C -Q "SELECT name FROM sys.databases"
```

`-C` server certificate ko trust karta hai (local dev container ka self-signed certificate).

Cleanup:

```terminal
$ docker volume rm demo-data
$ docker volume prune
```

## 11. Expected output

`docker volume ls`:

```text
DRIVER    VOLUME NAME
local     ems-sqldata
local     demo-data
```

Doosre container ka `cat /data/emp.txt`:

```text
Employee: Ravi
```

Pehla container delete ho chuka tha, phir bhi file mili — volume ka proof.

sqlcmd query output (EmsDb banaya ho to):

```text
name
--------------------
master
tempdb
model
msdb
EmsDb

(5 rows affected)
```

## 12. Common errors and solutions

```callout-mistake
Error: SQL Server container start hote hi exit, logs mein password policy error
Kyun: MSSQL_SA_PASSWORD SQL Server ke complexity rules pass nahi karta.
Solution: 8+ characters, aur uppercase / lowercase / digit / symbol mein se kam se kam teen types. `docker logs ems-sql` se exact message dekho.
```

```callout-mistake
Error: "Error response from daemon: remove ems-sqldata: volume is in use"
Kyun: Koi container (running ya stopped) volume use kar raha hai.
Solution: `docker ps -a --filter volume=ems-sqldata` se container dhundo, pehle use remove karo.
```

```callout-mistake
Galti: Bind mount se app folder dhak dena
Kyun: `-v ./src:/app` lagaya to image ka /app (published DLLs) host folder se chhup jata hai, app start nahi hoti.
Solution: Bind mount sirf specific file/folder pe karo jo override karna hai, poore app folder pe nahi.
```

```callout-mistake
Galti: `docker system prune --volumes` casually chalana
Kyun: Unused volumes (jisme kisi stopped project ka database ho sakta hai) delete ho jaate hain.
Solution: Volumes ko naam do, `docker volume ls` dekh ke hi prune karo.
```

## 13. Industry-level usage

- Production mein databases aksar containers mein nahi, managed services mein hote hain (Azure SQL Database) — backup, HA, patching Microsoft karta hai. Containers mein DB zyada tar dev/test ke liye.
- Kubernetes mein volumes ka concept **PersistentVolume / PersistentVolumeClaim** ban jata hai (Module 7) — Azure Disk / Azure Files ke saath.
- Bind mounts CI/dev mein common hain; production mein almost kabhi nahi (host pe dependency).
- Stateless app containers (jaise EMS API) mein koi volume nahi hona chahiye — files Azure Blob Storage jaisi services mein.

## 14. Best practices

- Database / persistent data hamesha named volume mein, writable layer mein kabhi nahi.
- Volumes ko meaningful naam do (`ems-sqldata`), anonymous volumes se bacho.
- Config files read-only (`:ro`) mount karo.
- App containers stateless rakho — scale aur recreate karna aasan.
- Database ka backup database ke tools se lo (`BACKUP DATABASE`), sirf volume copy pe bharosa mat karo.
- Ek database volume pe ek hi database container.

## 15. Beginner interview questions

### Q1. Docker volume kya hai aur kyun chahiye?
Docker-managed persistent storage jo container ki life se alag hai. Container delete hone pe bhi data rehta hai — databases ke liye zaroori.

### Q2. Named volume aur bind mount mein farak?
Named volume Docker manage karta hai (location Docker decide karta hai). Bind mount host ka specific folder/file container mein map karta hai; host aur container ek hi files dekhte hain.

### Q3. Container delete karne pe volume ka kya hota hai?
Named volume bacha rehta hai; use explicitly `docker volume rm` se delete karna padta hai.

### Q4. `:ro` ka matlab kya hai?
Read-only mount — container us path pe likh nahi sakta.

## 16. Advanced interview questions

### Q1. Khaali named volume mount karne pe image ki existing files ka kya hota hai?
Agar named volume khaali hai, Docker image ke us path ki files volume mein copy kar deta hai. Bind mount mein ye copy nahi hoti — host folder image ke path ko dhak deta hai.

### Q2. Writable layer pe heavy writes kyun slow hain?
Storage driver (overlay2) copy-on-write use karta hai; badi files modify karne pe pehle poori file upper layer mein copy hoti hai. Volumes directly filesystem pe likhte hain, ye overhead nahi.

### Q3. Container mein SQL Server production mein chalane ke risks?
Backup/restore, HA, patching, storage performance aur data corruption ki zimmedari khud ki. Galat volume handling se data loss. Isliye production mein managed services (Azure SQL) ya Kubernetes StatefulSets + reliable storage + tested backups.

### Q4. Windows pe bind mounts slow kyun hote hain aur fix?
Windows filesystem ki files WSL 2 VM ke Linux kernel tak cross-OS file sharing se pahunchti hain, jo bahut saari chhoti files ke liye slow hai. Project WSL filesystem mein rakhne se ya named volumes use karne se performance behtar hoti hai.

## 17. Hands-on assignment

- [ ] `ems-sqldata` volume ke saath SQL Server container chalao, SSMS / VS se connect karke `EmsDb` aur ek `Employees` table banao, 3 rows daalo
- [ ] Container `docker rm -f` karo, same volume ke saath naya container chalao, data verify karo
- [ ] Ek file bind mount (`:ro`) karke prove karo ki container usme likh nahi sakta
- [ ] `docker volume ls` aur `docker system df -v` se dekho kaunse volumes kitni jagah le rahe hain
- [ ] Practice volumes cleanup karo (dhyan se — `ems-sqldata` agle lessons mein kaam aayega)

## 18. Revision notes

- Writable layer container ke saath delete; persistent data ke liye volumes
- Named volume = Docker managed; bind mount = host folder; tmpfs = memory
- `-v naam:/path` ya `--mount type=volume,source=...,target=...`
- SQL Server data path: `/var/opt/mssql`
- SQL SA password: 8+ characters, 4 mein se 3 character types
- Volume tab tak rehta hai jab tak explicitly delete na karo
- Config files `:ro` mount; app containers stateless
- Production DB → managed service (Azure SQL) ya Kubernetes PV/PVC
