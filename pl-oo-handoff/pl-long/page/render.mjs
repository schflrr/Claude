// node render.mjs frames <i0> <i1> <outdir>   |   node render.mjs stills <outdir> t1 t2 ...
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [mode, ...args] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const roots = { "/c/": here, "/vendor/": path.join(here, "../../vendor") };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); let f = u === "/" ? path.join(here, "index.html") : null;
  for (const [k, d] of Object.entries(roots)) if (u.startsWith(k)) f = path.join(d, u.slice(k.length));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": f.endsWith(".js") ? "text/javascript" : "text/html" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 720) } });
if (process.env.DBG) await page.addInitScript((d) => { window.DBG = d; }, JSON.parse(process.env.DBG));
page.on("pageerror", (e) => console.error("pageerror", e.message)); page.on("console", (m) => { if (m.type() === "error") console.error("console", m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/?w=${process.env.VW || 1280}&h=${process.env.VH || 720}`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 240000 });
const shot = async (out, fn, arg) => { const info = await page.evaluate(fn, arg); await page.screenshot({ path: out, type: "jpeg", quality: 93 }); return info; };
if (mode === "shoe") console.log(JSON.stringify(await page.evaluate(() => window.SHOEPIX(0, 16500, 5))));
else if (mode === "eval") console.log(JSON.stringify(await page.evaluate(() => window.Q())));
else if (mode === "frames") { const [i0, i1, outDir] = [+args[0], +args[1], args[2]]; fs.mkdirSync(outDir, { recursive: true });
  for (let i = i0; i < i1; i += +(process.env.STEP || 1)) { const out = path.join(outDir, `${String(i).padStart(5, "0")}.jpg`); if (fs.existsSync(out) && fs.existsSync(out + ".json")) continue;
    const info = await shot(out, (i) => window.P.frame(i), i); fs.writeFileSync(out + ".json", JSON.stringify(info)); if (i % 50 === 0) console.error("frame", i); } }
else { const [outDir, ...ts] = args; fs.mkdirSync(outDir, { recursive: true });
  for (const t of ts) { const info = await shot(path.join(outDir, `s_${t}.jpg`), (t) => window.P.at(+t), t); console.log(t, JSON.stringify(info)); } }
await browser.close(); server.close(); console.error("done");
