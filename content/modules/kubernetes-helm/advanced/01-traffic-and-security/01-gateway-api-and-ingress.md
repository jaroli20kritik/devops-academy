---
slug: gateway-api-and-ingress
title: Gateway API aur Ingress — ingress-nginx retirement, HTTPRoute, TLS aur AKS app routing
module: kubernetes-helm
difficulty: advanced
order: 1
estimatedMinutes: 60
prerequisites: [writing-the-ems-helm-chart, load-balancers-and-reverse-proxies]
projectStep: null
officialDocs:
  - https://gateway-api.sigs.k8s.io/
  - https://kubernetes.io/docs/concepts/services-networking/gateway/
  - https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
  - https://learn.microsoft.com/en-us/azure/aks/app-routing-gateway-api
  - https://learn.microsoft.com/en-us/azure/aks/app-routing-nginx-to-gateway-api-migration
lastVerified: 2026-12-12
---

## 1. What is it?

Bahar ke users ko EMS tak HTTP(S) traffic pahunchane ke do Kubernetes APIs:

- **Ingress** (`networking.k8s.io/v1`) — purana, simple API: host + path → Service. Har controller (NGINX, Traefik, Azure App Gateway) ke features **annotations** se aate hain jo portable nahi.
- **Gateway API** (`gateway.networking.k8s.io/v1`) — naya, role-oriented API: **GatewayClass** (kaunsa implementation), **Gateway** (listener: port, protocol, TLS), **HTTPRoute** (routing rules: host, path, headers, weights). Advanced features (traffic splitting, header matching, redirects) spec mein hi hain.

**Bada badlav (2025–26):** community ka **ingress-nginx** controller — jo lagbhag aadhe cloud-native environments ki entry thi — **March 2026 mein retire** ho gaya. Kubernetes SIG Network aur Security Response Committee ne announce kiya ki iske baad no releases, no bugfixes, no security patches; existing installs chalte rahenge lekin naye CVEs unpatched rahenge. Recommendation: Gateway API ya kisi doosre maintained controller pe migrate karo.

AKS pe: application routing add-on ka NGINX mode Microsoft ne **November 2026** tak critical security patches ke saath support kiya, aur recommended migration path **app routing Gateway API implementation** hai (`--enable-app-routing-istio`, GatewayClass `approuting-istio`, meshless Istio/Envoy gateway). AKS 1.36+ ke naye AKS Automatic clusters default mein isi Gateway API path pe hain. Ingress API khud Kubernetes se nahi hata — sirf ek popular controller retire hua aur Ingress API feature-frozen hai.

## 2. Why do we need it?

- Har microservice ko LoadBalancer dena mehenga aur unsafe — ek entry point chahiye jo host/path se route kare.
- TLS termination, HTTP→HTTPS redirect, `/api` → ems-api, `/` → ems-web jaise rules.
- Canary: 10% traffic naye version pe — weighted routing.
- Platform team gateway own kare, app teams sirf apne routes — role separation.
- Retired controller pe production chalana = compliance/security finding.

## 3. What problem does it solve?

1. **Single entry point** — ek Gateway, kai routes/services.
2. **Portable advanced routing** — weights, header matches, redirects spec mein (annotations nahi).
3. **Role separation** — infra provider (GatewayClass), cluster operator (Gateway), app developer (HTTPRoute).
4. **Cross-namespace control** — `allowedRoutes` aur ReferenceGrant se kaunsa namespace kis gateway se attach kare.
5. **Future-proof** — community development Gateway API pe shift ho chuka hai.

## 4. Simple Hinglish explanation

**Teen layers:**

- **GatewayClass** — "kaun sa engine" (Istio/Envoy, NGINX Gateway Fabric, Cilium, Azure Application Gateway for Containers...). Usually platform/cloud provide karta hai. AKS app routing: `approuting-istio`.
- **Gateway** — actual entry point: listeners (`http` port 80, `https` port 443 with certificate Secret), aur `allowedRoutes` (kaunse namespaces ke routes attach ho sakte hain). Gateway banane pe implementation proxy pods + LoadBalancer Service banata hai. AKS app routing Gateway API mein proxy Deployment/Service usi namespace mein banta hai jahan Gateway hai.
- **HTTPRoute** — `parentRefs` (kis Gateway se jude), `hostnames`, `rules` (matches → `backendRefs` Services, optional `weight`).

