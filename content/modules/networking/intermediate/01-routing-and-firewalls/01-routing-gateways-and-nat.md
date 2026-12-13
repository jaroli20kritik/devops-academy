---
slug: routing-gateways-and-nat
title: Routing, gateways aur NAT — private network internet tak kaise pahunchta hai
module: networking
difficulty: intermediate
order: 1
estimatedMinutes: 50
prerequisites: [ip-addresses-subnets-cidr, ports-tcp-udp]
projectStep: null
officialDocs:
  - https://man7.org/linux/man-pages/man8/ip-route.8.html
  - https://wiki.nftables.org/wiki-nftables/index.php/Performing_Network_Address_Translation_(NAT)
  - https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-udr-overview
  - https://learn.microsoft.com/en-us/azure/nat-gateway/nat-overview
lastVerified: 2026-12-11
---

## 1. What is it?

**Routing** = packet ko ek network se doosre network tak pahunchane ka faisla. Har machine/router ke paas **routing table** hoti hai: "is destination range ke liye packet kis interface / kis next hop (gateway) ko do".

- **Connected route** — apna subnet (seedha).
- **Default route** (`0.0.0.0/0`, Linux mein `default`) — "baaki sab yahan bhejo" (default gateway).
- **Longest prefix match** — sabse specific match jeetta hai (`/24` route `/0` se pehle).

**Router** woh machine hai jo packets ek interface se doosre pe **forward** karti hai (Linux mein `net.ipv4.ip_forward=1`).

**NAT (Network Address Translation):**

- **SNAT / masquerade** — private IPs (10.x) ko bahar jaate waqt router apne public/outer IP se badal deta hai. Reply router pe aata hai, router wapas andar wale ko de deta hai. Isi se private networks internet use karte hain (ghar ka Wi-Fi router, Azure NAT Gateway, Docker containers ka outbound).
- **DNAT / port forwarding** — bahar ka `publicIP:8080` → andar ka `10.0.1.10:80` (Docker `-p`, load balancer inbound rules) — Docker lesson mein demo.

Lab: `router` namespace ke do interfaces — LAN `10.0.1.1` aur WAN `192.168.100.1`; `internet` host `192.168.100.50`.

## 2. Why do we need it?

- Azure VMs / AKS nodes private IPs pe; outbound internet (NuGet restore, container pulls) NAT se — **Azure NAT Gateway** ya load balancer outbound rules.
- Third-party API ko aapka outbound IP whitelist karna hai → NAT Gateway ka static public IP batana.
- Hub-spoke: User Defined Routes (UDR) se saara traffic firewall se guzaarna.
- Docker containers internet tak kaise jaate hain? Host ka NAT (masquerade).
- "Outbound connection fail" incidents: route missing, NAT missing, SNAT port exhaustion.

## 3. What problem does it solve?

1. **Networks ko jodna** — routers + routes.
2. **IPv4 ki kami** — hazaaron private machines ek public IP ke peeche (SNAT).
3. **Security** — private machines seedhe internet se reachable nahi (inbound by default nahi).
4. **Traffic control** — UDRs se traffic inspection (firewall) ke through.

## 4. Simple Hinglish explanation

**Society ka example:**

- Society ke andar flats ke internal numbers (private IPs `10.0.1.x`).
- Bahar ki duniya sirf society ka **main address** jaanti hai (router ka outer IP `192.168.100.1`).
- Aap courier bhejte ho → gate ka guard (router) "From: Flat 10" kaat ke "From: Society main gate" likh deta hai aur register mein note karta hai (**NAT table / connection tracking**).
- Jawab main gate pe aata hai → guard register dekh ke Flat 10 tak pahunchata hai.
- Bahar wala seedha "Flat 10" ko courier nahi bhej sakta — uske paas aapka internal address ka raasta hi nahi (lab mein asli demo: "Network is unreachable").

**Routing table** = guard ki diary: "10.0.1.x → andar wali gali (eth0); 192.168.100.x → bahar wali sadak (wan0)".

**Forwarding off** = guard ka rule "kisi ka saman aage mat le jao" — Linux by default router nahi hota; `ip_forward=1` se banta hai.

## 5. Normal-life example

```analogy
Society (normal life)                          → Network
Flat ke internal numbers                       → Private IPs (10.0.1.x)
Society ka main address                        → Router ka outer/public IP
Gate ka guard jo courier aage bhejta hai       → Router (ip_forward=1)
Guard "From" badal ke main gate likhta hai     → SNAT / masquerade
Guard ka register (kiska courier tha)          → Connection tracking (conntrack)
Guard ki diary: kaunsi gali kahan              → Routing table
"Gate pe 8080 aaye to Flat 10 ko do"           → DNAT / port forwarding
```

