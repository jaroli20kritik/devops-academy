---
slug: secrets-and-supply-chain-security
title: Secrets aur supply chain security — secret scanning, push protection, Dependabot
module: git-github
difficulty: advanced
order: 2
estimatedMinutes: 50
prerequisites: [gitignore-and-what-not-to-commit, rulesets-branch-protection-codeowners]
projectStep: null
officialDocs:
  - https://docs.github.com/en/code-security/getting-started/github-security-features
  - https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection
  - https://docs.github.com/en/code-security/dependabot/dependabot-alerts/about-dependabot-alerts
  - https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security
lastVerified: 2026-12-10
---

## 1. What is it?

Repository ki security ke do bade hisse:

**1. Secrets** (passwords, API keys, connection strings, tokens) code mein na jaayein:

- **Secret scanning** — repo mein committed secrets (jaise AWS key, Azure storage key, GitHub token patterns) dhoondh ke alert.
- **Push protection** — push ke waqt hi secret pakad ke push **block** kar deta hai (leak hone se pehle).
- **Push protection for users** — aapke personal account level pe: public repos mein galti se secret push karne se bachata hai (GitHub docs ke mutabiq default on).

**2. Supply chain** (aapki dependencies — NuGet / npm packages — aur unki vulnerabilities):

- **Dependency graph** — repo kin packages pe depend karta hai.
- **Dependabot alerts** — kisi dependency mein known vulnerability ho to alert.
- **Dependabot security updates** — fix wala version laane ke liye automatic PR.
- **Dependabot version updates** — `dependabot.yml` se regular update PRs (vulnerability na ho tab bhi).

**Kya free hai, kya paid (GitHub docs, Dec 2026):** GitHub ke security features mein se **Secret Protection** (secret scanning + push protection) public repos ke liye free hai; private/internal repos ke liye ye **purchasable add-on** hai (GitHub Team / Enterprise ke saath). Dependabot alerts aur security updates saari repositories ke liye available features mein hain.

## 2. Why do we need it?

- Ek leaked Azure SQL connection string = poora employee database (salary, PAN, address) khatre mein.
- Public repo mein leaked cloud keys ka bots minutes mein misuse kar sakte hain (crypto mining bills).
- Purane NuGet package mein known vulnerability (jaise kisi JSON / HTTP library mein) — aapka code sahi ho tab bhi app vulnerable.
- DevSecOps: security ko last mein "audit" ki jagah pipeline aur repo mein shift-left karna.

## 3. What problem does it solve?

1. **Accidental secret commits** → push protection (block before leak), secret scanning (already leaked ka pata).
2. **Leaked token misuse** → public repos ke liye GitHub partner programme mein service provider ko notify karta hai taaki wo revoke kar sake.
3. **Vulnerable dependencies** → Dependabot alerts + PRs.
4. **Outdated dependencies** → Dependabot version updates.
5. **Secrets ka galat jagah rehna** → secure stores (User Secrets, GitHub Actions secrets, Azure Key Vault).

## 4. Simple Hinglish explanation

Ghar ki **chabi** (secret) ko darwaze pe chipka ke rakhna = code mein password likhna. Do suraksha layers:

- **Push protection** = darwaze ka sensor: chabi bahar le jaate hi alarm aur darwaza band ("ye commit secret jaisa dikh raha hai, push blocked").
- **Secret scanning** = CCTV: pehle se bahar pade chabiyon ki recording — alert, ab tala (secret) badlo.

**Golden rule:** secret leak hua to **pehle rotate/revoke**, cleanup baad mein. Git history aur forks/clones mein secret reh chuka hai.

**Supply chain** = aapke ghar ka saman doosri companies ka bana hai (NuGet packages). Agar kisi saman ki company recall nikaale (vulnerability advisory), Dependabot aapko batata hai aur naya version lagane ka PR bana deta hai.

**Secrets kahan rakhein (EMS):**

| Environment | Jagah |
| --- | --- |
| Local dev | .NET User Secrets (`dotnet user-secrets`) |
| GitHub Actions | Repository / environment secrets (`${{ secrets.NAME }}`) |
| Azure | Key Vault + managed identity (Azure module) |
| Docker local | `.env` (gitignored) + `.env.example` committed |

## 5. Normal-life example

```analogy
Ghar ki suraksha                              → GitHub security
Chabi darwaze pe chipkana                     → Secret code mein commit karna
Darwaze ka sensor jo bahar jaate hi roke      → Push protection
CCTV recording, baad mein alert               → Secret scanning alerts
Tala badalna                                  → Secret rotate / revoke
Saman ki company ka recall notice             → Dependabot alert (vulnerable package)
Recall ke baad naya part lagwana              → Dependabot security update PR
Locker mein chabi                             → Key Vault / GitHub secrets
```

Farak: chabi chori ho jaaye to aap dekh lete ho; leaked secret ka misuse chupke se hota hai — isliye rotation turant, "shayad kisi ne nahi dekha" maan ke nahi.

## 6. Software development example

**Scenario 1 — push protection:** developer ne `appsettings.json` mein galti se ek real Azure Storage account key daal di aur push kiya. Push protection supported pattern pehchaan ke push block karta hai, file/line batata hai. Developer:

1. Key code se hatao, User Secrets / Key Vault reference use karo.
2. Commit amend karo (ya rebase se wo commit theek karo) — push se pehle history mein secret na rahe.
3. Agar key kabhi bhi kahin share hui thi to rotate.

Bypass option (jaise "false positive", "used in tests") reason ke saath hota hai aur org settings ke hisaab se audit hota hai — real secret pe bypass kabhi nahi.

**Scenario 2 — Dependabot:** EMS `Ems.Api.csproj` mein ek package ka purana version jisme advisory hai. Security tab → Dependabot alert: package, vulnerable range, patched version, severity. Dependabot security updates on hain to PR: "Bump X from 1.2.0 to 1.2.5". CI chalega; tests green → review → merge.

`.github/dependabot.yml` (version updates):

```yaml
version: 2
updates:
  - package-ecosystem: "nuget"
    directory: "/"
    schedule:
      interval: "weekly"
    groups:
      microsoft:
        patterns: ["Microsoft.*"]
  - package-ecosystem: "npm"
    directory: "/web"
    schedule:
      interval: "weekly"
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
```

## 7. Architecture diagram

```mermaid
flowchart LR
    DEV["Developer push"] --> PP{"Push protection<br/>secret pattern?"}
    PP -- "Haan" --> BLK["Push blocked<br/>file + line + type"]
    PP -- "Nahi" --> REPO["GitHub repo"]
    REPO --> SS["Secret scanning<br/>(history)"] --> AL["Security tab alerts"]
    REPO --> DG["Dependency graph<br/>(csproj, package.json)"]
    ADV[("GitHub Advisory Database")] --> DA["Dependabot alerts"]
    DG --> DA
    DA --> PRS["Dependabot security update PR"]
    PRS --> CI["CI tests"] --> MRG["Review + merge"]
```

Push ke waqt push protection secrets rokta hai; jo repo mein pahunch gaya uspe secret scanning alert deta hai. Dependency graph aur advisory database milke Dependabot alerts banate hain, aur security update PR CI + review se merge hota hai.

## 8. Step-by-step working process

1. Repo → **Settings → Advanced Security** (ya "Code security") page kholo.
2. **Dependency graph** aur **Dependabot alerts** enable; **Dependabot security updates** enable.
3. Public repo: secret scanning aur push protection (free) enable/confirm; private repo: plan / Secret Protection add-on dekho.
4. `.github/dependabot.yml` PR ke through add.
5. Security tab pe alerts triage: severity, exploitability, fix available?
6. Dependabot PRs ko normal PR ki tarah review + CI.
7. Secret alert aaye: rotate → code fix → alert "revoked" mark karo.

## 9. Installation and configuration

Local layer (free, GitHub ke alawa) — secrets commit hone se pehle pakadna:

```powershell
dotnet user-secrets init --project src/Ems.Api
dotnet user-secrets set "ConnectionStrings:Ems" "<local value>" --project src/Ems.Api
```

Pre-commit secret scanners (open source, jaise gitleaks) local hook ya CI step ke roop mein — install aur licence unke project page se check karo.

GitHub Actions mein secret:

```yaml
- name: Use secret
  run: ./deploy.sh
  env:
    DB_CONNECTION: ${{ secrets.EMS_DB_CONNECTION }}
```

Secrets Settings → Secrets and variables → Actions mein. Logs mein GitHub secret values ko mask karta hai, lekin script se jaan-boojh ke print/encode mat karo.

## 10. Practical commands and code

```terminal
$ gh api repos/{owner}/{repo}/dependabot/alerts --jq ".[].security_advisory.summary"
$ dotnet list package --vulnerable
$ dotnet list package --outdated
$ npm audit --prefix web
```

```code-explain
dotnet list package --vulnerable
1. dotnet list package → project/solution ke NuGet packages list karo
2. --vulnerable        → sirf wo jinke versions pe known vulnerabilities (NuGet advisory data) hain
3. Fayda               → GitHub ke bina local / CI mein bhi check (aur --include-transitive se indirect packages)
```

`gh api` command ke liye repo pe alerts padhne ki permission chahiye; `{owner}/{repo}` placeholders `gh` current repo se bhar deta hai. Ye `gh`, `dotnet` aur `npm` commands is course mein yahan run karke verify nahi kiye gaye.

## 11. Expected output

`dotnet list package --vulnerable` jab koi vulnerable package na ho (kuch aisa):

```terminal
$ dotnet list package --vulnerable
The following sources were used:
   https://api.nuget.org/v3/index.json

The given project `Ems.Api` has no vulnerable packages given the current sources.
```

Vulnerable package hone pe table: Top-level Package, Requested, Resolved, Severity, Advisory URL.

Push protection block ka message (illustrative): `remote: error: GH013: Repository rule violations found` / "Push cannot contain secrets" — saath mein secret type, commit, file path aur line, aur bypass/unblock link.

Security tab: "Dependabot alerts (2) — High: 1, Moderate: 1", har alert mein patched version aur Dependabot PR link.

## 12. Common errors and solutions

