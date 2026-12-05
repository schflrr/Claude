// Possibility Lab preview: "What If You Got Smaller Every 10 Seconds?" One kitchen corner, one blue clay figure,
// fixed window light. Units: metres. Floor top y = 0. window.P.frame(i) renders frame i (30 fps) and returns the
// screen positions the 2D finish needs (figure, coin, the micro spot).
import * as THREE from "three";
import { createClay } from "./clay.js";

const W = 1080, H = 1920, FPS = 30, D2R = Math.PI / 180;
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

// ---- light: one window, upper left, fixed for the whole film
const LIGHT = V(-0.55, 0.78, 0.30).normalize();
const sun = new THREE.DirectionalLight("#fff2e2", 2.7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight("#c9ced8", "#2a2724", 0.42));
{ // environment for the glaze, the metal and the drop: a dim room with one bright window
  const pmrem = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 p; void main(){ vec3 c = mix(vec3(.07,.065,.06), vec3(.42,.40,.37), smoothstep(-.15,.25,p.y)); c = mix(c, vec3(.55,.55,.56), smoothstep(.3,.95,p.y)); gl_FragColor = vec4(c,1.); }" })));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }));
  win.position.copy(LIGHT.clone().multiplyScalar(8)); win.lookAt(0, 0, 0); es.add(win);
  scene.environment = pmrem.fromScene(es, 0.03).texture;
}

// ---- floor: glazed tiles (bevelled, 30 cm, 4 mm grout, grout 1.2 mm down)
const TILE = 0.30, GROUT = 0.004, SEAM_X = 0.07, SEAM_Z = 0.20;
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

// ---- the kitchen corner: graphite base cabinets along the back wall, plaster side wall, chalk baseboard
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

// ---- the chair (front faces -z; seat front edge at z = 0.07, seat top 0.45)
const SEAT_TOP = 0.45, SEAT_FRONT = 0.07, CHAIR_X = 0.33;
const wood = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, map: tex(512, (c, n) => {
  c.fillStyle = "#b8895c"; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 160; i++) { const y = rnd() * n, a = 0.05 + rnd() * 0.12; c.strokeStyle = `rgba(90,52,28,${a})`; c.lineWidth = 0.6 + rnd() * 2.2; c.beginPath();
    for (let x = 0; x <= n; x += 16) c.lineTo(x, y + Math.sin(x * 0.01 + i) * 6 + Math.sin(x * 0.043 + i * 3) * 2); c.stroke(); } }, { rep: [2, 2] }) });
const chair = new THREE.Group(); scene.add(chair);
let RUNG_TOP = 0.33, RUNG_Z = 0.076; // set from the figure's reach below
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

// ---- keys: a steel ring, a nickel key and a brass key, scratched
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
{
  const mk = (teeth, color, ang) => {
    const g = new THREE.ExtrudeGeometry(keyShape(teeth), { depth: 0.0014, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 2, curveSegments: 24 });
    g.translate(0, 0, -0.0007);
    const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: 0.24, roughnessMap: scratch, clearcoat: 0.2, envMapIntensity: 2.2 });
    const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true;
    const pivot = new THREE.Group(); pivot.rotation.z = ang; k.position.set(0.011 + 0.0045, 0, 0); pivot.add(k); keys.add(pivot); return k;
  };
  keyParts.a = mk([[0.054, -0.0035], [0.0505, -0.0063], [0.047, -0.0041], [0.0435, -0.0066], [0.040, -0.0044], [0.0365, -0.0068], [0.033, -0.0042], [0.0295, -0.0061], [0.026, -0.0035]], "#cfd2d6", -0.15);
  keyParts.b = mk([[0.054, -0.0035], [0.051, -0.0055], [0.048, -0.0040], [0.045, -0.0067], [0.041, -0.0039], [0.038, -0.0060], [0.034, -0.0045], [0.030, -0.0066], [0.026, -0.0035]], "#caa25e", 2.35);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0011, 12, 64), new THREE.MeshPhysicalMaterial({ color: "#c3c6ca", metalness: 1, roughness: 0.25, roughnessMap: scratch }));
  ring.castShadow = true; keys.add(ring);
}
const TOOTH = V(0.0435 + 0.011 + 0.0045, -0.0066, 0);   // a tooth of the nickel key, in the key-group frame before the pivot turn

