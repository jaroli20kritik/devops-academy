---
slug: services-and-dns
title: Services aur cluster DNS — ClusterIP, NodePort, LoadBalancer, headless aur port-forward
module: kubernetes-helm
difficulty: beginner
order: 2
estimatedMinutes: 50
prerequisites: [pods-and-deployments, kubernetes-networking-basics]
projectStep: null
officialDocs:
  - https://kubernetes.io/docs/concepts/services-networking/service/
  - https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
  - https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/
  - https://learn.microsoft.com/en-us/azure/aks/concepts-network-services
lastVerified: 2026-12-12
---

## 1. What is it?

Pods aate-jaate rehte hain aur unki IPs badalti hain. **Service** ek stable virtual IP aur DNS naam deta hai jo label selector se match karne wale **Ready** pods pe traffic load-balance karta hai.

Service types:

- **ClusterIP** (default) — sirf cluster ke andar se reachable virtual IP. EMS API, SQL, Redis — internal sab.
- **NodePort** — har node ke ek port (30000–32767) pe expose. Local testing ya kind ke saath kaam ka; production mein rarely directly.
- **LoadBalancer** — cloud provider ek external (ya internal) load balancer banata hai. AKS pe Azure Load Balancer + public/private IP.
- **Headless** (`clusterIP: None`) — virtual IP nahi; DNS seedha pod IPs return karta hai. StatefulSets (har pod ka stable naam: `mssql-0.mssql`) ke liye.
- **ExternalName** — DNS CNAME, cluster ke bahar ke naam ke liye alias.

**Cluster DNS (CoreDNS)** har Service ko naam deta hai: `<service>.<namespace>.svc.cluster.local`. Same namespace mein sirf `ems-api` kaafi; doosre namespace se `ems-api.ems-stg`.

## 2. Why do we need it?

- EMS frontend ko API ka address chahiye — pod IP `10.244.1.17` kal `10.244.2.5` ho jaayegi.
- 3 API pods hain — traffic baantna kaun karega?
- Naya pod abhi start ho raha hai (Ready nahi) — usko traffic nahi jaana chahiye.
- Bahar ke users ko ek public entry point chahiye, aur andar ki services private rehni chahiye.

## 3. What problem does it solve?

1. **Stable addressing** — naam + virtual IP jo Service ki life tak same.
2. **Load balancing** — Ready endpoints ke beech (kube-proxy iptables/IPVS ya eBPF dataplane jaise Cilium).
3. **Readiness integration** — sirf Ready pods endpoints mein (EndpointSlices).
4. **Service discovery** — DNS se, config mein IP hardcode nahi.
5. **Exposure control** — ClusterIP internal, LoadBalancer external, Gateway API smart HTTP routing (advanced chapter).

## 4. Simple Hinglish explanation

Service ke andar teen cheezein:

- `selector` — kaunse pods (labels).
- `port` — Service kis port pe sunegi (clients isse connect karte hain), jaise 80.
- `targetPort` — pod ke container ka port, number (8080) ya **naam** (`http`). Naam use karo — container port badla to Service nahi badalni padegi.

Service ka "load balancer" ek process nahi hai: **kube-proxy** har node pe rules likhta hai (iptables/IPVS) jo virtual IP ka traffic kisi Ready pod IP pe bhej dete hain. AKS pe Azure CNI Powered by Cilium ho to eBPF ye kaam karta hai. Matlab Service IP ko `ping` karoge to reply nahi milega (ICMP handle nahi hota) — `curl` se test karo.

**EndpointSlices** — Service ke current pod IPs ki list. `kubectl get endpointslices -l kubernetes.io/service-name=ems-api` se dekho. Endpoints khaali = selector galat ya koi pod Ready nahi — sabse common "Service kaam nahi kar rahi" ka reason.

**DNS search path:** pod ke `/etc/resolv.conf` mein `ems-stg.svc.cluster.local svc.cluster.local cluster.local` search domains hote hain — isliye chhota naam `ems-api` resolve ho jaata hai.

**port-forward** — developer ka shortcut: `kubectl port-forward svc/ems-api 8080:80` tumhare laptop ke `localhost:8080` ko Service se jod deta hai (kubectl API server ke through tunnel). Production debugging ke liye theek, public access ke liye nahi.

## 5. Normal-life example

```analogy
Company ka reception number (1800-xxx)                 → Service ClusterIP/DNS naam
Jo bhi agent free hai usko call jaati hai              → load balancing across Ready pods
Training wala naya agent (abhi calls nahi leta)        → pod jo Ready nahi
Agent ka personal mobile number (badalta rehta hai)    → pod IP
Building ka main gate jo bahar se khulta hai           → LoadBalancer Service
"Seat 0 pe Sharma ji, seat 1 pe Verma ji" fixed seating → headless Service + StatefulSet
```

