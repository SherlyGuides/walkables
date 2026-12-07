// Sample 6: the hero is the product. A floor plan draws itself, the walls rise as you scroll,
// the camera walks in through the front door, and the view folds into a phone.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const root = document.querySelector('.scrolly');
const stage = root.querySelector('.stage');
const view = root.querySelector('.view');
const canvas = view.querySelector('canvas');
const bezel = root.querySelector('.bezel');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__scn = true;
const DEBUG = new URLSearchParams(location.search).has("debug");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const small = Math.min(innerWidth, innerHeight) < 700;
let dpr = Math.min(devicePixelRatio, small ? 2 : 1.5);
renderer.setPixelRatio(dpr);
renderer.shadowMap.autoUpdate = false;   // shadows only change while walls or furniture move

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;
renderer.toneMappingExposure = 0.92;
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);

// ---------- theme ----------
const C = { ink: new THREE.Color(), paper: new THREE.Color(), accent: new THREE.Color(), dark: false };
const cssv = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
const hex = (c) => '#' + c.getHexString();

// ---------- plan (metres; plan x right, plan y up = north). local = (x, h, -y) ----------
const P = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const H = 3, EXT = 0.3, INT = 0.15;
const ROOMS = [
  { n: 'Lobby', r: [0, 0, 7, 6], f: 'tile' },
  { n: 'Office', r: [7, 0, 12, 6], f: 'wood' },
  { n: 'Classroom 3', r: [12, 0, 24, 6], f: 'wood' },
  { n: 'Corridor', r: [0, 6, 24, 8.5], f: 'tile' },
  { n: 'Classroom 1', r: [0, 8.5, 9, 14], f: 'wood' },
  { n: 'Classroom 2', r: [9, 8.5, 18, 14], f: 'wood' },
  { n: 'Toilets', r: [18, 8.5, 24, 14], f: 'wet' },
];
const D = 'door', Wn = 'win';
// [x1, y1, x2, y2, thickness, [[centre along, width, kind]...]]
const WALLS = [
  [0, 0, 24, 0, EXT, [[1.6, 1.6, Wn], [3.5, 1.8, D], [5.6, 1.4, Wn], [9.5, 1.8, Wn], [14.5, 2.2, Wn], [18, 2.2, Wn], [21.5, 2.2, Wn]]],
  [24, 0, 24, 14, EXT, [[3, 2.2, Wn], [7.25, 1.2, Wn], [11.25, 1.0, Wn]]],
  [24, 14, 0, 14, EXT, [[3, 1.0, Wn], [8.2, 2.2, Wn], [12.8, 2.2, Wn], [17.2, 2.2, Wn], [21.8, 2.2, Wn]]],
  [0, 14, 0, 0, EXT, [[2.75, 2.2, Wn], [6.75, 1.2, Wn], [11, 1.8, Wn]]],
  [0, 8.5, 24, 8.5, INT, [[7.6, 1.0, D], [10.4, 1.0, D], [19.5, 1.0, D]]],
  [7, 6, 24, 6, INT, [[1.2, 1.0, D], [6.2, 1.0, D]]],
  [9, 8.5, 9, 14, INT, []],
  [18, 8.5, 18, 14, INT, []],
  [7, 0, 7, 6, INT, []],
  [12, 0, 12, 6, INT, []],
];

const B = new THREE.Group(); scene.add(B);
const plan = new THREE.Group(); B.add(plan);          // ink: lines, labels, dimensions
const shell = new THREE.Group(); B.add(shell);        // walls
const floors = new THREE.Group(); B.add(floors);
const furn = new THREE.Group(); B.add(furn);

// ---------- materials ----------
const wallMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.92 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xf3efe7, roughness: 0.6 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfd6e0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const inkLine = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, toneMapped: false });
const gridLine = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, toneMapped: false, depthWrite: false });

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const TEX = {
  wood: canvasTex(512, 512, (g, w, h) => {
    const rows = 8;
    for (let r = 0; r < rows; r++) for (let x = -rnd() * 300; x < w; x += 260 + rnd() * 120) {
      const l = 62 + rnd() * 12; g.fillStyle = `hsl(32 ${34 + rnd() * 10}% ${l}%)`; g.fillRect(x, r * h / rows, 400, h / rows);
      g.globalAlpha = 0.08; g.fillStyle = '#5a3a1e'; for (let k = 0; k < 6; k++) g.fillRect(x, r * h / rows + rnd() * h / rows, 400, 1.2); g.globalAlpha = 1;
      g.fillStyle = 'rgba(70,45,25,.35)'; g.fillRect(x, r * h / rows, 2, h / rows);
    }
    g.fillStyle = 'rgba(70,45,25,.3)'; for (let r = 0; r <= rows; r++) g.fillRect(0, r * h / rows - 1, w, 2);
  }, true),
  tile: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e4e0d8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `hsl(40 10% ${85 + rnd() * 4}%)`; g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62); }
  }, true),
  wet: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9d3d6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = `hsl(195 12% ${80 + rnd() * 5}%)`; g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); }
  }, true),
};
const TEXSCALE = { wood: 2.4, tile: 2.4, wet: 1.6 };

