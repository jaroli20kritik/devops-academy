# Fake EMS /health: pehli 2 requests pe 503 (app warm-up), phir 200.
from http.server import BaseHTTPRequestHandler, HTTPServer
n = {"c": 0}
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def do_GET(self):
        n["c"] += 1
        ok = self.path == "/health" and n["c"] > 2
        body = b'{"status":"Healthy"}' if ok else b'{"status":"Starting"}'
        self.send_response(200 if ok else 503)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
HTTPServer(("127.0.0.1", 8088), H).serve_forever()
