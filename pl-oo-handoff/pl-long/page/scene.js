// Possibility Lab long film: "What If You Got Smaller Every 10 Seconds?" (Draft 2 script, pl-long/SCRIPT.md).
// The Short's kitchen corner, re-laid along one route to the key. Units: metres, floor top y = 0, 16:9.
// window.P.frame(i) renders frame i (30 fps) and returns screen positions for the 2D finish (badge, copy, coin bracket).
//
// Route (route runs from the chair toward +x, along the runner's front edge at z = 0):
//   chair landing (-0.13, 0.07) -> coin (-0.045, 0.016) -> crumb (-0.0125, 0.0055), its east face over the seam
//   -> seam (grout x -0.0075..-0.0035) -> squeeze between the runner edge and the drop (-0.0016, 0.0011)
//   -> hair lying along z at x = -0.00006 -> the key's toothed edge, contact point MT = (0, 0, 0.0014).
import * as THREE from "three";
import { createClay } from "./clay.js";

const QS = new URLSearchParams(location.search);
const W = +(QS.get("w") || 1280), H = +(QS.get("h") || 720), FPS = 30, D2R = Math.PI / 180;
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color("#1b1d21");
const cam = new THREE.PerspectiveCamera(38, W / H, 0.001, 30);

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const lerp = (a, b, u) => a + (b - a) * u;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const VL = (a, b, u) => a.clone().lerp(b, u);
const tex = (n, draw, { srgb = true, rep = [1, 1] } = {}) => {
  const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); draw(g, n);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};
const noiseTex = (n, lo, hi, dots, rep) => tex(n, (g) => {
  g.fillStyle = `rgb(${lo},${lo},${lo})`; g.fillRect(0, 0, n, n);
  for (let i = 0; i < dots; i++) { const v = Math.round(lerp(lo, hi, rnd())); g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    const r = rnd() * n * 0.012 + 0.5; g.beginPath(); g.arc(rnd() * n, rnd() * n, r, 0, 7); g.fill(); }
}, { srgb: false, rep });
const lumpy = (geo, amp, freq) => { const P = geo.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = Math.sin(v.x * freq + 1.3) * Math.sin(v.y * freq * 1.3 + 2.1) * Math.sin(v.z * freq * 0.9 + 0.7);
    v.multiplyScalar(1 + amp * n); P.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; };
const mesh = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = shadow; scene.add(o); return o; };

// ---- light: one window, upper left, fixed for the whole film
const LIGHT = V(-0.55, 0.78, 0.30).normalize();
const sun = new THREE.DirectionalLight("#fff2e2", 2.7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight("#c9ced8", "#2a2724", 0.42));
{
  const pmrem = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 p; void main(){ vec3 c = mix(vec3(.07,.065,.06), vec3(.42,.40,.37), smoothstep(-.15,.25,p.y)); c = mix(c, vec3(.55,.55,.56), smoothstep(.3,.95,p.y)); gl_FragColor = vec4(c,1.); }" })));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }));
  win.position.copy(LIGHT.clone().multiplyScalar(8)); win.lookAt(0, 0, 0); es.add(win);
  scene.environment = pmrem.fromScene(es, 0.03).texture;
}

// ---- floor: glazed tiles (bevelled, 30 cm, 4 mm grout 1.2 mm down). One seam runs along z at x = -0.0055.
const TILE = 0.30, GROUT = 0.004, SEAM_X = -0.0055, SEAM_Z = 0.25;
{
  const s = TILE - GROUT, r = 0.002, h = s / 2, sh = new THREE.Shape();
  sh.moveTo(-h + r, -h); sh.lineTo(h - r, -h); sh.quadraticCurveTo(h, -h, h, -h + r); sh.lineTo(h, h - r); sh.quadraticCurveTo(h, h, h - r, h);
  sh.lineTo(-h + r, h); sh.quadraticCurveTo(-h, h, -h, h - r); sh.lineTo(-h, -h + r); sh.quadraticCurveTo(-h, -h, -h + r, -h);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0064, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0009, bevelSegments: 4, curveSegments: 3 });
  g.rotateX(-Math.PI / 2); g.translate(0, -0.0072, 0);
  const mottle = tex(1024, (c, n) => { c.fillStyle = "#ebe6dc"; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) { const v = 200 + rnd() * 50; c.fillStyle = `rgba(${v},${v - 6},${v - 14},0.10)`; c.beginPath(); c.arc(rnd() * n, rnd() * n, rnd() * 26 + 2, 0, 7); c.fill(); }
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(120,110,100,${0.05 + rnd() * 0.1})`; c.fillRect(rnd() * n, rnd() * n, 1.4, 1.4); } }, { rep: [1 / TILE, 1 / TILE] });
  const glazeBump = noiseTex(512, 110, 150, 5000, [1 / TILE * 3, 1 / TILE * 3]);
  const m = new THREE.MeshPhysicalMaterial({ map: mottle, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.08, bumpMap: glazeBump, bumpScale: 0.6 });
  const cells = []; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) cells.push([SEAM_X + TILE / 2 + i * TILE, SEAM_Z - TILE / 2 + k * TILE]);
  const im = new THREE.InstancedMesh(g, m, cells.length), M = new THREE.Matrix4(), C = new THREE.Color();
  cells.forEach(([x, z], i) => { M.makeTranslation(x, 0, z); im.setMatrixAt(i, M); const v = 0.96 + rnd() * 0.06; im.setColorAt(i, C.setRGB(v, v, v * 0.99)); });
  im.receiveShadow = true; im.castShadow = true; scene.add(im);
  const grout = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ color: "#8f8a82", roughness: 1,
    bumpMap: noiseTex(512, 90, 170, 9000, [300, 300]), bumpScale: 1.5 }));
  grout.rotation.x = -Math.PI / 2; grout.position.y = -0.0012; grout.receiveShadow = true; scene.add(grout);
}
const SEAM_W0 = SEAM_X - GROUT / 2 - 0.0009, SEAM_E0 = SEAM_X + GROUT / 2 + 0.0009;   // lips incl. bevel: -0.0084 .. -0.0026

// ---- the kitchen corner
{
  const plaster = new THREE.MeshStandardMaterial({ color: "#cdc6ba", roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.5), plaster); back.position.set(0.4, 1.25, 1.55); back.rotation.y = Math.PI; scene.add(back);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.5), plaster); side.position.set(-0.75, 1.25, 0); side.rotation.y = Math.PI / 2; side.receiveShadow = true; scene.add(side);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.09, 4), new THREE.MeshStandardMaterial({ color: "#ebe7df", roughness: 0.6 }));
  base.position.set(-0.743, 0.045, 0); base.castShadow = base.receiveShadow = true; scene.add(base);
  const cab = new THREE.MeshStandardMaterial({ color: "#3a3e45", roughness: 0.55 }), kick = new THREE.MeshStandardMaterial({ color: "#1e2024", roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.78, 0.58), cab); body.position.set(0.375, 0.49, 1.25); body.castShadow = body.receiveShadow = true; scene.add(body);
  const toe = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.1, 0.5), kick); toe.position.set(0.375, 0.05, 1.29); scene.add(toe);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.03, 0.64), new THREE.MeshPhysicalMaterial({ color: "#e9e6df", roughness: 0.25, clearcoat: 0.6 }));
  top.position.set(0.375, 0.895, 1.24); top.castShadow = top.receiveShadow = true; scene.add(top);
  for (let i = 0; i < 4; i++) { const gap = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.74, 0.002), kick); gap.position.set(-0.75 + 0.5625 * (i + 1), 0.49, 0.958); scene.add(gap);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: "#b9b4ab", metalness: 1, roughness: 0.3 }));
    pull.position.set(-0.75 + 0.5625 * i + 0.28, 0.82, 0.95); scene.add(pull); }
}

// ---- the chair (front faces -z, toward the runner; seat top 0.45)
const SEAT_TOP = 0.45, SEAT_FRONT = 0.085, CHAIR_X = -0.13;
const wood = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, map: tex(512, (c, n) => {
  c.fillStyle = "#b8895c"; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 160; i++) { const y = rnd() * n, a = 0.05 + rnd() * 0.12; c.strokeStyle = `rgba(90,52,28,${a})`; c.lineWidth = 0.6 + rnd() * 2.2; c.beginPath();
    for (let x = 0; x <= n; x += 16) c.lineTo(x, y + Math.sin(x * 0.01 + i) * 6 + Math.sin(x * 0.043 + i * 3) * 2); c.stroke(); } }, { rep: [2, 2] }) });
const chair = new THREE.Group(); scene.add(chair);
let RUNG_TOP = 0.33, RUNG_Z = 0.076;
const buildChair = () => {
  const box = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; chair.add(b); return b; };
  const cz = SEAT_FRONT + 0.2;
  box(0.40, 0.03, 0.40, CHAIR_X, SEAT_TOP - 0.015, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.034, sz > 0 ? 0.92 : SEAT_TOP - 0.03, 0.034, CHAIR_X + sx * 0.183, (sz > 0 ? 0.92 : SEAT_TOP - 0.03) / 2, cz + sz * 0.183);
  box(0.37, 0.06, 0.022, CHAIR_X, 0.86, cz + 0.183); box(0.37, 0.04, 0.02, CHAIR_X, 0.66, cz + 0.183);
  const rung = (y, z, len, rotY) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, len, 28), wood); c.rotation.z = Math.PI / 2; c.rotation.y = rotY;
    c.position.set(CHAIR_X, y, z); c.castShadow = c.receiveShadow = true; chair.add(c); return c; };
  rung(RUNG_TOP - 0.0105, RUNG_Z, 0.40, 0);
  for (const sx of [-1, 1]) { const c = rung(0.17, cz, 0.34, Math.PI / 2); c.position.x = CHAIR_X + sx * 0.183; }
};

// ---- keys: a steel ring, a nickel key and a brass key, scratched. At rest the nickel key lies face down, blade along
// z, its tip touching the runner's edge and its toothed edge facing the route (-x).
const scratch = tex(512, (c, n) => { c.fillStyle = "#5a5a5a"; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 700; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * 3.14, l = 4 + rnd() * 40; c.strokeStyle = `rgba(${200 + rnd() * 55},${200 + rnd() * 55},${200 + rnd() * 55},${0.15 + rnd() * 0.35})`;
    c.lineWidth = 0.5 + rnd(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }, { srgb: false, rep: [40, 40] });
const keyShape = (teeth) => {
  const s = new THREE.Shape(), r = 0.0125, a0 = Math.asin(0.0035 / r);
  s.moveTo(r * Math.cos(a0), 0.0035); s.lineTo(0.052, 0.0035); s.lineTo(0.056, 0.0012); s.lineTo(0.056, -0.0015);
  teeth.forEach(([x, y]) => s.lineTo(x, y)); s.lineTo(r * Math.cos(a0), -0.0035); s.absarc(0, 0, r, -a0, a0 - Math.PI * 2, true);
  const hole = new THREE.Path(); hole.absarc(-0.0045, 0, 0.0034, 0, Math.PI * 2, true); s.holes.push(hole); return s;
};
const keys = new THREE.Group(), keyParts = {}; scene.add(keys);
const metal = (color) => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: 0.24, roughnessMap: scratch, clearcoat: 0.2, envMapIntensity: 2.2 });
{
  const mk = (teeth, color, ang, bevel = true) => {
    const g = new THREE.ExtrudeGeometry(keyShape(teeth), bevel ? { depth: 0.0014, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 2, curveSegments: 24 } : { depth: 0.0018, bevelEnabled: false, curveSegments: 24 });
    g.translate(0, 0, bevel ? -0.0007 : -0.0009);
    const k = new THREE.Mesh(g, metal(color)); k.castShadow = k.receiveShadow = true;
    const pivot = new THREE.Group(); pivot.rotation.z = ang; k.position.set(0.011 + 0.0045, 0, 0); pivot.add(k); keys.add(pivot); return k;
  };
  keyParts.a = mk([[0.054, -0.0035], [0.0505, -0.0063], [0.047, -0.0041], [0.0435, -0.0066], [0.040, -0.0044], [0.0365, -0.0068], [0.033, -0.0042], [0.0295, -0.0061], [0.026, -0.0035]], "#cfd2d6", -0.15, false);
  keyParts.b = mk([[0.054, -0.0035], [0.051, -0.0055], [0.048, -0.0040], [0.045, -0.0067], [0.041, -0.0039], [0.038, -0.0060], [0.034, -0.0045], [0.030, -0.0066], [0.026, -0.0035]], "#caa25e", 2.35);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0011, 12, 64), new THREE.MeshPhysicalMaterial({ color: "#c3c6ca", metalness: 1, roughness: 0.25, roughnessMap: scratch }));
  ring.castShadow = true; keys.add(ring);
}
const keyLocal = (x, y, z = 0) => V(x, y, z);                     // a point in the nickel key's shape frame
const keyWorld = (p) => { keys.updateMatrixWorld(true); return keyParts.a.localToWorld(p.clone()); };
const TOOTH = keyLocal(0.0435, -0.0066); const TOOTH_CAM = V(-0.011, 0.006, 0.009);                           // the notched tooth the opening close-up shows
const CONTACT = keyLocal(0.0550, -0.0025);                         // where the hands touch, on the chamfer by the tip
const MT = V(0, 0, 0.0014);                                        // CONTACT's world position at rest
// rest transform: key local x -> world -z, local y -> world +x... solved so CONTACT lands on MT and the key lies on the tile
const KEY_REST_Q = (() => {
  const target = new THREE.Matrix4().makeBasis(V(0, 0, -1), V(1, 0, 0), V(0, -1, 0));   // nickel key's world rotation
  const qT = new THREE.Quaternion().setFromRotationMatrix(target), qP = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.15);
  return qT.multiply(qP.invert());
})();
let KEY_REST_P = null;
const restKeys = () => {
  keys.quaternion.copy(KEY_REST_Q); keys.position.set(0, 0, 0); keys.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(keyParts.a), c = keyWorld(CONTACT);
  keys.position.set(MT.x - c.x, -box.min.y, MT.z - c.z); KEY_REST_P = keys.position.clone(); keys.updateMatrixWorld(true);
};
restKeys();
const KEY_EDGE_Y = 0.0017;                                         // the key's thickness above the tile (wall height)

// ---- the coin: a plain copper coin 19.05 mm across, 1.5 mm thick (no real design)
const COIN = V(-0.045, 0.00076, 0.016), COIN_R = 0.009525;
{
  const face = tex(512, (c, n) => { c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); c.strokeStyle = "#b8b8b8"; c.lineWidth = 10; c.beginPath(); c.arc(n / 2, n / 2, n * 0.45, 0, 7); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.arc(n / 2, n / 2, n * 0.40, 0, 7); c.stroke(); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.15})`; c.fillRect(rnd() * n, rnd() * n, 2, 2); } }, { srgb: false });
  const m = new THREE.MeshPhysicalMaterial({ color: "#b8693c", metalness: 1, roughness: 0.38, bumpMap: face, bumpScale: 2, roughnessMap: scratch });
  mesh(new THREE.CylinderGeometry(COIN_R, COIN_R, 0.00152, 96), m).position.copy(COIN);
}

