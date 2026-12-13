---
slug: load-balancers-and-reverse-proxies
title: Load balancers aur reverse proxies — L4 vs L7, failover, 502
module: networking
difficulty: intermediate
order: 2
estimatedMinutes: 50
prerequisites: [tls-and-certificates]
projectStep: null
officialDocs:
  - https://nginx.org/en/docs/http/ngx_http_upstream_module.html
  - https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview
  - https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer
  - https://kubernetes.io/docs/concepts/services-networking/ingress/
lastVerified: 2026-12-11
---

## 1. What is it?

**Reverse proxy** = server ke aage khada ek "receptionist" jo client ki request le ke backend server(s) ko deta hai (nginx, YARP, Envoy, Azure App Gateway). Client ko backend ka pata nahi hota.

**Load balancer** = reverse proxy (ya network device) jo traffic **kai backends** mein baant-ta hai aur unhealthy backends ko hata deta hai.

| Type | Layer | Kya dekhta hai | Examples |
| --- | --- | --- | --- |
| **L4** | Transport (TCP/UDP) | IP + port | Azure Load Balancer, Kubernetes Service (kube-proxy) |
| **L7** | Application (HTTP) | Host, path, headers, cookies | nginx, Azure Application Gateway, Azure Front Door, Kubernetes Ingress controllers, YARP |

Algorithms: **round robin** (baari-baari), **least connections**, **IP hash / session affinity** (sticky sessions), **weighted** (canary — 90/10).

**Health checks:** active (LB khud `/health` poll karta hai) ya passive (asli requests fail hone pe backend ko kuch der hata dena). Open-source nginx passive (`max_fails`, `fail_timeout`) karta hai; cloud LBs active probes.

Lab: `lb` (10.0.1.5) pe nginx, do backends `web1` (10.0.1.11) aur `web2` (10.0.1.12) — dono pe fake EMS API.

## 2. Why do we need it?

- **Scale out:** EMS API ke 3 instances (Kubernetes replicas) — traffic baantna.
- **High availability:** ek instance crash/deploy ho to users ko error na dikhe.
- **Zero-downtime deploys:** rolling update mein LB naye healthy instances pe traffic bhejta hai.
- **Single entry point:** TLS termination, routing (`/api` → API, `/` → frontend), WAF, rate limiting.
- **502/503/504 errors** isi layer se aate hain — inhe samajhna on-call ka basic skill.

## 3. What problem does it solve?

1. **Ek server ki capacity limit** → horizontal scaling.
2. **Single point of failure** → health checks + failover.
3. **Kai services, ek domain** → L7 path/host routing.
4. **Certificates/TLS har backend pe** → central termination.
5. **Blue-green / canary** → weighted routing.

## 4. Simple Hinglish explanation

**Bank ka token system:**

- Gate pe receptionist (load balancer) — aap token lete ho, wo khaali counter (backend) pe bhejta hai.
- Round robin = counter 1, 2, 1, 2...
- Least connections = jis counter pe sabse kam log.
- Counter band (backend crash) → receptionist us counter ko list se hata deta hai (health check) — aapko pata bhi nahi chalta.
- Saare counters band → receptionist bolta hai "abhi service nahi" → **502/503**.
- Counter bahut slow → receptionist ka intezaar khatam → **504**.

**L4 vs L7:** L4 receptionist sirf "kaunsa gate (port)" dekhta hai; L7 receptionist aapka form padh ke (URL, headers) sahi department bhejta hai (`/api/payroll` → payroll service).

**Client IP problem:** backend ko connection LB se aata hai, isliye backend ko LB ka IP dikhta hai. Asli client IP `X-Forwarded-For` header mein jaata hai — ASP.NET Core mein `ForwardedHeaders` middleware (sirf trusted proxies ke liye) se `HttpContext.Connection.RemoteIpAddress` sahi hota hai.

**Sticky sessions** zarurat tab jab app server memory mein session rakhe — better: stateless app (state Redis/DB mein), taaki koi bhi instance request le sake.

## 5. Normal-life example

