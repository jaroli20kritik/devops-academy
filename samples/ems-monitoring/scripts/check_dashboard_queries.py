#!/usr/bin/env python3
"""Grafana dashboard JSON ki har PromQL query ko ek running Prometheus pe chala ke check karo.

Grafana variables ko simple values se replace karta hai ($job, $route, $__rate_interval).
Usage: python3 check_dashboard_queries.py <dashboard.json> <prometheus_url> [job]
"""
import json
import sys
import urllib.parse
import urllib.request


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    dash = json.load(open(sys.argv[1], encoding="utf-8"))
    base = sys.argv[2].rstrip("/")
    job = sys.argv[3] if len(sys.argv) > 3 else "ems-api"
    failed = 0
    for panel in dash.get("panels", []):
        for t in panel.get("targets", []):
            expr = (t["expr"].replace("$__rate_interval", "1m").replace("$route", ".*").replace("$job", job))
            url = f"{base}/api/v1/query?" + urllib.parse.urlencode({"query": expr})
            try:
                with urllib.request.urlopen(url, timeout=10) as r:
                    body = json.load(r)
                n = len(body["data"]["result"])
                status = "OK  " if n else "EMPTY"
                failed += 0 if n else 1
            except urllib.error.HTTPError as e:
                status, n = "ERR ", json.load(e).get("error", "")
                failed += 1
            print(f"{status} panel {panel['id']:>2} {panel['title'][:38]:<38} {t['refId']} series={n}")
    print(f"{failed} problem(s)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
