---
slug: kubernetes-security-rbac-networkpolicy
title: Kubernetes security — RBAC, ServiceAccounts, Pod Security, NetworkPolicy aur policy scanning
module: kubernetes-helm
difficulty: advanced
order: 2
estimatedMinutes: 65
prerequisites: [gateway-api-and-ingress, docker-security]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/reference/access-authn-authz/rbac/
  - https://kubernetes.io/docs/concepts/security/pod-security-standards/
  - https://kubernetes.io/docs/concepts/services-networking/network-policies/
  - https://kubernetes.io/docs/concepts/security/service-accounts/
  - https://learn.microsoft.com/en-us/azure/aks/manage-azure-rbac
  - https://www.checkov.io/
lastVerified: 2026-12-12
---

## 1. What is it?

Kubernetes security ke chaar layers jo har DevOps engineer ko aane chahiye:

1. **Authentication + RBAC** — kaun (user, group, ServiceAccount) kya kar sakta hai (verbs) kis cheez pe (resources) kahan (namespace/cluster). Objects: **Role / ClusterRole** (permissions), **RoleBinding / ClusterRoleBinding** (kisko dena).
2. **ServiceAccounts** — pods ki identity. Har namespace mein `default` SA hota hai; apps ko apna SA do aur token auto-mount band rakho jab API access nahi chahiye.
3. **Pod Security** — container kya kar sakta hai: Pod Security Standards (privileged / baseline / restricted) jo **Pod Security Admission** enforce karta hai, aur pod/container `securityContext`.
4. **NetworkPolicy** — pod-to-pod firewall. By default Kubernetes mein **har pod har pod se baat kar sakta hai**; NetworkPolicy se allow-list banti hai. Enforcement CNI karta hai (AKS: Azure CNI Powered by Cilium, ya Azure Network Policy Manager / Calico).

Saath mein **policy scanning** (checkov, Trivy, kube-linter) CI mein aur **admission policies** (Azure Policy for AKS, Kyverno, Gatekeeper) cluster mein.

## 2. Why do we need it?

- EMS mein employees ka PII aur salary data — ek compromised pod se poore cluster mein lateral movement nahi hona chahiye.
- Developer ko staging mein debug access chahiye, lekin production Secrets padhne ka nahi.
- Container escape vulnerabilities privileged/root containers ke saath bahut zyada khatarnak hain.
- Default SA token har pod mein mount ho to attacker API server se baat kar sakta hai.
- Auditors poochte hain: "kaun production badal sakta hai? network segmentation kahan hai?"

## 3. What problem does it solve?

1. **Least privilege** — RBAC se sirf zaroori verbs/resources.
2. **Workload identity hygiene** — dedicated SA, token mount off.
3. **Container hardening** — non-root, no privilege escalation, dropped capabilities, seccomp, read-only FS.
4. **Network segmentation** — default deny + explicit allows.
5. **Shift-left + enforcement** — CI scanning aur admission control dono.

## 4. Simple Hinglish explanation

**RBAC example soch:** EMS developers group ko `ems-stg` mein pods dekhne, logs padhne, port-forward karne do — lekin Secrets nahi, delete nahi.

- Role mein `rules`: `apiGroups`, `resources`, `verbs` (`get`, `list`, `watch`, `create`, `update`, `patch`, `delete`).
- **Trap:** `list` permission secrets pe di to `kubectl get secrets -o yaml` poori values dikha deta hai — "sirf list" bhi read hi hai.
- **Trap 2:** `pods/exec` aur `pods/portforward` sub-resources hain — exec mila to container ke andar se env vars (secrets) padh sakta hai.
- AKS pe Entra ID integration: users Entra groups se, aur **Azure RBAC for Kubernetes** se built-in roles ("Azure Kubernetes Service RBAC Reader/Writer/Admin") Azure role assignments ki tarah. Ya Kubernetes-native RBAC with Entra group object IDs in bindings.

**`kubectl auth can-i`** — permissions test karne ka tool: `kubectl auth can-i get secrets -n ems-stg --as=dev@contoso.com`.

**Pod Security Standards:**

- **privileged** — kuch bhi (system components ke liye).
- **baseline** — known privilege escalations block (hostNetwork, privileged, hostPath...).
- **restricted** — baseline + non-root, drop ALL, seccomp, no escalation. **App namespaces ka target.**

PSA modes: `enforce` (reject), `audit` (audit log mein), `warn` (kubectl warning). Migration ke liye pehle `warn`/`audit` lagao, phir `enforce`.

