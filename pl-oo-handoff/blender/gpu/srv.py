"""Runs on the rented GPU pod: installs Blender (bpy), receives the scene, renders frames, serves them back.
Every request needs the X-Token header to match $TOKEN. Endpoints: GET /status, POST /upload (tar.gz of the job),
POST /run (JSON {"frames": [...], "env": {...}}), GET /list, GET /file/<name>."""
import http.server, json, os, subprocess, tarfile, threading, io, time
TOKEN = os.environ["TOKEN"]; W = "/work"; os.makedirs(W, exist_ok=True)
state = {"setup": "starting", "render": "idle", "log": []}
def log(m): state["log"] = (state["log"] + [time.strftime("%H:%M:%S ") + str(m)])[-40:]
def sh(c):
    log("$ " + c[:120]); p = subprocess.run(c, shell=True, capture_output=True, text=True)
    if p.returncode: log(p.stdout[-500:] + p.stderr[-1500:]); raise RuntimeError(c)
def setup():
    try:
        sh("apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libxrender1 libxi6 libxkbcommon0 libsm6 libxxf86vm1 libxfixes3 libgl1 libegl1 > /dev/null")
        sh("pip install -q uv && uv python install 3.13 && uv venv -q -p 3.13 /bl && uv pip install -q --python /bl/bin/python bpy==5.3.0 numpy")
        state["setup"] = "ready"; log("setup ready")
    except Exception as e: state["setup"] = "failed: " + str(e)
def render(frames, env):
    state["render"] = "running"
    e = dict(os.environ, **env); cmd = ["/bl/bin/python", "build2.py", "exp2", "out", "0", "1260"] + [str(f) for f in frames]
    with open(f"{W}/render.log", "a") as lf: p = subprocess.run(cmd, cwd=W, env=e, stdout=lf, stderr=subprocess.STDOUT)
    state["render"] = f"done rc={p.returncode}"
class H(http.server.BaseHTTPRequestHandler):
    def ok(self, body, ctype="application/json"):
        b = body if isinstance(body, bytes) else json.dumps(body).encode(); self.send_response(200); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def auth(self):
        if self.headers.get("X-Token") != TOKEN: self.send_response(403); self.end_headers(); return False
        return True
    def do_GET(self):
        if not self.auth(): return
        out = f"{W}/out"
        if self.path == "/status":
            tail = open(f"{W}/render.log").read()[-1500:] if os.path.exists(f"{W}/render.log") else ""
            return self.ok({**state, "done": len(os.listdir(out)) if os.path.isdir(out) else 0, "render_log": tail})
        if self.path == "/list":
            now = time.time(); fs = [f for f in sorted(os.listdir(out))] if os.path.isdir(out) else []
            return self.ok([f for f in fs if f.endswith(".png") and now - os.path.getmtime(f"{out}/{f}") > 3])
        if self.path.startswith("/file/"):
            n = os.path.basename(self.path[6:]); return self.ok(open(f"{out}/{n}", "rb").read(), "image/png")
        self.send_response(404); self.end_headers()
    def do_POST(self):
        if not self.auth(): return
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/upload":
            tarfile.open(fileobj=io.BytesIO(body), mode="r:gz").extractall(W); log("uploaded"); return self.ok({"ok": True})
        if self.path == "/run":
            j = json.loads(body); threading.Thread(target=render, args=(j["frames"], j.get("env", {})), daemon=True).start(); return self.ok({"ok": True})
        self.send_response(404); self.end_headers()
    def log_message(self, *a): pass
threading.Thread(target=setup, daemon=True).start()
http.server.ThreadingHTTPServer(("0.0.0.0", 8000), H).serve_forever()
