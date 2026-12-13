---
slug: production-architecture-and-networking
title: EMS production architecture — VNet, private endpoints, WAF, hybrid DB2 aur DR
module: azure
difficulty: advanced
order: 2
estimatedMinutes: 60
prerequisites: [monitoring-with-azure-monitor, azure-virtual-network-basics]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/container-apps/networking
  - https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview
  - https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns
  - https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
  - https://learn.microsoft.com/en-us/azure/well-architected/
  - https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-about-vpngateways
lastVerified: 2026-12-12
---

## 1. What is it?

Staging mein sab kuch public endpoints + RBAC pe chal gaya. **Production** (payroll + employee personal data) mein network isolation, edge protection, hybrid connectivity aur DR chahiye. EMS prod target:

| Layer | Design |
| --- | --- |
| **Edge** | Azure Front Door (global) ya Application Gateway with **WAF** — OWASP rules, TLS, custom domain |
| **Compute** | Container Apps **workload profiles environment** VNet mein (internal ingress), subnet delegated `Microsoft.App/environments`, **minimum /27** (Microsoft docs) |
| **Data** | Azure SQL, Key Vault, ACR (Premium) — **private endpoints**, `publicNetworkAccess: Disabled` |
| **DNS** | Private DNS zones (`privatelink.database.windows.net`, `privatelink.vaultcore.azure.net`, `privatelink.azurecr.io`) linked to VNet |
| **Egress** | **NAT Gateway** (static outbound IP, third-party allow-lists) — naye VNets mein default outbound access ab nahi |
| **Hybrid** | On-prem DB2 tak **VPN Gateway** (site-to-site) ya **ExpressRoute** (private circuit) |
| **Resilience** | Zone redundancy (jahan supported), SQL backups / geo-restore ya failover group, IaC se region rebuild |
| **Security posture** | Microsoft Defender for Cloud recommendations, Azure Policy (deny public endpoints) |

Networking module ke VNet / NSG / private endpoint basics yahan EMS pe apply ho rahe hain.

## 2. Why do we need it?

- Employee salaries, PAN / Aadhaar jaise fields — public endpoint + password = audit fail.
- Payroll vendor sirf fixed outbound IPs allow karta hai.
- DB2 mainframe on-prem rahega — Azure app ko private path chahiye.
- Region outage / ransomware — recovery plan aur tested restore.

## 3. What problem does it solve?

1. **Reduced attack surface** → data services internet pe nahi.
2. **Edge protection** → WAF, DDoS (platform basic), TLS policy.
3. **Predictable egress** → NAT Gateway IP.
4. **Hybrid integration** → secure DB2 access.
5. **Recoverability** → zones, backups, IaC.

## 4. Simple Hinglish explanation

**Default outbound access change (Microsoft docs):** 31 March 2026 ke baad naye VNets (naye API versions se) **private subnets by default** — `defaultOutboundAccess: false`, VMs ko implicit public outbound IP nahi milta. Internet / public endpoints chahiye to **explicit** method: NAT Gateway, load balancer outbound rules, ya public IP. Existing VNets pe asar nahi.

**Private endpoint** = service (SQL / KV / ACR) ka private IP tumhare subnet mein. App DNS se `sql-ems-prod.database.windows.net` resolve kare to private DNS zone usse `privatelink` record → private IP deta hai. DNS galat = app public IP pe jaata hai aur blocked.

**Container Apps subnet sizing:** workload profiles env ka subnet create ke baad badal nahi sakta; infra ~14 IPs leta hai (5 Azure reserved included) — `/24` pe roughly 242 usable for apps (docs table). AKS-reserved ranges (`169.254.0.0/16`, `172.30.0.0/16`, `172.31.0.0/16`, `192.0.2.0/24`) se overlap nahi hona chahiye.

**Front Door vs Application Gateway:** Front Door global edge (multi-region, CDN, WAF); App Gateway regional L7 load balancer (VNet ke andar, WAF). Single-region EMS → App Gateway WAF ya Front Door Premium with private link — dono valid; cost / features compare.

**DR basics:** RPO (kitna data loss acceptable), RTO (kitni der mein wapas). Azure SQL PITR + geo-redundant backups (geo-restore) ya active geo-replication / failover groups (paid, faster); compute IaC se doosre region mein.

## 5. Normal-life example

```analogy
Bank branch: main gate pe guard + metal detector     → WAF / Front Door
Andar ka strong room, bahar se koi darwaza nahi       → Private endpoints (no public access)
Branch ka internal phone directory                     → Private DNS zones
Head office se private courier route                    → VPN / ExpressRoute to on-prem DB2
Sab outgoing letters ek hi official address se         → NAT Gateway static IP
Doosre shehar mein backup branch                        → DR region (IaC rebuild + geo-restore)
```

Farak: bank ka strong room galat directory se bhi nahi khulta; cloud mein DNS galat ho to app chup-chaap public path try karti hai aur "connection refused" milta hai — DNS sabse common prod networking bug.

## 6. Software development example

EMS prod VNet plan (`samples/ems-azure/scripts/plan_prod_vnet.py`, Python `ipaddress`):