// ---- the coin: a plain copper coin 19.05 mm across, 1.5 mm thick (no real design)
const COIN = V(0.100, 0.00076, 0.034), COIN_R = 0.009525;
{
  const face = tex(512, (c, n) => { c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); c.strokeStyle = "#b8b8b8"; c.lineWidth = 10; c.beginPath(); c.arc(n / 2, n / 2, n * 0.45, 0, 7); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.arc(n / 2, n / 2, n * 0.40, 0, 7); c.stroke(); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.15})`; c.fillRect(rnd() * n, rnd() * n, 2, 2); } }, { srgb: false });
  const m = new THREE.MeshPhysicalMaterial({ color: "#b8693c", metalness: 1, roughness: 0.38, bumpMap: face, bumpScale: 2, roughnessMap: scratch });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(COIN_R, COIN_R, 0.00152, 96), m); coin.position.copy(COIN); coin.castShadow = coin.receiveShadow = true; scene.add(coin);
}

// ---- the runner: thin latex backing, a field of looped oat yarn with graphite bands and one magenta thread
const BACK = 0.0012, PILE_TOP = 0.00515, RUN_Z0 = -0.42;
const PATCH = { x0: -0.035, x1: 0.035, z0: -0.036 };
{
  const backing = new THREE.MeshStandardMaterial({ color: "#5f564c", roughness: 1, bumpMap: noiseTex(512, 80, 180, 7000, [400, 400]), bumpScale: 2 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, BACK, -RUN_Z0), backing); b.position.set(0.15, BACK / 2, RUN_Z0 / 2); b.receiveShadow = true; scene.add(b);
  // far field pile: a woven texture on a box, with a hole where the real loops are
  const pile = tex(1024, (c, n) => {
    c.fillStyle = "#d3c6aa"; c.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 8) for (let x = 0; x < n; x += 8) { const v = 0.75 + rnd() * 0.3; c.fillStyle = `rgba(${Math.round(150 * v)},${Math.round(135 * v)},${Math.round(110 * v)},0.55)`;
      c.beginPath(); c.ellipse(x + 4, y + 4, 3.2, 3.6, 0, 0, 7); c.fill(); }
  }, { rep: [120, 18] });
  const bands = tex(1024, (c, n) => { c.fillStyle = "#ffffff"; c.fillRect(0, 0, n, n);
    const band = (z0, z1, col) => { c.fillStyle = col; c.fillRect(0, n * z0, n, n * (z1 - z0)); };
    band(0.10, 0.18, "#4a4d55"); band(0.22, 0.235, "#d65bea"); band(0.82, 0.90, "#4a4d55"); band(0.765, 0.78, "#d65bea"); }, {});
  bands.wrapS = bands.wrapT = THREE.ClampToEdgeWrapping; bands.repeat.set(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: pile, roughness: 0.95, bumpMap: pile, bumpScale: 3 });
  mat.onBeforeCompile = (sh) => { sh.uniforms.bands = { value: bands };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D bands;")
      .replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= texture2D(bands, vec2(.5, clamp(-vW.z/0.42,0.,1.))).rgb;"); };
  const slab = (x0, x1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, PILE_TOP - BACK - 0.0004, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (PILE_TOP + BACK - 0.0004) / 2, (z0 + z1) / 2); m.receiveShadow = m.castShadow = true; scene.add(m); };
  slab(-1.05, PATCH.x0, RUN_Z0, 0); slab(PATCH.x1, 1.35, RUN_Z0, 0); slab(PATCH.x0, PATCH.x1, RUN_Z0, PATCH.z0);
  // real loops: inverted U of twisted yarn, columns every 2.5 mm in x, rows every 3.5 mm in z
  const R = 0.0011, r = 0.00045, LEG0 = BACK, LEG1 = PILE_TOP - R - r;
  const twist = tex(256, (c, n) => { c.fillStyle = "#d8ccb2"; c.fillRect(0, 0, n, n);
    for (let i = -n; i < n * 2; i += 9) { c.strokeStyle = `rgba(120,104,82,${0.25 + rnd() * 0.2})`; c.lineWidth = 2 + rnd() * 2; c.beginPath(); c.moveTo(i, 0); c.lineTo(i + n * 0.7, n); c.stroke(); }
    for (let i = 0; i < 1600; i++) { c.strokeStyle = `rgba(250,244,230,${rnd() * 0.25})`; c.lineWidth = 0.6; const x = rnd() * n, y = rnd() * n; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6, y + 4); c.stroke(); } });
  const tw = twist.clone(); tw.repeat.set(10, 1); tw.needsUpdate = true; const tl = twist.clone(); tl.repeat.set(1, 3); tl.needsUpdate = true;
  const ym = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: tw, roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color("#fff6e6"), sheenRoughness: 0.5, bumpMap: tw, bumpScale: 1.5 });
  const lm = ym.clone(); lm.map = tl; lm.bumpMap = tl;
  const tg = new THREE.TorusGeometry(R, r, 14, 28, Math.PI); tg.rotateY(Math.PI / 2);
  const lg = new THREE.CylinderGeometry(r, r * 1.05, LEG1 - LEG0, 14);
  const pts = []; for (let x = PATCH.x0 + 0.00125; x < PATCH.x1; x += 0.0025) for (let z = -0.0018; z > PATCH.z0; z -= 0.0035) if (Math.round(x * 1e5) % 250 === 0 || true) pts.push([Math.round(x / 0.0025) * 0.0025, z]);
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
// fibres lying across the corridor at x = 1.25 mm (the micro scene), wool-like scales
const FIB_R = 0.000022, MICRO = V(0.00125, BACK, -0.00530);
{
  const scales = tex(512, (c, n) => { c.fillStyle = "#7a7a7a"; c.fillRect(0, 0, n, n);
    for (let y = 0; y < n + 40; y += 22) { c.strokeStyle = "#e0e0e0"; c.lineWidth = 3; c.beginPath();
      for (let x = 0; x <= n; x += 8) c.lineTo(x, y + Math.sin(x * 0.05 + y) * 6 + (rnd() - 0.5) * 3); c.stroke();
      c.strokeStyle = "#3a3a3a"; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= n; x += 8) c.lineTo(x, y + 4 + Math.sin(x * 0.05 + y) * 6); c.stroke(); } }, { srgb: false, rep: [1, 8] });
  const fm = new THREE.MeshPhysicalMaterial({ color: "#ddd0b5", roughness: 0.6, bumpMap: scales, bumpScale: 3, sheen: 0.5, sheenColor: new THREE.Color("#fff8ea") });
  const fib = (x, z, ang, len, lift = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(FIB_R, FIB_R, len, 40, 1), fm); m.rotation.z = Math.PI / 2; m.rotation.y = ang;
    m.position.set(x, BACK + FIB_R + lift, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
  fib(0.00125, MICRO.z + 0.000075, 0.05, 0.0019); fib(0.00110, MICRO.z + 0.00026, -0.2, 0.0016); fib(0.00140, MICRO.z - 0.00030, 0.35, 0.0015);
  fib(0.00128, MICRO.z + 0.00010, 0.12, 0.0012, FIB_R * 1.7);
}
// a bead of water in the corridor
const DROP = V(0.00125, BACK + 0.00060, -0.00680), DROP_R = 0.00070;
const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); const cubeCam = new THREE.CubeCamera(1e-6, 5, cubeRT); scene.add(cubeCam);
const drop = new THREE.Mesh(new THREE.SphereGeometry(DROP_R, 96, 64), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transmission: 1, ior: 1.33,
  thickness: DROP_R * 1.4, envMap: cubeRT.texture, envMapIntensity: 1.4, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02 }));
drop.scale.set(1, 0.86, 1); drop.position.copy(DROP); scene.add(drop);

// ---- the shoe on the runner (graphite canvas, chalk sole, a magenta heel tab), toe ending beside the corridor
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
  shoe.position.set(-0.125, PILE_TOP - 0.0006, -0.105); shoe.rotation.y = 0.18;
}

// ---- the figure
const fig = createClay({ height: 1.75 }); scene.add(fig.group);
const SIZES = [1.2, 0.15, 0.01905, 0.0024, 0.0003, 0.0000375];
const T_SHRINK = [6.0, 14.6, 21.4, 28.2, 34.6], SHRINK_DUR = 0.27;
const sizeAt = (t) => { let k = 0; for (let i = 0; i < 5; i++) if (t >= T_SHRINK[i]) k = i + 1;
  if (k > 0 && t < T_SHRINK[k - 1] + SHRINK_DUR) { const u = ease((t - T_SHRINK[k - 1]) / SHRINK_DUR); return Math.exp(lerp(Math.log(SIZES[k - 1]), Math.log(SIZES[k]), u)); }
  return SIZES[k]; };
const FOOT = 0.265; // body units: feet base
const place = (Hh, x, yFeet, z, yaw, pose) => { const s = Hh / 1.75; fig.group.scale.setScalar(s); fig.set({ ...pose, yaw });
  fig.group.position.set(x, yFeet - FOOT * s, z); fig.group.updateMatrixWorld(true); };
const handWorld = (side) => { const el = (side > 0 ? fig.parts.armR : fig.parts.armL).sh.children.find((c) => c.isGroup); return el.localToWorld(V(0, -0.17, 0.008)); };
// getting down: sitting on the front edge, both hands grip the edge beside the hips, the figure slides off forward and
// hangs on straight arms in front of the seat (head above the seat, nothing passes through it), one foot reaching the
// footrest rail fixed across the front of the front legs. The rail goes where a straight leg finds it.
const SUP_ARM = { x: 0.42, z: 0.16, ex: 0.0, e: 0.02 };
const SUPPORT = (legs) => ({ armL: SUP_ARM, armR: SUP_ARM, legL: legs.L, legR: legs.R, head: { x: 0.42 } });
const footWorld = (side) => (side > 0 ? fig.parts.legR : fig.parts.legL).kn.localToWorld(V(side * 0.01, -0.303 - 0.082, 0.05));
const handAvg = () => handWorld(1).add(handWorld(-1)).multiplyScalar(0.5);
RUNG_Z = SEAT_FRONT - 0.0105;
const STRAIGHT = { L: { x: 0.0, k: 0.03 }, R: { x: 0.0, k: 0.03 } };
place(SIZES[1], 0, 0, 0, Math.PI, SUPPORT(STRAIGHT));
let HAND_T = V(CHAIR_X, SEAT_TOP + 0.0075, SEAT_FRONT + 0.004);
{ const sh = HAND_T.clone().sub(handAvg()); const f = footWorld(1).add(sh); HAND_T.z += RUNG_Z - f.z; }   // slide the grip so the straight leg lands on the rail
const supShift = () => HAND_T.clone().sub(handAvg());
const FOOT_T = (() => { place(SIZES[1], 0, 0, 0, Math.PI, SUPPORT(STRAIGHT)); return footWorld(1).add(supShift()); })();
RUNG_TOP = FOOT_T.y; buildChair();
window.HANGINFO = { HAND_T, FOOT_T, RUNG_TOP, RUNG_Z };

// walking: legs swing, the body moves only as far as the planted foot pushes it (no skating)
const walkPose = (ph, amp = 0.38) => { const a = Math.sin(ph), b = Math.sin(ph + Math.PI);
  return { legL: { x: -amp * a, k: Math.max(0, -Math.cos(ph)) * 0.55 }, legR: { x: -amp * b, k: Math.max(0, Math.cos(ph)) * 0.55 },
    armL: { x: amp * 0.8 * a, z: 0.3 }, armR: { x: amp * 0.8 * b, z: 0.3 }, rise: Math.abs(Math.cos(ph)) * 0.012 - 0.012, lean: 0.06 }; };
const STEP = (Hh, amp = 0.38) => 2 * (0.585 / 1.75) * Hh * Math.sin(amp);   // ground covered per step

const SEATED = (s) => ({ legL: { x: -1.5, k: 1.45 }, legR: { x: -1.45, k: 1.4 }, armL: { z: 0.25, x: -0.35 }, armR: { z: 0.2, x: -0.35 } });
const seatPlace = (Hh, pose) => { const s = Hh / 1.75; const yHip = SEAT_TOP + 0.10 * s; const z = SEAT_FRONT + 0.075 * s;
  // hips at 0.85 body units; group y so the hip sits on the seat
  fig.group.scale.setScalar(s); fig.set({ ...pose, yaw: Math.PI }); fig.group.position.set(CHAIR_X, yHip - 0.85 * s, z); fig.group.updateMatrixWorld(true); };

// ---- keys timeline (cold open): they hang from the hand, drop at 0.55 s, bounce once, slide to rest
const T_DROP = 0.25; let KEY_REST = null, KEY_LAND = null, KEY_HANG = null;
const keysAt = (t) => {
  const flat = new THREE.Euler(-Math.PI / 2, 0, 0);
  if (!KEY_HANG) { seatPlace(SIZES[0], { ...SEATED(), armL: { x: -0.55, z: 0.75, ex: -0.3 }, head: { x: 0.35 } }); KEY_HANG = handWorld(-1).add(V(0, -0.024, 0));
    KEY_LAND = V(KEY_HANG.x, 0.0011, KEY_HANG.z); KEY_REST = V(KEY_HANG.x + 0.018, 0.0011, KEY_HANG.z - 0.045); }
  const fallT = Math.sqrt(2 * (KEY_HANG.y - 0.0011) / 9.81), tl = T_DROP + fallT;
  if (t < T_DROP) { keys.position.copy(KEY_HANG).add(V(0, 0, Math.sin(t * 5) * 0.002)); keys.rotation.set(0, 0.4, -Math.PI / 2 + Math.sin(t * 4) * 0.08); return; }
  if (t < tl) { const u = (t - T_DROP) / fallT; keys.position.set(KEY_HANG.x, KEY_HANG.y - 4.905 * (t - T_DROP) ** 2, KEY_HANG.z); keys.rotation.set(lerp(0, -Math.PI / 2, u * u), lerp(0.4, 0.9, u), lerp(-Math.PI / 2, -0.6, u)); return; }
  const tb = t - tl; // bounce 0.15 s, then slide 0.5 s
  if (tb < 0.15) { const u = tb / 0.15; keys.position.copy(KEY_LAND).add(V(-0.008 * u, 0.010 * 4 * u * (1 - u), -0.012 * u)); keys.rotation.set(-Math.PI / 2 + 0.25 * Math.sin(u * Math.PI), 0, lerp(-0.6, -0.4, u)); return; }
  const u = ease((tb - 0.15) / 0.55); keys.position.copy(KEY_LAND).add(V(-0.008, 0, -0.012)).lerp(KEY_REST, u); keys.rotation.set(-Math.PI / 2, 0, lerp(-0.4, -0.25, u));
};
const toothWorld = () => { keys.updateMatrixWorld(true); return keyParts.a.parent.localToWorld(TOOTH.clone()); };

// ---- camera helper: look at target, then turn so the target lands at (fx, fy) of the frame
const aim = (pos, target, fov, fx = 0.5, fy = 0.5, roll = 0) => {
  cam.position.copy(pos); cam.fov = fov; cam.up.set(0, 1, 0); cam.lookAt(target);
  const tv = Math.tan(fov * D2R / 2), th = tv * W / H; cam.rotateY(Math.atan((fx - 0.5) * 2 * th)); cam.rotateX(Math.atan((fy - 0.5) * 2 * tv)); if (roll) cam.rotateZ(roll * D2R);
  const d = pos.distanceTo(target); cam.near = Math.max(2e-7, d * 0.02); cam.far = 30; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return d;
};
const shadowAround = (c, size) => { sun.position.copy(c).addScaledVector(LIGHT, size * 8); sun.target.position.copy(c); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera; sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = size * 0.5; sc.far = size * 16; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = size * 0.002; };

// ---- shots
const SHOTS = [["A", 0, 3.6], ["B", 3.6, 6.6], ["C1", 6.6, 10.2], ["C2", 10.2, 13.6], ["D", 13.6, 20.4], ["E", 20.4, 27.4], ["F", 27.4, 33.6], ["G", 33.6, 42.01]];
const FINAL = { pos: V(-0.80, 1.20, -0.30), target: V(0.13, 0.08, -0.01), fov: 40 };
const frameAt = (t) => {
  const [name, a] = SHOTS.find(([, s, e]) => t >= s && t < e); const lt = t - a; const Hh = sizeAt(t); const out = { shot: name };
  keysAt(t); drop.visible = name === "F" || name === "G" || name === "E";
  if (name === "A" || name === "B") {
    const drp = sm(T_DROP - 0.22, T_DROP, t);
    seatPlace(Hh, { ...SEATED(), armL: { x: lerp(-0.55, -0.42, drp), z: lerp(0.75, 0.85, drp), ex: lerp(-0.3, -0.12, drp) }, head: { x: lerp(0.35, 0.5, sm(0.6, 1.2, t)) } });
    if (name === "A") {
      const tw = toothWorld(); const u = ease((t - 1.9) / 1.4);
      const p0 = V(0.96, 0.17, -0.50), t0 = V(0.59, 0.15, 0.04);
      const p1 = tw.clone().add(V(0.06, 0.035, -0.07)); const target = t0.clone().lerp(tw, u);
      aim(p0.clone().lerp(p1, u), target, lerp(42, 30, u), lerp(0.5, 0.6, u), lerp(0.5, 0.62, u));
      shadowAround(target, lerp(0.4, 0.06, u));
    } else { aim(V(1.62, 1.24, -1.22), V(0.26, 0.57, 0.10), 38, 0.5, 0.5); shadowAround(V(0.2, 0.25, 0.1), 0.7); }
  } else if (name === "C1") {
    const look = sm(7.0, 7.6, t), lean = sm(7.4, 8.4, t);
    seatPlace(Hh, { ...SEATED(), head: { x: 0.25 + 0.4 * look, y: 0.15 * look }, lean: 0.18 * lean, armL: { z: 0.3, x: -0.2 }, armR: { z: 0.3, x: -0.2 } });
    const fp = fig.group.position; const tw = toothWorld();
    aim(V(0.80, 0.60, -0.27), V(0.43, 0.47, 0.07), 52, 0.5, 0.5); shadowAround(V(0.3, 0.2, 0.05), 0.5);
  } else if (name === "C2") {
    const ext = ease((t - 11.0) / 0.8), join = ease((t - 12.0) / 0.3);
    // 10.2-10.9 slide off the edge onto straight arms; 11.0-11.8 the right foot reaches down (contact 11.8, held);
    // 12.0-12.3 the left foot joins; 12.6 / 13.0 the hands let go and come forward
    const slide = ease((t - 10.25) / 0.65), relL = ease((t - 12.6) / 0.45), relR = ease((t - 13.0) / 0.45);
    const arm = (rel) => ({ x: lerp(SUP_ARM.x, 0.05, rel), z: lerp(SUP_ARM.z, 0.4, rel), ex: lerp(0, 0.1, rel), e: 0.08 });
    const legR = { x: lerp(-0.55, 0.0, ext), k: lerp(0.9, 0.03, ext) }, legL = { x: lerp(-0.7, 0.0, join), k: lerp(1.1, 0.03, join) };
    const look = 1 - sm(12.4, 13.0, t);
    const sup = { armL: arm(relL), armR: arm(relR), legL, legR, head: { x: 0.42 * look } };
    place(Hh, 0, 0, 0, Math.PI, sup);
    const shift = t < 12.6 ? HAND_T.clone().sub(handAvg()) : FOOT_T.clone().sub(footWorld(1));
    const supPos = fig.group.position.clone().add(shift);
    if (slide < 1) {   // from the seated pose (C1's last frame) into the hold
      const seatedPose = { ...SEATED(), lean: 0.18, head: { x: 0.65, y: 0.15 }, armL: { z: 0.3, x: lerp(-0.2, SUP_ARM.x, slide) }, armR: { z: 0.3, x: lerp(-0.2, SUP_ARM.x, slide) } };
      seatPlace(Hh, seatedPose); const seatPos = fig.group.position.clone();
      const L = (a, b) => ({ x: lerp(a.x ?? 0, b.x ?? 0, slide), k: lerp(a.k ?? 0, b.k ?? 0, slide) });
      fig.set({ yaw: Math.PI, lean: lerp(0.18, 0, slide), head: { x: lerp(0.65, 0.42, slide) }, armL: { x: lerp(-0.2, SUP_ARM.x, slide), z: lerp(0.3, SUP_ARM.z, slide) }, armR: { x: lerp(-0.2, SUP_ARM.x, slide), z: lerp(0.3, SUP_ARM.z, slide) },
        legL: L(SEATED().legL, legL), legR: L(SEATED().legR, legR) });
      fig.group.position.copy(seatPos.lerp(supPos, slide));
    } else fig.group.position.copy(supPos);
    fig.group.updateMatrixWorld(true);
    out.contact = t >= 11.8;
    aim(V(CHAIR_X + 0.33, RUNG_TOP + 0.06, SEAT_FRONT - 0.06), V(CHAIR_X, RUNG_TOP + 0.075, SEAT_FRONT - 0.01), 36, 0.5, 0.5); shadowAround(V(CHAIR_X, 0.38, 0.06), 0.25);
  } else if (name === "D") {
    const x0 = 0.13, turn = sm(15.8, 16.4, t), headTurn = sm(15.5, 15.9, t), walk0 = 16.3;
    let x = x0, pose = { armL: { z: 0.42 }, armR: { z: 0.42 } };
    if (t > walk0) { const f = 2.0, ph = 2 * Math.PI * f * (t - walk0); pose = walkPose(ph, 0.4 * sm(walk0, walk0 + 0.3, t)); x = x0 - STEP(Hh, 0.4) * 2 * f * (t - walk0); }
    const yaw = lerp(Math.PI, Math.PI * 1.5, turn); pose.head = { y: 0.6 * (headTurn - turn) };
    // the seam: the grout gap is 4 mm wide, 1.2 mm down; the stride carries the figure over it
    place(Hh, x, 0, 0.052, yaw, pose); out.figX = x;
    const low = ease((t - 15.4) / 1.8);
    const p0 = V(0.125, 0.075, -0.17), t0 = V(0.115, 0.045, 0.04);
    const p1 = V(x - 0.006, 0.0145, 0.052 - 0.055), t1 = V(x - 0.004, 0.010, 0.052);
    aim(p0.clone().lerp(p1, low), t0.clone().lerp(t1, low), lerp(38, 34, low), 0.5, lerp(0.55, 0.5, low)); shadowAround(t0.clone().lerp(t1, low), lerp(0.2, 0.05, low));
  } else if (name === "E") {
    const x = 0.01125, z0 = 0.0065; let z = z0, pose = { armL: { z: 0.42 }, armR: { z: 0.42 }, head: { x: -0.3 * sm(22.2, 22.8, t) } };
    if (t > 25.6) { const f = 2.0, ph = 2 * Math.PI * f * (t - 25.6); pose = walkPose(ph, 0.36 * sm(25.6, 25.9, t)); z = z0 - STEP(Hh, 0.36) * 2 * f * (t - 25.6); pose.head = { x: -0.2 }; }
    place(Hh, x, 0, z, Math.PI, pose);
    const push = ease((t - 22.0) / 2.4), side = ease((t - 24.6) / 2.6);
    const p0 = V(0.055, 0.016, 0.03), t0 = V(0.009, 0.006, 0.0);
    const p1 = V(x + 0.0075, 0.0016, z0 + 0.0065), t1 = V(x - 0.001, 0.0032, z0 - 0.004);
    const p2 = V(x + 0.0012, 0.0021, z0 + 0.0085), t2 = V(x, 0.0026, -0.004);
    const pos = p0.clone().lerp(p1, push).lerp(p2, side), tgt = t0.clone().lerp(t1, push).lerp(t2, side);
    aim(pos, tgt, lerp(36, 44, push), 0.5, 0.5); shadowAround(tgt, lerp(0.05, 0.008, push));
  } else if (name === "F") {
    const x = 0.00125, zs = -0.0047; let z = zs, pose = { armL: { z: 0.42 }, armR: { z: 0.42 } };
    if (t > 28.6 && t < 30.6) { const f = 2.2, ph = 2 * Math.PI * f * (t - 28.6); pose = walkPose(ph, 0.36 * sm(28.6, 28.9, t) * (1 - sm(30.3, 30.6, t))); z = zs - STEP(Hh, 0.36) * 2 * f * (t - 28.6); }
    else if (t >= 30.6) { z = zs - STEP(Hh, 0.36) * 2 * 2.2 * 2.0; pose.head = { x: -0.25 * sm(30.6, 31.2, t) }; }
    place(Hh, x, BACK, z, Math.PI, pose);
    const tr = ease((t - 30.6) / 3.0);
    const p0 = V(0.00145, 0.0034, 0.0000), t0 = V(0.00125, 0.0019, -0.0055);
    const p1 = DROP.clone().add(V(0.0006, 0.0001, 0.0013)), t1 = DROP.clone().add(V(-0.00005, 0.0, 0));
    aim(p0.clone().lerp(p1, tr), t0.clone().lerp(t1, tr), lerp(40, 46, tr), 0.5, 0.5); shadowAround(t0.clone().lerp(t1, tr), lerp(0.006, 0.0018, tr));
    drop.visible = false; cubeCam.position.copy(DROP); if (!window.__NORENDER) cubeCam.update(renderer, scene); drop.visible = true;
  } else if (name === "G") {
    place(Hh, MICRO.x, BACK, MICRO.z - 0.00003, 0, { armL: { z: 0.42 }, armR: { z: 0.42 }, head: { x: -0.35 * sm(35.2, 35.8, t) } });
    const ridge = V(MICRO.x, BACK + FIB_R * 2, MICRO.z + 0.000075);
    const p0 = V(0.0019, 0.00148, -0.0058), t0 = V(0.00125, 0.00135, -0.0052);
    const p1 = V(MICRO.x + 0.00009, BACK + 0.00005, MICRO.z - 0.00014), t1 = V(MICRO.x, BACK + 0.00003, MICRO.z + 0.00002);
    const pin = ease((t - 35.0) / 1.6);
    let pos = p0.clone().lerp(p1, pin), tgt = t0.clone().lerp(t1, pin), fov = lerp(40, 46, pin);
    if (t > 37.0) { // the big pull back: distance grows in log space, the target walks out with it, the view turns to the final wide
      const u = ease((t - 37.0) / 3.6), d0 = p1.distanceTo(t1), d1 = FINAL.pos.distanceTo(FINAL.target), d = Math.exp(lerp(Math.log(d0), Math.log(d1), u));
      const g = (d - d0) / (d1 - d0); tgt = t1.clone().lerp(FINAL.target, g);
      const dir0 = p1.clone().sub(t1).normalize(), dir1 = FINAL.pos.clone().sub(FINAL.target).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(dir0, dir1), qi = new THREE.Quaternion().slerp(q, Math.min(1, u * 1.15));
      pos = tgt.clone().add(dir0.clone().applyQuaternion(qi).multiplyScalar(d)); fov = lerp(46, FINAL.fov, u);
      shadowAround(tgt, Math.max(0.0003, d * 0.9));
    } else shadowAround(tgt, lerp(0.0012, 0.0003, pin));
    aim(pos, tgt, fov, 0.5, 0.5); drop.visible = t < 37;
    if (drop.visible) { drop.visible = false; cubeCam.position.copy(DROP); if (!window.__NORENDER) cubeCam.update(renderer, scene); drop.visible = true; }
  }
  if (!window.__NORENDER) renderer.render(scene, cam);
  const proj = (v) => { const p = v.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H, p.z < 1 ? 1 : 0]; };
  const fpos = fig.group.position.clone(), s = fig.group.scale.x;
  out.figFoot = proj(fpos.clone().add(V(0, FOOT * s, 0))); out.figTop = proj(fpos.clone().add(V(0, 1.90 * s, 0))); out.figMid = proj(fpos.clone().add(V(0, 1.1 * s, 0)));
  out.coinL = proj(COIN.clone().add(V(-COIN_R, 0, 0))); out.coinR = proj(COIN.clone().add(V(COIN_R, 0, 0)));
  out.micro = proj(MICRO.clone().add(V(0, 0.00002, 0))); out.H = Hh; out.t = t;
  return out;
};
window.P = { frame: (i) => frameAt(i / FPS), at: (t) => frameAt(t) };
window.READY = true;
window.P.dbg = (t) => { frameAt(t); const b = new THREE.Box3().setFromObject(fig.group); return { hang: KEY_HANG, rest: KEY_REST, fig: fig.group.position, box: [b.min, b.max], cam: cam.position, rungTop: RUNG_TOP, tooth: toothWorld() }; };
window.__S = { scene, cam, fig, THREE, frameAt };
