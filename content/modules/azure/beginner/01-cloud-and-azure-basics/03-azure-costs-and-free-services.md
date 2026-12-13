---
slug: azure-costs-and-free-services
title: Azure costs aur free services — bill se pehle hisaab
module: azure
difficulty: beginner
order: 3
estimatedMinutes: 40
prerequisites: [subscriptions-resource-groups-and-azure-cli]
projectStep: null
officialDocs:
  - https://azure.microsoft.com/pricing/purchase-options/azure-account
  - https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets
  - https://learn.microsoft.com/en-us/azure/azure-sql/database/free-offer
  - https://learn.microsoft.com/en-us/azure/container-apps/billing
  - https://azure.microsoft.com/pricing/calculator/
lastVerified: 2026-12-12
---

## 1. What is it?

Cloud ka sabse bada "surprise" — bill. Is lesson mein teen cheezein:

1. **Free offers** (Dec 2026, Microsoft pages se verify):
   - **Azure free account:** eligible naye customers ko **$200 credit pehle 30 din** ke liye + **12 mahine select free services** (services badal sakti hain). 30 din ya credit khatam hone pe pay-as-you-go upgrade karna padta hai warna resources band.
   - **Always-free / lifetime offers** (kisi bhi subscription type pe): **Azure SQL Database free offer** — per subscription **10 serverless databases** tak, har ek ko har mahine **100,000 vCore-seconds + 32 GB data + 32 GB backup** free, subscription ki lifetime tak.
   - **Container Apps (Consumption plan)** — har subscription har mahine pehle **180,000 vCPU-seconds, 360,000 GiB-seconds aur 2 million requests** free.
   - 12-month free list mein (account page) ek Standard Azure Container Registry (100 GB) jaise items bhi listed hain.
2. **Pricing model** — har service apne meters pe (vCPU-seconds, GB-month, requests, DTU / vCore...).
3. **Cost controls** — Budgets + alerts, tags, Cost analysis, resource cleanup.

## 2. Why do we need it?

- Practice ke baad delete karna bhoole → mahine ke end mein unexpected bill.
- "minReplicas: 1" ya "always on" ek setting — free grant se bahar.
- Management ko "EMS ka Azure kharcha kitna hoga" ka andaza chahiye before approval.
- Prod aur non-prod ka cost alag dikhna chahiye.

## 3. What problem does it solve?

1. **Predictability** → pricing calculator + usage maths.
2. **Guardrails** → budget alerts (email / action group).
3. **Visibility** → tags se cost per app / env.
4. **Waste reduction** → scale-to-zero, auto-pause, cleanup.

## 4. Simple Hinglish explanation

**Serverless ka matlab "free" nahi** — sirf use pe charge. Container Apps mein replica **active** ho (CPU > 0.01 core ya traffic) to active rate; `minReplicas: 1` pe idle replica idle rate pe charge hota hai. Scale-to-zero (`minReplicas: 0`) pe idle charge nahi, lekin pehli request pe **cold start** (kuch seconds).

**Azure SQL serverless free offer:** database auto-pause hota hai jab use nahi; jitni der active, utne vCore-seconds. Free limit khatam hone pe do options — **auto-pause till next month** ya **continue with charges**.

**Budgets:** Cost Management → Budgets → amount (jaise ₹2,000 / month) → alerts 50%, 80%, 100% (actual) aur forecast pe. **Budget resources band nahi karta** — sirf alert (automation chahiye to action group + runbook).

**Hidden costs:** Log Analytics ingestion (GB), egress bandwidth, public IPs, NAT Gateway, Key Vault operations, backups, Defender plans.

**Pricing calculator** (azure.microsoft.com/pricing/calculator) — region + SKU + hours daal ke estimate. Prices region / currency / agreement ke hisaab se alag; is course mein specific ₹ / $ rates nahi likhe kyunki woh badalte rehte hain — calculator hi source of truth.

## 5. Normal-life example

```analogy
Mobile prepaid pack: 2 GB / day free, uske baad paisa   → Free grants (180k vCPU-s, 100k vCore-s)
Data saver mode: app background mein band              → Scale to zero / auto-pause
"80% data use ho gaya" SMS                              → Budget alert
Bill mein category-wise breakup                         → Tags + Cost analysis
Hotel room ka AC on chhod ke checkout                  → Delete na kiye resources
```

Farak: prepaid pack khatam to internet band; Azure mein (pay-as-you-go) resources chalte rehte hain aur bill badhta hai — jab tak tum budget automation na lagao.

