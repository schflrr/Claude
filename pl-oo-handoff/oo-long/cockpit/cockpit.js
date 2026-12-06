// Black-hole preview cockpit layer (dramatized): the series astronaut (copied from oo3d/scene.js) seated at a ship's
// window, right glove on a control stick, a console with a radio light. Rendered RGBA: the window is transparent and
// the NASA reframe is composited behind it.
import * as THREE from "three";
const Q = new URLSearchParams(location.search); const W = +(Q.get("w") || 2560), H = +(Q.get("h") || 1440);
THREE.ColorManagement.enabled = false;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, 0.02, 100);
const cfg = { suit: [0.42, 0.43, 0.47], shell: [0.70, 0.71, 0.74] };
function fabricNormal() {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d"), img = g.createImageData(N, N), hgt = new Float32Array(N * N);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0.25 * Math.sin(x * 0.9) * Math.sin(y * 0.9) + 0.6 * rnd();
    if (y % 64 < 3 || x % 128 < 2) h -= 2.5;                                   // seams
    hgt[y * N + x] = h;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = hgt[y * N + ((x + 1) % N)] - hgt[y * N + ((x + N - 1) % N)], hy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
    const nx = -hx * 0.25, ny = -hy * 0.25, l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.NoColorSpace;
  return t;
}
function roundedBox(w, h, d, r, seg = 4) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, v = new THREE.Vector3(), hw = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const inner = new THREE.Vector3(Math.max(-hw[0], Math.min(hw[0], v.x)), Math.max(-hw[1], Math.min(hw[1], v.y)), Math.max(-hw[2], Math.min(hw[2], v.z)));
    const n = v.clone().sub(inner); if (n.lengthSq() > 1e-12) n.normalize().multiplyScalar(r);
    inner.add(n); p.setXYZ(i, inner.x, inner.y, inner.z);
  }
  g.computeVertexNormals();
  return g;
}
function astronaut(cfg) {
  const nrm = fabricNormal();
  const suit = new THREE.MeshStandardMaterial({ color: new THREE.Color(...cfg.suit), roughness: 0.86, metalness: 0.0, normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55) });
  const shell = new THREE.MeshStandardMaterial({ color: new THREE.Color(...cfg.shell), roughness: 0.38, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9 });
  const envRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const visorM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.75, 0.62, 0.42), metalness: 1.0, roughness: 0.05, envMap: envRT.texture, envMapIntensity: 1.0 });
  const M = (geo, mat, parent, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const caps = (r, len, seg = 12) => new THREE.CapsuleGeometry(r, len, 6, seg);
  const root = new THREE.Group(), pelvis = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  root.add(pelvis); pelvis.add(torso); pelvis.add(head);
  // hips + belt
  M(caps(0.165, 0.16), suit, pelvis, [0, 0, 0], [0, 0, Math.PI / 2]);
  M(new THREE.TorusGeometry(0.185, 0.025, 8, 32), dark, pelvis, [0, 0.1, 0], [Math.PI / 2, 0, 0]);
  // torso: a lathe barrel, wider than deep
  const prof = [[0.0, 0.05], [0.16, 0.06], [0.19, 0.14], [0.205, 0.26], [0.21, 0.36], [0.19, 0.44], [0.12, 0.5], [0.0, 0.51]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = M(new THREE.LatheGeometry(prof, 32), suit, torso); body.scale.set(1.18, 1, 0.82);
  M(roundedBox(0.26, 0.15, 0.05, 0.015, 2), shell, torso, [0, 0.33, -0.165]);                 // chest control box
  for (let i = 0; i < 3; i++) M(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), dark, torso, [-0.07 + i * 0.07, 0.33, -0.19], [Math.PI / 2, 0, 0]);
  M(caps(0.12, 0.34), suit, torso, [0, 0.4, 0], [0, 0, Math.PI / 2]);                          // shoulder yoke
  // backpack with detail (behind = +z here)
  const bp = new THREE.Group(); bp.position.set(0, 0.3, 0.2); torso.add(bp);
  M(roundedBox(0.38, 0.5, 0.18, 0.05), shell, bp);
  M(roundedBox(0.30, 0.10, 0.03, 0.012, 2), dark, bp, [0, 0.12, 0.095]);
  M(roundedBox(0.30, 0.10, 0.03, 0.012, 2), dark, bp, [0, -0.06, 0.095]);
  M(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), suit, bp, [0.2, 0, 0.0]);
  M(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), suit, bp, [-0.2, 0, 0.0]);
  const hose = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.16, 0.2, -0.05), new THREE.Vector3(0.2, 0.05, -0.2), new THREE.Vector3(0.1, -0.05, -0.36)]), 20, 0.018, 8);
  M(hose, dark, bp);
  // helmet
  M(new THREE.TorusGeometry(0.11, 0.03, 10, 32), shell, head, [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  M(new THREE.SphereGeometry(0.147, 40, 28), shell, head, [0, 0.19, 0]);
  const visor = M(new THREE.SphereGeometry(0.153, 48, 32, Math.PI * 1.12, Math.PI * 0.76, Math.PI * 0.24, Math.PI * 0.40), visorM, head, [0, 0.185, -0.012]);
  visor.castShadow = false;
  // limbs
  const limb = (r0, r1, len, folds) => {
    const g = new THREE.Group(); const m = M(caps((r0 + r1) / 2, len - (r0 + r1)), suit, g, [0, -len / 2, 0]);
    m.scale.set(1, 1, 1);
    for (let i = 0; i < folds; i++) M(new THREE.TorusGeometry((r0 + r1) / 2 + 0.002, 0.0075, 10, 40), suit, g, [0, -len * (0.25 + 0.5 * i / Math.max(folds - 1, 1)), 0], [Math.PI / 2, 0, 0]);
    return g;
  };
  const bones = { root, pelvis, torso, head, arm: {}, leg: {} };
  for (const side of [1, -1]) {
    const s = side > 0 ? "r" : "l";
    const ua = limb(0.1, 0.09, 0.29, 3), fa = limb(0.09, 0.08, 0.27, 2);
    pelvis.add(ua); ua.add(fa); fa.position.set(0, -0.29, 0);
    M(new THREE.SphereGeometry(0.075, 16, 12), suit, ua, [0, -0.29, 0]);                       // elbow
    const hand = new THREE.Group(); fa.add(hand); hand.position.set(0, -0.27, 0);
    M(new THREE.CylinderGeometry(0.083, 0.083, 0.035, 28), shell, hand, [0, 0.012, 0]);         // wrist bearing ring
    M(new THREE.TorusGeometry(0.083, 0.008, 8, 32), dark, hand, [0, -0.006, 0], [Math.PI / 2, 0, 0]);
    const wrist = new THREE.Group(); hand.add(wrist); wrist.position.set(0, -0.01, 0);
    const glove = new THREE.Group(); wrist.add(glove); glove.rotation.set(0, side * Math.PI / 2, 0);   // palm faces the thigh
    M(new THREE.CylinderGeometry(0.068, 0.072, 0.06, 24), suit, glove, [0, -0.03, 0]);          // gauntlet
    const palm = M(new THREE.SphereGeometry(1, 24, 16), suit, glove, [0, -0.095, 0]); palm.scale.set(0.066, 0.062, 0.036);
    M(roundedBox(0.1, 0.07, 0.016, 0.007, 2), shell, glove, [0, -0.09, 0.03]);                 // back-of-hand pad
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const k = new THREE.Group(); glove.add(k); k.position.set(-0.039 + f * 0.026, -0.142 + Math.abs(f - 1.5) * 0.006, 0.0);
      M(caps(0.0145, 0.026, 10), suit, k, [0, -0.026, 0]);
      const j = new THREE.Group(); k.add(j); j.position.set(0, -0.05, 0);
      M(caps(0.0135, 0.018, 10), suit, j, [0, -0.02, 0]);
      fingers.push([k, j]);
    }
    const tk = new THREE.Group(); glove.add(tk); tk.position.set(0.048 * side, -0.085, -0.02);
    M(caps(0.016, 0.026, 10), suit, tk, [0, -0.026, 0]);
    const tj = new THREE.Group(); tk.add(tj); tj.position.set(0, -0.05, 0); M(caps(0.0145, 0.016, 10), suit, tj, [0, -0.018, 0]);
    const th = limb(0.125, 0.11, 0.42, 3), sh = limb(0.11, 0.1, 0.40, 2);
    pelvis.add(th); th.add(sh); sh.position.set(0, -0.42, 0); th.position.set(0.105 * side, -0.02, 0);
    M(new THREE.SphereGeometry(0.105, 16, 12), shell, th, [0, -0.42, -0.02]);                  // knee pad
    const boot = new THREE.Group(); sh.add(boot); boot.position.set(0, -0.40, 0);
    M(caps(0.085, 0.16, 10), shell, boot, [0, -0.03, -0.05], [Math.PI / 2, 0, 0]);
    M(roundedBox(0.15, 0.035, 0.31, 0.012, 2), dark, boot, [0, -0.1, -0.05]);                  // sole
    bones.arm[s] = { ua, fa, hand, wrist, fingers, thumb: [tk, tj] }; bones.leg[s] = { th, sh, boot };
  }
  scene.add(root);
  const cubeCam = new THREE.CubeCamera(0.1, 20000, envRT);
  return { root, bones, visorM, envRT, cubeCam, suit, shell };
}
const D2R = Math.PI / 180;
const qEuler = (x, y, z, order = "XYZ") => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
function limbQ(pitch, out, side) { return qEuler(pitch * D2R, 0, out * side * D2R, "XYZ"); }
const F = astronaut(cfg);
const B = F.bones;
// ---- cockpit shell: walls around a window opening ----
const metal = new THREE.MeshStandardMaterial({ color: 0x1b1d26, roughness: 0.55, metalness: 0.5 });
const panelM = new THREE.MeshStandardMaterial({ color: 0x14151c, roughness: 0.8, metalness: 0.2 });
const WIN = { cx: 0, cy: 1.55, w: 3.1, h: 1.75, z: -1.75, r: 0.30 };
function rr(shape, x, y, w, h, r) { shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r); shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h); shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r); shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y); }
const wall = new THREE.Shape(); wall.moveTo(-6, -4); wall.lineTo(6, -4); wall.lineTo(6, 8); wall.lineTo(-6, 8); wall.lineTo(-6, -4);
const hole = new THREE.Path(); rr(hole, WIN.cx - WIN.w / 2, WIN.cy - WIN.h / 2, WIN.w, WIN.h, WIN.r); wall.holes.push(hole);
const wallG = new THREE.ExtrudeGeometry(wall, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: 24 });
const wallM = new THREE.Mesh(wallG, metal); wallM.position.z = WIN.z - 0.14; wallM.receiveShadow = true; scene.add(wallM);
// frame ring (a lighter rim around the glass)
const ringS = new THREE.Shape(); rr(ringS, WIN.cx - WIN.w / 2 - 0.05, WIN.cy - WIN.h / 2 - 0.05, WIN.w + 0.1, WIN.h + 0.1, WIN.r + 0.05);
const ringH = new THREE.Path(); rr(ringH, WIN.cx - WIN.w / 2, WIN.cy - WIN.h / 2, WIN.w, WIN.h, WIN.r); ringS.holes.push(ringH);
const ring = new THREE.Mesh(new THREE.ExtrudeGeometry(ringS, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 }), new THREE.MeshStandardMaterial({ color: 0x3a3d4a, roughness: 0.35, metalness: 0.8 }));
ring.position.z = WIN.z + 0.01; scene.add(ring);
// side walls (cabin depth) so the window sits in a recess
for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6), panelM); m.position.set(s * 1.75, 1.5, -0.3);
  for (let k = 0; k < 4; k++) { const rib = new THREE.Mesh(roundedBox(0.06, 2.6, 0.08, 0.02, 2), metal); rib.position.set(s * 1.72, 1.4, -1.4 + k * 0.75); scene.add(rib); }
  m.rotation.y = -s * Math.PI / 2; m.receiveShadow = true; scene.add(m); }
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.2), panelM); ceil.position.set(0, 2.7, -0.3); ceil.rotation.x = Math.PI / 2; scene.add(ceil);
// console under the window
const cons = new THREE.Mesh(roundedBox(2.9, 0.12, 0.7, 0.04, 3), panelM); cons.position.set(0, 0.36, -1.25); cons.rotation.x = 0.35; cons.receiveShadow = true; cons.castShadow = true; scene.add(cons);
const lights = [];
const btnCol = [0x46e0d0, 0xb8a6ff, 0x46e0d0, 0xb8a6ff, 0xdfe8ff];
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.03), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: btnCol[i % 5], emissiveIntensity: 0.6 })); m.position.set(-0.75 + (i % 5) * 0.09, 0.075, -0.1 + Math.floor(i / 5) * 0.08); cons.add(m); lights.push(m); }
// radio: a small screen + indicator on the right of the console
const radioScr = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x46e0d0, emissiveIntensity: 0.05 }));
radioScr.position.set(0.45, 0.064, -0.05); radioScr.rotation.x = -Math.PI / 2; cons.add(radioScr);
const radioLed = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 10), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x46e0d0, emissiveIntensity: 0.0 }));
radioLed.position.set(0.68, 0.075, -0.05); cons.add(radioLed);
// seat
const seat = new THREE.Group(); scene.add(seat);
const seatM = new THREE.MeshStandardMaterial({ color: 0x101117, roughness: 0.9 });
const sb = new THREE.Mesh(roundedBox(0.62, 0.12, 0.6, 0.05, 3), seatM); sb.position.set(0, 0.42, 0.02); seat.add(sb);
// control yoke in front of the pilot (dramatized): a hub on a column, a bar with two horns; it turns about the forward axis
const yoke = new THREE.Group(); yoke.position.set(0.0, 0.86, -0.54); scene.add(yoke);
const gripM = new THREE.MeshStandardMaterial({ color: 0x3a3d4a, roughness: 0.45, metalness: 0.3 });
const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 16), metal); col.rotation.x = Math.PI / 2; col.position.set(0.0, 0.86, -0.82); scene.add(col);
const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 24), gripM); hub.rotation.x = Math.PI / 2; yoke.add(hub);
const bar = new THREE.Mesh(roundedBox(0.40, 0.045, 0.045, 0.018, 2), gripM); yoke.add(bar);
for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.11, 6, 12), gripM); h.position.set(s * 0.2, 0.05, 0); yoke.add(h);
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xb8a6ff, emissiveIntensity: 1.2 })); t.position.set(s * 0.2, 0.125, 0); yoke.add(t); }
// pilot: seated
B.root.position.set(0, 0, 0); B.pelvis.position.set(0, 0.6, 0.05);
for (const side of [1, -1]) {
  const s = side > 0 ? "r" : "l", L = B.leg[s];
  const q3 = limbQ(84, 6, side), q4 = limbQ(84 - 92, 3, side);
  L.th.quaternion.copy(q3); L.sh.quaternion.copy(q3.clone().invert().multiply(q4)); L.boot.quaternion.copy(q4.clone().invert());
}
const lean = -6;
const qLean = qEuler(-lean * D2R, 0, 0);
B.torso.quaternion.copy(qLean);
const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qLean), chest = up.clone().multiplyScalar(0.44);
B.head.position.copy(chest.clone().add(up.clone().multiplyScalar(0.04)));
const DOWN = new THREE.Vector3(0, -1, 0);
function ik(side, target, pole) {   // target in pelvis space
  const A = B.arm[side > 0 ? "r" : "l"];
  const S = chest.clone().add(new THREE.Vector3(0.245 * side, -0.06, 0));
  A.ua.position.copy(S);
  const a = 0.29, b = 0.27, d = Math.min(target.clone().sub(S).length(), a + b - 1e-3);
  const dir = target.clone().sub(S).normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const pl = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const E = S.clone().add(dir.clone().multiplyScalar(a * cosA)).add(pl.multiplyScalar(a * sinA));
  const q1 = new THREE.Quaternion().setFromUnitVectors(DOWN, E.clone().sub(S).normalize());
  const q2 = new THREE.Quaternion().setFromUnitVectors(DOWN, target.clone().sub(E).normalize());
  A.ua.quaternion.copy(q1); A.fa.quaternion.copy(q1.clone().invert().multiply(q2));
  return { A, q2 };
}
function setGrip(A, g, side, wristX = 0, wristZ = 0) {
  A.hand.quaternion.identity(); A.wrist.rotation.set(wristX * D2R, 0, wristZ * D2R);
  A.fingers.forEach(([k, j]) => { k.rotation.set(g * 1.15, 0, 0); j.rotation.set(g * 1.35, 0, 0); });
  A.thumb[0].rotation.set(g * 0.6, 0, 0.6 * side); A.thumb[1].rotation.set(g * 0.8, 0, 0);
}
// ---- lights ----
const amb = new THREE.HemisphereLight(0x3a3f70, 0x07070b, 0.35); scene.add(amb);
const key = new THREE.DirectionalLight(0xd8d0ff, 2.2); key.position.set(0.3, 2.4, -3.0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 3; key.shadow.camera.bottom = -1; scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0x9fe8ff, 1.2); rim.position.set(-1.5, 1.8, -2.5); scene.add(rim);
const fill = new THREE.PointLight(0x46e0d0, 0.6, 3); fill.position.set(0.4, 0.55, -1.0); scene.add(fill);
const radioL = new THREE.PointLight(0x46e0d0, 0.0, 1.2); radioL.position.set(0.45, 0.5, -1.05); scene.add(radioL);
window.GRIP = { fwd: 0.165, side: 0.046, up: 0.0 }; const GRIP = window.GRIP;
window.C = {
  frame(f) {
    // stick: roll (left-right) and pitch, hand follows the grip
    yoke.rotation.set(0, 0, -(f.stickRoll || 0) * D2R); yoke.updateMatrixWorld(true);
    for (const s of [1, -1]) {
      // wrap the glove around the horn: thumb up along the horn, fingers forward, palm against the horn
      const U = new THREE.Vector3(0, 1, 0).applyQuaternion(yoke.quaternion), F = new THREE.Vector3(0, 0, -1);
      const hx = F.clone().cross(U).normalize(), hy = F.clone().negate(), hz = U.clone().negate();
      const palmN = hx.clone().multiplyScalar(-s);
      const hc = new THREE.Vector3(s * 0.2, 0.045, 0).applyMatrix4(yoke.matrixWorld);
      const wristW = hc.clone().addScaledVector(F, -GRIP.fwd).addScaledVector(palmN, -GRIP.side).addScaledVector(U, GRIP.up);
      const r = ik(s, wristW.sub(B.pelvis.position), new THREE.Vector3(0.8 * s, -0.6, 0.2));
      setGrip(r.A, s > 0 ? (f.grip ?? 0.95) : (f.gripL ?? 0.9), s, 0, 0);
      B.root.updateMatrixWorld(true);
      const qfa = r.A.fa.getWorldQuaternion(new THREE.Quaternion());
      const qd = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hy, hz));
      r.A.hand.quaternion.copy(qfa.invert().multiply(qd));
    }
    B.head.quaternion.copy(qEuler(0, -(f.headYaw || 0) * D2R, 0)).multiply(qEuler(-(lean - (f.headPitch || 0)) * D2R, 0, 0));
    B.torso.quaternion.copy(qEuler(0, -(f.headYaw || 0) * 0.25 * D2R, 0)).multiply(qLean);
    key.color.setRGB(...(f.keyCol || [0.85, 0.82, 1.0])); key.intensity = f.key ?? 2.2; rim.intensity = f.rim ?? 1.2;
    key.position.set(...(f.keyPos || [0.3, 2.4, -3.0]));
    const rd = f.radio || 0; radioLed.material.emissiveIntensity = rd * 3.0; radioScr.material.emissiveIntensity = 0.05 + rd * 0.9; radioL.intensity = rd * 1.2;
    lights.forEach((m, i) => m.material.emissiveIntensity = (f.panel ?? 0.6) * (0.6 + 0.4 * Math.sin(i * 1.7)));
    camera.position.set(...f.cam.pos); camera.lookAt(new THREE.Vector3(...f.cam.look)); camera.fov = f.cam.fov; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    // window mask: project the window rectangle corners for the compositor
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => { const v = new THREE.Vector3(WIN.cx + sx * WIN.w / 2, WIN.cy + sy * WIN.h / 2, WIN.z).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; });
    return c;
  }
};
window.READY = true;
