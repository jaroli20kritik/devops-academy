---
slug: app-service-for-aspnet-core
title: Azure App Service pe ASP.NET Core (.NET 10) — plan, web app, deploy, settings
module: azure
difficulty: beginner
order: 1
estimatedMinutes: 55
prerequisites: [azure-costs-and-free-services, build-configurations-and-publish]
projectStep: null
officialDocs:
  - https://learn.microsoft.com/en-us/azure/app-service/quickstart-dotnetcore
  - https://learn.microsoft.com/en-us/azure/app-service/overview-hosting-plans
  - https://learn.microsoft.com/en-us/azure/app-service/deploy-zip
  - https://learn.microsoft.com/en-us/azure/app-service/configure-common
  - https://azure.github.io/AppService/2026/05/06/platform-release-channel.html
lastVerified: 2026-12-12
---

## 1. What is it?

**Azure App Service** = web apps / APIs host karne ka PaaS. Tum code (ya container) do; OS, web server, patching, scaling, TLS certificates App Service sambhalta hai. ASP.NET Core developers ke liye Azure ka sabse seedha raasta — Visual Studio ka "Publish" bhi isi pe jaata hai.

Do cheezein banti hain:

| Resource | Kya | EMS example |
| --- | --- | --- |
| **App Service plan** | Compute (VMs ka pool) + pricing tier (F1 Free, B1 Basic, Standard, Premium v3...) + OS (Linux / Windows) | `plan-ems-stg` (Linux, B1) |
| **Web App** | Tumhari app — runtime stack, settings, domain, identity | `ems-stg-web` (`DOTNETCORE|10.0`) |

Ek plan pe kai apps chal sakti hain (same compute share karke). Runtime (Dec 2026): App Service Linux pe .NET 8 / 9 / 10 ke built-in stacks hain aur .NET 11 Nov 2026 mein GA hua; runtime **patches** ko kab lena hai uske liye Linux pe **Platform Release Channel** setting (Latest / Standard) aayi.

EMS step 11 (GitHub Actions module) mein container wala App Service deploy dekha tha; yahan **code deploy** (bina Docker) aur App Service ke basics.

## 2. Why do we need it?

- IIS server maintain karna, Windows patching, TLS cert renewal — sab manual.
- Visual Studio se seedha cloud publish (dev / demo) aur GitHub Actions se proper CD — dono same target.
- Built-in: custom domains, managed certificates, autoscale (Standard+), deployment slots (Standard+), authentication (Easy Auth), health checks.
- Container ki zarurat nahi — chhoti teams ke liye kam moving parts.

## 3. What problem does it solve?

1. **No server management** → OS / runtime patching platform ka.
2. **Fast deploy** → zip deploy / GitHub Actions / VS publish.
3. **Config outside code** → App settings (environment variables), connection strings.
4. **Scaling + availability** → scale out instances, health check se unhealthy instance replace.

## 4. Simple Hinglish explanation

**Tiers ka andaza (details pricing page pe):**

- **F1 Free** — shared compute, daily CPU quota, Always On nahi, custom domain TLS / slots / autoscale nahi — sirf learning / demo.
- **B1 Basic** — dedicated chhota VM, Always On, custom domain + TLS; autoscale aur slots nahi. Dev / staging ke liye theek.
- **Standard / Premium v3** — autoscale, deployment slots, zyada instances, VNet integration (tier-dependent) — production.

**App settings = environment variables.** ASP.NET Core mein `ConnectionStrings__Default` (double underscore = `:`) se `ConnectionStrings:Default` override hota hai. Secrets yahan plain mat rakho — Key Vault references / managed identity (advanced chapter).

**Important settings:** HTTPS only, FTP / FTPS disabled (deploy ke liye FTP ki zarurat nahi), minimum TLS 1.2, health check path `/health`, Always On (cold start avoid), `ASPNETCORE_ENVIRONMENT`.

**Deploy methods:**

- `az webapp deploy --type zip --src-path app.zip` (zip deploy) — `dotnet publish` output zip karke.
- GitHub Actions `azure/webapps-deploy@v3` (OIDC login ke saath).
- Visual Studio Publish profile (dev ke liye; prod ke liye pipeline).
- `az webapp up` — quick demo (resources khud bana deta hai — prod ke liye nahi).

## 5. Normal-life example

```analogy
Mall ka food court counter (bijli, AC, security mall ki)   → App Service plan
Tumhari dukaan ka menu aur khana                           → Web App (code)
Ek counter pe do brands (same jagah share)                 → Ek plan pe kai apps
Counter ka size: chhota kiosk / bada outlet                → F1 / B1 / Premium tiers
Menu board pe aaj ke rates (bina kitchen badle)            → App settings
```

Farak: food court mein shift khatam hone pe shutter; F1 / B1 mein Always On ke bina app idle hone pe "so" jaati hai aur pehli request slow.

