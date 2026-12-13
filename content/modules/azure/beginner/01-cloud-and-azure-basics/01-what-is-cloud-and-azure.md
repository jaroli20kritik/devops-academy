---
slug: what-is-cloud-and-azure
title: Cloud kya hai aur Azure — IaaS, PaaS, SaaS, regions aur EMS ka plan
module: azure
difficulty: beginner
order: 1
estimatedMinutes: 40
prerequisites: [cd-to-azure-with-oidc, azure-virtual-network-basics]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/
  - https://learn.microsoft.com/en-us/azure/reliability/regions-overview
  - https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/compute-decision-tree
  - https://learn.microsoft.com/en-us/cli/azure/install-azure-cli
lastVerified: 2026-12-12
---

## 1. What is it?

**Cloud** = computing resources (servers, databases, storage, networking) jo tum internet pe **on-demand** lete ho, minutes mein, aur jitna use karo utna pay karo. Hardware, datacenter, power, physical security provider ka.

**Microsoft Azure** = Microsoft ka public cloud. .NET / SQL Server / Windows / Active Directory wali companies ke liye natural fit — EMS (ASP.NET Core + SQL Server / DB2) ke liye bhi.

Teen service models:

| Model | Tum manage karte ho | Provider manage karta hai | Azure example | EMS mein |
| --- | --- | --- | --- | --- |
| **IaaS** | OS, runtime, app, data | Hardware, network, virtualisation | Virtual Machines | Purana IIS server lift-and-shift |
| **PaaS** | App + data (aur config) | OS, patching, runtime, scaling | App Service, Azure SQL, Container Apps | EMS ka target |
| **SaaS** | Sirf use / config | Sab kuch | Microsoft 365, Entra ID | Email, identity |

Is module ka EMS plan: **Container Apps** (API container) + **Azure Container Registry** (images) + **Azure SQL Database** (Entra-only auth) + **Key Vault** + **Application Insights / Log Analytics** — sab **Bicep** se (EMS step 12). App Service code-deploy bhi seekhenge (EMS step 11 ka target, GitHub Actions module).

## 2. Why do we need it?

- On-prem mein naya server laane mein hafte / mahine; cloud mein minutes.
- Festival / month-end payroll pe load 5×; on-prem pe peak ke hisaab se hardware khareedna padta hai.
- Patching, backups, high availability — PaaS mein provider ka kaam.
- Global teams, disaster recovery, compliance certifications provider ke paas ready.
- DevOps pipelines (GitHub Actions) cloud APIs se poora environment automate kar sakti hain.

## 3. What problem does it solve?

1. **Speed** → self-service provisioning.
2. **Elasticity** → demand ke hisaab se scale up / down (scale to zero bhi).
3. **CapEx → OpEx** → upfront hardware nahi, monthly bill.
4. **Managed operations** → OS / DB patching, backups, failover.
5. **Automation** → sab kuch API / CLI / Bicep se.

## 4. Simple Hinglish explanation

**Azure ka hierarchy:**

```text
Microsoft Entra tenant (company ki identity directory)
  └── Management groups (optional, badi companies)
        └── Subscription (billing + access boundary)
              └── Resource group (ek app / environment ke resources ka folder)
                    └── Resources (App, DB, Key Vault...)
```

**Region** = ek geography mein datacenters ka group (India mein Central India — Pune, South India — Chennai, West India — Mumbai). Data residency rules ho to region soch ke chuno. **Availability zones** = ek region ke andar alag datacenters (sab regions / services mein nahi).

**Shared responsibility:** cloud "secure by default" nahi — provider infrastructure secure karta hai, tum apni configuration (public access, passwords, permissions) ke zimmedar. Zyada tar cloud incidents misconfiguration se hote hain.

**Azure se baat karne ke tareeke:** Portal (browser), **Azure CLI** (`az`), Azure PowerShell, Bicep / ARM templates, SDKs, Terraform. Is module mein CLI + Bicep focus.

## 5. Normal-life example

```analogy
Apna ghar banana (zameen, deewar, plumbing sab tumhara)   → On-premises
Khaali flat kiraye pe (furniture tumhara)                 → IaaS
Furnished service apartment (sirf saman lao)              → PaaS
Hotel room (sab ready)                                    → SaaS
Society / building                                        → Subscription
Flat ke andar kamre                                       → Resource groups
Bijli ka meter (jitna use utna bill)                      → Pay-as-you-go billing
```

