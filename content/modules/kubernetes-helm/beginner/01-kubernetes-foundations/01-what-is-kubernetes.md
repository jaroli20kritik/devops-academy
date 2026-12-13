---
slug: what-is-kubernetes
title: Kubernetes kya hai — Docker Compose se aage, architecture aur versions
module: kubernetes-helm
difficulty: beginner
order: 1
estimatedMinutes: 45
prerequisites: [docker-compose-multi-container, azure-container-apps]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/overview/
  - https://kubernetes.io/docs/concepts/overview/components/
  - https://kubernetes.io/releases/
  - https://kubernetes.io/blog/2026/08/26/kubernetes-v1-37-release/
  - https://learn.microsoft.com/en-us/azure/aks/what-is-aks
lastVerified: 2026-12-12
---

## 1. What is it?

**Kubernetes** (short mein **K8s** — "K", phir 8 letters, phir "s") ek open-source **container orchestrator** hai. Matlab: tum batate ho "EMS API ke 3 containers hamesha chalne chahiye, har ek ko 250m CPU aur 256Mi memory chahiye, aur port 80 pe ek stable address chahiye" — aur Kubernetes ye kaam **lagataar** karta rehta hai: containers ko machines (nodes) pe place karna, crash hone pe restart karna, node marne pe doosre node pe chalana, naya version aane pe dheere-dheere replace karna.

Docker module mein tumne ek machine pe `docker compose up` se EMS API + SQL Server chalaya tha. Azure module mein Container Apps ne ye kaam managed tareeke se kiya (andar se Container Apps bhi Kubernetes pe hi bana hai). Is module mein hum seedha Kubernetes seekhenge — wahi platform jo AKS (Azure), EKS (AWS), GKE (Google) aur on-prem OpenShift / Rancher ke neeche chalta hai.

Kubernetes ko Google ke internal system "Borg" ke experience se banaya gaya, 2014 mein open-source hua, aur ab CNCF (Cloud Native Computing Foundation) ke paas hai. Har saal lagbhag 3 minor releases aate hain. Dec 2026 tak latest minor **v1.37** hai (26 Aug 2026 release, codename "Garhwal"), aur v1.36 April 2026 mein aaya tha. Har minor ko lagbhag 14 mahine community patch support milta hai — jaise 1.35 ka end-of-life 28 Feb 2027 hai (kubernetes.io/releases).

## 2. Why do we need it?

Socho EMS production mein hai aur ye sab sawal aate hain:

- Ek server pe `docker compose` chal raha hai — **server down** hua to EMS down. Kaun doosri machine pe containers chalayega?
- Salary processing ke din traffic 5 guna — **kaun naye containers start karega** aur load baantega?
- Naya version deploy karna hai **bina downtime** ke — purane containers tabhi band hon jab naye healthy ho jaayein.
- Container memory leak se mar gaya raat 3 baje — **kaun restart karega**?
- 20 microservices, 3 environments — har ek ke liye alag scripts likhna maintain nahi hota.

Docker Compose ek machine ke liye bana hai. Kubernetes **machines ke cluster** ko ek bade computer ki tarah treat karta hai aur ye sab kaam automatic karta hai.

## 3. What problem does it solve?

1. **Scheduling** — kaunsa container kis node pe chalega, CPU/memory requests ke hisaab se scheduler decide karta hai.
2. **Self-healing** — container crash → restart; node fail → pods doosre node pe; health check fail → traffic band.
3. **Scaling** — `replicas: 3` se 10 karo ek line mein, ya HorizontalPodAutoscaler CPU dekh ke khud kare.
4. **Service discovery aur load balancing** — pods aate-jaate hain (IP badalti hai), lekin **Service** ka naam aur IP stable rehta hai.
5. **Rolling updates aur rollback** — nayi image dheere-dheere, problem ho to `kubectl rollout undo`.
6. **Declarative config** — YAML mein "desired state" likho, Git mein rakho, review karo; cluster usko sach banata hai.

## 4. Simple Hinglish explanation

Kubernetes ka sabse important idea hai **desired state vs current state** aur **control loop**.

Tum YAML mein likhte ho: "mujhe ems-api ke 3 pods chahiye" (desired state). Kubernetes ke controllers har waqt dekhte rehte hain: abhi kitne chal rahe hain (current state)? Agar 2 hain to ek aur banao. Agar 4 hain to ek hatao. Ye loop kabhi rukta nahi — isko **reconciliation** kehte hain. Isliye Kubernetes mein tum "commands" kam aur "desired state" zyada likhte ho.