```python
vnet = ipaddress.ip_network("10.40.0.0/22")
AKS_RESERVED = [ipaddress.ip_network(n) for n in ("169.254.0.0/16", "172.30.0.0/16", "172.31.0.0/16", "192.0.2.0/24")]
plan = [("snet-aca-env", 24, "Container Apps env (delegated Microsoft.App/environments)"),
        ("snet-private-endpoints", 26, "SQL, Key Vault, ACR private endpoints"),
        ("snet-appgw", 26, "Application Gateway / WAF (optional)")]
```

Bicep sketch (prod additions):

```bicep
resource caeSubnet 'Microsoft.Network/virtualNetworks/subnets@2025-01-01' = {
  parent: vnet
  name: 'snet-aca-env'
  properties: {
    addressPrefix: '10.40.0.0/24'
    delegations: [ { name: 'aca', properties: { serviceName: 'Microsoft.App/environments' } } ]
    natGateway: { id: natGw.id }
  }
}

resource sqlPe 'Microsoft.Network/privateEndpoints@2025-01-01' = {
  name: 'pe-sql-ems-prod'
  location: location
  properties: {
    subnet: { id: peSubnet.id }
    privateLinkServiceConnections: [ {
      name: 'sql'
      properties: { privateLinkServiceId: sqlServer.id, groupIds: [ 'sqlServer' ] }
    } ]
  }
}
```

(Ye sketch hai — poora prod template, DNS zone groups ke saath, apne landing zone ke hisaab se banao; API versions linter se confirm karo.)

## 7. Architecture diagram

```mermaid
flowchart TB
    U["Users (HR, employees)"] --> FD["Front Door / App Gateway + WAF (ems.company.in)"]
    subgraph VNet["vnet-ems-prod 10.40.0.0/22 (Central India)"]
      FD --> ACA["Container Apps env (internal, snet-aca-env /24)"]
      ACA --> PE["Private endpoints (snet-private-endpoints /26)"]
      ACA --> NAT["NAT Gateway (static egress IP)"]
    end
    PE --> SQL[("Azure SQL (public access disabled)")]
    PE --> KV["Key Vault"]
    PE --> ACR[("ACR Premium")]
    DNS["Private DNS zones privatelink.*"] -.-> ACA
    NAT --> VENDOR["Payroll vendor API (IP allow-listed)"]
    ACA -->|"VPN / ExpressRoute"| ONP[("On-prem DB2 / mainframe")]
    SQL -.->|"geo-backups / failover group"| DR["DR region (South India)"]
```

Traffic edge pe WAF se, data services sirf private IPs se, egress ek known IP se, aur DB2 private link se.

## 8. Step-by-step working process

```visual-steps
1. Requirements: data classification, RPO / RTO, vendor IP allow-lists, DB2 access, compliance
2. IP plan (script) — on-prem ranges se overlap nahi, AKS-reserved ranges avoid
3. Landing zone / hub (platform team): VPN / ExpressRoute gateway, firewall, DNS
4. Spoke VNet (EMS): subnets, NSGs, NAT Gateway, peering to hub
5. Private endpoints + private DNS zone links; services pe public access disabled
6. Container Apps workload profiles env (internal) + App Gateway / Front Door WAF
7. Azure Policy: deny public network access on SQL / KV; Defender for Cloud on
8. DR drill: geo-restore SQL + Bicep deploy in DR region, timing note karo
```

## 9. Installation and configuration

- **Cost awareness (paid items):** NAT Gateway, App Gateway / Front Door + WAF, private endpoints (per hour + data), VPN Gateway / ExpressRoute, ACR Premium, Defender plans — staging mein ye mostly skip, prod budget mein explicitly.
- Private DNS: hub mein centralized zones aur VNet links (platform team), ya Azure Policy se private endpoint DNS auto-registration.
- Container Apps internal environment + App Gateway docs ka "integrate with Application Gateway" pattern.
- On-prem DB2: firewall / ACL mein Azure subnet ranges, TLS for DB2 connections, latency test (mainframe round-trips).

## 10. Practical commands and code

Prod VNet ka IP plan:

```terminal
$ python3 plan_prod_vnet.py
```

Private endpoint DNS check (Azure VM / container ke andar se, prod mein):

```bash
nslookup sql-ems-prod-xxxx.database.windows.net
# expected: CNAME → sql-ems-prod-xxxx.privatelink.database.windows.net → 10.40.1.x
```

## 11. Expected output

```terminal
#! recorded: Python 3 plan_prod_vnet.py (course workspace), 12 Dec 2026
$ python3 plan_prod_vnet.py
VNet 10.40.0.0/22 (1024 addresses)
  snet-aca-env             10.40.0.0/24     usable=251  Container Apps env (delegated Microsoft.App/environments)
                           ACA infra 14 IPs leta hai -> approx 242 IPs apps ke liye
  snet-private-endpoints   10.40.1.0/26     usable=59   SQL, Key Vault, ACR private endpoints
  snet-appgw               10.40.1.64/26    usable=59   Application Gateway / WAF (optional)
  remaining: 10.40.1.128/25, 10.40.2.0/23
```

