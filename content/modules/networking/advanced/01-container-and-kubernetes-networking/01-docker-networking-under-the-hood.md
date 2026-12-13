---
slug: docker-networking-under-the-hood
title: Docker networking andar se — namespaces, veth, bridge aur port mapping
module: networking
difficulty: advanced
order: 1
estimatedMinutes: 50
prerequisites: [routing-gateways-and-nat, firewalls-and-security-groups]
projectStep: null
officialDocs:
  - https://docs.docker.com/engine/network/
  - https://docs.docker.com/engine/network/drivers/bridge/
  - https://docs.docker.com/engine/network/packet-filtering-firewalls/
  - https://man7.org/linux/man-pages/man4/veth.4.html
lastVerified: 2026-12-11
---

## 1. What is it?

Docker koi jaadu nahi karta — wo Linux kernel ke wahi features use karta hai jo is module mein humne haath se banaye:

| Docker cheez | Linux feature | Lab mein |
| --- | --- | --- |
| Container ka apna network (IP, ports, routes) | **Network namespace** | `app`, `db` namespaces |
| Container ka "network cable" | **veth pair** (ek sira container mein `eth0`, doosra host pe) | `eth0@if8` ↔ `v-app` |
| `docker0` / user-defined network | **Linux bridge** (virtual switch) | `br-ems` |
| Containers ka internet access | **SNAT / masquerade** | router pe masquerade |
| `-p 8080:8080` (port publish) | **DNAT** (+ kabhi docker-proxy) | router pe DNAT rule |
| Container naam se dhoondhna | Docker ka **embedded DNS** (127.0.0.11) | lab mein dnsmasq |

**Docker network drivers:**

| Driver | Use |
| --- | --- |
| `bridge` (default) | Ek host pe containers; default network `bridge` (172.17.0.0/16) ya user-defined bridge |
| `host` | Container host ka network share karta hai (koi isolation nahi, port mapping nahi) |
| `none` | Koi network nahi |
| `overlay` | Kai hosts ke beech (Swarm) |
| `macvlan` / `ipvlan` | Container ko LAN pe apna IP |

**User-defined bridge vs default bridge:** user-defined pe containers ek doosre ko **naam se** dhoondh sakte hain (embedded DNS) aur better isolation — Docker Compose isi liye har project ka apna network banata hai.

Is workspace mein Docker daemon nahi hai, isliye Docker commands ke outputs simulated hain; lekin neeche ka namespace/veth/bridge/DNAT demo asli kernel features pe chala.

## 2. Why do we need it?

Docker module (Phase 3a) mein humne `docker run -p`, Compose networks use kiye. Production debugging ke liye andar ka model chahiye:

- "Container chal raha hai lekin `localhost:8080` pe nahi khulta" → app container ke andar `127.0.0.1` pe bind (port mapping ke bawajood).
- "API container SQL container tak nahi pahunchti" → alag networks, galat naam, default bridge pe DNS nahi.
- "ufw ke bawajood port khula hai" → Docker ke DNAT rules (firewall lesson).
- Corporate VPN se overlap (172.17.x) → `default-address-pools`.
- Kubernetes pods bhi isi model pe (CNI) — agle lesson ka base.

## 3. What problem does it solve?

1. **Isolation** — har container ka apna network stack (ports conflict nahi: do containers dono 8080 pe).
2. **Connectivity** — bridge se same host ke containers jude.
3. **Outbound** — masquerade se internet.
4. **Inbound** — port publishing (DNAT) se sirf chuni hui ports bahar.
5. **Service discovery** — naam se.

## 4. Simple Hinglish explanation

Ek **hostel building** socho:

- Building = Docker host.
- Har room = container (network namespace) — apna phone extension system (apne ports); do rooms mein dono ke paas "extension 8080" ho sakta hai.
- Room se corridor tak taar = **veth pair** (ek sira room ke andar `eth0`, doosra corridor ke switchboard pe).
- Corridor ka switchboard = **bridge** (`docker0` / `br-xxxx`).
- Building ka main gate (host ka IP) = jahan se bahar ki duniya aati hai.
- **Port publish** `-p 8080:8080` = gate pe rule: "gate ke 8080 pe aane wale visitor ko Room 10 ke 8080 pe le jao" (**DNAT**).
- Room se bahar jaate waqt "From: Building" likh dena = **masquerade**.
- Reception ki directory "Room 'sql' kaunsa hai?" = **embedded DNS**.

`-p 8080:8080` ka format: `HOST_PORT:CONTAINER_PORT`. `-p 127.0.0.1:8080:8080` = sirf host ke localhost pe publish (bahar se nahi).

## 5. Normal-life example

