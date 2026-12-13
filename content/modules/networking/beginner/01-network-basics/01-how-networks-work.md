---
slug: how-networks-work
title: Network kaise kaam karta hai — layers, packets, MAC aur IP
module: networking
difficulty: beginner
order: 1
estimatedMinutes: 40
prerequisites: [filesystem-and-navigation]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc1122
  - https://man7.org/linux/man-pages/man8/ip.8.html
  - https://man7.org/linux/man-pages/man7/namespaces.7.html
  - https://learn.microsoft.com/en-us/training/modules/network-fundamentals/
lastVerified: 2026-12-11
---

## 1. What is it?

**Computer network** do ya zyada devices ka jod hai jo data bhej-le sakte hain. Data chhote tukdon mein jaata hai jinhe **packets** kehte hain. Har packet pe "label" hote hain — kahan se aaya, kahan jaana hai.

Networking ko **layers** mein samjhte hain. Practical (TCP/IP) model:

| Layer | Kaam | Address / example |
| --- | --- | --- |
| 4. Application | App ka data (HTTP, DNS, SQL TDS) | URL, `GET /api/employees` |
| 3. Transport | Kaunsa program (port), reliable ya fast | TCP / UDP, port `8080` |
| 2. Internet (Network) | Kaunsi machine, kis raaste se | IP `10.0.1.20` |
| 1. Link | Same local network pe agla device | MAC `72:97:da:bf:db:25` (Ethernet, Wi-Fi) |

(Purana **OSI model** 7 layers ka hai; interviews mein "L4 load balancer" / "L7 load balancer" jaise terms isi se aate hain — L4 = transport, L7 = application.)

Is module ke saare demos ek chhoti **lab** pe hain: is course ke Linux workspace mein **network namespaces** se teen "machines" banayi — `app` (10.0.1.10), `db` (10.0.1.20), `router` (10.0.1.1) — jo ek virtual switch (Linux bridge `br-ems`) se jude hain. Docker containers bhi andar se bilkul yahi namespaces aur virtual cables (veth) use karte hain.

## 2. Why do we need it?

ASP.NET developer ke roop mein aapne "localhost:5001" pe kaam kiya. DevOps mein app alag machines/containers mein hoti hai:

- EMS API container ko SQL Server container se baat karni hai.
- Users internet se load balancer ke through API tak aate hain.
- Kubernetes pods alag nodes pe hain.
- Azure mein VNet, subnet, NSG configure karne hain.

Jab "API database se connect nahi ho rahi" aaye, to layer-by-layer sochna padta hai: IP sahi? raasta (route)? port khula? DNS naam sahi? TLS certificate? Bina basics ke ye debug karna andaaze pe chalta hai.

## 3. What problem does it solve?

1. **Debugging structure** — "kis layer pe problem hai?" se aadha kaam ho jaata hai.
2. **Common vocabulary** — team, cloud docs, interviews mein (L4/L7, subnet, gateway).
3. **Design** — kaunsi service kis network mein, kaun kisse baat kare (security).
4. **Containers/Kubernetes samajhna** — unke network bhi isi model pe bane hain.

## 4. Simple Hinglish explanation

**Courier ka example:** aapko Mumbai se Delhi ek parcel bhejna hai.

- **Application** = parcel ke andar ka saman (aapka HTTP request).
- **Transport (port)** = "Flat no. 8080" — building mein kis flat (program) tak.
- **IP** = poora address (city, area, building) — kaunsi machine.
- **MAC** = local delivery boy ka agla stop — sirf apne mohalle (local network) ke andar kaam aata hai. Har hop pe MAC badalta hai, IP (final address) wahi rehta hai.
- **Router / gateway** = courier hub jo dusre shehar (network) ki taraf bhejta hai.
- **Switch / bridge** = ek mohalle ka sorting point — same network ke devices ko jodta hai.

**ARP:** same network mein IP pata hai lekin MAC nahi? Machine broadcast karke poochhti hai "10.0.1.20 kiska hai?" — jawab mein MAC milta hai. Linux mein ye table `ip neigh` se dikhti hai.

**Packet ki journey (same network):** app → (ARP se db ka MAC) → bridge → db. **Doosre network ke liye:** app → default gateway (router) ka MAC → router aage bhejta hai (routing lesson).

## 5. Normal-life example

```analogy
Courier (normal life)                       → Networking
Parcel ke andar saman                       → Application data (HTTP)
Flat number                                 → Port (8080, 1433)
Building ka poora address                   → IP address
Local delivery boy ka next stop             → MAC address (sirf local network)
Mohalle ka sorting point                    → Switch / bridge
Dusre shehar ka courier hub                 → Router / default gateway
"Ye address kiska hai?" awaaz lagana        → ARP
```

Farak: courier ek parcel ek baar mein le jaata hai; network mein bada data hazaaron chhote packets mein toot ke alag-alag jaata hai aur TCP unhe wapas sahi order mein jodta hai.

## 6. Software development example

EMS ka production-jaisa setup (Docker/Kubernetes modules mein banayenge):

