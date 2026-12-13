---
slug: network-troubleshooting-toolkit
title: Network troubleshooting toolkit — layer-by-layer asli incidents
module: networking
difficulty: advanced
order: 2
estimatedMinutes: 55
prerequisites: [firewalls-and-security-groups, load-balancers-and-reverse-proxies, dns]
projectStep: null
officialDocs:
  - https://www.tcpdump.org/manpages/tcpdump.1.html
  - https://curl.se/docs/manpage.html
  - https://learn.microsoft.com/en-us/azure/network-watcher/network-watcher-overview
  - https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/
lastVerified: 2026-12-11
---

## 1. What is it?

Network troubleshooting ka matlab hai **andaaze ki jagah layer-by-layer saboot** ikattha karna. Har layer ka ek sawaal aur ek tool:

| Layer | Sawaal | Tools |
| --- | --- | --- |
| DNS | Naam sahi IP pe resolve ho raha? (app ke nazariye se) | `getent hosts`, `dig`, `nslookup` |
| L3 (IP/route) | Packet destination tak raasta? | `ip route`, `ping`, `traceroute`/`tracepath`, `mtr` |
| L4 (TCP/UDP) | Port pe connect hota hai? refused ya timeout? | `nc -zv`, `ss -tlnp` (server pe) |
| Packets | Packet pahuncha? jawab gaya? | `tcpdump` (dono sides) |
| TLS | Certificate trusted, naam match, expiry? | `curl -v`, `openssl s_client` |
| L7 (HTTP) | Status code kya, kaun de raha (app ya proxy)? | `curl -v`, `-w "%{http_code}"`, proxy logs |
| Firewalls | Kis rule ne drop kiya? | nft counters, NSG flow logs, IP flow verify |

Is lesson mein lab mein **do asli faults** banaye aur isi toolkit se diagnose kiye:

1. `client` → `https://api.ems.internal/health` = **502**.
2. `client` → `db.ems.internal:1433` = **timeout**.

## 2. Why do we need it?

On-call engineer ko 2 baje raat sunna padta hai: "API kaam nahi kar rahi". Bina method ke log galat team ko blame karte hain ("network ka issue hai", "DB down hai"), restarts karte hain, aur root cause chhoot jaata hai.

Structured approach se:

- 5–10 minute mein sahi layer pata chalti hai.
- Saboot (command outputs) ke saath sahi team ko escalate.
- Postmortem mein timeline aur evidence.
- Agli baar ke liye monitoring/alerts sudhaar.

## 3. What problem does it solve?

1. **Blame game** → evidence-based.
2. **Random restarts** → root cause fix.
3. **Long MTTR** (mean time to recover) → fast isolation.
4. **Missing knowledge** → runbook jo junior bhi follow kar sake.

## 4. Simple Hinglish explanation

Doctor ka **differential diagnosis** jaisa: bukhaar hai to seedha surgery nahi — temperature, blood test, X-ray, ek-ek karke possibilities khatam.

**Golden rules:**

- **Ek hi jagah se nahi, dono sides se dekho** — client kya bhej raha, server pe kya pahunch raha (tcpdump dono taraf).
- **Error ka text padho** — refused, timeout, could not resolve, certificate, 502 — har ek alag layer batata hai.
- **Kaun bol raha hai?** — 502 ka `Server: nginx` header = proxy ne diya, app ne nahi.
- **"Ping chalta hai" se kuch prove nahi hota** — port aur app alag cheez.
- **Recent change?** — deploy, firewall rule, certificate renewal, DNS change — 80% incidents kisi change ke baad.

**Quick map:**

| Symptom | Sabse pehle shak |
| --- | --- |
| `Could not resolve host` / NXDOMAIN | DNS / hosts file / private zone |
| `Network is unreachable` | Route missing |
| `Connection refused` (turant) | Service down / galat port / reject rule |
| Timeout | Firewall drop / NSG / route / host down |
| SSL certificate problem | Trust / naam / expiry |
| 502 | Proxy → backend connect fail |
| 504 | Backend slow (timeout) |
| 5xx with app headers | App bug / dependency |

## 5. Normal-life example

```analogy
Doctor (normal life)                          → Network troubleshooting
Lakshan (bukhaar)                             → Symptom (502, timeout)
Ek-ek test se possibilities khatam            → Layer-by-layer checks
Patient se poochhna "kal kya khaaya?"         → "Recent change kya hua?"
Blood report (saboot)                         → Command outputs, tcpdump
Galat dawai se pehle sahi diagnosis           → Restart se pehle root cause
Specialist ko report ke saath bhejna          → Evidence ke saath escalation
```

