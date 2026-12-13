---
slug: docker-security
title: Docker security — production containers ko safe banana
module: docker
difficulty: advanced
order: 2
estimatedMinutes: 55
prerequisites: [multi-stage-builds-and-image-optimization, docker-networks]
projectStep: null
officialDocs:
  - https://docs.docker.com/engine/security/
  - https://docs.docker.com/build/building/secrets/
  - https://docs.docker.com/reference/cli/docker/scout/cves/
  - https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/8.0/app-user
lastVerified: 2026-12-10
---

## 1. What is it?

**Container security** ka matlab hai image banane se lekar container chalane tak har step pe risk kam karna. Isko layers mein socho:

1. **Image security** — trusted base image, kam packages, vulnerability scanning, koi secret image mein nahi.
2. **Build security** — build secrets safe tareeke se, dependencies verified.
3. **Runtime security** — non-root user, read-only filesystem, extra Linux capabilities band, resource limits, minimum ports/networks.
4. **Supply chain** — kaunsi image deploy ho rahi hai uska pakka pata (tags/digests, signing).

Ye "defense in depth" hai: ek layer toot bhi jaye to baaki layers attacker ko rokti hain.

## 2. Why do we need it?

Container "isolated" hai, lekin pichhle lessons mein dekha ki saare containers ek hi kernel share karte hain. Agar:

- app mein vulnerability hai (jaise ek outdated NuGet package),
- container root user se chal raha hai,
- aur image mein shell + curl hai,

to attacker app ke through container mein ghus ke tools download kar sakta hai, secrets padh sakta hai, aur kernel bug mile to host tak pahunch sakta hai. Banking, insurance jaisi enterprise companies (jahan DB2 / SQL Server pe sensitive data hota hai) mein security review ke bina production deploy hota hi nahi.

## 3. What problem does it solve?

1. **Privilege escalation** — non-root + dropped capabilities se attacker ke paas kam power.
2. **Secret leakage** — image layers ya env variables mein passwords hone se registry access wala koi bhi padh sakta hai.
3. **Known vulnerabilities** — scanning se pata chalta hai kaunse packages patch karne hain.
4. **Tampering** — read-only filesystem se attacker files modify karke persist nahi kar sakta.
5. **Noisy neighbour / DoS** — memory/CPU limits se ek container poora host nahi kha sakta.

## 4. Simple Hinglish explanation

Container ko ek **bank ka cashier cabin** samjho:

- **Non-root user** = cashier ke paas sirf cash drawer ki chaabi hai, poore bank ki master key nahi.
- **Read-only filesystem** = cabin ke documents laminated hain — koi badal nahi sakta, sirf ek chhota scratch pad (tmpfs) hai.
- **Capabilities drop** = cashier ko vault kholne, CCTV band karne jaise special powers nahi.
- **Secrets management** = PIN cashier ke desk pe likha nahi hota; zaroorat pe secure system se aata hai.
- **Image scanning** = cabin ka furniture aur locks lagane se pehle quality check.
- **Resource limits** = ek cashier poore bank ki line pe kabza nahi kar sakta.

Linux **capabilities**: root ki powers ko chhote tukdon mein baanta gaya hai (jaise `NET_BIND_SERVICE` = 1024 se neeche ports pe bind, `SYS_ADMIN` = bahut saari admin powers). Docker default mein kuch capabilities deta hai; `--cap-drop ALL` sab hata deta hai. ASP.NET Core app port 8080 pe sunti hai, isliye usse koi special capability nahi chahiye.

## 5. Normal-life example

```analogy
Bank cabin (normal life)                    → Container security control
Sirf drawer ki chaabi                       → Non-root user (USER $APP_UID)
Laminated documents                         → --read-only filesystem
Chhota scratch pad                          → --tmpfs /tmp
Special powers wapas lena                   → --cap-drop ALL
"Promotion mat lena" rule                   → --security-opt no-new-privileges
PIN secure system se                        → Secrets (Key Vault, Kubernetes Secret, BuildKit secret)
Furniture ka quality check                  → Image vulnerability scan
Ek cashier ki seemit line                   → --memory / --cpus limits
```

