// node export.mjs <outdir> <t0> <t1>: dump the PL scene for Blender: static meshes (world space), figure parts (local) + per-frame matrices, camera, maps
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [out, t0, t1] = process.argv.slice(2); fs.mkdirSync(path.join(out, "bin"), { recursive: true }); fs.mkdirSync(path.join(out, "maps"), { recursive: true });
const here = path.dirname(new URL(import.meta.url).pathname);
const roots = { "/c/": here, "/vendor/": "/home/user/arzateruben22/claude/kits/cinema/vendor" };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); let f = u === "/" ? path.join(here, "index.html") : null;
  for (const [k, d] of Object.entries(roots)) if (u.startsWith(k)) f = path.join(d, u.slice(k.length));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "Content-Type": f.endsWith(".js") ? "text/javascript" : "text/html" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } }); page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.READY === true, null, { timeout: 240000 }); await page.evaluate(() => { window.__NORENDER = true; });
await page.evaluate((t) => {
  const { scene, fig, frameAt, THREE } = window.__S; frameAt(t); scene.updateMatrixWorld(true);
  const b64 = (ta) => { const u = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const maps = new Map(); const mapRec = (tx) => { if (!tx || !tx.image) return null; if (!maps.has(tx)) { let url = null; const im = tx.image;
      if (im.toDataURL) url = im.toDataURL("image/png");
      else if (im.data && im.width) { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); const id = g.createImageData(im.width, im.height);
        const d = im.data; for (let i = 0; i < id.data.length; i++) id.data[i] = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? d[i] : Math.round(Math.min(1, Math.max(0, d[i])) * 255);
        g.putImageData(id, 0, 0); url = c.toDataURL("image/png"); }
      maps.set(tx, { id: "m" + maps.size, url, flipY: tx.flipY, srgb: tx.colorSpace === "srgb" }); }
    tx.updateMatrix(); return { id: maps.get(tx).id, m: tx.matrix.elements.slice() }; };
  const matRec = (m) => ({ type: m.type, color: m.color ? m.color.toArray() : [1, 1, 1], rough: m.roughness ?? 0.5, metal: m.metalness ?? 0, clearcoat: m.clearcoat || 0, ccRough: m.clearcoatRoughness || 0,
    transmission: m.transmission || 0, ior: m.ior || 1.5, thickness: m.thickness || 0, emissive: m.emissive ? m.emissive.toArray() : [0, 0, 0], emissiveI: m.emissiveIntensity ?? 1, opacity: m.opacity, transparent: m.transparent,
    sheen: m.sheen || 0, sheenColor: m.sheenColor ? m.sheenColor.toArray() : null, map: mapRec(m.map), roughMap: mapRec(m.roughnessMap), bumpMap: mapRec(m.bumpMap), bumpScale: m.bumpScale ?? 1, normalMap: mapRec(m.normalMap), side: m.side, vcol: !!m.vertexColors, name: m.name });
  const inFig = (o) => { for (let p = o; p; p = p.parent) if (p === fig.group) return true; return false; };
  const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const meshes = []; let k = 0;
  scene.traverse((o) => { if (!o.isMesh) return; const f = inFig(o); let g = o.geometry; if (g.index) g = g.toNonIndexed ? g : g; 
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, col = g.attributes.color, idx = g.index;
    const n = o.isInstancedMesh ? o.count : 1; const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3();
    const nv = pos.count, P = new Float32Array(nv * 3 * n), N = new Float32Array(nv * 3 * n), U = uv ? new Float32Array(nv * 2 * n) : null, C = col ? new Float32Array(nv * 3 * n) : null;
    const ni = idx ? idx.count : nv, I = new Uint32Array(ni * n);
    for (let j = 0; j < n; j++) {
      M.identity(); if (o.isInstancedMesh) { o.getMatrixAt(j, IM); M.copy(IM); }
      NM.getNormalMatrix(M);
      for (let i = 0; i < nv; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); P.set([v.x, v.y, v.z], (j * nv + i) * 3);
        if (nor) { v.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize(); N.set([v.x, v.y, v.z], (j * nv + i) * 3); }
        if (U) U.set([uv.getX(i), uv.getY(i)], (j * nv + i) * 2); if (C) C.set([col.getX(i), col.getY(i), col.getZ(i)], (j * nv + i) * 3); }
      for (let i = 0; i < ni; i++) I[j * ni + i] = j * nv + (idx ? idx.getX(i) : i);
    }
    const id = (f ? "fig" : "s") + (k++); o.userData.__id = id;
    meshes.push({ id, fig: f, name: o.name || g.type, mat: matRec(Array.isArray(o.material) ? o.material[0] : o.material), cast: o.castShadow, P: b64(P), N: nor ? b64(N) : null, U: U ? b64(U) : null, C: C ? b64(C) : null, I: b64(I) });
  });
  window.__EXP = { meshes, maps: [...maps.values()] };
}, +t0);
const n = await page.evaluate(() => window.__EXP.meshes.length); const manifest = { meshes: [], maps: [] };
for (let i = 0; i < n; i++) { const m = await page.evaluate((i) => window.__EXP.meshes[i], i);
  for (const key of ["P", "N", "U", "C", "I"]) if (m[key]) { fs.writeFileSync(path.join(out, "bin", `${m.id}_${key}.bin`), Buffer.from(m[key], "base64")); m[key] = true; }
  manifest.meshes.push(m); }
for (const mp of await page.evaluate(() => window.__EXP.maps)) { if (mp.url) fs.writeFileSync(path.join(out, "maps", mp.id + ".png"), Buffer.from(mp.url.split(",")[1], "base64")); delete mp.url; manifest.maps.push(mp); }
// per frame: figure part matrices, camera, sun
const frames = [];
for (let i = Math.round(+t0 * 30); i < Math.round(+t1 * 30); i++) {
  frames.push(await page.evaluate((i) => { const { scene, fig, frameAt, cam } = window.__S; const o = frameAt(i / 30); scene.updateMatrixWorld(true); const parts = {};
    scene.traverse((m) => { if (m.isMesh && m.userData.__id) parts[m.userData.__id] = [Array.from(m.matrixWorld.elements, (v) => +v.toPrecision(9)), (() => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; })()]; });
    return { i, t: i / 30, shot: o.shot, H: o.H, figMid: o.figMid, figTop: o.figTop, figFoot: o.figFoot, cam: { pos: cam.position.toArray(), quat: cam.quaternion.toArray(), fov: cam.fov, aspect: cam.aspect, near: cam.near }, parts, figPos: fig.group.position.toArray(), figScale: fig.group.scale.x }; }, i));
}
manifest.frames = frames;
manifest.light = await page.evaluate(() => { const L = []; window.__S.scene.traverse((o) => { if (o.isLight) L.push({ type: o.type, color: o.color.toArray(), intensity: o.intensity, pos: o.position.toArray(), ground: o.groundColor ? o.groundColor.toArray() : null }); }); return L; });
manifest.bg = await page.evaluate(() => window.__S.scene.background.toArray());
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest));
console.log("meshes", manifest.meshes.length, "maps", manifest.maps.length, "frames", frames.length);
await browser.close(); server.close();