Farak: doctor ek patient dekhta hai; production mein ek symptom ke peeche kai components (DNS, LB, app, DB) — isliye "kaunsa component error de raha" sabse pehla sawaal.

## 6. Software development example

**Incident 1: `client` → `https://api.ems.internal/health` = 502**

1. DNS: `getent hosts api.ems.internal` → `10.0.1.10` ✔
2. TCP 443: `nc -zv api.ems.internal 443` → succeeded ✔
3. HTTP: `curl ... -w "%{http_code}"` → **502** (TLS bhi chal gaya, warna certificate error aata)
4. `app` machine pe: `ss -tlnp` → sirf nginx :443 sun raha, **8080 pe koi nahi** (backend API band)
5. nginx error log: `connect() failed (111: Connection refused) while connecting to upstream`
6. Fix: API process start → **200** ✔

**Incident 2: `client` → `db.ems.internal:1433` = timeout**

1. DNS ✔ (`10.0.1.20`), ping ✔ (to "network theek hai"?)
2. `nc -zv ... 1433` → **timed out** (refused nahi!) → filtering ka shak
3. `db` pe tcpdump: client ke **SYN pahunch rahe**, lekin koi SYN-ACK nahi (retransmit bhi dikha)
4. `ss -tln` → SQL (1433) sun raha hai ✔ → service theek, packet andar jaane nahi diya ja raha
5. Firewall: `policy drop`, 1433 sirf `10.0.1.10` (app) ke liye; "dropped" counter badh raha
6. Conclusion: by design — `client` ko DB access nahi chahiye. Agar chahiye to rule add (ticket + review).

## 7. Architecture diagram

```mermaid
flowchart TB
    S["Symptom"] --> DNS{"getent hosts:<br/>sahi IP?"}
    DNS -- "Nahi" --> F1["DNS / hosts / private zone fix"]
    DNS -- "Haan" --> TCP{"nc -zv host port"}
    TCP -- "refused" --> F2["server pe ss -tlnp:<br/>service down / galat port / reject"]
    TCP -- "timeout" --> F3["tcpdump dono sides:<br/>SYN pahuncha? → firewall/NSG/route"]
    TCP -- "connected" --> TLS{"HTTPS? curl -v TLS ok?"}
    TLS -- "cert error" --> F4["trust / SAN / expiry"]
    TLS -- "ok" --> HTTP{"status code + Server header"}
    HTTP -- "502/503/504 (proxy)" --> F5["proxy logs + backend health"]
    HTTP -- "5xx (app)" --> F6["app logs / dependencies"]
```

Har step ek layer ko confirm ya reject karta hai. Upar se neeche chalo; jahan pehli baar fail ho wahi layer problem hai.

## 8. Step-by-step working process

Runbook "service X unreachable":

1. **Scope:** kaun affected (sab users / ek region / ek client)? kab se? recent changes?
2. **Reproduce** affected source se (same network position — bastion/pod/VM).
3. **DNS** (`getent hosts`), **route** (`ip route`, `traceroute -n`).
4. **TCP** (`nc -zv -w 3`), refused vs timeout.
5. **Server side:** `ss -tlnp`, service status, logs.
6. **Packets:** `tcpdump -nn host <client> and port <p>` server pe (aur client pe).
7. **TLS/HTTP:** `curl -v`, status + `Server` header; proxy logs.
8. **Firewalls/cloud:** counters, NSG flow logs, IP flow verify, effective routes.
9. **Fix → verify → document** (timeline, evidence, action items).

## 9. Installation and configuration

Ubuntu "network debug kit":

```bash
sudo apt install dnsutils iputils-ping traceroute mtr-tiny netcat-openbsd tcpdump iproute2 curl openssl
```

Containers / Kubernetes (minimal images mein tools nahi hote):

```bash
kubectl debug -it <pod> --image=busybox:1.36 --target=<container>   # ephemeral debug container
kubectl run net-debug --rm -it --image=busybox:1.36 --restart=Never -- sh
```

Windows: `Resolve-DnsName`, `Test-NetConnection host -Port 443`, `tracert`, `pktmon` / Wireshark.

Packet captures mein passwords/tokens/PII ho sakte hain — short, filtered, securely store, kaam ke baad delete.

## 10. Practical commands and code

```terminal
$ sudo ip netns exec client getent hosts api.ems.internal
$ sudo ip netns exec client nc -zv -w 2 api.ems.internal 443
$ sudo ip netns exec client curl -sS --cacert ca.crt -o /dev/null -w "%{http_code}\n" https://api.ems.internal/health
$ sudo ip netns exec app ss -tlnp
$ sudo ip netns exec client nc -zv -w 3 db.ems.internal 1433
$ sudo ip netns exec db tcpdump -i eth0 -nn -c 2 "tcp port 1433"
$ sudo ip netns exec db nft list chain inet filter input
```