Analogy ka farak: bank mein ek galat cashier pakda ja sakta hai; container mein attack automated aur fast hota hai, isliye controls pehle se lagane padte hain, baad mein nahi.

## 6. Software development example

EMS API ko production-style hardened tareeke se chalana:

```bash
docker run -d --name ems-api \
  --read-only \
  --tmpfs /tmp \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --memory 512m --cpus 1 \
  --network ems-net \
  -p 127.0.0.1:5000:8080 \
  --env-file ems-prod.env \
  ems-api:optimised
```

Aur Dockerfile / code side pe:

- Final image `aspnet:10.0-noble-chiseled-extra` (non-root, no shell).
- `appsettings.json` mein koi password nahi; connection string environment / secret store se.
- App logs stdout pe likhti hai (read-only filesystem ki wajah se files mein nahi likh sakti — aur likhna bhi nahi chahiye).
- NuGet packages updated; `dotnet list package --vulnerable` CI mein.

Kubernetes / Azure mein yahi settings YAML mein aati hain (`securityContext: runAsNonRoot, readOnlyRootFilesystem, allowPrivilegeEscalation: false, capabilities.drop: [ALL]`) — Module 7.

## 7. Architecture diagram

```mermaid
flowchart TB
    subgraph Build["Build time"]
        BI["Trusted base image<br/>(mcr.microsoft.com, pinned tag/digest)"]
        BS["BuildKit secret mount<br/>(private NuGet token)"]
        SC["Image scan<br/>(docker scout cves)"]
        BI --> IMG["ems-api image"]
        BS --> IMG
        IMG --> SC
    end
    subgraph Registry["Registry"]
        R[("Private ACR<br/>access control")]
    end
    subgraph Run["Runtime"]
        C["Container<br/>non-root, --read-only, --cap-drop ALL,<br/>no-new-privileges, memory/cpu limits"]
        S["Secrets at runtime<br/>(env file / Key Vault / K8s Secret)"]
        N["Private network<br/>DB port not published"]
        S --> C
        C --> N
    end
    SC -- "pass" --> R --> C
```

Security har stage pe hai: build mein trusted base + secret mounts + scan; registry mein private access; runtime pe hardened container, secrets bahar se, aur private network.

## 8. Step-by-step working process

Production container ka security checklist (order mein):

1. **Base image** — official (Microsoft) image, specific tag; chiseled/distroless preferred.
2. **Dependencies** — NuGet packages updated; vulnerable packages check (`dotnet list package --vulnerable`).
3. **Build secrets** — BuildKit `--secret` se; ARG/ENV/COPY mein kabhi nahi.
4. **Scan** — `docker scout cves` (ya Trivy, Defender for Containers); Critical/High pe build fail.
5. **Non-root** — `USER $APP_UID` (chiseled mein default).
6. **Runtime flags** — read-only rootfs, tmpfs for /tmp, cap-drop ALL, no-new-privileges, limits.
7. **Network** — sirf zaroori ports; DB private; localhost binding dev mein.
8. **Runtime secrets** — secret store se; logs mein print nahi.
9. **Rebuild regularly** — base image patches ke liye.

## 9. Installation and configuration

Docker Scout CLI Docker Desktop mein included hai. Sign in (`docker login`) ke baad:

```powershell
docker scout quickview ems-api:optimised
docker scout cves ems-api:optimised --only-severity critical,high
```

.NET side ka vulnerability check (Visual Studio Developer PowerShell mein, solution folder se):

```powershell
dotnet list package --vulnerable --include-transitive
```

BuildKit secret ka example (private NuGet feed):

```dockerfile
RUN --mount=type=secret,id=nugetconfig,target=/root/.nuget/NuGet/NuGet.Config \
    dotnet restore src/Ems.Api/Ems.Api.csproj
```

```powershell
docker build --secret id=nugetconfig,src=$env:APPDATA\NuGet\NuGet.Config -f src/Ems.Api/Dockerfile -t ems-api:secure .
```

NuGet.Config sirf us RUN step ke time milta hai, kisi layer mein save nahi hota.

## 10. Practical commands and code

Root vs non-root compare:

```terminal
$ docker run --rm alpine id
$ docker run --rm --user 1654 alpine id
```

Read-only filesystem test:

```terminal
$ docker run --rm --read-only alpine sh -c "touch /test.txt"
$ docker run --rm --read-only --tmpfs /tmp alpine sh -c "touch /tmp/ok.txt && echo tmp-writable"
```

```code-explain
docker run --rm --read-only --tmpfs /tmp alpine sh -c "touch /tmp/ok.txt && echo tmp-writable"
1. --read-only  → container ka root filesystem read-only
2. --tmpfs /tmp → /tmp pe memory-based writable mount (temporary files ke liye)
3. touch /tmp/ok.txt → /tmp mein likhna allowed
4. pehla command (bina tmpfs, / pe likhna) fail hoga
```

Capabilities:

```terminal
$ docker run --rm --cap-drop ALL --security-opt no-new-privileges alpine sh -c "id && echo hardened"
```

Secrets image history mein dikhte hain — galat tareeka samjho (sirf demo ke liye, real secret mat use karna):

```terminal
$ docker history --no-trunc ems-api:bad-example
```

Agar Dockerfile mein `ENV DB_PASSWORD=...` ya `ARG` se password diya tha, to history mein wo dikh jayega.

Scan:

```terminal
$ docker scout cves ems-api:optimised --only-severity critical,high
```

## 11. Expected output

`docker run --rm alpine id`:

```text
uid=0(root) gid=0(root) groups=0(root),...
```

`--user 1654` ke saath:

```text
uid=1654 gid=0(root)
```

(Alpine mein 1654 naam ka user nahi hai, isliye sirf number; .NET images mein ye `app` user hai.)

Read-only test:

```text
touch: /test.txt: Read-only file system
```

aur tmpfs wala:

```text
tmp-writable
```

`docker scout cves ... --only-severity critical,high` ya to "No vulnerable package detected" jaisa message dega, ya packages ki list CVE IDs, severity aur fixed version ke saath — results image aur date pe depend karte hain.

## 12. Common errors and solutions

```callout-mistake
Error: --read-only ke saath ASP.NET Core start fail / "Read-only file system" errors
Kyun: App ya koi library disk pe likh rahi hai (temp files, logs, Data Protection keys).
Solution: `--tmpfs /tmp` do; logs stdout pe; Data Protection keys ke liye persistent store (Azure Blob / Redis / volume) configure karo, warna restart pe cookies/antiforgery tokens invalid ho jaayenge.
```

```callout-mistake
Error: Non-root container mein "Permission denied" volume pe likhte waqt
Kyun: Volume / folder root ka owned hai, app UID 1654 hai.
Solution: Dockerfile mein `COPY --chown=$APP_UID` ya volume ki ownership theek karo; root pe wapas switch mat karo.
```

```callout-mistake
Galti: "Scan mein 0 Critical hai, to image secure hai"
Kyun: Scanner sirf known CVEs dekhta hai — app ke apne code bugs, misconfiguration, leaked secrets nahi.
Solution: Scanning + SAST (SonarQube, Module 5) + secret scanning + runtime hardening — sab saath.
```

```callout-mistake
Galti: `--privileged` flag se "permission problem" fix karna
Kyun: Privileged container ko host ke almost saare devices aur capabilities mil jaate hain — isolation lagbhag khatam.
Solution: Exact zaroori capability `--cap-add` se do (bahut rare), ya design badlo. Production mein privileged nahi.
```

## 13. Industry-level usage

- Kubernetes clusters mein **Pod Security Standards** (restricted profile) / Azure Policy root containers aur privileged pods ko block karti hain.
- Registries mein continuous scanning (Microsoft Defender for Containers + ACR) — nayi CVE publish hone pe purani images ke liye bhi alert.
- Image **signing** (Notation / Cosign) aur admission policies: sirf signed images cluster mein chal sakti hain.
- Secrets: Azure Key Vault + managed identity (password hi nahi), Kubernetes Secrets (encryption at rest ke saath), CSI secret store driver.
- **SBOM** (Software Bill of Materials) generate karna compliance ke liye — kaunse packages image mein hain.

## 14. Best practices

