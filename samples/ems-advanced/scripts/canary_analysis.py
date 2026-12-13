#!/usr/bin/env python3
"""Argo Rollouts AnalysisTemplate jaisa logic — Prometheus se success rate padho, N measurements, failureLimit.

Usage: python3 canary_analysis.py <prometheus_url> <promql> <threshold> <count> <interval_s> <failure_limit>
"""
import json
import sys
import time
import urllib.parse
import urllib.request


def query(base: str, expr: str) -> float:
    url = f"{base.rstrip('/')}/api/v1/query?" + urllib.parse.urlencode({"query": expr})
    with urllib.request.urlopen(url, timeout=10) as r:
        result = json.load(r)["data"]["result"]
    return float(result[0]["value"][1]) if result else float("nan")


def main() -> int:
    if len(sys.argv) != 7:
        print(__doc__)
        return 2
    base, expr, threshold = sys.argv[1], sys.argv[2], float(sys.argv[3])
    count, interval, failure_limit = int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6])
    failures = 0
    for i in range(1, count + 1):
        value = query(base, expr)
        ok = value >= threshold
        failures += 0 if ok else 1
        print(f"measurement {i}/{count}: success_rate={value:.4f} {'PASS' if ok else 'FAIL'} (failures={failures})", flush=True)
        if failures > failure_limit:
            print("ANALYSIS FAILED -> rollout abort, traffic wapas stable pe")
            return 1
        if i < count:
            time.sleep(interval)
    print("ANALYSIS SUCCESSFUL -> agla step (weight badhao)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