```code-explain
tcpdump -i eth0 -nn -c 2 "tcp port 1433"
1. Server side capture    → client ka SYN yahan tak pahuncha ya nahi — sabse important saboot
2. -nn                    → IP/ports numeric (DNS lookups se capture slow/confusing nahi)
3. -c 2                   → 2 packets ke baad band (production pe short captures)
4. Sirf [S] retransmits, koi [S.] nahi → packet pahuncha lekin jawab nahi gaya → local firewall / app nahi sun rahi
```

## 11. Expected output

**Incident 1 (502):**

```terminal
#! recorded: Linux netns lab + nginx TLS proxy (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec client getent hosts api.ems.internal
10.0.1.10       api.ems.internal
$ sudo ip netns exec client nc -zv -w 2 api.ems.internal 443
Connection to api.ems.internal (10.0.1.10) 443 port [tcp/https] succeeded!
$ sudo ip netns exec client curl -sS --cacert ca.crt -o /dev/null -w "%{http_code}\n" https://api.ems.internal/health
502
$ sudo ip netns exec app ss -tlnp
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      511          0.0.0.0:443       0.0.0.0:*    users:(("nginx",pid=1442,fd=4),("nginx",pid=1441,fd=4))
$ sudo tail -n 1 /tmp/nginx-app-error.log | cut -c1-150
2026/12/11 11:26:07 [error] 1442#1442: *13 connect() failed (111: Connection refused) while connecting to upstream, client: 10.0.1.30, server: api.ems
$ sudo ip netns exec app bash -c 'nohup python3 /home/claude/rec/lab/fake_ems_api.py 8080 app >/tmp/api.log 2>&1 &'
$ sudo ip netns exec client curl -sS --cacert ca.crt -o /dev/null -w "%{http_code}\n" https://api.ems.internal/health
200
```

**Incident 2 (timeout):**

```terminal
#! recorded: Linux netns lab + nftables (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec client getent hosts db.ems.internal
10.0.1.20       db.ems.internal
$ sudo ip netns exec client ping -c 1 -W 1 db.ems.internal | tail -n 2
1 packets transmitted, 1 received, 0% packet loss, time 0ms
rtt min/avg/max/mdev = 0.022/0.022/0.022/0.000 ms
$ sudo ip netns exec client nc -zv -w 3 db.ems.internal 1433; echo "exit: $?"
nc: connect to db.ems.internal (10.0.1.20) port 1433 (tcp) timed out: Operation now in progress
exit: 1
$ cat /tmp/cap3.txt
11:26:12.817427 IP 10.0.1.30.46732 > 10.0.1.20.1433: Flags [S], seq 2641391238, win 64240, options [mss 1460,sackOK,TS val 1626347703 ecr 0,nop,wscale 10], length 0
11:26:13.846457 IP 10.0.1.30.46732 > 10.0.1.20.1433: Flags [S], seq 2641391238, win 64240, options [mss 1460,sackOK,TS val 1626348732 ecr 0,nop,wscale 10], length 0
$ sudo ip netns exec db ss -tln
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      1          10.0.1.20:1433      0.0.0.0:*          
$ sudo ip netns exec db nft list chain inet filter input | grep -E 'policy|1433|dropped'
		type filter hook input priority filter; policy drop;
		ip saddr 10.0.1.10 tcp dport 1433 counter packets 0 bytes 0 accept comment "EMS API -> SQL"
		counter packets 5 bytes 300 comment "dropped"
```

(`/tmp/cap3.txt` = db pe background `tcpdump` ka output jab client ne dobara connect try kiya; beech ke `sleep` commands chhote kiye.) Incident 2 mein dhyan do: same SYN (same `seq`) ~1 second baad dobara — **TCP retransmission**, kyunki SYN-ACK kabhi nahi gaya. Server sun raha hai (`ss`), isliye problem service nahi, firewall hai — counters ne confirm kiya.

## 12. Common errors and solutions

```callout-mistake
Galti: Bina saboot ke "network issue hai" bol ke network team ko ticket
Kyun: 502 jaisa error app/backend ka ho sakta hai; network team time waste karti hai.
Solution: Layer-wise outputs attach karo: DNS, nc, curl -v, logs.
```

```callout-mistake
Galti: Sirf client side se dekhna
Kyun: Timeout ka reason path mein kahin bhi ho sakta hai.
Solution: Server side tcpdump/ss — packet pahuncha ya nahi, ye sabse bada clue hai.
```

