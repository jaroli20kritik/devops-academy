---
slug: firewalls-and-security-groups
title: Firewalls aur security groups — nftables, drop vs reject, Azure NSG
module: networking
difficulty: intermediate
order: 2
estimatedMinutes: 50
prerequisites: [routing-gateways-and-nat]
projectStep: null
officialDocs:
  - https://wiki.nftables.org/wiki-nftables/index.php/Main_Page
  - https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview
  - https://help.ubuntu.com/community/UFW
  - https://kubernetes.io/docs/concepts/services-networking/network-policies/
lastVerified: 2026-12-11
---

## 1. What is it?

**Firewall** rules ka set hai jo decide karta hai kaunsa traffic allow, kaunsa block. Rules aam taur pe match karte hain: source IP/CIDR, destination, protocol (TCP/UDP/ICMP), port, direction (inbound/outbound), aur connection state.

Kahan-kahan firewalls hote hain:

| Level | Example |
| --- | --- |
| Host firewall (Linux) | nftables (modern), iptables (legacy), ufw (simple frontend) |
| Host firewall (Windows) | Windows Defender Firewall |
| Cloud network | **Azure NSG** (subnet / NIC pe), AWS Security Groups |
| Central firewall | Azure Firewall, Palo Alto, etc. (hub mein) |
| Kubernetes | NetworkPolicy (pod-to-pod) |
| Application | WAF (L7 — SQL injection, OWASP rules) |

**Stateful firewall:** allowed connection ke reply packets automatically allowed (`ct state established,related accept`) — har direction ke liye alag rule nahi likhna padta. Azure NSG bhi stateful hai.

**Drop vs reject:**

- **Drop** — packet chupchaap phenk do → client ko **timeout**.
- **Reject** — mana karke batao (TCP RST / ICMP unreachable) → client ko turant **refused**.

## 2. Why do we need it?

- SQL Server (1433) ko sirf EMS API se reachable hona chahiye — internet se ya doosre subnets se nahi.
- Default-deny + least privilege: jo explicitly allowed nahi, wo block.
- Compliance (PCI, ISO) network segmentation maangti hai.
- Troubleshooting ka sabse common reason: "connection timeout" = kisi layer pe firewall drop.

## 3. What problem does it solve?

1. **Attack surface** — sirf zaroori ports/sources.
2. **Lateral movement** — ek server compromise ho to baaki tak raasta band (segmentation).
3. **Accidental exposure** — database internet pe khula na rahe.
4. **Auditability** — rules IaC mein, review aur history.

## 4. Simple Hinglish explanation

Firewall = **building ka security guard + visitor list**:

- **Default policy drop** = "list mein naam nahi to andar nahi".
- **Rule** = "IT department (10.0.1.10) ke log sirf conference room 1433 mein ja sakte hain".
- **Stateful** = andar gaye visitor ko bahar nikalne ke liye alag permission nahi chahiye.
- **Drop** = guard chupchaap anjaan bana rehta hai — visitor darwaze pe intezaar karta rehta hai (timeout).
- **Reject** = guard turant bolta hai "entry nahi" (refused).
- **Order** = guard list upar se padhta hai; pehla matching rule faisla (nftables mein terminal actions jaise accept/drop pe ruk jaata; Azure NSG mein **priority number** — kam number pehle).

**Ping chalta hai lekin app nahi** — kyunki firewall ICMP allow kar sakta hai aur port block. Isliye "ping ho raha hai to network theek" galat assumption (lab mein asli demo).

## 5. Normal-life example

```analogy
Building (normal life)                       → Firewall
Visitor list                                 → Rules (source, port, protocol)
"List mein nahi to entry nahi"               → Default deny (policy drop)
Andar gaye ko bahar jaane ke liye pass nahi   → Stateful (established allowed)
Guard chup (visitor wait karta rahe)         → Drop → client timeout
Guard: "entry nahi" turant                    → Reject → connection refused
Priority wali list (pehle VIP rules)          → NSG priority (kam number pehle)
Har floor ka apna guard                      → Defense in depth (NSG + host FW + NetworkPolicy)
```

