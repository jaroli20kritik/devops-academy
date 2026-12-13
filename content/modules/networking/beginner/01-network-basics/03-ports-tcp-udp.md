---
slug: ports-tcp-udp
title: Ports, TCP aur UDP — 3-way handshake asli capture ke saath
module: networking
difficulty: beginner
order: 3
estimatedMinutes: 45
prerequisites: [ip-addresses-subnets-cidr]
projectStep: null
officialDocs:
  - https://www.rfc-editor.org/rfc/rfc9293
  - https://www.rfc-editor.org/rfc/rfc768
  - https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml
  - https://www.tcpdump.org/manpages/tcpdump.1.html
lastVerified: 2026-12-11
---

## 1. What is it?

IP address machine tak pahunchata hai; **port** batata hai machine ke andar **kaunse program** tak. Port number 0–65535.

| Range | Naam | Examples |
| --- | --- | --- |
| 0–1023 | Well-known (Linux pe bind karne ke liye root/capability) | 22 SSH, 53 DNS, 80 HTTP, 443 HTTPS |
| 1024–49151 | Registered | 1433 SQL Server, 5432 PostgreSQL, 6379 Redis, 8080 alt-HTTP |
| 49152–65535 | Dynamic / ephemeral | Client side ke temporary ports |

Do main transport protocols:

| | **TCP** | **UDP** |
| --- | --- | --- |
| Connection | Haan — pehle handshake | Nahi — seedha bhejo |
| Reliability | Delivery, order, retransmission guaranteed | Koi guarantee nahi |
| Speed / overhead | Zyada overhead | Halka, fast |
| Use | HTTP(S), SQL, SSH, gRPC | DNS (mostly), syslog, video/voice, metrics (StatsD), QUIC/HTTP-3 |

**TCP 3-way handshake:** client `SYN` → server `SYN-ACK` → client `ACK` → connection ready. Is lesson mein ise lab mein `tcpdump` se asli capture kiya gaya hai.

**Socket** = IP + port + protocol. Ek connection = (client IP, client port, server IP, server port).

## 2. Why do we need it?

- Dockerfile `EXPOSE 8080`, `docker run -p 8080:8080`, Kubernetes `containerPort`, `targetPort` — sab ports.
- Azure NSG / firewall rules: "allow TCP 443 from Internet", "allow TCP 1433 from snet-app".
- .NET 8+ container images default **8080** pe listen karti hain (non-root user 1024 se neeche ka port bind nahi kar sakta by default).
- Troubleshooting: "connection refused" (port pe koi nahi) vs "timeout" (raasta block) — TCP behaviour samajh ke.
- Port conflicts: "address already in use".

## 3. What problem does it solve?

1. **Ek machine, kai services** → har service ka port.
2. **Reliable data (TCP)** → packet loss pe automatic retransmit, order sahi.
3. **Low-latency needs (UDP)** → bina handshake ke fast.
4. **Security rules** → port + protocol level pe allow/deny.

## 4. Simple Hinglish explanation

Office building ka example:

- IP = building ka address; **port = extension number / counter number**.
- **TCP** = **phone call**: pehle "Hello?" (SYN), "Haan boliye" (SYN-ACK), "Main Ravi bol raha" (ACK) — phir baat; kuch sunai na de to dobara bolte ho (retransmit); khatam pe "bye" (FIN).
- **UDP** = **postcard / announcement**: bhej diya, pahuncha ya nahi — koi confirm nahi. DNS jaisi chhoti query ke liye theek (fail hua to app dobara pooch leti hai).

**Listening:** server program ek port pe "sun raha" hota hai (`LISTEN`). Client har connection ke liye ek random **ephemeral port** se aata hai (capture mein `10.0.1.10.36266` — 36266 client ka temporary port).

**Bind address:** `0.0.0.0:8080` = saare interfaces; `127.0.0.1:8080` = sirf usi machine se; `10.0.1.20:1433` = sirf us IP pe.

**Refused vs timeout (TCP):**

