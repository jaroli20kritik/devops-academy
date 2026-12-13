---
slug: policy-as-code-and-secret-scanning
title: Policy as code aur secret scanning — Kyverno/OPA, Azure Policy, custom checkov rules, detect-secrets
module: advanced-devops
difficulty: intermediate
order: 2
estimatedMinutes: 60
prerequisites: [supply-chain-security-sbom-and-signing]
projectStep: null
officialDocs:
  - https://kyverno.io/docs/
  - https://www.openpolicyagent.org/docs/latest/
  - https://learn.microsoft.com/en-us/azure/governance/policy/concepts/policy-for-kubernetes
  - https://www.checkov.io/3.Custom%20Policies/YAML%20Custom%20Policies.html
  - https://github.com/Yelp/detect-secrets
  - https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning
lastVerified: 2026-12-13
---

## 1. What is it?

**Policy as code** = organization ke rules ("har Deployment pe team label", "privileged containers mana", "sirf ACR se images", "storage public nahi") ko **code** mein likhna, Git mein rakhna, aur **automatically enforce** karna — PR pe (shift-left) aur runtime pe (admission/cloud).

Layers:

- **CI/PR time** — checkov (built-in + custom policies), conftest (OPA/Rego), Kyverno CLI, tflint — manifests/Terraform merge se pehle check.
- **Kubernetes admission** — **Kyverno** (YAML policies; GitHub latest tag v1.20.0; CNCF graduated), **OPA Gatekeeper** (Rego), Kubernetes built-in **ValidatingAdmissionPolicy** (CEL) — non-compliant objects reject ya mutate.
- **Cloud** — **Azure Policy** (Deny/Audit/Modify/DeployIfNotExists; AKS add-on Gatekeeper-based) — subscription level guardrails.

**Secret scanning** = code/config/history mein leaked passwords, keys, tokens dhoondhna:

- Local/pre-commit: **detect-secrets** (Yelp), gitleaks, trufflehog.
- Platform: **GitHub secret scanning + push protection** (provider patterns; push pe hi block), Azure DevOps GitHub Advanced Security.

Is lesson ke real runs: checkov **custom YAML policy** (EMS rule) aur detect-secrets — jisne ek secret pakda aur **ek miss kiya**.

## 2. Why do we need it?

- "Wiki pe likha tha ki team label lagao" — koi padhta nahi; policy enforce karti hai.
- Ek developer ka galti se `privileged: true` production mein = cluster compromise risk.
- Leaked SQL password Git history mein = saalon tak exploitable (forks/clones mein bhi).
- Audit/compliance (ISO 27001, SOC 2, RBI guidelines) ke liye evidence: "policy enforced, violations ka record".

## 3. What problem does it solve?

1. **Consistency** — sab teams same rules, automatically.
2. **Prevention** — admission deny, push protection block.
3. **Fast feedback** — PR pe hi violation, production mein nahi.
4. **Governance at scale** — hazaron resources pe Azure Policy compliance reports.
5. **Secret hygiene** — leaks jaldi pakdo, rotate karo.

## 4. Simple Hinglish explanation

**Policy kahan lagayein — defence in depth:** same rule teen jagah: PR (fast feedback), admission (koi bypass na kare — `kubectl apply` direct bhi), audit (purane resources jo policy se pehle bane). PR check bypass ho sakta hai (direct push, manual apply); admission nahi.

**Enforce vs audit:** naye policy ko pehle **audit/warn** mode mein lagao (kya-kya tootega dekho), phir **enforce**. Seedha enforce = production deploys fail (aksar incident ke beech).

**Kyverno example (concept):**

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata: { name: require-team-label }
spec:
  validationFailureAction: Audit      # pehle Audit, phir Enforce
  rules:
    - name: check-team
      match: { any: [{ resources: { kinds: [Deployment] } }] }
      validate:
        message: "Deployment pe metadata.labels.team zaroori hai"
        pattern: { metadata: { labels: { team: "?*" } } }
```

**Checkov custom policy (EMS, real):** YAML policy jo har Deployment pe `app.kubernetes.io/part-of` aur `team` labels maange — CI mein Kyverno se pehle hi pakad le. Ek hi rule do engines mein likhna duplication hai; bade setups mein Kyverno CLI CI mein chala ke same policy file use karte hain.

**Secret scanning ki seemayein:** scanners patterns (known key formats — AWS/Azure/GitHub tokens) aur heuristics (high entropy, "password=" keywords) pe chalte hain. Generic connection string ke andar password aksar **miss** hota hai — real run mein yahi hua: Azure Storage account key pakdi gayi, SQL `Password=` wala connection string **nahi**. Isliye:

- Secrets ko code/config mein aane hi mat do (Key Vault, managed identity, user-secrets local dev mein).
- Multiple layers: pre-commit + GitHub push protection + periodic history scan.
- Leak hua to **rotate pehle**, history clean baad mein (rotation hi asli fix hai).

## 5. Normal-life example

```analogy
Society ke niyam notice board pe                  → wiki rules (koi enforce nahi)
Gate pe guard jo bina pass entry nahi dene deta   → admission controller (Kyverno/Gatekeeper)
Building plan approval office                     → PR-time policy checks (checkov/conftest)
Municipal inspection har saal                      → Azure Policy audit/compliance
Dhoop mein chaabi chhod di → kisi ne dekh li        → leaked secret
Chaabi badalna (lock change) — zaroori pehla kaam   → secret rotation
```

Farak: guard kabhi-kabhi jaan-pehchaan pe chhod deta hai; admission policy exceptions sirf explicit, reviewed `PolicyException` se.

## 6. Software development example

EMS checkov custom policy (`samples/ems-advanced/security/policies/ems_required_labels.yaml`):

```yaml
metadata:
  id: "CKV2_EMS_1"
  name: "Deployment must have app.kubernetes.io/part-of and team labels"
  category: "GENERAL_SECURITY"
  severity: "MEDIUM"
