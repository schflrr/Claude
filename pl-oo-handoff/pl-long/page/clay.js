// The Possibility Lab figure from 3 Dec 2026 on (owner's reference: three views of a faceless blue clay figure).
// Matte, saturated blue modelling clay with a fine pitted, slightly cracked surface. A big round head sitting straight
// on a soft pear body (no neck, no face), short rounded arms hanging close, short thick legs, big rounded feet.
// Same interface as robot.js createRobot(), so every existing pose and timeline drives it unchanged:
//
//   import { createClay } from "../set/clay.js";
//   const fig = createClay({ height: 1 });  scene.add(fig.group);
//   fig.set({ head: { x, y, z }, armL: { z, e, x, ex }, armR: {...}, legL: { x, z, k }, legR: {...}, lean, yaw, tilt, rise, at })
//
// `expr` is accepted and ignored (faceless). Body space matches robot.js: feet on y = 0.265, top of head y = 1.90,
// facing +z, scaled by height / 1.75.
import * as THREE from "three";

// ---- procedural clay surface: bump (pits, thumb-smoothed lumps, fine cracks) + a faint albedo mottle
const clayMaps = (() => {
  let cache = null;
  return () => {
    if (cache) return cache;
    const N = 512, bump = new Uint8Array(N * N * 4), alb = new Uint8Array(N * N * 4);
    const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const vn = (x, y, p) => {                     // tileable value noise, period p
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const g = (a, b) => h(((a % p) + p) % p, ((b % p) + p) % p);
      return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
    };
    const cell = (x, y, p) => {                  // tileable worley: distance to nearest and second-nearest point
      const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = xi + i, cy = yi + j, px = ((cx % p) + p) % p, py = ((cy % p) + p) % p;
        const dx = cx + h(px, py * 1.7 + 3.1) - x, dy = cy + h(px * 2.3 + 1.3, py) - y, d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      return [d1, d2];
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      let f = 0, a = 0.5, s = 4;
      for (let o = 0; o < 5; o++) { f += a * vn(u * s, v * s, s); a *= 0.5; s *= 2; }
      const [p1] = cell(u * 26, v * 26, 26);
      const pit = Math.max(0, 1 - p1 / 0.16);                    // small pits
      const [c1, c2] = cell(u * 7, v * 7, 7);
      const crack = Math.max(0, 1 - (c2 - c1) / 0.022) * Math.max(0, vn(u * 5, v * 5, 5) - 0.62) * 2.6;   // a few faint hairline cracks
      const fine = vn(u * 96, v * 96, 96);
      let b = 0.5 + 0.34 * (f - 0.5) + 0.12 * (fine - 0.5) - 0.30 * pit * pit - 0.18 * crack;
      b = Math.max(0, Math.min(1, b));
      const k = (y * N + x) * 4, B = Math.round(b * 255);
      bump[k] = bump[k + 1] = bump[k + 2] = B; bump[k + 3] = 255;
      const m = 0.95 + 0.08 * f - 0.07 * pit - 0.05 * crack;     // darker in pits and cracks, faint mottle
      const A = Math.round(Math.max(0, Math.min(1, m)) * 255);
      alb[k] = alb[k + 1] = alb[k + 2] = A; alb[k + 3] = 255;
    }
    const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    cache = { bump: tex(bump, false), alb: tex(alb, true) };
    return cache;
  };
})();

