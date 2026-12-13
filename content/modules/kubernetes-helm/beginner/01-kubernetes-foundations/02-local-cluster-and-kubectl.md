---
slug: local-cluster-and-kubectl
title: Local cluster (kind / Docker Desktop) aur kubectl — contexts, namespaces, YAML workflow
module: kubernetes-helm
difficulty: beginner
order: 2
estimatedMinutes: 50
prerequisites: [what-is-kubernetes, install-docker-desktop-wsl2]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/tasks/tools/
  - https://kind.sigs.k8s.io/docs/user/quick-start/
  - https://docs.docker.com/desktop/features/kubernetes/
  - https://kubernetes.io/docs/reference/kubectl/quick-reference/
  - https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/
lastVerified: 2026-12-12
---

## 1. What is it?

Kubernetes seekhne ke liye tumhe ek **cluster** chahiye aur usse baat karne ke liye **kubectl** (bolte hain "kube-control" ya "kube-c-t-l"). Is lesson mein laptop pe free local cluster banayenge aur kubectl ka daily workflow seekhenge.

- **kubectl** — command-line client jo kube-apiserver ko REST calls bhejta hai. Wahi kubectl local cluster, AKS aur kisi bhi Kubernetes ke saath kaam karta hai.
- **kubeconfig** (`~/.kube/config`) — file jisme clusters ke address, tumhare credentials aur **contexts** stored hote hain.
- **Context** = cluster + user + default namespace ka combination. "Abhi kis cluster pe command jaayegi" — ye context decide karta hai.
- **Namespace** — ek cluster ke andar logical partition (jaise `ems-dev`, `ems-stg`). Names namespace ke andar unique hote hain; RBAC, quotas aur NetworkPolicies namespace pe lagti hain.

Local cluster ke do aasaan options jo Windows + WSL2 developer ke liye best hain: **Docker Desktop ka built-in Kubernetes** aur **kind** (Kubernetes IN Docker — har "node" ek Docker container hota hai).

## 2. Why do we need it?

- AKS cluster pe practice karna paisa aur time leta hai; galti se production context pe `kubectl delete` sabse bada darr hai.
- Local cluster pe tum manifests, Helm charts, probes, rolling updates sab bina cost ke try kar sakte ho.
- CI pipelines mein bhi kind use hota hai — PR pe ek throwaway cluster banao, chart install karo, test karo, delete.
- Contexts aur namespaces samjhe bina "galat cluster pe deploy" jaisi galtiyan hoti hain — jo real companies mein incidents banti hain.

## 3. What problem does it solve?

1. **Free practice environment** — laptop pe poora Kubernetes API.
2. **Safe experimentation** — tod do, `kind delete cluster` karo, naya bana lo (seconds/minutes).
3. **Multi-cluster switching** — ek kubectl se dev (local), stg (AKS) aur prod (AKS) — contexts se.
4. **Isolation** — namespaces se ek cluster mein kai apps/environments.
5. **Repeatable workflow** — `kubectl apply -f` YAML se, Git ke saath.

## 4. Simple Hinglish explanation

**kubectl ka grammar** bahut regular hai: `kubectl <verb> <resource> [name] [flags]`.

- Verbs: `get`, `describe`, `apply`, `delete`, `logs`, `exec`, `port-forward`, `rollout`, `explain`.
- Resources: `pods` (`po`), `deployments` (`deploy`), `services` (`svc`), `configmaps` (`cm`), `namespaces` (`ns`), `nodes` (`no`).
- Flags: `-n ems-dev` (namespace), `-o wide|yaml|json`, `-l app.kubernetes.io/name=ems-api` (label selector), `-w` (watch), `-A` (all namespaces).

**Imperative vs declarative:**

- Imperative: `kubectl create deployment ems-api --image=...` — jaldi hai, lekin history/review nahi.
- Declarative: YAML file + `kubectl apply -f file.yaml` — Git mein, PR review ke saath, dobara chalao to same result (idempotent). **Real kaam hamesha declarative.**