```analogy
Bank (normal life)                          → Load balancing
Receptionist / token machine                → Load balancer / reverse proxy
Counters                                    → Backend instances
Baari-baari counter                         → Round robin
Sabse kam bheed wala counter                → Least connections
Band counter list se hatana                 → Health check / failover
"Abhi koi counter nahi"                     → 502 / 503
Counter ne bahut der lagayi                 → 504 Gateway Timeout
Form padh ke sahi department                → L7 routing (path / host)
```

Farak: bank mein customer khud dekh leta hai counter band hai; load balancer pe client ko kuch pata nahi chalta — agar LB health checks galat configured hain (jaise `/health` hamesha 200, DB down hone pe bhi), to traffic toote backend pe jaata rahega.

## 6. Software development example

**Lab nginx LB config:**

```nginx
upstream ems_api {
  server 10.0.1.11:8080 max_fails=1 fail_timeout=10s;
  server 10.0.1.12:8080 max_fails=1 fail_timeout=10s;
}
server {
  listen 80;
  location / {
    proxy_pass http://ems_api;
    proxy_connect_timeout 1s;
    proxy_next_upstream error timeout;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

**ASP.NET Core behind proxy:**

```csharp
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();          // apne LB / ingress subnet ko explicitly add karo
    o.KnownProxies.Clear();
    o.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(System.Net.IPAddress.Parse("10.0.1.0"), 24));
});
app.UseForwardedHeaders();
```

(Kai .NET versions mein `KnownNetworks` naam ke APIs ka shape badla hai — apne version ki docs dekho; concept: sirf trusted proxies ke headers maano.)

**Health endpoints (Kubernetes/LB ke liye):**

```csharp
app.MapHealthChecks("/health/live");                 // process zinda?
app.MapHealthChecks("/health/ready", new() { Predicate = c => c.Tags.Contains("ready") }); // DB etc. ready?
```

**Azure choices (Azure module):** Azure Load Balancer (L4), Application Gateway (L7 regional + WAF), Front Door (L7 global + CDN + WAF), Traffic Manager (DNS-based). Kubernetes mein Service (L4) + Ingress controller (L7).

## 7. Architecture diagram

```mermaid
flowchart LR
    C["Client (db 10.0.1.20)"] -->|"HTTP :80"| LB["nginx LB 10.0.1.5<br/>round robin<br/>max_fails / fail_timeout"]
    LB -->|"req 1, 3"| W1["web1 10.0.1.11:8080"]
    LB -->|"req 2, 4"| W2["web2 10.0.1.12:8080"]
    W2 -. "crash → connect refused" .-x LB
    LB -->|"failover: sab web1 pe"| W1
    LB -->|"dono down → 502 Bad Gateway"| C
```

Normal mein requests baari-baari dono backends pe. Ek backend crash hone pe nginx use kuch der ke liye hata deta hai aur saari requests doosre pe bhejta hai (client ko 200 hi milta hai). Dono down hon to client ko 502.

## 8. Step-by-step working process

502/503/504 debug:

1. Kaun sa component error de raha? (`Server:` header — nginx / Azure App Gateway / ingress).
2. LB/proxy ke **error logs** — "connect() failed (111: Connection refused)", "upstream timed out", "no live upstreams".
3. Backend health: LB machine se seedha backend pe `curl -v http://backend:port/health`.
4. Health probe config: path, port, protocol (HTTP vs HTTPS), expected status, interval.
5. Backend logs/metrics (crash loop? slow DB?).
6. Timeouts: LB timeout vs backend processing time.
7. Fix → verify → probes/alerts sudharo.

## 9. Installation and configuration

```bash
sudo apt install nginx
sudo nginx -t                 # config test
sudo systemctl reload nginx   # bina downtime config reload
```

nginx upstream options:

| Option | Kaam |
| --- | --- |
| `least_conn;` | Least connections algorithm |
| `ip_hash;` | Client IP se sticky |
| `server ... weight=9;` | Weighted (canary) |
| `max_fails`, `fail_timeout` | Passive health |
| `proxy_next_upstream` | Kin errors pe doosra backend try |
| `proxy_read_timeout` | Backend response ka max wait (504) |