```analogy
Hostel (normal life)                         → Docker networking
Building                                     → Docker host
Room (apna extension system)                 → Container (network namespace)
Room se corridor ka taar                     → veth pair
Corridor ka switchboard                      → bridge (docker0 / user-defined)
Gate pe "8080 wale ko Room 10 bhejo"         → -p 8080:8080 (DNAT)
Bahar jaate "From: Building"                 → masquerade (SNAT)
Reception directory                          → Embedded DNS (127.0.0.11)
Room ki apni dawaat (localhost)              → Container ka 127.0.0.1 (sirf usi container ka)
```

Farak: hostel mein visitors ko pata hota hai room number; Docker mein bahar wala sirf host IP:port jaanta hai — container IP badalta rehta hai, isliye containers ke beech naam (DNS) use karte hain, IP nahi.

## 6. Software development example

EMS Docker Compose (Docker module se) ke peeche kya hota hai:

```yaml
services:
  api:
    image: ems-api:dev
    ports: ["8080:8080"]          # host:8080 → api container:8080 (DNAT)
    environment:
      - ConnectionStrings__Ems=Server=sql,1433;...   # "sql" = embedded DNS
  sql:
    image: mcr.microsoft.com/mssql/server:2022-latest
    # ports nahi → host/bahar se reachable nahi, sirf project network pe
```

Compose `ems_default` naam ka user-defined bridge network banata hai; dono containers usme veth se jude; `api` `sql` ko naam se dhoondhta hai.

Useful Docker commands (is workspace mein Docker nahi tha — output simulated):

```bash
docker network ls
docker network inspect ems_default --format '{{range .Containers}}{{.Name}} {{.IPv4Address}}{{"\n"}}{{end}}'
docker exec ems-api-1 cat /etc/resolv.conf      # nameserver 127.0.0.11
docker port ems-api-1                            # 8080/tcp -> 0.0.0.0:8080
```

**Lab mein asli demo (Docker ke bina, wahi kernel features):** `router` ko "Docker host" maan ke, uske WAN IP `192.168.100.1:8080` pe DNAT rule lagaya jo `app` "container" (`10.0.1.10:8080`) pe bhejta hai — bilkul `-p 8080:8080` jaisa.

## 7. Architecture diagram

```mermaid
flowchart LR
    EXT["Client 192.168.100.50"] -->|"192.168.100.1:8080"| HOST["Host (router ns)<br/>DNAT 8080 → 10.0.1.10:8080<br/>masquerade outbound"]
    HOST --> BR["bridge br-ems<br/>(Docker: docker0 / br-xxxx)"]
    BR --- V1["v-app (host side)"]
    V1 ===|"veth pair"| E1["eth0 in app ns<br/>10.0.1.10 (container)"]
    BR --- V2["v-db"]
    V2 ===|"veth pair"| E2["eth0 in db ns<br/>10.0.1.20 (container)"]
```

Har "container" (namespace) ka `eth0` veth pair ke zariye host ke bridge se juda hai. Bahar se host ke port 8080 pe aane wala traffic DNAT se container ke IP:port tak jaata hai; container ka outbound masquerade se.

## 8. Step-by-step working process

Container networking debug:

1. `docker ps` — container chal raha? ports column (`0.0.0.0:8080->8080/tcp`)?
2. Container ke andar app kis address pe sun rahi? (`docker exec ... ss -tlnp` agar tool ho; .NET 8+ images default `ASPNETCORE_HTTP_PORTS=8080`, sab interfaces).
3. Host se `curl localhost:8080` — DNAT/port mapping theek?
4. Container se container: same network? `docker network inspect`; naam resolve? (`getent hosts sql` container ke andar).
5. Outbound: container se `curl` external — DNS (`/etc/resolv.conf` 127.0.0.11) aur masquerade.
6. Host firewall / Docker iptables chains (DOCKER, DOCKER-USER).

## 9. Installation and configuration

Docker install aur licence (Docker Desktop vs Docker Engine) Docker module mein. Networking config:

```json
// /etc/docker/daemon.json — default address pools (VPN overlap se bachne ke liye)
{
  "default-address-pools": [
    { "base": "10.200.0.0/16", "size": 24 }
  ]
}
```

User-defined network:

```bash
docker network create --subnet 10.201.0.0/24 ems-net
docker run -d --name sql --network ems-net mcr.microsoft.com/mssql/server:2022-latest
docker run -d --name api --network ems-net -p 127.0.0.1:8080:8080 ems-api:dev
```

Lab ke liye (Docker ke bina, root ke saath): namespaces + veth + bridge (pichhle lessons) + DNAT:

```bash
sudo ip netns exec router nft add chain ip nat prerouting '{ type nat hook prerouting priority dstnat; }'
sudo ip netns exec router nft add rule ip nat prerouting iifname "wan0" tcp dport 8080 dnat to 10.0.1.10:8080
```

## 10. Practical commands and code

```terminal
$ sudo ip netns exec app ip -br link show eth0
$ ip -br link show master br-ems
$ bridge link show | grep v-app
$ sudo ip netns exec internet curl -s -m 2 http://192.168.100.1:8080/whoami
$ sudo ip netns exec router nft add rule ip nat prerouting iifname "wan0" tcp dport 8080 dnat to 10.0.1.10:8080
$ sudo ip netns exec router nft list table ip nat
```

```code-explain
nft add rule ip nat prerouting iifname "wan0" tcp dport 8080 dnat to 10.0.1.10:8080
1. prerouting           → packet aate hi (routing decision se pehle) — destination badalne ki jagah
2. iifname "wan0"       → sirf bahar (WAN) se aane wale
3. tcp dport 8080       → host ke port 8080 pe
4. dnat to 10.0.1.10:8080 → destination ko container IP:port bana do (Docker -p yahi karta hai)
```

## 11. Expected output

```terminal
#! recorded: Linux netns + veth + bridge + nftables lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec app ip -br link show eth0
eth0@if8         UP             0a:43:27:b0:f7:91 <BROADCAST,MULTICAST,UP,LOWER_UP> 
$ ip -br link show master br-ems
v-app@if2        UP             36:70:80:40:29:58 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-db@if2         UP             ca:cd:8a:4f:22:42 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-router@if2     UP             52:9b:7d:eb:ef:71 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-client@if2     UP             22:b8:1c:e6:8c:42 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-web1@if2       UP             2e:58:19:74:a2:41 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-web2@if2       UP             6a:cf:c0:03:6f:d4 <BROADCAST,MULTICAST,UP,LOWER_UP> 
v-lb@if2         UP             72:bf:33:29:db:d6 <BROADCAST,MULTICAST,UP,LOWER_UP> 
$ bridge link show | grep v-app
8: v-app@ifb0: <BROADCAST,MULTICAST,UP,LOWER_UP,M-DOWN> mtu 1500 master br-ems state forwarding priority 32 cost 2 
$ sudo ip netns exec internet curl -s -m 2 http://192.168.100.1:8080/whoami; echo "exit: $?"
exit: 7
$ sudo ip netns exec router nft add chain ip nat prerouting '{ type nat hook prerouting priority dstnat; }'
$ sudo ip netns exec router nft add rule ip nat prerouting iifname "wan0" tcp dport 8080 dnat to 10.0.1.10:8080
$ sudo ip netns exec router nft list table ip nat
table ip nat {
	chain postrouting {
		type nat hook postrouting priority srcnat; policy accept;
		ip saddr 10.0.1.0/24 oifname "wan0" masquerade
	}

	chain prerouting {
		type nat hook prerouting priority dstnat; policy accept;
		iifname "wan0" tcp dport 8080 dnat to 10.0.1.10:8080
	}
}
$ sudo ip netns exec internet curl -s -m 2 http://192.168.100.1:8080/whoami; echo
{"servedBy": "app", "clientIp": "192.168.100.50", "xForwardedFor": null}
```

Padhna:

- Container ke andar `eth0@if8` — "mera jodidaar host ka interface number 8 hai". Host pe `bridge link` mein `8: v-app` — wahi veth ka doosra sira, `br-ems` bridge se juda. Docker host pe `ip link` mein `vethXXXX@ifN` interfaces isi tarah dikhte hain.
- Bridge pe saare "containers" ke veth ends.
- DNAT se pehle host ke 8080 pe kuch nahi tha (curl exit 7 = connect fail); rule ke baad request container tak gayi.
- Backend ko asli client IP (`192.168.100.50`) dikha — DNAT sirf destination badalta hai (source nahi). Load balancer lesson mein reverse proxy ke peeche client IP LB ka tha — farak note karo.

Docker CLI ka simulated example (illustrative):

```terminal
$ docker port ems-api-1
8080/tcp -> 0.0.0.0:8080
$ docker exec ems-api-1 cat /etc/resolv.conf
nameserver 127.0.0.11
options ndots:0
```

## 12. Common errors and solutions

```callout-mistake
Problem: `docker run -p 8080:8080` ke baad bhi browser mein nahi khulta
Kyun: App container ke andar 127.0.0.1 pe bind (DNAT container ke eth0 IP pe aata hai, loopback pe nahi), ya app doosre port pe.
Solution: App 0.0.0.0 pe (.NET: ASPNETCORE_HTTP_PORTS / URLS=http://+:8080); `docker logs` mein "Now listening on".
```