`kubectl apply` ek merge karta hai: jo fields tumne YAML mein diye wo set hote hain. Modern clusters pe `kubectl apply --server-side` (server-side apply) bhi hai jo field ownership track karta hai — Helm 4 bhi naye installs mein default server-side apply use karta hai.

**`kubectl explain`** tumhara offline documentation hai: `kubectl explain deployment.spec.strategy` batata hai field ka matlab aur type — internet search se zyada reliable kyunki tumhare cluster version ka hai.

**Contexts safety:** prompt mein current context dikhao (oh-my-posh / starship) ya `kubectx` / `kubens` tools use karo. Production context ko alag kubeconfig file mein rakhna bhi common practice hai.

## 5. Normal-life example

```analogy
TV remote                                       → kubectl
Remote mein saved TVs ki list (bedroom, hall)   → kubeconfig ke clusters
"Abhi hall wala TV, Hindi channels"            → context (cluster + user + namespace)
TV ke channels/folders                          → namespaces
Remote pe "OK" dabana (turant kaam)             → imperative command
Recording schedule likh ke rakhna               → declarative YAML + apply
```

Farak: galat TV pe channel badla to bas thodi pareshani; galat context pe `kubectl delete namespace` kiya to production data/pods jaa sakte hain — isliye context check ki aadat daalo.

## 6. Software development example

EMS team ka local setup — multi-node kind cluster config (`kind-ems.yaml`):

```yaml
# kind cluster: 1 control-plane + 2 workers (scheduling/topology practice ke liye)
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
name: ems
nodes:
  - role: control-plane
    extraPortMappings:
      - containerPort: 30080   # NodePort → laptop ke localhost:8080
        hostPort: 8080
  - role: worker
  - role: worker
```

Namespace + context default set karna, taaki har command pe `-n` na likhna pade:

```bash
kubectl create namespace ems-dev
kubectl config set-context --current --namespace=ems-dev
```

Visual Studio developer ke liye tip: VS Code ka **Kubernetes extension** (Microsoft) cluster explorer, logs aur YAML IntelliSense deta hai; Visual Studio 2026 mein container tooling Dockerfile tak hai, cluster kaam ke liye VS Code ya terminal zyada common hai.

## 7. Architecture diagram

```mermaid
flowchart LR
    U["Tum (kubectl)"] --> KC["~/.kube/config"]
    KC -->|"context: kind-ems"| L["kind cluster (Docker containers on laptop)"]
    KC -->|"context: aks-ems-stg"| S["AKS staging"]
    KC -->|"context: aks-ems-prod (alag file / restricted)"| P["AKS production"]
    subgraph L
      NS1["ns: ems-dev"]
      NS2["ns: kube-system"]
    end
```

Ek hi kubectl, kai clusters — context decide karta hai command kahan jaayegi.

## 8. Step-by-step working process

```visual-steps
1. Docker Desktop (WSL2 backend) chalu hai, ye confirm karo — Docker module ka setup
2. kubectl install karo (winget / Docker Desktop ke saath aata hai / Linux pe official package repo)
3. Cluster banao: Docker Desktop → Settings → Kubernetes → Enable, ya `kind create cluster --config kind-ems.yaml`
4. `kubectl config get-contexts` se context dekho, `kubectl config use-context kind-ems`
5. Namespace banao `ems-dev`, context ka default namespace set karo
6. Test: `kubectl run hello --image=nginx:1.29 --restart=Never` → `kubectl get pods` → `kubectl delete pod hello`
7. Ab YAML workflow: file likho → `kubectl apply -f` → `kubectl get/describe` → Git commit
8. Kaam khatam: `kind delete cluster --name ems` (resources free)
```

## 9. Installation and configuration

Official sources se install karo (versions badalte rehte hain, isliye docs dekh ke):

