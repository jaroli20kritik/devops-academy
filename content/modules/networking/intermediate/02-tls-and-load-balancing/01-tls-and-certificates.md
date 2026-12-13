---
slug: tls-and-certificates
title: TLS aur certificates — HTTPS kaise trust banata hai
module: networking
difficulty: intermediate
order: 1
estimatedMinutes: 55
prerequisites: [http-and-https, dns]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc8446
  - https://letsencrypt.org/docs/cert-lifetimes/
  - https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/
  - https://learn.microsoft.com/en-us/aspnet/core/security/docker-https
lastVerified: 2026-12-11
---

## 1. What is it?

**TLS (Transport Layer Security)** TCP ke upar encryption layer hai. HTTPS = HTTP over TLS. TLS teen cheezein deta hai:

1. **Confidentiality** — beech mein koi data padh na sake.
2. **Integrity** — koi data badal na sake.
3. **Authentication** — server wahi hai jiska naam aapne maanga (certificate se).

**Certificate (X.509)** = server ki "digital ID card":

- **Subject / SAN (Subject Alternative Name)** — kin naamon ke liye valid (`api.ems.internal`). Browsers/clients naam SAN se match karte hain.
- **Issuer** — kis **Certificate Authority (CA)** ne sign kiya.
- **Validity** — `notBefore` / `notAfter`.
- **Public key** — server ke private key ka jodidaar.

**Chain of trust:** Root CA (OS/browser ke trust store mein) → (Intermediate CA) → server certificate. Client chain verify karta hai.

**Lifetimes (Dec 2026 status):** CA/Browser Forum ke ballot SC-081v3 ke hisaab se public TLS certificates ki maximum validity 15 March 2026 se 200 din, 15 March 2027 se 100 din, aur 15 March 2029 se 47 din hai. Let's Encrypt (free CA) default 90-din certificates deta hai aur February 2028 tak 45 din pe le jaane ki plan hai. Matlab: **automation (ACME, Key Vault auto-renew) zaroori hai**, manual renewal ab practical nahi.

Lab: humne apna chhota **"EMS Lab Root CA"** banaya, usse `api.ems.internal` ka certificate sign kiya, aur `app` pe nginx ko HTTPS (443) pe chalaya jo andar fake EMS API (8080) ko proxy karta hai.

## 2. Why do we need it?

- Public EMS site/API pe HTTPS mandatory (browsers HTTP ko "Not secure" dikhate hain; passwords/tokens plain text mein jaate).
- Internal traffic bhi encrypt (zero trust): API → SQL (`Encrypt=True`), service-to-service mTLS (service mesh).
- Certificate expiry production outages ka famous reason — lifetimes chhote ho rahe hain, isliye monitoring + automation.
- "SSL certificate problem" errors CI/CD, containers, corporate proxies mein roz aate hain — samajh ke fix karna chahiye, `-k` / `TrustServerCertificate=True` se chhupana nahi.

## 3. What problem does it solve?

1. **Eavesdropping** (public Wi-Fi, beech ke routers) → encryption.
2. **Man-in-the-middle / fake server** → certificate + trusted CA + naam match.
3. **Tampering** → integrity checks.
4. **Compliance** → encryption in transit requirements.

## 4. Simple Hinglish explanation

**Passport ka example:**

- Certificate = **passport**: naam (SAN), photo (public key), issuing authority (CA), expiry date.
- Root CA = **sarkar** jiske passports ko sab maante hain (OS/browser trust store mein pehle se).
- Self-signed / private CA = **apne mohalle ka banaya ID card** — mohalla (jinhone CA trust kiya) maanega, baaki duniya nahi.
- Verification = immigration officer check karta hai: (1) passport asli sarkar ka hai? (chain), (2) naam wahi hai jo aap bol rahe ho? (SAN match), (3) expire to nahi? (dates).

**TLS handshake (TLS 1.3, short):** client "hello + supported ciphers" → server "hello + certificate" → client certificate verify karta hai → dono ek shared secret banate hain → ab saari HTTP encrypted.

**TLS termination:** HTTPS kahan khatam hota hai — load balancer / ingress / nginx pe (wahan se backend tak HTTP ya phir se TLS). Lab mein nginx ne TLS terminate kiya aur backend ko `X-Forwarded-Proto: https` header bheja.

## 5. Normal-life example

```analogy
Passport (normal life)                      → TLS certificate
Passport pe naam                            → Subject / SAN (api.ems.internal)
Passport photo                              → Public key
Sarkar jo passport issue kare               → Certificate Authority (CA)
Sab desh sarkar ko maante hain              → Root CA OS/browser trust store mein
Mohalle ka ID card                          → Private / self-signed CA
Immigration check (asli? naam? expiry?)     → Chain + hostname + date verification
Expire passport pe travel nahi              → Expired certificate = connection fail
```

