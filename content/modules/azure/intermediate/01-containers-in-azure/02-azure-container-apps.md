---
slug: azure-container-apps
title: Azure Container Apps — EMS API container, revisions, scaling aur probes
module: azure
difficulty: intermediate
order: 2
estimatedMinutes: 55
prerequisites: [azure-container-registry]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/container-apps/overview
  - https://learn.microsoft.com/en-us/azure/container-apps/revisions
  - https://learn.microsoft.com/en-us/azure/container-apps/scale-app
  - https://learn.microsoft.com/en-us/azure/container-apps/health-probes
  - https://learn.microsoft.com/en-us/azure/container-apps/billing
  - https://learn.microsoft.com/en-us/azure/container-apps/compare-options
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure Container Apps (ACA)** = serverless container platform. Andar Kubernetes + KEDA (event-driven autoscaling) + Envoy (ingress) chalte hain, lekin tumhe cluster dikhta hi nahi — sirf "app", "revision", "replica". EMS API ka Docker image (Docker module + GitHub Actions module) yahan seedha chalta hai.

Main concepts:

| Concept | Matlab |
| --- | --- |
| **Environment** (`Microsoft.App/managedEnvironments`) | Apps ka shared boundary — network, Log Analytics, Dapr; ek environment mein kai apps |
| **Container App** | Tumhari service (ems-api) — ingress, secrets, identity, registries |
| **Revision** | App ka immutable snapshot (image + template). Template badla → nayi revision |
| **Replica** | Revision ka running instance (pod jaisa); 0 se N tak scale |
| **Ingress** | External (internet) ya internal (sirf environment ke andar) HTTP / TCP endpoint, HTTPS auto |
| **Plans** | Consumption (serverless, per-second) ya Dedicated (workload profiles) |
| **Jobs** | Run-to-completion tasks (scheduled / event / manual) — EMS payroll batch ke liye |

Consumption free grant (har subscription, har mahine): 180,000 vCPU-seconds, 360,000 GiB-seconds, 2 million requests (costs lesson mein maths).

## 2. Why do we need it?

- EMS image already ready hai; App Service container bhi chalata hai, lekin ACA scale-to-zero, revisions / traffic splitting, jobs aur event scaling deta hai.
- Kubernetes (AKS) ki power chahiye lekin cluster upgrades, node pools, ingress controllers nahi sambhalne.
- Staging raat ko zero replicas pe → cost lagbhag zero.
- Blue-green / canary bina extra tooling.

## 3. What problem does it solve?

1. **No cluster ops** → platform managed.
2. **Elastic scale** → HTTP / queue / CPU rules, 0 → N.
3. **Safe releases** → revisions + traffic weights + rollback.
4. **Integrated identity / secrets / logs** → managed identity, Key Vault references, Log Analytics.

## 4. Simple Hinglish explanation

**Revision modes:**

- **Single** (default) — nayi revision 100% traffic leti hai, purani deactivate (readiness pass hone ke baad).
- **Multiple** — kai revisions active; traffic weights (90 / 10 canary), labels (`blue`, `green`) se direct URLs.

**Scaling:** `minReplicas` / `maxReplicas` + rules. Default HTTP rule concurrent requests ke basis pe scale karta hai. `minReplicas: 0` = scale to zero (cold start). Queue (Azure Service Bus / Storage), CPU / memory, cron (KEDA scalers) rules bhi.

**Probes:** Liveness (fail → container restart), Readiness (fail → traffic nahi), Startup (slow starting apps). EMS `/health` endpoint use karta hai.

**Ingress:** `external: true` → public HTTPS URL (`<app>.<env-unique>.<region>.azurecontainerapps.io`); `targetPort` = container ka port (.NET 8+ images default **8080**).

**Secrets / config:** env vars; secrets app-level secrets mein ya **Key Vault references** (managed identity se). App Insights connection string secret nahi maana jaata lekin phir bhi config se.

**App Service vs Container Apps vs AKS (rough guide):**

- Web app, code deploy, simple → App Service.
- Containers, microservices, scale-to-zero, jobs, events → Container Apps.
- Full Kubernetes API, custom operators, service mesh control → AKS (Kubernetes module).

## 5. Normal-life example

```analogy
Cab aggregator ke cars (tum gaadi maintain nahi karte)     → Container Apps (no cluster)
Booking jitni, utni cars sadak pe; raat ko zero            → Scale rules, scale to zero
Car ka model / version                                     → Revision
Har chalti car                                             → Replica
"10% rides naye driver ko do"                              → Traffic split (canary)
Driver ka fitness check, fail to booking nahi              → Readiness probe
```

Farak: cab bulane pe 2 minute wait normal hai; scale-to-zero app ki pehli request ka cold start users ko dikhta hai — prod mein `minReplicas ≥ 1` socho.

## 6. Software development example

EMS API Container App (`infra/modules/containerapp.bicep`, short):

