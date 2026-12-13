---
slug: blue-green-canary-and-feature-flags
title: Deployment strategies — recreate, rolling, blue-green, canary aur feature flags
module: advanced-devops
difficulty: intermediate
order: 1
estimatedMinutes: 55
prerequisites: [environment-promotion-and-config, slos-and-error-budgets]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#strategy
  - https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots
  - https://learn.microsoft.com/en-us/azure/container-apps/revisions
  - https://learn.microsoft.com/en-us/azure/azure-app-configuration/feature-management-dotnet-reference
  - https://openfeature.dev/docs/reference/intro
lastVerified: 2026-12-13
---

## 1. What is it?

**Deployment strategy** = naya version users tak **kaise** pahunche. Galat strategy ka matlab: har release ek gamble. EMS ke liye options:

- **Recreate** — purane sab band, phir naye. Downtime, lekin simple. Sirf jab do versions saath chal hi nahi sakte.
- **Rolling update** — Kubernetes default (Kubernetes module): dheere-dheere pods replace. Downtime nahi, lekin traffic split control nahi aur bad version kuch % users tak jaata hai jab tak readiness pakad na le.
- **Blue-green** — do poore environments: blue (live) aur green (naya). Green pe test karke router/slot **ek jhatke mein** switch. Rollback = switch wapas. Cost: double capacity (thodi der).
- **Canary** — naya version pehle chhote % traffic ko (5–10%), metrics dekh ke dheere badhao (25 → 50 → 100%). Problem dikhe to abort. Sabse kam blast radius.
- **Feature flags** — code deploy ho jaata hai lekin feature **off**; runtime pe on karo (kuch users/tenants/percentage ke liye). **Deploy ≠ release** — ye sabse powerful idea hai.

Azure mapping: App Service **deployment slots** (blue-green swap), Container Apps **revisions + traffic splitting** (canary/blue-green), AKS pe **Argo Rollouts** / Gateway API weights (agla lesson), feature flags ke liye **Azure App Configuration** + `Microsoft.FeatureManagement` (.NET), ya vendor-neutral **OpenFeature** SDK.

## 2. Why do we need it?

- EMS payroll release mein bug = galat salary — sab employees ek saath affected nahi hone chahiye.
- Rolling update ke saath rollback mein bhi minutes lagte hain aur rollout ke dauraan mixed versions chalte hain.
- Business chahti hai feature Monday 10 baje launch ho, lekin deployment Friday ko safe tareeke se ho chuka ho.
- Naya salary engine pehle sirf HR team (internal users) ke liye on karna hai.

## 3. What problem does it solve?

1. **Blast radius control** — canary %, flag targeting.
2. **Instant rollback** — blue-green switch, flag off (seconds).
3. **Testing in production safely** — dark launches, internal users first.
4. **Decoupled release** — deploy kab bhi, release business decide kare.
5. **Data-driven decisions** — canary metrics vs baseline.

## 4. Simple Hinglish explanation

**Kaun si strategy kab:**

| Situation | Strategy |
| --- | --- |
| Internal tool, chhota downtime ok | Recreate / rolling |
| Stateless API, normal release | Rolling + readiness (default) |
| Risky change, instant rollback chahiye | Blue-green (App Service slots / Container Apps revisions) |
| High traffic, metrics-driven confidence | Canary (Argo Rollouts / Gateway weights) |
| Big feature, business-timed launch, A/B | Feature flags |

**Blue-green ki shartein:** dono versions **same database** use karte hain (aksar) — isliye schema backward-compatible hona chahiye (expand/contract, is chapter ka lesson 3). Session/sticky state externalize karo (Redis), warna switch pe users logout.

**Canary ki shartein:** traffic split karne wala layer (Gateway API weights, service mesh, Container Apps), aur **metrics per version** (canary vs stable labels) — warna "canary kharab hai ya nahi" pata hi nahi chalega. Low traffic pe canary analysis statistically weak hota hai.

**Feature flags ke types:** release toggles (short-lived — launch ke baad hatao!), ops toggles (kill switch — heavy feature band karna load pe), permission/experiment toggles (A/B). **Flag debt**: purane flags code mein reh gaye = complexity aur bugs; har flag ka owner aur expiry date.

**.NET feature management:**

```csharp
builder.Configuration.AddAzureAppConfiguration(o => o.Connect(new Uri(endpoint), new DefaultAzureCredential()).UseFeatureFlags());
builder.Services.AddFeatureManagement();
// controller/service:
if (await _features.IsEnabledAsync("NewSalaryEngine")) { ... }
```

Targeting filter se "sirf HR group" ya "10% users" — bina redeploy.