## 6. Software development example

EMS staging ka usage maths (`samples/ems-azure/scripts/free_grants.py`) — prices nahi, sirf "free grant mein fit hai ya nahi":

```python
def container_apps(vcpu, mem_gib, replicas, active_hours_per_day, requests_per_month):
    active = active_hours_per_day * 3600 * 30 * replicas
    vcpu_s, gib_s = vcpu * active, mem_gib * active
    for name, used, free in [("vCPU-seconds", vcpu_s, 180_000), ("GiB-seconds", gib_s, 360_000),
                             ("requests", requests_per_month, 2_000_000)]:
        print(name, used, free, "FREE" if used <= free else f"billable {used-free:,.0f}")

container_apps(0.5, 1.0, 1, 2, 300_000)     # scale-to-zero, din mein 2 ghante testing
container_apps(0.5, 1.0, 1, 24, 300_000)    # hamesha on
sql_serverless(0.5, 1.5)                    # 0.5 vCore, 1.5 h/day active
sql_serverless(1.0, 8)
```

Budget CLI se (resource group scope):

```bash
az consumption budget create --budget-name ems-stg-monthly --amount 2000 \
  --category cost --time-grain monthly \
  --start-date 2026-12-01 --end-date 2027-12-01 \
  --resource-group rg-ems-stg
```

(Alert recipients / thresholds portal mein ya `--notifications` JSON se.)

## 7. Architecture diagram

```mermaid
flowchart LR
    R["Resources (tags: app, env, costCenter)"] --> M["Usage meters (vCPU-s, GB, requests)"]
    M --> FG{"Free grant / offer ke andar?"}
    FG -->|haan| Z["₹0 line items"]
    FG -->|nahi| B["Billable usage"]
    B --> CA["Cost analysis (group by tag)"]
    CA --> BU["Budget: 50% / 80% / 100% alerts"]
    BU --> AG["Action group: email / Teams / runbook"]
```

Usage meters free grants se ghat-te hain; jo bacha woh bill + budgets ke alerts.

## 8. Step-by-step working process

```visual-steps
1. Account signup (free / pay-as-you-go), phone + card verification
2. Pehle din: Cost Management → Budgets → subscription budget + email alerts
3. Har resource pe tags (env, app, costCenter)
4. Design time: pricing calculator + free-grant maths (EMS script)
5. Dev / staging: scale-to-zero, SQL auto-pause, Log Analytics retention chhoti
6. Har hafte Cost analysis (group by tag) dekho
7. Lab ke baad `az group delete` — "zombie" resources na rahein
8. Prod ke liye reservations / savings plans tab socho jab usage stable ho
```

**EMS cost checklist (architecture review ke liye):** compute (Container Apps active / idle hours), database (vCore-seconds, storage, backup retention), registry (SKU), Key Vault (operations count — usually chhota), monitoring (logs GB / day × retention), networking (egress GB, NAT / private endpoints prod mein). Har line ke saath "free grant lagega ya nahi" likho.

## 9. Installation and configuration

- Cost Management portal mein free hai (Azure ke liye).
- `az consumption` / `az costmanagement` commands CLI mein (kuch preview / extension).
- Azure Advisor cost recommendations (unused resources, right-sizing) — free.
- Student / Visual Studio subscriber offers ke apne credits / limits hote hain — offer page padho.
- Credit card verification ke time temporary authorization ho sakta hai (Microsoft page pe likha).

## 10. Practical commands and code

EMS staging ke do scenarios aur Azure SQL ke do usage patterns:

```terminal
$ python3 free_grants.py
```

## 11. Expected output

```terminal
#! recorded: Python 3 free_grants.py (usage maths only, no prices), course workspace, 12 Dec 2026
$ python3 free_grants.py
Container Apps: 1 replica x 0.5 vCPU / 1.0 GiB, 2 h/day active
  vCPU-seconds  used=     108,000  free=   180,000  -> FREE
  GiB-seconds   used=     216,000  free=   360,000  -> FREE
  requests      used=     300,000  free= 2,000,000  -> FREE
Container Apps: 1 replica x 0.5 vCPU / 1.0 GiB, 24 h/day active
  vCPU-seconds  used=   1,296,000  free=   180,000  -> billable 1,116,000
  GiB-seconds   used=   2,592,000  free=   360,000  -> billable 2,232,000
  requests      used=     300,000  free= 2,000,000  -> FREE
Azure SQL free offer: 0.5 vCore avg, 1.5 h/day active (baaki auto-pause)
  vCore-seconds used=81,000  free=100,000 -> FREE
Azure SQL free offer: 1.0 vCore avg, 8 h/day active (baaki auto-pause)
  vCore-seconds used=864,000  free=100,000 -> limit cross: auto-pause ya billing
```

