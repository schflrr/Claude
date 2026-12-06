// node export.mjs <outdir> <i0> <i1>: dump the long film's scene for Blender (16:9, 2560x1440 framing).
// Geometry + maps once (manifest.json, scene at t=0 so the drop is round). Frames in self-contained blocks of 150
// (frames/BNNN.json): the first frame of a block lists every part; later frames list only parts whose matrix/visibility changed.
// Resumable: blocks already written are skipped. Several exporters can run on disjoint block ranges.
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [out, i0s, i1s] = process.argv.slice(2); const I0 = +i0s, I1 = +i1s, BL = 150, W = 2560, H = 1440;
for (const d of ["bin", "maps", "frames"]) fs.mkdirSync(path.join(out, d), { recursive: true });
const here = path.join(path.dirname(new URL(import.meta.url).pathname), "../page");
const roots = { "/c/": here, "/vendor/": path.join(here, "../../vendor") };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); let f = u === "/" ? path.join(here, "index.html") : null;
  for (const [k, d] of Object.entries(roots)) if (u.startsWith(k)) f = path.join(d, u.slice(k.length));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "Content-Type": f.endsWith(".js") ? "text/javascript" : "text/html" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?w=${W}&h=${H}`); await page.waitForFunction(() => window.READY === true, null, { timeout: 240000 });
await page.evaluate(() => { window.__NORENDER = true; });
// ids are assigned in traversal order, so every exporter process gets the same ids
await page.evaluate(() => { const { scene, fig } = window.__S; let k = 0; const inFig = (o) => { for (let p = o; p; p = p.parent) if (p === fig.group) return true; return false; };
  scene.traverse((o) => { if (o.isMesh) o.userData.__id = (inFig(o) ? "fig" : "s") + (k++); }); });
if (!fs.existsSync(path.join(out, "manifest.json"))) {
  await page.evaluate(() => {
    const { scene, fig, frameAt, THREE } = window.__S; frameAt(0); scene.updateMatrixWorld(true);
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
    const meshes = [];
    scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry;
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
      meshes.push({ id: o.userData.__id, fig: o.userData.__id.startsWith("fig"), drop: o === window.__S.drop, name: o.name || g.type, mat: matRec(Array.isArray(o.material) ? o.material[0] : o.material), cast: o.castShadow,
        P: b64(P), N: nor ? b64(N) : null, U: U ? b64(U) : null, C: C ? b64(C) : null, I: b64(I) });
    });
    window.__EXP = { meshes, maps: [...maps.values()] };
  });
  const n = await page.evaluate(() => window.__EXP.meshes.length); const manifest = { meshes: [], maps: [], W, H, block: BL };
  for (let i = 0; i < n; i++) { const m = await page.evaluate((i) => window.__EXP.meshes[i], i);
    for (const key of ["P", "N", "U", "C", "I"]) if (m[key]) { fs.writeFileSync(path.join(out, "bin", `${m.id}_${key}.bin`), Buffer.from(m[key], "base64")); m[key] = true; }
    manifest.meshes.push(m); }
  for (const mp of await page.evaluate(() => window.__EXP.maps)) { if (mp.url) fs.writeFileSync(path.join(out, "maps", mp.id + ".png"), Buffer.from(mp.url.split(",")[1], "base64")); delete mp.url; manifest.maps.push(mp); }
  manifest.light = await page.evaluate(() => { const L = []; window.__S.scene.traverse((o) => { if (o.isLight) L.push({ type: o.type, color: o.color.toArray(), intensity: o.intensity, pos: o.position.clone().sub(o.target ? o.target.position : new window.__S.THREE.Vector3()).toArray(), ground: o.groundColor ? o.groundColor.toArray() : null }); }); return L; });
  manifest.bg = await page.evaluate(() => window.__S.scene.background.toArray());
  fs.writeFileSync(path.join(out, "manifest.json.tmp"), JSON.stringify(manifest)); fs.renameSync(path.join(out, "manifest.json.tmp"), path.join(out, "manifest.json"));
  console.log("meshes", manifest.meshes.length, "maps", manifest.maps.length);
}
for (let b = Math.floor(I0 / BL); b * BL < I1; b++) {
  const f = path.join(out, "frames", `B${String(b).padStart(3, "0")}.json`); if (fs.existsSync(f)) continue;
  const t = Date.now();
  const frames = await page.evaluate(([a, z]) => { const { scene, fig, frameAt, cam, drop, ghost } = window.__S; const prev = {}; const res = [];
    for (let i = a; i < z; i++) {
      drop.userData.dent = null; const o = frameAt(i / 30); scene.updateMatrixWorld(true); const parts = {};
      scene.traverse((m) => { if (!m.isMesh) return; let vis = true; for (let p = m; p; p = p.parent) if (!p.visible) { vis = false; break; }
        const rec = [Array.from(m.matrixWorld.elements, (v) => +v.toPrecision(9)), vis], key = JSON.stringify(rec);
        if (prev[m.userData.__id] !== key) { parts[m.userData.__id] = rec; prev[m.userData.__id] = key; } });
      let gop = 0; ghost.group.traverse((m) => { if (m.isMesh) gop = m.material.opacity; });
      const dn = drop.userData.dent && drop.userData.dent[3] !== 0 ? drop.userData.dent.map((v) => +v.toPrecision(9)) : null;
      res.push({ ...o, i, cam: { pos: cam.position.toArray(), quat: cam.quaternion.toArray(), fov: cam.fov, aspect: cam.aspect, near: cam.near }, parts, figPos: fig.group.position.toArray(), figScale: fig.group.scale.x, ghostOp: gop, dent: dn });
    }
    return res; }, [b * BL, Math.min((b + 1) * BL, 16500)]);
  fs.writeFileSync(f + ".tmp", JSON.stringify(frames)); fs.renameSync(f + ".tmp", f);
  console.log("block", b, frames.length, ((Date.now() - t) / 1000).toFixed(1) + "s", (fs.statSync(f).size / 1e6).toFixed(2) + "MB");
}
await browser.close(); server.close();