Farak: hotel room chhodte hi bill band; cloud mein resource **delete** karna padta hai — bhoole hue resources bill banate rehte hain.

## 6. Software development example

EMS ka current (on-prem) vs Azure target:

| Component | On-prem aaj | Azure target |
| --- | --- | --- |
| Web / API | IIS on Windows Server VM | Azure Container Apps (container from GHCR / ACR) ya App Service |
| Database | SQL Server 2019 + DB2 (mainframe) | Azure SQL Database; DB2 on-prem hi (hybrid connectivity — advanced lesson) |
| Secrets | web.config mein connection strings | Key Vault + managed identity |
| Logs | Event Viewer, text files | Application Insights + Log Analytics |
| Deploy | Manual copy | GitHub Actions + Bicep |

Is course workspace mein Azure CLI install hua, lekin koi Azure subscription / login nahi hai — isliye cloud mein kuch create nahi kiya; CLI ke local outputs asli hain, Azure ke responses simulated.

## 7. Architecture diagram

```mermaid
flowchart TB
    T["Entra ID tenant (company identity)"] --> S1["Subscription: ems-nonprod"]
    T --> S2["Subscription: ems-prod"]
    S1 --> RG1["Resource group: rg-ems-stg (Central India)"]
    S2 --> RG2["Resource group: rg-ems-prod (Central India)"]
    RG1 --> A1["Container App: ems-stg-api"]
    RG1 --> D1[("Azure SQL: emsdb")]
    RG1 --> K1["Key Vault"]
    RG1 --> M1["App Insights + Log Analytics"]
    RG2 --> A2["Container App: ems-prod-api"]
    RG2 --> D2[("Azure SQL: emsdb")]
```

Subscriptions billing / access ko alag karte hain (prod alag); resource group ek environment ke resources ko ek saath manage / delete karne deta hai.

## 8. Step-by-step working process

Azure pe EMS laane ka high-level order (is module ka roadmap):

1. Account / subscription, budget alert (costs lesson).
2. Azure CLI login, resource groups, tags.
3. Pehla deploy: App Service pe ASP.NET Core (code).
4. Azure SQL Database (free offer) + Entra auth.
5. Container image → ACR, run on Container Apps.
6. Poora environment Bicep mein (EMS step 12), GitHub Actions se.
7. Managed identity + Key Vault (no secrets in config).
8. Monitoring, alerts, production networking.

**Cloud ke paanch characteristics (NIST definition ka saar):** on-demand self-service (khud provision), broad network access (internet / private network se), resource pooling (shared hardware), rapid elasticity (scale up / down) aur measured service (meter se billing). Koi bhi "cloud" offering in paanch pe parkho — company ka "private cloud" jisme VM ke liye ticket aur 2 hafte lagte hain, asli cloud experience nahi deta.

## 9. Installation and configuration

- **Azure account:** azure.microsoft.com — free account ya pay-as-you-go; company ka Enterprise Agreement ho to IT se subscription. Visual Studio Professional / Enterprise subscribers ko monthly Azure credits milte hain (benefit check karo).
- **Azure CLI** (free): Windows `winget install --exact --id Microsoft.AzureCLI`; Ubuntu / WSL pe Microsoft ka apt repo script (docs). Is course workspace mein `pip` se 2.94.1 install kiya.
- **Bicep CLI**: `az bicep install` ya standalone binary (yahan 0.49.2).
- **VS Code extensions:** Bicep, Azure Resources. Visual Studio 2026 mein "Connected Services" / Publish se bhi Azure.

```bash
az login                  # browser login
az account list -o table
az account set --subscription "ems-nonprod"
```

## 10. Practical commands and code

CLI install check aur bina login ke kya hota hai:

```terminal
$ az version --query '"azure-cli"' -o tsv
$ az account show 2>&1 | tail -1; echo "exit: ${PIPESTATUS[0]}"
```

## 11. Expected output

```terminal
#! recorded: Azure CLI 2.94.1 (pip install) on the course workspace, no Azure login, 12 Dec 2026
$ az version --query '"azure-cli"' -o tsv
2.94.1
$ az account show 2>&1 | tail -1; echo "exit: ${PIPESTATUS[0]}"
ERROR: Please run 'az login' to setup account.
exit: 1
```

