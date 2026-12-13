---
slug: http-and-https
title: HTTP aur HTTPS — methods, status codes, headers, curl -v
module: networking
difficulty: beginner
order: 2
estimatedMinutes: 45
prerequisites: [dns]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc9110
  - https://developer.mozilla.org/en-US/docs/Web/HTTP/Status
  - https://curl.se/docs/manpage.html
  - https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl
lastVerified: 2026-12-11
---

## 1. What is it?

**HTTP** web aur REST APIs ki application-layer bhasha hai. Client **request** bhejta hai, server **response** deta hai. Dono mein:

- **Start line** — request: `GET /api/employees HTTP/1.1`; response: `HTTP/1.1 200 OK`
- **Headers** — `Host`, `Content-Type`, `Authorization`, `Location`, `Cache-Control`...
- **Body** — JSON, HTML, file (optional)

**HTTPS** = HTTP + **TLS** encryption (port 443) — data beech mein koi padh/badal na sake, aur server ki identity certificate se verify ho (TLS lesson).

**Versions:** HTTP/1.1 (text, sabse common), HTTP/2 (binary, ek connection pe multiplexing — gRPC isi pe), HTTP/3 (QUIC, UDP pe). Kestrel (ASP.NET Core) teeno support karta hai (configuration ke hisaab se).

Status code families:

| Range | Matlab | Examples |
| --- | --- | --- |
| 1xx | Informational | 101 Switching Protocols (WebSockets) |
| 2xx | Success | 200 OK, 201 Created, 204 No Content |
| 3xx | Redirect | 301 Moved Permanently, 302 Found, 304 Not Modified |
| 4xx | Client ki galti | 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict, 415 Unsupported Media Type, 429 Too Many Requests |
| 5xx | Server ki galti | 500 Internal Server Error, 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout |

## 2. Why do we need it?

- EMS API, health checks, Kubernetes probes, load balancers, Prometheus scraping — sab HTTP.
- Monitoring alerts status codes pe: 5xx rate badha = incident; 4xx badha = client/bug ya attack.
- 502/503/504 load balancers/proxies ke errors — inka matlab samajhna incident mein critical.
- `curl -v` DevOps ka sabse useful debugging command hai: DNS, TCP connect, TLS, request, response — sab ek output mein.

## 3. What problem does it solve?

1. **Standard client-server contract** — kisi bhi language/client se same API.
2. **Errors ka saaf signal** — status codes.
3. **Metadata** — headers (content type, auth, caching, tracing IDs).
4. **Security in transit** — HTTPS.

## 4. Simple Hinglish explanation

HTTP ko **restaurant order** samjho:

- **Method** = kya chahiye: `GET` (menu dekhna/padhna), `POST` (naya order), `PUT` (order poora badalna), `PATCH` (thoda badlav), `DELETE` (cancel).
- **URL path** = kis cheez ke baare mein: `/api/employees/42`.
- **Headers** = order slip ke notes: "JSON mein chahiye" (`Accept`), "main ye bhej raha JSON hai" (`Content-Type`), "mera member card" (`Authorization`).
- **Status code** = waiter ka jawab: 200 "ye lo", 201 "naya order ban gaya, token no. 3" (`Location`), 404 "ye dish menu mein nahi", 400 "order slip adhoori", 415 "ye format nahi samajhte", 500 "kitchen mein gadbad".

**Proxy errors (bahut important):**

- **502 Bad Gateway** — beech wala (load balancer/nginx) backend se galat/no response laaya (backend crash, connection refused).
- **503 Service Unavailable** — service abhi available nahi (overload, maintenance, koi healthy backend nahi).
- **504 Gateway Timeout** — proxy ne backend ka jawab time pe nahi paaya (slow query!).

**Idempotent:** GET, PUT, DELETE ko dobara bhejne se result same — retries safe. POST nahi (do baar = do employees).

## 5. Normal-life example

```analogy
Restaurant (normal life)                    → HTTP
"Menu dikhao" / "naya order" / "cancel"     → GET / POST / DELETE
Table number + dish                         → URL path
Order slip ke notes                         → Headers
Khaana                                      → Body
"Ye lo" / "order ban gaya, token 3"         → 200 / 201 + Location
"Menu mein nahi"                            → 404
"Slip adhoori"                              → 400
"Kitchen mein aag"                          → 500
Waiter: "kitchen jawab nahi de raha"        → 502 / 504 (proxy)
Sealed, tamper-proof dabba                  → HTTPS (TLS)
```