// ---- the runner: backing, looped oat yarn with graphite bands and one magenta thread; front edge at z = 0
const BACK = 0.0012, PILE_TOP = 0.00515, RUN_Z0 = -0.42;
const PATCH = { x0: -0.045, x1: 0.035, z0: -0.036 };
{
  const backing = new THREE.MeshStandardMaterial({ color: "#5f564c", roughness: 1, bumpMap: noiseTex(512, 80, 180, 7000, [400, 400]), bumpScale: 2 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, BACK, -RUN_Z0), backing); b.position.set(0.15, BACK / 2, RUN_Z0 / 2); b.receiveShadow = true; scene.add(b);
  const pile = tex(1024, (c, n) => { c.fillStyle = "#d3c6aa"; c.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 8) for (let x = 0; x < n; x += 8) { const v = 0.75 + rnd() * 0.3; c.fillStyle = `rgba(${Math.round(150 * v)},${Math.round(135 * v)},${Math.round(110 * v)},0.55)`;
      c.beginPath(); c.ellipse(x + 4, y + 4, 3.2, 3.6, 0, 0, 7); c.fill(); } }, { rep: [120, 18] });
  const bands = tex(1024, (c, n) => { c.fillStyle = "#ffffff"; c.fillRect(0, 0, n, n);
    const band = (z0, z1, col) => { c.fillStyle = col; c.fillRect(0, n * z0, n, n * (z1 - z0)); };
    band(0.10, 0.18, "#4a4d55"); band(0.22, 0.235, "#d65bea"); band(0.82, 0.90, "#4a4d55"); band(0.765, 0.78, "#d65bea"); }, {});
  bands.wrapS = bands.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: pile, roughness: 0.95, bumpMap: pile, bumpScale: 3 });
  mat.onBeforeCompile = (sh) => { sh.uniforms.bands = { value: bands };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D bands;")
      .replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= texture2D(bands, vec2(.5, clamp(-vW.z/0.42,0.,1.))).rgb;"); };
  const slab = (x0, x1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, PILE_TOP - BACK - 0.0004, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (PILE_TOP + BACK - 0.0004) / 2, (z0 + z1) / 2); m.receiveShadow = m.castShadow = true; scene.add(m); };
  slab(-1.05, PATCH.x0, RUN_Z0, 0); slab(PATCH.x1, 1.35, RUN_Z0, 0); slab(PATCH.x0, PATCH.x1, RUN_Z0, PATCH.z0);
  const R = 0.0011, r = 0.00045, LEG0 = BACK, LEG1 = PILE_TOP - R - r;
  const twist = tex(256, (c, n) => { c.fillStyle = "#d8ccb2"; c.fillRect(0, 0, n, n);
    for (let i = -n; i < n * 2; i += 9) { c.strokeStyle = `rgba(120,104,82,${0.25 + rnd() * 0.2})`; c.lineWidth = 2 + rnd() * 2; c.beginPath(); c.moveTo(i, 0); c.lineTo(i + n * 0.7, n); c.stroke(); }
    for (let i = 0; i < 1600; i++) { c.strokeStyle = `rgba(250,244,230,${rnd() * 0.25})`; c.lineWidth = 0.6; const x = rnd() * n, y = rnd() * n; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6, y + 4); c.stroke(); } });
  const tw = twist.clone(); tw.repeat.set(10, 1); tw.needsUpdate = true; const tl = twist.clone(); tl.repeat.set(1, 3); tl.needsUpdate = true;
  const ym = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: tw, roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color("#fff6e6"), sheenRoughness: 0.5, bumpMap: tw, bumpScale: 1.5 });
  const lm = ym.clone(); lm.map = tl; lm.bumpMap = tl;
  const tg = new THREE.TorusGeometry(R, r, 14, 28, Math.PI); tg.rotateY(Math.PI / 2);
  const lg = new THREE.CylinderGeometry(r, r * 1.05, LEG1 - LEG0, 14);
  const pts = []; for (let x = PATCH.x0 + 0.00125; x < PATCH.x1; x += 0.0025) for (let z = -0.0018; z > PATCH.z0; z -= 0.0035) pts.push([x, z]);
  const tor = new THREE.InstancedMesh(tg, ym, pts.length), legs = new THREE.InstancedMesh(lg, lm, pts.length * 2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1), C = new THREE.Color();
  pts.forEach(([x, z], i) => {
    const jx = (rnd() - 0.5) * 0.00025, jz = (rnd() - 0.5) * 0.0002, tilt = (rnd() - 0.5) * 0.12, h = 1 + (rnd() - 0.5) * 0.08;
    const col = 0.9 + rnd() * 0.14; C.setRGB(col, col * 0.99, col * 0.96);
    Q.setFromEuler(E.set(0, (rnd() - 0.5) * 0.3, tilt)); M.compose(V(x + jx, LEG1 * h, z + jz), Q, S); tor.setMatrixAt(i, M); tor.setColorAt(i, C);
    for (const s of [-1, 1]) { M.compose(V(x + jx, (LEG0 + LEG1 * h) / 2, z + jz + s * R), Q.identity(), V(1, h, 1)); legs.setMatrixAt(i * 2 + (s > 0), M); legs.setColorAt(i * 2 + (s > 0), C); }
  });
  tor.castShadow = tor.receiveShadow = legs.castShadow = legs.receiveShadow = true; scene.add(tor, legs);
}