// ---------- walls ----------
const pieces = [];   // { obj, delay, dist, parts:[meshes shown only once raised] }
const winLines = [], arcs = [];
const box = (l, h, t, y0) => { const g = new THREE.BoxGeometry(l, h, t); g.translate(l / 2, y0 + h / 2, 0); return g; };
const ENTRANCE = new THREE.Vector2(3.5, 0);
WALLS.forEach(([x1, y1, x2, y2, t, ops], wi) => {
  const ext = t === EXT;
  const L0 = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L0, uy = (y2 - y1) / L0;
  const s0 = ext ? -t / 2 : 0, s1 = L0 + (ext ? t / 2 : 0);
  const cuts = ops.map(([c, w, k]) => [c - w / 2, c + w / 2, k]).sort((a, b) => a[0] - b[0]);
  const runs = []; let at = s0;
  for (const [a, b, k] of cuts) { if (a > at) runs.push([at, a, 'solid']); runs.push([a, b, k]); at = b; }
  if (at < s1) runs.push([at, s1, 'solid']);
  const theta = Math.atan2(uy, ux);   // local dir (ux, 0, -uy) -> rotation.y = atan2(uy, ux)
  runs.forEach(([a, b, k], ri) => {
    const len = b - a, o = new THREE.Group();
    const sx = x1 + ux * a, sy = y1 + uy * a;
    o.position.copy(P(sx, sy)); o.rotation.y = theta;
    const parts = [];
    if (k === 'solid') {
      const m = new THREE.Mesh(box(len, H, t, 0), wallMat); m.castShadow = m.receiveShadow = true; o.add(m);
    } else {
      const lint = new THREE.Mesh(box(len, H - 2.1, t, 2.1), wallMat); lint.castShadow = true; o.add(lint); parts.push(lint);
      if (k === Wn) {
        const sill = new THREE.Mesh(box(len, 0.9, t, 0), wallMat); sill.castShadow = sill.receiveShadow = true;
        const ledge = new THREE.Mesh(box(len, 0.04, t + 0.08, 0.9), trimMat);
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.2), glassMat); gl.position.set(len / 2, 1.5, 0);
        const fr = new THREE.Mesh(box(0.05, 1.2, 0.07, 0.9), trimMat); fr.position.x = len / 2 - 0.025;
        o.add(sill, ledge, gl, fr); parts.push(sill, ledge, gl, fr);
        // plan symbol: three thin lines across the opening
        const pts = [];
        for (const off of [-t / 2, 0, t / 2]) pts.push(new THREE.Vector3(0, 0.03, off), new THREE.Vector3(len, 0.03, off));
        const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), inkLine); ls.position.copy(o.position); ls.rotation.y = theta; plan.add(ls); winLines.push(ls);
      } else {
        // plan symbol: door leaf and swing
        const r = Math.min(len, 1.0), pts = [];
        for (let i = 0; i <= 24; i++) { const q = (i / 24) * Math.PI / 2; pts.push(new THREE.Vector3(Math.cos(q) * r, 0.03, -Math.sin(q) * r - t / 2)); }
        const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), inkLine);
        const leaf = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.03, -t / 2), new THREE.Vector3(0, 0.03, -t / 2 - r)]), inkLine);
        const g = new THREE.Group(); g.add(arc, leaf); g.position.copy(o.position); g.rotation.y = theta; plan.add(g); arcs.push(g);
      }
    }
    const mid = new THREE.Vector2(sx + ux * len / 2, sy + uy * len / 2);
    shell.add(o); pieces.push({ obj: o, parts, order: wi * 0.6 + ri * 0.04, dist: mid.distanceTo(ENTRANCE) });
  });
});
{ const maxO = Math.max(...pieces.map((p) => p.order)), maxD = Math.max(...pieces.map((p) => p.dist));
  pieces.forEach((p) => { p.delay = p.order / maxO; p.dist /= maxD; }); }