## 5. Normal-life example

```analogy
Dukaan band karke renovation (sab customers wapas)    → recreate
Ek-ek counter renovate karna, baaki chalu              → rolling update
Naya showroom bagal mein taiyaar, ek din board badal do → blue-green
Naya menu item pehle sirf 10% tables pe                → canary
Naya item kitchen mein taiyaar, menu pe tab dikhe jab manager kahe → feature flag
```

Farak: restaurant mein galat dish 10% tables tak gayi to maafi maang lo; software canary mein galat salary 10% employees tak gayi to bhi problem — isliye canary metrics fast aur specific hone chahiye (salary calc errors), sirf HTTP 5xx nahi.

## 6. Software development example

EMS ke liye practical combination:

```text
Release v1.6 (naya salary engine):
1. Code mein feature flag "NewSalaryEngine" (default OFF), old engine bhi code mein
2. Deploy: AKS prod pe Argo Rollouts canary 10% → 50% → 100% (flag OFF — sirf code ka risk test)
3. Release: App Configuration mein flag ON for "HR-Internal" group → 1 hafta observe
4. Flag ON 25% employees → metrics/feedback → 100%
5. 2 hafte baad: old engine code + flag hatao (flag debt cleanup PR)
```

Container Apps (Azure module) pe canary:

```bash
az containerapp ingress traffic set -n ems-api -g rg-ems-prod \
  --revision-weight ems-api--v15=90 ems-api--v16=10
```

App Service slots pe blue-green:

```bash
az webapp deployment slot swap -g rg-ems-prod -n app-ems-prod --slot staging --target-slot production
```

## 7. Architecture diagram

Diagram teeno main strategies ka traffic flow ek saath dikhata hai.

```mermaid
flowchart TB
    subgraph BG["Blue-green"]
        U1["Users"] --> R1["Router / slot"]
        R1 -->|"100% (switch)"| BLUE["Blue v1.5 (live)"]
        R1 -.->|"0% → 100% on swap"| GREEN["Green v1.6 (tested)"]
    end
    subgraph CAN["Canary"]
        U2["Users"] --> R2["Gateway weights"]
        R2 -->|"90%"| ST["Stable v1.5"]
        R2 -->|"10%"| CN["Canary v1.6"]
        CN --> M["Metrics: error rate, p95, salary errors"]
        M -->|"pass → 50% → 100% / fail → 0%"| R2
    end
    subgraph FF["Feature flag"]
        U3["Users"] --> APP["v1.6 (both code paths)"]
        CFG["App Configuration: NewSalaryEngine ON for HR group"] --> APP
    end
```

## 8. Step-by-step working process

```visual-steps
1. Risk assess karo: data/money affect karta hai? → canary + flag
2. Backward compatibility check: DB schema, API contracts, message formats
3. Per-version metrics/labels ensure karo (canary vs stable dashboards)
4. Deploy strategy configure: slots / revisions / Argo Rollouts
5. Feature flag default OFF; targeting rules ready
6. Rollout with gates (metrics, manual approval for big steps)
7. Release via flag; cleanup flags aur old code
```

## 9. Installation and configuration

- **AKS**: Argo Rollouts (agla lesson), Gateway API weights (Kubernetes module), ya Flagger (Flux ecosystem).
- **Azure Container Apps**: multiple revision mode + traffic weights (built-in, free feature; usage billing).
- **App Service**: deployment slots (Standard tier aur upar).
- **Feature flags**: Azure App Configuration (Free tier limited requests; Standard paid), `Microsoft.FeatureManagement.AspNetCore` NuGet (free); OpenFeature SDK (CNCF) + providers (flagd open source, LaunchDarkly/Unleash/ConfigCat paid/free tiers).

## 10. Practical commands and code

Strategy-wise Azure commands (concept; is workspace mein Azure subscription nahi):

```bash
# Container Apps canary
az containerapp revision set-mode -n ems-api -g rg-ems-prod --mode multiple
az containerapp ingress traffic set -n ems-api -g rg-ems-prod --revision-weight ems-api--v15=90 ems-api--v16=10
# App Service blue-green
az webapp deployment slot swap -g rg-ems-prod -n app-ems-prod --slot staging --target-slot production
# Feature flag on (App Configuration)
az appconfig feature enable --name appcs-ems-prod --feature NewSalaryEngine
```

## 11. Expected output

Azure commands is workspace mein **nahi chale** (subscription nahi) — **simulated**:

```terminal
$ az containerapp ingress traffic show -n ems-api -g rg-ems-prod -o table
LatestRevision    RevisionName    Weight
----------------  --------------  --------
False             ems-api--v15    90
True              ems-api--v16    10
$ az appconfig feature show --name appcs-ems-prod --feature NewSalaryEngine --query "{name:name,state:state}" -o json
{
  "name": "NewSalaryEngine",
  "state": "on"
}
```

Canary ka **real** metrics-based decision agle lesson mein live Prometheus ke saath (`canary_analysis.py`): ek route PASS, doosra FAIL → abort.

## 12. Common errors and solutions

```callout-mistake
Galti: Blue-green swap ke baad naya version purane schema ke saath crash
Kyun: Migration green ke saath hi chali, blue (rollback target) naye schema ke saath nahi chal sakta.
Solution: Expand/contract — schema pehle backward-compatible expand, contract rollback window ke baad.
```

```callout-mistake
Galti: Canary 10% pe "sab theek" lekin dashboards sirf combined metrics dikhate hain
Kyun: Canary ke 10% errors stable ke 90% mein ghul gaye.
Solution: Version/revision label se alag metrics; analysis canary-only query pe.
```

```callout-mistake
Galti: 200 feature flags, aadhe saal purane, koi owner nahi
Kyun: Release flags kabhi clean nahi hue.
Solution: Har flag ka owner + expiry; launch ke 2–4 hafte baad cleanup PR mandatory.
```

Is lesson ke Azure commands concept dikhane ke liye hain; asli decision har baar metrics se hona chahiye. Canary 10% pe ho to Grafana mein revision-wise error ratio aur p95 dekho, aur EMS ke business signals (salary calculation failures, leave approval errors) bhi — agar sirf HTTP status dekhoge to galat calculation (jo 200 OK return kare) kabhi nahi pakdi jaayegi.

## 13. Industry-level usage

- Bade platforms canary by default; feature flags se "dark launch" aur gradual rollouts.
- Microsoft Azure khud safe deployment practices (rings/waves) follow karta hai — ring 0 (internal) → regions waves.
- Feature flag platforms (LaunchDarkly, Unleash, App Configuration) + OpenFeature standard.
- Experimentation (A/B) product teams ka tool; DevOps ka role guardrails aur metrics.

## 14. Best practices

- Deploy aur release alag karo (flags).
- Har risky change ke saath instant rollback path (flag off / swap / weight 0).
- Per-version observability; canary analysis automated.
- Backward-compatible schema aur APIs.
- Flags ke owner, expiry, cleanup.
- Small, frequent releases — strategy chahe koi bhi ho.

## 15. Beginner interview questions

### Q1. Blue-green aur canary mein farak?
Blue-green poora traffic ek saath switch karta hai (do environments); canary dheere-dheere % badhata hai metrics dekh ke.

### Q2. Feature flag kya hai?
Runtime toggle jisse code deploy hone ke baad feature on/off ya targeted users ke liye enable hota hai.

### Q3. Kubernetes ki default strategy?
RollingUpdate.

### Q4. Recreate kab use karte hain?
Jab do versions ek saath nahi chal sakte aur thoda downtime acceptable hai.

## 16. Advanced interview questions

### Q1. Canary ke liye minimum kya chahiye?
Traffic splitting layer, version-labeled metrics, analysis criteria (SLO-based), automated abort, aur kaafi traffic statistical confidence ke liye.

### Q2. Feature flags ka technical debt kaise control karoge?
Flag registry with owner/expiry, lint/CI check for stale flags, release flags short-lived, ops/permission flags documented, cleanup tickets auto-create.

### Q3. Blue-green mein database kaise handle karte ho?
Shared DB with expand/contract migrations (dono versions compatible), ya replicated DBs for full isolation (complex/expensive); writes ke liye dual-write avoid ya carefully design.

## 17. Hands-on assignment

- [ ] EMS ke 3 upcoming features ke liye strategy chuno aur reason likho.
- [ ] ASP.NET Core app mein `Microsoft.FeatureManagement` se ek flag add karke `appsettings.json` se toggle karo.
- [ ] Container Apps (free credits) pe do revisions 90/10 split karo aur traffic verify karo.
- [ ] Ek flag cleanup checklist banao.

## 18. Revision notes

- Recreate, rolling, blue-green (instant switch), canary (gradual + metrics), feature flags (deploy ≠ release).
- Azure: App Service slots, Container Apps revisions/weights, App Configuration flags; AKS: Argo Rollouts/Gateway weights.
- Shartein: backward-compatible DB, per-version metrics, externalized session.
- Flags: owner + expiry, cleanup.
- Azure commands simulated; real canary analysis agle lesson mein.
