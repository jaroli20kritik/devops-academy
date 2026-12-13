---
slug: dns
title: DNS — naam se IP tak (A, CNAME, TXT, dig, /etc/hosts)
module: networking
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [ports-tcp-udp]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc1034
  - https://learn.microsoft.com/en-us/azure/dns/private-dns-overview
  - https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
  - https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility
lastVerified: 2026-12-11
---

## 1. What is it?

**DNS (Domain Name System)** internet ki **phone directory** hai: naam (`api.ems.internal`, `github.com`) ko IP address mein badalta hai. Apps IP yaad nahi rakhti — naam use karti hain, aur IP badal jaaye to sirf DNS record badalta hai.

Common **record types**:

| Type | Kaam | Example |
| --- | --- | --- |
| `A` | Naam → IPv4 | `api.ems.internal → 10.0.1.10` |
| `AAAA` | Naam → IPv6 | `api → 2001:db8::10` |
| `CNAME` | Naam → doosra naam (alias) | `www → api.ems.internal` |
| `TXT` | Text (verification, SPF, ownership) | `"owner=ems-team"` |
| `MX` | Mail server | `mail.company.com` |
| `NS` | Zone ke nameservers kaun | Domain delegation |

**Resolver flow:** app → OS resolver (`/etc/hosts` pehle, phir `/etc/resolv.conf` wala DNS server) → DNS server (cache ya upar poochh ke) → jawab + **TTL** (kitni der cache karo).

Is lesson ke liye lab mein `router` (10.0.1.1) pe ek chhota DNS server (dnsmasq) chalaya jo `ems.internal` zone serve karta hai. Sandbox se public internet DNS reachable nahi tha, isliye saare examples internal zone pe hain — commands same hain.

## 2. Why do we need it?

DevOps mein DNS har jagah:

- Docker Compose: container ek doosre ko **service naam** se dhoondhte hain (`Server=sql,1433`) — Docker ka built-in DNS.
- Kubernetes: `ems-api.ems.svc.cluster.local` — CoreDNS.
- Azure: Private DNS zones (`privatelink.database.windows.net`) — private endpoint ka IP resolve karna.
- Deploy/migration: blue-green ya region failover DNS badal ke (TTL ka dhyan).
- Custom domain + TLS certificate (agle lessons) DNS records se verify hota hai.

"It's always DNS" — production incidents ka famous majak, kyunki bahut saari problems asal mein galat/purane DNS records hoti hain.

## 3. What problem does it solve?

1. **IP yaad rakhna** → naam.
2. **IP badalna** → sirf record update; clients same naam use karte hain.
3. **Load distribution / failover** → ek naam, kai IPs ya health-based DNS (Azure Traffic Manager).
4. **Service discovery** → containers/pods ek doosre ko naam se dhoondhte hain.
5. **Domain ownership verify** → TXT records (certificates, SaaS).

## 4. Simple Hinglish explanation

Phone contacts ka example:

- "Priya" naam save hai → number (IP). Aap naam dabate ho, phone number dial karta hai.
- **`/etc/hosts`** = phone ki **local contact list** — sabse pehle yahi dekhi jaati hai. Yahan galat number = DNS sahi hone ke bawajood galat jagah call! (Lab mein asli demo.)
- **DNS server** = **Justdial / directory service** — local list mein nahi to yahan poochho.
- **TTL** = "ye number 5 minute tak yaad rakh lo, phir dobara poochhna". TTL lamba = kam queries lekin change dheere phailta hai.
- **CNAME** = "Priya ka naya number jaanna ho to 'HR Desk' contact dekho" — ek naam doosre naam pe point.
- **NXDOMAIN** = "is naam ka koi contact hi nahi".

`dig` DNS server se seedha poochhta hai (debug ke liye best). `getent hosts` wahi jawab deta hai jo apps (OS resolver) ko milta hai — `/etc/hosts` samet. Dono ka farak samajhna bahut kaam ka hai.

## 5. Normal-life example

```analogy
Phone (normal life)                         → DNS
Contact naam                                → Domain name
Phone number                                → IP address
Phone ki local contact list                 → /etc/hosts (pehle check)
Directory enquiry service                   → DNS resolver / server
"5 min yaad rakho"                          → TTL (cache)
"HR Desk ka number dekho" (alias)           → CNAME
"Aisa koi contact nahi"                     → NXDOMAIN
```

