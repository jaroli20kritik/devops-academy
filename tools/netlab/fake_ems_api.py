# Lab ke liye chhoti fake EMS API (asli ASP.NET Core nahi) — sirf HTTP behaviour dikhane ke liye
import json, socket, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
EMP = [{"id": 1, "fullName": "Ravi Kumar", "department": "IT"},
       {"id": 2, "fullName": "Priya Sharma", "department": "HR"}]
NAME = sys.argv[2] if len(sys.argv) > 2 else socket.gethostname()
class H(BaseHTTPRequestHandler):
    server_version = "EmsApi/1.0"; sys_version = ""; protocol_version = "HTTP/1.1"
    def send(self, code, body=None, ctype="application/json", extra=None):
        data = b"" if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
        self.send_response(code); self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data))); self.send_header("X-Served-By", NAME)
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path == "/health": return self.send(200, b"Healthy", "text/plain")
        if self.path == "/api/employees": return self.send(200, EMP)
        if self.path.startswith("/api/employees/"):
            i = self.path.rsplit("/", 1)[1]
            m = [e for e in EMP if str(e["id"]) == i]
            return self.send(200, m[0]) if m else self.send(404, {"title": "Not Found", "status": 404})
        if self.path == "/api/crash": return self.send(500, {"title": "Internal Server Error", "status": 500})
        if self.path == "/whoami": return self.send(200, {"servedBy": NAME, "clientIp": self.client_address[0], "xForwardedFor": self.headers.get("X-Forwarded-For")})
        self.send(404, {"title": "Not Found", "status": 404})
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); raw = self.rfile.read(n)
        if self.path != "/api/employees": return self.send(404, {"title": "Not Found", "status": 404})
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            return self.send(415, {"title": "Unsupported Media Type", "status": 415})
        try: body = json.loads(raw)
        except Exception: return self.send(400, {"title": "Bad Request", "status": 400})
        if not body.get("fullName"): return self.send(400, {"title": "One or more validation errors occurred.", "status": 400, "errors": {"FullName": ["The FullName field is required."]}})
        new = {"id": len(EMP) + 1, **body}; EMP.append(new)
        self.send(201, new, extra={"Location": f"/api/employees/{new['id']}"})
    def log_message(self, *a): pass
HTTPServer(("0.0.0.0", int(sys.argv[1]) if len(sys.argv) > 1 else 8080), H).serve_forever()