Farak: passport 10 saal chalta hai; public TLS certificates ab 200 din (aur aage 47 din) ke — isliye renewal haath se nahi, automation se.

## 6. Software development example

**Lab mein private CA + server certificate (openssl):**

```bash
# 1. Root CA (sirf lab / internal use)
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 365 -subj "/CN=EMS Lab Root CA"
# 2. Server key + CSR (certificate signing request)
openssl req -newkey rsa:2048 -nodes -keyout api.key -out api.csr -subj "/CN=api.ems.internal"
# 3. SAN extension (modern clients CN nahi, SAN dekhte hain)
printf "subjectAltName=DNS:api.ems.internal,DNS:www.ems.internal\nextendedKeyUsage=serverAuth\n" > api.ext
# 4. CA se sign (90 din)
openssl x509 -req -in api.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out api.crt -days 90 -extfile api.ext
```

nginx TLS config (core):

```nginx
server {
  listen 443 ssl;
  server_name api.ems.internal;
  ssl_certificate     /etc/ems/tls/api.crt;
  ssl_certificate_key /etc/ems/tls/api.key;
  ssl_protocols TLSv1.2 TLSv1.3;
  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

**Production mein:** public site ke liye Let's Encrypt (cert-manager Kubernetes mein, ya Azure managed certificates / App Service managed certs / Key Vault auto-renew). Private CA ki private key (`ca.key`) bahut sensitive — Key Vault / HSM mein.

**ASP.NET Core local dev:** `dotnet dev-certs https --trust` (Windows) — development-only certificate.

**SQL connection:** `Encrypt=True;TrustServerCertificate=False` production mein (server cert trusted CA se) — `TrustServerCertificate=True` sirf local dev containers ke liye.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant C as curl (db) — trust: ca.crt
    participant N as nginx :443 (app) — api.crt + api.key
    participant A as EMS API :8080 (app)
    C->>N: TCP + ClientHello (SNI: api.ems.internal)
    N-->>C: ServerHello + certificate (CN/SAN api.ems.internal, issuer EMS Lab Root CA)
    C->>C: verify: chain → ca.crt ✔, naam SAN match ✔, dates ✔
    C->>N: encrypted HTTP: GET /whoami
    N->>A: HTTP (TLS terminated) + X-Forwarded-For / X-Forwarded-Proto
    A-->>N: JSON
    N-->>C: encrypted response
```

Client server ka certificate apne trusted CA se verify karta hai, naam match aur expiry check karta hai, phir encrypted channel banta hai. nginx TLS terminate karke backend ko plain HTTP bhejta hai aur original client info headers mein deta hai.

## 8. Step-by-step working process

TLS error debug:

1. `curl -v https://host/` — error message padho (unknown issuer / name mismatch / expired).
2. `openssl s_client -connect host:443 -servername host` — handshake, protocol, chain, verify result.
3. Certificate details: `openssl x509 -in cert.crt -noout -subject -issuer -dates -ext subjectAltName`.
4. **Unknown issuer** → client ke trust store mein CA nahi (private CA install karo / chain mein intermediate missing).
5. **Name mismatch** → URL ka host certificate ke SAN mein nahi (IP se call, galat domain).
6. **Expired** → renew; automation check karo.
7. Expiry monitoring: `openssl x509 -checkend <seconds>`, Prometheus blackbox exporter, Azure Key Vault alerts.

## 9. Installation and configuration

```bash
sudo apt install openssl ca-certificates
```

Private CA ko Linux trust store mein add karna (internal CA ke liye, Ubuntu):

```bash
sudo cp ca.crt /usr/local/share/ca-certificates/ems-lab-root-ca.crt
sudo update-ca-certificates
```

Docker image mein bhi same (Dockerfile mein copy + `update-ca-certificates`) — warna container ke andar HttpClient "untrusted root" dega.

Windows: certificate ko "Trusted Root Certification Authorities" mein import (`certlm.msc`) — sirf internal CA ke liye, company policy ke saath.

## 10. Practical commands and code

```terminal
$ openssl x509 -in api.crt -noout -subject -issuer -dates -ext subjectAltName
$ sudo ip netns exec db curl -sS https://api.ems.internal/health
$ sudo ip netns exec db curl -sS --cacert ca.crt https://api.ems.internal/health
$ sudo ip netns exec db curl -sS --cacert ca.crt https://10.0.1.10/health
$ sudo ip netns exec db openssl s_client -connect 10.0.1.10:443 -servername api.ems.internal -CAfile ca.crt -brief </dev/null
$ openssl x509 -in api.crt -noout -checkend $((30*24*3600))
```