```callout-mistake
Galti: Push protection block pe "bypass" dabake push
Kyun: Jaldi mein; "test key hai" maan liya.
Solution: Pehle confirm karo; real secret ho to commit se hatao (amend/rebase), rotate karo. Bypass sirf genuine false positive pe, reason ke saath.
```

```callout-mistake
Galti: Secret wala commit delete karke maan lena ki theek ho gaya
Kyun: Forks, clones, CI logs, caches mein reh sakta hai.
Solution: Rotate/revoke pehle; history rewrite (git filter-repo) ke baad bhi rotation zaroori.
```

```callout-mistake
Galti: Dependabot PRs ka dher, koi merge nahi
Kyun: Har package ka alag PR, review fatigue.
Solution: `groups` se related updates group karo, weekly schedule, CI pe bharosa, auto-merge sirf patch updates aur strong tests ke saath (team policy).
```

```callout-mistake
Galti: Private repo pe secret scanning "on" maan lena
Kyun: Private repos pe Secret Protection paid add-on hai.
Solution: Settings mein actual status dekho; budget na ho to local scanners + CI step + strict secret handling.
```

## 13. Industry-level usage

- Org-wide security configurations: saare repos pe Dependabot + (budget ke hisaab se) Secret Protection / Code Security.
- Secrets sirf vaults mein; pipelines OIDC (federated credentials) se cloud mein login — long-lived keys hi nahi (Azure module).
- SBOM (software bill of materials) generate karna — dependency graph se export.
- Vulnerability SLAs: Critical 7 din, High 30 din jaisi internal policies.
- Code scanning (CodeQL) — public repos pe free, private pe Code Security add-on; SonarQube module ke saath complementary.

## 14. Best practices

- Secrets kabhi code/config files mein nahi; `.env` gitignored, `.env.example` committed.
- Push protection on (public repos free); user-level push protection on rehne do.
- Leak = rotate first.
- Dependabot alerts + security updates on; version updates grouped.
- `dotnet list package --vulnerable` CI mein bhi.
- Least privilege tokens, expiry ke saath; GitHub Actions mein OIDC.

## 15. Beginner interview questions

### Q1. Secret scanning kya hai?
Repo mein committed secrets (keys/tokens) ke known patterns dhoondh ke alert dene wala GitHub feature.

### Q2. Push protection secret scanning se kaise alag hai?
Push protection push ke waqt hi secret wala push block karta hai (prevention); secret scanning pehle se repo mein pahunche secrets pe alert (detection).

### Q3. Dependabot alert kya hota hai?
Aapki dependency ke kisi version mein known vulnerability (advisory database se) hone ki suchna, patched version ke saath.

### Q4. Local development mein .NET secrets kahan rakhte hain?
User Secrets (`dotnet user-secrets`) — project folder ke bahar store, Git mein nahi jaata.

## 16. Advanced interview questions

### Q1. Public GitHub repo mein AWS/Azure key leak ho gayi — complete response?
Turant revoke/rotate; usage logs check (kya misuse hua); naya secret vault mein, code fix; history cleanup optional; secret scanning alert close as revoked; push protection/pre-commit enable; postmortem.

### Q2. Dependabot security updates aur version updates mein farak?
Security updates sirf vulnerable dependencies ke liye (alert-driven) fix PR; version updates `dependabot.yml` schedule ke hisaab se regular updates, vulnerability ho ya na ho.

### Q3. Transitive dependency vulnerable hai lekin direct package ka naya version nahi aaya — kya karoge?
Direct package ka update check; NuGet mein vulnerable transitive package ko top-level PackageReference/CPM se fixed version pe pin (transitive pinning); risk assess (code path use hota hai?); temporary mitigation aur tracking.

### Q4. CI/CD mein long-lived cloud secrets ki jagah kya better hai?
OIDC federation: GitHub Actions short-lived token se Azure/AWS mein trust ke through login (federated credential), koi stored secret nahi; environment protection rules ke saath.

## 17. Hands-on assignment

- [ ] EMS repo ke Settings → security page pe dekho kya on hai (plan ke hisaab se)
- [ ] Dependency graph, Dependabot alerts aur security updates enable karo
- [ ] `.github/dependabot.yml` (nuget, npm, github-actions; weekly; grouping) PR ke through add karo
- [ ] `dotnet list package --vulnerable --include-transitive` chalao aur result note karo
- [ ] Connection string ko User Secrets mein move karo; repo mein `git grep -n "Password="` se check karo kuch bacha to nahi
- [ ] Ek page ka "secret leak response runbook" likho (kaun, kya, kitni der mein)

## 18. Revision notes

- Secret scanning = detect; push protection = prevent (push block)
- Public repos: Secret Protection features free; private/internal: paid add-on
- Push protection for users: account level, default on
- Leak → rotate first, cleanup later
- Dependabot: alerts, security updates (PRs), version updates (`dependabot.yml`)
- Secrets: User Secrets (dev), Actions secrets (CI), Key Vault (Azure), OIDC for cloud login
- `dotnet list package --vulnerable`, `npm audit`
- Group Dependabot updates; CI + review se merge
