---
slug: ip-addresses-subnets-cidr
title: IP addresses, subnets aur CIDR (/24, /16 ka matlab)
module: networking
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [how-networks-work]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc1918
  - https://www.rfc-editor.org/rfc/rfc4632
  - https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq
  - https://docs.docker.com/engine/network/drivers/bridge/
lastVerified: 2026-12-11
---

## 1. What is it?

**IPv4 address** 32 bits ka number hai, 4 hisson (octets) mein likha jaata hai: `10.0.1.10`. Har octet 0–255.

**CIDR notation** `10.0.1.0/24` — `/24` batata hai ki shuru ke **24 bits network** ke hain, baaki **8 bits hosts** ke. Jitna bada `/number`, utna chhota network:

| CIDR | Netmask | Total addresses | Use |
| --- | --- | --- | --- |
| `/16` | 255.255.0.0 | 65,536 | Bada network (Azure VNet, Docker default bridge 172.17.0.0/16) |
| `/24` | 255.255.255.0 | 256 | Common subnet |
| `/26` | 255.255.255.192 | 64 | Chhota subnet |
| `/32` | 255.255.255.255 | 1 | Ek single IP (firewall rules) |

Har subnet mein pehla address = **network address**, aakhri = **broadcast** — hosts ko nahi milte (isliye /24 mein 254 usable). Cloud providers kuch aur bhi reserve karte hain (Azure har subnet mein 5).

**Private IP ranges (RFC 1918)** — internet pe route nahi hote, company/home/cloud networks ke andar:

- `10.0.0.0/8`
- `172.16.0.0/12` (172.16.x – 172.31.x)
- `192.168.0.0/16`

Baaki special: `127.0.0.0/8` (loopback / localhost), `169.254.0.0/16` (link-local; cloud metadata services jaise `169.254.169.254`).

**IPv6** (128 bits, `2001:db8::1`) bhi badh raha hai; concepts (prefix `/64`, subnets) same.

## 2. Why do we need it?

- Azure VNet banate waqt address space (`10.10.0.0/16`) aur subnets (`10.10.1.0/24` app, `10.10.2.0/24` db) aapko decide karne hain — galat plan = baad mein overlap / IP khatam.
- VNet peering / VPN tabhi chalta hai jab ranges overlap na karein.
- Docker / Kubernetes ke apne ranges (pod CIDR, service CIDR) company network se overlap kare to ajeeb routing bugs.
- Firewall/NSG rules CIDR mein likhe jaate hain: "sirf `10.10.1.0/24` se port 1433".

## 3. What problem does it solve?

1. **Kaun same network mein hai** → seedha baat; warna gateway.
2. **Address planning** → growth ke liye jagah, no overlaps.
3. **Security grouping** → subnet = trust zone (web, app, data), rules subnets pe.
4. **IPv4 ki kami** → private ranges + NAT.

## 4. Simple Hinglish explanation

IP address ko **PIN code + ghar number** samjho:

- `/24` = pehle 3 hisse (10.0.1) "colony ka PIN code" (network), aakhri hissa ghar number (host).
- `/16` = sirf pehle 2 hisse (10.0) PIN code — colony bahut badi (65 hazaar ghar).
- Do ghar ek hi colony mein (same network) → seedha chal ke mil sakte ho. Alag colony → main road (gateway) se jaana padega.

**Ek machine kaise decide karti hai "same network?"** Apna IP aur netmask dekh ke: `10.0.1.10/24` ke liye `10.0.1.anything` local hai; `10.0.2.30` nahi.

**Quick math:** host bits = 32 − prefix. Addresses = 2^(host bits).

- /24 → 8 bits → 256
- /26 → 6 bits → 64
- /28 → 4 bits → 16

**Subnetting:** ek bade block ko chhote mein todna. `10.10.0.0/16` VNet → `10.10.1.0/24` (app), `10.10.2.0/24` (db), `10.10.3.0/26` (management)...

Classful terms (Class A/B/C) purane hain; aaj CIDR chalta hai — tools (ipcalc) kabhi-kabhi class dikhate hain, use ignore karo.

## 5. Normal-life example