- Port pe koi nahi sun raha → server OS turant **RST** bhejta hai → "Connection refused" (fast).
- Firewall packet chupchaap **drop** karta hai → jawab hi nahi → **timeout** (slow).

## 5. Normal-life example

```analogy
Office (normal life)                         → Networking
Building address                             → IP
Extension / counter number                   → Port
Phone call: hello → haan → baat              → TCP handshake (SYN, SYN-ACK, ACK)
Sunai na de to dobara bolna                  → TCP retransmission
Postcard (confirm nahi)                      → UDP
"Is extension pe koi nahi" turant beep       → Connection refused (RST)
Phone bajta raha, koi utha nahi              → Timeout (firewall drop)
```

Farak: phone call ek waqt mein ek; ek server port pe hazaaron TCP connections ek saath chal sakte hain — har connection client IP + client port se alag pehchana jaata hai.

## 6. Software development example

EMS ke ports:

| Component | Port | Protocol |
| --- | --- | --- |
| Ems.Web (React via nginx) | 80 / 443 | TCP (HTTP/HTTPS) |
| Ems.Api (ASP.NET Core container) | 8080 | TCP (HTTP) |
| SQL Server | 1433 | TCP (TDS) |
| Health checks | 8080 `/health` | TCP (HTTP) |
| Logs to syslog (optional) | 514 | UDP |

ASP.NET Core port config:

```bash
# container image default (.NET 8+): ASPNETCORE_HTTP_PORTS=8080
export ASPNETCORE_URLS="http://0.0.0.0:8080"
```

Lab demo: `db` machine pe `nc` se ek "fake SQL Server" 1433 pe sunwaya (TDS protocol nahi, sirf port behaviour dekhna hai), aur `app` se connect kiya.

## 7. Architecture diagram

```mermaid
sequenceDiagram
    participant C as app 10.0.1.10:36266 (ephemeral)
    participant S as db 10.0.1.20:1433 (LISTEN)
    C->>S: SYN (seq=x)
    S-->>C: SYN-ACK (seq=y, ack=x+1)
    C->>S: ACK (ack=y+1)
    Note over C,S: Connection established — data (TDS / HTTP)
    C->>S: FIN (close)
    S-->>C: FIN-ACK
    Note over C,S: Closed port pe: SYN → RST = "Connection refused"
```

Client apne temporary port se server ke listening port ko SYN bhejta hai; SYN-ACK aur ACK ke baad data. Agar port pe koi sun hi nahi raha to server RST bhejta hai — "connection refused".

## 8. Step-by-step working process

Port problem debug:

1. **Server pe:** service sun rahi hai? `ss -tulnp` (TCP + UDP, listening, numeric, process).
2. **Bind address** sahi? (`127.0.0.1` vs `0.0.0.0` vs specific IP).
3. **Client se:** `nc -zv host port` (TCP connect test).
4. Refused → service/port galat. Timeout → firewall/NSG/route.
5. Zarurat ho to `tcpdump` se dekho SYN pahunch raha hai ya nahi.
6. HTTP ho to aage `curl -v` (agla chapter).

## 9. Installation and configuration

```bash
sudo apt install netcat-openbsd tcpdump iproute2
```

- `ss` (iproute2) — sockets.
- `nc` (netcat-openbsd) — TCP/UDP connect / listen test.
- `tcpdump` — packet capture (root chahiye). Production pe capture short aur filtered rakho (sensitive data ho sakta hai).

Windows: `Test-NetConnection host -Port 1433` (PowerShell), `netstat -ano`.

## 10. Practical commands and code

```terminal
$ sudo ip netns exec db ss -tulnp
$ sudo ip netns exec app nc -zv 10.0.1.20 1433
$ sudo ip netns exec app nc -zv 10.0.1.20 5432
$ sudo ip netns exec db tcpdump -i eth0 -nn -c 3 "tcp port 1433 and tcp[tcpflags] & (tcp-syn|tcp-ack) != 0"
$ sudo ip netns exec app bash -c 'echo "<14>Ems.Api: user ravi logged in" | nc -u -w1 10.0.1.20 514'
```