```text
User browser ──HTTPS──> Load balancer ──HTTP──> Ems.Api (10.0.1.10:8080) ──TDS──> SQL Server (10.0.1.20:1433)
```

`appsettings.json` ka connection string network ki bhasha mein:

```json
"ConnectionStrings": {
  "Ems": "Server=10.0.1.20,1433;Database=EmsDb;User Id=ems;Password=...;Encrypt=True"
}
```

- `10.0.1.20` = IP (layer 2/Internet), `1433` = port (Transport), TDS = SQL Server ka application protocol, `Encrypt=True` = TLS.

Debug ka pehla sawaal: "Ems.Api wali machine se `10.0.1.20` tak packet jaata hai?" → `ping` (agar ICMP allowed ho) ya `nc -zv 10.0.1.20 1433` (ports lesson).

## 7. Architecture diagram

```mermaid
flowchart LR
    subgraph LAN["LAN 10.0.1.0/24 (bridge br-ems = switch)"]
        APP["app<br/>10.0.1.10<br/>Ems.Api"]
        DB["db<br/>10.0.1.20<br/>SQL Server"]
        RT["router<br/>10.0.1.1 (gateway)"]
    end
    APP <-->|"same network:<br/>ARP → MAC → direct"| DB
    APP -->|"doosra network:<br/>default via 10.0.1.1"| RT
    RT --> NET["192.168.100.0/24<br/>(internet side)"]
```

Ye is module ki lab hai. `app` aur `db` ek hi network mein hain, isliye seedhe baat karte hain. Doosre network ke liye packet default gateway (`router`) ko jaata hai.

## 8. Step-by-step working process

Ek machine ka network samajhne ke 4 sawaal:

1. **Mera IP kya hai, kaunse network mein?** → `ip -br addr`
2. **Packets kahan jaate hain?** → `ip route` (local network + default gateway)
3. **Kya main doosri machine tak pahunch sakta hoon?** → `ping <ip>`
4. **Local network mein kaun-kaun dikh raha?** → `ip neigh` (ARP table)

Windows pe equivalents: `ipconfig /all`, `route print`, `ping`, `arp -a`.

## 9. Installation and configuration

Ubuntu/WSL pe `ip` (iproute2) pehle se hota hai. `ping` ke liye:

```bash
sudo apt install iputils-ping
```

Lab khud banana ho (root chahiye; ye sirf Linux pe, WSL 2 mein bhi chalta hai):

```bash
sudo ip netns add app
sudo ip netns add db
sudo ip link add br-ems type bridge && sudo ip link set br-ems up
sudo ip link add v-app type veth peer name eth0 netns app
sudo ip link set v-app master br-ems up
sudo ip -n app addr add 10.0.1.10/24 dev eth0
sudo ip -n app link set eth0 up
# db ke liye same (10.0.1.20)
```

`sudo ip netns exec app <command>` = "app machine pe command chalao". Practice ke baad `sudo ip netns del app`.

## 10. Practical commands and code

```terminal
$ sudo ip netns exec app ip -br addr
$ sudo ip netns exec app ip route
$ sudo ip netns exec app ping -c 3 10.0.1.20
$ sudo ip netns exec app ip neigh
```

```code-explain
sudo ip netns exec app ping -c 3 10.0.1.20
1. sudo ip netns exec app → "app" network namespace (alag machine jaisa) ke andar chalao
2. ping                   → ICMP echo request bhejo, reply ka wait
3. -c 3                   → sirf 3 packets (Linux ping warna rukta nahi; Ctrl+C)
4. 10.0.1.20              → target (db)
```

## 11. Expected output

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec app ip -br addr
lo               UNKNOWN        127.0.0.1/8 
eth0@if8         UP             10.0.1.10/24 
$ sudo ip netns exec app ip route
default via 10.0.1.1 dev eth0 
10.0.1.0/24 dev eth0 proto kernel scope link src 10.0.1.10 
$ sudo ip netns exec app ping -c 3 10.0.1.20
PING 10.0.1.20 (10.0.1.20) 56(84) bytes of data.
64 bytes from 10.0.1.20: icmp_seq=1 ttl=64 time=0.040 ms
64 bytes from 10.0.1.20: icmp_seq=2 ttl=64 time=0.063 ms
64 bytes from 10.0.1.20: icmp_seq=3 ttl=64 time=0.076 ms

