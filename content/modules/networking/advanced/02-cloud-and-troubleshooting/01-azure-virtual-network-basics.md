---
slug: azure-virtual-network-basics
title: Azure Virtual Network basics — VNet, subnets, NSG, peering, private endpoints
module: networking
difficulty: advanced
order: 1
estimatedMinutes: 50
prerequisites: [ip-addresses-subnets-cidr, firewalls-and-security-groups, dns]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-overview
  - https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq
  - https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview
  - https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/plan-for-ip-addressing
lastVerified: 2026-12-11
---

## 1. What is it?

**Azure Virtual Network (VNet)** Azure mein aapka private network hai — pichhle lessons ke saare concepts (CIDR, subnets, routes, firewalls, DNS) ka cloud version:

| Concept | Azure resource |
| --- | --- |
| Address space | VNet (`10.10.0.0/16`) |
| Subnets | Subnets (`snet-app`, `snet-data`) — Azure har subnet mein 5 IPs reserve karta hai |
| Firewall rules | **NSG** (subnet / NIC pe), Azure Firewall (central) |
| Routes | System routes + **route tables (UDR)** |
| Outbound internet | Default outbound (purane setups) / **NAT Gateway** (recommended for fixed IP) |
| Inbound | Public IP + Load Balancer / Application Gateway / Front Door |
| Private access to PaaS | **Private Endpoint** (PaaS ka private IP aapke subnet mein) + **Private DNS zone** |
| VNets jodna | **VNet peering** (non-transitive), VPN Gateway / ExpressRoute (on-prem) |
| Secure admin access | **Azure Bastion** (subnet ka naam `AzureBastionSubnet`, minimum /26) |

VNets free hain; NAT Gateway, Bastion, Firewall, VPN Gateway, Private Endpoints, peering data transfer — **paid** (pricing pages dekho). Azure module mein ye sab Bicep/CLI se banayenge.

## 2. Why do we need it?

EMS production (Azure module ka target):

- App Service / AKS → Azure SQL **private** (internet se band) — private endpoint.
- Sirf app subnet DB tak — NSG.
- Third-party API whitelist — NAT Gateway ka fixed public IP.
- Admin VM access bina public IP — Bastion.
- Dev/staging/prod VNets alag; shared services hub se peering.

Galat VNet design = baad mein re-IP (painful), security holes ("Any" rules), ya "private endpoint bana phir bhi public IP resolve" jaise incidents.

## 3. What problem does it solve?

1. **Isolation** — har environment ka private network.
2. **Segmentation** — subnets + NSGs.
3. **PaaS ko private banana** — private endpoints (data exfiltration risk kam).
4. **Hybrid connectivity** — on-prem se VPN/ExpressRoute.
5. **Controlled egress** — NAT Gateway / Azure Firewall.

## 4. Simple Hinglish explanation

VNet = Azure mein aapki **gated township**:

- Address space = township ki zameen (`10.10.0.0/16`).
- Subnets = sectors (app sector, data sector, Bastion gate sector).
- NSG = har sector ke gate ka guard (priority-wise list).
- Private endpoint = bahar ki bank (Azure SQL) ne aapki township ke andar ek **branch counter** khol diya — ab bank jaane ke liye township se bahar (internet) nahi jaana. Lekin directory (DNS) update honi chahiye warna log purane bahar wale address pe jaayenge — isliye **Private DNS zone** (`privatelink.database.windows.net`).
- Peering = do townships ke beech private sadak — lekin A–B aur B–C judi hon to A–C apne aap nahi judti (**non-transitive**) — hub ka firewall/route chahiye.
- NAT Gateway = township ka ek fixed main exit gate jahan se saara outbound jaata hai (fixed public IP).
- Bastion = security-guarded reception jahan se andar ke ghar (VMs) jaate ho, bina har ghar ka public darwaza khole.

## 5. Normal-life example