// ---- the shoe on the runner, heel toward +x, toe about 5 cm from the key
const shoe = new THREE.Group(); scene.add(shoe);
{
  const L = 0.26, sole = new THREE.Shape();
  const outline = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, x = Math.cos(a) * L / 2, w = (x > 0 ? 0.050 : 0.038) * (1 - 0.18 * Math.exp(-(((x + 0.01) / 0.03) ** 2)) * (Math.sin(a) > 0 ? 1 : 0.3));
    outline.push([x, Math.sin(a) * w]); }
  outline.forEach(([x, y], i) => (i ? sole.lineTo(x, y) : sole.moveTo(x, y)));
  const sg = new THREE.ExtrudeGeometry(sole, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 3 }); sg.rotateX(-Math.PI / 2); sg.translate(0, 0.003, 0);
  const rubber = new THREE.MeshStandardMaterial({ color: "#ebe7de", roughness: 0.7, bumpMap: noiseTex(256, 100, 160, 3000, [20, 20]), bumpScale: 1 });
  const s = new THREE.Mesh(sg, rubber); s.castShadow = s.receiveShadow = true; shoe.add(s);
  const canvas = tex(512, (c, n) => { c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); for (let i = 0; i < n; i += 4) { c.fillStyle = "rgba(40,40,40,.5)"; c.fillRect(i, 0, 1.5, n); c.fillRect(0, i, n, 1.5); } }, { srgb: false, rep: [30, 30] });
  const ug = new THREE.SphereGeometry(1, 96, 64), P = ug.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    y = Math.max(y, -0.15); const toe = sm(0.0, 0.85, x); y = y * (1 - 0.55 * toe) - 0.1 * toe; const heel = sm(-0.2, -0.9, x); y += 0.25 * heel * Math.max(0, y);
    z *= (x > 0 ? 1.0 : 0.82); P.setXYZ(i, x * L * 0.47, (y + 0.15) * 0.068, z * 0.046); }
  ug.computeVertexNormals(); ug.translate(0, 0.024, 0);
  const upper = new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ color: "#3d424b", roughness: 0.9, bumpMap: canvas, bumpScale: 2 })); upper.castShadow = upper.receiveShadow = true; shoe.add(upper);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 12, 40), new THREE.MeshStandardMaterial({ color: "#2a2d33", roughness: 0.8 }));
  collar.rotation.x = Math.PI / 2; collar.scale.set(1.25, 0.8, 1); collar.position.set(-0.062, 0.098, 0); shoe.add(collar);
  const lace = new THREE.MeshStandardMaterial({ color: "#f1eee7", roughness: 0.7 });
  for (let i = 0; i < 5; i++) { const x = -0.03 + i * 0.019, y = 0.024 + 0.068 * (1 - 0.55 * sm(0, 0.85, x / (L * 0.47))) * 0.95 + 0.004 - i * 0.002;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.003, 0.05), lace); b.position.set(x, y, 0); b.rotation.z = -0.25 - i * 0.05; b.castShadow = true; shoe.add(b); }
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.022), new THREE.MeshStandardMaterial({ color: "#d65bea", roughness: 0.7 })); tab.position.set(-0.128, 0.07, 0); shoe.add(tab);
  shoe.position.set(0.185, PILE_TOP - 0.0006, -0.058); shoe.rotation.y = Math.PI - 0.08;
}