## 6. Software development example

EMS web ka App Service, Bicep mein (`samples/ems-azure/infra/appservice.bicep`):

```bicep
resource plan 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'plan-${appName}'
  location: location
  kind: 'linux'
  sku: { name: skuName }
  properties: { reserved: true }      // Linux plan ke liye zaroori
}

resource app 'Microsoft.Web/sites@2025-03-01' = {
  name: appName
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|10.0'
      alwaysOn: skuName != 'F1'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      healthCheckPath: '/health'
    }
  }
}
```

Code deploy (zip) — CLI se:

```bash
dotnet publish src/Ems.Web/Ems.Web.csproj -c Release -o out/web
(cd out/web && zip -qr ../web.zip .)
az webapp deploy -g rg-ems-stg -n ems-stg-web --src-path out/web.zip --type zip
az webapp config appsettings set -g rg-ems-stg -n ems-stg-web \
  --settings ASPNETCORE_ENVIRONMENT=Staging
az webapp log tail -g rg-ems-stg -n ems-stg-web
```

`Program.cs` mein health endpoint (App Service health check isi ko ping karta hai):

```csharp
builder.Services.AddHealthChecks();
// ...
app.MapHealthChecks("/health");
```

## 7. Architecture diagram

```mermaid
flowchart LR
    Dev["Developer / GitHub Actions"] -->|"zip deploy / webapps-deploy"| SCM["Kudu (deployment engine)"]
    SCM --> APP["Web App: ems-stg-web (DOTNETCORE 10.0)"]
    subgraph Plan["App Service plan: plan-ems-stg (Linux, B1)"]
      APP
      I1["Instance 1"]
      I2["Instance 2 (scale out, Standard+)"]
    end
    U["Users (HTTPS)"] --> FE["App Service front ends (TLS, load balancing)"]
    FE --> I1
    FE --> I2
    APP -.->|"health check /health"| FE
    APP --> ST["App settings (env vars) + managed identity"]
```

Plan compute deta hai, web app usme chalti hai; front ends TLS aur load balancing karte hain, health check bimaar instance ko bahar karta hai.

## 8. Step-by-step working process

