#!/usr/bin/env python3
"""DR options ko RTO/RPO targets ke against compare karo.

Usage: python3 rto_rpo.py <target_rto_min> <target_rpo_min>
"""
import sys

# (option, typical RTO minutes, typical RPO minutes, relative monthly cost) — illustrative planning numbers, apne tests se replace karo
OPTIONS = [
    ("Backup & restore (nightly backup, new region rebuild)", 480, 1440, 1),
    ("Azure SQL PITR + IaC redeploy in same region", 60, 10, 1.2),
    ("Pilot light (IaC + geo-replicated DB, scaled-down AKS)", 45, 5, 1.8),
    ("Warm standby (2nd region running small, failover group)", 15, 1, 2.5),
    ("Active-active (2 regions serving traffic)", 2, 0.1, 3.5),
]


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    rto, rpo = float(sys.argv[1]), float(sys.argv[2])
    print(f"Target: RTO <= {rto:g} min, RPO <= {rpo:g} min")
    best = None
    for name, o_rto, o_rpo, cost in OPTIONS:
        ok = o_rto <= rto and o_rpo <= rpo
        print(f"  {'OK ' if ok else 'NO '} {name:<58} RTO {o_rto:>6g}m  RPO {o_rpo:>6g}m  cost x{cost:g}")
        if ok and best is None:
            best = (name, cost)
    print(f"Sabse sasta option jo target poora kare: {best[0]} (cost x{best[1]:g})" if best else "Koi option target poora nahi karta")
    return 0


if __name__ == "__main__":
    sys.exit(main())