`/24` ACA subnet: 256 − 5 Azure-reserved = 251 usable; ACA infra ke 14 (5 included) nikaal ke ~242 — Microsoft docs ke subnet table jaisa. Koi AKS-reserved clash nahi. Future ke liye `/25` + `/23` bacha.

DNS check prod mein (SIMULATED):

```terminal
$ nslookup sql-ems-prod-k3j2.database.windows.net
Non-authoritative answer:
sql-ems-prod-k3j2.database.windows.net  canonical name = sql-ems-prod-k3j2.privatelink.database.windows.net.
Name:    sql-ems-prod-k3j2.privatelink.database.windows.net
Address: 10.40.1.4
```

## 12. Common errors and solutions

```callout-mistake
Galti: Private endpoint banaya, app phir bhi "Deny Public Network Access is set to Yes" / timeout
Kyun: Private DNS zone VNet se link nahi; app public IP resolve kar rahi.
Solution: privatelink zone + VNet link + DNS zone group; nslookup se private IP confirm.
```

```callout-mistake
Galti: Naye VNet ke VM / jobs internet (NuGet, vendor API) tak nahi pahunch rahe
Kyun: 31 March 2026 ke baad naye VNets ke subnets private by default — implicit outbound IP nahi.
Solution: NAT Gateway (ya explicit outbound method) subnet pe.
```

```callout-mistake
Galti: Container Apps env subnet /27 rakha, baad mein replicas ke liye IPs khatam
Kyun: Subnet size create ke baad badal nahi sakti.
Solution: Growth ke hisaab se /24 jaisa plan pehle din; IP plan document.
```

```callout-mistake
Galti: Azure VNet ka range on-prem network se overlap — VPN connect hi nahi
Kyun: IP planning mein on-prem ranges nahi dekhi.
Solution: Network team se allocated non-overlapping ranges, IP plan review.
```

## 13. Industry-level usage

- Enterprise landing zones: hub-spoke ya Virtual WAN, central firewall, central DNS, policy guardrails.
- Zero trust: identity (Entra) + private networking + WAF + continuous posture (Defender).
- Regulated Indian BFSI: data residency (India regions), audit logs retention, DR drills reports.
- Well-Architected reviews (reliability, security, cost, operations, performance) before go-live.

## 14. Best practices

- IP plan first; non-overlapping, growth room.
- Data services private, public access disabled (policy-enforced).
- Private DNS centrally managed.
- Explicit egress (NAT Gateway) — default outbound pe bharosa nahi.
- WAF at edge; TLS 1.2+.
- DR tested (not just documented); IaC for rebuild.

## 15. Beginner interview questions

### Q1. Private endpoint kya hai?
Azure PaaS service ka private IP tumhare VNet subnet mein.

### Q2. NAT Gateway kyun?
Subnet ke outbound traffic ko static public IP(s) dena, explicit egress.

### Q3. WAF kya karta hai?
Web Application Firewall — OWASP-type attacks (SQLi, XSS) edge pe filter.

### Q4. RPO aur RTO?
RPO = kitna data loss acceptable; RTO = kitni der mein service wapas.

## 16. Advanced interview questions

### Q1. Private endpoint + private DNS resolution flow explain karo.
Public FQDN ka CNAME `privatelink` subdomain pe jaata hai; VNet-linked private DNS zone us naam ka A record (private IP) deta hai; bina zone ke public IP milta hai aur service public access disabled hone pe reject.

### Q2. EMS ke liye DR strategy (Central India primary)?
Tiering: SQL failover group to South India (low RPO / RTO) ya geo-restore (cheaper, higher RTO); ACR geo-replication (Premium); Bicep se compute rebuild; Front Door for regional failover; quarterly drills with measured RTO.

### Q3. Default outbound access retirement ka purane aur naye environments pe kya asar?
Existing VNets unchanged; naye VNets (post 31 Mar 2026 API defaults) private subnets — VMs ko implicit outbound nahi; templates / modules mein explicit NAT Gateway / outbound design zaroori, warna deployments (package downloads, vendor calls) fail.

## 17. Hands-on assignment

- [ ] `plan_prod_vnet.py` apne company ke IP range se chalao
- [ ] EMS prod architecture diagram apni company ke hisaab se adjust karo
- [ ] Private endpoint + DNS zone ka Bicep sketch complete karo (lint clean)
- [ ] RPO / RTO targets HR ke saath define karo, DR option choose karo
- [ ] Paid components ki cost list (pricing calculator) banao

## 18. Revision notes

- Prod: WAF edge, internal ACA (workload profiles, subnet ≥ /27, delegated), private endpoints, private DNS, NAT Gateway, VPN / ExpressRoute
- New VNets after 31 Mar 2026: private subnets by default → explicit outbound
- ACA subnet size fixed; ~14 IPs infra; avoid AKS-reserved ranges
- DNS = common prod bug (privatelink zones)
- DR: RPO / RTO, SQL geo-restore / failover groups, IaC rebuild, drills
- Recorded: /22 plan → /24 ACA (≈242 IPs), 2 × /26
