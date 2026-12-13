#!/usr/bin/env python3
"""EMS API jaisa metrics demo (Python) — Prometheus ko scrape karne ke liye REAL /metrics endpoint.

Ye EMS ka .NET code NAHI hai. Ye wahi metric names expose karta hai jo ASP.NET Core + OpenTelemetry
Prometheus exporter se aate hain (http_server_request_duration_seconds histogram), taaki PromQL,
rules aur dashboards bina .NET SDK ke real data pe test ho sakein.

Usage: python3 ems_metrics_demo.py [port]   (default 9464)
"""
import random
import sys
import threading
import time

from prometheus_client import Counter, Gauge, Histogram, start_http_server

REQ = Histogram(
    "http_server_request_duration_seconds",
    "Duration of HTTP server requests.",
    ["http_request_method", "http_route", "http_response_status_code"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10),
)
SALARY_RUNS = Counter("ems_salary_runs", "Salary calculation runs.", ["result"])
ACTIVE = Gauge("ems_active_sessions", "Currently logged-in EMS users.")

# route: (weight, median latency seconds, error probability)
ROUTES = {
    ("GET", "/api/employees"): (60, 0.04, 0.01),
    ("GET", "/api/employees/{id}"): (25, 0.02, 0.005),
    ("POST", "/api/leave"): (10, 0.12, 0.02),
    ("POST", "/api/salary/run"): (5, 0.9, 0.15),   # slow + flaky — alerts/dashboards isi ko pakdenge
}


def traffic() -> None:
    keys = list(ROUTES)
    weights = [ROUTES[k][0] for k in keys]
    while True:
        method, route = random.choices(keys, weights)[0]
        _, median, err = ROUTES[(method, route)]
        duration = random.lognormvariate(0, 0.5) * median
        status = "500" if random.random() < err else ("201" if method == "POST" else "200")
        REQ.labels(method, route, status).observe(duration)
        if route == "/api/salary/run":
            SALARY_RUNS.labels("failed" if status == "500" else "succeeded").inc()
        ACTIVE.set(40 + 10 * random.random())
        time.sleep(0.02)


if __name__ == "__main__":
    random.seed(42)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 9464
    start_http_server(port)
    threading.Thread(target=traffic, daemon=True).start()
    print(f"EMS metrics demo on :{port}/metrics", flush=True)
    while True:
        time.sleep(3600)