.NET mein reverse proxy chahiye to **YARP** (Microsoft ka open-source library) bhi option hai.

## 10. Practical commands and code

```terminal
$ for i in 1 2 3 4; do sudo ip netns exec db curl -s http://10.0.1.5/whoami; echo; done
$ sudo pkill -f "fake_ems_api.py 8080 web2"
$ for i in 1 2 3 4; do sudo ip netns exec db curl -s -o /dev/null -w "%{http_code} " http://10.0.1.5/health; done; echo
$ sudo pkill -f "fake_ems_api.py 8080 web1"
$ sudo ip netns exec db curl -s -i http://10.0.1.5/health | head -n 2
$ sudo tail -n 2 /tmp/nginx-lb-error.log
```

```code-explain
server 10.0.1.11:8080 max_fails=1 fail_timeout=10s;
1. server ip:port   → ek backend
2. max_fails=1      → 1 failed attempt ke baad...
3. fail_timeout=10s → ...10 second tak is backend ko "unavailable" maano (phir dobara try)
```

## 11. Expected output

```terminal
#! recorded: nginx 1.24 load balancer + Linux netns lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ for i in 1 2 3 4; do sudo ip netns exec db curl -s http://10.0.1.5/whoami; echo; done
{"servedBy": "web1", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
{"servedBy": "web2", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
{"servedBy": "web1", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
{"servedBy": "web2", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
$ sudo pkill -f "fake_ems_api.py 8080 web2"
$ for i in 1 2 3 4; do sudo ip netns exec db curl -s -o /dev/null -w "%{http_code} " http://10.0.1.5/health; done; echo
200 200 200 200 
$ for i in 1 2; do sudo ip netns exec db curl -s http://10.0.1.5/whoami; echo; done
{"servedBy": "web1", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
{"servedBy": "web1", "clientIp": "10.0.1.5", "xForwardedFor": "10.0.1.20"}
$ sudo pkill -f "fake_ems_api.py 8080 web1"
$ sudo ip netns exec db curl -s -i http://10.0.1.5/health | head -n 2
HTTP/1.1 502 Bad Gateway
Server: nginx/1.24.0 (Ubuntu)
$ sudo tail -n 2 /tmp/nginx-lb-error.log | cut -c1-160
2026/12/11 11:22:56 [error] 1503#1503: *22 connect() failed (111: Connection refused) while connecting to upstream, client: 10.0.1.20, server: , request: "GET /
2026/12/11 11:22:56 [error] 1503#1503: *22 no live upstreams while connecting to upstream, client: 10.0.1.20, server: , request: "GET /health HTTP/1.1", upstrea
```

Padhna:

- Round robin: web1, web2, web1, web2.
- Backend ko `clientIp` = LB ka IP (10.0.1.5); asli client `X-Forwarded-For` mein.
- web2 band hone ke baad bhi client ko 4/4 **200** mile — nginx ne failed connect pe request web1 pe retry ki (`proxy_next_upstream error`) aur web2 ko 10s ke liye hata diya.
- Dono band → **502**, aur error log ne saaf bataya: "Connection refused" + "no live upstreams". `Server: nginx` header se pata chalta hai 502 LB ne diya, app ne nahi.

## 12. Common errors and solutions

```callout-mistake
Galti: Health endpoint hamesha 200 (DB down ho tab bhi) — ya ulta, liveness probe mein DB check
Kyun: Pehle case mein LB toote instances pe traffic bhejta; doosre case mein DB blip pe saare pods restart (cascade).
Solution: Liveness = process zinda (sasta); readiness = dependencies ready (traffic lene layak).
```

```callout-mistake
Problem: App logs mein har request ka client IP load balancer ka
Kyun: Forwarded headers process nahi kiye.
Solution: ASP.NET Core `UseForwardedHeaders` + trusted proxies/networks configure.
```

```callout-mistake
Problem: Login ke baad users randomly logout (multiple instances)
Kyun: Session / Data Protection keys instance-local memory mein.
Solution: Stateless (JWT / distributed cache), Data Protection keys shared store (Blob/Redis); sticky sessions last resort.
```

