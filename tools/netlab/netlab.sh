#!/bin/bash
# EMS network lab: namespaces app, db, router, internet
# LAN 10.0.1.0/24 (bridge br-ems), WAN 192.168.100.0/24 (router <-> internet)
set -e
down() { for n in app db router internet web1 web2 lb client; do ip netns del $n 2>/dev/null || true; done; ip link del br-ems 2>/dev/null || true; rm -rf /etc/netns/app /etc/netns/db /etc/netns/client; }
up() {
  down
  for n in app db router internet; do ip netns add $n; ip -n $n link set lo up; done
  ip link add br-ems type bridge; ip link set br-ems up
  # LAN hosts on bridge
  for pair in "app 10.0.1.10" "db 10.0.1.20" "router 10.0.1.1"; do
    set -- $pair; ip link add v-$1 type veth peer name eth0 netns $1
    ip link set v-$1 master br-ems up
    ip -n $1 addr add $2/24 dev eth0; ip -n $1 link set eth0 up
  done
  ip -n app route add default via 10.0.1.1
  ip -n db route add default via 10.0.1.1
  # WAN link router <-> internet
  ip link add wan0 netns router type veth peer name eth0 netns internet
  ip -n router addr add 192.168.100.1/24 dev wan0; ip -n router link set wan0 up
  ip -n internet addr add 192.168.100.50/24 dev eth0; ip -n internet link set eth0 up
  # per-namespace resolv.conf / hosts (ip netns exec bind-mounts these)
  for n in app db; do mkdir -p /etc/netns/$n; echo "nameserver 10.0.1.1" > /etc/netns/$n/resolv.conf; printf '127.0.0.1 localhost\n' > /etc/netns/$n/hosts; done
}
"$@"
