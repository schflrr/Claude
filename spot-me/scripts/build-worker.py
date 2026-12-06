"""Bundle the site into one Cloudflare Worker script (no separate asset upload needed).
Usage, from spot-me/:  python3 scripts/build-worker.py && (cd .worker && npx wrangler deploy)
Writes .worker/worker.js and .worker/wrangler.jsonc. Text files are inlined; images are base64."""
import base64, json, os

TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png"}
INCLUDE = ["index.html", "sw.js", "manifest.webmanifest", "css", "js", "icons"]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, ".worker"); os.makedirs(out, exist_ok=True)
files = {}
for top in INCLUDE:
    path = os.path.join(root, top)
    walk = os.walk(path) if os.path.isdir(path) else [(root, [], [top])]
    for d, _, names in walk:
        for n in names:
            full = os.path.join(d, n); ext = os.path.splitext(n)[1]
            if ext not in TYPES: continue
            rel = "/" + os.path.relpath(full, root).replace(os.sep, "/")
            raw = open(full, "rb").read()
            files[rel] = [TYPES[ext], 1, base64.b64encode(raw).decode()] if ext == ".png" else [TYPES[ext], 0, raw.decode("utf-8")]

src = "const FILES = " + json.dumps(files) + ";\n" + r"""
const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=(self)" };
const bin = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export default { async fetch(req) {
  const u = new URL(req.url); let p = u.pathname;
  if (!FILES[p]) p = p.includes(".") ? p : "/index.html";
  const f = FILES[p]; if (!f) return new Response("Not found", { status: 404, headers: SEC });
  const fresh = p === "/index.html" || p === "/sw.js" || p === "/manifest.webmanifest";
  return new Response(f[1] ? bin(f[2]) : f[2], { headers: { ...SEC, "content-type": f[0], "cache-control": fresh ? "no-cache" : "public, max-age=300" } });
} };
"""
open(os.path.join(out, "worker.js"), "w").write(src)
open(os.path.join(out, "wrangler.jsonc"), "w").write('{ "name": "spot-me", "main": "worker.js", "compatibility_date": "2026-11-01", "workers_dev": true, "preview_urls": false }\n')
print(f"{len(files)} files -> .worker/worker.js ({os.path.getsize(os.path.join(out, 'worker.js')) // 1024} KB)")
