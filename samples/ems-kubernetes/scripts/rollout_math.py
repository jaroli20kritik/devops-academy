#!/usr/bin/env python3
"""RollingUpdate maths: maxSurge / maxUnavailable se rollout ke dauraan pod counts.

Kubernetes rule (docs): maxSurge percentage ROUND UP hota hai, maxUnavailable ROUND DOWN.
Usage: python3 rollout_math.py <replicas> <maxSurge> <maxUnavailable>
  e.g. python3 rollout_math.py 4 25% 25%
"""
import math
import sys


def resolve(value: str, replicas: int, round_up: bool) -> int:
    if value.endswith("%"):
        raw = replicas * int(value[:-1]) / 100
        return math.ceil(raw) if round_up else math.floor(raw)
    return int(value)


def main() -> int:
    if len(sys.argv) != 4:
        print(__doc__)
        return 2
    replicas = int(sys.argv[1])
    surge = resolve(sys.argv[2], replicas, round_up=True)
    unavailable = resolve(sys.argv[3], replicas, round_up=False)
    if surge == 0 and unavailable == 0:
        print("ERROR: maxSurge aur maxUnavailable dono 0 nahi ho sakte (rollout aage hi nahi badhega)")
        return 1
    print(f"replicas={replicas} maxSurge={surge} maxUnavailable={unavailable}")
    print(f"rollout ke dauraan max pods      : {replicas + surge}")
    print(f"rollout ke dauraan min ready pods: {replicas - unavailable}")
    if unavailable == 0:
        print("zero-downtime: haan (ready capacity kabhi kam nahi hoti)")
    else:
        print(f"zero-downtime: capacity {unavailable} pod(s) tak kam ho sakti hai")
    return 0


if __name__ == "__main__":
    sys.exit(main())