Farak: reception number pe insaan call route karta hai; Service mein koi "process" nahi — har node ke kernel rules routing karte hain.

## 6. Software development example

EMS Service (`samples/ems-kubernetes/k8s/base/service.yaml`):

```yaml
apiVersion: v1
kind: Service
metadata:
  name: ems-api
  namespace: ems-stg
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: ems-api
  ports:
    - name: http
      port: 80
      targetPort: http     # container port ka naam (8080)
```

ASP.NET Core frontend se call — sirf Service naam:

```csharp
// Program.cs (EMS.Web) — appsettings: "EmsApi:BaseUrl": "http://ems-api"
builder.Services.AddHttpClient("ems-api", c =>
    c.BaseAddress = new Uri(builder.Configuration["EmsApi:BaseUrl"]!));
```

Dev SQL Server ke liye headless Service (`k8s/dev-sql/sqlserver-statefulset.yaml`) — connection string mein `Server=mssql-0.mssql.ems-dev.svc.cluster.local,1433`. Production mein SQL cluster ke bahar Azure SQL hai, to connection string Azure SQL ka FQDN hi rahega.

## 7. Architecture diagram

Diagram dikhata hai ki client pod naam se Service tak kaise pahunchta hai, kaunse pods ko traffic milta hai, aur bahar ke users ya developer kis raaste se aate hain.

```mermaid
flowchart LR
    Web["Pod: ems-web"] -->|"http://ems-api (CoreDNS → 10.96.40.12)"| SVC["Service ems-api ClusterIP 10.96.40.12:80"]
    SVC -->|"kube-proxy / eBPF rules"| P1["Pod 10.244.1.17:8080 (Ready)"]
    SVC --> P2["Pod 10.244.2.5:8080 (Ready)"]
    SVC -.-|"Ready nahi → endpoint nahi"| P3["Pod 10.244.2.9 (starting)"]
    Internet["Users"] --> LB["Gateway / LoadBalancer (public IP)"] --> SVC
    Dev["Developer laptop"] -->|"kubectl port-forward"| SVC
```

## 8. Step-by-step working process

```visual-steps
1. Service apply → API server ClusterIP allocate karta hai (service CIDR se)
2. EndpointSlice controller selector se Ready pods dhoond ke EndpointSlice banata hai
3. Har node pe kube-proxy (ya eBPF agent) ClusterIP → pod IPs ke rules likhta hai
4. CoreDNS `ems-api.ems-stg.svc.cluster.local` → ClusterIP A record serve karta hai
5. Client pod DNS resolve karke ClusterIP pe connect karta hai → kernel rule kisi pod pe DNAT
6. Pod Ready se NotReady hua → EndpointSlice se hata → naye connections uspe nahi jaate
7. LoadBalancer type ho to cloud-controller-manager Azure LB + IP banata hai
```

## 9. Installation and configuration

- CoreDNS cluster ke saath aata hai (kind, Docker Desktop, AKS sab mein).
- kind mein LoadBalancer Services ke liye external IP nahi milti by default (`<pending>`) — NodePort + `extraPortMappings` ya `cloud-provider-kind` project use karo; ya bas `port-forward`.
- AKS: `service.beta.kubernetes.io/azure-load-balancer-internal: "true"` annotation se **internal** LB (VNet-only IP). Public LB + Standard SKU default hai. Har public IP aur LB rule ka cost hai — Azure pricing dekho.
- Debug image ke liye: `kubectl run tmp --rm -it --image=busybox:1.37 --restart=Never -- sh` aur andar `nslookup`, `wget -qO- http://ems-api/health/ready`.

## 10. Practical commands and code

Ye sequence Service banata hai, uske endpoints check karta hai, ek temporary busybox pod se DNS test karta hai aur phir laptop se port-forward karke health endpoint call karta hai.

```bash
kubectl apply -f service.yaml
kubectl get svc ems-api -o wide
kubectl get endpointslices -l kubernetes.io/service-name=ems-api
kubectl run dns-test --rm -it --image=busybox:1.37 --restart=Never -- nslookup ems-api
kubectl port-forward svc/ems-api 8080:80
curl -s http://localhost:8080/health/ready
```

## 11. Expected output

Cluster available nahi tha — output **simulated** hai (IPs illustrative):

```terminal
$ kubectl get svc ems-api -o wide
NAME      TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE   SELECTOR
ems-api   ClusterIP   10.96.40.12    <none>        80/TCP    2m    app.kubernetes.io/name=ems-api
$ kubectl get endpointslices -l kubernetes.io/service-name=ems-api
NAME            ADDRESSTYPE   PORTS   ENDPOINTS                 AGE
ems-api-7xk2d   IPv4          8080    10.244.1.17,10.244.2.5    2m
$ kubectl run dns-test --rm -it --image=busybox:1.37 --restart=Never -- nslookup ems-api
Server:		10.96.0.10
Address:	10.96.0.10:53

Name:	ems-api.ems-stg.svc.cluster.local
Address: 10.96.40.12

pod "dns-test" deleted
$ kubectl port-forward svc/ems-api 8080:80
Forwarding from 127.0.0.1:8080 -> 8080
Forwarding from [::1]:8080 -> 8080
```

