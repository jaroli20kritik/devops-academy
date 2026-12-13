#!/usr/bin/env python3
"""SLO error budget aur burn-rate calculator.

Usage: python3 slo_budget.py <slo_percent> <window_days> [observed_error_ratio]
  e.g. python3 slo_budget.py 99.5 30 0.08
"""
import sys


def main() -> int:
    if len(sys.argv) not in (3, 4):
        print(__doc__)
        return 2
    slo = float(sys.argv[1]) / 100
    days = float(sys.argv[2])
    budget = 1 - slo
    minutes = days * 24 * 60
    print(f"SLO {slo:.3%} over {days:g} days")
    print(f"error budget         : {budget:.3%} requests (= {budget * minutes:.0f} min of full outage)")
    for burn, window_h, spend in ((14.4, 1, 0.02), (6, 6, 0.05), (1, 24 * days, 1.0)):
        print(f"burn {burn:>4g}x for {window_h:>5g}h -> {spend:.0%} budget spent; alert threshold error ratio > {burn * budget:.2%}")
    if len(sys.argv) == 4:
        observed = float(sys.argv[3])
        rate = observed / budget
        hours = (days * 24) / rate if rate else float("inf")
        print(f"observed error ratio {observed:.2%} -> burn rate {rate:.1f}x -> poora budget {hours:.1f} ghante mein khatam")
    return 0


if __name__ == "__main__":
    sys.exit(main())
