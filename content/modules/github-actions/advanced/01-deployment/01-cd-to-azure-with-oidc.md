---
slug: cd-to-azure-with-oidc
title: CD to Azure with OIDC — staging, approval, production aur rollback
module: github-actions
difficulty: advanced
order: 1
estimatedMinutes: 60
prerequisites: [reusable-workflows-and-composite-actions, azure-virtual-network-basics]
projectStep: 11
officialDocs:
  - https://docs.github.com/en/actions/concepts/security/openid-connect
  - https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-azure
  - https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect
  - https://github.com/Azure/login
  - https://github.com/Azure/webapps-deploy
  - https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots
lastVerified: 2026-12-11
---

## 1. What is it?

**EMS project step 11**: GHCR wali image (`sha-<commit>`) ko **Azure App Service (Linux, custom container)** pe deploy karna:

1. `docker-publish.yml` main pe image push karta hai, phir `deploy.yml` ko **reusable workflow** ki tarah call karta hai.
2. `staging` job → deploy → `/health` smoke test.
3. `production` job → **environment approval** ke baad → deploy → smoke test → summary.
4. **Rollback** = `deploy.yml` ko manually (`workflow_dispatch`) purane `sha-...` tag ke saath chalana.

Azure login **OIDC** se: GitHub har job ke liye ek short-lived signed token deta hai, Azure (Microsoft Entra ID) us token ko trust karta hai — repo mein **koi client secret / password nahi**.

Status: `deploy.yml` actionlint se validated (git repo copy mein). Azure subscription is course workspace mein nahi hai — `az` aur deploy logs **simulated** hain; smoke-test script local fake server pe **asli chalaya** gaya.

## 2. Why do we need it?

- Purana tareeka: Azure service principal ka client secret GitHub secret mein — expire hota hai (rotate bhoolte hain), leak ho to koi bhi kahin se login kar sakta hai.
- Production pe direct push = koi review nahi; approval gate chahiye.
- Deploy "ho gaya" ka matlab app chal rahi hai, ye zaroori nahi — smoke test chahiye.
- Raat 2 baje bug: 2 minute mein pichla version wapas chahiye.

## 3. What problem does it solve?

1. **Secretless cloud auth** → OIDC token minutes mein expire, sirf specific repo + environment ke liye valid.
2. **Controlled promotion** → same image staging → production (build once, deploy many).
3. **Human gate** → required reviewers (plan limits dhyan mein).
4. **Fast rollback** → immutable tags, ek button.
5. **Audit** → GitHub deployments history + Azure activity log.

## 4. Simple Hinglish explanation

**OIDC flow aasaan bhasha mein:**

1. Job mein `permissions: id-token: write` → job GitHub se ek **JWT** maang sakti hai.
2. Token mein claims: `iss` = `https://token.actions.githubusercontent.com`, `aud` = `api://AzureADTokenExchange`, **`sub`** = kaun maang raha hai, jaise `repo:ravi-dev/ems:environment:production`.
3. `azure/login@v3` ye token Entra ID ko deta hai.
4. Entra ID mein tumhari app registration (ya user-assigned managed identity) pe **federated credential** bani hai: "sirf is issuer + is subject + is audience wale token pe bharosa karo".
5. Match hua → Azure access token milta hai → `az` / deploy actions kaam karte hain. Permissions Azure **RBAC role** se (jaise sirf us Web App pe "Website Contributor").

`sub` claim ka format job ke context pe depend karta hai: environment wali job → `...:environment:<naam>`; bina environment branch push → `...:ref:refs/heads/main`; PR → `...:pull_request`. Galat subject = login fail (achhi baat — feature branch production mein login nahi kar sakti).

**Approval gate:** `environment: production` + Settings mein required reviewers. GitHub docs (Dec 2026): Free / Pro / Team pe required reviewers sirf **public** repos mein; private repo ke liye Enterprise. Private repo + Team plan ho to alternative: production deploy sirf `workflow_dispatch` se aur deployment branch policy (main only).

**Rollback:** naya build nahi — purana immutable tag dobara deploy. App Service **deployment slots** (staging slot → swap) zero-downtime aur instant swap-back dete hain, lekin slots Standard ya upar ke paid tiers mein milte hain.

## 5. Normal-life example

