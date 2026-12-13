# EMS Azure VNet subnet plan check (Azure har subnet mein 5 IP reserve karta hai)
import ipaddress
vnet = ipaddress.ip_network("10.10.0.0/16")
plan = {
    "snet-app":           "10.10.1.0/24",
    "snet-data":          "10.10.2.0/24",
    "snet-aks-nodes":     "10.10.8.0/22",
    "AzureBastionSubnet": "10.10.255.0/26",
}
nets = {k: ipaddress.ip_network(v) for k, v in plan.items()}
for name, n in nets.items():
    assert n.subnet_of(vnet), f"{name} VNet ke bahar"
    print(f"{name:20} {str(n):16} total={n.num_addresses:5}  usable(Azure)={n.num_addresses - 5}")
names = list(nets)
overlaps = [(a, b) for i, a in enumerate(names) for b in names[i+1:] if nets[a].overlaps(nets[b])]
print("overlaps:", overlaps or "none")
onprem = ipaddress.ip_network("10.10.0.0/20")
print("on-prem 10.10.0.0/20 se overlap:", vnet.overlaps(onprem))
