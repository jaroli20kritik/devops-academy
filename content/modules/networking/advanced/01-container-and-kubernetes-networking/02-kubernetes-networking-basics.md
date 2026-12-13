---
slug: kubernetes-networking-basics
title: Kubernetes networking basics — Pods, Services, DNS, Ingress / Gateway API
module: networking
difficulty: advanced
order: 2
estimatedMinutes: 50
prerequisites: [docker-networking-under-the-hood, load-balancers-and-reverse-proxies]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/services-networking/
  - https://kubernetes.io/docs/concepts/services-networking/service/
  - https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
  - https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
lastVerified: 2026-12-11
---

## 1. What is it?

Kubernetes ka networking model chaar simple rules pe hai:

1. Har **Pod** ka apna IP (pod ke andar ke containers ek network namespace share karte hain — `localhost` pe ek doosre se baat).
2. Saare pods saare pods se **bina NAT** baat kar sakte hain (cluster ke andar) — **CNI plugin** (Azure CNI, Calico, Cilium...) ye implement karta hai.
3. Pods aate-jaate hain (IPs badalte hain), isliye **Service** ek stable virtual IP + DNS naam deta hai aur traffic healthy pods mein baant-ta hai (L4).
4. Cluster ke bahar se HTTP traffic **Ingress** ya **Gateway API** (L7) se aata hai.

**Service types:**

| Type | Kya deta hai |
| --- | --- |
| `ClusterIP` (default) | Sirf cluster ke andar ka virtual IP + DNS naam |
| `NodePort` | Har node ke ek port (default range 30000–32767) pe expose |
| `LoadBalancer` | Cloud load balancer (Azure LB) ka external/internal IP |
| `ExternalName` | DNS CNAME kisi bahar ke naam pe |

**DNS (CoreDNS):** `<service>.<namespace>.svc.cluster.local` — jaise `ems-api.ems.svc.cluster.local`. Same namespace mein sirf `ems-api` kaafi.

**NetworkPolicy** — pod-level firewall (labels se), CNI support kare tab enforce hota hai.

**Ingress / Gateway API (Dec 2026 status):** Ingress API abhi bhi supported hai lekin feature-frozen; community **ingress-nginx controller March 2026 mein retire** ho chuka hai (aage security patches nahi). Kubernetes community naye setups ke liye **Gateway API** recommend karti hai (aur vendor-supported controllers).

Is workspace mein Kubernetes cluster nahi hai — is lesson ke `kubectl` outputs **simulated** hain; asli practice Kubernetes module (kind / AKS) mein hogi.

## 2. Why do we need it?

EMS ko AKS pe deploy karte waqt (Kubernetes module):

- API pods ko SQL tak pahunchna — Service naam se.
- React frontend aur API ek domain pe — Gateway API / Ingress path routing.
- Sirf API pods hi DB access karein — NetworkPolicy.
- Rolling updates mein traffic sirf ready pods pe — Service + readiness probes.
- Debug: "pod chal raha hai lekin Service se nahi milta" — selector/labels, ports, endpoints.

## 3. What problem does it solve?

1. **Pod IPs ephemeral** → Service stable naam/IP.
2. **Load balancing pods mein** → Service (kube-proxy / eBPF).
3. **External access** → LoadBalancer / Ingress / Gateway.
4. **Segmentation** → NetworkPolicy.
5. **Service discovery** → CoreDNS.

## 4. Simple Hinglish explanation

**Mall ka example:**

- Pod = ek dukaan ka counter jo kabhi bhi band/shift ho sakta hai (naya IP).
- Service = **"Customer Care" ka fixed board number** — counter kaunsa hai pata nahi, board number pe jao, mall khula counter de dega.
- Service ka **selector** = board kaunse counters ka hai (labels: `app: ems-api`). Galat label = board ke peeche koi counter nahi (**endpoints khaali**) → connection fail.
- CoreDNS = mall ki directory ("ems-api kahan hai?").
- Ingress / Gateway = mall ka main gate jahan guard URL dekh ke bhejta hai: `/api` → API counters, `/` → frontend.
- NetworkPolicy = "sirf API wale staff hi godown (DB) mein ja sakte".