// ---- the crumb: a 1 cm piece of bread crust, its east face a 5 mm ledge over the seam's west lip
const CRUMB = V(-0.0130, 0, 0.0050); let crumbMesh = null;
{
  const g = lumpy(new THREE.IcosahedronGeometry(1, 5), 0.22, 3.1); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); y = Math.max(y, -0.55); P.setXYZ(i, x * 0.0050, (y + 0.55) * 0.0062, z * 0.0042); }
  g.computeVertexNormals();
  const pores = tex(512, (c, n) => { c.fillStyle = "#9a9a9a"; c.fillRect(0, 0, n, n); for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(30,30,30,${0.3 + rnd() * 0.5})`; c.beginPath(); c.ellipse(rnd() * n, rnd() * n, 2 + rnd() * 9, 2 + rnd() * 7, rnd() * 3, 0, 7); c.fill(); } }, { srgb: false, rep: [3, 3] });
  const m = new THREE.MeshStandardMaterial({ color: "#d9a868", roughness: 0.9, bumpMap: pores, bumpScale: 4 });
  crumbMesh = mesh(g, m); crumbMesh.position.copy(CRUMB); crumbMesh.updateMatrixWorld(true);
}
const RAY = new THREE.Raycaster();
const crumbY = (x, z) => { RAY.set(V(x, 0.05, z), V(0, -1, 0)); const h = RAY.intersectObject(crumbMesh)[0]; return h ? h.point.y : 0; };
const onCrumb = (x, z) => V(x, crumbY(x, z), z);
const CRUMB_TOP = onCrumb(CRUMB.x + 0.0005, CRUMB.z);
const CRUMB_LEDGE = (() => { let x = CRUMB.x; for (; x < CRUMB.x + 0.008; x += 0.0001) if (crumbY(x + 0.0004, 0.0030) < 0.0035) break; return onCrumb(x, 0.0030); })();

// ---- the drop: a 1.5 mm bead between the runner's edge and the route; its surface dents under a hand
const DROP = V(-0.0016, 0, 0.00110), DROP_R = 0.00075;   // a dome sitting flat on the tile (the lower half is pressed into its base disc)
const dropGeo = (() => { const g = new THREE.SphereGeometry(DROP_R, 128, 96), P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < 0) P.setY(i, 0); g.computeVertexNormals(); return g; })(), DROP_BASE = dropGeo.attributes.position.array.slice();
const drop = mesh(dropGeo, new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transmission: 1, ior: 1.33, thickness: DROP_R * 1.4,
  envMapIntensity: 1.4, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02 }), false);
drop.scale.set(1, 0.86, 1); drop.position.copy(DROP);
const dentDrop = (worldPt, depth, radius) => {   // push the surface in around worldPt (a cupped dimple, no break)
  const P = dropGeo.attributes.position, loc = drop.worldToLocal(worldPt.clone()), v = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) { v.set(DROP_BASE[i * 3], DROP_BASE[i * 3 + 1], DROP_BASE[i * 3 + 2]); n.copy(v).normalize();
    const d = v.distanceTo(loc), k = depth > 0 ? Math.exp(-((d / radius) ** 2)) : 0; v.addScaledVector(n, -depth * k); P.setXYZ(i, v.x, v.y, v.z); }
  P.needsUpdate = true; dropGeo.computeVertexNormals(); drop.userData.dent = [loc.x, loc.y, loc.z, depth, radius]; };

// ---- a dust mite among the runner's edge fibres (about 0.3 mm), pale and slow
const mite = new THREE.Group(); scene.add(mite);
{
  const m = new THREE.MeshStandardMaterial({ color: "#e9dcc4", roughness: 0.6, transparent: true, opacity: 0.95 });
  const b = new THREE.Mesh(lumpy(new THREE.SphereGeometry(1, 32, 24), 0.05, 6), m); b.scale.set(0.00011, 0.00008, 0.00015); mite.add(b);
  for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1, k = i % 4; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.000008, 0.000006, 0.00013, 6), m);
    leg.position.set(side * 0.00012, -0.00004, (k - 1.5) * 0.00006); leg.rotation.z = side * 1.0; leg.rotation.x = (k - 1.5) * 0.3; mite.add(leg); }
  mite.position.set(-0.0013, BACK + 0.00008, -0.0004); mite.rotation.y = 0.6;
}

// ---- the ant: about 2.4 mm long, dark amber, walks along the seam's lip and up the crumb
const ant = new THREE.Group(); scene.add(ant); const antLegs = [];
{
  const m = new THREE.MeshPhysicalMaterial({ color: "#3a2416", roughness: 0.35, clearcoat: 0.6 });
  const e = (sx, sy, sz, x, y) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); o.scale.set(sx, sy, sz); o.position.set(0, y, x); ant.add(o); o.castShadow = true; return o; };
  e(0.00036, 0.00032, 0.00042, 0.00085, 0.00045);   // head
  e(0.00028, 0.00028, 0.00055, 0.00025, 0.00045);   // thorax
  e(0.00045, 0.00042, 0.00070, -0.00075, 0.00050);  // gaster
  for (const s of [-1, 1]) { const an = new THREE.Mesh(new THREE.CylinderGeometry(0.00003, 0.00002, 0.0009, 6), m); an.position.set(s * 0.00018, 0.0008, 0.0014); an.rotation.x = 1.0; an.rotation.z = -s * 0.4; ant.add(an); }
  for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3; const g = new THREE.Group(); g.position.set(s * 0.0002, 0.00042, 0.00045 - k * 0.0002);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.00003, 0.000022, 0.0010, 6), m); leg.position.set(s * 0.00035, -0.00018, 0); leg.rotation.z = s * 1.1; g.add(leg); ant.add(g); antLegs.push([g, s, k]); }
  ant.visible = false;
}
const antAt = (t, p, yaw) => { ant.visible = true; ant.position.copy(p); ant.rotation.set(0, yaw, 0);
  antLegs.forEach(([g, s, k]) => { g.rotation.y = 0.35 * Math.sin(t * 18 + k * 2.1 + (s > 0 ? Math.PI : 0)); }); };

// ---- the hair: about 70 um across, lying along z just west of the key's toothed edge
const HAIR_R = 0.000035, HAIR_X = -0.000060;
{
  const scales = tex(512, (c, n) => { c.fillStyle = "#7a7a7a"; c.fillRect(0, 0, n, n);
    for (let y = 0; y < n + 40; y += 22) { c.strokeStyle = "#e0e0e0"; c.lineWidth = 3; c.beginPath();
      for (let x = 0; x <= n; x += 8) c.lineTo(x, y + Math.sin(x * 0.05 + y) * 6 + (rnd() - 0.5) * 3); c.stroke(); } }, { srgb: false, rep: [1, 400] });
  const m = new THREE.MeshPhysicalMaterial({ color: "#5a3b26", roughness: 0.45, bumpMap: scales, bumpScale: 2, clearcoat: 0.4 });
  const h = mesh(new THREE.CylinderGeometry(HAIR_R, HAIR_R, 0.024, 48, 1), m); h.rotation.x = Math.PI / 2; h.position.set(HAIR_X, HAIR_R, 0.009);
}
// a skin flake (about 35 um across, 1 um thick) that drifts down and comes to rest leaning on the hair's west side
const flake = mesh((() => { const s = new THREE.Shape(); for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, r = 0.0000175 * (1 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7));
  i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.000001, bevelEnabled: false }); return g; })(),
  new THREE.MeshStandardMaterial({ color: "#efe3d2", roughness: 0.8, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
const FLAKE_REST = { p: V(HAIR_X - 0.000047, 0.0000125, MT.z), rot: new THREE.Euler(0, Math.PI / 2, 0.0) };
// a ragweed-like pollen grain (about 20 um) in the background of the hair chapter
{
  const g = new THREE.IcosahedronGeometry(0.0000085, 3), P = g.attributes.position, m = new THREE.MeshStandardMaterial({ color: "#e8c34a", roughness: 0.7 });
  const p = mesh(g, m); p.position.set(HAIR_X - 0.00011, 0.0000085, MT.z + 0.00009);
  const sp = new THREE.ConeGeometry(0.0000014, 0.000003, 6); for (let i = 0; i < P.count; i += 7) { const v = V(P.getX(i), P.getY(i), P.getZ(i)); const c = new THREE.Mesh(sp, m);
    c.position.copy(v.clone().multiplyScalar(1.12)); c.quaternion.setFromUnitVectors(V(0, 1, 0), v.clone().normalize()); p.add(c); }
}
// the tile seen at a few microns: low glaze hills in a patch at the key's foot
{
  const N = 320, g = new THREE.PlaneGeometry(0.0004, 0.0004, N, N); g.rotateX(-Math.PI / 2); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 1e5, z = P.getZ(i) * 1e5; P.setY(i, 0.00000035 * (Math.sin(x * 2.1 + 1) * Math.cos(z * 1.7) + 0.6 * Math.sin(x * 4.3 + z * 3.1)) + 0.0000004); }
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ color: "#ebe6dc", roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1 });
  const p = mesh(g, m); p.position.set(MT.x - 0.00005, 0, MT.z);
}
// one E. coli (a rod about 2 um long) on the tile, a few microns from the key
{
  const m = new THREE.MeshStandardMaterial({ color: "#a9c48f", roughness: 0.55, transparent: true, opacity: 0.92 });
  const b = mesh(new THREE.CapsuleGeometry(0.0000004, 0.0000012, 8, 16), m); b.rotation.z = Math.PI / 2; b.rotation.y = 0.5; b.position.set(MT.x - 0.0000080, 0.0000012, MT.z + 0.0000035);
}
// the key's edge at sub-micron scale: machining grooves on a patch of the chamfer face around the contact point
const keyMicro = (() => {
  const grooves = tex(512, (c, n) => { c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); for (let i = 0; i < 90; i++) { const y = rnd() * n; c.strokeStyle = `rgba(${rnd() > 0.5 ? 230 : 40},${rnd() > 0.5 ? 230 : 40},${rnd() > 0.5 ? 230 : 40},${0.3 + rnd() * 0.4})`;
    c.lineWidth = 1 + rnd() * 5; c.beginPath(); c.moveTo(0, y); c.lineTo(n, y + (rnd() - 0.5) * 30); c.stroke(); } }, { srgb: false });
  const m = new THREE.MeshPhysicalMaterial({ color: "#cfd2d6", metalness: 1, roughness: 0.3, bumpMap: grooves, bumpScale: 3, envMapIntensity: 2.2 });
  const p = mesh(new THREE.PlaneGeometry(0.00004, 0.00002), m); p.position.copy(MT).add(V(-0.00000015, 0.000008, -0.00000015)); p.rotation.y = -Math.PI / 2 - Math.PI / 4; return p;
})();

// ---- the figure, and its pale outline at the old size (shown for 2 s after the first shrink)
const fig = createClay({ height: 1.75 }); scene.add(fig.group);
const ghost = createClay({ height: 1.75 }); scene.add(ghost.group);
ghost.group.traverse((o) => { if (o.isMesh) { o.name = "ghost"; o.material = new THREE.MeshBasicMaterial({ color: "#f4f2ec", transparent: true, opacity: 0.18, depthWrite: false }); o.castShadow = false; } });
ghost.group.visible = false;
const SIZES = [1.2, 0.15, 0.01905, 0.0024, 0.0003, 0.0000375, 0.0000046, 0.00000057];
const SHRINK_AT = [9.65, 89.65, 159.65, 229.65, 309.65, 379.65, 434.65], SHRINK_DUR = 0.3;
const sizeAt = (t) => { let k = 0; for (let i = 0; i < 7; i++) if (t >= SHRINK_AT[i]) k = i + 1;
  if (k > 0 && t < SHRINK_AT[k - 1] + SHRINK_DUR) { const u = ease((t - SHRINK_AT[k - 1]) / SHRINK_DUR); return Math.exp(lerp(Math.log(SIZES[k - 1]), Math.log(SIZES[k]), u)); }
  return SIZES[k]; };
// the countdown: running intervals, each 10 s, ending on a shrink
const RUNS = [[0, 10], [80, 90], [150, 160], [220, 230], [300, 310], [370, 380], [425, 435]];
const countdown = (t) => { const r = RUNS.find(([a, b]) => t >= a && t < b); if (r) return { state: "run", n: Math.ceil(r[1] - t), frac: (r[1] - t) / 10 };
  if (t >= 435) return { state: "done" }; return { state: "pause", n: 10, frac: 1 }; };

const FOOT = 0.265;
const place = (Hh, x, yFeet, z, yaw, pose) => { const s = Hh / 1.75; fig.group.scale.setScalar(s); fig.set({ ...pose, yaw });
  fig.group.position.set(x, yFeet - FOOT * s, z); fig.group.updateMatrixWorld(true); };
const placeV = (Hh, p, yaw, pose) => place(Hh, p.x, p.y, p.z, yaw, pose);
const handWorld = (side) => { const el = (side > 0 ? fig.parts.armR : fig.parts.armL).sh.children.find((c) => c.isGroup); return el.localToWorld(V(0, -0.17, 0.008)); };
const footWorld = (side) => (side > 0 ? fig.parts.legR : fig.parts.legL).kn.localToWorld(V(side * 0.01, -0.303 - 0.082, 0.05));
const handAvg = () => handWorld(1).add(handWorld(-1)).multiplyScalar(0.5);
const STAND = { armL: { z: 0.42 }, armR: { z: 0.42 } };
const walkPose = (ph, amp = 0.38) => { const a = Math.sin(ph), b = Math.sin(ph + Math.PI);
  return { legL: { x: -amp * a, k: Math.max(0, -Math.cos(ph)) * 0.55 }, legR: { x: -amp * b, k: Math.max(0, Math.cos(ph)) * 0.55 },
    armL: { x: amp * 0.8 * a, z: 0.3 }, armR: { x: amp * 0.8 * b, z: 0.3 }, rise: Math.abs(Math.cos(ph)) * 0.012 - 0.012, lean: 0.06 }; };
const STEP = (Hh, amp = 0.38) => 2 * (0.585 / 1.75) * Hh * Math.sin(amp);
// walk from a to b (points on the ground, y = feet height) between t0 and t1: the stride rate follows from the size
const walk = (t, t0, a, b, Hh, amp = 0.38) => {
  const dist = a.distanceTo(b), speed = STEP(Hh, amp) * 2 * 2.0, dur = dist / speed, u = Math.min(1, Math.max(0, (t - t0) / dur));
  const yaw = Math.atan2(b.x - a.x, b.z - a.z); const p = VL(a, b, u);
  const moving = t > t0 && t < t0 + dur; const ph = 2 * Math.PI * 2.0 * Math.max(0, Math.min(t, t0 + dur) - t0);
  const pose = moving ? walkPose(ph, amp * sm(t0, t0 + 0.25, t) * (1 - sm(t0 + dur - 0.25, t0 + dur, t))) : { ...STAND };
  return { p, yaw, pose, done: t >= t0 + dur, end: t0 + dur };
};

// sitting on the chair (as in the Short)
const SEATED = () => ({ legL: { x: -1.5, k: 1.45 }, legR: { x: -1.45, k: 1.4 }, armL: { z: 0.25, x: -0.35 }, armR: { z: 0.2, x: -0.35 } });
const seatPlace = (Hh, pose, yaw = Math.PI) => { const s = Hh / 1.75; const yHip = SEAT_TOP + 0.10 * s; const z = SEAT_FRONT + 0.075 * s + (Hh < 0.5 ? 0.02 : 0);
  fig.group.scale.setScalar(s); fig.set({ ...pose, yaw }); fig.group.position.set(CHAIR_X, yHip - 0.85 * s, z); fig.group.updateMatrixWorld(true); };
// the support hold off the seat's front edge onto the footrest rail (the Short's approved climb)
const SUP_ARM = { x: 0.42, z: 0.16, ex: 0.0, e: 0.02 };
const SUPPORT = (legs) => ({ armL: SUP_ARM, armR: SUP_ARM, legL: legs.L, legR: legs.R, head: { x: 0.42 } });
const STRAIGHT = { L: { x: 0.0, k: 0.03 }, R: { x: 0.0, k: 0.03 } };
RUNG_Z = SEAT_FRONT - 0.0105;
place(SIZES[1], 0, 0, 0, Math.PI, SUPPORT(STRAIGHT));
const HAND_T = V(CHAIR_X, SEAT_TOP + 0.0075, SEAT_FRONT + 0.004);
{ const sh = HAND_T.clone().sub(handAvg()); const f = footWorld(1).add(sh); HAND_T.z += RUNG_Z - f.z; }
const FOOT_T = (() => { place(SIZES[1], 0, 0, 0, Math.PI, SUPPORT(STRAIGHT)); return footWorld(1).add(HAND_T.clone().sub(handAvg())); })();
RUNG_TOP = FOOT_T.y; buildChair();
const LAND = V(CHAIR_X, 0, RUNG_Z - 0.035);   // where the toy-sized figure lands on the tile

// ---- keys timeline: they hang from the seated figure's hand, drop at 0.25 s, bounce, skid to rest against the runner
const T_DROP = 0.25; let KEY_HANG = null;
const keysAt = (t) => {
  if (!KEY_HANG) { seatPlace(SIZES[0], { ...SEATED(), armL: { x: -0.55, z: 0.75, ex: -0.3 }, head: { x: 0.35 } }); KEY_HANG = handWorld(-1).add(V(0, -0.024, 0)); }
  const hangQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, -Math.PI / 2));
  const fallT = Math.sqrt(2 * (KEY_HANG.y - 0.002) / 9.81), tl = T_DROP + fallT, LANDP = V(KEY_HANG.x, KEY_REST_P.y + 0.0004, KEY_HANG.z);
  if (t < T_DROP) { keys.position.copy(KEY_HANG); keys.quaternion.copy(hangQ); return; }
  if (t < tl) { const u = (t - T_DROP) / fallT; keys.position.set(KEY_HANG.x, KEY_HANG.y - 4.905 * (t - T_DROP) ** 2, KEY_HANG.z); keys.quaternion.copy(hangQ).slerp(KEY_REST_Q, u * 0.7); return; }
  const tb = t - tl, bounce = 0.16, slide = 0.95;
  const midQ = new THREE.Quaternion().copy(hangQ).slerp(KEY_REST_Q, 0.7);
  if (tb < bounce) { const u = tb / bounce; keys.position.copy(VL(LANDP, VL(LANDP, KEY_REST_P, 0.25), u)).add(V(0, 0.012 * 4 * u * (1 - u), 0)); keys.quaternion.copy(midQ).slerp(KEY_REST_Q, u * 0.6); return; }
  const u = 1 - Math.pow(1 - Math.min(1, (tb - bounce) / slide), 2.2);   // friction: fast, then slowing to a stop
  keys.position.copy(VL(VL(LANDP, KEY_REST_P, 0.25), KEY_REST_P, u)); keys.quaternion.copy(midQ).slerp(KEY_REST_Q, 0.6 + 0.4 * u);
};

// ---- camera helpers
const _rc = new THREE.Raycaster(), _up = V(0, 1, 0);
const insideKey = (p) => { const k = keyParts.a, m = k.material, sd = m.side; m.side = THREE.DoubleSide; k.updateMatrixWorld(true);
  _rc.set(p, _up); _rc.near = 0; _rc.far = 0.01; const n = _rc.intersectObject(k, false).length; m.side = sd; return n % 2 === 1; };
const aim = (pos, target, fov, fx = 0.5, fy = 0.5, roll = 0) => {
  pos = pos.clone(); const d0 = pos.distanceTo(target);   // never inside the nickel key (it lies flat; Cycles sees its inside): slide out toward -x
  for (let i = 0; i < 1500 && insideKey(pos); i++) pos.x -= Math.max(2e-9, d0 * 0.01 * (1 + i * 0.02));
  cam.position.copy(pos); cam.fov = fov; cam.up.set(0, 1, 0); cam.lookAt(target);
  const tv = Math.tan(fov * D2R / 2), th = tv * W / H; cam.rotateY(Math.atan((fx - 0.5) * 2 * th)); cam.rotateX(Math.atan((fy - 0.5) * 2 * tv)); if (roll) cam.rotateZ(roll * D2R);
  const d = pos.distanceTo(target); cam.near = Math.max(2e-8, d * 0.02); cam.far = Math.max(30, d * 100); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return d;
};
const shadowAround = (c, size) => { sun.position.copy(c).addScaledVector(LIGHT, size * 8); sun.target.position.copy(c); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera; sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = size * 0.5; sc.far = size * 16; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = size * 0.002; };
// a camera relative to the figure's size: offset in body heights from a ground point
const rel = (p, Hh, dx, dy, dz) => V(p.x + dx * Hh, p.y + dy * Hh, p.z + dz * Hh);
const shotCam = (pos, tgt, fov, size) => { aim(pos, tgt, fov); shadowAround(tgt, size); };

// ---- the shots (Draft 2 shot list); each returns nothing and sets the figure, props and camera for time t
const tileY = 0, seamY = -0.0012;
const S = {};
const FIG_ON = { yFloor: 0 };
// 1. the keys slip; extreme close-up on the notched tooth
S[1] = (t) => { seatPlace(SIZES[0], { ...SEATED(), armL: { x: -0.55, z: 0.75, ex: -0.3 }, head: { x: 0.35 } });
  const tw = keyWorld(TOOTH); const u = ease((t - 1.3) / 1.5);
  const p0 = V(-0.36, 0.12, 0.32), t0 = V(-0.10, 0.06, 0.06), p1 = tw.clone().add(TOOTH_CAM);
  shotCam(VL(p0, p1, u), VL(t0, tw, u), lerp(40, 26, u), lerp(0.35, 0.03, u)); };
// 2. medium: the figure on the chair turns to the key; shrink 1 at 9.65 with the chair fixed
S[2] = (t, Hh) => { const look = sm(3.4, 4.1, t), sh = sm(3.9, 5.0, t);
  seatPlace(Hh, { ...SEATED(), head: { x: 0.25 + 0.25 * look, y: -0.35 * look }, lean: 0.06 * sh, armL: { z: 0.25, x: -0.35 }, armR: { z: 0.2, x: -0.35 } }, Math.PI - 0.35 * sh);
  shotCam(V(0.66, 0.92, -1.35), V(-0.10, 0.74, 0.12), 38, 0.7); };
// 3. on the seat beside its old outline
S[3] = (t, Hh) => { const up = ease((t - 11.0) / 1.2);
  if (t < 11) seatPlace(Hh, { ...SEATED(), head: { y: -0.3 } }, Math.PI - 0.35);
  else { place(Hh, CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.06, Math.PI - 0.35, { legL: { x: -1.2 * (1 - up), k: 1.4 * (1 - up) }, legR: { x: -1.2 * (1 - up), k: 1.4 * (1 - up) }, armL: { z: 0.42 }, armR: { z: 0.42 }, head: { x: -0.2 * up } }); }
  ghost.group.visible = t < 12.5; if (ghost.group.visible) { const s = SIZES[0] / 1.75; ghost.group.scale.setScalar(s); ghost.set({ ...SEATED() , yaw: Math.PI - 0.35 }); ghost.group.position.set(CHAIR_X, SEAT_TOP + 0.10 * s - 0.85 * s, SEAT_FRONT + 0.075 * s);
    ghost.group.traverse((o) => { if (o.isMesh) o.material.opacity = 0.18 * (1 - sm(11.8, 12.5, t)); }); }
  const u = ease((t - 12.5) / 4.5); shotCam(VL(V(0.66, 0.92, -1.35), V(0.20, 0.60, -0.45), u), VL(V(-0.10, 0.74, 0.12), V(CHAIR_X, 0.51, SEAT_FRONT + 0.06), u), lerp(38, 30, u), 0.5); };
// 4. the countdown pauses; the figure looks around
S[4] = (t, Hh) => { const p = V(CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.06); const look = Math.sin((t - 17) * 0.55);
  placeV(Hh, p, Math.PI - 0.35 + 0.5 * look * sm(18, 20, t), { ...STAND, head: { x: -0.15, y: 0.4 * look } });
  shotCam(rel(p, Hh, 0.9, 0.55, -1.6), rel(p, Hh, 0, 0.6, 0), 32, 0.3); };
// 5. walks to the seat's front edge and looks down; tilt down to the floor 45 cm below
S[5] = (t, Hh) => { const a = V(CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.06), b = V(CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.012);
  const w = walk(t, 28.4, a, b, Hh); const down = sm(31.0, 32.0, t);
  placeV(Hh, w.p, w.yaw, { ...w.pose, head: { x: 0.55 * down } });
  const u = ease((t - 32.0) / 4.0); const pc = V(CHAIR_X + 0.07, SEAT_TOP + 0.20, SEAT_FRONT + 0.11);
  shotCam(pc, VL(V(CHAIR_X, SEAT_TOP + 0.05, SEAT_FRONT - 0.02), V(CHAIR_X - 0.01, 0.0, SEAT_FRONT - 0.12), u), 40, lerp(0.25, 0.5, u)); };
// 6. the figure's view: the key glints by the shoe
S[6] = (t, Hh) => { const b = V(CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.012); placeV(Hh, b, Math.PI, { ...STAND, head: { x: 0.45 } });
  fig.group.visible = false; const eye = V(CHAIR_X + 0.01, SEAT_TOP + 0.14, SEAT_FRONT - 0.012), k = keyWorld(TOOTH); const u = ease((t - 40) / 12);
  shotCam(VL(eye, VL(eye, k, 0.10), u), k, lerp(32, 14, u), 0.3); };
// 7-8. the descent: sit at the edge, slide into the support hold, a missed reach, the second reach plants on the rail
//      (80.5), the other foot joins, the hands let go, then a step down to the tile (landing 87.9); shrink 2 at 89.65
const descent = (t, Hh) => {
  const slide = ease((t - 54.0) / 1.6);
  const miss = sm(60.0, 61.6, t) * (1 - sm(63.4, 65.2, t));                 // the first reach comes up short and back
  const ext = ease((t - 78.6) / 1.9), join = ease((t - 81.0) / 0.4), relL = ease((t - 82.4) / 0.45), relR = ease((t - 82.9) / 0.45);
  const arm = (r) => ({ x: lerp(SUP_ARM.x, 0.05, r), z: lerp(SUP_ARM.z, 0.4, r), ex: lerp(0, 0.1, r), e: 0.08 });
  const legR = { x: lerp(-0.55, 0.0, Math.max(ext, miss * 0.75)), k: lerp(0.9, 0.03, Math.max(ext, miss * 0.75)) }, legL = { x: lerp(-0.7, 0.0, join), k: lerp(1.1, 0.03, join) };
  const look = t < 66 ? 0.42 : t < 78 ? 0.42 + 0.2 * Math.sin((t - 66) * 0.8) : 0.42 * (1 - sm(82.0, 83.0, t));
  const sup = { armL: arm(relL), armR: arm(relR), legL, legR, head: { x: look } };
  if (t < 52.8) { placeV(Hh, V(CHAIR_X, SEAT_TOP, SEAT_FRONT + 0.012), Math.PI, { ...STAND, head: { x: 0.45 } }); return; }
  if (t < 54.0) { const u = ease((t - 52.8) / 1.2); seatPlace(Hh, { ...SEATED(), lean: 0.18 * u, head: { x: 0.65 }, armL: { z: 0.3, x: -0.2 }, armR: { z: 0.3, x: -0.2 } }); return; }
  place(Hh, 0, 0, 0, Math.PI, sup);
  const shift = t < 82.4 ? HAND_T.clone().sub(handAvg()) : FOOT_T.clone().sub(footWorld(1));
  const supPos = fig.group.position.clone().add(shift);
  if (slide < 1) { seatPlace(Hh, { ...SEATED(), lean: 0.18, head: { x: 0.65 }, armL: { z: 0.3, x: -0.2 }, armR: { z: 0.3, x: -0.2 } }); const seatPos = fig.group.position.clone();
    const L = (a, b) => ({ x: lerp(a.x ?? 0, b.x ?? 0, slide), k: lerp(a.k ?? 0, b.k ?? 0, slide) });
    fig.set({ yaw: Math.PI, lean: lerp(0.18, 0, slide), head: { x: lerp(0.65, 0.42, slide) }, armL: { x: lerp(-0.2, SUP_ARM.x, slide), z: lerp(0.3, SUP_ARM.z, slide) }, armR: { x: lerp(-0.2, SUP_ARM.x, slide), z: lerp(0.3, SUP_ARM.z, slide) },
      legL: L(SEATED().legL, legL), legR: L(SEATED().legR, legR) });
    fig.group.position.copy(seatPos.lerp(supPos, slide));
  } else fig.group.position.copy(supPos);
  if (t >= 83.4) {   // standing on the rail, it crouches (86.4), steps off (87.3) and lands on the tile (87.9), knees soak it up, straightens (88.6)
    const crouch = sm(85.6, 86.4, t) * (1 - sm(87.0, 87.3, t)), land = sm(87.9, 88.05, t) * (1 - sm(88.1, 88.6, t));
    const fall = Math.min(1, Math.max(0, (t - 87.3) / 0.6)); const y = lerp(RUNG_TOP, 0, fall * fall) , z = lerp(FOOT_T.z, LAND.z, ease(fall));
    place(Hh, CHAIR_X, y, z, Math.PI, { legL: { x: -0.6 * (crouch + land), k: 1.1 * (crouch + land) }, legR: { x: -0.6 * (crouch + land), k: 1.1 * (crouch + land) }, armL: { z: 0.45, x: 0.3 * crouch }, armR: { z: 0.45, x: 0.3 * crouch }, rise: -0.12 * (crouch + land), lean: 0.2 * (crouch + land) });
  }
  fig.group.updateMatrixWorld(true);
};
S[7] = (t, Hh) => { descent(t, Hh); const u = ease((t - 52) / 6);
  shotCam(VL(V(CHAIR_X + 0.30, SEAT_TOP + 0.05, SEAT_FRONT - 0.30), V(CHAIR_X + 0.30, RUNG_TOP + 0.06, SEAT_FRONT - 0.12), u), VL(V(CHAIR_X, SEAT_TOP, SEAT_FRONT), V(CHAIR_X, RUNG_TOP + 0.08, SEAT_FRONT - 0.01), u), 36, 0.25); };
S[8] = (t, Hh) => { descent(t, Hh); const u = ease((t - 83.5) / 3.5);
  shotCam(VL(V(CHAIR_X + 0.30, RUNG_TOP + 0.06, SEAT_FRONT - 0.12), V(CHAIR_X + 0.50, 0.24, SEAT_FRONT - 0.55), u), VL(V(CHAIR_X, RUNG_TOP + 0.08, SEAT_FRONT - 0.01), V(CHAIR_X, RUNG_TOP * 0.5, SEAT_FRONT - 0.02), u), lerp(36, 56, u), 0.35); };

// coin chapter (1.9 cm)
const HC = SIZES[2], AT_COIN = V(COIN.x + 0.004, 0, COIN.z - COIN_R - 0.004), NEAR_CRUMB = V(CRUMB.x - 0.0070, 0, CRUMB.z + 0.0050);
S[9] = (t, Hh) => { const w = walk(t, 90.6, V(LAND.x, 0, LAND.z), AT_COIN, Hh); const turn = sm(w.end, w.end + 0.6, t);
  placeV(Hh, w.p, w.done ? lerp(w.yaw, -Math.PI / 2 + Math.PI, turn) : w.yaw, w.pose);
  const u = ease((t - 90) / 7); const fp = fig.group.position; shotCam(VL(V(-0.02, 0.05, 0.16), V(AT_COIN.x + 0.012, 0.010, AT_COIN.z + 0.075), u), VL(V(fp.x, 0.01, fp.z), V(AT_COIN.x - 0.005, 0.008, AT_COIN.z - 0.003), u), lerp(40, 32, u), 0.06); };
S[10] = (t, Hh) => { const look = sm(106, 107.5, t); placeV(Hh, AT_COIN, Math.PI / 2 + 0.3, { ...STAND, head: { x: -0.35 * look } });
  const u = ease((t - 105) / 15); shotCam(rel(AT_COIN, Hh, lerp(-2.6, -2.2, u), 0.25, 2.2), V(0.06, 0.045, -0.04), 46, 0.25); };
S[11] = (t, Hh) => { const a = AT_COIN, b = V(CRUMB.x - 0.0062, 0, CRUMB.z + 0.0005);
  const w = walk(t, 120.5, a, b, Hh); const push = sm(124.5, 125.3, t) * (1 - sm(128.0, 128.8, t)), strain = Math.sin(t * 9) * 0.03 * sm(125.3, 125.6, t) * (1 - sm(127.6, 128.0, t));
  if (!w.done || t < 129) placeV(Hh, w.p, w.yaw, w.done ? { armL: { x: -1.1 * push, z: 0.2 }, armR: { x: -1.2 * push, z: 0.2 }, lean: 0.25 * push + strain, legL: { x: 0.25 * push }, legR: { x: -0.3 * push, k: 0.2 * push } } : w.pose);
  else { const w2 = walk(t, 129, b, NEAR_CRUMB, Hh); const w3 = walk(t, w2.end, NEAR_CRUMB, V(CRUMB.x + 0.001, 0, CRUMB.z + 0.0058), Hh); const ww = w2.done ? w3 : w2; placeV(Hh, ww.p, ww.yaw, ww.pose); }
  const fp = fig.group.position; const tg = V(fp.x, 0.008, fp.z);
  shotCam(V(tg.x - 0.012, 0.016, tg.z + 0.075), tg, 34, 0.04); };
// 12. climbs the crumb (half its height): hands on, one knee up, stands on top; shrink 3 at 159.65 on the crumb
const crumbClimb = (t, Hh) => { const base = V(CRUMB.x + 0.001, 0, CRUMB.z + 0.0058), top = CRUMB_TOP;
  const u = ease((t - 150.6) / 6.2); const reach = sm(150.4, 151.2, t), knee = sm(152.0, 153.5, t) * (1 - sm(155.5, 156.8, t));
  const p = V(lerp(base.x, top.x, u), lerp(0, top.y, u), lerp(base.z, top.z, u));
  placeV(Hh, p, Math.PI, { armL: { x: -2.2 * reach * (1 - sm(156.0, 157.0, t)), z: 0.2 }, armR: { x: -2.0 * reach * (1 - sm(156.2, 157.2, t)), z: 0.2 }, legL: { x: -1.3 * knee, k: 1.5 * knee }, legR: { x: 0.2 * knee }, lean: 0.35 * (reach - sm(156, 157.5, t)) });
};
S[12] = (t, Hh) => { if (t < 159.65) crumbClimb(t, Hh); else placeV(Hh, CRUMB_TOP, Math.PI, STAND);
  shotCam(V(CRUMB.x + 0.030, 0.012, CRUMB.z + 0.040), V(CRUMB.x, 0.008, CRUMB.z), 34, 0.03); };

// ant chapter (2.4 mm), on the crumb, then down to its east ledge and a fall into the seam
const ANT_PATH = (t) => { const a = V(SEAM_W0 - 0.0002, 0, 0.0140), b = V(CRUMB.x + 0.0030, 0, CRUMB.z + 0.0060), c = V(CRUMB.x + 0.0018, 0, CRUMB.z + 0.0012);
  const u = Math.min(1, Math.max(0, (t - 181) / 14)); const p = u < 0.5 ? VL(a, b, sm(0, 0.5, u)) : VL(b, c, sm(0.5, 1, u)); return onCrumb(p.x, p.z); };
S[13] = (t, Hh) => { const look = sm(161, 163, t); placeV(Hh, CRUMB_TOP, Math.PI + 0.4 * Math.sin((t - 160) * 0.3), { ...STAND, head: { x: -0.3 * look } });
  const u = ease((t - 160) / 20); shotCam(rel(CRUMB_TOP, Hh, lerp(1.2, 2.2, u), lerp(0.4, 1.4, u), lerp(-2.2, -3.4, u)), rel(CRUMB_TOP, Hh, 0, 0.5, 0), 40, 0.012); };
S[14] = (t, Hh) => { placeV(Hh, CRUMB_TOP, Math.PI / 2 + 0.3, STAND); const ap = ANT_PATH(t); const ap2 = ANT_PATH(t + 0.05); antAt(t, ap, Math.atan2(ap2.x - ap.x, ap2.z - ap.z));
  const mid = V(CRUMB.x + 0.0012, 0.0055, CRUMB.z + 0.002); shotCam(V(mid.x + 0.010, mid.y + 0.002, mid.z + 0.010), mid, 40, 0.012); };
S[15] = (t, Hh) => { ant.visible = false; const u = ease((t - 205.5) / 12); const q = VL(CRUMB_TOP, CRUMB_LEDGE, u), p = onCrumb(q.x, q.z);
  placeV(Hh, p, Math.PI / 2, u < 1 ? walkPose((t - 205.5) * 8, 0.35 * (1 - sm(216.5, 217.5, t))) : { ...STAND, head: { x: 0.45 } });
  const fp = fig.group.position, tg = V(lerp(fp.x, SEAM_X, 0.35), lerp(fp.y + 0.0015, 0, 0.3), fp.z); shotCam(V(tg.x + 0.004, tg.y + 0.003, tg.z + 0.012), tg, 44, 0.012); };
// 16. the slip (221.0) and a true-speed fall of about 6 mm (0.04 s) into the seam; sits up, stands, climbs the east wall
const SEAM_LAND = V(SEAM_W0 + 0.0016, seamY, 0.0030), SEAM_E_LIP = V(SEAM_E0 + 0.0003, 0, 0.0028);
S[16] = (t, Hh) => {
  if (t < 221.0) placeV(Hh, CRUMB_LEDGE, Math.PI / 2, { ...STAND, head: { x: 0.45 } });
  else if (t < 221.04) placeV(Hh, VL(CRUMB_LEDGE, SEAM_LAND, (t - 221.0) / 0.04), Math.PI / 2, { armL: { z: 1.4 }, armR: { z: 1.4 } });
  else if (t < 224.6) { const sit = 1 - sm(222.4, 224.0, t); place(Hh, SEAM_LAND.x, seamY - 0.6 * Hh * sit * 0.4, SEAM_LAND.z, Math.PI / 2, { legL: { x: -1.5 * sit, k: 0.3 * sit }, legR: { x: -1.4 * sit, k: 0.2 * sit }, armL: { z: 0.6, x: 0.5 * sit }, armR: { z: 0.6, x: 0.5 * sit }, lean: -0.3 * sit }); }
  else { const w = walk(t, 224.6, SEAM_LAND, V(SEAM_E0 - 0.0006, seamY, 0.0029), Hh); const climb = ease((t - (w.end + 0.1)) / 1.8);
    if (!w.done || climb <= 0) placeV(Hh, w.p, w.yaw, w.pose);
    else placeV(Hh, VL(V(SEAM_E0 - 0.0006, seamY, 0.0029), SEAM_E_LIP, climb), Math.PI / 2, { armL: { x: -2.4 * (1 - climb), z: 0.2 }, armR: { x: -2.4 * (1 - climb), z: 0.2 }, legL: { x: -1.2 * Math.sin(climb * 3.14), k: 1.3 * Math.sin(climb * 3.14) }, lean: 0.3 * (1 - climb) }); }
  const fp = fig.group.position, tg = V(lerp(SEAM_X - 0.001, fp.x, 0.6), lerp(0.0015, fp.y + 0.001, 0.6), 0.0030); shotCam(V(tg.x + 0.0035, tg.y + 0.0040, tg.z + 0.0080), tg, 44, 0.01); };

// dust chapter (0.3 mm): the drop, the squeeze between it and the runner's edge, the stuck hand
const REACH = 0.00006;
const DROP_STOP = (() => { const d = V(-0.0018 - DROP.x, 0, 0.0002 - DROP.z).normalize(); return V(DROP.x + d.x * (DROP_R * 0.97 + REACH), 0, DROP.z + d.z * (DROP_R * 0.97 + REACH)); })();
const SQZ_IN = V(DROP.x - DROP_R - 0.00025, 0, 0.00022), SQZ_MID = V(DROP.x, 0, 0.00018), SQZ_OUT = V(DROP.x + DROP_R + 0.00020, 0, 0.00030);
S[17] = (t, Hh) => { placeV(Hh, SEAM_E_LIP, -Math.PI / 2 + 0.2, { ...STAND, head: { x: 0.35 } });
  shotCam(V(SEAM_E_LIP.x - 0.0001, 0.0004, SEAM_E_LIP.z - 0.0015), V(SEAM_E_LIP.x - 0.00045, 0.0000, SEAM_E_LIP.z), 40, 0.004); };
S[18] = (t, Hh) => { const w = walk(t, 305.5, SEAM_E_LIP, SQZ_IN, Hh); placeV(Hh, w.p, w.yaw, w.pose);
  const fp = fig.group.position; shotCam(V(fp.x - 0.0004, 0.0009, 0.0040), V(lerp(fp.x, DROP.x, 0.4), 0.0003, 0.0006), 46, 0.003); };
// the hand: pressed in from 263.0 (dimple), stuck from 280.0, free at 309.0
const hold = (t) => ({ press: sm(263.0, 266.0, t), pull: sm(280.5, 281.2, t), free: sm(308.8, 309.1, t) });
S[19] = S[20] = S[21] = (t, Hh) => {
  const w = walk(t, 260.5, SQZ_IN, DROP_STOP, Hh); const { press, pull, free } = hold(t);
  const twist = t > 300 ? Math.sin((t - 300) * 5) * 0.25 * (1 - free) : 0, lean = t > 300 ? -0.25 * (1 - free) : -0.1 * pull;
  let p = w.p.clone(); if (t > 309.0) { const u = ease((t - 309.0) / 0.8); p = VL(p, VL(SQZ_MID, SQZ_OUT, 0.15), u); }
  const yaw = t > 309.0 ? lerp(Math.atan2(DROP.x - DROP_STOP.x, DROP.z - DROP_STOP.z), Math.PI / 2, ease((t - 309.0) / 0.5)) : w.done ? lerp(w.yaw, Math.atan2(DROP.x - p.x, DROP.z - p.z), sm(w.end, w.end + 0.6, t)) : w.yaw;
  placeV(Hh, p, yaw, w.done ? { armL: { x: -1.5 * press * (1 - free), z: 0.5 - 0.3 * press, e: 0.1 }, armR: { z: 0.42 }, lean, tilt: twist * 0.3, legR: { x: 0.3 * pull * (1 - free) }, legL: { x: -0.2 * pull * (1 - free), k: 0.3 * pull * (1 - free) }, head: { y: -0.4 * press } } : w.pose);
  const hw = handWorld(-1), hl = drop.worldToLocal(hw.clone()), dd = (hl.length() - DROP_R) * 0.9;
  const dent = t > 263 && free < 1 ? Math.max(0, -dd + 0.00002 * press) + 0.000025 * press - 0.00002 * pull * Math.max(0, Math.sin((t - 300) * 5)) : 0;
  dentDrop(hw, dent, 0.00009);
  mite.position.x = -0.0013 + 0.00003 * Math.sin(t * 0.2); mite.rotation.y = 0.6 + 0.2 * Math.sin(t * 0.13);
  const dir = V(DROP.x - DROP_STOP.x, 0, DROP.z - DROP_STOP.z).normalize(), perp = V(dir.z, 0, -dir.x);   // side-on: hand and water wall in one frame
  const c = DROP_STOP.clone().addScaledVector(dir, 0.00005); c.y = 0.00015; const gap = (v) => { v.z = Math.max(v.z, 0.00006); return v; };   // never inside the runner
  if (t < 280) shotCam(gap(c.clone().addScaledVector(perp, 0.00095).addScaledVector(dir, -0.00025).add(V(0, 0.00008, 0))), c.clone().addScaledVector(dir, 0.00008), 38, 0.0015);
  else shotCam(gap(c.clone().addScaledVector(perp, -0.0008).addScaledVector(dir, -0.0003).add(V(0, 0.00014, 0))), c.clone().addScaledVector(dir, 0.00006), 40, 0.0015); };

// hair chapter (37 um): the hair log, the flake that shades and then lands as a ramp, the climb over
const P5 = V(SQZ_OUT.x, 0, SQZ_OUT.z), HAIR_W = V(HAIR_X - HAIR_R - 0.000045, 0, MT.z), HAIR_E = V(HAIR_X + HAIR_R + 0.000006, 0, MT.z);
const flakeAt = (t) => { if (t < 330) { flake.visible = false; return; } flake.visible = true;
  const u = Math.min(1, (t - 330) / 22), drift = V(Math.sin(t * 1.3) * 0.00002 * (1 - u), 0, Math.cos(t * 0.9) * 0.00002 * (1 - u));
  flake.position.copy(VL(V(FLAKE_REST.p.x - 0.00004, 0.00028, FLAKE_REST.p.z + 0.00003), FLAKE_REST.p, ease(u))).add(drift);
  flake.rotation.set(lerp(-1.2, -0.78, ease(u)) + Math.sin(t * 2) * 0.3 * (1 - u), lerp(0.4, Math.PI / 2, ease(u)), 0, 'YXZ'); };
S[22] = (t, Hh) => { const w = walk(t, 310.8, P5, HAIR_W, Hh * 1.4); placeV(Hh, w.p, w.yaw, w.done ? { ...STAND, head: { x: -0.4 } } : w.pose); flakeAt(t);
  shotCam(V(HAIR_W.x - 0.00012, 0.00004, MT.z + 0.00014), V(HAIR_X, 0.00003, MT.z), 40, 0.0004); };
S[23] = (t, Hh) => { const tryUp = sm(332, 334, t) * (1 - sm(335, 336.5, t)); placeV(Hh, HAIR_W, Math.PI / 2, { armL: { x: -2.5 * tryUp, z: 0.2 }, armR: { x: -2.5 * tryUp, z: 0.2 }, head: { x: -0.5 * sm(338, 339, t) } }); flakeAt(t);
  shotCam(V(HAIR_W.x - 0.00008, 0.00002, MT.z + 0.00010), V(HAIR_X, 0.00004, MT.z), 42, 0.0003); };
S[24] = (t, Hh) => { const test = sm(352, 354, t); placeV(Hh, VL(HAIR_W, V(HAIR_W.x + 0.000006, 0, MT.z), test), Math.PI / 2, { legR: { x: -0.6 * test * (1 - sm(358, 360, t)), k: 0.4 * test }, armL: { z: 0.5 }, armR: { z: 0.5 } }); flakeAt(t);
  shotCam(V(HAIR_W.x - 0.00006, 0.000015, MT.z + 0.00008), V(HAIR_X - 0.00002, 0.00003, MT.z), 42, 0.0003); };
S[25] = (t, Hh) => { flakeAt(t); const u = Math.min(1, Math.max(0, (t - 370.3) / 8.4));
  const ramp0 = V(HAIR_W.x + 0.000006, 0, MT.z), top = V(HAIR_X, 2 * HAIR_R + 0.000002, MT.z);
  const p = u < 0.65 ? VL(ramp0, top, ease(u / 0.65)) : VL(top, HAIR_E, ease((u - 0.65) / 0.35));
  placeV(Hh, p, Math.PI / 2, u < 0.65 ? walkPose((t - 370.3) * 6, 0.35) : { armL: { z: 1.0 }, armR: { z: 1.0 }, lean: -0.2 });
  shotCam(V(HAIR_X - 0.00003, 0.00012, MT.z - 0.00016), V(HAIR_X, 0.00004, MT.z), 40, 0.0003); };   // from the open side: the key covers +z here

// cell chapter (4.6 um): the tile's low hills, a blood cell for scale (2D inset), a germ, the last steps to the key
const P6 = HAIR_E.clone(), AT_KEY = V(MT.x - 0.0000019, 0, MT.z);
S[26] = (t, Hh) => { placeV(Hh, P6, Math.PI / 2, { ...STAND, head: { x: -0.3 } }); const u = ease((t - 380) / 15);
  shotCam(V(P6.x - 0.000010, 0.000006, P6.z + lerp(0.000012, 0.000018, u)), V(MT.x, 0.000006, MT.z), 44, 0.00006); };
S[27] = (t, Hh) => { placeV(Hh, P6, Math.PI / 2, STAND); shotCam(V(P6.x + 0.0000005, 0.000004, P6.z + 0.000016), V(P6.x + 0.000001, 0.0000025, P6.z), 40, 0.00004); };
S[28] = (t, Hh) => { const w = walk(t, 410.5, P6, V(MT.x - 0.0000075, 0, MT.z - 0.000002), Hh * 0.8); placeV(Hh, w.p, w.yaw, w.pose);
  shotCam(V(MT.x - 0.000010, 0.0000035, MT.z + 0.000009), V(MT.x - 0.0000075, 0.0000015, MT.z + 0.0000015), 42, 0.00003); };
S[29] = (t, Hh) => { const w = walk(t, 425.3, V(MT.x - 0.0000075, 0, MT.z - 0.000002), AT_KEY, Hh, 0.32); const touch = sm(w.end, w.end + 0.8, t);
  placeV(Hh, w.p, w.done ? Math.PI / 2 : w.yaw, w.done ? { armL: { x: -1.5 * touch, z: 0.25 }, armR: { x: -1.5 * touch, z: 0.25 }, lean: 0.15 * touch } : w.pose);
  shotCam(V(MT.x - 0.0000085, 0.0000030, MT.z + 0.0000060), V(MT.x - 0.000001, 0.0000020, MT.z), 40, 0.00003); };

// light chapter (0.6 um): hands on the grooved metal
S[30] = (t, Hh) => { placeV(Hh, AT_KEY, Math.PI / 2, { armL: { x: -1.5, z: 0.25 }, armR: { x: -1.5, z: 0.25 }, lean: 0.15, head: { x: -0.2 * sm(440, 445, t) } });
  if (t > 435) placeV(Hh, V(MT.x - 0.00000025, 0, MT.z), Math.PI / 2, { armL: { x: -1.5, z: 0.25 }, armR: { x: -1.5, z: 0.25 }, lean: 0.15, head: { x: -0.25 * sm(440, 446, t) } });
  const fp = V(MT.x - 0.00000025, 0, MT.z); const u = ease((t - 435) / 15);
  shotCam(V(fp.x - 0.0000014, 0.0000006, fp.z + lerp(0.0000012, 0.0000016, u)), V(fp.x + 0.00000015, 0.0000004, fp.z), 40, 0.000005); };

// the pull-back (470-540): one move out in log distance, from the hands to the tooth (match on shot 1), past the hair,
// drop, seam, crumb and coin, to the shoe and the chair foot
const FINAL = { pos: V(-0.33, 0.27, -0.33), target: V(-0.05, 0.02, 0.03), fov: 40 };
S[31] = S[32] = S[33] = (t, Hh) => { const fp = V(MT.x - 0.00000025, 0, MT.z);
  placeV(Hh, fp, Math.PI / 2, { armL: { x: -1.5, z: 0.25 }, armR: { x: -1.5, z: 0.25 }, lean: 0.15 });
  const tw = keyWorld(TOOTH), shot1End = { pos: tw.clone().add(TOOTH_CAM), target: tw };
  const p0 = V(fp.x - 0.0000014, 0.0000006, fp.z + 0.0000016), t0 = V(fp.x + 0.00000015, 0.0000004, fp.z);
  const legs = [[470, 495, { pos: p0, target: t0, fov: 40 }, { pos: shot1End.pos, target: shot1End.target, fov: 26 }], [495, 535, { pos: shot1End.pos, target: shot1End.target, fov: 26 }, FINAL]];
  const [a, b, A, B] = legs.find(([s, e]) => t < e) || legs[1]; const u = ease((Math.min(t, b) - a) / (b - a));
  const dA = A.pos.distanceTo(A.target), dB = B.pos.distanceTo(B.target), d = Math.exp(lerp(Math.log(dA), Math.log(dB), u));
  const g = Math.min(1, Math.max(0, (d - dA) / (dB - dA))); const tgt = VL(A.target, B.target, g);
  const dir = VL(A.pos.clone().sub(A.target).normalize(), B.pos.clone().sub(B.target).normalize(), Math.min(1, u * 1.1)).normalize();
  aim(tgt.clone().addScaledVector(dir, d), tgt, lerp(A.fov, B.fov, u)); shadowAround(tgt, Math.max(0.000005, d * 0.9)); };
S[34] = (t) => { aim(FINAL.pos, FINAL.target, FINAL.fov); shadowAround(FINAL.target, 0.3); };

const SHOTS = [[1, 0], [2, 3], [3, 10], [4, 17], [5, 28], [6, 40], [7, 52], [8, 80], [9, 90], [10, 105], [11, 120], [12, 150], [13, 160], [14, 180], [15, 205], [16, 220],
  [17, 230], [18, 245], [19, 260], [20, 280], [21, 300], [22, 310], [23, 330], [24, 350], [25, 370], [26, 380], [27, 395], [28, 410], [29, 425], [30, 435], [31, 470], [32, 495], [33, 515], [34, 540], [35, 550.01]];
const shotAt = (t) => { for (let i = SHOTS.length - 2; i >= 0; i--) if (t >= SHOTS[i][1]) return SHOTS[i][0]; return 1; };

const frameAt = (t) => {
  const n = shotAt(t), Hh = sizeAt(t); ghost.group.visible = false; ant.visible = false;
  if (n !== 19 && n !== 20 && n !== 21) dentDrop(DROP, 0, 1);
  if (n < 22 || n > 25) flake.visible = n >= 26; if (n >= 26) { flake.position.copy(FLAKE_REST.p); flake.rotation.set(-0.78, Math.PI / 2, 0, 'YXZ'); }
  keysAt(t); fig.group.visible = n !== 34;
  S[n](t, Hh);
  if (!window.__NORENDER) renderer.render(scene, cam);
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H, p.z < 1 ? 1 : 0]; };
  const fpos = fig.group.position.clone(), s = fig.group.scale.x;
  return { shot: n, t, H: Hh, cd: countdown(t), figTop: proj(fpos.clone().add(V(0, 1.90 * s, 0))), figMid: proj(fpos.clone().add(V(0, 1.1 * s, 0))), figFoot: proj(fpos.clone().add(V(0, FOOT * s, 0))),
    coinL: proj(COIN.clone().add(V(-COIN_R, 0, 0))), coinR: proj(COIN.clone().add(V(COIN_R, 0, 0))), key: proj(keyWorld(TOOTH)), chairFoot: proj(LAND), W, H };
};
window.P = { frame: (i) => frameAt(i / FPS), at: (t) => frameAt(t) };
window.READY = true;
window.__S = { drop, ghost, scene, cam, fig, THREE, frameAt, keyWorld, CONTACT, TOOTH, MT, LAND, COIN, CRUMB };