Farak: restaurant mein waiter yaad rakhta hai aap kaun ho; HTTP **stateless** hai — har request apni pehchaan (cookie/token) khud le ke aati hai.

## 6. Software development example

ASP.NET Core EMS API (Visual Studio module) ke endpoints aur unke status codes:

| Request | Response |
| --- | --- |
| `GET /api/employees` | 200 + JSON list |
| `GET /api/employees/42` (nahi hai) | 404 |
| `POST /api/employees` valid JSON | 201 + `Location: /api/employees/3` |
| `POST` bina `fullName` | 400 (validation ProblemDetails) |
| `POST` bina `Content-Type: application/json` | 415 |
| Server exception | 500 |

Lab mein `app` (10.0.1.10:8080) pe ek chhoti **fake EMS API** (Python, asli ASP.NET Core nahi) chalayi jo yahi behaviour deti hai, taaki HTTP ko network level pe dekh sakein. `db` machine se DNS naam (`api.ems.internal`) se call kiya.

HTTPS redirect ASP.NET Core mein:

```csharp
app.UseHsts();              // production: browser ko "sirf HTTPS" yaad rakhwana
app.UseHttpsRedirection();  // http → https 307/308 redirect
```

(Container ke peeche TLS aksar load balancer / ingress pe terminate hota hai — TLS aur load balancer lessons.)

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant C as curl (db)
    participant D as DNS 10.0.1.1
    participant A as EMS API 10.0.1.10:8080
    C->>D: api.ems.internal?
    D-->>C: 10.0.1.10
    C->>A: TCP connect (handshake)
    C->>A: POST /api/employees<br/>Content-Type: application/json<br/>{"fullName":"Amit Verma"}
    A-->>C: HTTP/1.1 201 Created<br/>Location: /api/employees/3<br/>{"id":3,...}
    Note over C,A: HTTPS mein TCP ke baad TLS handshake, phir yahi HTTP encrypted
```

Ek HTTP call ke peeche DNS lookup, TCP handshake, (HTTPS mein TLS), phir request/response hota hai. `curl -v` ye saare steps dikhata hai.

## 8. Step-by-step working process

API call debug ka flow (`curl -v` ke output ke hisaab se):

1. `* Host ... was resolved` → DNS theek.
2. `* Trying IP:port...` / `Connected to` → TCP theek (warna refused/timeout).
3. (HTTPS) `SSL connection using TLS...` → TLS theek (warna certificate error).
4. `> GET /path` → humne kya bheja (method, headers).
5. `< HTTP/1.1 200` → server ka status; headers.
6. Body → app ka jawab / error details (ProblemDetails).

Har step pe fail hone ka matlab alag team/fix.

## 9. Installation and configuration

`curl` Ubuntu aur Windows 10/11 dono mein built-in (PowerShell mein `curl.exe` likho — `curl` alias Invoke-WebRequest hai). Visual Studio mein `.http` files (VS module).

Useful curl flags:

| Flag | Kaam |
| --- | --- |
| `-i` | Response headers bhi |
| `-v` | Poori conversation (debug) |
| `-s` | Progress meter band |
| `-o /dev/null -w "%{http_code}"` | Sirf status code |
| `-X POST -H "..." -d '...'` | Method, header, body |
| `-L` | Redirects follow |
| `-m 5` | Max 5 sec |
| `-k` | TLS verify skip (sirf debug, kabhi scripts mein nahi) |

## 10. Practical commands and code

```terminal
$ sudo ip netns exec db curl -s -i http://api.ems.internal:8080/api/employees
$ sudo ip netns exec db curl -s -o /dev/null -w "%{http_code}\n" http://api.ems.internal:8080/api/employees/42
$ sudo ip netns exec db curl -s -i -X POST http://api.ems.internal:8080/api/employees -H "Content-Type: application/json" -d '{"fullName":"Amit Verma","department":"Finance"}'
$ sudo ip netns exec db curl -v -s -o /dev/null http://api.ems.internal:8080/health
```

```code-explain
curl -s -i -X POST <url> -H "Content-Type: application/json" -d '{...}'
1. -s                         → silent (progress meter nahi)
2. -i                         → response headers bhi print
3. -X POST                    → method (-d dene pe curl default POST hi karta hai)
4. -H "Content-Type: ..."     → body ka format batao (bina iske 415)
5. -d '{...}'                 → request body
```

## 11. Expected output

(Response body ke end mein newline nahi hoti, isliye recording mein agla `$` usi line pe tha — yahan padhne ke liye line break daala hai.)

```terminal
#! recorded: Linux netns lab, lab ki fake EMS API (Python) on 10.0.1.10:8080, 11 Dec 2026
$ sudo ip netns exec db curl -s -i http://api.ems.internal:8080/api/employees
HTTP/1.1 200 OK
Server: EmsApi/1.0 
Date: Fri, 11 Dec 2026 05:46:45 GMT
Content-Type: application/json
Content-Length: 116
X-Served-By: app