**Ports ka confusion (common):**

| Field | Kahan | Matlab |
| --- | --- | --- |
| `containerPort` | Pod spec | App container mein kis port pe sun rahi (8080) |
| `targetPort` | Service | Pod ke kis port pe bhejna (8080 / naam) |
| `port` | Service | Service khud kis port pe (80) |
| `nodePort` | Service (NodePort) | Node ka port (30000–32767) |

## 5. Normal-life example

```analogy
Mall (normal life)                           → Kubernetes networking
Dukaan ka counter (band/shift hota rehta)    → Pod (ephemeral IP)
"Customer Care" fixed board number           → Service (ClusterIP + DNS)
Board kaunse counters ka                     → Selector + labels → Endpoints
Mall directory                               → CoreDNS
Main gate guard (URL dekh ke)                → Ingress / Gateway API (L7)
Mall ke bahar parking ka token gate          → LoadBalancer Service (cloud LB)
"Godown mein sirf staff"                     → NetworkPolicy
```

Farak: mall mein board kabhi galat counter pe nahi le jaata; Kubernetes Service labels pe chalti hai — ek label typo aur Service ke peeche zero pods.

## 6. Software development example

EMS ke manifests (Kubernetes module mein detail; yahan networking hissa):

```yaml
apiVersion: v1
kind: Service
metadata:
  name: ems-api
  namespace: ems
spec:
  type: ClusterIP
  selector:
    app: ems-api          # pods ke labels se match hona chahiye
  ports:
    - name: http
      port: 80            # service port
      targetPort: 8080    # container port (.NET 8+ default)
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: sql-allow-api-only
  namespace: ems
spec:
  podSelector:
    matchLabels: { app: ems-sql }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: ems-api }
      ports:
        - protocol: TCP
          port: 1433
```

Gateway API (route ka sketch — controller/GatewayClass cluster pe installed hona chahiye):

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ems
  namespace: ems
spec:
  parentRefs:
    - name: public-gateway
  hostnames: ["ems.example.com"]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /api } }]
      backendRefs: [{ name: ems-api, port: 80 }]
    - backendRefs: [{ name: ems-web, port: 80 }]
```

API connection string: `Server=ems-sql.ems.svc.cluster.local,1433;...` (ya Azure SQL private endpoint).

## 7. Architecture diagram

```mermaid
flowchart TB
    U["User"] -->|"HTTPS ems.example.com"| GW["Gateway / Ingress controller<br/>(L7, TLS)"]
    GW -->|"/api"| SVC["Service ems-api<br/>ClusterIP :80"]
    GW -->|"/"| WEB["Service ems-web"]
    SVC -->|"targetPort 8080"| P1["Pod ems-api-1<br/>10.244.1.12"]
    SVC --> P2["Pod ems-api-2<br/>10.244.2.7"]
    P1 -->|"ems-sql.ems.svc.cluster.local:1433<br/>(NetworkPolicy allow)"| SQL["Service ems-sql → Pod"]
    DNS["CoreDNS"] -. "naam → ClusterIP" .- P1
```

Users Gateway/Ingress (L7) tak aate hain; wahan se path ke hisaab se Services; Service labels se match karte pods pe load balance karti hai. Pods ek doosre ko CoreDNS naamon se dhoondhte hain; NetworkPolicy DB tak sirf API pods allow karti hai.

## 8. Step-by-step working process

"Service se app nahi milti" debug:

1. `kubectl get pods -l app=ems-api -o wide` — pods Running + Ready? IPs?
2. `kubectl get svc ems-api` — type, ClusterIP, ports.
3. `kubectl get endpointslices -l kubernetes.io/service-name=ems-api` — **endpoints khaali?** → selector/labels mismatch ya pods not ready.
4. `targetPort` = container ki actual port?
5. Pod ke andar se: `kubectl exec ... -- curl http://localhost:8080/health` (app theek?).
6. Doosre pod se: `curl http://ems-api.ems.svc.cluster.local/health` (DNS + Service).
7. NetworkPolicy block to nahi? (`kubectl get networkpolicy -n ems`).
8. Ingress/Gateway: route status, controller logs, TLS secret.

## 9. Installation and configuration