**NetworkPolicy logic:** jaise hi koi policy kisi pod ko select karti hai (aur us direction ka `policyTypes` hai), us pod ke liye wo direction **default deny** ho jaati hai — sirf listed `from`/`to` allowed. Policies **additive** hain (union). `podSelector: {}` = namespace ke saare pods. Egress policies lagao to **DNS (UDP/TCP 53 to kube-dns)** allow karna mat bhoolna — warna sab kuch toot jaata hai.

**Checkov real findings** (section 11): jaan-boojh ke kharab Deployment pe 20 failed checks; EMS hardened base pe sirf 1 (aur 2 reason ke saath skipped).

## 5. Normal-life example

```analogy
Office ID card (tum kaun ho)                              → authentication (Entra ID)
"Accounts team sirf accounts floor ke cabinets khol sakti" → Role + RoleBinding
Courier boy ka visitor pass (sirf reception tak)           → ServiceAccount with minimal permissions
"Lab mein heavy machinery sirf trained staff"              → Pod Security restricted
Har floor ka access door, default band                    → NetworkPolicy default deny
Building inspector ki checklist                            → checkov / admission policies
```

Farak: office mein guard kabhi-kabhi jaan pehchaan pe andar jaane deta hai; Kubernetes policies har request pe bina exception enforce hoti hain — isliye galat policy bhi utni hi strictly sab tod deti hai.

## 6. Software development example

EMS developers ke liye read-only + debug Role (staging):

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: ems-developer
  namespace: ems-stg