Farak: phone contact aap khud update karte ho; DNS caches poori duniya mein phaile hote hain — record badla to purana jawab TTL khatam hone tak kuch clients ko milta rahega. Migration se pehle TTL kam karo.

## 6. Software development example

**Docker Compose (EMS):**

```yaml
services:
  api:
    image: ems-api:dev
    environment:
      - ConnectionStrings__Ems=Server=sql,1433;Database=EmsDb;User Id=sa;Password=${SA_PASSWORD};TrustServerCertificate=True
  sql:
    image: mcr.microsoft.com/mssql/server:2022-latest
```

`Server=sql` — Docker ka embedded DNS `sql` ko SQL container ke IP mein badalta hai (user-defined networks pe).

**Kubernetes:** `Server=ems-sql.ems.svc.cluster.local,1433` (namespace `ems`, service `ems-sql`).

**Azure private endpoint:** `ems-sql.database.windows.net` → (CNAME) → `ems-sql.privatelink.database.windows.net` → Private DNS zone se `10.10.2.4` (private IP). Agar private DNS zone VNet se linked nahi → public IP resolve → connection blocked. Azure module mein detail.

**Lab records (`ems.internal` zone):**

```text
api.ems.internal   A      10.0.1.10
db.ems.internal    A      10.0.1.20
www.ems.internal   CNAME  api.ems.internal
ems.internal       TXT    "owner=ems-team"
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant App as db machine (curl / .NET)
    participant OS as OS resolver
    participant H as /etc/hosts
    participant DNS as DNS server 10.0.1.1 (dnsmasq)
    App->>OS: api.ems.internal ka IP?
    OS->>H: pehle local file
    H-->>OS: entry nahi
    OS->>DNS: query A api.ems.internal (UDP 53)
    DNS-->>OS: 10.0.1.10 (TTL)
    OS-->>App: 10.0.1.10
    App->>App: connect 10.0.1.10:8080
```

App OS resolver se poochti hai. Resolver pehle `/etc/hosts` dekhta hai, phir `/etc/resolv.conf` mein likhe DNS server se UDP port 53 pe poochhta hai. Jawab milne ke baad hi TCP connection banta hai.

## 8. Step-by-step working process

DNS debug flow:

1. `cat /etc/resolv.conf` — kaunsa DNS server use ho raha.
2. `dig <name>` — DNS server kya keh raha (status, answer, TTL, server).
3. `getent hosts <name>` — app ko kya milega (hosts file samet).
4. Dono alag? → `/etc/hosts` ya local override check.
5. NXDOMAIN? → record missing / typo / galat zone (private zone link?).
6. Sahi IP mila lekin connect fail → DNS nahi, network/port problem (agle lessons).
7. Record badla lekin purana mil raha → TTL / caches (browser, OS, resolver).

## 9. Installation and configuration

```bash
sudo apt install dnsutils     # dig, nslookup
```

Windows: `nslookup api.example.com`, PowerShell `Resolve-DnsName api.example.com`, hosts file `C:\Windows\System32\drivers\etc\hosts`. DNS cache clear: `ipconfig /flushdns`.

Lab DNS server (dnsmasq) config ka core:

```ini
listen-address=10.0.1.1
local=/ems.internal/
host-record=api.ems.internal,10.0.1.10
host-record=db.ems.internal,10.0.1.20
cname=www.ems.internal,api.ems.internal
txt-record=ems.internal,"owner=ems-team"
```

`local=/ems.internal/` = ye zone yahi server sambhalega; unknown naam pe NXDOMAIN (pehle ye line nahi thi to unknown naam pe REFUSED aa raha tha — recording ke dauraan pakdi galti).

## 10. Practical commands and code

```terminal
$ sudo ip netns exec db cat /etc/resolv.conf
$ sudo ip netns exec db dig api.ems.internal
$ sudo ip netns exec db dig +noall +answer www.ems.internal
$ sudo ip netns exec db dig +short TXT ems.internal
$ sudo ip netns exec db dig nahi-hai.ems.internal | grep -E 'status|ANSWER:'
$ sudo ip netns exec db getent hosts api.ems.internal
```

```code-explain
dig +noall +answer www.ems.internal
1. dig       → DNS server se seedha query (OS hosts file nahi dekhta)
2. +noall    → saare sections chhupao
3. +answer   → sirf ANSWER section dikhao (saaf output)
4. naam      → default type A; doosra type: dig TXT naam, dig AAAA naam
```