Local practice (Kubernetes module): **kind** ya **minikube** (Docker ke saath), aur `kubectl`. AKS ke networking options (Azure CNI Overlay, Azure CNI, kubenet, Cilium dataplane) Azure/AKS docs ke current recommendations ke hisaab se choose karte hain — pod CIDR aur VNet planning pichhle lessons jaisa (overlap nahi).

Debug pod (minimal images mein tools nahi hote):

```bash
kubectl run net-debug --rm -it --image=busybox:1.36 --restart=Never -- sh
# andar: nslookup ems-api.ems.svc.cluster.local ; wget -qO- http://ems-api.ems/health
```

Ingress-nginx use ho raha ho to check (Kubernetes blog ka diya command):

```bash
kubectl get pods --all-namespaces --selector app.kubernetes.io/name=ingress-nginx
```

## 10. Practical commands and code

```terminal
$ kubectl get svc -n ems
$ kubectl get endpointslices -n ems -l kubernetes.io/service-name=ems-api
$ kubectl get pods -n ems -l app=ems-api -o wide
$ kubectl run net-debug -n ems --rm -it --image=busybox:1.36 --restart=Never -- nslookup ems-api
$ kubectl get networkpolicy -n ems
```

```code-explain
kubectl get endpointslices -n ems -l kubernetes.io/service-name=ems-api
1. endpointslices              → Service ke peeche asli pod IPs:ports ki list
2. -n ems                      → namespace
3. -l kubernetes.io/service-name=ems-api → sirf is Service ke slices
4. Khaali (no endpoints)       → selector galat ya koi pod Ready nahi — sabse common Service bug
```

## 11. Expected output

Is workspace mein cluster nahi tha — neeche ke outputs **illustrative (simulated)** hain, Kubernetes ke real output format pe based:

```terminal
$ kubectl get svc -n ems
NAME      TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)    AGE
ems-api   ClusterIP   10.0.142.18    <none>        80/TCP     2d
ems-sql   ClusterIP   10.0.91.203    <none>        1433/TCP   2d
$ kubectl get endpointslices -n ems -l kubernetes.io/service-name=ems-api
NAME            ADDRESSTYPE   PORTS   ENDPOINTS                AGE
ems-api-x7k2p   IPv4          8080    10.244.1.12,10.244.2.7   2d
$ kubectl run net-debug -n ems --rm -it --image=busybox:1.36 --restart=Never -- nslookup ems-api
Server:    10.0.0.10
Address:   10.0.0.10:53

Name:      ems-api.ems.svc.cluster.local
Address:   10.0.142.18
```

Bug wala case (selector typo `app: ems-apl`):

```terminal
$ kubectl get endpointslices -n ems -l kubernetes.io/service-name=ems-api
NAME            ADDRESSTYPE   PORTS     ENDPOINTS   AGE
ems-api-x7k2p   IPv4          <unset>   <unset>     5m
```

Padhna: Service ka ClusterIP (`10.0.142.18`) stable; endpoints pod IPs (`10.244.x.x`) — pods badalne pe ye badalte hain. DNS server `10.0.0.10` = CoreDNS service. `<unset>` endpoints = Service ke peeche koi pod nahi.

## 12. Common errors and solutions

```callout-mistake
Problem: Service ka ClusterIP hai lekin connection refused / no endpoints
Kyun: Service selector aur pod labels match nahi, ya pods Ready nahi (readiness fail).
Solution: `kubectl get endpointslices`; labels fix; readiness probe check.
```

```callout-mistake
Galti: targetPort 80 jabki .NET container 8080 pe sun raha
Kyun: Purani images/assumptions; .NET 8+ default 8080.
Solution: targetPort = containerPort (naam se refer karna aur saaf: `targetPort: http`).
```

```callout-mistake
Galti: Naya setup ingress-nginx (community controller) pe banana
Kyun: March 2026 se retired — security patches nahi.
Solution: Gateway API + maintained implementation, ya cloud-managed ingress (AKS ke supported options); existing setups ka migration plan.
```