// ---------- floors, apron, ground ----------
const floorMats = [];
ROOMS.forEach(({ r: [x0, y0, x1, y1], f }) => {
  const w = x1 - x0, d = y1 - y0, tex = TEX[f].clone(); tex.needsUpdate = true;
  tex.repeat.set(w / TEXSCALE[f], d / TEXSCALE[f]);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: f === 'wood' ? 0.55 : 0.35, transparent: true, opacity: 0 });
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.copy(P(x0 + w / 2, y0 + d / 2, 0.01)); mesh.receiveShadow = true;
  floors.add(mesh); floorMats.push(m);
});
const apronMat = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.9, transparent: true, opacity: 0 });
{ const g = new THREE.PlaneGeometry(3.4, 7); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, apronMat); m.position.copy(P(3.5, -3.5, -0.03)); m.receiveShadow = true; floors.add(m); floorMats.push(apronMat); }
const shadowMat = new THREE.ShadowMaterial({ opacity: 0 });
{ const g = new THREE.PlaneGeometry(120, 120); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, shadowMat); m.position.copy(P(12, 7, -0.05)); m.receiveShadow = true; scene.add(m); }

// ceiling for the walk (casts no shadow so the sun still reaches in), and a ground and sky once we are at eye height
const ceilMat = new THREE.MeshStandardMaterial({ color: 0xefece6, roughness: 0.95, side: THREE.DoubleSide });
const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(24.3, 14.3).rotateX(Math.PI / 2), ceilMat);
ceiling.position.copy(P(12, 7, H - 0.01)); ceiling.visible = false; B.add(ceiling);
const groundMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b4, roughness: 1, transparent: true, opacity: 0 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), groundMat);
ground.position.copy(P(12, 7, -0.06)); ground.receiveShadow = true; B.add(ground);
const SKY = new THREE.Color(0xdde3e6);

// grid
{ const pts = []; for (let x = -12; x <= 36; x += 1) pts.push(P(x, -10, -0.04), P(x, 24, -0.04)); for (let y = -10; y <= 24; y += 1) pts.push(P(-12, y, -0.04), P(36, y, -0.04));
  plan.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), gridLine)); }

// ---------- labels and dimensions ----------
const labels = [];
function makeLabel(lines, widthM, pos, sizes = [44, 30]) {
  const W = 512, Hh = 64 + 48 * (lines.length - 1);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, widthM * Hh / W), mat);
  mesh.position.copy(pos); mesh.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
  const lab = { mesh, draw() {
    mat.map?.dispose();
    mat.map = canvasTex(W, Hh, (g) => {
      g.fillStyle = hex(C.ink); g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((s, i) => { g.font = `${i ? 400 : 600} ${sizes[i]}px "Geist Mono", ui-monospace, Menlo, monospace`; g.globalAlpha = i ? 0.6 : 1; g.fillText(s, W / 2, 34 + i * 48); });
    });
    mat.needsUpdate = true;
  } };
  plan.add(mesh); labels.push(lab); return lab;
}
ROOMS.forEach(({ n, r: [x0, y0, x1, y1] }) => {
  const w = x1 - x0, d = y1 - y0;
  makeLabel([n.toUpperCase(), (w * d).toFixed(1) + ' m²'], Math.min(w * 0.72, 3.6), P(x0 + w / 2, y0 + d / 2, 0.03));
});
{ const pts = [], tick = (a, b) => pts.push(a, b);
  const sx = [0, 7, 12, 24], wy = [0, 6, 8.5, 14];
  tick(P(0, -1.6, 0.03), P(24, -1.6, 0.03)); sx.forEach((x) => tick(P(x - 0.2, -1.4, 0.03), P(x + 0.2, -1.8, 0.03)));
  tick(P(-1.6, 0, 0.03), P(-1.6, 14, 0.03)); wy.forEach((y) => tick(P(-1.4, y - 0.2, 0.03), P(-1.8, y + 0.2, 0.03)));
  plan.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), inkLine));
  for (let i = 0; i < 3; i++) makeLabel([(sx[i + 1] - sx[i]).toFixed(2)], 1.6, P((sx[i] + sx[i + 1]) / 2, -2.25, 0.03), [40]);
  for (let i = 0; i < 3; i++) makeLabel([(wy[i + 1] - wy[i]).toFixed(2)], 1.6, P(-2.5, (wy[i] + wy[i + 1]) / 2, 0.03), [40]);
}