CLI install hai; subscription context nahi. Login ke baad (SIMULATED):

```terminal
$ az account show --query "{name:name, id:id, tenant:tenantId}" -o table
Name          Id                                    Tenant
------------  ------------------------------------  ------------------------------------
ems-nonprod   11111111-2222-3333-4444-555555555555  aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
```

## 12. Common errors and solutions

```callout-mistake
Galti: Sab environments (dev, test, prod) ek hi resource group / subscription mein
Kyun: Ek galat delete / permission poore prod ko affect; cost bhi alag nahi dikhta.
Solution: Prod alag subscription (ya kam se kam alag RG + RBAC), tags se cost tracking.
```

```callout-mistake
Galti: "Cloud hai to secure hai"
Kyun: Shared responsibility — public access, weak auth, open firewall tumhari config.
Solution: Defaults review, Entra auth, private access, Defender for Cloud recommendations.
```

```callout-mistake
Galti: Lift-and-shift VM ko hi "cloud migration" maan lena
Kyun: Patching / scaling ka bojh wahi rehta hai, cost aksar zyada.
Solution: Jahan ho sake PaaS (App Service / Container Apps / Azure SQL).
```

## 13. Industry-level usage

- Indian BFSI / insurance companies hybrid: core systems (DB2 / mainframe) on-prem, naye digital apps Azure pe.
- Cloud Adoption Framework / landing zones: management groups, policies, networking hub — platform team banati hai, app teams usme deploy karti hain.
- FinOps teams tags se cost per app / team.
- Multi-region DR sirf critical workloads ke liye (cost double).

## 14. Best practices

- PaaS first, IaaS jab zarurat ho.
- Environment-wise resource groups / subscriptions, naming convention (`rg-ems-stg`).
- Har resource pe tags: app, env, owner, costCenter.
- Region decision documented (latency, residency, service availability).
- Sab kuch IaC (Bicep) se, portal sirf dekhne / debug ke liye.
- Budget alerts pehle din se.

## 15. Beginner interview questions

### Q1. IaaS, PaaS aur SaaS mein farak?
IaaS: VM level, OS tum manage karte ho; PaaS: platform managed, tum app / data; SaaS: poora software service.

### Q2. Resource group kya hai?
Resources ka logical container — saath deploy, permission, tag aur delete hote hain.

### Q3. Subscription kya hai?
Billing aur access boundary jisme resource groups hote hain.

### Q4. Region aur availability zone mein farak?
Region = geography ka datacenter group; zone = region ke andar alag physical datacenter.

## 16. Advanced interview questions

### Q1. Prod aur non-prod ko alag subscriptions mein kyun rakhte hain?
Blast radius, RBAC aur policy separation, quotas / limits alag, cost reporting saaf, aur galat-environment deploy ka risk kam.

### Q2. EMS jaise app ke liye App Service vs Container Apps vs AKS?
App Service: code / container web apps, simple. Container Apps: containers, scale-to-zero, revisions, Dapr / KEDA scaling, Kubernetes manage kiye bina. AKS: full Kubernetes control, zyada ops. Chhoti team ke liye pehle do.

### Q3. Shared responsibility model PaaS mein kaise badalta hai?
OS / runtime patching provider pe shift hoti hai; identity, data, app code, network exposure aur configuration ab bhi customer ki.

## 17. Hands-on assignment

- [ ] Azure CLI install karke `az version` chalao
- [ ] (Account ho to) `az login`, `az account list -o table`
- [ ] EMS ke components ki table banao: on-prem vs Azure target
- [ ] Apni company ke liye region choose karke 3 reasons likho
- [ ] Naming + tags convention draft karo

## 18. Revision notes

- Cloud = on-demand, pay-as-you-go resources
- IaaS (VM) / PaaS (App Service, Azure SQL, Container Apps) / SaaS
- Tenant → management groups → subscription → resource group → resource
- India regions: Central (Pune), South (Chennai), West (Mumbai)
- Shared responsibility: config tumhari
- Tools: Portal, Azure CLI (2.94.1 yahan), Bicep (0.49.2)