rules:
  - apiGroups: ["", "apps", "autoscaling"]
    resources: ["pods", "pods/log", "services", "deployments", "replicasets", "horizontalpodautoscalers", "events", "configmaps"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["pods/portforward"]
    verbs: ["create"]
  # secrets aur pods/exec jaan-boojh ke NAHI
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: ems-developers
  namespace: ems-stg
subjects:
  - kind: Group
    name: "11111111-2222-3333-4444-555555555555"   # Entra group object ID (placeholder)
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: Role
  name: ems-developer
  apiGroup: rbac.authorization.k8s.io
```

EMS NetworkPolicies (`k8s/base/networkpolicy.yaml`) — namespace default-deny ingress, phir gateway proxies se 8080 allow. Production mein egress bhi lock karo, sirf DNS + Azure SQL + Key Vault:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: ems-api-egress
  namespace: ems-prod
spec:
  podSelector:
    matchLabels: { app.kubernetes.io/name: ems-api }
  policyTypes: ["Egress"]
  egress:
    - to:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: kube-system }
          podSelector:
            matchLabels: { k8s-app: kube-dns }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to:
        - ipBlock: { cidr: 10.20.3.0/24 }   # private endpoints subnet (SQL, Key Vault)
      ports: [{ protocol: TCP, port: 1433 }, { protocol: TCP, port: 443 }]
```

(Plain NetworkPolicy FQDN samajhti nahi — isliye private endpoints ka subnet; Cilium FQDN-based policies extended features mein deta hai.)

## 7. Architecture diagram

Diagram request ke security checkpoints dikhata hai — API server pe identity aur admission, aur data plane pe network policy.

```mermaid
flowchart TB
    DEV["Developer (Entra ID login)"] -->|"kubectl"| AUTHN["API server: authentication (Entra token)"]
    AUTHN --> AUTHZ["Authorization: RBAC / Azure RBAC"]
    AUTHZ --> ADM["Admission: Pod Security (restricted), Azure Policy / Kyverno"]
    ADM --> ETCD[("etcd")]
    CI["CI: checkov, semantic_check, kubernetes-validate"] -->|"PR gate"| DEV
    subgraph NS["ns ems-prod (NetworkPolicy default deny)"]
      GWP["Gateway proxy"] -->|"allow :8080"| API["ems-api pod (SA: ems-api, token off, non-root)"]
      X["Other pod"] -.-|"denied"| API
    end
    API -->|"egress allow: DNS, SQL PE :1433, KV PE :443"| PE["Private endpoints subnet"]
```

## 8. Step-by-step working process

```visual-steps
1. Cluster: Entra ID integration + local accounts disable (AKS `--disable-local-accounts`)
2. Groups: ems-developers (stg read/debug), ems-operators (prod limited), platform-admins
3. Roles/RoleBindings ya Azure RBAC role assignments per namespace; `kubectl auth can-i` se verify
4. Har app ka apna ServiceAccount, `automountServiceAccountToken: false` jab tak zaroorat na ho
5. Namespace PSA: pehle `warn`+`audit` restricted, violations fix, phir `enforce`
6. NetworkPolicy: default deny ingress (aur prod mein egress), phir explicit allows; DNS mat bhoolo
7. CI: checkov/Trivy findings fix ya documented skip; cluster: Azure Policy/Kyverno same rules enforce
8. Audit logs (AKS diagnostic settings → Log Analytics) — Secrets reads, exec, RBAC changes monitor
```

## 9. Installation and configuration

- **AKS Entra integration**: `az aks create ... --enable-aad --enable-azure-rbac --disable-local-accounts` (Microsoft Learn ke current flags confirm karo).
- **Network policy engine**: AKS create time pe `--network-dataplane cilium` (Azure CNI Powered by Cilium) ya `--network-policy azure/calico`. Engine na ho to NetworkPolicy objects ban jaate hain lekin **enforce nahi hote** — silent false sense of security. kind ka default CNI (kindnet) bhi NetworkPolicy enforce nahi karta — practice ke liye Calico/Cilium install karo.
- **Azure Policy for AKS** add-on — built-in initiatives (pod security baseline/restricted, allowed registries).
- **Kyverno / Gatekeeper** — free, open source admission policy engines.
- **Scanners**: checkov (pip, free), Trivy (`trivy config`), kube-linter — sab free.

## 10. Practical commands and code

Pehle do commands **real** hain (checkov). Baaki RBAC aur NetworkPolicy ko cluster pe test karne ke commands hain.

```bash
checkov -f bad-examples/bad-deployment-v1.yaml --framework kubernetes --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks" | head -12
checkov -d k8s/base --framework kubernetes --compact --quiet --soft-fail-on CKV_K8S_35 2>/dev/null | grep -E "Passed checks"
kubectl auth can-i get secrets -n ems-stg --as=dev@contoso.com --as-group=11111111-2222-3333-4444-555555555555
kubectl auth can-i create pods/portforward -n ems-stg --as=dev@contoso.com --as-group=11111111-2222-3333-4444-555555555555
kubectl run np-test --rm -it --image=busybox:1.37 --restart=Never -n ems-stg -- wget -qO- -T 3 http://ems-api/health/ready
```

## 11. Expected output

Checkov — **real runs**:

```terminal
#! recorded: checkov 3.4.14 on samples/ems-kubernetes (academy workspace), 12 Dec 2026
$ checkov -f bad-examples/bad-deployment-v1.yaml --framework kubernetes --compact --quiet 2>/dev/null | grep -E "^Check:|Passed checks" | head -12; echo "exit=${PIPESTATUS[0]}"
Passed checks: 69, Failed checks: 20, Skipped checks: 0
Check: CKV_K8S_12: "Memory requests should be set"
Check: CKV_K8S_9: "Readiness Probe Should be Configured"
Check: CKV_K8S_14: "Image Tag should be fixed - not latest or blank"
Check: CKV_K8S_10: "CPU requests should be set"
Check: CKV_K8S_11: "CPU limits should be set"
Check: CKV_K8S_43: "Image should use digest"
Check: CKV_K8S_37: "Minimize the admission of containers with capabilities assigned"
Check: CKV_K8S_28: "Minimize the admission of containers with the NET_RAW capability"
Check: CKV_K8S_16: "Container should not be privileged"
Check: CKV_K8S_23: "Minimize the admission of root containers"
Check: CKV_K8S_38: "Ensure that Service Account Tokens are only mounted where necessary"
exit=1
$ checkov -d k8s/base --framework kubernetes --compact --quiet --soft-fail-on CKV_K8S_35 2>/dev/null | grep -E "Passed checks"; echo "exit=${PIPESTATUS[0]}"
Passed checks: 91, Failed checks: 1, Skipped checks: 2
exit=0
```

20 → 1 findings: privileged, root, tokens, missing probes/requests, `:latest` sab EMS base mein fix hain. Bacha hua 1 (CKV_K8S_35) known gap hai jiske liye soft-fail **explicitly** lagaya — CI green hai lekin finding report mein dikhti rehti hai. 2 skipped (CPU limit, UID) annotations mein reason ke saath.

RBAC / NetworkPolicy — **simulated** (cluster nahi tha):

```terminal
$ kubectl auth can-i get secrets -n ems-stg --as=dev@contoso.com --as-group=11111111-2222-3333-4444-555555555555
no
$ kubectl auth can-i create pods/portforward -n ems-stg --as=dev@contoso.com --as-group=11111111-2222-3333-4444-555555555555
yes
$ kubectl run np-test --rm -it --image=busybox:1.37 --restart=Never -n ems-stg -- wget -qO- -T 3 http://ems-api/health/ready
wget: download timed out
pod "np-test" deleted
```

Timeout = NetworkPolicy kaam kar rahi hai (np-test pod gateway proxy nahi hai, isliye deny). Agar ye "Healthy" return kare to check karo ki cluster ka CNI NetworkPolicy enforce karta bhi hai ya nahi.

## 12. Common errors and solutions

```callout-mistake
Galti: NetworkPolicy apply ki, test mein sab traffic phir bhi allowed
Kyun: Cluster ka network plugin NetworkPolicy enforce nahi karta (kindnet, ya AKS bina network policy engine ke).
Solution: Cilium/Calico/Azure NPM wala cluster; AKS pe create time pe network policy option set karo.
```

```callout-mistake
Galti: Egress default-deny lagaya aur poori app toot gayi — "Name or service not known"
Kyun: DNS (kube-dns port 53) egress allow nahi kiya.
Solution: Har egress policy set mein DNS rule pehle add karo.
```

```callout-mistake
Error: "Error from server (Forbidden): pods "ems-api-..." is forbidden: User "dev@contoso.com" cannot create resource "pods/exec" in API group "" in the namespace "ems-stg""
Kyun: Role mein exec jaan-boojh ke nahi diya — RBAC sahi kaam kar raha hai.
Solution: Debugging ke liye logs/port-forward use karo; exec chahiye to just-in-time elevated role (time-bound) lo, permanent nahi.
```

## 13. Industry-level usage

- CIS Kubernetes Benchmark aur Microsoft cloud security benchmark ke controls — RBAC least privilege, PSA, network segmentation.
- Zero-trust: default deny network + service mesh mTLS + workload identity.
- Microsoft Defender for Containers runtime threat detection aur image vulnerability scanning (paid).
- Policy-as-code: same policies CI (checkov/Kyverno CLI) aur cluster (Kyverno/Gatekeeper/Azure Policy) mein — "jo PR mein fail, wo cluster bhi reject".

## 14. Best practices

- Entra ID + groups; local admin accounts disable; production write access sirf pipelines/GitOps.
- Secrets, `pods/exec`, `*` verbs ko RBAC mein bahut soch ke do.
- Dedicated SA, token mount off; ClusterRoleBinding to default SA kabhi nahi.
- PSA restricted enforce app namespaces mein.
- Default-deny NetworkPolicy (ingress + egress), DNS allow, verify enforcement.
- Scanner skips sirf documented reasons ke saath.

## 15. Beginner interview questions

### Q1. Role aur ClusterRole mein farak?
Role ek namespace ke andar permissions; ClusterRole cluster-wide resources ya sab namespaces ke liye reusable permissions.

### Q2. Kya by default pods ek doosre se baat kar sakte hain?
Haan; NetworkPolicy (aur enforcing CNI) ke bina har pod har pod tak pahunch sakta hai.

### Q3. `kubectl auth can-i` kis kaam aata hai?
Kisi user/SA ke paas specific action ki permission hai ya nahi, test karne ke liye.

### Q4. Pod Security Standards ke teen levels?
privileged, baseline, restricted.

## 16. Advanced interview questions

### Q1. Secrets pe `list` permission dena khatarnak kyun hai?
List response mein full objects (data samet) aate hain — `get` jaisa hi exposure; aur watch bhi values stream karta hai.

### Q2. NetworkPolicy ke saath Gateway ya monitoring kaise allow karoge?
Source pods ke labels (gateway proxy, Prometheus) + namespaceSelector se specific ports allow; labels cluster pe verify karke; Prometheus scraping ke liye metrics port alag allow.

### Q3. PSA ko existing cluster pe safely kaise roll out karoge?
Namespace pe `warn` aur `audit` restricted pehle; audit logs/warnings se violations list; manifests fix; `enforce-version` pin; phir enforce — ek namespace at a time.

## 17. Hands-on assignment

- [ ] EMS developer Role apply karo aur `kubectl auth can-i` se 5 actions test karo (secrets, exec, logs, port-forward, delete).
- [ ] Calico/Cilium wale kind cluster pe default-deny lagao aur np-test pod se block hona verify karo.
- [ ] Prod egress policy mein DNS rule hata ke dekho kya tootta hai, phir wapas lagao.
- [ ] `bad-deployment-v1.yaml` ko itna fix karo ki checkov findings 20 se 3 ya kam ho jaayein.

## 18. Revision notes

- RBAC: Role/ClusterRole + (Cluster)RoleBinding; secrets `list` = read; `pods/exec` sensitive.
- AKS: Entra ID + Azure RBAC, local accounts disable.
- Dedicated SA, token mount off.
- PSS: privileged/baseline/restricted; PSA warn → audit → enforce.
- NetworkPolicy additive allow-list; enforcing CNI zaroori; egress mein DNS allow.
- Checkov real: bad file 20 failed → EMS base 1 failed (known), 2 skipped with reasons.