Farak: guard ek waqt mein kuch couriers handle karta hai; NAT ek public IP ke peeche hazaaron connections ko **ports** se alag rakhta hai — aur bahut zyada outbound connections pe SNAT ports khatam ho sakte hain (port exhaustion).

## 6. Software development example

**EMS Azure outbound design (Azure module):**

```text
snet-app (10.10.1.0/24) ── default route ──> Azure NAT Gateway (public IP 20.x.x.x) ──> Internet
                                              (NuGet, external payroll API — unhe 20.x.x.x whitelist karna)
snet-data (10.10.2.0/24) ── koi internet route nahi (data subnet locked)
```

**Lab ke steps (asli):**

1. `app` → internet ping: fail (router forward nahi kar raha).
2. Router pe `ip_forward=1`: packet internet host tak pahuncha (tcpdump mein source `10.0.1.10`) — lekin reply nahi aaya kyunki internet host ko `10.0.1.0/24` ka raasta pata hi nahi.
3. Router pe **masquerade** (nftables): ab internet host ko source `192.168.100.1` dikhta hai, reply router pe aata hai, router andar pahunchata hai → ping success.
4. `traceroute` mein 2 hops: router, phir destination.

nftables NAT rule:

```text
table ip nat {
  chain postrouting {
    type nat hook postrouting priority srcnat; policy accept;
    ip saddr 10.0.1.0/24 oifname "wan0" masquerade
  }
}
```

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant A as app 10.0.1.10
    participant R as router (10.0.1.1 | 192.168.100.1)
    participant I as internet host 192.168.100.50
    A->>R: ICMP src=10.0.1.10 dst=192.168.100.50 (default route)
    Note over R: ip_forward=1 + masquerade:<br/>src 10.0.1.10 → 192.168.100.1 (conntrack entry)
    R->>I: ICMP src=192.168.100.1
    I-->>R: reply dst=192.168.100.1
    Note over R: conntrack se wapas: dst → 10.0.1.10
    R-->>A: reply
    I-xA: Seedha 10.0.1.10? "Network is unreachable" (private IP ka raasta nahi)
