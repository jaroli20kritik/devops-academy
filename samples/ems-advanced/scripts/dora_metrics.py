#!/usr/bin/env python3
"""DORA metrics (deployment frequency, lead time, change fail rate, failed deployment recovery time, rework rate).

Input: JSON list of prod deployments — {commit_at, deployed_at, failed, restored_at, unplanned}.
Usage: python3 dora_metrics.py <deployments.json> <period_days>
"""
import json
import statistics
import sys
from datetime import datetime


def ts(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def hours(a: str, b: str) -> float:
    return (ts(b) - ts(a)).total_seconds() / 3600


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    deps = [d for d in json.load(open(sys.argv[1], encoding="utf-8")) if d["env"] == "prod"]
    days = float(sys.argv[2])
    n = len(deps)
    lead = [hours(d["commit_at"], d["deployed_at"]) for d in deps]
    failed = [d for d in deps if d["failed"]]
    restore = [hours(d["deployed_at"], d["restored_at"]) for d in failed if d["restored_at"]]
    unplanned = [d for d in deps if d["unplanned"]]
    print(f"prod deployments          : {n} in {days:g} days")
    print(f"deployment frequency      : {n / days * 7:.1f} per week")
    print(f"lead time for changes     : median {statistics.median(lead):.1f} h (p90-ish max {max(lead):.1f} h)")
    print(f"change fail rate          : {len(failed)}/{n} = {len(failed) / n:.0%}")
    print(f"failed deploy recovery    : median {statistics.median(restore):.1f} h" if restore else "failed deploy recovery    : n/a")
    print(f"rework rate (unplanned)   : {len(unplanned)}/{n} = {len(unplanned) / n:.0%}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