```analogy
Postal system (normal life)                → IP addressing
PIN code (colony)                          → Network part (/24 ke pehle 3 octets)
Ghar number                                → Host part
Badi colony (bahut ghar)                   → Chhota prefix (/16)
Chhoti gali (kam ghar)                     → Bada prefix (/26, /28)
Society ka internal intercom number        → Private IP (10.x, 192.168.x)
Society ka public phone number             → Public IP
Colony ke bahar jaane ka main gate         → Default gateway
```

Farak: PIN code fixed hota hai; IP networks hum khud design karte hain — isliye planning ki galti (overlap, chhota range) baad mein mehengi padti hai (re-IP karna painful).

## 6. Software development example

**EMS Azure VNet plan** (Azure module mein implement karenge):

```text
VNet  ems-vnet           10.10.0.0/16
  ├─ snet-app            10.10.1.0/24   (App Service VNet integration / AKS nodes)
  ├─ snet-data           10.10.2.0/24   (SQL private endpoint)
  ├─ snet-aks-pods       10.10.16.0/20  (agar pod IPs VNet se)
  └─ AzureBastionSubnet  10.10.255.0/26 (Bastion ka required naam)
```

Rules: subnets overlap na karein; company on-prem network (jaise `10.0.0.0/16`) se overlap na ho (VPN/peering ke liye); growth ke liye `/16` mein jagah chhodo.

**Docker:** default bridge `172.17.0.0/16`. Agar office VPN bhi `172.17.x.x` use kare to container se VPN wale servers tak traffic galat jagah — Docker daemon config mein `default-address-pools` badal sakte ho.

**NSG rule example:** "snet-data pe 1433 sirf snet-app (`10.10.1.0/24`) se allow".

## 7. Architecture diagram

```mermaid
flowchart TB
    VNET["ems-vnet 10.10.0.0/16 (65,536 addresses)"]
    VNET --> A["snet-app 10.10.1.0/24<br/>Ems.Api"]
    VNET --> D["snet-data 10.10.2.0/24<br/>SQL private endpoint"]
    VNET --> B["AzureBastionSubnet 10.10.255.0/26"]
    A -- "allow 1433 from 10.10.1.0/24" --> D
    ONP["On-prem 10.0.0.0/16<br/>(overlap nahi hona chahiye)"] -. "VPN" .- VNET
```

Ek bada address space (/16) chhote subnets (/24, /26) mein bata hai. Firewall rules subnets ke CIDR pe likhe jaate hain. On-prem network ka range alag hona chahiye taaki VPN ke paar routing sahi ho.

## 8. Step-by-step working process

Subnet planning ke steps:

1. Kitne environments (dev, staging, prod) aur kya on-prem / doosre VNets se connect honge — unke ranges list karo.
2. Har environment ke liye non-overlapping bada block (`10.10.0.0/16` prod, `10.20.0.0/16` staging).
3. Tiers ke hisaab se subnets (app, data, management), growth ke saath.
4. Special subnets ke naam/size requirements check karo (Azure Bastion, Gateway subnets — docs).
5. `ipcalc` se ranges verify karo.
6. Plan Git mein (IaC — Bicep/Terraform) document karo.

## 9. Installation and configuration

```bash
sudo apt install ipcalc
```

Online calculators bhi hain, lekin IaC code review mein `ipcalc` jaisa CLI kaafi. PowerShell mein bhi kuch modules hain; Python mein `ipaddress` module:

```bash
python3 -c "import ipaddress; n=ipaddress.ip_network('10.10.0.0/16'); print(list(n.subnets(new_prefix=24))[:3])"
```

## 10. Practical commands and code

```terminal
$ ipcalc -n 10.0.1.0/24
$ ipcalc -n 10.0.1.10/26
$ ipcalc -n 172.17.0.0/16 | grep -E 'Network|HostMin|HostMax|Hosts/Net'
$ sudo ip -n client addr add 10.0.2.30/24 dev eth0
$ sudo ip netns exec client ping -c 1 -W 1 10.0.1.10
```