```bicep
resource api 'Microsoft.App/containerApps@2026-01-01' = {
  name: '${prefix}-api'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identity.id}': {} }
  }
  properties: {
    managedEnvironmentId: env.id
    configuration: {
      ingress: { external: true, targetPort: 8080, transport: 'auto' }
      registries: [ { server: acrLoginServer, identity: identity.id } ]
    }
    template: {
      containers: [
        {
          name: 'api'
          image: '${acrLoginServer}/ems-api:${imageTag}'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          probes: [
            { type: 'Liveness', httpGet: { path: '/health', port: 8080 }, periodSeconds: 30 }
            { type: 'Readiness', httpGet: { path: '/health', port: 8080 }, periodSeconds: 10 }
          ]
        }
      ]
      scale: { minReplicas: 0, maxReplicas: 3 }
    }
  }
}
```

Canary release CLI se (multiple revision mode):

```bash
az containerapp revision set-mode -g rg-ems-stg -n ems-stg-api --mode multiple
az containerapp update -g rg-ems-stg -n ems-stg-api --image acremsstgk3j2.azurecr.io/ems-api:sha-new
az containerapp ingress traffic set -g rg-ems-stg -n ems-stg-api \
  --revision-weight ems-stg-api--old=90 ems-stg-api--new=10
az containerapp revision list -g rg-ems-stg -n ems-stg-api -o table
```

(`az containerapp` commands Azure CLI ke `containerapp` extension se aate hain.)

## 7. Architecture diagram

```mermaid
flowchart TB
    U["Users (HTTPS)"] --> ING["Ingress (Envoy, managed TLS)"]
    subgraph ENV["Environment ems-stg-cae (logs → Log Analytics)"]
      ING -->|"90%"| R1["Revision ems-stg-api--old (2 replicas)"]
      ING -->|"10%"| R2["Revision ems-stg-api--new (1 replica)"]
      JOB["Job: payroll-batch (cron)"]
    end
    R1 --> ACR[("ACR (AcrPull via identity)")]
    R2 --> SQL[("Azure SQL (managed identity)")]
    KEDA["KEDA scaler: HTTP concurrency / queue"] --> R1
    KEDA --> R2
```

Ingress traffic revisions mein baant-ta hai; KEDA replicas 0 se max tak badhata / ghatata hai.

## 8. Step-by-step working process

```visual-steps
1. Log Analytics workspace + Container Apps environment banao
2. User-assigned identity, ACR scope pe AcrPull
3. Container App: image (ACR), registry identity, ingress external targetPort 8080
4. Probes /health; resources 0.5 vCPU / 1 GiB; scale min 0 max 3 (staging)
5. App URL pe `/health` check; `az containerapp logs show --follow`
6. Naya image tag → `az containerapp update` → nayi revision
7. Multiple mode mein 10% canary, metrics dekho, phir 100% ya rollback (weight wapas)
8. Payroll jaise batch ke liye Container Apps Job (cron)
```

**Secrets ke do tareeke:** (1) Container App ke apne `secrets` (encrypted, app level) jinhe env var `secretRef` se padhte ho; (2) **Key Vault reference** — secret Key Vault mein, app ki managed identity se resolve; rotation Key Vault mein, app restart / nayi revision pe nayi value. EMS mein SQL password hai hi nahi (managed identity), isliye secrets kam se kam.

## 9. Installation and configuration

- CLI: `az extension add --name containerapp` (extension network se download hota hai — restricted network mein pehle se allow karwana).
- Environment ko VNet mein inject (internal apps, private DB access) — production lesson.
- Consumption vs Dedicated (workload profiles): predictable heavy load / GPU / zyada memory ke liye dedicated.
- Revision naam: `<app>--<suffix>`; `revisionSuffix` set karke readable (jaise `--v42`).

## 10. Practical commands and code

Container App module ko build karke ingress, registry identity, scale aur probes ARM mein verify:

```terminal
$ bicep build modules/containerapp.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;a=[r for r in R if r['type']=='Microsoft.App/containerApps'][0];c=a['properties']['configuration'];tp=a['properties']['template'];print('apiVersion:',a['apiVersion']);print('ingress:',c['ingress']);print('registries:',c['registries']);print('scale:',tp['scale']);print('probes:',[(p['type'],p['httpGet']['path']) for p in tp['containers'][0]['probes']]);print('env names:',[e['name'] for e in tp['containers'][0]['env']])"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 build of modules/containerapp.bicep (course workspace), 12 Dec 2026
$ bicep build modules/containerapp.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);R=t['resources'];R=list(R.values()) if isinstance(R,dict) else R;a=[r for r in R if r['type']=='Microsoft.App/containerApps'][0];c=a['properties']['configuration'];tp=a['properties']['template'];print('apiVersion:',a['apiVersion']);print('ingress:',c['ingress']);print('registries:',c['registries']);print('scale:',tp['scale']);print('probes:',[(p['type'],p['httpGet']['path']) for p in tp['containers'][0]['probes']]);print('env names:',[e['name'] for e in tp['containers'][0]['env']])"
apiVersion: 2026-01-01
ingress: {'external': True, 'targetPort': 8080, 'transport': 'auto'}
registries: [{'server': "[parameters('acrLoginServer')]", 'identity': "[resourceId('Microsoft.ManagedIdentity/userAssignedIdentities', format('{0}-api-id', parameters('prefix')))]"}]
scale: {'minReplicas': 0, 'maxReplicas': 3}
probes: [('Liveness', '/health'), ('Readiness', '/health')]
env names: ['APPLICATIONINSIGHTS_CONNECTION_STRING', 'AZURE_CLIENT_ID', 'KeyVault__Uri', 'ConnectionStrings__Default']
```