```code-explain
tcpdump -i eth0 -nn -c 3 "tcp port 1433 and tcp[tcpflags] & (tcp-syn|tcp-ack) != 0"
1. -i eth0          → is interface pe sun
2. -nn              → IPs aur ports numbers mein (naam resolve mat karo)
3. -c 3             → 3 packets ke baad ruk jao
4. "tcp port 1433"  → sirf SQL port ka traffic
5. tcp[tcpflags]... → sirf SYN ya ACK flags wale packets (handshake dekhne ke liye)
```

## 11. Expected output

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec db ss -tulnp
Netid State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess                      
udp   UNCONN 0      0            0.0.0.0:514       0.0.0.0:*    users:(("nc",pid=1007,fd=3))
tcp   LISTEN 0      1          10.0.1.20:1433      0.0.0.0:*    users:(("nc",pid=1004,fd=3))
$ sudo ip netns exec app nc -zv 10.0.1.20 1433
Connection to 10.0.1.20 1433 port [tcp/ms-sql-s] succeeded!
$ sudo ip netns exec app nc -zv 10.0.1.20 5432
nc: connect to 10.0.1.20 port 5432 (tcp) failed: Connection refused
```

Handshake capture (db pe tcpdump background mein, phir app se connect):

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ cat /tmp/hs.txt
11:12:33.650039 IP 10.0.1.10.36266 > 10.0.1.20.1433: Flags [S], seq 2549170598, win 64240, options [mss 1460,sackOK,TS val 2648573795 ecr 0,nop,wscale 10], length 0
11:12:33.650059 IP 10.0.1.20.1433 > 10.0.1.10.36266: Flags [S.], seq 1295564995, ack 2549170599, win 65160, options [mss 1460,sackOK,TS val 1391541739 ecr 2648573795,nop,wscale 10], length 0
11:12:33.650073 IP 10.0.1.10.36266 > 10.0.1.20.1433: Flags [.], ack 1, win 63, options [nop,nop,TS val 2648573795 ecr 1391541739], length 0
```

UDP "syslog" message:

```terminal
#! recorded: Linux network namespaces lab (course workspace, Ubuntu 24.04), 11 Dec 2026
$ sudo ip netns exec app bash -c 'echo "<14>Ems.Api: user ravi logged in" | nc -u -w1 10.0.1.20 514'
$ cat /tmp/syslog-udp.txt
<14>Ems.Api: user ravi logged in
```

Padhna:

- `ss`: UDP 514 `UNCONN` (UDP mein connection state nahi), TCP 1433 `LISTEN` sirf `10.0.1.20` pe.
- `[S]` = SYN, `[S.]` = SYN + ACK, `[.]` = ACK. Server ka `ack 2549170599` = client ka seq + 1. `36266` = client ka ephemeral port.
- 5432 pe koi nahi tha → turant refused.
- UDP ne koi "connected" message nahi diya — bas bhej diya.

## 12. Common errors and solutions

```callout-mistake
Error: "Address already in use" / "Failed to bind to address http://0.0.0.0:8080"
Kyun: Us port pe pehle se koi process (purana instance, doosri app).
Solution: `ss -tlnp | grep 8080` / `lsof -i :8080` se process dhundho; band karo ya port badlo.
```

```callout-mistake
Galti: Non-root container mein app ko port 80 pe chalana
Kyun: 1024 se neeche ports bind karne ke liye privilege chahiye; "permission denied".
Solution: App 8080 pe (.NET 8+ default), bahar mapping/Service se 80/443.
```

```callout-mistake
Galti: Firewall rule mein UDP chahiye tha, sirf TCP khola (ya ulta)
Kyun: DNS (53) mostly UDP (bade responses / zone transfer TCP); syslog UDP.
Solution: Protocol bhi specify karo; DNS ke liye TCP+UDP 53.
```

