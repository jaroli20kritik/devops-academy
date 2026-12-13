# EMS on Kubernetes + Helm (EMS project steps 13–14)

Kubernetes aur Helm module ke lessons in files pe based hain.

| Path | Kya hai |
| --- | --- |
| `k8s/base/` | Plain manifests: Namespace (Pod Security `restricted`), ServiceAccount (Workload Identity), ConfigMap, Deployment (probes, requests, securityContext), Service, HPA, PDB, NetworkPolicy, kustomization |
| `k8s/gateway/` | Gateway API `Gateway` + `HTTPRoute` (AKS app routing `approuting-istio` GatewayClass) |
| `k8s/keyvault/` | Kustomize overlay: base + Key Vault `SecretProviderClass` + Deployment patch (secret env → CSI files; CKV_K8S_35 fix) |
| `infra/` | `aks.bicep` (Free tier, Entra + Azure RBAC, OIDC + workload identity, CNI Overlay + Cilium, KV CSI add-on, AcrPull) aur `workload-identity.bicep` (UAMI + federated credential) |
| `k8s/dev-sql/` | SQL Server Developer edition StatefulSet — **sirf dev/learning** |
| `helm/ems/` | Helm chart (`apiVersion: v2`): values, `values.schema.json`, stg/prod overlays, helpers, hook-based `helm test` |
| `bad-examples/` | Jaan-boojhkar galat files (lessons ke mistakes section) |
| `scripts/` | `rollout_math.py`, `node_fit.py`, `check_values.py`, `semantic_check.py` |
| `.github/workflows/k8s-validate.yml` | PR pe yamllint + schema + semantic + helm lint/template + checkov |

## Kya actually test hua (academy workspace, 2026-12-12)

- `kubernetes-validate 1.37.0` (`-k 1.36.0 --strict`) — sab base + dev-sql manifests pass.
- `yamllint 1.38.0` (repo `.yamllint`) — 0 issues.
- `python3 scripts/semantic_check.py` — good manifests 0 problems; bad examples 9 problems.
- `checkov 3.4.14` — `k8s/base`: 91 passed, 1 failed (`CKV_K8S_35`, secrets as env vars — known gap), 2 skipped with reasons.
- `check_values.py` — stg/prod overlays valid; `values-bad.yaml` 4 errors.
- `actionlint 1.7.12` — workflow clean.
- `Bicep CLI 0.49.2` — `aks.bicep` pehle `2024-09-01` API pe `use-recent-api-versions` warning (exit 0), `2026-08-01` pe update ke baad dono files lint clean; `bicep build` se ARM properties verify.

## Kya test NAHI hua

- **Koi Kubernetes cluster nahi tha** (k3s/kind/AKS). Lessons ke saare `kubectl` outputs **SIMULATED** hain.
- **Helm binary install nahi ho saka** (download hosts blocked). `helm lint`, `helm template`, `helm install` yahan **nahi chale** — chart pehli baar aapke machine pe ya CI mein lint hoga. Pehle `helm lint helm/ems --strict` chalao aur jo bhi error aaye, batao.
- Gateway API CRDs ka schema offline validator ke paas nahi hai (WARN aata hai, exit 0).
- `k8s/keyvault/` overlay (`kubectl kustomize`) render nahi kiya gaya (kubectl nahi tha) aur SecretProviderClass CRD validate nahi hua.
- Bicep files ka `what-if`/deploy nahi hua (Azure subscription nahi).
- Image digest `sha256:000…` placeholder hai — CI se real digest inject karo.

## Local try (aapke machine pe)

```bash
helm lint helm/ems --strict -f helm/ems/values-stg.yaml
helm template ems helm/ems -n ems-stg -f helm/ems/values-stg.yaml > /tmp/stg.yaml
kind create cluster --name ems        # ya Docker Desktop / minikube / AKS
kubectl apply -k k8s/base
```

Workflow ke actions tags pe pinned hain (zizmor `unpinned-uses` flag karta hai); production ke liye commit SHA pin karo (GitHub Actions module ka `hardened/` pattern dekho).