// ---------- furniture ----------
const risers = [];   // { obj, delay }
function inst(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = m.receiveShadow = true;
  const o = new THREE.Object3D();
  list.forEach(([x, y, rot = 0, sy = 1], i) => { o.position.copy(P(x, y)); o.rotation.set(0, rot, 0); o.scale.set(1, sy, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  furn.add(m); return m;
}
const birch = new THREE.MeshStandardMaterial({ color: 0xd8c3a0, roughness: 0.6 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8c8f93, roughness: 0.45, metalness: 0.4 });
const seatMat = new THREE.MeshStandardMaterial({ color: 0x3d8a78, roughness: 0.7 });
const sofaMat = new THREE.MeshStandardMaterial({ color: 0x6f7c86, roughness: 0.9 });
const white = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.4 });
const leaf = new THREE.MeshStandardMaterial({ color: 0x4f7a3f, roughness: 0.8 });
const desks = [], chairs = [];
for (const [x0, y0, x1, y1] of [[0, 8.5, 9, 14], [9, 8.5, 18, 14], [12, 0, 24, 6]])
  for (let x = x0 + 2.2; x <= x1 - 1.8; x += 1.6) for (let y = y0 + 1.2; y <= y1 - 1.1; y += 1.6) { desks.push([x, y]); chairs.push([x - 0.55, y]); }
const g = (w, h, d, y) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(0, y + h / 2, 0); return b; };
const merge = (...gs) => { const pos = [], nor = [], idx = []; let off = 0;
  for (const b of gs) { const nb = b.toNonIndexed(); pos.push(...nb.attributes.position.array); nor.push(...nb.attributes.normal.array); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return r; };
const deskTop = inst(g(0.6, 0.04, 1.2, 0.72), birch, desks);
const deskLegs = inst(merge(g(0.5, 0.72, 0.04, 0).translate(0, 0, 0.56), g(0.5, 0.72, 0.04, 0).translate(0, 0, -0.56), g(0.04, 0.3, 1.1, 0.42).translate(0.2, 0, 0)), steel, desks);
const chairSeat = inst(merge(g(0.42, 0.04, 0.42, 0.45), g(0.03, 0.42, 0.42, 0.49).translate(-0.2, 0, 0)), seatMat, chairs);
const chairLeg = inst(merge(g(0.36, 0.45, 0.03, 0).translate(0, 0, 0.18), g(0.36, 0.45, 0.03, 0).translate(0, 0, -0.18)), steel, chairs);
// teacher desks, whiteboards, lobby, office, toilets
const solo = (geo, mat, x, y, rot = 0) => { const m = new THREE.Mesh(geo, mat); m.position.copy(P(x, y)); m.rotation.y = rot; m.castShadow = m.receiveShadow = true; furn.add(m); return m; };
for (const [x, y0, y1] of [[8.92, 8.5, 14], [17.92, 8.5, 14], [23.85, 0, 6]]) {
  const wb = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(3.2, y1 - y0 - 1.2), 1.1), white); wb.position.copy(P(x, (y0 + y1) / 2 + 0.2, 1.55)); wb.rotation.y = -Math.PI / 2; furn.add(wb);
  solo(g(0.8, 0.76, 1.6, 0), birch, x - 1.3, (y0 + y1) / 2 - 1.2);
}
solo(merge(g(0.7, 1.05, 2.4, 0), g(0.9, 0.04, 2.6, 1.05)), white, 5.6, 3.4);                 // reception counter
solo(merge(g(0.9, 0.42, 2.2, 0), g(0.2, 0.42, 2.2, 0.42).translate(-0.35, 0, 0)), sofaMat, 0.75, 3.4); // sofa
for (const [x, y] of [[0.6, 5.4], [6.4, 0.6], [6.4, 5.4]]) { solo(new THREE.CylinderGeometry(0.22, 0.18, 0.45, 16).translate(0, 0.225, 0), white, x, y); solo(new THREE.SphereGeometry(0.42, 16, 12).translate(0, 0.9, 0), leaf, x, y); }
solo(g(0.8, 0.74, 1.6, 0), birch, 9.5, 2.2); solo(g(0.4, 2.0, 2.4, 0), birch, 11.65, 3.6);  // office
for (const x of [19.3, 20.3, 21.3, 22.3]) solo(g(0.04, 2.0, 1.5, 0.12), white, x, 13.2);
solo(g(0.55, 0.85, 3.2, 0), white, 23.5, 10.6);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xfffaf2, 0x9a9282, 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 2.2); sun.castShadow = true;
sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