definition:
  and:
    - cond_type: attribute
      resource_types: [Deployment]
      attribute: metadata.labels.app.kubernetes.io/part-of
      operator: exists
    - cond_type: attribute
      resource_types: [Deployment]
      attribute: metadata.labels.team
      operator: exists
```

Galat config (`security/bad/appsettings.Production.json`) — SQL connection string mein password aur Storage account key — dono **demo values** hain, lekin real-jaise format mein.

.NET mein sahi tareeka: local dev `dotnet user-secrets set "ConnectionStrings:EmsDb" "..."`; Azure mein Key Vault reference / managed identity (`Authentication=Active Directory Default`) — password hi nahi.

Pre-commit hook (`.pre-commit-config.yaml`, concept):

```yaml
repos:
  - repo: https://github.com/Yelp/detect-secrets
    rev: v1.5.0
    hooks:
      - id: detect-secrets
        args: ["--baseline", ".secrets.baseline"]
```

## 7. Architecture diagram

Diagram policies aur secret scanning ke layers dikhata hai — developer laptop se Azure tak.

```mermaid
flowchart LR
    DEV["Developer"] -->|"pre-commit: detect-secrets"| COMMIT["Commit"]
    COMMIT -->|"push protection (GitHub)"| PR["Pull request"]
    PR --> CI["CI: checkov (built-in + CKV2_EMS_1), conftest/Kyverno CLI, tflint"]
    CI -->|"merge"| GITOPS["GitOps sync"]
    GITOPS --> ADM{"AKS admission: Kyverno / Gatekeeper / Azure Policy"}
    ADM -->|"allow"| RUN["Running workloads"]
    ADM -->|"deny"| REJ["Rejected + event"]
    AZP["Azure Policy (subscription): Deny / Audit / DeployIfNotExists"] --> AZ["Azure resources"]
    SCAN["Periodic history scan (trufflehog/gitleaks)"] --> COMMIT
```

## 8. Step-by-step working process

```visual-steps
1. Rules list karo (security baseline + org conventions) aur owners
2. CI: checkov built-in + custom policies; Terraform/K8s dono
3. Cluster: Kyverno/Gatekeeper policies Audit mode → violations report → fix → Enforce
4. Azure Policy initiatives (Kubernetes baseline, allowed locations, no public storage) assign
5. Secrets: pre-commit hook + GitHub push protection + Key Vault-first development
6. Exceptions: time-bound, reviewed, documented (PolicyException / exemption)
7. Leak response: rotate → revoke → history clean → postmortem
```

## 9. Installation and configuration

- **Kyverno**: Helm chart (`kyverno/kyverno`), CLI `kyverno apply` CI ke liye; free (Apache 2.0). Kyverno policies library ready-made.
- **OPA Gatekeeper / conftest**: free; Rego seekhna padta hai.
- **Azure Policy for AKS**: `az aks enable-addons --addons azure-policy` — built-in policies free (Azure Policy ka basic use free; kuch features Defender plans ke saath).
- **detect-secrets** (pip, free), **gitleaks** (free), **trufflehog** (open source + enterprise).
- **GitHub secret scanning + push protection**: public repos free; private repos ke liye GitHub Secret Protection (paid) — plan check karo.

## 10. Practical commands and code

Custom policy aur secret scan (real):

```bash
checkov -f security/bad/deployment-no-team.yaml --external-checks-dir security/policies --check CKV2_EMS_1 --framework kubernetes --compact --quiet
detect-secrets scan security/bad/appsettings.Production.json | python3 -c "import json,sys;r=json.load(sys.stdin)['results'];[print(f, s['type'], 'line', s['line_number']) for f,v in r.items() for s in v]"
# Cluster pe (Kyverno):
kubectl get policyreport -A
kyverno apply require-team-label.yaml --resource security/bad/deployment-no-team.yaml
```

## 11. Expected output

**Real runs** (checkov 3.4.14, detect-secrets 1.5.0):

```terminal
#! recorded: checkov custom policy + detect-secrets on samples/ems-advanced/security (academy workspace), 13 Dec 2026
$ detect-secrets scan security/bad/appsettings.Production.json | python3 -c "import json,sys;r=json.load(sys.stdin)['results'];[print(f, s['type'], 'line', s['line_number']) for f,v in r.items() for s in v]"
security/bad/appsettings.Production.json Secret Keyword line 6
$ checkov -f security/bad/deployment-no-team.yaml --external-checks-dir security/policies --check CKV2_EMS_1 --framework kubernetes --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks|FAILED for"; echo "exit=${PIPESTATUS[0]}"
Passed checks: 0, Failed checks: 1, Skipped checks: 0
Check: CKV2_EMS_1: "Deployment must have app.kubernetes.io/part-of and team labels"
	FAILED for resource: Deployment.ems-stg.payroll-worker