export const createClay = (o = {}) => {
  const H = o.height ?? 1;
  const maps = clayMaps();
  const clay = (rep = 1) => {
    const b = maps.bump.clone(), a = maps.alb.clone(); b.repeat.set(rep, rep); a.repeat.set(rep, rep); b.needsUpdate = a.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: o.body || "#4a8cf6", map: a, bumpMap: b, bumpScale: o.bumpScale ?? 4.5, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 });
  };
  const mBody = clay(2), mHead = clay(2), mLimb = clay(1.2);
  // hand-made look: push every surface in and out a little with smooth 3D noise (same position -> same push, so seams stay closed)
  const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z;
    const fu = u * u * (3 - 2 * u), fv = v * v * (3 - 2 * v), fw = w * w * (3 - 2 * w); let r = 0;
    for (let k = 0; k < 8; k++) { const i = k & 1, j = (k >> 1) & 1, l = k >> 2; r += h3(X + i, Y + j, Z + l) * (i ? fu : 1 - fu) * (j ? fv : 1 - fv) * (l ? fw : 1 - fw); }
    return r; };
  const lumpy = (mesh, amp, freq, seed = 0) => {
    const g = mesh.geometry; g.computeVertexNormals(); const P = g.attributes.position, Nn = g.attributes.normal, v = new THREE.Vector3();
    const sc = mesh.scale;
    for (let i = 0; i < P.count; i++) {
      v.set(P.getX(i) * sc.x, P.getY(i) * sc.y, P.getZ(i) * sc.z);
      const d = amp * ((vn3(v.x * freq + seed, v.y * freq, v.z * freq) - 0.5) * 1.4 + (vn3(v.x * freq * 2.7, v.y * freq * 2.7 + seed, v.z * freq * 2.7) - 0.5) * 0.5);
      P.setXYZ(i, P.getX(i) + Nn.getX(i) * d / sc.x, P.getY(i) + Nn.getY(i) * d / sc.y, P.getZ(i) + Nn.getZ(i) * d / sc.z);
    }
    P.needsUpdate = true; g.computeVertexNormals(); return mesh; };
  const ell = (sx, sy, sz, m, seg = [64, 44]) => { const g = new THREE.Mesh(new THREE.SphereGeometry(1, seg[0], seg[1]), m); g.scale.set(sx, sy, sz); return g; };
  // a soft tapered tube between two end domes (radius r0 at the bottom end, r1 at the top), `len` between dome centres
  const tube = (r0, r1, len, m) => { const pts = [], K = 14;
    for (let k = 0; k <= K; k++) { const a = -Math.PI / 2 + (Math.PI / 2) * (k / K); pts.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.cos(a)), -len / 2 + r0 * Math.sin(a))); }
    for (let k = 0; k <= K; k++) { const a = (Math.PI / 2) * (k / K); pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), len / 2 + r1 * Math.sin(a))); }
    const geo = new THREE.LatheGeometry(pts, 56), P = geo.attributes.position, UV = geo.attributes.uv, circ = Math.PI * (r0 + r1);
    for (let i = 0; i < P.count; i++) UV.setY(i, P.getY(i) / circ);       // texture runs at the same scale along the limb as around it (no streaks)
    UV.needsUpdate = true;
    const t = new THREE.Mesh(geo, m); t.rotation.y = Math.PI; return t; };   // UV seam to the back
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shadowy = (g) => g.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });

  // torso (reference: a full, rounded body with a low belly, sloping shoulders, the legs growing out of its rounded base)
  const prof = [[0.0, 0.795], [0.11, 0.806], [0.175, 0.845], [0.206, 0.91], [0.212, 0.98], [0.198, 1.05], [0.178, 1.12], [0.156, 1.195], [0.13, 1.262], [0.085, 1.31], [0.0, 1.33]];
  const tp = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(64).map((v) => new THREE.Vector2(Math.max(1e-4, v.x), v.y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(tp, 72), mBody); torso.scale.set(1.0, 1, 0.84); torso.rotation.y = Math.PI;
  { const P = torso.geometry.attributes.position;                 // the belly sits forward, low
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); if (z > 0) P.setZ(i, z + 0.05 * Math.exp(-(((y - 0.96) / 0.1) ** 2)) * (z / 0.22)); } }
  lumpy(torso, 0.014, 6, 1.3); body.add(torso);

  // head: one big, slightly irregular ball resting straight on the body (pivot at the neck)
  const head = new THREE.Group(); head.position.set(0, 1.30, 0.0); body.add(head);
  const skull = lumpy(ell(0.302, 0.292, 0.296, mHead, [112, 80]), 0.013, 4.5, 4.1); skull.position.set(0, 0.30, -0.005); head.add(skull);

  // arms: thick, a little away from the body, slightly bent, ending in a rounded club of a hand at hip height
  const arm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.15, 1.215, -0.01); body.add(sh);
    const cap = lumpy(ell(0.08, 0.08, 0.076, mLimb, [36, 26]), 0.010, 9, 3 * s); sh.add(cap);
    const up = lumpy(tube(0.074, 0.079, 0.19, mLimb), 0.010, 9, 3 * s); up.position.y = -0.095; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.19; sh.add(el);
    const lo = lumpy(tube(0.077, 0.074, 0.11, mLimb), 0.010, 9, 3 * s); lo.position.y = -0.06; el.add(lo);
    const hand = lumpy(ell(0.098, 0.108, 0.094, mLimb, [36, 26]), 0.010, 9, 3 * s); hand.position.set(0, -0.17, 0.008); el.add(hand);
    return { sh, el };
  };
  const armL = arm(-1), armR = arm(1);

  // legs: short and thick, nearly straight, flaring a little into big rounded feet that reach forward
  const leg = (s) => {
    const hp = new THREE.Group(); hp.position.set(s * 0.104, 0.85, 0); body.add(hp);
    const th = lumpy(tube(0.1, 0.116, 0.21, mLimb), 0.010, 9, 3 * s); th.position.y = -0.105; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.21; hp.add(kn);
    const sh2 = lumpy(tube(0.104, 0.1, 0.24, mLimb), 0.010, 9, 3 * s); sh2.position.y = -0.12; kn.add(sh2);
    const foot = lumpy(ell(0.122, 0.082, 0.18, mLimb, [48, 32]), 0.010, 9, 3 * s); foot.position.set(s * 0.01, -0.303, 0.05); foot.rotation.y = s * 0.1; kn.add(foot);
    return { hp, kn };
  };
  const legL = leg(-1), legR = leg(1);
  shadowy(root);
  root.scale.setScalar(H / 1.75); const group = new THREE.Group(); group.add(root);

  const set = (p = {}) => {
    if (p.at) group.position.set(...p.at);
    root.rotation.set(p.lean ?? 0, p.yaw ?? 0, p.tilt ?? 0, p.ord || "XYZ");   // ord "YXZ": lean about the body's own side axis
    const hd = p.head || {}; head.rotation.set(hd.x ?? 0, hd.y ?? 0, hd.z ?? 0);
    const A = (a, v = {}, sg) => { a.sh.rotation.set(v.x ?? 0, v.y ?? 0, sg * (v.z ?? 0.42)); a.el.rotation.set(v.ex ?? 0.1, 0, -sg * (v.e ?? 0.16)); };
    A(armL, p.armL, -1); A(armR, p.armR, 1);
    const L = (l, v = {}, sg) => { l.hp.rotation.set(v.x ?? 0, 0, (v.z ?? 0) + sg * 0.035); l.kn.rotation.set(v.k ?? 0, 0, 0); };
    L(legL, p.legL, -1); L(legR, p.legR, 1);
    root.position.y = p.rise ?? 0;
  };
  set();
  return { group, set, head, parts: { body, armL, armR, legL, legR, eyes: [] }, height: H, footY: 0 };
};

// a three-view turnaround still for checking the model against the owner's reference
export const POSES = {
  stand: { armL: { z: 0.42 }, armR: { z: 0.42 } },
  lookUp: { armL: { z: 0.10 }, armR: { z: 0.10 }, head: { x: -0.35 } },
};