Registry ke liye **password field hi nahi** — sirf identity ka resource ID. Env vars mein bhi koi password nahi (SQL connection managed identity wala). Pehle lint ne `2024-03-01` API pe warning di thi; `2026-01-01` (stable) pe update kiya.

Deploy ke baad (SIMULATED):

```terminal
$ az containerapp revision list -g rg-ems-stg -n ems-stg-api --query "[].{name:name, active:properties.active, weight:properties.trafficWeight, replicas:properties.replicas}" -o table
Name                  Active    Weight    Replicas
--------------------  --------  --------  ----------
ems-stg-api--v41      True      90        2
ems-stg-api--v42      True      10        1
```

## 12. Common errors and solutions

```callout-mistake
Galti: Revision "Provisioning failed / Unhealthy", logs mein app port 80 pe sun raha
Kyun: targetPort 8080 lekin app 80 pe (ya ulta); .NET 8+ image default 8080.
Solution: `ASPNETCORE_HTTP_PORTS` / Dockerfile EXPOSE aur ingress targetPort match.
```

```callout-mistake
Galti: Readiness probe ek aisi endpoint pe jo DB down hone pe fail — saari replicas traffic se bahar
Kyun: Dependency failure poore app ko "not ready" bana deti hai.
Solution: Liveness = process alive; readiness = app ready (dependencies ke liye graceful degradation soch ke).
```

```callout-mistake
Galti: Staging pe minReplicas 1, hamesha on — free grant se bahar bill
Kyun: Idle replica bhi charge hota hai (idle rate).
Solution: Staging min 0; prod latency needs ke hisaab se.
```

## 13. Industry-level usage

- Microservices / APIs / background workers ke liye ACA popular "AKS-lite" choice.
- Event-driven: Service Bus queue length pe scale (order processing, payroll jobs).
- Canary releases traffic weights + App Insights metrics se automated (GitHub Actions).
- Internal-only environments (VNet) enterprises mein, front door / app gateway ke peeche.

## 14. Best practices

- Immutable image tags; revision suffix readable.
- Managed identity for ACR, SQL, Key Vault.
- Probes sahi design (liveness vs readiness).
- Resource requests realistic; load test se scale rules.
- Staging scale to zero; prod min replicas latency ke hisaab se.
- Logs to Log Analytics with retention policy.

## 15. Beginner interview questions

### Q1. Container Apps mein revision kya hai?
App ka immutable snapshot; template / image change pe nayi revision.

### Q2. Scale to zero kya hai?
`minReplicas: 0` — traffic na ho to koi replica nahi (cost bachta, cold start aata).

### Q3. Ingress external aur internal mein farak?
External = public internet URL; internal = sirf environment / VNet ke andar.

### Q4. Liveness aur readiness probe mein farak?
Liveness fail → restart; readiness fail → traffic band.

## 16. Advanced interview questions

### Q1. Canary release Container Apps mein kaise?
Multiple revision mode, nayi revision ko kam weight, metrics / errors monitor, dheere weight badhao; problem pe weight 0 (instant rollback). Labels se testers direct URL pe nayi revision test kar sakte hain.

### Q2. Container Apps vs AKS kab?
ACA: no cluster ops, serverless scale, built-in ingress / Dapr / jobs. AKS: custom controllers, full Kubernetes API, node-level control, complex networking / service mesh, ya existing K8s tooling. Team size aur ops capacity decisive.

### Q3. Long-running payroll batch ko kaise chalaoge?
Container Apps Job (scheduled cron / event), retries, timeout, parallelism; ya queue-triggered job; HTTP app mein background thread avoid (scale-to-zero / revision changes pe kill ho sakta hai).

## 17. Hands-on assignment

- [ ] `containerapp.bicep` build karke ARM settings padho
- [ ] (Account ho to) environment + EMS API app deploy, `/health` check
- [ ] Naya tag deploy karke revisions dekho
- [ ] 90 / 10 canary aur rollback practice
- [ ] Payroll ke liye ek cron job ka design likho

## 18. Revision notes

- ACA = serverless containers (K8s + KEDA + Envoy hidden)
- Environment → apps → revisions → replicas; Jobs for batch
- Revision modes: single / multiple (traffic weights, labels)
- Scale: min / max replicas, HTTP / queue / CPU rules; 0 = cold start
- Probes: liveness / readiness / startup; .NET port 8080
- Free grant: 180k vCPU-s, 360k GiB-s, 2M requests / subscription / month
- Registry via identity (no password) — recorded ARM