```code-explain
openssl s_client -connect 10.0.1.10:443 -servername api.ems.internal -CAfile ca.crt -brief
1. s_client          → TLS client (raw handshake debugging)
2. -connect ip:port  → kahan connect karna hai
3. -servername       → SNI: kaunse naam ka certificate chahiye (ek IP pe kai sites)
4. -CAfile ca.crt    → is CA pe trust karo (verify ke liye)
5. -brief            → chhota summary (protocol, cipher, peer cert, verification)
```

## 11. Expected output

```terminal
#! recorded: OpenSSL 3.0 + nginx 1.24 + Linux netns lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ openssl x509 -req -in api.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out api.crt -days 90 -extfile api.ext
Certificate request self-signature ok
subject=CN = api.ems.internal
$ openssl x509 -in api.crt -noout -subject -issuer -dates -ext subjectAltName
subject=CN = api.ems.internal
issuer=CN = EMS Lab Root CA
notBefore=Dec 11 05:52:32 2026 GMT
notAfter=Mar 11 05:52:32 2027 GMT
X509v3 Subject Alternative Name: 
    DNS:api.ems.internal, DNS:www.ems.internal
$ sudo ip netns exec db curl -sS https://api.ems.internal/health
curl: (60) SSL certificate problem: unable to get local issuer certificate
More details here: https://curl.se/docs/sslcerts.html

curl failed to verify the legitimacy of the server and therefore could not
establish a secure connection to it. To learn more about this situation and
how to fix it, please visit the web page mentioned above.
$ sudo ip netns exec db curl -sS --cacert ca.crt https://api.ems.internal/health; echo
Healthy
$ sudo ip netns exec db curl -sS --cacert ca.crt https://10.0.1.10/health
curl: (60) SSL: no alternative certificate subject name matches target host name '10.0.1.10'
More details here: https://curl.se/docs/sslcerts.html

curl failed to verify the legitimacy of the server and therefore could not
establish a secure connection to it. To learn more about this situation and
how to fix it, please visit the web page mentioned above.
$ sudo ip netns exec db curl -sS --cacert ca.crt https://api.ems.internal/whoami; echo
{"servedBy": "app", "clientIp": "127.0.0.1", "xForwardedFor": "10.0.1.20"}
$ openssl x509 -in api.crt -noout -checkend $((30*24*3600)) && echo "30 din se zyada validity baaki"
Certificate will not expire
30 din se zyada validity baaki
$ sudo ip netns exec db openssl s_client -connect 10.0.1.10:443 -servername api.ems.internal -CAfile ca.crt -brief </dev/null 2>&1 | head -n 8
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: CN = api.ems.internal
Hash used: SHA256
Signature type: RSA-PSS
Verification: OK
Server Temp Key: X25519, 253 bits
```

`curl -v` ke TLS hisse (sirf relevant lines):

```terminal
#! recorded: curl 8.5 + Linux netns lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec db curl -sv --cacert ca.crt -o /dev/null https://api.ems.internal/health 2>&1 | grep -E 'SSL connection|subject:|issuer:|start date|expire date|subjectAltName|verify ok'
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / X25519 / RSASSA-PSS
*  subject: CN=api.ems.internal
*  start date: Dec 11 05:52:32 2026 GMT
*  expire date: Mar 11 05:52:32 2027 GMT
*  subjectAltName: host "api.ems.internal" matched cert's "api.ems.internal"
*  issuer: CN=EMS Lab Root CA
*  SSL certificate verify ok.
```

Padhna: bina `--cacert` → "unable to get local issuer" (hamara private CA system trust store mein nahi). IP se call → naam SAN mein nahi → mismatch. `/whoami` mein backend ko client IP `127.0.0.1` (nginx) dikha, asli client `X-Forwarded-For: 10.0.1.20` mein. (Is recording ke dauraan ek baat pakdi: workspace ke shell mein proxy env vars set the; `sudo` unhe reset karta hai, isliye `sudo` ke bina curl proxy ki taraf chala gaya tha — corporate networks mein `HTTPS_PROXY` / `NO_PROXY` bhi TLS errors ka common source hai.)

## 12. Common errors and solutions

```callout-mistake
Error: "unable to get local issuer certificate" / "self signed certificate in certificate chain"
Kyun: Client ko issuer CA trust nahi (private CA, corporate TLS inspection proxy, ya server ne intermediate chain nahi bheji).
Solution: Sahi CA trust store mein (update-ca-certificates / Dockerfile), server pe full chain configure; `-k` se chhupana nahi.
```

```callout-mistake
Error: "no alternative certificate subject name matches target host name"
Kyun: URL ka host certificate SAN mein nahi (IP se call, galat subdomain, internal vs external naam).
Solution: Sahi naam se call karo ya certificate mein woh naam SAN mein daalo.
```