Cluster ke do hisse hote hain:

**Control plane** (cluster ka dimaag):

- **kube-apiserver** — sab kuch isi se baat karta hai (kubectl, controllers, kubelet). REST API.
- **etcd** — key-value database jahan saari desired state stored hai.
- **kube-scheduler** — naye pod ke liye node choose karta hai.
- **kube-controller-manager** — Deployment, ReplicaSet, Node jaise controllers chalata hai.
- **cloud-controller-manager** — cloud ke saath kaam (Azure load balancer, disks).

**Worker nodes** (jahan tumhare containers chalte hain):

- **kubelet** — har node pe agent; API server se pods ki list leta hai aur container runtime ko bolta hai chalao.
- **container runtime** — containerd (Docker image hi chalti hai, kyunki images OCI standard hain).
- **kube-proxy** (ya CNI ka eBPF replacement) — Service ka traffic sahi pods tak.

AKS jaisi managed service mein control plane Azure chalata hai (tumhe dikhta bhi nahi), tum sirf nodes (VMs) ka paisa dete ho — Free tier mein control plane ka koi charge nahi.

## 5. Normal-life example

```analogy
Restaurant manager jo sirf "aaj 3 cook chahiye" bolta hai     → Tumhari YAML (desired state)
Manager ka register (kaun kahan duty pe)                      → etcd
Front desk jahan har request aati hai                         → kube-apiserver
Shift supervisor jo naye cook ko kitchen assign karta hai     → kube-scheduler
Supervisor jo har ghante ginta hai "3 cook hain ya nahi"      → controller (reconciliation loop)
Har kitchen ka head jo cook ko kaam pe lagata hai              → kubelet
Cook                                                           → container (pod ke andar)
Restaurant ka fixed phone number (cook badle, number same)     → Service
```

Farak: asli restaurant mein cook bimaar ho to manager ko phone aata hai; Kubernetes mein controller khud hi naya pod bana deta hai — koi phone nahi.

## 6. Software development example

Docker Compose (EMS, Docker module se) aur uska Kubernetes equivalent:

```yaml
# docker-compose.yml (ek machine)
services:
  api:
    image: emsacr.azurecr.io/ems-api:1.4.0
    ports: ["8080:8080"]
    deploy:
      replicas: 2
```

```yaml
# Kubernetes (cluster) — do objects: Deployment + Service
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ems-api
spec:
  replicas: 2
  selector:
    matchLabels: { app.kubernetes.io/name: ems-api }
  template:
    metadata:
      labels: { app.kubernetes.io/name: ems-api }
    spec:
      containers:
        - name: api
          image: emsacr.azurecr.io/ems-api:1.4.0
          ports: [{ containerPort: 8080 }]
---
apiVersion: v1
kind: Service
metadata:
  name: ems-api
spec:
  selector: { app.kubernetes.io/name: ems-api }
  ports: [{ port: 80, targetPort: 8080 }]
```

Kubernetes YAML lamba hai, lekin isme self-healing, multi-node scheduling, rolling update aur stable DNS (`ems-api`) sab free mein aata hai. Poora production-grade version `samples/ems-kubernetes/k8s/base/` mein hai.

## 7. Architecture diagram

```mermaid
flowchart TB
    Dev["Developer / CI (kubectl, Helm)"] -->|"HTTPS REST"| API
    subgraph CP["Control plane (AKS mein Azure-managed)"]
        API["kube-apiserver"] --> ETCD[("etcd: desired state")]
        SCH["kube-scheduler"] --> API
        CM["controller-manager (Deployment, ReplicaSet, Node controllers)"] --> API
        CCM["cloud-controller-manager (Azure LB, disks)"] --> API
    end
    subgraph N1["Worker node 1 (VM)"]
        K1["kubelet"] --> R1["containerd"] --> P1["Pod: ems-api"]
        KP1["kube-proxy / CNI"]
    end
    subgraph N2["Worker node 2 (VM)"]
        K2["kubelet"] --> R2["containerd"] --> P2["Pod: ems-api"]
        KP2["kube-proxy / CNI"]
    end
    API --> K1
    API --> K2
```

Har cheez API server ke through jaati hai — kubelet bhi seedha etcd ko nahi chhoota.

## 8. Step-by-step working process

`kubectl apply -f deployment.yaml` ke baad kya hota hai:

```visual-steps
1. kubectl YAML ko API server ko bhejta hai (authentication + RBAC authorization + admission checks)
2. API server Deployment object ko etcd mein save karta hai
3. Deployment controller dekhta hai: ReplicaSet nahi hai → ReplicaSet banata hai
4. ReplicaSet controller dekhta hai: 0 pods hain, 2 chahiye → 2 Pod objects banata hai (node abhi khaali)
5. Scheduler un pods ke liye nodes choose karta hai (requests, taints, affinity dekh ke) aur pod pe nodeName likhta hai
6. Us node ka kubelet dekhta hai "mere liye naya pod" → containerd image pull karke container start karta hai
7. Readiness probe pass → pod Service ke endpoints mein add → traffic aane lagta hai
8. Ab loop chalta rehta hai: pod mara → ReplicaSet naya banata hai
```

## 9. Installation and configuration

Is lesson mein kuch install nahi karna — agla lesson local cluster aur `kubectl` setup karta hai. Abhi bas ye samjho ki options kya hain:

| Option | Kahan | Cost | Kab use |
| --- | --- | --- | --- |
| **Docker Desktop Kubernetes** | Windows/Mac laptop | Free personal use; badi companies (250+ employees ya $10M+ revenue) ke liye paid subscription (Docker ki terms) | Sabse aasaan local start |
| **kind** (Kubernetes in Docker) | Laptop / CI | Free, open source | CI tests, multi-node practice |
| **minikube** | Laptop | Free, open source | Addons (ingress, metrics-server) ke saath learning |
| **k3s** | Chhota VM / Raspberry Pi | Free, open source | Lightweight cluster |
| **AKS** | Azure | Control plane Free tier mein free; nodes (VMs) ka paisa; Standard tier $0.10/cluster/hour (uptime SLA) | Real staging / production |

Version rule yaad rakho: `kubectl` cluster se **±1 minor** version tak supported hai (version skew policy). 1.36 cluster ke liye kubectl 1.35–1.37 theek.

## 10. Practical commands and code

Cluster ka basic jaayza lene ke commands (agle lesson ke cluster pe chalaoge):

```bash
kubectl version                 # client + server version
kubectl cluster-info            # API server ka address
kubectl get nodes -o wide       # worker nodes, unka OS, runtime, IP
kubectl get pods -n kube-system # cluster ke apne system pods
kubectl api-resources | head    # cluster kaun-kaun se object types jaanta hai
```

## 11. Expected output

Is workspace mein koi cluster nahi tha, isliye neeche ka output **simulated** hai — ek kind cluster jaisa dikhta hai (versions tumhare setup pe alag honge):

```terminal
$ kubectl version
Client Version: v1.36.2
Kustomize Version: v5.7.1
Server Version: v1.36.1
$ kubectl get nodes -o wide
NAME                STATUS   ROLES           AGE   VERSION   INTERNAL-IP   OS-IMAGE                         CONTAINER-RUNTIME
ems-control-plane   Ready    control-plane   12m   v1.36.1   172.18.0.2    Debian GNU/Linux 12 (bookworm)   containerd://2.1.4
$ kubectl get pods -n kube-system
NAME                                        READY   STATUS    RESTARTS   AGE
coredns-7c65d6cfc9-4xk2p                    1/1     Running   0          12m
coredns-7c65d6cfc9-9rbvl                    1/1     Running   0          12m
etcd-ems-control-plane                      1/1     Running   0          12m
kube-apiserver-ems-control-plane            1/1     Running   0          12m
kube-controller-manager-ems-control-plane   1/1     Running   0          12m
kube-proxy-wq7zj                            1/1     Running   0          12m
kube-scheduler-ems-control-plane            1/1     Running   0          12m
```

Dhyan do: local cluster mein control plane components bhi pods ki tarah dikhte hain. AKS mein `kube-system` mein etcd / apiserver pods **nahi dikhenge** — wo Azure ke managed control plane mein hain.

## 12. Common errors and solutions

```callout-mistake
Error: "The connection to the server localhost:8080 was refused - did you specify the right host or port?"
Kyun: kubectl ko kubeconfig (~/.kube/config) nahi mila, ya cluster chal hi nahi raha.
Solution: Cluster start karo (Docker Desktop → Enable Kubernetes / `kind create cluster`), phir `kubectl config current-context` check karo.
```

```callout-mistake
Galti: "Kubernetes = Docker ka replacement" samajhna
Kyun: Kubernetes containers ko orchestrate karta hai; image banana abhi bhi Dockerfile + docker/buildx ka kaam hai.
Solution: Flow yaad rakho — Dockerfile → image → registry (ACR) → Kubernetes us image ko chalata hai.
```