```analogy
Gated township (normal life)                 → Azure networking
Township ki zameen                           → VNet address space
Sectors                                      → Subnets
Sector gate guard                            → NSG
Township ke andar bank ka branch counter     → Private Endpoint
Township directory update                    → Private DNS zone
Do townships ke beech private sadak          → VNet peering (non-transitive)
Fixed main exit gate                         → NAT Gateway (fixed outbound IP)
Guarded reception (bina ghar ka darwaza khole) → Azure Bastion
```

Farak: township ki sadak banane mein mahine lagte hain; Azure mein minutes — isliye galat design bhi jaldi ban jaata hai. IP plan aur NSG rules code (Bicep/Terraform) + review se.

## 6. Software development example

**EMS VNet plan (Python se validate kiya — neeche recorded output):**

```python
import ipaddress
vnet = ipaddress.ip_network("10.10.0.0/16")
plan = {
    "snet-app":           "10.10.1.0/24",
    "snet-data":          "10.10.2.0/24",
    "snet-aks-nodes":     "10.10.8.0/22",
    "AzureBastionSubnet": "10.10.255.0/26",
}
# har subnet VNet ke andar? overlap? usable = total - 5 (Azure reserved)
```

**Azure CLI sketch (Azure module mein chalayenge; yahan run nahi kiya):**

```bash
az network vnet create -g rg-ems-prod -n vnet-ems-prod --address-prefixes 10.10.0.0/16 \
  --subnet-name snet-app --subnet-prefixes 10.10.1.0/24
az network vnet subnet create -g rg-ems-prod --vnet-name vnet-ems-prod -n snet-data --address-prefixes 10.10.2.0/24
az network nsg create -g rg-ems-prod -n nsg-snet-data
az network nsg rule create -g rg-ems-prod --nsg-name nsg-snet-data -n allow-app-sql --priority 100 \
  --source-address-prefixes 10.10.1.0/24 --destination-port-ranges 1433 --protocol Tcp --access Allow
```

**Private endpoint DNS chain (Azure SQL):**

```text
ems-sql.database.windows.net
  → CNAME ems-sql.privatelink.database.windows.net
  → (Private DNS zone, VNet linked) A 10.10.2.4
```

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph VNET["vnet-ems-prod 10.10.0.0/16"]
        subgraph APP["snet-app 10.10.1.0/24 (NSG)"]
            API["EMS API (App Service VNet integration / AKS)"]
        end
        subgraph DATA["snet-data 10.10.2.0/24 (NSG: 1433 from snet-app only)"]
            PE["Private Endpoint 10.10.2.4"]
        end
        BAS["AzureBastionSubnet 10.10.255.0/26"]
    end
    PE --> SQL[("Azure SQL (public access off)")]
    API -->|"1433 (private)"| PE
    API -->|"outbound"| NAT["NAT Gateway<br/>fixed public IP"]
    PDNS["Private DNS zone<br/>privatelink.database.windows.net"] -. "linked" .- VNET
    HUB["Hub VNet (Firewall, VPN)"] <-->|"peering"| VNET