**Canary example:** ek rule mein do backendRefs — `ems-api-v1` weight 90, `ems-api-v2` weight 10. Ingress mein ye controller-specific annotations se hota tha.

**TLS:** Gateway listener `protocol: HTTPS`, `tls.certificateRefs` → Kubernetes TLS Secret (cert-manager Let's Encrypt se auto-renew, ya Key Vault certificate). Networking module ka TLS lesson yahan kaam aata hai.

**CRDs:** Gateway API Kubernetes core mein built-in nahi — CRDs install hote hain (AKS managed add-on khud managed CRDs install karta hai; Microsoft docs ke mutabik add-on ke saath self-managed Gateway API CRDs unsupported hain). Isliye offline schema validator (`kubernetes-validate`) ke paas inka schema nahi — real run mein WARN dikha (section 11).

**NetworkPolicy connection:** EMS namespace default-deny hai, aur sirf `gateway.networking.k8s.io/gateway-name: <gateway>` label wale gateway proxy pods ko port 8080 pe allow kiya. Ye label Istio-based gateway implementations proxy pods pe lagate hain — apne cluster pe `kubectl get pods --show-labels` se zaroor confirm karo.

## 5. Normal-life example

```analogy
Mall ka owner jo decide karta hai security company kaun     → GatewayClass
Mall ka main entrance + security gate (kitne darwaze, ID)    → Gateway (listeners, TLS)
Directory board: "Floor 2 → Food court, Floor 3 → Cinema"    → HTTPRoute rules
Har dukaan ka apna board lagane ka haq (sirf apne floor pe)  → allowedRoutes / ReferenceGrant
Purani security company band ho gayi, contract khatam         → ingress-nginx retirement
Naye mall mein 10% log naye wing ki taraf bheje gaye          → weighted canary routing
```

Farak: mall mein board badalne ke liye owner se permission; Gateway API mein RBAC + allowedRoutes isko code mein enforce karte hain.

## 6. Software development example

EMS Gateway + HTTPRoute (`k8s/gateway/`, chart mein `gateway.enabled`):

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: ems-gateway
  namespace: ems-stg
spec:
  gatewayClassName: approuting-istio
  listeners:
    - name: http
      protocol: HTTP
      port: 80
      allowedRoutes:
        namespaces:
          from: Same
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ems-api
  namespace: ems-stg
spec:
  parentRefs:
    - name: ems-gateway
  hostnames: ["ems-stg.example.com"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: / }
      backendRefs:
        - name: ems-api
          port: 80
```

Canary rule (EMS v1.5 ko 10%):

```yaml
  rules:
    - backendRefs:
        - { name: ems-api,    port: 80, weight: 90 }
        - { name: ems-api-v2, port: 80, weight: 10 }
```

ASP.NET Core behind proxy: client IP aur scheme (`https`) sahi milne ke liye `app.UseForwardedHeaders()` with `ForwardedHeaders.XForwardedFor | XForwardedProto` — aur `KnownNetworks`/`KnownProxies` mein gateway ka range (warna headers spoof ho sakte hain).

## 7. Architecture diagram

Diagram Gateway API ke roles aur EMS tak request ka raasta dikhata hai, saath mein retire hue ingress-nginx path ko contrast ke liye.

```mermaid
flowchart LR
    U["Users (ems-stg.example.com)"] --> LB["Azure Load Balancer public IP"]
    LB --> GWP["Gateway proxy pods (Envoy, ns ems-stg)"]
    subgraph Roles
      GC["GatewayClass approuting-istio (AKS add-on)"] --> GW["Gateway ems-gateway: listener :80/:443"]
      GW --> RT["HTTPRoute ems-api: host + PathPrefix /"]
    end
    GW -.->|"programs"| GWP
    RT -.-> GWP
    GWP -->|"NetworkPolicy allow :8080"| SVC["Service ems-api"] --> PODS["EMS pods"]
    OLD["ingress-nginx (retired Mar 2026)"] -.-|"migrate"| GW
```

## 8. Step-by-step working process

```visual-steps
1. Inventory: cluster ke saare Ingress objects aur unke annotations list karo (`kubectl get ingress -A -o yaml`)
2. Target choose karo: AKS app routing Gateway API, Application Gateway for Containers, ya koi aur conformant implementation
3. AKS: `az aks create` ya `az aks update` ke saath `--enable-app-routing-istio` (Microsoft Learn ke current flags dekho)
4. Gateway banao (listeners, TLS cert), `allowedRoutes` tight rakho
5. Har Ingress ko HTTPRoute mein convert (ingress2gateway jaisa tool help karta hai); annotations ke equivalents dhoondo — jo nahi hain (Lua snippets, kuch rate limits) unka alternative plan
6. Parallel run: naya gateway naye IP pe, DNS TTL kam, testing
7. DNS switch → monitor → purana Ingress/controller hatao
```

## 9. Installation and configuration

- **AKS app routing Gateway API** — managed (Istio control plane `istiod` `aks-istio-system` namespace mein, Envoy gateways). Microsoft Learn: "app-routing-gateway-api". Portal support filhaal public Azure cloud tak (docs note).
- **Application Gateway for Containers** — Azure managed L7 LB (Ingress + Gateway API dono), WAF ke saath; paid Azure service.
- **Self-managed options** (free/open source): NGINX Gateway Fabric, Envoy Gateway, Istio, Cilium, Traefik — sab Gateway API support karte hain; conformance report gateway-api.sigs.k8s.io pe.
- **Local (kind):** Gateway API CRDs + koi implementation (jaise Envoy Gateway Helm chart) install karo — learning ke liye.
- **cert-manager** (free, CNCF) Gateway listeners ke certificates manage kar sakta hai.

## 10. Practical commands and code

Pehla command real hai — offline validator Gateway API CRD ke saath kya karta hai wo dikhata hai. Baaki cluster commands gateway status aur routing check karte hain.

```bash
kubernetes-validate -k 1.36.0 k8s/gateway/httproute.yaml; echo "exit=$?"
kubectl get gatewayclass
kubectl apply -f k8s/gateway/
kubectl get gateway ems-gateway -n ems-stg
kubectl describe httproute ems-api -n ems-stg | grep -A6 "Parents:"
curl -sS -H "Host: ems-stg.example.com" http://<gateway-ip>/health/ready
```

## 11. Expected output

Offline validation — **real run**:

```terminal
#! recorded: kubernetes-validate 1.37.0 on samples/ems-kubernetes/k8s/gateway (academy workspace), 12 Dec 2026
$ kubernetes-validate -k 1.36.0 k8s/gateway/httproute.yaml; echo "exit=$?"
WARN k8s/gateway/httproute.yaml Couldn't find schema for kind HTTPRoute with api version gateway.networking.k8s.io/v1 for kubernetes version 1.36
exit=0
```

Matlab: Gateway API objects ko ye tool validate **nahi** karta (CRD schema bundled nahi) — CI mein kubeconform + CRD schema catalog, ya cluster pe `kubectl apply --dry-run=server`, chahiye.

Cluster commands — **simulated** (AKS cluster yahan nahi tha; IP/naam illustrative):

```terminal
$ kubectl get gatewayclass
NAME               CONTROLLER                          ACCEPTED   AGE
approuting-istio   istio.io/gateway-controller         True       3d
$ kubectl get gateway ems-gateway -n ems-stg
NAME          CLASS              ADDRESS        PROGRAMMED   AGE
ems-gateway   approuting-istio   20.204.31.18   True         2m
$ kubectl describe httproute ems-api -n ems-stg | grep -A6 "Parents:"
  Parents:
    Conditions:
      Message:  Route was valid
      Reason:   Accepted
      Status:   True
      Type:     Accepted
    Controller Name:  istio.io/gateway-controller
$ curl -sS -H "Host: ems-stg.example.com" http://20.204.31.18/health/ready
Healthy
```

`PROGRAMMED True` + route `Accepted True` = gateway proxy configure ho gaya. Controller name tumhare AKS version pe alag dikh sakta hai.

## 12. Common errors and solutions

```callout-mistake
Galti: Retired ingress-nginx ko "chal to raha hai" soch ke production mein chhod dena
Kyun: March 2026 ke baad naye CVEs ka patch nahi aayega; internet-facing component pe ye seedha risk hai.
Solution: Migration plan (section 8), AKS pe app routing Gateway API ya Application Gateway for Containers.
```

```callout-mistake
Error: HTTPRoute status "Accepted: False — NotAllowedByListeners"
Kyun: Gateway listener ka `allowedRoutes` route ke namespace ko allow nahi karta (jaise `from: Same` aur route doosre namespace mein).
Solution: Route ko gateway ke namespace mein rakho, ya listener `from: Selector` + namespace label, cross-namespace backend ke liye ReferenceGrant.
```

```callout-mistake
Error: Gateway chal raha hai lekin 503 / "upstream connect error"
Kyun: Default-deny NetworkPolicy gateway proxy pods ko EMS pods tak nahi jaane de rahi (label match galat).
Solution: `kubectl get pods -n ems-stg --show-labels` se proxy pod labels confirm karo aur NetworkPolicy ka podSelector update.
```

## 13. Industry-level usage

- 2026 mein bahut companies ka bada networking project: ingress-nginx → Gateway API migration (CNCF end-user case studies).
- Platform teams shared Gateway (wildcard cert, WAF) chalati hain; app teams sirf HTTPRoutes likhti hain.
- Progressive delivery (Argo Rollouts/Flagger) Gateway API weights se canary karte hain.
- Azure pe edge: Front Door / Application Gateway WAF → cluster gateway (defence in depth, Azure module production architecture se link).

## 14. Best practices

- Naye kaam Gateway API pe; Ingress sirf maintained controller ke saath legacy ke liye.
- `allowedRoutes` minimal; cross-namespace sirf ReferenceGrant se.
- TLS hamesha, cert-manager/Key Vault se auto-renew.
- Gateway proxy aur app ke beech NetworkPolicy; app mein ForwardedHeaders sahi.
- CRD resources ko server-side dry run / kubeconform se validate.
- Migration mein annotations ka inventory pehle — "magic snippets" sabse bada risk.

## 15. Beginner interview questions

### Q1. Ingress aur Gateway API mein main farak?
Ingress simple aur annotation-driven; Gateway API role-oriented (GatewayClass/Gateway/Route) aur advanced routing spec mein.

### Q2. ingress-nginx ke saath March 2026 mein kya hua?
Community ingress-nginx controller retire hua — uske baad releases, bugfixes, security patches band.

### Q3. HTTPRoute ka `parentRefs` kya batata hai?
Route kis Gateway (listener) se attach hai.

### Q4. AKS pe recommended Gateway API path?
Application routing add-on ka Gateway API implementation (GatewayClass `approuting-istio`) ya Application Gateway for Containers.

## 16. Advanced interview questions

### Q1. Gateway API role separation kaise security improve karti hai?
Infra/platform team GatewayClass aur Gateway (IPs, TLS, listeners) control karti hai; app teams sirf apne namespace mein routes bana sakti hain jo allowedRoutes permit kare — RBAC aur API design dono se blast radius kam.

### Q2. ingress-nginx se migration ke risks?
Controller-specific annotations (rewrite, snippets, auth, rate limit, body size) ke direct equivalents har implementation mein nahi; default behaviours (timeouts, header handling) alag; DNS cutover aur TLS secrets; parallel run aur testing zaroori.

### Q3. Weighted routing canary ke liye kaafi kyun nahi?
Weights traffic baant-te hain lekin decision (promote/rollback) ke liye metrics analysis chahiye — Argo Rollouts/Flagger Prometheus metrics dekh ke weights automate karte hain.

## 17. Hands-on assignment

- [ ] Apne kisi purane project ke Ingress YAML ko HTTPRoute mein convert karo aur annotations ki list banao.
- [ ] kind pe Gateway API CRDs + ek implementation (Envoy Gateway ya NGINX Gateway Fabric) install karke EMS route test karo.
- [ ] Weighted canary 90/10 configure karke 100 requests mein distribution dekho.
- [ ] EMS NetworkPolicy ke gateway label ko apne implementation ke real proxy labels se verify karo.

## 18. Revision notes

- Ingress = simple + annotations; Gateway API = GatewayClass → Gateway → HTTPRoute.
- ingress-nginx retired March 2026 (no patches); AKS NGINX app routing support Nov 2026 tak.
- AKS: app routing Gateway API (`approuting-istio`), AKS Automatic 1.36+ default.
- Weights, header matches, redirects spec mein; allowedRoutes + ReferenceGrant.
- Gateway API = CRDs → offline validator WARN (real run); server dry-run/kubeconform use karo.
- NetworkPolicy + ForwardedHeaders gateway ke saath zaroori.