```analogy
Society gate pe resident ka QR pass (aaj ke liye)    → OIDC token (short-lived)
Guard ki list: "Flat B-402 ke guests allowed"        → Federated credential (subject match)
Guard pass dekh ke andar jaane deta hai, chaabi nahi → Azure access token (RBAC scope)
Purani permanent chaabi kisi ko de dena               → Client secret in GitHub (risky)
Society secretary ka sign bade kaam se pehle          → Production environment approval
Naya painter kharab kaam kare to purana rang wapas    → Rollback to previous sha tag
```

Farak: QR pass gate pe hi verify hota hai; OIDC mein Azure cryptographically GitHub ka signature check karta hai — koi beech mein token "bana" nahi sakta.

## 6. Software development example

`deploy.yml` ka production job (poori file `samples/ems-github-actions/.github/workflows/deploy.yml`):

```yaml
on:
  workflow_call:
    inputs:
      image-tag: { type: string, required: true }
      target: { type: string, default: production }
  workflow_dispatch:
    inputs:
      image-tag:
        description: "Rollback ke liye purana sha-... tag"
        required: true
        type: string
      target:
        type: choice
        options: [staging, production]

concurrency:
  group: deploy-ems
  cancel-in-progress: false

jobs:
  production:
    needs: staging
    if: inputs.target == 'production'
    runs-on: ubuntu-latest
    environment:
      name: production
      url: ${{ steps.deploy.outputs.webapp-url }}
    permissions:
      contents: read
      id-token: write
    steps:
      - name: Image reference (lowercase owner)
        env:
          TAG: ${{ inputs.image-tag }}
        run: echo "IMAGE_REF=ghcr.io/${GITHUB_REPOSITORY_OWNER,,}/ems-api:${TAG}" >> "$GITHUB_ENV"
      - uses: azure/login@v3
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - id: deploy
        uses: azure/webapps-deploy@v3
        with:
          app-name: ${{ vars.WEBAPP_NAME }}
          images: ${{ env.IMAGE_REF }}
      - name: Smoke test
        env:
          URL: ${{ steps.deploy.outputs.webapp-url }}
        run: curl -fsS --retry 5 --retry-delay 10 --retry-all-errors "$URL/health"
```

Azure side (ek baar, Azure CLI se — **simulated**, asli subscription pe nahi chalaya):

```bash
az ad app create --display-name gh-ems-deploy                 # appId note karo
az ad sp create --id <appId>
az ad app federated-credential create --id <appId> --parameters '{
  "name": "ems-production",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:ravi-dev/ems:environment:production",
  "audiences": ["api://AzureADTokenExchange"]
}'
az role assignment create --assignee <appId> --role "Website Contributor" \
  --scope /subscriptions/<sub>/resourceGroups/rg-ems-prod/providers/Microsoft.Web/sites/ems-api-prod
```

Staging ke liye doosri federated credential (`...:environment:staging`) aur staging Web App pe role.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant GH as GitHub Actions job (environment: production)
    participant OIDC as GitHub OIDC provider
    participant AAD as Microsoft Entra ID
    participant AS as Azure App Service (ems-api-prod)
    participant REG as ghcr.io
    Note over GH: Reviewer ne approve kiya
    GH->>OIDC: id-token maango (permissions id-token write)
    OIDC-->>GH: JWT (sub = repo:ravi-dev/ems:environment:production)
    GH->>AAD: azure/login: JWT exchange
    AAD->>AAD: federated credential: issuer + subject + audience match?
    AAD-->>GH: Azure access token (RBAC: Website Contributor)
    GH->>AS: webapps-deploy: image = ems-api:sha-3f9c...
    AS->>REG: image pull
    GH->>AS: curl /health (smoke test)