```code-explain
ipcalc -n 10.0.1.10/26
1. ipcalc        → IP/subnet calculator
2. -n            → is version mein: colour/extra output off (option meaning ipcalc ke flavour pe depend; `ipcalc --help` dekho)
3. 10.0.1.10/26  → ek host IP + prefix; ipcalc batata hai ye kis network mein hai
```

## 11. Expected output

```terminal
#! recorded: ipcalc 0.51 (Ubuntu 24.04 workspace), 11 Dec 2026
$ ipcalc -n 10.0.1.0/24
Address:   10.0.1.0             00001010.00000000.00000001. 00000000
Netmask:   255.255.255.0 = 24   11111111.11111111.11111111. 00000000
Wildcard:  0.0.0.255            00000000.00000000.00000000. 11111111
=>
Network:   10.0.1.0/24          00001010.00000000.00000001. 00000000
HostMin:   10.0.1.1             00001010.00000000.00000001. 00000001
HostMax:   10.0.1.254           00001010.00000000.00000001. 11111110
Broadcast: 10.0.1.255           00001010.00000000.00000001. 11111111
Hosts/Net: 254                   Class A, Private Internet

$ ipcalc -n 10.0.1.10/26
Address:   10.0.1.10            00001010.00000000.00000001.00 001010
Netmask:   255.255.255.192 = 26 11111111.11111111.11111111.11 000000
Wildcard:  0.0.0.63             00000000.00000000.00000000.00 111111
=>
Network:   10.0.1.0/26          00001010.00000000.00000001.00 000000
HostMin:   10.0.1.1             00001010.00000000.00000001.00 000001
HostMax:   10.0.1.62            00001010.00000000.00000001.00 111110
Broadcast: 10.0.1.63            00001010.00000000.00000001.00 111111
Hosts/Net: 62                    Class A, Private Internet

$ ipcalc -n 172.17.0.0/16 | grep -E 'Network|HostMin|HostMax|Hosts/Net'
Network:   172.17.0.0/16        10101100.00010001. 00000000.00000000
HostMin:   172.17.0.1           10101100.00010001. 00000000.00000001
HostMax:   172.17.255.254       10101100.00010001. 11111111.11111110
Hosts/Net: 65534                 Class B, Private Internet
```

Binary column mein space network aur host bits ke beech ki seema dikhata hai. "Class A" purana classful label hai — ignore karo; "Private Internet" = RFC 1918 range.

**Lab demo — galat subnet:** ek naya `client` namespace usi bridge (switch) pe joda, lekin IP `10.0.2.30/24` diya:

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip -n client addr add 10.0.2.30/24 dev eth0
$ sudo ip -n client link set eth0 up
$ sudo ip netns exec client ping -c 1 -W 1 10.0.1.10
ping: connect: Network is unreachable
$ sudo ip -n client addr flush dev eth0
$ sudo ip -n client addr add 10.0.1.30/24 dev eth0
$ sudo ip netns exec client ping -c 1 -W 1 10.0.1.10
PING 10.0.1.10 (10.0.1.10) 56(84) bytes of data.
64 bytes from 10.0.1.10: icmp_seq=1 ttl=64 time=0.076 ms