- **kubectl**: kubernetes.io/docs/tasks/tools — Windows pe `winget install -e --id Kubernetes.kubectl`, Ubuntu/WSL pe `pkgs.k8s.io` apt repo, macOS pe `brew install kubectl`. Docker Desktop bhi ek kubectl bundle karta hai.
- **kind**: kind.sigs.k8s.io quick start — Windows pe `winget install Kubernetes.kind`, Linux pe GitHub release binary ya `go install sigs.k8s.io/kind@latest`. kind ko Docker (ya Podman) chahiye.
- **Docker Desktop Kubernetes**: Settings → Kubernetes → Enable Kubernetes. Naye versions mein kubeadm ya kind-based multi-node cluster option bhi milta hai. Licensing: personal/small business free; badi companies ke liye Docker subscription — company policy check karo.
- **Shell completion**: `kubectl completion bash >> ~/.bashrc` (ya PowerShell ke liye `kubectl completion powershell`), aur `alias k=kubectl`.

Free vs paid: kubectl, kind, minikube, k3s — sab free open source. Docker Desktop commercial use mein license terms ke saath.

## 10. Practical commands and code

Daily kubectl workflow (kind ya Docker Desktop cluster pe):

```bash
kind create cluster --config kind-ems.yaml
kubectl config get-contexts
kubectl create namespace ems-dev
kubectl config set-context --current --namespace=ems-dev
kubectl explain deployment.spec.strategy.rollingUpdate
kubectl apply -f samples/ems-kubernetes/k8s/base/configmap.yaml --dry-run=server
kubectl get all
```

`--dry-run=server` API server pe validation + admission chalata hai lekin save nahi karta — CI aur cautious changes ke liye bahut kaam ka.

## 11. Expected output

Cluster is workspace mein available nahi tha — neeche ka output **simulated** hai (kind ke typical messages jaisa):

```terminal
$ kind create cluster --config kind-ems.yaml
Creating cluster "ems" ...
 ✓ Ensuring node image (kindest/node:v1.36.1) 🖼
 ✓ Preparing nodes 📦 📦 📦
 ✓ Writing configuration 📜
 ✓ Starting control-plane 🕹️
 ✓ Installing CNI 🔌
 ✓ Installing StorageClass 💾
 ✓ Joining worker nodes 🚜
Set kubectl context to "kind-ems"
$ kubectl config get-contexts
CURRENT   NAME             CLUSTER          AUTHINFO         NAMESPACE
*         kind-ems         kind-ems         kind-ems
          docker-desktop   docker-desktop   docker-desktop
$ kubectl create namespace ems-dev
namespace/ems-dev created
$ kubectl config set-context --current --namespace=ems-dev
Context "kind-ems" modified.
$ kubectl explain deployment.spec.strategy.rollingUpdate
GROUP:      apps
KIND:       Deployment
VERSION:    v1

FIELD: rollingUpdate <RollingUpdateDeployment>

DESCRIPTION:
    Rolling update config params. Present only if DeploymentStrategyType =
    RollingUpdate.

FIELDS:
  maxSurge	<IntOrString>
  maxUnavailable	<IntOrString>
$ kubectl get all
No resources found in ems-dev namespace.
```

## 12. Common errors and solutions

```callout-mistake
Error: "Unable to connect to the server: dial tcp 127.0.0.1:6443: connect: connection refused"
Kyun: Context us cluster ka hai jo band hai (Docker Desktop band, ya kind cluster delete ho chuka).
Solution: `kubectl config get-contexts` → sahi context `use-context` karo, ya cluster start karo.
```

```callout-mistake
Galti: Production context active hai aur test ke liye `kubectl delete -f .` chala diya
Kyun: Context check nahi kiya; default context wahi reh gaya jo kal use kiya tha.
Solution: Prompt mein context dikhao, prod ke liye alag kubeconfig (`KUBECONFIG=~/.kube/prod`), aur AKS pe RBAC se developers ko prod delete permission hi mat do.
```