```

Koi long-lived secret kahin store nahi; trust "kaun maang raha hai" (subject) pe based hai.

## 8. Step-by-step working process

```visual-steps
1. Azure mein do Web Apps (staging, prod) Linux container ke saath banao (Azure module mein detail); image source GHCR
2. GHCR package private hai to App Service ko pull credentials chahiye (read:packages wala token) — ya package public, ya Azure module mein ACR + managed identity (behtar)
3. Entra ID app registration + service principal banao; do federated credentials: environment staging aur production
4. RBAC: app ko sirf apne-apne Web App pe "Website Contributor"
5. GitHub: repo variables AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID; environments staging / production mein AZURE_CLIENT_ID aur WEBAPP_NAME
6. Production environment: deployment branches = main; required reviewers (public repo / Enterprise)
7. main pe merge → docker-publish → deploy: staging green → production "Waiting for review" → approve → deploy → smoke test
8. Rollback drill: Actions → deploy → Run workflow → image-tag = pichla sha-... → target production
```

## 9. Installation and configuration

- **Azure account:** free account (naye users ko limited-time credit milta hai — current offer azure.microsoft.com pe dekho). App Service plans paid hote hain (Free tier ki limitations hain; deployment slots Standard+). Practice ke baad resources delete karo (`az group delete -n rg-ems-stg`).
- **Azure CLI:** `winget install Microsoft.AzureCLI` (Windows) / Microsoft ka apt repo (Ubuntu / WSL). Login `az login`.
- **Actions (Dec 2026):** `azure/login@v3` (README: v3 ki latest release use karne ki salah), `azure/webapps-deploy@v3`.
- **OIDC ke saath** `client-secret` input mat do — sirf client-id, tenant-id, subscription-id (ye secrets nahi, isliye variables).

## 10. Practical commands and code

Smoke-test loop ko local fake EMS `/health` pe test karna (pehli 2 requests 503 = app warm-up, phir 200), aur band port pe:

```terminal
$ URL=http://127.0.0.1:8088 ./smoke.sh; echo "exit: $?"
$ URL=http://127.0.0.1:8099 ./smoke.sh; echo "exit: $?"
```

Rollback CLI se:

```bash
gh run list --workflow docker-publish.yml --branch main --limit 5   # pichle good commits
gh workflow run deploy.yml -f image-tag=sha-<pichla-commit> -f target=production
gh run watch
```

## 11. Expected output

```terminal
#! recorded: bash + curl, smoke.sh = deploy.yml staging smoke loop (sleep 2s), local Python fake /health (course workspace, Ubuntu 24.04), 11 Dec 2026
$ URL=http://127.0.0.1:8088 ./smoke.sh; echo "exit: $?"
curl: (22) The requested URL returned error: 503
attempt 1 failed, retry in 2s
curl: (22) The requested URL returned error: 503
attempt 2 failed, retry in 2s
{"status":"Healthy"}
healthy
exit: 0
$ URL=http://127.0.0.1:8099 ./smoke.sh; echo "exit: $?"
curl: (7) Failed to connect to 127.0.0.1 port 8099 after 0 ms: Couldn't connect to server
attempt 1 failed, retry in 2s
curl: (7) Failed to connect to 127.0.0.1 port 8099 after 0 ms: Couldn't connect to server
attempt 2 failed, retry in 2s
curl: (7) Failed to connect to 127.0.0.1 port 8099 after 0 ms: Couldn't connect to server
attempt 3 failed, retry in 2s
curl: (7) Failed to connect to 127.0.0.1 port 8099 after 0 ms: Couldn't connect to server
attempt 4 failed, retry in 2s
curl: (7) Failed to connect to 127.0.0.1 port 8099 after 0 ms: Couldn't connect to server
attempt 5 failed, retry in 2s
::error::Health check fail — deploy ko healthy mat maano
exit: 1
```

`curl -f` 503 ko failure (22) maanta hai; container warm-up mein 503 normal hai, isliye retry. Band port (7) pe 5 attempts ke baad job fail — production job aage nahi badhega. (Is local demo mein retry 2 sec; workflow mein 10 sec.)

azure/login ka log (SIMULATED):

```terminal
$ # azure/login@v3
Federated token details:
 issuer - https://token.actions.githubusercontent.com
 subject claim - repo:ravi-dev/ems:environment:production
