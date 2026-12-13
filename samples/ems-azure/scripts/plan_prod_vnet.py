"""EMS prod VNet plan: Container Apps (workload profiles, /27 min) + private endpoints + bastion-free design."""
import ipaddress

vnet = ipaddress.ip_network("10.40.0.0/22")
AKS_RESERVED = [ipaddress.ip_network(n) for n in ("169.254.0.0/16", "172.30.0.0/16", "172.31.0.0/16", "192.0.2.0/24")]
plan = [("snet-aca-env", 24, "Container Apps env (delegated Microsoft.App/environments)"),
        ("snet-private-endpoints", 26, "SQL, Key Vault, ACR private endpoints"),
        ("snet-appgw", 26, "Application Gateway / WAF (optional)")]
free = [vnet]
print(f"VNet {vnet} ({vnet.num_addresses} addresses)")
for name, prefix, purpose in plan:
    for i, block in enumerate(free):
        if block.prefixlen <= prefix:
            sub = next(block.subnets(new_prefix=prefix))
            rest = list(block.address_exclude(sub))
            free = free[:i] + sorted(rest) + free[i+1:]
            break
    usable = sub.num_addresses - 5          # Azure har subnet mein 5 IP reserve karta hai
    clash = any(sub.overlaps(r) for r in AKS_RESERVED)
    print(f"  {name:24} {str(sub):16} usable={usable:<4} {purpose}{'  !! reserved-range clash' if clash else ''}")
    if name == "snet-aca-env":
        print(f"  {'':24} ACA infra 14 IPs leta hai -> approx {sub.num_addresses-14} IPs apps ke liye")
print("  remaining:", ", ".join(str(b) for b in free))
