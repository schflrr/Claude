// node render.mjs <frames.jsonl> <outdir>: one RGBA PNG per line (transparent window)
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import readline from "node:readline";
import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [framesPath, outDir] = process.argv.slice(2); fs.mkdirSync(outDir, { recursive: true });
const here = path.dirname(new URL(import.meta.url).pathname);
const roots = { "/c/": here, "/vendor/": "/home/user/arzateruben22/claude/kits/cinema/vendor" };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); let f = u === "/" ? path.join(here, "index.html") : null;
  for (const [k, d] of Object.entries(roots)) if (u.startsWith(k)) f = path.join(d, u.slice(k.length));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": f.endsWith(".js") ? "text/javascript" : "text/html" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
const rl = readline.createInterface({ input: fs.createReadStream(framesPath) }); const masks = [];
for await (const line of rl) { if (!line.trim()) continue; const f = JSON.parse(line);
  masks.push(await page.evaluate((f) => window.C.frame(f), f));
  await page.screenshot({ path: path.join(outDir, `${String(f.i).padStart(5, "0")}.png`), omitBackground: true }); }
fs.writeFileSync(path.join(outDir, "masks.json"), JSON.stringify(masks));
await browser.close(); server.close(); console.error("done", masks.length);