```callout-mistake
Error: "Error from server (NotFound): deployments.apps "ems-api" not found"
Kyun: Object doosre namespace mein hai; kubectl default namespace mein dhoond raha hai.
Solution: `-n ems-stg` do ya `kubectl get deploy -A | grep ems-api` se dhoondo.
```

## 13. Industry-level usage

- Developers local mein kind/Docker Desktop/minikube; CI mein kind (GitHub Actions pe `helm/kind-action` jaise actions).
- Companies kubeconfig ko Entra ID (AKS) / SSO ke saath integrate karti hain — static admin certificates nahi baante jaate.
- `kubectl` ke saath `kubectx`/`kubens`, `k9s` (terminal UI), `stern` (multi-pod logs) common tools hain.
- Production mein haath se `kubectl apply` kam hota hai — GitOps (Argo CD/Flux) ya pipeline se. kubectl debugging aur read-only kaam ke liye.

## 14. Best practices

- Declarative YAML + Git; imperative sirf experiments ke liye.
- Context/namespace hamesha prompt mein dikhe; prod alag kubeconfig.
- `kubectl diff -f` aur `--dry-run=server` apply se pehle.
- `kubectl explain` use karo, random blog YAML copy-paste se pehle.
- Local cluster ka version production ke minor ke paas rakho (kind node image tag se).
- Kaam ke baad local cluster delete karo — laptop RAM bachao.

## 15. Beginner interview questions

### Q1. kubeconfig file mein kya hota hai?
Clusters (API server address + CA), users (credentials) aur contexts (cluster + user + namespace).

### Q2. Namespace kyun use karte hain?
Ek cluster mein resources ko logically alag karne ke liye — names, RBAC, quotas, policies namespace-scoped.

### Q3. `kubectl apply` aur `kubectl create` mein farak?
`create` imperative hai aur object pehle se ho to fail; `apply` declarative hai, create ya update dono karta hai.

### Q4. kind kya hai?
Kubernetes IN Docker — Docker containers ko nodes bana ke local/CI cluster.

## 16. Advanced interview questions

### Q1. Client-side apply vs server-side apply?
Client-side: kubectl last-applied annotation se 3-way merge karta hai. Server-side: API server field managers track karta hai, conflicts detect karta hai jab do tools same field badlein. Helm 4 naye releases ke liye server-side apply default karta hai.

### Q2. `--dry-run=client` vs `--dry-run=server`?
Client sirf local object print karta hai; server API server pe validation, defaulting aur admission webhooks chalata hai bina persist kiye — real errors pakadta hai.

### Q3. Production access safe kaise banaoge?
Entra ID integration, RBAC (read-only developers), just-in-time elevation, alag kubeconfig, audit logs, aur changes sirf GitOps/pipeline se.

## 17. Hands-on assignment

- [ ] kind ya Docker Desktop se local cluster banao aur `kubectl get nodes` chalao.
- [ ] `ems-dev` namespace banao, context ka default namespace set karo, aur `kubectl config view --minify` se confirm karo.
- [ ] `kubectl explain pod.spec.containers.resources` padho aur requests vs limits apne words mein likho.
- [ ] `samples/ems-kubernetes/k8s/base/configmap.yaml` ko `--dry-run=server` ke saath apply karo (namespace field dhyan do).

## 18. Revision notes

- kubectl = API client; kubeconfig mein clusters, users, contexts.
- Context = cluster + user + namespace; galat context = galat cluster pe command.
- Local options: Docker Desktop Kubernetes, kind, minikube, k3s (sab free; Docker Desktop commercial terms).
- Grammar: `kubectl <verb> <resource> -n <ns> -o <format> -l <selector>`.
- Declarative YAML + `apply`; `diff` aur `--dry-run=server` pehle.
- `kubectl explain` cluster-version-accurate documentation hai.