```callout-mistake
Galti: "nc -zv success hai to app chal rahi hai"
Kyun: Port khula hai, lekin app ka protocol (HTTP/TDS) ya auth fail ho sakta hai.
Solution: L7 test bhi: `curl /health`, `sqlcmd`.
```

## 13. Industry-level usage

- Standard ports conventions: 8080 app containers, 443 ingress, 1433 SQL.
- Security reviews: "kaunse ports internet pe khule hain" — minimum (sirf 443).
- Kubernetes Services port mapping: `port` (service) → `targetPort` (container).
- Observability: TCP connect checks (blackbox), connection counts, retransmission metrics.

## 14. Best practices

- Sirf zaroori ports expose; internet pe ideally sirf 443.
- Apps containers mein unprivileged ports (8080).
- Bind address soch ke (containers mein `0.0.0.0`).
- Firewall rules mein protocol + port + source CIDR teeno.
- Troubleshooting: refused vs timeout pehchano.
- Packet captures short, filtered, aur securely store.

## 15. Beginner interview questions

### Q1. Port kya hai?
Machine ke andar specific application/service ko identify karne wala number (0–65535), IP ke saath.

### Q2. TCP aur UDP mein farak?
TCP connection-oriented, reliable, ordered (handshake, retransmit); UDP connectionless, no guarantee, halka/fast.

### Q3. HTTPS aur SQL Server ke default ports?
HTTPS 443, SQL Server 1433.

### Q4. Kaunse ports pe services sun rahi hain kaise dekhoge?
`ss -tulnp` (Linux), `netstat -ano` (Windows).

## 16. Advanced interview questions

### Q1. TCP 3-way handshake explain karo aur kyun zaroori hai?
SYN (client ka initial sequence), SYN-ACK (server ka sequence + client ka ack), ACK. Dono sides ke sequence numbers sync hote hain aur dono ki readiness confirm hoti hai; tab reliable ordered delivery possible.

### Q2. Connection refused aur timeout kaise alag hote hain packet level pe?
Refused: SYN ka jawab RST (host up, port closed) — turant. Timeout: SYN ka koi jawab nahi (firewall drop, galat route, host down) — client retries ke baad give up.

### Q3. Ek server ek port pe hazaaron clients kaise handle karta hai?
Har TCP connection 4-tuple (src IP, src port, dst IP, dst port) se unique; listen socket naye connections accept karke alag sockets banata hai.

### Q4. Ephemeral port exhaustion kya hai?
Client side (jaise API jo bahut outbound connections banaye) ke saare temporary ports TIME_WAIT/use mein — naye connections fail. Fix: connection pooling/reuse (HttpClientFactory), keep-alive, NAT gateway ports badhana.

## 17. Hands-on assignment

- [ ] WSL mein `ss -tulnp` se apne system ki listening ports dekho
- [ ] `nc -lk 9000` ek terminal mein, doosre se `nc -zv 127.0.0.1 9000` aur band port pe test (refused)
- [ ] Lab (ya localhost) pe `tcpdump -i lo -nn port 9000` chala ke handshake khud capture karo
- [ ] UDP listener (`nc -lu 9001`) pe message bhejo
- [ ] EMS ke saare components ke ports aur protocols ki table apne architecture doc mein daalo
- [ ] Windows pe `Test-NetConnection localhost -Port 5001` try karo (Visual Studio app chalate hue)

## 18. Revision notes

- Port = machine ke andar service (0–65535); well-known < 1024
- Common: 22 SSH, 53 DNS, 80/443 HTTP(S), 1433 SQL, 8080 app containers
- TCP: reliable, handshake (SYN, SYN-ACK, ACK), FIN close; UDP: connectionless
- Client ephemeral port se connect karta hai
- `ss -tulnp`, `nc -zv`, `nc -u`, `tcpdump -nn`
- Refused = RST (port pe koi nahi); timeout = drop/no route
- Bind: 0.0.0.0 vs 127.0.0.1
- Non-root containers: 8080