`dig @8.8.8.8 naam` — specific DNS server se poochhna (internet pe).

## 11. Expected output

```terminal
#! recorded: Linux network namespaces lab + dnsmasq (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec db cat /etc/resolv.conf
nameserver 10.0.1.1
$ sudo ip netns exec db dig api.ems.internal

; <<>> DiG 9.18.39-0ubuntu0.24.04.9-Ubuntu <<>> api.ems.internal
;; global options: +cmd
;; Got answer:
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 22449
;; flags: qr aa rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1

;; OPT PSEUDOSECTION:
; EDNS: version: 0, flags:; udp: 1232
;; QUESTION SECTION:
;api.ems.internal.		IN	A

;; ANSWER SECTION:
api.ems.internal.	0	IN	A	10.0.1.10

;; Query time: 4 msec
;; SERVER: 10.0.1.1#53(10.0.1.1) (UDP)
;; WHEN: Fri Dec 11 11:16:38 IST 2026
;; MSG SIZE  rcvd: 61

$ sudo ip netns exec db dig +noall +answer www.ems.internal
www.ems.internal.	0	IN	CNAME	api.ems.internal.
api.ems.internal.	0	IN	A	10.0.1.10
$ sudo ip netns exec db dig +short TXT ems.internal
"owner=ems-team"
$ sudo ip netns exec db dig nahi-hai.ems.internal | grep -E 'status|ANSWER:'
;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN, id: 10502
;; flags: qr rd ra; QUERY: 1, ANSWER: 0, AUTHORITY: 0, ADDITIONAL: 1
$ sudo ip netns exec db getent hosts nahi-hai.ems.internal; echo "getent exit: $?"
getent exit: 2
$ sudo ip netns exec db curl -sS http://nahi-hai.ems.internal:8080/health
curl: (6) Could not resolve host: nahi-hai.ems.internal
```

**`/etc/hosts` ka jaal (asli demo):** `db` machine ki hosts file mein galat entry daali:

```terminal
#! recorded: Linux network namespaces lab + dnsmasq (course workspace, Ubuntu 24.04), 11 Dec 2026
$ echo "10.0.1.99 api.ems.internal" | sudo tee -a /etc/netns/db/hosts
10.0.1.99 api.ems.internal
$ sudo ip netns exec db getent hosts api.ems.internal
10.0.1.99       api.ems.internal
$ sudo ip netns exec db dig +short api.ems.internal
10.0.1.10
$ sudo ip netns exec db curl -s -m 2 http://api.ems.internal:8080/health; echo "curl exit: $?"
curl exit: 28
$ sudo sed -i '/api.ems.internal/d' /etc/netns/db/hosts
$ sudo ip netns exec db getent hosts api.ems.internal
10.0.1.10       api.ems.internal
```

Padhna: `status: NOERROR` + `aa` (authoritative answer). TTL `0` (lab server cache nahi karwata; real zones mein jaise 300/3600 sec). `dig` ne sahi IP (10.0.1.10) bataya lekin app (`curl`, `getent`) ne hosts file ka galat IP liya aur timeout hua (curl exit 28 = timeout). Ye "DNS theek hai phir bhi app galat jagah ja rahi" ka classic case hai. (`ip netns exec` har namespace ke liye `/etc/netns/<name>/hosts` ko `/etc/hosts` ki jagah mount karta hai — isliye path alag dikha.)

## 12. Common errors and solutions

```callout-mistake
Galti: Sirf `dig`/`nslookup` se check karke "DNS theek hai" bolna
Kyun: Ye tools /etc/hosts nahi dekhte; app OS resolver use karti hai.
Solution: `getent hosts naam` (Linux) / `Resolve-DnsName` (Windows) bhi chalao; hosts file check karo.
```

```callout-mistake
Problem: DNS record badla lekin users purane server pe ja rahe
Kyun: TTL ke hisaab se caches purana jawab de rahe.
Solution: Migration se pehle TTL kam karo (jaise 300 → 60), change ke baad wait; browser/OS cache clear.
```

```callout-mistake
Problem: Azure private endpoint banaya phir bhi app public IP pe ja rahi
Kyun: Private DNS zone (privatelink...) VNet se linked nahi, ya custom DNS server forward nahi karta.
Solution: Private DNS zone link + `getent hosts` / `nslookup` VNet ke andar se check.
```