Farak: guard insaan hai — "chalo jaane do" keh sakta hai; firewall rules exact hain, isliye galat CIDR ek character se poora internet khol sakta hai (`0.0.0.0/0`).

## 6. Software development example

**Lab: db machine ka firewall (nftables)** — 1433 sirf `app` (10.0.1.10) se:

```text
table inet filter {
  chain input {
    type filter hook input priority filter; policy drop;
    ct state established,related accept
    iif "lo" accept
    ip saddr 10.0.1.10 tcp dport 1433 counter accept comment "EMS API -> SQL"
    icmp type echo-request accept
    counter comment "dropped"
  }
}
```

Test: `app` se 1433 → success; `client` (10.0.1.30) se 1433 → **timeout** (drop); `client` se ping → **success** (ICMP allowed). Phir reject rule add → `client` ko turant **refused**.

**Azure NSG (same intent) — snet-data pe inbound:**

| Priority | Name | Source | Dest port | Protocol | Action |
| --- | --- | --- | --- | --- | --- |
| 100 | allow-api-to-sql | 10.10.1.0/24 | 1433 | TCP | Allow |
| 4000 | deny-all-inbound | Any | Any | Any | Deny |
| 65000+ | (default rules: AllowVnetInBound, AllowAzureLoadBalancerInBound, DenyAllInBound) | | | | |

Dhyan: NSG ke **default rules** mein `AllowVnetInBound` hai — VNet ke andar sab allowed by default! Isliye explicit deny rule (priority 4000) chahiye agar subnet-level isolation chahiye. Default rules aur service tags Azure module mein detail.

**Kubernetes NetworkPolicy** (Kubernetes module): sirf `app: ems-api` pods se `ems-sql` pods pe 1433.

## 7. Architecture diagram

```mermaid
flowchart LR
    APP["app 10.0.1.10"] -->|"TCP 1433 ✔ accept (rule)"| FW{"db firewall<br/>policy drop"}
    CL["client 10.0.1.30"] -->|"TCP 1433 ✖ drop → timeout"| FW
    CL -->|"ICMP ping ✔ (allowed)"| FW
    FW --> DB["db 10.0.1.20<br/>SQL :1433"]
    subgraph Azure["Azure equivalent"]
        NSG["NSG on snet-data<br/>100 allow 10.10.1.0/24:1433<br/>4000 deny all"]
    end
```

Default policy drop hai; sirf app ka 1433 allow. Client ka ping allow hone se "network theek lagta hai" lekin uska 1433 drop ho kar timeout deta hai. Azure mein same intent NSG priorities se.

## 8. Step-by-step working process

Firewall issue debug ("connection timeout"):

1. Source se `nc -zv -w 3 host port` — timeout (drop/route) ya refused (service down/reject)?
2. Destination pe service listen kar rahi? (`ss -tlnp`) — agar refused tha.
3. Path ke saare firewalls list karo: source host FW (egress), NSG (source subnet outbound + dest subnet inbound), central firewall, dest host FW, Kubernetes NetworkPolicy.
4. Har layer pe rule + counters/logs dekho (nft counters, NSG flow logs, Azure Network Watcher "IP flow verify").
5. Minimum rule add karo (specific source CIDR, port, protocol).
6. Dobara test; rule IaC mein commit.

## 9. Installation and configuration

Ubuntu:

```bash
sudo apt install nftables
sudo nft list ruleset
```