Login successful.
```

## 12. Common errors and solutions

```callout-mistake
Error: AADSTS70021 — "No matching federated identity record found for presented assertion"
Kyun: Token ka subject federated credential se match nahi (environment naam galat, repo rename, case, ya job pe environment hi nahi).
Solution: Login log mein "subject claim" padho aur Entra ID credential ka subject exactly wahi rakho.
```

```callout-mistake
Error: "Unable to get ACTIONS_ID_TOKEN_REQUEST_URL env variable"
Kyun: Job pe `permissions: id-token: write` nahi (ya fork PR se run).
Solution: Deploy job mein `id-token: write`; deploy kabhi fork PR events pe mat chalao.
```

```callout-mistake
Galti: Deploy green, site 503 / "Application Error"
Kyun: App Service private GHCR image pull nahi kar paaya, ya container 8080 pe listen karta hai aur App Service ko port nahi pata.
Solution: Registry credentials / public package; App setting `WEBSITES_PORT=8080`; smoke test hamesha rakho.
```

```callout-mistake
Galti: Service principal ko subscription pe "Contributor"
Kyun: Compromised workflow poori subscription badal sakta hai.
Solution: Sirf Web App resource scope pe minimum role; staging aur production ki alag identities.
```

## 13. Industry-level usage

- OIDC ab Azure / AWS / GCP / HashiCorp Vault deployments ka default recommendation hai; static cloud keys audit findings mein aate hain.
- Promotion pipelines: dev → staging → prod same digest; prod pe change window aur 2 reviewers.
- Zero-downtime: App Service slots swap, Kubernetes rolling / blue-green, feature flags.
- Automated rollback: smoke / synthetic tests ya error-rate alerts (Prometheus module) fail → pichla tag redeploy.

## 14. Best practices

- OIDC, no client secrets; subject environment-specific.
- RBAC least privilege, resource scope.
- Deploy job `concurrency` (cancel false) aur `environment` ke saath.
- Immutable tags / digest deploy; `latest` kabhi nahi.
- Smoke test fail = deploy fail.
- Rollback ka drill pehle se (sirf docs mein likha rollback kaam nahi aata).
- Deploy workflow `workflow_call` + `workflow_dispatch` — `workflow_run` se bacho (security chapter).

## 15. Beginner interview questions

### Q1. OIDC deploy mein GitHub repo mein kaunse secrets chahiye?
Koi password / client secret nahi; sirf client-id, tenant-id, subscription-id (non-secret IDs, variables mein).

### Q2. `id-token: write` permission kyun?
Job ko GitHub OIDC provider se JWT maangne ki ijazat deta hai.

### Q3. Production approval kaise lagate ho?
Job pe `environment: production` aur environment settings mein required reviewers.

### Q4. Rollback ka simplest tareeka?
Pichle immutable image tag ko dobara deploy (deploy workflow manual run).

## 16. Advanced interview questions

### Q1. Federated credential ka `subject` itna important kyun hai?
Ye decide karta hai kaunsa GitHub context login kar sakta hai. `environment:production` subject ka matlab sirf production environment wali jobs (jo approval aur branch policy se protected hain) — feature branch ya PR login nahi kar sakte.

### Q2. Reusable deploy workflow mein OIDC subject kiska hota hai?
Caller repo aur job ke environment ke basis pe (`repo:<caller>:environment:<name>`); customization ke liye GitHub OIDC subject claim templates (org / repo level) configure kar sakte ho — tab federated credential bhi usi format mein.

### Q3. Smoke test aur rollback ko automate kaise karoge bina flapping ke?
Smoke test retries ke saath (warm-up), fail pe job fail; next step `if: failure()` mein pichla known-good tag (deployments API / variable se) redeploy aur alert. Saath mein concurrency taaki rollback aur naya deploy takrayein nahi.

## 17. Hands-on assignment

- [ ] Azure free account / sandbox mein staging Web App banao (container, GHCR image)
- [ ] App registration + staging federated credential + Web App scoped role
- [ ] `deploy.yml` se staging deploy, login log mein subject claim padho
- [ ] Production environment + credential + approval (public repo) ya manual dispatch (private)
- [ ] Rollback drill: purana tag deploy karke `/health` aur version endpoint check
- [ ] Practice ke baad resource group delete karo

## 18. Revision notes

- EMS step 11: docker-publish → deploy.yml (workflow_call) → staging → approval → production
- OIDC: `id-token: write`, `azure/login@v3` with client / tenant / subscription IDs, no secret
- Federated credential: issuer, subject (`repo:o/r:environment:production`), audience `api://AzureADTokenExchange`
- RBAC least privilege, resource scope
- Smoke test `/health` retries; fail = deploy fail
- Rollback = purana sha tag redeploy; slots = Standard+ tiers
- Required reviewers private repos mein Enterprise (Dec 2026 docs)
- AADSTS70021 = subject mismatch