```callout-mistake
Galti: Docker default bridge network pe container naam se dhoondhna
Kyun: Default `bridge` network pe container-name DNS nahi hota (user-defined networks pe hota hai); Compose apna network banata hai isliye wahan chalta hai.
Solution: User-defined network / Compose use karo.
```

## 13. Industry-level usage

- Azure DNS (public zones) aur Private DNS zones; Kubernetes mein CoreDNS; Docker embedded DNS.
- Health-based DNS routing (Azure Traffic Manager, DNS failover) multi-region ke liye.
- Infrastructure as Code se DNS records (review + history).
- DNS monitoring: important names ke resolve aur TTL checks; certificate validation (ACME DNS-01 challenge TXT records se).

## 14. Best practices

- Apps mein IP nahi, naam use karo.
- Migration se pehle TTL kam, baad mein normal.
- `dig` + `getent` dono se debug.
- `/etc/hosts` overrides temporary aur documented (bhool gaye to incident).
- Private endpoints ke saath private DNS zones sahi link.
- DNS records IaC mein, manual portal edits avoid.

## 15. Beginner interview questions

### Q1. DNS kya karta hai?
Domain names ko IP addresses mein resolve karta hai (aur doosre record types serve karta hai).

### Q2. A aur CNAME record mein farak?
A naam ko seedha IPv4 deta hai; CNAME naam ko doosre naam (alias) pe point karta hai jo phir resolve hota hai.

### Q3. TTL kya hai?
Time To Live — kitne seconds tak resolvers record cache kar sakte hain.

### Q4. /etc/hosts kya hai?
Local file jo DNS se pehle check hoti hai — naam → IP ke manual mappings.

## 16. Advanced interview questions

### Q1. Docker Compose mein `Server=sql` kaise kaam karta hai?
Compose user-defined network banata hai; Docker ka embedded DNS server (127.0.0.11) service/container naam ko container IP mein resolve karta hai.

### Q2. Kubernetes mein `ems-api` naam ka resolution kaise hota hai?
Pod ki resolv.conf mein CoreDNS (cluster DNS service IP) aur search domains (`<ns>.svc.cluster.local`, ...); `ems-api` → `ems-api.<ns>.svc.cluster.local` → Service ka ClusterIP.

### Q3. NXDOMAIN aur SERVFAIL/REFUSED mein farak?
NXDOMAIN: authoritative jawab — naam exist nahi karta. SERVFAIL: server jawab nahi la paaya (upstream/DNSSEC issue). REFUSED: server ne policy se mana kiya (jaise us zone ka authority nahi / recursion off).

### Q4. Blue-green deployment DNS se karne ke risks?
TTL aur client caching ki wajah se traffic switch gradual/unpredictable; rollback bhi slow; load balancer / Kubernetes service level switch zyada controlled.

## 17. Hands-on assignment

- [ ] WSL mein `cat /etc/resolv.conf` aur `dig github.com` (internet ho to) chala ke ANSWER, TTL, SERVER padho
- [ ] `getent hosts localhost` aur `/etc/hosts` compare karo
- [ ] Lab ya WSL mein `/etc/hosts` mein ek test entry daal ke `dig` vs `getent` ka farak dekho, phir hatao
- [ ] Windows pe `Resolve-DnsName github.com` aur `ipconfig /displaydns` dekho
- [ ] EMS Docker Compose mein connection string `Server=sql,1433` ke saath chala ke confirm karo ki naam se connect hota hai (Docker module setup)
- [ ] Ek domain migration ka TTL plan likho (kab kam, kab badhao)

## 18. Revision notes

- DNS = naam → IP; records: A, AAAA, CNAME, TXT, MX, NS
- Resolver: /etc/hosts → /etc/resolv.conf DNS server (UDP 53) → cache (TTL)
- `dig` (DNS server ka jawab), `getent hosts` (app ka jawab, hosts samet)
- NXDOMAIN = naam nahi; curl exit 6 = resolve fail
- /etc/hosts override DNS ko jeet leta hai — common trap
- TTL kam karo migration se pehle
- Docker embedded DNS (user-defined networks), Kubernetes CoreDNS, Azure Private DNS zones
- "It's always DNS" — pehle DNS check karo