```callout-mistake
Galti: tcpdump bina filter ke production pe, file share karna
Kyun: Performance + sensitive data leak.
Solution: `host` / `port` filters, `-c` limit, secure storage, delete after use.
```

```callout-mistake
Galti: Fix ke baad verification aur documentation chhod dena
Kyun: Wahi incident dobara; team seekhti nahi.
Solution: Verify (same test), timeline + root cause + action items (monitor/alert) postmortem mein.
```

## 13. Industry-level usage

- Runbooks (Linux/Kubernetes/Azure) mein yahi layer-wise steps; on-call training.
- Synthetic monitoring (Prometheus blackbox exporter: DNS, TCP, TLS expiry, HTTP) — problem users se pehle pakadna.
- Distributed tracing (OpenTelemetry) — kaunsa hop slow/fail.
- Cloud tools: Azure Network Watcher (IP flow verify, connection troubleshoot, flow logs), AKS diagnostics.
- Blameless postmortems with evidence.

## 14. Best practices

- Upar se neeche (DNS → route → TCP → TLS → HTTP → app) ya symptom se seedha relevant layer.
- Hamesha affected source se reproduce.
- Error text + `Server` header + timestamps note karo.
- Dono sides capture.
- Ek waqt mein ek change; har change ke baad test.
- Learnings ko alerts/runbooks mein badlo.

## 15. Beginner interview questions

### Q1. Connection timeout aur refused mein kya pehle check karoge?
Refused: server pe service listen kar rahi? (`ss -tlnp`) / reject rule. Timeout: firewall/NSG/route — tcpdump se packet pahuncha ya nahi.

### Q2. DNS problem kaise confirm karoge?
`getent hosts` (app ka nazariya) aur `dig` (DNS server) — galat/no IP ya dono mein farak.

### Q3. 502 kis component ka error hai?
Aam taur pe proxy/load balancer ka — backend se valid response nahi mila.

### Q4. `curl -v` se kya pata chalta hai?
DNS resolution, TCP connect, TLS handshake/certificate, request headers, response status/headers — har layer ek command mein.

## 16. Advanced interview questions

### Q1. Ping chalta hai, port timeout — server pe kya check karoge aur kaise prove karoge?
tcpdump on server: SYN aa raha? Agar haan aur SYN-ACK nahi → local firewall/app; `ss -tln` se service listen confirm; firewall counters/logs. Agar SYN aata hi nahi → beech ka firewall/NSG/route.

### Q2. Intermittent failures (kabhi-kabhi) ka approach?
Pattern dhundho (time, specific instance/pod, load); metrics (5xx by backend), LB logs; possible: ek unhealthy instance, SNAT exhaustion, DNS TTL/round robin, connection pool limits, MTU issues; continuous synthetic checks se reproduce.

### Q3. Kubernetes pod se external API fail — steps?
Pod mein DNS (CoreDNS logs), egress NetworkPolicy, node SNAT/NAT Gateway, firewall/UDR, proxy settings (HTTPS_PROXY/NO_PROXY), TLS trust store in image; debug container se curl -v.

### Q4. Postmortem mein network incident ke liye kya likhoge?
Timeline, impact, detection (kaise pata chala), root cause (evidence ke saath), contributing factors (missing alert, manual change), fix, action items (monitoring, IaC, runbook, tests).

## 17. Hands-on assignment

- [ ] Lab (ya Docker Compose) mein backend band karke 502 reproduce aur diagnose karo
- [ ] Firewall drop se timeout banao aur server-side tcpdump se saboot lo
- [ ] Ek galat /etc/hosts entry se "DNS sahi, app galat" case banao
- [ ] Apni team ke liye "API unreachable" runbook likho (is lesson ke flowchart se)
- [ ] Ek past incident (ya imaginary) ka blameless postmortem template bharo
- [ ] Prometheus blackbox exporter ke probes (DNS, TCP, HTTP, TLS expiry) ki list EMS ke liye banao (Prometheus module mein implement)

## 18. Revision notes

- Layers: DNS → route → TCP → (TLS) → HTTP → app; evidence har step pe
- Tools: getent/dig, ip route/traceroute, nc -zv, ss -tlnp, tcpdump -nn, curl -v, openssl s_client
- Refused = koi sun nahi raha/reject; timeout = drop/route; 502 = proxy→backend fail
- `Server` header se pata karo error kisne diya
- Server-side tcpdump: SYN aaya, SYN-ACK gaya?
- Ping ≠ port; recent changes pehle check
- Kubernetes: debug containers; Azure: Network Watcher
- Postmortem + alerts se seekh ko permanent banao