// ---------- layout ----------
let W = 1, Hs = 1, portrait = false, L = null, lastW = 0, lastH = 0;
// phones held upright: words stay in a strip at the bottom, the scene plays alone above it
const pinMQ = matchMedia('(max-width:760px) and (orientation:portrait)');
const heroEl = document.querySelector('.s-hero'), heroWrap = heroEl.querySelector('.wrap'), caps = [...root.querySelectorAll('.cap')];
let pinned = false, heroPinned = false, capH = 0, headH = 0;
function pin() {
  root.classList.remove('pinned', 'heropin');
  pinned = pinMQ.matches; heroPinned = false; capH = 0;
  headH = document.querySelector('header')?.offsetHeight ?? 64;
  if (!pinned) { [heroWrap, ...caps.map((c) => c.firstElementChild)].forEach((e) => { e.style.opacity = ''; e.classList.remove('off'); }); return; }
  const pad = parseFloat(getComputedStyle(heroEl).paddingBottom) || 22, hh = heroWrap.offsetHeight;
  root.style.setProperty('--capH', 'auto');
  root.classList.add('pinned');
  capH = Math.ceil(Math.max(...caps.map((c) => c.firstElementChild.offsetHeight)));
  root.style.setProperty('--capH', capH + 'px');
  heroPinned = hh + pad + headH + 6 <= Hs;
  root.style.setProperty('--heroTop', Hs - hh - pad + 'px');
  root.classList.toggle('heropin', heroPinned);
}
// words swap in place, tied to the scroll itself
function fades() {
  if (!pinned) return;
  const set = (e, o) => { o = Math.min(1, Math.max(0, o)); if (e._o === o && e.style.opacity !== '') return; e._o = o; e.style.opacity = o; e.classList.toggle('off', o < 0.4); };
  set(heroWrap, heroPinned ? 1 + root.getBoundingClientRect().top / (0.22 * Hs) : 1);
  caps.forEach((c, i) => {
    const b = c.getBoundingClientRect();
    set(c.firstElementChild, Math.min((Hs - capH - b.top) / (0.08 * Hs), i < caps.length - 1 ? (b.bottom - Hs) / (0.1 * Hs) : 1));
  });
}
let pathPos, pathTgt, fovs, keys, pathIndex, aerial;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function layout(force) {
  // phone toolbars resize the window as they slide; only re-fit for real changes
  const nw = stage.clientWidth, nh = stage.clientHeight;
  if (!force && nw === lastW && Math.abs(nh - lastH) < 120 && L) { W = nw; Hs = nh; renderer.setSize(W, Hs, false); camera.aspect = W / Hs; dirty = true; return; }
  lastW = nw; lastH = nh;
  // let the scene run under the see-through top bar instead of starting below it
  const head = document.querySelector('body > header, header.site-head, header');
  if (head && getComputedStyle(head).position === 'sticky') root.style.marginTop = -head.offsetHeight + 'px';
  W = nw; Hs = nh; portrait = W / Hs < 0.9;
  pin();
  renderer.setSize(W, Hs, false);
  camera.aspect = W / Hs;
  B.rotation.y = 0;   // never spin the plan: the camera only tilts up from the south, the side with the door
  B.position.set(0, 0, 0); B.updateMatrixWorld(true);
  labels.forEach((l) => (l.mesh.rotation.y = -B.rotation.y));
  const c = B.localToWorld(P(12, 7)); B.position.sub(c); B.updateMatrixWorld(true);
  // where the plan sits on the first screen, and the share of the screen it may fill
  // fit the plan into the space the hero text leaves free: beside it if there is room, else under it
  const hero = document.querySelector('.s-hero'), hr = hero.getBoundingClientRect(), tr = hero.querySelector('.top').getBoundingClientRect();
  const x0 = tr.right - hr.left + 40, x1 = W - 32;
  const side = !portrait && (x1 - x0) / W >= 0.36;
  hero.classList.toggle('stacked', !side);
  if (side) L = { cx: (x0 + x1) / 2 / W, cy: 0.52, aw: (x1 - x0) / W, ah: 0.78, lx: 0.63, ly: 0.5 };
  else {
    // phones: the plan gets the open space between the top bar and the words, in full ink
    const hb = document.querySelector('header')?.getBoundingClientRect().bottom ?? 64;
    const y0 = Math.max(0, hb) + 6, y1 = (heroPinned ? parseFloat(root.style.getPropertyValue('--heroTop')) : tr.top - hr.top) - 14;
    if ((y1 - y0) / Hs > 0.2) L = { cx: 0.5, cy: (y0 + y1) / 2 / Hs, aw: 0.97, ah: (y1 - y0) / Hs, lx: 0.5, ly: portrait ? 0.38 : 0.5 };
    else L = { cx: 0.5, cy: 0.56, aw: 0.92, ah: 0.78, lx: 0.5, ly: portrait ? 0.38 : 0.5, dim: 0.22 };   // no room: a faint blueprint behind the words
    if (pinned) L.ly = (headH + Hs - capH) / 2 / Hs;
  }
  const pw = 24 + (portrait ? 3.5 : 6), ph = 14 + (portrait ? 4 : 6), fovA = portrait ? 56 : 38, tan = Math.tan(THREE.MathUtils.degToRad(fovA) / 2);   // tall screens need a wider lens to keep the whole plan in view
  const hTop = Math.max(pw / (L.aw * 2 * tan * camera.aspect), ph / (L.ah * 2 * tan));
  const w = (x, y, h) => B.localToWorld(P(x, y, h));
  const up = [12, 6.99, hTop];   // a hair south of overhead, so 'up' on screen is north from the first frame
  keys = [
    { p: 0.00, pos: w(...up), tgt: w(12, 7, 0), fov: fovA },
    { p: 0.13, pos: w(...up), tgt: w(12, 7, 0), fov: fovA },
    { p: 0.34, pos: w(12, portrait ? -29 : -13, portrait ? 36 : 21), tgt: w(12, 7, 0), fov: fovA },
    { p: 0.47, pos: w(5, -15, 8), tgt: w(6.5, 5, 0.4), fov: portrait ? 58 : 44 },
    { p: 0.555, pos: w(3.5, -8, 2.3), tgt: w(3.5, 4, 1.45), fov: portrait ? 72 : 54 },
    { p: 0.615, pos: w(3.5, -1.2, 1.6), tgt: w(3.7, 6, 1.5), fov: portrait ? 76 : 58 },
    { p: 0.665, pos: w(3.8, 3.8, 1.6), tgt: w(6.5, 8, 1.5), fov: portrait ? 76 : 58 },
    { p: 0.715, pos: w(6.3, 7.2, 1.6), tgt: w(12, 7.6, 1.5), fov: portrait ? 76 : 58 },
    { p: 0.775, pos: w(10.4, 7.3, 1.6), tgt: w(10.9, 12, 1.35), fov: portrait ? 76 : 58 },
    { p: 0.88, pos: w(10.4, 9.3, 1.6), tgt: w(14.5, 12.0, 1.05), fov: portrait ? 78 : 60 },
    { p: 1.00, pos: w(10.4, 10.4, 1.55), tgt: w(16.5, 12.4, 1.2), fov: portrait ? 78 : 60 },
  ];
  // p -> curve index with a monotone cubic: no stop at each key, no speed jumps between them
  const xs = keys.map((k) => k.p), n = xs.length, dd = [], m = [];
  for (let i = 0; i < n - 1; i++) dd[i] = 1 / (xs[i + 1] - xs[i] || 1e-6);
  m[0] = 0; m[n - 1] = dd[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = (dd[i - 1] + dd[i]) / 2;
  for (let i = 0; i < n - 1; i++) { const a = m[i] / dd[i], b = m[i + 1] / dd[i], h = a * a + b * b; if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * dd[i]; m[i + 1] = t * b * dd[i]; } }
  pathIndex = (x) => {
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = Math.min(1, Math.max(0, (x - xs[i]) / h)), t2 = t * t, t3 = t2 * t;
    return i * (2 * t3 - 3 * t2 + 1) + h * m[i] * (t3 - 2 * t2 + t) + (i + 1) * (-2 * t3 + 3 * t2) + h * m[i + 1] * (t3 - t2);
  };
  // the first tilt is a pure orbit about the plan's centre from due south: no spline overshoot, so no spin
  const ac = w(12, 7, 0), rel = keys[2].pos.clone().sub(ac);
  aerial = { c: ac, dTop: hTop, d2: rel.length(), el2: Math.asin(rel.y / rel.length()) };
  pathPos = new THREE.CatmullRomCurve3(keys.slice(2).map((k) => k.pos), false, 'centripetal');
  pathTgt = new THREE.CatmullRomCurve3(keys.slice(2).map((k) => k.tgt), false, 'centripetal');
  sun.position.copy(w(-6, -10, 26)); sun.target.position.copy(w(12, 7, 0));
  renderer.shadowMap.needsUpdate = true; dirty = true;
}