```

App default gateway (router) ko packet deta hai. Router forward karte waqt source IP apna bana deta hai aur yaad rakhta hai; reply aane pe wapas app tak pahunchata hai. Bahar wala host private IP tak seedha nahi pahunch sakta.

## 8. Step-by-step working process

Outbound connectivity debug:

1. Source pe `ip route` — default route hai? sahi gateway?
2. `traceroute -n <dest>` — kahan tak pahunchta hai (pehla hop gateway?).
3. Gateway/router pe forwarding on? (cloud mein ye platform sambhalta hai).
4. NAT hai? (bina NAT private source IP internet pe reply nahi paata).
5. Destination tak packet pahuncha? (`tcpdump` destination pe — source IP kya dikh raha).
6. Firewall / NSG / route table (UDR) blocks?
7. Cloud: NAT Gateway / outbound rules / Azure Firewall SNAT ports.

## 9. Installation and configuration

```bash
sudo apt install iproute2 traceroute nftables tcpdump
```

Linux router ke basics (lab jaisa):

```bash
sudo sysctl -w net.ipv4.ip_forward=1                     # temporary
echo "net.ipv4.ip_forward=1" | sudo tee /etc/sysctl.d/99-forward.conf   # permanent
sudo ip route add 10.20.0.0/16 via 10.0.1.254            # static route example
```

Windows equivalents: `route print`, `tracert`, `Get-NetRoute`.

Azure: route tables (UDR) subnets se associate; system routes automatically; `az network nic show-effective-route-table` se kisi NIC ke effective routes (Azure module).

## 10. Practical commands and code

```terminal
$ sudo ip netns exec app ping -c 1 -W 1 192.168.100.50 | tail -n 2
$ sudo ip netns exec router sysctl -w net.ipv4.ip_forward=1
$ sudo ip netns exec internet ip route
$ sudo ip netns exec router nft add rule ip nat postrouting ip saddr 10.0.1.0/24 oifname "wan0" masquerade
$ sudo ip netns exec app traceroute -n -q 1 -w 1 192.168.100.50
$ sudo ip netns exec router ip route
```

```code-explain
nft add rule ip nat postrouting ip saddr 10.0.1.0/24 oifname "wan0" masquerade
1. nft add rule ip nat postrouting → "nat" table ki "postrouting" chain (packet bahar jaane se theek pehle)
2. ip saddr 10.0.1.0/24            → sirf LAN se aane wale packets
3. oifname "wan0"                  → jo WAN interface se bahar ja rahe hain
4. masquerade                      → source IP ko wan0 ke IP se badlo (dynamic SNAT)
```

## 11. Expected output

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec app ping -c 1 -W 1 192.168.100.50 | tail -n 2
1 packets transmitted, 0 received, 100% packet loss, time 0ms

$ sudo ip netns exec router sysctl net.ipv4.ip_forward
net.ipv4.ip_forward = 0
$ sudo ip netns exec router sysctl -w net.ipv4.ip_forward=1
net.ipv4.ip_forward = 1
$ sudo ip netns exec internet ip route
192.168.100.0/24 dev eth0 proto kernel scope link src 192.168.100.50 
$ sudo ip netns exec app ping -c 1 -W 2 192.168.100.50 | tail -n 2
1 packets transmitted, 0 received, 100% packet loss, time 0ms

$ cat /tmp/cap1.txt
11:19:26.980720 IP 10.0.1.10 > 192.168.100.50: ICMP echo request, id 1329, seq 1, length 64

$ sudo ip netns exec router nft list table ip nat
table ip nat {
	chain postrouting {
		type nat hook postrouting priority srcnat; policy accept;
		ip saddr 10.0.1.0/24 oifname "wan0" masquerade
	}
}
$ sudo ip netns exec app ping -c 1 -W 2 192.168.100.50 | tail -n 2
1 packets transmitted, 1 received, 0% packet loss, time 0ms
rtt min/avg/max/mdev = 0.723/0.723/0.723/0.000 ms
$ cat /tmp/cap2.txt
11:19:31.046723 IP 192.168.100.1 > 192.168.100.50: ICMP echo request, id 1347, seq 1, length 64
11:19:31.046739 IP 192.168.100.50 > 192.168.100.1: ICMP echo reply, id 1347, seq 1, length 64
$ sudo ip netns exec app traceroute -n -q 1 -w 1 192.168.100.50
traceroute to 192.168.100.50 (192.168.100.50), 30 hops max, 60 byte packets
 1  10.0.1.1  0.275 ms
 2  192.168.100.50  0.185 ms
$ sudo ip netns exec router ip route
10.0.1.0/24 dev eth0 proto kernel scope link src 10.0.1.1 
192.168.100.0/24 dev wan0 proto kernel scope link src 192.168.100.1 
$ sudo ip netns exec internet ping -c 1 -W 1 10.0.1.10 2>&1 | head -n 2
ping: connect: Network is unreachable
```

(`/tmp/cap1.txt`, `cap2.txt` = internet host pe background mein chal rahe `tcpdump` ka output; NAT table ke 3 `nft add` commands aur beech ke `sleep` yahan chhote kiye.) Teen stages saaf dikhte hain:

1. Forwarding off → packet router pe hi ruk gaya.
2. Forwarding on, NAT nahi → internet host tak pahuncha (`10.0.1.10 >`), lekin reply nahi gaya (koi `echo reply` nahi) kyunki internet host ke route table mein sirf `192.168.100.0/24` hai.
3. NAT ke baad → source `192.168.100.1`, reply aaya, ping success.

## 12. Common errors and solutions

```callout-mistake
Problem: Private VM/container se internet "timeout" lekin DNS resolve ho raha
Kyun: Default route / NAT / outbound rule missing (cloud mein NAT Gateway ya outbound access nahi).
Solution: `ip route`, `traceroute -n`; cloud mein subnet ka outbound path (NAT Gateway, firewall, UDR) check.
```

```callout-mistake
Galti: Static route add kiya lekin reboot ke baad gayab
Kyun: `ip route add` temporary hota hai.
Solution: Netplan / systemd-networkd config mein; cloud mein route tables (IaC).
```

```callout-mistake
Problem: Partner API kehta hai "aapka IP whitelisted nahi" jabki aapne VM ka IP diya
Kyun: Outbound traffic NAT Gateway / firewall ke public IP se jaata hai, VM ke private/ephemeral IP se nahi.
Solution: Effective outbound IP pata karo (NAT Gateway public IP) aur wahi whitelist karwao.
```