```callout-mistake
Galti: API container mein `Server=localhost,1433` (SQL doosre container mein)
Kyun: Container ka localhost sirf wahi container.
Solution: Service/container naam (`Server=sql,1433`) same user-defined network pe.
```

```callout-mistake
Galti: Database container pe `ports: ["1433:1433"]` production server pe
Kyun: DB host ke saare interfaces pe publish → internet/LAN se exposed (firewall bypass bhi ho sakta).
Solution: DB pe ports publish mat karo; sirf internal network; zarurat ho to `127.0.0.1:1433:1433`.
```

```callout-mistake
Problem: Docker start hone ke baad VPN wale internal servers unreachable
Kyun: Docker bridge subnet (172.17/16 ya naye networks) VPN range se overlap.
Solution: daemon.json `default-address-pools` / `bip` badlo, networks recreate karo.
```

## 13. Industry-level usage

- Compose ke project networks local dev / small deployments mein.
- Kubernetes CNI plugins (Azure CNI, Calico, Cilium) — har pod namespace + veth (ya eBPF) — same building blocks.
- Container hosts pe `DOCKER-USER` chain se custom firewall policies.
- Rootless Docker / Podman mein networking user-space (slirp4netns/pasta) — performance aur features alag.

## 14. Best practices

- User-defined networks; naam se discovery; IPs hardcode nahi.
- Sirf zaroori ports publish; internal services (DB, cache) bina publish.
- Local-only publish ke liye `127.0.0.1:` prefix.
- Address pools company network ke saath plan.
- Apps 0.0.0.0 pe bind (container ke andar).
- Firewall interaction samjho (DOCKER-USER).

## 15. Beginner interview questions

### Q1. Docker container ka apna IP kaise hota hai?
Har container ka apna network namespace; veth pair se bridge network se juda; Docker IPAM subnet se IP deta hai.

### Q2. `-p 8080:80` ka matlab?
Host ke port 8080 pe aane wala traffic container ke port 80 pe forward (HOST:CONTAINER).

### Q3. Default bridge aur user-defined bridge mein farak?
User-defined pe containers naam se ek doosre ko resolve kar sakte hain (embedded DNS) aur better isolation; default bridge pe naam-based discovery nahi.

### Q4. Container ke andar localhost kya hai?
Sirf usi container ka loopback — host ya doosre containers nahi.

## 16. Advanced interview questions

### Q1. Port publishing andar se kaise kaam karta hai?
Docker host pe NAT rules (DNAT in prerouting/output) banata hai: host:port → containerIP:port; outbound ke liye masquerade; userland-proxy kuch cases (jaise localhost se) handle karta hai.

### Q2. Docker published port ufw/host firewall bypass kyun karta hai?
Traffic DNAT ke baad FORWARD path se container ko jaata hai, host ke INPUT chain se nahi; ufw INPUT rules apply nahi hote. DOCKER-USER chain mein rules ya localhost-only publish.

### Q3. `--network host` kab use karoge aur risks?
High-performance / bahut saare ports (monitoring agents) — container host ka network share karta hai; isolation nahi, port conflicts, security risk; Docker Desktop pe behaviour alag.

### Q4. veth pair kya hai?
Virtual Ethernet cable ke do sire — ek namespace mein packet daalo to doosre se nikalta hai; containers ko host bridge se jodne ka standard tareeka.

## 17. Hands-on assignment

- [ ] Docker host (WSL + Docker) pe `docker network ls`, `docker network inspect bridge` chalao
- [ ] Ek container chala ke host pe `ip link` mein uska `veth` dhundho aur container ke `eth0@ifN` se match karo
- [ ] User-defined network pe do containers banao aur naam se ping/curl karo; default bridge pe try karke farak dekho
- [ ] App ko 127.0.0.1 pe bind karke `-p` ke saath fail hote dekho, phir 0.0.0.0
- [ ] Lab (netns) mein DNAT port mapping khud banao
- [ ] daemon.json mein address pool plan likho jo tumhare office/VPN range se overlap na kare

## 18. Revision notes

- Container network = network namespace + veth pair + bridge
- Outbound = masquerade (SNAT); `-p HOST:CONTAINER` = DNAT
- Drivers: bridge (default/user-defined), host, none, overlay, macvlan
- User-defined networks: embedded DNS 127.0.0.11, naam se discovery
- Container localhost ≠ host
- App 0.0.0.0 pe bind; DB ports publish mat karo
- Published ports firewall (ufw) bypass kar sakte — DOCKER-USER
- `default-address-pools` se VPN overlap avoid
