#!/usr/bin/env python3
"""Load/chaos testing ke liye chhota fake EMS API (stdlib HTTP server, threads).

Chaos: CHAOS_ERROR_RATE (0-1) aur CHAOS_LATENCY_MS env vars, ya runtime pe /chaos?error=0.3&latency=200
Usage: python3 fake_ems_api.py [port]
"""
import json
import os
import random
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

STATE = {"error": float(os.environ.get("CHAOS_ERROR_RATE", "0")), "latency": int(os.environ.get("CHAOS_LATENCY_MS", "0"))}
EMPLOYEES = [{"id": i, "name": f"Employee {i}"} for i in range(1, 51)]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # quiet
        pass

    def send(self, code: int, body: object) -> None:
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):  # noqa: N802
        url = urlparse(self.path)
        if url.path == "/chaos":
            q = parse_qs(url.query)
            STATE["error"] = float(q.get("error", [STATE["error"]])[0])
            STATE["latency"] = int(q.get("latency", [STATE["latency"]])[0])
            return self.send(200, STATE)
        if url.path == "/health/live":
            return self.send(200, {"status": "Healthy"})
        time.sleep((STATE["latency"] + random.uniform(5, 25)) / 1000)
        if random.random() < STATE["error"]:
            return self.send(500, {"error": "injected failure"})
        if url.path == "/api/employees":
            return self.send(200, EMPLOYEES[:20])
        if url.path.startswith("/api/employees/"):
            return self.send(200, EMPLOYEES[int(url.path.rsplit("/", 1)[1]) % 50])
        return self.send(404, {"error": "not found"})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    print(f"fake EMS API on :{port} chaos={STATE}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
