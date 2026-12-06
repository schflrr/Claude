"""Drive several GPU pods from one queue of 150-frame blocks. Each pod: wait for setup, upload the job, then take the next
block when idle, fetch its segment to seg/, repeat; terminate the pod when the queue is empty. Safe to restart: blocks with a
segment in seg/ are skipped, and a pod still busy is waited for and its segments fetched first.
Usage: python driver.py PODS_JSON JOB_TGZ   (PODS_JSON: [{"id","tok"}, ...])"""
import json, os, re, statistics, subprocess, sys, threading, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); SEG = os.environ.get("SEGDIR", os.path.join(HERE, "../seg")); os.makedirs(SEG, exist_ok=True)
PODS, TGZ = json.load(open(sys.argv[1])), sys.argv[2]
ENV = {"SPP": "12", "RES": "1.0", "DEVICE": "OPTIX"}
# the queue: heaviest chapters first so the tail is short; 107-109 together (the end card reuses frame 16199); 0-1 wait for the voice-over
w = lambda b: 2 if 76 <= b <= 98 or 52 <= b <= 66 else 1
items = [[b] for b in sorted(set(range(2, 107)), key=lambda b: -w(b))] + [[107, 108, 109]]
if os.environ.get("VO"): items.append([0, 1])   # the cold open (captions match the voice-over script)
if os.environ.get("BLOCKS"): items = [[int(b)] for b in os.environ["BLOCKS"].split(",")]   # a re-render pass: just these blocks, in this order
have = lambda b: os.path.exists(f"{SEG}/B{b:03d}.mp4")
lock = threading.Lock(); claimed = set()
def pop(n=1):   # up to n queue items as one job, so a pod keeps working through its whole share even if this driver dies
    out = []
    with lock:
        for it in items:
            if len(out) >= n: break
            if tuple(it) not in claimed and not all(have(b) for b in it): claimed.add(tuple(it)); out.append(it)
    return out
def log(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
def req(p, path, data=None, t=60):
    r = urllib.request.Request(f"https://{p['id']}-8000.proxy.runpod.net{path}", data=data, headers={"X-Token": p["tok"], "User-Agent": "curl/8.5.0"})
    with urllib.request.urlopen(r, timeout=t) as f: return f.read()
def st(p):
    try: return json.loads(req(p, "/status"))
    except Exception: return None
def fetch(p):
    try: names = json.loads(req(p, "/list?seg"))
    except Exception: return
    for n in names:
        dst = f"{SEG}/{n}"
        if os.path.exists(dst): continue
        try:
            open(dst + ".part", "wb").write(req(p, "/file/seg/" + n, t=900))
            if subprocess.run(["ffprobe", "-v", "error", dst + ".part"]).returncode == 0: os.rename(dst + ".part", dst); log(p["id"], "got", n)
        except Exception as e: log(p["id"], "fetch err", n, e)
def terminate(p):
    q = json.dumps({"query": 'mutation { podTerminate(input: {podId: "%s"}) }' % p["id"]})
    subprocess.run(["curl", "-s", "-m", "60", "https://api.runpod.io/graphql", "-H", "Content-Type: application/json", "-d", q], capture_output=True); log(p["id"], "terminated")
def slow(s):   # a healthy RTX 4090 renders a frame in ~1.5-4 s; a machine whose card isn't visible falls back to its CPU at 40-75 s
    L = s.get("render_log", "")
    if "devices [" in L and "OPTIX" not in L.split("devices [")[-1][:400]: return True
    ts = [float(x) for x in re.findall(r"frame \d+ ([\d.]+) s", L)][-6:]
    return len(ts) >= 4 and statistics.median(ts) > float(os.environ.get("SLOW", "25"))
def run(p):
    while True:   # setup
        s = st(p)
        if s and s["setup"] == "ready": break
        if s and s["setup"].startswith("failed"): log(p["id"], "setup failed", s["setup"]); terminate(p); return
        time.sleep(20)
    while (s := st(p)) is None or s["render"] == "running": fetch(p); time.sleep(30)   # busy from before a restart
    fetch(p)
    if not p.get("uploaded"):
        for k in range(5):
            try: req(p, "/upload", open(TGZ, "rb").read(), t=600); break
            except Exception as e: log(p["id"], "upload err", e); time.sleep(10)
        p["uploaded"] = True; log(p["id"], "uploaded")
    while (its := pop(p.get("batch", 1))):
        it = [b for x in its for b in x]; log(p["id"], "blocks", it)
        try: req(p, "/run", json.dumps({"job": it, "env": ENV}).encode())
        except Exception as e: log(p["id"], "run err", e); [claimed.discard(tuple(x)) for x in its]; time.sleep(30); continue
        time.sleep(20)
        while True:
            s = st(p)
            if s and s["render"] != "running": break
            if s and slow(s): log(p["id"], "too slow / no GPU, dropping it:", s["render_log"][-200:].replace("\n", " ")); [claimed.discard(tuple(x)) for x in its]; terminate(p); return
            fetch(p); time.sleep(30)
        fetch(p)
        miss = [b for b in it if not have(b)]
        if miss: log(p["id"], "missing after run", miss, (s or {}).get("render_log", "")[-300:]); [claimed.discard(tuple(x)) for x in its if any(b in miss for b in x)]; time.sleep(10)
    terminate(p)
for p in PODS:   # after a restart: a pod already busy keeps its block; claim it so nobody renders it twice
    s = st(p); fr = re.findall(r"frame (\d+) ", (s or {}).get("render_log", "")) if s and s["render"] == "running" else []
    if fr:
        b = int(fr[-1]) // 150; it = next((x for x in items if b in x), None)
        if it: claimed.add(tuple(it)); log(p["id"], "busy with", it)
ts = [threading.Thread(target=run, args=(p,)) for p in PODS]
for t in ts: t.start()
for t in ts: t.join()
log("ALLDONE", sum(have(b) for x in items for b in x), "of", sum(len(x) for x in items), "queued segments")