function themeRead() {
  C.ink.set(cssv('--fg', '#1B1A16')); C.paper.set(cssv('--bg', '#F3F1EC')); C.accent.set(cssv('--accent', '#2F5E4E'));
  C.dark = C.paper.getHSL({}).l < 0.4;
  inkLine.color.copy(C.ink); gridLine.color.copy(C.ink);
  labels.forEach((l) => l.draw());
  seatMat.color.copy(C.accent).lerp(new THREE.Color(0x3d8a78), C.dark ? 0.5 : 0.2);
  shadowMat.color.set(C.dark ? 0x000000 : 0x2a2418);
  dirty = true;
}

// ---------- frame ----------
let dirty = true, p = 0, pt = 0, last = 0, shadowKey = '', t0 = performance.now(), introDone = reduce;
let slow = 0, ema = 16;
const WALLCOL = new THREE.Color(0xe9e3d8), BLACK = new THREE.Color(0), tmpC = new THREE.Color();

function progress() {
  const r = root.getBoundingClientRect();
  return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - Hs)));
}

function update(now) {
  const draw = introDone ? 1 : Math.min(1, (now - t0) / 2400);
  if (draw >= 1) introDone = true;
  const dd = 1 - Math.pow(1 - draw, 3);

  // plan ink
  const dim = lerp(L.dim ?? 1, 1, sm(0.04, 0.16, p));
  const planA = sm(0.55, 1, dd) * (1 - sm(0.26, 0.40, p)) * dim;
  inkLine.opacity = planA * 0.9; gridLine.opacity = sm(0, 0.5, dd) * (1 - sm(0.2, 0.4, p)) * (C.dark ? 0.09 : 0.07);
  labels.forEach((l) => { l.mesh.material.opacity = planA; l.mesh.visible = planA > 0.01; });
  plan.visible = planA > 0.005 || gridLine.opacity > 0.002;

  // walls: drawn on load, raised by scroll
  const E = sm(0.27, 0.50, p), wm = sm(0.27, 0.42, p);
  wallMat.color.copy(BLACK).lerp(WALLCOL, wm);
  wallMat.emissive.copy(C.ink).lerp(C.paper, 1 - dim).multiplyScalar(1 - wm);
  for (const pc of pieces) {
    const dx = Math.min(1, Math.max(0, (dd * 1.6 - pc.delay * 0.6) / 1.0));
    const e = sm(0, 1, E * 1.5 - pc.dist * 0.5);
    pc.obj.scale.set(Math.max(0.0001, dx), Math.max(0.012, e), 1);
    pc.obj.visible = dx > 0.001;
    for (const m of pc.parts) m.visible = e > 0.03;
  }
  // floors and the site
  const fa = sm(0.30, 0.46, p);
  floorMats.forEach((m) => (m.opacity = fa));   // stays in the transparent pass: no shader swap mid-scroll
  floors.visible = fa > 0.001;
  shadowMat.opacity = sm(0.3, 0.45, p) * (C.dark ? 0.5 : 0.22);
  // furniture rises out of the floor
  const fu = sm(0.42, 0.58, p);
  furn.scale.y = Math.max(0.0001, fu); furn.visible = fu > 0.001;

  // eye height: sky, ground and ceiling come in
  const wk = sm(0.50, 0.58, p);
  renderer.setClearColor(SKY, wk);
  groundMat.opacity = wk; ground.visible = wk > 0.001;

  // camera along the path
  const fi = Math.min(keys.length - 1, Math.max(0, pathIndex(p)));
  const i = Math.min(keys.length - 2, Math.floor(fi)), u = fi - i;
  if (fi < 2) {
    const t = Math.max(0, fi - 1), el = lerp(Math.PI / 2 - 0.0005, aerial.el2, t), d = lerp(aerial.dTop, aerial.d2, t);
    camera.position.set(aerial.c.x, aerial.c.y + Math.sin(el) * d, aerial.c.z + Math.cos(el) * d);
    camera.lookAt(aerial.c);
  } else {
    const s = (fi - 2) / (keys.length - 3);
    camera.position.copy(pathPos.getPoint(s));
    camera.lookAt(pathTgt.getPoint(s));
  }
  camera.fov = lerp(keys[i].fov, keys[i + 1].fov, sm(0, 1, u));
  const sk = Math.round(E * 400) + '|' + Math.round(fu * 400) + '|' + Math.round(dd * 50);
  if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
  ceiling.visible = camera.position.y < H - 0.3 && wk > 0.5;

  // where on screen the scene centre sits, then the fold into a phone
  const k = sm(0.70, 0.86, p), lv = pinned ? sm(0.03, 0.16, p) : sm(0.08, 0.3, p);
  const ph = pinned ? { cx: 0.5, cy: L.ly } : portrait ? { cx: 0.5, cy: 0.36 } : { cx: 0.66, cy: 0.5 };
  const cx = lerp(lerp(L.cx, L.lx, lv), ph.cx, k), cy = lerp(lerp(L.cy, L.ly, lv), ph.cy, k);
  camera.setViewOffset(W, Hs, -(cx - 0.5) * W, -(cy - 0.5) * Hs, W, Hs);
  camera.updateProjectionMatrix();

  let pw = Math.min(330, W * (portrait ? 0.6 : 0.3)), phh = Math.min(Hs * (portrait ? 0.5 : 0.8), pw * 2.06);
  if (pinned) { phh = Math.min(Hs - capH - headH - 36, pw * 2.06); pw = Math.min(pw, phh / 1.6); }
  const rect = { l: cx * W - pw / 2, t: cy * Hs - phh / 2, r: W - (cx * W + pw / 2), b: Hs - (cy * Hs + phh / 2) };
  if (pinned) {
    // the picture stops above the words, then the same edge folds into the phone with its frame around it
    const b = lerp(capH * sm(0.02, 0.1, p), rect.b, k), t = rect.t * k, l = rect.l * k, e = rect.r * k, z = Math.min(1, pw / 225);   // small phones get a scaled-down phone
    view.style.clipPath = `inset(${t}px ${e}px ${b}px ${l}px round ${44 * z * k}px)`;
    bezel.style.cssText = `--z:${z};border-radius:${44 * z * k + 10}px;left:${l - 10}px;top:${t - 10}px;width:${W - l - e + 20}px;height:${Hs - t - b + 20}px;opacity:${sm(0.6, 1, k)}`;
  } else {
    if (k > 0) {
      view.style.clipPath = `inset(${rect.t * k}px ${rect.r * k}px ${rect.b * k}px ${rect.l * k}px round ${44 * k}px)`;
    } else view.style.clipPath = '';
    bezel.style.cssText = `left:${rect.l - 10}px;top:${rect.t - 10}px;width:${pw + 20}px;height:${phh + 20}px;opacity:${sm(0.6, 1, k)}`;
  }
  bezel.classList.toggle('on', k > 0.97);
}