```callout-mistake
Problem: High traffic pe intermittent outbound connection failures
Kyun: SNAT port exhaustion (bahut saare naye connections ek public IP ke peeche).
Solution: Connection pooling/keep-alive (HttpClientFactory), NAT Gateway (zyada SNAT ports / zyada IPs).
```

## 13. Industry-level usage

- Azure: system routes + UDRs; NAT Gateway for outbound; Azure Firewall hub mein; forced tunneling on-prem.
- Kubernetes: nodes ka SNAT outbound, pod CIDR routing (CNI), egress gateways for fixed IPs.
- Docker: host pe masquerade rule containers ke outbound ke liye (Docker khud banata hai).
- Network troubleshooting mein `traceroute`/`mtr` aur cloud "effective routes" tools.

## 14. Best practices

- Outbound internet sirf zaroori subnets ko; data subnets locked.
- Fixed outbound IP chahiye to NAT Gateway (documented).
- Routes IaC mein; manual changes avoid.
- HTTP clients mein connection reuse (SNAT exhaustion se bachav).
- Debug: route → traceroute → destination capture (source IP kya dikh raha).
- Asymmetric routing (jaate ek raaste, aate doosre) se bachna — stateful firewalls drop karte hain.

## 15. Beginner interview questions

### Q1. Routing table kya hai?
Destination ranges ke liye packet ka next hop / interface batane wali table; default route baaki sab ke liye.

### Q2. NAT kyun use karte hain?
Private IP wali machines ko ek (ya kuch) public IP ke through internet access dene ke liye, aur internal addresses chhupane ke liye.

### Q3. Default route kya hai?
`0.0.0.0/0` — jis destination ka specific route na ho, use default gateway pe bhejo.

### Q4. traceroute kya dikhata hai?
Destination tak ke raaste ke routers (hops) aur har hop ka latency.

## 16. Advanced interview questions

### Q1. SNAT aur DNAT mein farak, DevOps examples ke saath?
SNAT source address badalta hai (outbound: containers/VMs → internet via host/NAT Gateway). DNAT destination badalta hai (inbound: `docker run -p 8080:80`, load balancer inbound rules → private backend).

### Q2. Longest prefix match kya hai?
Kai routes match karein to sabse specific (bada prefix) jeetta hai — 10.10.1.0/24 route 10.10.0.0/16 aur 0.0.0.0/0 pe priority leta hai. UDRs mein isi se traffic firewall pe divert karte hain.

### Q3. SNAT port exhaustion kya hai aur kaise bachoge?
Ek public IP ke peeche ek destination (IP:port) ke liye limited source ports; bahut saare short-lived connections se khatam → naye connections fail. Fix: connection pooling/keep-alive, NAT Gateway (zyada ports/IPs), private endpoints (Azure services ke liye internet path hi nahi).

### Q4. Lab mein forwarding on karne ke baad bhi ping kyun fail hua?
Packet internet host tak pahuncha lekin uske paas 10.0.1.0/24 ka route nahi tha (aur internet pe private IPs route nahi hote), isliye reply nahi gaya; masquerade ne source ko router ka WAN IP bana diya jisse reply wapas aa saka.

## 17. Hands-on assignment

- [ ] WSL mein `ip route` aur Windows mein `route print` compare karo — default gateway dhundho
- [ ] `traceroute -n 1.1.1.1` (internet ho to) chala ke hops samjho
- [ ] Lab (netns) banao aur teeno stages (forward off, forward on bina NAT, NAT) khud reproduce karo
- [ ] `tcpdump` se dono cases mein internet host pe source IP dekho
- [ ] EMS Azure design mein kaunse subnets ko outbound chahiye aur kaise (NAT Gateway) — ek page likho
- [ ] Ek UDR scenario likho: saara snet-app traffic Azure Firewall (10.10.0.4) se

## 18. Revision notes

- Routing table: connected routes + default route; longest prefix match
- Linux router: `net.ipv4.ip_forward=1`
- SNAT/masquerade: private → outer IP (outbound); DNAT: port forwarding (inbound)
- Conntrack replies ko wapas sahi host tak le jaata hai
- Private IPs internet pe route nahi hote → bahar se seedha nahi pahunch sakte
- Commands: `ip route`, `traceroute -n`, `sysctl ip_forward`, `nft ... masquerade`, `tcpdump`
- Azure: UDRs, NAT Gateway (fixed outbound IP), SNAT exhaustion
- Docker outbound = host masquerade