Seekh: same 0.5 vCPU app — din mein 2 ghante active to free grant mein; 24 ghante active to ~7× zyada. (Script simplification: 24h scenario ko poora "active" maana; asli mein idle replica kam idle rate pe billed hota hai.) Azure SQL ka 100,000 vCore-seconds ≈ 1 vCore ke ~28 ghante per mahina — 8 ghante roz ka dev usage free mein nahi aata.

## 12. Common errors and solutions

```callout-mistake
Galti: Free account ke 30 din baad "sab free hai" maan ke chalaate rahe
Kyun: Credit 30 din ka; upgrade ke baad free amounts se zyada usage billable.
Solution: Budget alerts, free-service list padho, lab resources delete.
```

```callout-mistake
Galti: Budget banaya, socha limit cross hote hi resources band ho jaayenge
Kyun: Budgets sirf notify karte hain.
Solution: Alerts pe act karo; automation chahiye to action group + runbook / function.
```

```callout-mistake
Galti: Log Analytics mein debug logs full volume, retention lambi
Kyun: Ingestion GB pe charge — sabse common surprise.
Solution: Log levels (Information / Warning), sampling, retention 30 din non-prod mein.
```

## 13. Industry-level usage

- FinOps practice: tags mandatory, monthly cost reviews per team, anomaly alerts.
- Prod mein reservations / savings plans (1–3 saal commitment) se discount — sirf stable workloads ke liye.
- Non-prod auto-shutdown (VMs) / scale-to-zero, weekend shutdown scripts.
- Architecture decisions mein cost ek first-class requirement (Well-Architected Framework ka cost pillar).

## 14. Best practices

- Day 1: budget + alerts.
- Tags har resource pe.
- Dev / test: scale-to-zero, auto-pause, chhoti SKUs, short retention.
- Pricing calculator estimate architecture review mein attach.
- Weekly cost check, monthly cleanup.
- Free offers ki conditions (limits, expiry) document.

## 15. Beginner interview questions

### Q1. Azure free account mein kya milta hai?
$200 credit pehle 30 din ke liye aur 12 mahine select free services (eligible new customers).

### Q2. Azure SQL Database free offer kya hai?
Per subscription 10 serverless DBs tak, har ek ko monthly 100,000 vCore-seconds + 32 GB data + 32 GB backup free, lifetime.

### Q3. Container Apps ka monthly free grant?
180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests per subscription.

### Q4. Budget resource ko band karta hai?
Nahi, sirf alert.

## 16. Advanced interview questions

### Q1. Scale-to-zero ke trade-offs?
Cost bachta hai lekin cold start latency; health probes / background jobs wale apps ke liye minReplicas ≥ 1 chahiye ho sakta hai. Staging ke liye acchha, latency-sensitive prod ke liye soch ke.

### Q2. Cloud cost ka estimate architecture stage pe kaise banaoge?
Har component ke meters list karo, expected usage (requests, active hours, data GB, logs GB), pricing calculator region-wise, free grants ghatao, 20–30% buffer, aur pilot ke baad actuals se calibrate.

### Q3. Chargeback / showback ke liye kya chahiye?
Consistent tagging (policy-enforced), subscriptions / RGs ka ownership model, Cost Management exports, shared costs (networking, monitoring) ka allocation rule.

## 17. Hands-on assignment

- [ ] `free_grants.py` mein apne EMS staging numbers daal ke chalao
- [ ] Pricing calculator mein EMS staging ka estimate banao (Central India)
- [ ] (Account ho to) subscription budget + 50 / 80 / 100% alerts
- [ ] Cost analysis ko tag `env` se group karke dekho
- [ ] Ek "lab cleanup" checklist banao

## 18. Revision notes

- Free account: $200 / 30 days + 12-month select free services (eligible new customers)
- Azure SQL free: 10 DBs / subscription, 100k vCore-s + 32 GB data + 32 GB backup per DB per month, lifetime
- Container Apps: 180k vCPU-s, 360k GiB-s, 2M requests / subscription / month
- Budgets = alerts only
- Hidden costs: logs ingestion, egress, IPs, NAT, backups
- Recorded: 2 h/day active = free; 24 h/day = billable (same app)