```callout-mistake
Error: "certificate has expired" — production down
Kyun: Manual renewal bhool gaye.
Solution: Automation (ACME/cert-manager, Key Vault auto-renew), expiry monitoring alerts (30/14/7 din pehle).
```

```callout-mistake
Galti: Production connection string mein `TrustServerCertificate=True` / HttpClient mein certificate validation off
Kyun: "Error hata dene" ke liye — MITM protection khatam.
Solution: Proper trusted certificate; sirf local dev mein relax, aur clearly marked.
```

## 13. Industry-level usage

- Public: Let's Encrypt / commercial CAs, ACME automation; Kubernetes mein cert-manager; Azure: App Service managed certs, Front Door/App Gateway + Key Vault.
- Internal: private PKI (Azure Key Vault + internal CA, ya service mesh ka built-in CA for mTLS).
- Certificate inventory + expiry dashboards; short lifetimes (200 → 100 → 47 din) ke liye fully automated renewals.
- TLS 1.2+ only; TLS 1.0/1.1 disabled; strong ciphers; HSTS.

## 14. Best practices

- HTTPS everywhere; HTTP sirf redirect.
- Certificates mein SAN sahi; wildcard soch-samajh ke.
- Private keys Key Vault/secret stores mein, permissions 600, Git mein kabhi nahi.
- Renewal automate; expiry alerts.
- Full chain serve karo.
- Verification kabhi disable mat karo production mein.

## 15. Beginner interview questions

### Q1. TLS kya deta hai?
Encryption (confidentiality), integrity, aur server authentication (certificate se).

### Q2. Certificate Authority (CA) kya hai?
Trusted entity jo certificates sign karti hai; clients CA ke root certificate pe trust karke server certificates verify karte hain.

### Q3. SAN kya hai?
Subject Alternative Name — certificate jin hostnames ke liye valid hai; clients hostname SAN se match karte hain.

### Q4. HTTPS ka default port?
443.

## 16. Advanced interview questions

### Q1. TLS termination load balancer pe karne ke fayde/nuksaan?
Fayde: certificates ek jagah, backend pe CPU kam, L7 routing/WAF possible. Nuksaan: LB→backend traffic plain (zarurat ho to re-encrypt / end-to-end TLS), backend ko original scheme/client IP headers se pata chalta hai (X-Forwarded-*, ForwardedHeaders middleware).

### Q2. Certificate lifetimes chhote kyun kiye ja rahe hain aur DevOps pe asar?
Compromised/mis-issued certificates ka risk window kam, revocation pe kam dependence, crypto agility. Asar: manual renewal impossible-type — ACME/automated renewal, inventory, monitoring zaroori (public max 200 din Mar 2026 se, 100 din 2027, 47 din 2029).

### Q3. mTLS kya hai?
Mutual TLS — server bhi client se certificate maangta hai; dono taraf identity verify. Service meshes (Istio, Linkerd) service-to-service ke liye automatic mTLS dete hain.

### Q4. Container mein HttpClient "untrusted root" de raha jabki host pe chal raha — kyun?
Container ka apna trust store hai; host pe installed internal/corporate CA container image mein nahi. Fix: Dockerfile mein CA copy + update-ca-certificates (ya mount), image rebuild.

## 17. Hands-on assignment

- [ ] Upar ke openssl commands se apna lab CA aur `api.ems.internal` certificate banao
- [ ] `openssl x509 -text` se poora certificate padho (SAN, key usage, dates)
- [ ] nginx (WSL mein) ko HTTPS pe chala ke `curl -v` se teen cases dekho: no CA, with CA, galat hostname
- [ ] `openssl s_client` se kisi public site ka chain dekho (`-showcerts`, internet ho to)
- [ ] EMS ke liye certificate plan likho: public (Let's Encrypt/Azure managed), internal (private CA), renewal automation, monitoring
- [ ] `-checkend` se ek chhota expiry-check script banao jo 30 din se kam bachne pe exit 1 de

## 18. Revision notes

- TLS = encryption + integrity + authentication; HTTPS = HTTP over TLS (443)
- Certificate: subject/SAN, issuer (CA), validity, public key
- Chain: root CA (trust store) → intermediate → server cert
- Errors: unknown issuer, name mismatch, expired
- Tools: `openssl x509 -noout ...`, `openssl s_client -servername`, `curl -v --cacert`
- Termination at LB/ingress/nginx; X-Forwarded-Proto/For
- Lifetimes: public max 200 din (15 Mar 2026), 100 (2027), 47 (2029); Let's Encrypt 90 → 45 by Feb 2028 → automate
- `-k` / TrustServerCertificate=True production mein kabhi nahi