[{"id": 1, "fullName": "Ravi Kumar", "department": "IT"}, {"id": 2, "fullName": "Priya Sharma", "department": "HR"}]
$ sudo ip netns exec db curl -s -o /dev/null -w "%{http_code}\n" http://api.ems.internal:8080/api/employees/42
404
$ sudo ip netns exec db curl -s -w "\n%{http_code}\n" http://api.ems.internal:8080/api/crash
{"title": "Internal Server Error", "status": 500}
500
$ sudo ip netns exec db curl -s -i -X POST http://api.ems.internal:8080/api/employees -H "Content-Type: application/json" -d '{"fullName":"Amit Verma","department":"Finance"}'
HTTP/1.1 201 Created
Server: EmsApi/1.0 
Date: Fri, 11 Dec 2026 05:46:45 GMT
Content-Type: application/json
Content-Length: 60
X-Served-By: app
Location: /api/employees/3

{"id": 3, "fullName": "Amit Verma", "department": "Finance"}
$ sudo ip netns exec db curl -s -w "\n%{http_code}\n" -X POST http://api.ems.internal:8080/api/employees -H "Content-Type: application/json" -d '{"department":"Finance"}'
{"title": "One or more validation errors occurred.", "status": 400, "errors": {"FullName": ["The FullName field is required."]}}
400
$ sudo ip netns exec db curl -s -o /dev/null -w "%{http_code}\n" -X POST http://api.ems.internal:8080/api/employees -d 'fullName=Amit'
415
$ sudo ip netns exec db curl -v -s -o /dev/null http://api.ems.internal:8080/health
* Host api.ems.internal:8080 was resolved.
* IPv6: (none)
* IPv4: 10.0.1.10
*   Trying 10.0.1.10:8080...
* Connected to api.ems.internal (10.0.1.10) port 8080
> GET /health HTTP/1.1
> Host: api.ems.internal:8080
> User-Agent: curl/8.5.0
> Accept: */*
> 
< HTTP/1.1 200 OK
< Server: EmsApi/1.0 
< Date: Fri, 11 Dec 2026 05:46:45 GMT
< Content-Type: text/plain
< Content-Length: 7
< X-Served-By: app
< 
{ [7 bytes data]
* Connection #0 to host api.ems.internal left intact
```

`-v` mein: `*` = curl ki info (DNS, connect), `>` = humari request, `<` = server ka response. Last 415 isliye kyunki `-d` bina header ke curl `Content-Type: application/x-www-form-urlencoded` bhejta hai. (Ye recording mein lab server ko HTTP/1.0 se HTTP/1.1 pe set karna pada — Python ka default 1.0 tha; Kestrel 1.1/2 bolta hai.)

## 12. Common errors and solutions

```callout-mistake
Galti: Har error pe 200 ke andar `{"success": false}` bhejna
Kyun: Load balancers, monitoring, retries status code dekhte hain — sab "healthy" maan lete.
Solution: Sahi status codes (400/404/409/500); body mein ProblemDetails.
```

```callout-mistake
Problem: 502 Bad Gateway (nginx / Azure App Gateway / ingress)
Kyun: Proxy backend tak connect nahi kar paaya ya backend ne connection tod diya (app crashed, galat port, backend HTTPS vs HTTP mismatch).
Solution: Proxy ke logs + backend health; proxy machine se backend pe `curl -v http://backend:port/health`.
```

```callout-mistake
Problem: 504 Gateway Timeout sirf ek endpoint pe
Kyun: Backend slow (DB query) aur proxy ka timeout chhota.
Solution: Query optimize (profiling), async/background jobs; timeouts consciously tune karo (blindly badhana fix nahi).
```

```callout-mistake
Galti: Scripts mein `curl -k` (TLS verify off)
Kyun: Man-in-the-middle se protection khatam; galat certificate bhi chal jaata.
Solution: Sahi CA bundle (`--cacert`) ya certificate fix (TLS lesson).
```

## 13. Industry-level usage

- REST + JSON (aur gRPC HTTP/2 pe) microservices ki standard.
- API gateways / ingress — routing by host/path, rate limiting (429), auth.
- Observability: request rate, error rate (5xx), latency (p95/p99) — RED metrics (Prometheus module).
- Correlation IDs headers (`traceparent` — W3C Trace Context) distributed tracing ke liye.
- HTTPS everywhere; HSTS; HTTP sirf redirect ke liye.

## 14. Best practices

- Sahi methods aur status codes; ProblemDetails for errors.
- `Content-Type` hamesha sahi.
- Idempotency soch ke retries (POST pe idempotency keys).
- HTTPS + HSTS; internal traffic bhi encrypt jahan possible.
- Timeouts har client call pe (HttpClient ka default lamba hota hai).
- Debug ke liye `curl -v`; scripts mein `-sS --fail` aur `-m`.

## 15. Beginner interview questions

### Q1. GET aur POST mein farak?
GET data padhne ke liye (body nahi, idempotent, cacheable); POST naya resource banane/action ke liye (body ke saath, idempotent nahi).

### Q2. 401 aur 403 mein farak?
401 = authentication nahi/galat (kaun ho pata nahi); 403 = pehchaan liya lekin permission nahi.

### Q3. 201 Created ke saath kaunsa header?
`Location` — naye resource ka URL.

### Q4. HTTP aur HTTPS mein farak?
HTTPS = HTTP over TLS — encryption, integrity aur server identity verification; default port 443.

## 16. Advanced interview questions

### Q1. 502, 503, 504 mein farak aur kahan se aate hain?
Teeno aksar proxies/load balancers se: 502 backend se invalid/no response (connection refused/reset); 503 service unavailable (koi healthy backend nahi, overload, maintenance); 504 backend ne timeout ke andar jawab nahi diya.

### Q2. Idempotency kyun important hai retries mein?
Network failures pe client ko pata nahi request pahunchi ya nahi; idempotent methods (GET/PUT/DELETE) dobara bhejne se side effects double nahi hote; POST ke liye idempotency key header se server duplicate pehchanta hai.

### Q3. HTTP/2 ka fayda aur gRPC se relation?
Ek TCP connection pe multiple streams (multiplexing), header compression, binary framing — kam latency; gRPC HTTP/2 pe banta hai (streaming support).

### Q4. `curl -v` output se kaise pata karoge problem DNS, TCP, TLS ya app mein hai?
"Could not resolve host" = DNS; "Trying..." ke baad refused/timeout = TCP/network; SSL/certificate errors = TLS; `< HTTP/1.1 5xx/4xx` = app/proxy level.

## 17. Hands-on assignment

- [ ] EMS API (Visual Studio module) local chala ke saare 6 status codes curl se reproduce karo (200, 201, 400, 404, 415, 500)
- [ ] `curl -v` ka output padh ke DNS / TCP / request / response hisse mark karo
- [ ] `-d` ke saath bina Content-Type bhej ke 415 dekho, phir header add karo
- [ ] Browser DevTools → Network tab mein ek request ke headers dekho
- [ ] 502 / 503 / 504 ke liye ek-ek realistic EMS scenario likho
- [ ] Health check script (Linux module) ko `-sS --fail -m 5` ke saath update karo

## 18. Revision notes

- HTTP: method + path + headers + body; response: status + headers + body
- Methods: GET, POST, PUT, PATCH, DELETE; idempotent: GET/PUT/DELETE
- Codes: 200, 201 (+Location), 204, 301/302, 400, 401, 403, 404, 409, 415, 429, 500, 502, 503, 504
- 5xx proxy: 502 bad backend response, 503 unavailable, 504 timeout
- HTTPS = HTTP + TLS (443); HSTS
- `curl -i`, `-v`, `-s`, `-w "%{http_code}"`, `-X -H -d`, `-m`; `-k` scripts mein nahi
- HTTP stateless; auth tokens/cookies har request mein
- HTTP/2 multiplexing (gRPC), HTTP/3 QUIC