--- 10.0.1.10 ping statistics ---
1 packets transmitted, 1 received, 0% packet loss, time 0ms
rtt min/avg/max/mdev = 0.076/0.076/0.076/0.000 ms
```

Cable (bridge) same tha, phir bhi `10.0.2.30/24` ne socha `10.0.1.10` doosre network mein hai, aur koi gateway configure nahi tha → "Network is unreachable". Sahi subnet ka IP dete hi ping chal gaya.

## 12. Common errors and solutions

```callout-mistake
Galti: VNet / Docker / Kubernetes ranges on-prem ya doosre VNets se overlap
Kyun: Planning ke bina default ranges.
Solution: Company-wide IP plan (IPAM sheet / tool); naye networks ke liye non-overlapping blocks.
```

```callout-mistake
Galti: Subnet bahut chhota (/28) rakhna "kaafi hai"
Kyun: Scale-out, AKS nodes/pods, private endpoints, cloud reserved IPs — jaldi khatam; subnet resize mushkil.
Solution: Growth ke liye jagah; Azure ke reserved 5 addresses gino.
```

```callout-mistake
Galti: /24 ka matlab "24 addresses" samajhna
Kyun: Prefix = network bits, hosts nahi.
Solution: Addresses = 2^(32 − prefix): /24 = 256.
```

```callout-mistake
Galti: Firewall rule mein `0.0.0.0/0` "test ke liye"
Kyun: Matlab poora internet allowed.
Solution: Specific CIDR (`/32` single IP, subnet CIDR); temporary rules ka expiry/ticket.
```

## 13. Industry-level usage

- IPAM (IP address management) — Azure Virtual Network Manager IPAM, spreadsheets ya NetBox jaise tools.
- Hub-spoke VNet designs: hub (firewall, VPN), spokes (apps) — non-overlapping ranges.
- Kubernetes: node subnet, pod CIDR, service CIDR — teeno alag aur company network se non-overlapping.
- NSG / firewall rules CIDR aur service tags ke saath.

## 14. Best practices

- Private ranges (RFC 1918) internal ke liye; overlap kabhi nahi.
- Har environment ka alag block; growth headroom.
- Subnets = security zones (web / app / data / management).
- IP plan code mein (IaC) aur documented.
- Rules mein minimum CIDR (`/32` jahan possible); `0.0.0.0/0` avoid.
- Docker/Kubernetes default ranges company network ke against check karo.

## 15. Beginner interview questions

### Q1. `/24` ka matlab?
Pehle 24 bits network ke; 256 addresses (254 usable hosts traditional networks mein).

### Q2. Private IP ranges kaunse hain?
10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 (RFC 1918).

### Q3. 127.0.0.1 kya hai?
Loopback — machine khud (localhost).

### Q4. /16 mein kitne addresses?
65,536 (2^16).

## 16. Advanced interview questions

### Q1. 10.10.0.0/16 VNet ko /24 subnets mein todo to kitne subnets?
256 (2^(24−16)): 10.10.0.0/24 se 10.10.255.0/24 tak.

### Q2. Do VNets peer karne hain lekin dono 10.0.0.0/16 hain — kya hoga?
Overlapping address spaces peer nahi ho sakte (routing ambiguous). Ek VNet re-address karna padega ya NAT-based design — isliye pehle se IP plan.

### Q3. Machine kaise decide karti hai packet direct bhejna hai ya gateway ko?
Destination IP ko apne interfaces ke network (IP AND netmask) se compare; routing table mein longest-prefix match — local subnet route match ho to direct (ARP), warna default gateway.

### Q4. Kubernetes cluster ke CIDRs plan karte waqt kya dekhoge?
Node subnet, pod CIDR (CNI ke hisaab se VNet IPs ya overlay), service CIDR, DNS service IP — sab non-overlapping, on-prem/peered VNets se alag, aur pods ki max count ke hisaab se size.

## 17. Hands-on assignment

- [ ] `ipcalc` se 10.10.0.0/16, 10.10.1.0/24, 10.10.3.0/26 ka HostMin/HostMax/Hosts nikaalo
- [ ] EMS ke liye dev (10.20.0.0/16) aur prod (10.10.0.0/16) ka subnet plan banao (app, data, bastion)
- [ ] Python `ipaddress` se /16 ke pehle 5 /24 subnets list karo
- [ ] Lab mein galat subnet wala demo khud dohrao ("Network is unreachable")
- [ ] Apne office / ghar network ka range (`ipconfig`) note karo aur check karo Docker ke 172.17.0.0/16 se overlap to nahi

## 18. Revision notes

- IPv4 = 32 bits; CIDR `/N` = N network bits; addresses = 2^(32−N)
- /16 = 65,536; /24 = 256; /26 = 64; /32 = 1
- Network + broadcast addresses hosts ko nahi (cloud aur reserve karta hai; Azure 5)
- Private: 10/8, 172.16/12, 192.168/16; loopback 127/8; link-local 169.254/16
- Same subnet → direct; warna gateway; route na ho → "Network is unreachable"
- Ranges overlap mat karo (peering/VPN/Docker/Kubernetes)
- Rules mein specific CIDR, `0.0.0.0/0` avoid
- Tools: `ipcalc`, Python `ipaddress`