Simple servers ke liye **ufw** (Ubuntu ka frontend):

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 10.0.1.10 to any port 1433 proto tcp
sudo ufw allow OpenSSH
sudo ufw enable
sudo ufw status numbered
```

**SSH session mein firewall enable karne se pehle SSH allow karo** — warna khud lock out.

Docker note: Docker containers ke published ports ke liye apne iptables/nftables rules banata hai; host ka ufw unhe hamesha block nahi karta — Docker docs ka "Packet filtering and firewalls" section padho.

Azure: NSG rules portal / CLI / Bicep; Network Watcher se flow logs aur IP flow verify.

## 10. Practical commands and code

```terminal
$ sudo ip netns exec db nft -f /home/claude/rec/lab/ems-db-fw.nft
$ sudo ip netns exec app nc -zv -w 3 10.0.1.20 1433
$ sudo ip netns exec client nc -zv -w 3 10.0.1.20 1433
$ sudo ip netns exec client ping -c 1 -W 1 10.0.1.20
$ sudo ip netns exec db nft list chain inet filter input
$ sudo ip netns exec db nft add rule inet filter input tcp dport 1433 reject with tcp reset
```

```code-explain
ip saddr 10.0.1.10 tcp dport 1433 counter accept comment "EMS API -> SQL"
1. ip saddr 10.0.1.10   → source IP sirf EMS API
2. tcp dport 1433       → destination port SQL Server
3. counter              → kitne packets/bytes match hue (debug ke liye)
4. accept               → allow (aage ke rules check nahi)
5. comment "..."        → rule ka purpose (reviews/audit ke liye)
```

## 11. Expected output

```terminal
#! recorded: Linux network namespaces lab + nftables (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec db nft -f /home/claude/rec/lab/ems-db-fw.nft
$ sudo ip netns exec app nc -zv -w 3 10.0.1.20 1433
Connection to 10.0.1.20 1433 port [tcp/ms-sql-s] succeeded!
$ sudo ip netns exec client nc -zv -w 3 10.0.1.20 1433; echo "exit: $?"
nc: connect to 10.0.1.20 port 1433 (tcp) timed out: Operation now in progress
exit: 1
$ sudo ip netns exec client ping -c 1 -W 1 10.0.1.20 | tail -n 2
1 packets transmitted, 1 received, 0% packet loss, time 0ms
rtt min/avg/max/mdev = 0.062/0.062/0.062/0.000 ms
$ sudo ip netns exec db nft list chain inet filter input
table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;
		ct state established,related accept
		iif "lo" accept
		ip saddr 10.0.1.10 tcp dport 1433 counter packets 1 bytes 60 accept comment "EMS API -> SQL"
		icmp type echo-request accept
		counter packets 3 bytes 180 comment "dropped"
	}
}
$ sudo ip netns exec db nft add rule inet filter input tcp dport 1433 reject with tcp reset
$ sudo ip netns exec client nc -zv -w 3 10.0.1.20 1433; echo "exit: $?"
nc: connect to 10.0.1.20 port 1433 (tcp) failed: Connection refused
exit: 1
```

Padhna:

- App ka 1 packet (SYN) accept rule pe gina gaya; baaki handshake packets `established` rule ne allow kiye.
- Client ke SYN retries "dropped" counter mein (3 packets) — client 3 second tak intezaar karta raha (timeout).
- Ping chal gaya kyunki ICMP allowed hai — "ping theek, app fail" ka asli example.
- Reject rule ke baad wahi connection turant "refused".

## 12. Common errors and solutions

```callout-mistake
Galti: "ping ho raha hai, matlab firewall issue nahi"
Kyun: ICMP aur TCP port alag rules; port block ho sakta hai.
Solution: Hamesha port-level test (`nc -zv`, `curl`).
```

```callout-mistake
Galti: NSG mein test ke liye `Source: Any, Port: 1433, Allow` aur bhool jaana
Kyun: Database internet/poore VNet ke liye khul gaya.
Solution: Specific CIDR / application security groups; temporary rules ka expiry; policy (Azure Policy) se `Any` source pe block.
```

```callout-mistake
Galti: Server pe firewall enable kiya, SSH rule bhool gaye
Kyun: Default deny ne apni session bhi kaat di.
Solution: Pehle SSH allow, doosra session khula rakh ke test; cloud console / Bastion backup access.
```

```callout-mistake
Problem: Rule add kiya phir bhi block
Kyun: Rule order/priority (pehle wala deny match), galat direction (inbound vs outbound), path mein doosra firewall.
Solution: Counters/flow logs se dekho kaunsa rule match ho raha; path ke saare layers check karo.
```

## 13. Industry-level usage

- Defense in depth: NSG + Azure Firewall + host firewall + Kubernetes NetworkPolicy + WAF.
- Zero trust: network location pe bharosa nahi — identity + encryption + segmentation.
- Rules IaC (Bicep/Terraform) mein, PR review, drift detection.
- Flow logs → SIEM (Sentinel) for investigations.
- Application security groups (ASGs) Azure mein — IPs ki jagah role-based groups (web, api, db).

## 14. Best practices

- Default deny inbound; explicit allows minimum.
- Source specific (CIDR/ASG/service tags), port specific, protocol specific.
- Internal traffic ke liye bhi segmentation (data subnet sirf app subnet se).
- Rules ke comments/names meaningful; owner aur ticket reference.
- Drop vs reject consciously (internal services pe reject se fast failure, internet-facing pe drop common).
- Regularly unused rules audit karo.

## 15. Beginner interview questions

### Q1. Firewall kya karta hai?
Rules (source, destination, port, protocol, state) ke hisaab se traffic allow ya block karta hai.

### Q2. Stateful firewall ka matlab?
Allowed connection ke return packets automatically allow — connection state track hota hai.

### Q3. Azure NSG kya hai?
Subnet ya NIC pe lagne wala stateful filter jisme priority-ordered allow/deny rules (inbound/outbound) hote hain.

### Q4. Drop aur reject mein farak?
Drop chupchaap phenkta hai (client timeout); reject mana karke batata hai (client ko turant refused/unreachable).

## 16. Advanced interview questions

### Q1. NSG default rules mein kya hai aur subnet isolation ke liye kya karoge?
Inbound: AllowVnetInBound, AllowAzureLoadBalancerInBound, DenyAllInBound (65000+ priorities). VNet ke andar sab by default allowed, isliye isolation ke liye custom deny (e.g. priority 4000) + specific allows chahiye.

### Q2. Connection timeout troubleshoot karte waqt kaunse layers check karoge?
Source host egress FW, source subnet NSG outbound, routes/UDR/central firewall, destination subnet NSG inbound, destination host FW, Kubernetes NetworkPolicy, service listen/bind; tools: nc, tcpdump, NSG flow logs, IP flow verify.

### Q3. Docker aur host firewall (ufw) ke saath kya gotcha hai?
Docker published ports ke liye apne iptables/nftables rules (DOCKER chains) insert karta hai jo ufw ke INPUT rules ko bypass kar sakte hain; isliye container port "ufw deny" ke bawajood khula reh sakta hai. DOCKER-USER chain ya bind to 127.0.0.1 use karo.

### Q4. NetworkPolicy aur NSG mein farak?
NSG VNet/subnet/NIC level pe IP/port based (Azure fabric). NetworkPolicy cluster ke andar pods ke labels ke basis pe (CNI enforce karta hai) — pod IPs dynamic hain isliye labels. Dono complement karte hain.

## 17. Hands-on assignment

- [ ] Lab mein db firewall rules apply karke app (allow) aur client (timeout) test karo
- [ ] Drop ko reject mein badal ke client ka experience compare karo
- [ ] Counters se dekho kaunse rule pe kitne packets
- [ ] WSL/VM mein ufw se: default deny incoming, SSH allow, ek port allow from specific IP
- [ ] EMS Azure ke liye snet-app aur snet-data ke NSG rules ki table banao (priorities ke saath)
- [ ] Ek "connection timeout" incident ka layer-wise checklist apne runbook mein add karo

## 18. Revision notes

- Firewall = rules: source, destination, protocol, port, direction, state
- Default deny + least privilege
- Stateful: `ct state established,related accept`
- Drop → timeout; reject → refused
- Ping ≠ port open
- Azure NSG: priority (kam pehle), stateful, default AllowVnetInBound
- Layers: host FW, NSG, Azure Firewall, NetworkPolicy, WAF
- Tools: `nft list ruleset`, counters, `ufw`, NSG flow logs, IP flow verify
