# Networking module lab (Linux network namespaces)

Networking lessons ke RECORDED outputs isi lab se aaye. Ise WSL 2 / Linux VM mein root (`sudo`) ke saath chala sakte ho.

- `netlab.sh up` / `netlab.sh down` — namespaces `app` (10.0.1.10), `db` (10.0.1.20), `router` (10.0.1.1 / 192.168.100.1), `internet` (192.168.100.50), bridge `br-ems`
- `fake_ems_api.py` — chhoti test API (Python), asli ASP.NET Core nahi
- `dnsmasq.conf` — `ems.internal` zone (router pe `ip netns exec router dnsmasq --conf-file=...`)
- `nginx-tls.conf`, `nginx-lb.conf` — TLS proxy aur load balancer demos (paths apne hisaab se badlo)
- `ems-db-fw.nft` — db ka firewall (nftables)
- `plan_vnet.py` — Azure subnet plan checker

Ye production config nahi hai — sirf seekhne ke liye. Kaam ke baad `sudo ./netlab.sh down`.
