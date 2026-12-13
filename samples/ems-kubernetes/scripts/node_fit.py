#!/usr/bin/env python3
"""Scheduler ki tarah socho: requests ke basis pe ek node pe kitne EMS pods fit honge.

Scheduler LIMITS nahi, REQUESTS dekhta hai. Allocatable = capacity - system reserved.
Usage: python3 node_fit.py <allocatable_cpu_m> <allocatable_mem_Mi> <pod_cpu_m> <pod_mem_Mi> [already_used_cpu_m] [already_used_mem_Mi]
"""
import sys


def main() -> int:
    if len(sys.argv) not in (5, 7):
        print(__doc__)
        return 2
    a_cpu, a_mem, p_cpu, p_mem = (int(x) for x in sys.argv[1:5])
    used_cpu, used_mem = (int(x) for x in sys.argv[5:7]) if len(sys.argv) == 7 else (0, 0)
    free_cpu, free_mem = a_cpu - used_cpu, a_mem - used_mem
    by_cpu, by_mem = free_cpu // p_cpu, free_mem // p_mem
    fit = min(by_cpu, by_mem)
    limiter = "CPU" if by_cpu < by_mem else "memory" if by_mem < by_cpu else "CPU+memory"
    print(f"free: cpu={free_cpu}m mem={free_mem}Mi")
    print(f"cpu ke hisaab se: {by_cpu} pods, memory ke hisaab se: {by_mem} pods")
    print(f"fit honge: {fit} pods (bottleneck: {limiter})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