```callout-mistake
Problem: NetworkPolicy lagayi lekin koi asar nahi
Kyun: Cluster ka CNI NetworkPolicy enforce nahi karta, ya policy ka podSelector/namespaceSelector galat.
Solution: CNI ki NetworkPolicy support confirm karo (AKS network policy engine); policies test karo.
```

## 13. Industry-level usage

- AKS: Azure CNI Overlay / Cilium jaise dataplanes; Azure LB (Service type LoadBalancer); Application Gateway for Containers / other Gateway API implementations.
- Service mesh (Istio, Linkerd) — mTLS, retries, traffic splitting pods ke beech.
- Default-deny NetworkPolicies + explicit allows (zero trust in-cluster).
- Gateway API adoption — Ingress se migration (ingress-nginx retirement ke baad).

## 14. Best practices

- Services ke saath readiness probes — sirf ready pods traffic lein.
- Named ports (`http`) aur consistent labels.
- Pod/Service CIDRs company network se non-overlapping.
- NetworkPolicy default-deny per namespace + allows.
- North-south traffic ke liye supported controller (Gateway API); retired components hatao.
- Debug ke liye ephemeral debug containers / busybox pods.

## 15. Beginner interview questions

### Q1. Kubernetes Service kyun chahiye?
Pods ke changing IPs ke aage stable virtual IP + DNS naam aur pods mein load balancing.

### Q2. ClusterIP, NodePort, LoadBalancer mein farak?
ClusterIP sirf cluster ke andar; NodePort har node ke port pe; LoadBalancer cloud LB ka IP deta hai.

### Q3. Service ka DNS naam format?
`<service>.<namespace>.svc.cluster.local`.

### Q4. Ingress kya hai?
Cluster mein HTTP(S) traffic ke liye L7 routing rules (host/path) — controller implement karta hai.

## 16. Advanced interview questions

### Q1. port, targetPort, containerPort, nodePort ka relation?
Client Service ke `port` pe aata hai → kube-proxy/dataplane pod ke `targetPort` pe bhejta hai (jo container ka `containerPort` hona chahiye); NodePort type mein node ka `nodePort` bhi Service tak le jaata hai.

### Q2. Endpoints khaali hone ke reasons?
Selector-label mismatch, pods not Ready (readiness fail), pods kisi aur namespace mein, ya abhi koi replica nahi.

### Q3. Ingress vs Gateway API?
Ingress: simple host/path HTTP routing, annotations pe heavy vendor-specific config, API feature-frozen. Gateway API: role-oriented (GatewayClass/Gateway/Routes), richer routing (headers, weights), multiple protocols, portable — naya recommended direction.

### Q4. Pod-to-pod traffic cluster ke andar NAT ke bina kaise jaata hai?
CNI har pod ko routable IP deta hai (overlay encapsulation, ya VNet IPs, ya eBPF routing); nodes ke routes/tunnels se pod CIDRs reachable; Services ke liye kube-proxy/eBPF virtual IP ko pod IPs mein translate karta hai (DNAT).

## 17. Hands-on assignment

- [ ] EMS ke liye Service (ClusterIP) aur NetworkPolicy YAML likho (Kubernetes module mein apply karenge)
- [ ] port / targetPort / containerPort ki table EMS ke har component ke liye banao
- [ ] Ek selector typo scenario likho aur debug steps (endpointslices) note karo
- [ ] Gateway API ke `Gateway` aur `HTTPRoute` ka farak apne shabdon mein likho
- [ ] AKS networking options (Azure CNI Overlay vs Azure CNI) ka 1-page comparison Microsoft docs se banao
- [ ] Pod CIDR / Service CIDR plan karo jo EMS VNet (10.10.0.0/16) se overlap na kare

## 18. Revision notes

- Har pod ka IP; pods bina NAT ek doosre se (CNI)
- Service: stable ClusterIP + DNS; selector → endpoints (pod IPs)
- Types: ClusterIP, NodePort (30000–32767), LoadBalancer, ExternalName
- DNS: `svc.ns.svc.cluster.local` (CoreDNS)
- Ports: port → targetPort (= containerPort)
- NetworkPolicy = pod firewall (CNI support chahiye)
- Ingress API frozen; ingress-nginx retired March 2026 → Gateway API
- Debug: endpointslices khaali = labels/readiness