--- 10.0.1.20 ping statistics ---
3 packets transmitted, 3 received, 0% packet loss, time 2028ms
rtt min/avg/max/mdev = 0.040/0.059/0.076/0.014 ms
$ sudo ip netns exec app ip neigh
10.0.1.1 dev eth0 lladdr 76:aa:d0:a8:33:2d REACHABLE 
10.0.1.20 dev eth0 lladdr 72:97:da:bf:db:25 REACHABLE 
```

Padhna:

- `10.0.1.10/24` — IP aur network size (agla lesson).
- `ip route`: `10.0.1.0/24` seedha `eth0` pe (local); baaki sab `default via 10.0.1.1` (gateway).
- `ttl=64` — Linux ka default; har router pe 1 kam hota hai (yahan koi router beech mein nahi). `time` bahut kam kyunki dono "machines" ek hi computer mein hain — asli network mein milliseconds.
- `ip neigh` — ARP se seekhe MAC addresses (`lladdr`). MAC aapke run mein alag honge.

## 12. Common errors and solutions

```callout-mistake
Galti: "ping fail hai, matlab server down"
Kyun: Bahut se firewalls/cloud (Azure NSG default, kai servers) ICMP block karte hain.
Solution: Service ka port test karo: `nc -zv host port` ya `curl`; ping sirf ek signal hai.
```

```callout-mistake
Error: "ping: connect: Network is unreachable"
Kyun: Is IP ke liye koi route nahi (na local network, na default gateway).
Solution: `ip route` check; gateway configure karo ya sahi subnet ka IP do (agla lesson mein asli demo).
```

```callout-mistake
Galti: Container ke andar "localhost" se doosre container ko call karna
Kyun: Har container ka apna network namespace — uska localhost sirf wahi container.
Solution: Doosre container ka service naam / IP use karo (Docker networking lesson).
```

```callout-mistake
Galti: MAC address ko permanent identity samajhna (security ke liye)
Kyun: MAC sirf local network pe dikhta hai aur badla ja sakta hai.
Solution: Identity ke liye authentication (tokens, certificates), network controls ke liye IP/subnets + firewalls.
```

## 13. Industry-level usage

- Cloud networks (Azure VNet) ke andar bhi yahi concepts — subnets, routes, gateways — bas virtual.
- Docker/Kubernetes: har container/pod ka apna network namespace, veth pair, aur bridge/overlay network.
- Incident triage layer-wise: DNS → TCP connect → TLS → HTTP status.
- Monitoring tools (Prometheus blackbox exporter) har layer alag check karte hain (ICMP, TCP, HTTP).

## 14. Best practices

- Problem ko layer se sochna: L3 (IP/route) → L4 (port) → L7 (HTTP/app).
- `ping` fail ≠ service down; port-level test karo.
- Commands ke outputs (IP, routes) incident notes mein save karo.
- Lab (namespaces / WSL / VMs) pe practice karo, production pe experiment nahi.
- Diagrams banao: kaun kis IP/port pe kisse baat karta hai.

## 15. Beginner interview questions

### Q1. IP address aur MAC address mein farak?
IP logical address hai jo networks ke paar routing ke liye use hota hai; MAC hardware/link-layer address hai jo sirf local network pe agla hop identify karta hai.

### Q2. TCP/IP model ki layers kaunsi hain?
Application, Transport, Internet (Network), Link.

### Q3. Default gateway kya hai?
Woh router jise machine packets bhejti hai jab destination uske local network mein nahi hota.

### Q4. ARP kya karta hai?
Local network pe IP address se MAC address dhoondhta hai.

## 16. Advanced interview questions

### Q1. L4 aur L7 load balancer mein farak (OSI terms mein)?
L4 TCP/UDP level (IP + port) pe balance karta hai, content nahi dekhta; L7 HTTP level pe — URL path, headers, cookies dekh ke routing, TLS termination, WAF.

### Q2. Packet router se guzarta hai to IP aur MAC ka kya hota hai?
Source/destination IP same rehte hain (NAT na ho to); har hop pe naya Ethernet frame banta hai — source MAC router ka, destination MAC agle hop ka; TTL 1 kam hota hai.

### Q3. Network namespace kya hai aur containers se relation?
Linux kernel feature jo alag network stack deta hai (interfaces, IPs, routes, firewall, ports). Har Docker container / Kubernetes pod ka apna network namespace hota hai; veth pairs aur bridges se jude hote hain.

### Q4. Same subnet ke do hosts ping kar sakte hain lekin app connect nahi ho rahi — kya socha?
L3 theek hai; L4 check: service us port pe listen kar rahi? kis address pe bind (127.0.0.1 vs 0.0.0.0)? host firewall? phir L7: TLS/auth/app errors.

## 17. Hands-on assignment

- [ ] Apne laptop pe `ipconfig /all` (Windows) aur WSL mein `ip -br addr`, `ip route` chala ke IP, gateway note karo
- [ ] WSL mein (sudo ke saath) do namespaces aur bridge wala lab banao aur ping karo
- [ ] `ip neigh` mein MAC addresses dekho; ek namespace ka MAC `ip -n app link` se match karo
- [ ] EMS ke connection string ke har hisse ko network layer se map karke likho
- [ ] Ek diagram banao: browser → load balancer → API → SQL (IPs/ports ke saath)

## 18. Revision notes

- Data packets mein jaata hai; layers: Application, Transport (port), Internet (IP), Link (MAC)
- OSI terms: L4 = transport, L7 = application
- MAC sirf local network; IP end-to-end
- Switch/bridge = same network; router/gateway = doosre networks
- ARP: IP → MAC (`ip neigh`)
- Commands: `ip -br addr`, `ip route`, `ping -c`, `ip neigh`
- Ping fail ≠ service down (ICMP block ho sakta)
- Containers = network namespaces + veth + bridge