```

API subnet se SQL tak traffic private endpoint ke through VNet ke andar hi rehta hai; Private DNS zone SQL ka naam private IP pe resolve karta hai. Outbound fixed IP NAT Gateway se. Hub VNet se peering on-prem/central firewall ke liye.

## 8. Step-by-step working process

EMS VNet design steps:

1. Organisation ka IP plan dekho — on-prem, doosre VNets, VPN ranges (overlap nahi).
2. Har environment ka `/16` (ya zarurat ke hisaab se) block.
3. Subnets: app, data (private endpoints), AKS (CNI ke hisaab se size), Bastion (/26+), Gateway (zarurat ho to).
4. Har subnet pe NSG; default rules samjho (AllowVnetInBound!) aur explicit deny/allow.
5. PaaS ke liye private endpoints + Private DNS zones (VNet links).
6. Egress: NAT Gateway / Firewall; UDRs agar inspection chahiye.
7. Sab Bicep/Terraform mein; PR review.
8. Network Watcher (flow logs, connection troubleshoot) enable.

## 9. Installation and configuration

- Azure CLI (`az`) install aur login — Azure module.
- Python `ipaddress` (built-in) ya `ipcalc` se planning validate.
- Azure Portal ka "Address space" calculator bhi usable IPs dikhata hai.

Azure DNS ka special IP `168.63.129.16` (Azure-provided DNS / platform services) — custom DNS servers ko private zones ke liye yahan forward karna hota hai (Azure DNS docs).

Connectivity debug tools (Azure Network Watcher): **IP flow verify** (NSG kaunsa rule allow/deny kar raha), **Next hop** (route), **Connection troubleshoot**, **NSG / VNet flow logs**.

## 10. Practical commands and code

```terminal
$ python3 /home/claude/rec/lab/plan_vnet.py
$ az network vnet subnet list -g rg-ems-prod --vnet-name vnet-ems-prod -o table
$ az network nic show-effective-route-table -g rg-ems-prod -n nic-ems-vm -o table
$ az network watcher test-ip-flow --direction Inbound --protocol TCP --local 10.10.2.4:1433 --remote 10.10.1.10:50000 --vm vm-ems-db -g rg-ems-prod
```

```code-explain
az network watcher test-ip-flow --direction Inbound --protocol TCP --local 10.10.2.4:1433 --remote 10.10.1.10:50000 ...
1. test-ip-flow            → Network Watcher "IP flow verify": NSG rules is packet ko allow karenge ya deny?
2. --direction Inbound     → VM ke andar aane wala traffic
3. --local IP:port         → VM ka IP/port (destination)
4. --remote IP:port        → source (app subnet ka IP)
5. Output                  → Allow/Deny + kaunsa rule (naam) — "kaunsa NSG rule block kar raha" turant
```

(`az` commands is workspace mein run nahi hue — Azure subscription nahi; exact parameters `az ... --help` se apne CLI version pe check karo.)

## 11. Expected output

Subnet plan check (asli run):

```terminal
#! recorded: Python 3.12 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ python3 /home/claude/rec/lab/plan_vnet.py
snet-app             10.10.1.0/24     total=  256  usable(Azure)=251
snet-data            10.10.2.0/24     total=  256  usable(Azure)=251
snet-aks-nodes       10.10.8.0/22     total= 1024  usable(Azure)=1019
AzureBastionSubnet   10.10.255.0/26   total=   64  usable(Azure)=59
overlaps: none
on-prem 10.10.0.0/20 se overlap: True
```

Script ne ek asli design bug pakda: agar company ka on-prem network `10.10.0.0/20` hai to ye VNet uske saath overlap karta hai → VPN/ExpressRoute ke baad routing toot-egi. Fix: VNet ko non-overlapping block do (jaise `10.40.0.0/16`) — planning stage pe hi.

`az network watcher test-ip-flow` ka output kuch aisa hota hai (simulated):

```terminal
$ az network watcher test-ip-flow ... -o table
Access    RuleName
--------  -----------------------------------------
Allow     securityRules/allow-app-sql
```

## 12. Common errors and solutions

```callout-mistake
Problem: Private endpoint bana, phir bhi app "public network access disabled" / timeout
Kyun: Private DNS zone VNet se linked nahi, ya custom DNS server privatelink zone resolve nahi karta → naam public IP pe.
Solution: Zone link + DNS forwarding (168.63.129.16); VNet ke andar se `nslookup` karke private IP confirm.
```

```callout-mistake
Galti: VNet A–B aur B–C peered, A se C expect karna
Kyun: Peering non-transitive.
Solution: A–C direct peering, ya hub mein firewall/NVA + UDRs (hub-spoke).
```

```callout-mistake
Galti: NSG default rules pe bharosa ki "subnets isolated hain"
Kyun: AllowVnetInBound se VNet ke andar sab allowed.
Solution: Data subnet pe explicit allow (app subnet) + deny VNet inbound.
```

```callout-mistake
Galti: VNet address space random (`10.0.0.0/16`) — har team ka same
Kyun: Baad mein peering/VPN impossible (overlap).
Solution: Central IPAM; har VNet ka unique block; planning script / Azure Virtual Network Manager IPAM.
```

## 13. Industry-level usage

- Hub-spoke ya Azure Virtual WAN topologies; Azure Firewall hub mein.
- Landing zones (Cloud Adoption Framework) — subscriptions + VNets + policies standardised.
- Azure Policy se "no public IP on VMs", "PaaS public access disabled" enforce.
- Private endpoints sab PaaS ke liye (SQL, Storage, Key Vault, ACR).
- Network Watcher flow logs → Log Analytics / Sentinel.

## 14. Best practices

- Non-overlapping IP plan pehle; growth ke liye jagah.
- Har subnet pe NSG; least privilege rules; ASGs/service tags.
- PaaS = private endpoints + Private DNS zones (IaC mein).
- Fixed egress ke liye NAT Gateway; inspection ke liye Firewall + UDR.
- Admin access Bastion / JIT; VMs pe public IP nahi.
- Sab IaC + PR review; Network Watcher on.

## 15. Beginner interview questions

### Q1. Azure VNet kya hai?
Azure mein isolated private network — address space, subnets, routing, security (NSG) ke saath.

### Q2. NSG kahan lagta hai?
Subnet ya network interface (NIC) pe.

### Q3. Azure subnet mein kitne IPs reserve hote hain?
5 (pehle 4 aur aakhri).

### Q4. Private endpoint kya hai?
Azure PaaS service (jaise Azure SQL) ka private IP aapke VNet subnet mein, taaki traffic internet pe na jaaye.

## 16. Advanced interview questions

### Q1. Private endpoint ke saath DNS kyun critical hai?
Client service ka public FQDN use karta hai; Azure use privatelink CNAME pe le jaata hai; VNet-linked Private DNS zone private IP deta hai. Zone link/forwarding na ho to public IP resolve → traffic block/public path.

### Q2. VNet peering transitive kyun nahi aur hub-spoke mein spokes kaise baat karte hain?
Peering sirf do VNets ke beech direct route deta hai; spoke-to-spoke ke liye hub mein Azure Firewall/NVA + UDRs (next hop = firewall), ya Virtual WAN / Virtual Network Manager connectivity.

### Q3. NAT Gateway kab aur kyun?
Subnet ka outbound fixed public IP(s) (partner whitelisting), zyada SNAT ports (exhaustion se bachav), default outbound access ke bharose na rehna.

### Q4. "App se SQL connect nahi ho raha" — Azure-side debug kaise?
VNet ke andar se DNS (private IP?), NSG IP flow verify (data subnet inbound + app subnet outbound), effective routes (UDR firewall pe to nahi bhej raha), SQL firewall/public access setting, private endpoint connection state, app ka VNet integration.

## 17. Hands-on assignment

- [ ] `plan_vnet.py` jaisa script banao aur EMS dev/staging/prod ke liye non-overlapping plan validate karo
- [ ] Har subnet ke NSG rules ki table (priority, source, port, action) likho
- [ ] Azure SQL ke private endpoint ka DNS chain diagram banao
- [ ] Hub-spoke vs single VNet — EMS ke liye kya aur kyun, 1 page
- [ ] Network Watcher tools (IP flow verify, next hop, connection troubleshoot) ka ek-ek use case likho
- [ ] Azure pricing pages se NAT Gateway, Bastion, Private Endpoint ki cost model note karo (Azure module ke liye)

## 18. Revision notes

- VNet = address space + subnets (5 IPs reserved per subnet)
- NSG (subnet/NIC), Azure Firewall (central), UDR (routes)
- Outbound fixed IP: NAT Gateway; inbound: LB / App Gateway / Front Door
- Private Endpoint + Private DNS zone (privatelink...) — DNS link zaroori
- Peering non-transitive; hub-spoke
- AzureBastionSubnet: exact naam, /26 minimum
- Default NSG rules AllowVnetInBound — explicit isolation
- Debug: Network Watcher (IP flow verify, next hop, flow logs)