```callout-mistake
Galti: Har chhote app ke liye Kubernetes cluster khada karna
Kyun: Cluster upgrades, networking, security ka operational bojh bada hai.
Solution: Ek-do services hain to Azure Container Apps / App Service kaafi; Kubernetes tab jab bahut services, custom networking ya portability chahiye.
```

## 13. Industry-level usage

- Badi companies ke zyada tar naye containerized workloads Kubernetes (AKS / EKS / GKE / OpenShift) pe chalte hain.
- Platform teams ek shared cluster banati hain; app teams (jaise EMS team) apne namespace mein deploy karti hain.
- Deployments GitOps tools (Argo CD, Flux) se hote hain — Git mein YAML/Helm, tool cluster ko sync karta hai (Advanced DevOps module).
- .NET apps Kubernetes pe common hain: Linux containers, health checks, OpenTelemetry metrics.
- Upgrade discipline: har ~4 mahine naya minor; AKS bhi version support window follow karta hai — clusters ko peeche chhodna security risk.

## 14. Best practices

- Pehle "kya mujhe Kubernetes chahiye?" — Container Apps / App Service compare karo.
- Sab kuch YAML/Helm mein, Git mein; `kubectl edit` se production mein haath se changes mat karo.
- Managed control plane (AKS) lo, khud etcd mat chalao jab tak zaroorat na ho.
- Cluster aur kubectl versions supported window mein rakho.
- Ek namespace per app/environment, labels consistent (`app.kubernetes.io/*`).
- Observability (logs, metrics) shuru se — Prometheus + Grafana module isi pe build karega.

## 15. Beginner interview questions

### Q1. Kubernetes kya hai?
Open-source container orchestrator jo containers ko nodes ke cluster pe schedule, scale, heal aur update karta hai.

### Q2. Control plane ke main components?
kube-apiserver, etcd, kube-scheduler, kube-controller-manager (aur cloud mein cloud-controller-manager).

### Q3. kubelet kya karta hai?
Har worker node pe agent jo assigned pods ke containers container runtime se chalata aur unki health report karta hai.

### Q4. Desired state ka matlab?
YAML mein likhi hui chahat (jaise 3 replicas); controllers current state ko usse match karte rehte hain.

## 16. Advanced interview questions

### Q1. Reconciliation loop ko detail mein samjhao.
Har controller API server ko watch karta hai, desired spec aur observed status compare karta hai, aur farak mitane ke actions leta hai (create/delete/update). Ye level-triggered hai — event miss bhi ho jaaye to agle loop mein state theek ho jaati hai.

### Q2. etcd itna critical kyun hai aur managed service mein kya farak padta hai?
Saari cluster state etcd mein hai; etcd gaya to cluster ki memory gayi. Self-managed mein backups, quorum (3/5 members), disk latency tumhari zimmedaari; AKS mein Azure manage karta hai.

### Q3. Kubernetes vs Azure Container Apps — kab kya?
Container Apps: kam ops, serverless scale-to-zero, simple ingress, Dapr/KEDA built-in. Kubernetes: full API control, custom controllers/operators, complex networking, multi-cloud portability — lekin cluster operations ka bojh.

### Q4. Version skew policy kya hai?
kubectl API server se ek minor upar/neeche tak supported; kubelet API server se purana ho sakta hai (kuch minors tak) lekin naya nahi. Upgrades isliye pehle control plane, phir nodes.

## 17. Hands-on assignment

- [ ] Apni words mein control plane ke 5 components aur unka kaam ek page pe likho.
- [ ] `samples/ems-kubernetes/k8s/base/deployment.yaml` kholo aur `replicas`, `selector`, `template`, `containers` ko pehchano.
- [ ] Apne Docker Compose file ki har service ke liye socho: Kubernetes mein ye Deployment banegi ya StatefulSet? (Hint: SQL Server = state.)
- [ ] kubernetes.io/releases pe check karo abhi kaun se minors supported hain aur unka EOL kab hai.

## 18. Revision notes

- Kubernetes = container orchestrator: scheduling, self-healing, scaling, service discovery, rolling updates.
- Desired state YAML mein; controllers reconciliation loop se current state ko match karte hain.
- Control plane: apiserver, etcd, scheduler, controller-manager; nodes: kubelet, containerd, kube-proxy/CNI.
- Latest minor (Dec 2026) v1.37; har minor ~14 mahine supported; kubectl ±1 minor.
- AKS mein control plane Azure ka (Free tier free), nodes ka paisa tumhara.
- Kubernetes tab lo jab zaroorat ho — chhote apps ke liye Container Apps kaafi.