let raf = 0, visible = true;
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
  if (!visible) return;
  // the scene glides after the scroll position instead of jumping with each wheel step
  pt = progress();
  fades();
  if (pt !== p) {
    p += (pt - p) * (reduce ? 1 : 1 - Math.exp(-dt * 5));
    if (Math.abs(pt - p) < 0.00003) p = pt;
    dirty = true;
  }
  if (!introDone) dirty = true;
  if (!dirty) { slow = 0; return; }
  dirty = false;
  update(now);
  renderer.render(scene, camera);
  // keep the frame rate: step resolution down on slow devices
  if (dt > 0) { ema += (dt * 1000 - ema) * 0.1; slow = ema > 24 ? slow + 1 : 0; }
  if (slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); renderer.setSize(W, Hs, false); slow = 0; ema = 16; }
}

new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }).observe(root);
addEventListener('resize', () => { if (stage.clientWidth !== lastW || stage.clientHeight !== lastH) layout(true); });   // not for a phone's sliding toolbar
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeRead);
new MutationObserver(themeRead).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

layout(); themeRead();
// compile every shader up front so nothing stalls the first time it appears mid-scroll
{ const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  renderer.compile(scene, camera); hidden.forEach((o) => (o.visible = false)); }
p = pt = progress();
document.fonts?.ready.then(() => { labels.forEach((l) => l.draw()); layout(true); });
setTimeout(() => layout(true), 900);   // after the hero text has settled into place
root.classList.add('live');
if (DEBUG) window.__dbg = { camera, get p() { return p; }, B };
t0 = performance.now();
raf = requestAnimationFrame(frame);