exit=1
```

Do sabak:

1. Custom policy CKV2_EMS_1 ne `payroll-worker` Deployment pakda (team label nahi) — org rule ab CI mein automatic.
2. detect-secrets ne **sirf line 6** (Storage `AccountKey`) pakdi. **Line 3 ka SQL connection string `Password=Pr0d!Passw0rd#2026` miss hua** — default plugins ne us generic string ko secret nahi maana. Scanner "safety net" hai, guarantee nahi — secrets ko files mein aane hi mat do.

Kyverno — **simulated** (cluster nahi tha):

```terminal
$ kubectl get policyreport -n ems-stg
NAME                                   KIND         NAME             PASS   FAIL   WARN   ERROR   SKIP   AGE
3d6c2a1e-4b9f-4f21-9c0d-7e8a5b2c1f00   Deployment   payroll-worker   0      1      0      0       0      2m
```

## 12. Common errors and solutions

```callout-mistake
Galti: Nayi policy seedha Enforce mode mein, Friday shaam
Kyun: Existing workloads ke naye ReplicaSets reject — rollout/scaling atak gaya.
Solution: Audit → report review → fixes → Enforce; staged rollout namespaces mein.
```

```callout-mistake
Galti: Secret leak pe sirf Git history rewrite kiya, password nahi badla
Kyun: Clones/forks/CI logs/caches mein purani value pehle hi pahunch chuki.
Solution: Turant rotate/revoke; phir history clean; access logs check.
```

```callout-mistake
Galti: "Scanner green hai to koi secret nahi"
Kyun: Generic formats (connection strings) miss ho sakte hain — real run.
Solution: Multiple tools + custom patterns + Key Vault-first design; push protection.
```

## 13. Industry-level usage

- Platform teams Kyverno/Gatekeeper policy libraries maintain karti hain; app teams PR pe feedback paati hain.
- Azure landing zones Azure Policy initiatives ke saath aate hain (CAF/ALZ).
- GitHub push protection ne leaked tokens drastically kam kiye (provider partnerships se auto-revocation bhi).
- Policy exceptions ticketing + expiry ke saath (compliance evidence).

## 14. Best practices

- Same rule PR + admission + audit.
- Audit pehle, enforce baad.
- Policies Git mein, tests ke saath (Kyverno CLI test, conftest unit tests).
- Secrets: Key Vault/managed identity first; user-secrets local; pre-commit + push protection.
- Leak = rotate first.
- Exceptions explicit, time-bound.

## 15. Beginner interview questions

### Q1. Policy as code kya hai?
Org/security rules ko code mein likh ke CI aur runtime pe automatically enforce karna.

### Q2. Kyverno kya karta hai?
Kubernetes admission controller jo YAML policies se resources validate/mutate/generate karta hai.

### Q3. Secret leak hone pe pehla kadam?
Secret rotate/revoke karna.

### Q4. GitHub push protection kya hai?
Push ke waqt known secret patterns detect karke push block karna.

## 16. Advanced interview questions

### Q1. PR checks hai to admission policies kyun?
PR bypass ho sakta hai (direct apply, emergency, doosra tool); admission har API request pe enforce karta hai — defence in depth.

### Q2. Kyverno vs Gatekeeper vs ValidatingAdmissionPolicy?
Kyverno: YAML-native, mutate/generate/verifyImages; Gatekeeper: Rego, powerful, Azure Policy ka base; VAP: built-in CEL, no extra controller, validation only — simple rules ke liye.

### Q3. Secret scanners false negatives kaise kam karoge?
Custom regex/plugins org formats ke liye, entropy tuning, multiple tools, baseline file review, aur secrets ko design se hatana (managed identity).

## 17. Hands-on assignment

- [ ] CKV2_EMS_1 jaisa ek aur custom policy likho: Deployment pe `resources.requests` zaroori.
- [ ] detect-secrets ke saath ek custom regex plugin ya gitleaks rule banao jo `Password=` connection strings pakde, aur bad file pe verify karo.
- [ ] kind pe Kyverno install karke require-team-label Audit → Enforce karo.
- [ ] Apni repo pe GitHub secret scanning + push protection enable karo (public repo free).

## 18. Revision notes

- Policy layers: CI (checkov/conftest/Kyverno CLI), admission (Kyverno v1.20.0 / Gatekeeper / VAP), cloud (Azure Policy).
- Audit → Enforce; exceptions time-bound.
- Real: custom CKV2_EMS_1 caught payroll-worker; detect-secrets caught storage key, **missed SQL password**.
- Secrets: Key Vault/managed identity first; pre-commit + push protection.
- Leak response: rotate first.
