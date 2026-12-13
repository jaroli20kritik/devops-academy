#!/usr/bin/env python3
"""JAAN-BOOJHKAR GALAT: employee_id ko label banaya. /metrics ka size dekho.

Usage: python3 cardinality_bomb.py <port> <employees>
"""
import sys
import time

from prometheus_client import Histogram, start_http_server

port, employees = int(sys.argv[1]), int(sys.argv[2])
LAT = Histogram("ems_employee_lookup_seconds", "Lookup latency per employee (BAD)", ["employee_id"])
for i in range(employees):
    LAT.labels(str(100000 + i)).observe(0.01)
start_http_server(port)
print(f"serving {employees} employees on :{port}", flush=True)
time.sleep(600)