```callout-mistake
Problem: Lambi report API pe 504
Kyun: Proxy/LB timeout (jaise 60s) < processing time.
Solution: Report async (background job + polling/webhook), query optimize; timeout badhana aakhri option.
```

## 13. Industry-level usage

- Azure: Front Door (global) → Application Gateway / AKS Ingress → pods; Azure LB for L4 / internal.
- Kubernetes: Service (L4, kube-proxy/eBPF) + Ingress / Gateway API (L7).
- Canary/blue-green weighted routing (Front Door, ingress annotations, service mesh).
- Rate limiting, WAF, TLS at edge; connection draining during deploys.
- SLOs on LB metrics (5xx rate, latency) — Prometheus/Grafana module.

## 14. Best practices

- Apps stateless; horizontal scale ready.
- Separate liveness/readiness endpoints; probes sahi configured.
- Forwarded headers sirf trusted proxies se.
- Timeouts end-to-end align (client < LB < backend nahi — ulta socho: backend jaldi fail kare).
- Retries sirf idempotent requests pe (`proxy_next_upstream` POST pe careful).
- LB error logs + metrics monitor karo; 502/503/504 alerts.

## 15. Beginner interview questions

### Q1. Load balancer kya karta hai?
Incoming traffic ko kai backend instances mein baant-ta hai aur unhealthy instances ko hata deta hai.

### Q2. L4 aur L7 load balancer mein farak?
L4 IP/port level (TCP/UDP) pe; L7 HTTP content (host, path, headers) dekh ke routing, TLS termination, WAF.

### Q3. Reverse proxy kya hai?
Server(s) ke aage ka proxy jo client requests ko backends tak forward karta hai (nginx, YARP, App Gateway).

### Q4. Round robin kya hai?
Requests baari-baari har backend ko.

## 16. Advanced interview questions

### Q1. Liveness aur readiness probes mein farak aur galat config ka asar?
Liveness fail → container restart; readiness fail → traffic se hatao (restart nahi). DB check liveness mein daalne se DB outage pe saare pods restart loop; readiness mein sahi hai.

### Q2. Backend ko asli client IP kaise milta hai aur security concern?
LB X-Forwarded-For / Forwarded header add karta hai; app sirf trusted proxies ke headers maane (warna client fake header bhej ke IP spoof kar sakta hai — rate limiting/auth bypass).

### Q3. Sticky sessions ke nuksaan?
Uneven load, instance down pe users ke sessions kho jaate, scaling/deploy mein dikkat. Stateless design better.

### Q4. Azure Load Balancer, Application Gateway, Front Door, Traffic Manager — kab kya?
LB: L4 regional (TCP/UDP, internal/public). App Gateway: L7 regional, WAF, path routing. Front Door: L7 global edge, CDN, WAF, multi-region failover. Traffic Manager: DNS-based global routing (non-HTTP bhi).

## 17. Hands-on assignment

- [ ] WSL mein do chhote backends (alag ports) + nginx upstream banao, round robin dekho
- [ ] Ek backend band karke failover aur dono band karke 502 + error log dekho
- [ ] `least_conn` aur `weight=` try karo (canary 90/10)
- [ ] EMS API mein `/health/live` aur `/health/ready` banao (ready mein DB check)
- [ ] ASP.NET Core mein ForwardedHeaders configure karke log mein asli client IP dekho
- [ ] EMS ke liye Azure entry point choose karo (Front Door vs App Gateway) aur reason likho

## 18. Revision notes

- Reverse proxy = backend ke aage; LB = traffic distribute + health
- L4 (IP/port) vs L7 (HTTP host/path/headers)
- Algorithms: round robin, least_conn, ip_hash, weighted
- Health: active probes vs passive (nginx max_fails/fail_timeout)
- 502 (no/bad upstream response), 503 (unavailable), 504 (timeout) — LB logs dekho
- X-Forwarded-For/Proto; ASP.NET Core ForwardedHeaders (trusted proxies)
- Liveness vs readiness
- Azure: LB (L4), App Gateway (L7), Front Door (global L7), Traffic Manager (DNS)