Note: port-forward output mein `-> 8080` dikhta hai — kubectl Service ke `targetPort` ko resolve karke seedha ek pod ke port pe tunnel karta hai (load balance nahi karta; pod mara to forward toot jaata hai).

## 12. Common errors and solutions

```callout-mistake
Galti: Service bani hai lekin `curl http://ems-api` timeout / connection refused
Kyun: EndpointSlice khaali — selector labels pods se match nahi, ya pods readiness fail.
Solution: `kubectl get endpointslices -l kubernetes.io/service-name=ems-api`; khaali ho to `kubectl get pods --show-labels` aur readiness probe check.
```

```callout-mistake
Error: "Could not resolve host: ems-api" doosre namespace ke pod se
Kyun: Short naam sirf same namespace mein resolve hota hai.
Solution: `ems-api.ems-stg` ya full `ems-api.ems-stg.svc.cluster.local` use karo.
```

```callout-mistake
Galti: Har microservice ko `type: LoadBalancer` diya
Kyun: Har ek ka alag public IP + LB rule = cost aur attack surface.
Solution: Internal services ClusterIP; bahar ke liye ek Gateway (Gateway API) jo host/path se route kare.
```

## 13. Industry-level usage

- Internal communication 100% ClusterIP + DNS; service mesh (Istio/Linkerd) mTLS add karta hai.
- External HTTP traffic Gateway API / Ingress controller ke through ek-do LoadBalancers pe.
- AKS pe internal LoadBalancer + private DNS hybrid setups mein (on-prem DB2 apps cluster services ko call karein).
- EndpointSlices ki wajah se badi services (hazaron pods) bhi efficiently scale hoti hain.

## 14. Best practices

- `targetPort` ko container port ke **naam** se refer karo.
- Internal = ClusterIP; external entry point kam se kam.
- DNS naam use karo, IP kabhi hardcode nahi.
- "Service down" debug ka pehla step: EndpointSlices.
- Production mein port-forward sirf temporary debugging; audit hota hai.
- AKS pe internal LB annotation jab sirf VNet access chahiye.

## 15. Beginner interview questions

### Q1. Service kyun chahiye jab pods ki IP hai?
Pod IPs temporary hain; Service stable IP/DNS deti hai aur Ready pods pe load balance karti hai.

### Q2. ClusterIP aur LoadBalancer mein farak?
ClusterIP sirf cluster ke andar; LoadBalancer cloud LB banake bahar (ya VNet) se access deta hai.

### Q3. Service ka full DNS naam?
`<service>.<namespace>.svc.cluster.local`.

### Q4. port aur targetPort mein farak?
`port` Service ka port (clients use karte hain); `targetPort` pod container ka port.

## 16. Advanced interview questions

### Q1. Headless Service kab aur kyun?
`clusterIP: None` — DNS seedha pod IPs deta hai; StatefulSet pods ko stable individual names (`pod-0.svc`) chahiye, ya client-side load balancing (gRPC) ke liye.

### Q2. Service IP ping kyun nahi hota?
ClusterIP virtual hai — kisi interface pe nahi; kube-proxy sirf defined TCP/UDP ports ke liye DNAT rules banata hai, ICMP nahi.

### Q3. `externalTrafficPolicy: Local` ka effect?
Traffic sirf usi node ke local pods pe jaata hai — client source IP preserve hoti hai aur extra hop bachta hai, lekin jin nodes pe pod nahi wo LB health check fail karte hain aur load uneven ho sakta hai.

## 17. Hands-on assignment

- [ ] EMS Service apply karo aur EndpointSlice mein pod IPs dekho; ek pod delete karke list update hote dekho.
- [ ] busybox pod se short naam, `name.namespace` aur FQDN teeno resolve karo.
- [ ] Service ka selector jaan-boojh ke galat karo — endpoints khaali hote dekho, phir theek karo.
- [ ] `port-forward` se `/health/ready` call karo aur forward ke dauraan wo pod delete karke kya hota hai note karo.

## 18. Revision notes

- Service = stable virtual IP + DNS + Ready pods pe load balancing.
- Types: ClusterIP (default), NodePort, LoadBalancer, headless, ExternalName.
- DNS: `svc.ns.svc.cluster.local`; same namespace mein short naam.
- EndpointSlices khaali = selector/readiness problem.
- `targetPort` naam se; Service IP ping nahi hota (curl se test).
- port-forward ek pod tak tunnel hai, debugging ke liye.