```visual-steps
1. RG + Linux App Service plan (B1) banao — `az appservice plan create --is-linux --sku B1`
2. Web app with runtime `DOTNETCORE:10.0` — `az webapp create --runtime "DOTNETCORE:10.0"`
3. HTTPS only, FTPS disabled, TLS 1.2, health check path set karo
4. `dotnet publish` → zip → `az webapp deploy --type zip`
5. App settings (ASPNETCORE_ENVIRONMENT, non-secret config) set karo
6. Browser / curl se `https://<app>.azurewebsites.net/health`
7. `az webapp log tail` se logs; Application Insights baad mein (monitoring lesson)
8. Production: GitHub Actions + OIDC, Standard+ tier pe deployment slots
```

## 9. Installation and configuration

- Visual Studio 2026: project → Publish → Azure → Azure App Service (Linux) — profile banata hai (dev / demo ke liye).
- CLI runtimes list: `az webapp list-runtimes --os linux` (login chahiye).
- Runtime patches: Linux apps pe Platform Release Channel (Latest / Standard) — Standard rollout safer.
- Specific .NET patch version chahiye (jaise security fix turant) to App Service docs **custom container** suggest karti hain — tab Container Apps / container App Service.
- .NET 10 ke naye Linux apps pe `dotnet-monitor` default enabled nahi hota (App Service blog) — diagnostics chahiye to enable karo.

## 10. Practical commands and code

Bicep template ko lint + build karke dekhna ki ARM mein kya jaayega (Azure ke bina):

```terminal
$ bicep lint appservice.bicep 2>&1 | grep -v agent-proxy; echo "lint exit: ${PIPESTATUS[0]}"
$ bicep build appservice.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);r=[x for x in t['resources'] if x['type']=='Microsoft.Web/sites'][0] if isinstance(t['resources'],list) else t['resources']['app'];c=r['properties']['siteConfig'];print({k:c[k] for k in ['linuxFxVersion','alwaysOn','ftpsState','minTlsVersion','healthCheckPath']}, 'httpsOnly=', r['properties']['httpsOnly'])"
```

## 11. Expected output

```terminal
#! recorded: Bicep CLI 0.49.2 on samples/ems-azure/infra (course workspace), 12 Dec 2026
$ bicep lint appservice.bicep 2>&1 | grep -v agent-proxy; echo "lint exit: ${PIPESTATUS[0]}"
lint exit: 0
$ bicep build appservice.bicep --stdout | python3 -c "import json,sys;t=json.load(sys.stdin);r=[x for x in t['resources'] if x['type']=='Microsoft.Web/sites'][0] if isinstance(t['resources'],list) else t['resources']['app'];c=r['properties']['siteConfig'];print({k:c[k] for k in ['linuxFxVersion','alwaysOn','ftpsState','minTlsVersion','healthCheckPath']}, 'httpsOnly=', r['properties']['httpsOnly'])"
{'linuxFxVersion': 'DOTNETCORE|10.0', 'alwaysOn': "[not(equals(parameters('skuName'), 'F1'))]", 'ftpsState': 'Disabled', 'minTlsVersion': '1.2', 'healthCheckPath': '/health'} httpsOnly= True
```

Dhyan do `alwaysOn` — Bicep ka `skuName != 'F1'` ARM JSON mein expression ban gaya, jise Azure deploy time pe evaluate karega. Pehle lint ne purane API version (2022-09-01) pe warning di thi aur `2025-03-01` suggest kiya — update ke baad lint clean.

Deploy (SIMULATED — Azure subscription nahi):

```terminal
$ az webapp deploy -g rg-ems-stg -n ems-stg-web --src-path out/web.zip --type zip
Initiating deployment
Deploying from local path: out/web.zip
Polling the status of sync deployment...
Status: Site started successfully.
```

## 12. Common errors and solutions

```callout-mistake
Error: Site pe "HTTP Error 500.30 - ASP.NET Core app failed to start"
Kyun: Startup exception — missing config / connection string, galat runtime stack, ya environment-specific appsettings.
Solution: `az webapp log tail`, Log stream; App settings check; stack `DOTNETCORE|10.0` aur project target match.
```

```callout-mistake
Galti: Pehli request 20–30 sec slow
Kyun: Always On off (F1 ya setting), app idle hone pe unload.
Solution: B1+ pe Always On; prod mein multiple instances + health check.
```

```callout-mistake
Galti: Connection string password ke saath App settings mein plain
Kyun: Portal access wale sab dekh sakte hain; deployment logs / exports mein leak.
Solution: Managed identity + Azure SQL Entra auth, ya Key Vault references.
```

## 13. Industry-level usage

- Bahut saari enterprise .NET apps App Service pe — sabse kam ops overhead.
- Standard / Premium mein staging slot → swap (zero-downtime) + auto swap.
- App Service Environment (ASE) — isolated, network-injected, bade regulated customers (mehenga).
- Container App Service jab specific runtime patch / OS packages chahiye.

## 14. Best practices

- HTTPS only, TLS 1.2+, FTP / FTPS disabled.
- Health check path + multiple instances prod mein.
- Always On (B1+).
- Config app settings mein, secrets Key Vault / managed identity se.
- Deploy pipeline se (OIDC), portal / VS publish sirf dev.
- Runtime release channel aur .NET support lifecycle track karo.

## 15. Beginner interview questions

### Q1. App Service plan aur Web App mein farak?
Plan = compute + tier + OS; Web App = us compute pe chalne wali app aur uski settings.

### Q2. ASP.NET Core app settings App Service mein kaise override hote hain?
App settings environment variables bante hain; `__` nested keys ke liye (`ConnectionStrings__Default`).

### Q3. Zip deploy kya hai?
`dotnet publish` output ko zip karke `az webapp deploy --type zip` se upload.

### Q4. Health check path kya karta hai?
App Service instances ko ping karta hai; unhealthy instance ko load balancer se hata deta hai.

## 16. Advanced interview questions

### Q1. Ek plan pe kai apps rakhne ke trade-offs?
Cost bachta hai (shared compute), lekin noisy neighbour (ek app CPU kha jaaye), shared scaling, ek tier ki limits sab pe. Prod critical apps alag plan.

### Q2. App Service code deploy vs container deploy kab?
Code: simple, runtime platform patch karta hai. Container: exact runtime / OS packages, same image dev se prod (build once), lekin image patching tumhari zimmedari.

### Q3. Zero-downtime deployment App Service pe kaise?
Standard+ deployment slots: staging slot pe deploy + warm-up + health check, phir swap; rollback = swap back. Slot-specific settings ("deployment slot setting") dhyan se.

## 17. Hands-on assignment

- [ ] `appservice.bicep` ko lint / build karke ARM output padho
- [ ] (Account ho to) B1 Linux plan + web app banao, EMS web zip deploy karo
- [ ] `/health` endpoint add karke health check configure karo
- [ ] App settings se `ASPNETCORE_ENVIRONMENT` badal ke behaviour dekho
- [ ] Lab ke baad RG delete

## 18. Revision notes

- App Service = PaaS web hosting; plan (compute / tier / OS) + web app
- Tiers: F1 (learning), B1 (dev / staging), Standard / Premium v3 (prod: autoscale, slots)
- Runtime `DOTNETCORE|10.0` (Linux); .NET 11 GA Nov 2026; Platform Release Channel
- Settings: HTTPS only, FTPS off, TLS 1.2, health check, Always On
- Deploy: zip deploy, GitHub Actions, VS publish (dev)
- 500.30 = startup failure → log tail