- Non-root hamesha (`USER $APP_UID` / chiseled default).
- `--read-only` + `--tmpfs /tmp`, `--cap-drop ALL`, `no-new-privileges` — aur Kubernetes `securityContext` mein same.
- Secrets kabhi image, ARG, ENV (Dockerfile) ya Git mein nahi.
- CI mein scan gate (Critical/High) aur `dotnet list package --vulnerable`.
- Trusted, pinned base images; regularly rebuild.
- `--privileged` aur Docker socket (`/var/run/docker.sock`) mount kabhi nahi — socket mount = host ka root access.
- Memory/CPU limits har container pe.

## 15. Beginner interview questions

### Q1. Container ko root user se kyun nahi chalana chahiye?
Agar app compromise hui to attacker ko container mein root milta hai, jisse escape aur damage ka risk badhta hai. Non-root principle of least privilege hai.

### Q2. Secrets ko Dockerfile mein ENV se kyun nahi dena chahiye?
Image metadata aur history mein value dikhti hai; registry access wala koi bhi image se nikal sakta hai.

### Q3. Image vulnerability scanning kya hai?
Image ke OS packages aur libraries ko known CVE databases se match karna, taaki pata chale kya patch karna hai — jaise `docker scout cves`.

### Q4. `--read-only` flag kya karta hai?
Container ka root filesystem read-only bana deta hai; attacker ya bug files modify nahi kar sakta.

## 16. Advanced interview questions

### Q1. Linux capabilities kya hain aur `--cap-drop ALL` kyun recommended hai?
Root ki powers ko granular permissions mein baanta gaya hai (NET_ADMIN, SYS_ADMIN, CHOWN wagairah). Docker default mein kuch deta hai. Sab drop karke sirf zaroori add karna attack surface kam karta hai — ASP.NET Core app (port 8080) ko aam taur pe koi capability nahi chahiye.

### Q2. Docker socket container mein mount karna dangerous kyun hai?
`/var/run/docker.sock` se container Docker Engine ko control kar sakta hai — naya privileged container chala ke host filesystem mount kar sakta hai. Practically host ka root access.

### Q3. Build-time aur runtime secrets ko kaise handle karoge?
Build-time: BuildKit secret mounts (layer mein save nahi). Runtime: secret store (Key Vault + managed identity, Kubernetes Secrets / CSI driver), env file sirf local dev mein; logs mein secrets mask.

### Q4. read-only filesystem ke saath ASP.NET Core Data Protection ka issue kya hai?
Data Protection default mein keys filesystem pe store karta hai. Read-only / ephemeral container mein keys restart pe kho jaati hain ya likhi nahi jaati, jisse auth cookies aur antiforgery tokens invalid hote hain. Keys ko shared persistent store (Blob, Redis, DB) mein rakhna aur Key Vault se protect karna chahiye.

## 17. Hands-on assignment

- [ ] `id`, `--read-only`, `--tmpfs`, `--cap-drop ALL` wale commands chala ke outputs notes mein likho
- [ ] EMS API ko hardened flags ke saath chalao; jo errors aayein unhe fix karo (tmpfs, logs) aur list banao
- [ ] `docker scout cves` se apni image scan karo; ek High finding ho to uska fixed version aur upgrade plan likho
- [ ] Solution pe `dotnet list package --vulnerable --include-transitive` chalao
- [ ] Ek "bad example" Dockerfile mein dummy secret ENV se daalo, `docker history --no-trunc` se dikhao ki wo leak hota hai — phir image delete karo

## 18. Revision notes

- Defense in depth: image + build + runtime + supply chain
- Non-root (`USER $APP_UID` / chiseled default)
- `--read-only` + `--tmpfs /tmp`; logs stdout pe
- `--cap-drop ALL` + `--security-opt no-new-privileges`
- `--privileged` aur docker.sock mount kabhi nahi
- Secrets: build pe BuildKit secret, runtime pe Key Vault / K8s Secret; ENV/ARG/Git mein nahi
- Scan: `docker scout cves`, `dotnet list package --vulnerable`; scan sab kuch nahi pakadta
- Resource limits har container pe
- Kubernetes mein same: securityContext + Pod Security Standards
