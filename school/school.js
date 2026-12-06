// The school as a 5-storey building in a semi-urban street. Every floor is the architect's 1st-floor model;
// the outside shell (only the faces you can see from outside) is stacked five times. Tap a floor to walk it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
const H = 3.35, PLINTH = 0.45, STOREY = 3.1;
const FLOORS = ['Ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor'];
const WALK_URL = (i) => `../1st-floor/?floor=${i}`;
let seed = 7; const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: !small, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const HORIZON = new THREE.Color('#e6e3da');
scene.fog = new THREE.FogExp2(HORIZON, 0.0013);   // haze that thickens with distance, so the land runs out of sight rather than ending
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.3, 7000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = 1.53; controls.minDistance = 4; controls.maxDistance = 320;
controls.target.set(0, 8, 0);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;

scene.add(new THREE.HemisphereLight('#dfe9f2', '#8f7f66', 1.15));
const sun = new THREE.DirectionalLight('#fff1dc', 2.7);
sun.position.set(-70, 95, 55); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 300 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;

// ---------- small canvas textures ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
const noise = (g, w, h, base, spread, n = 9000, size = 2) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (rnd() - 0.5) * spread; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(rnd() * w, rnd() * h, size, size); }
};
// sky
const sky = new THREE.Mesh();
{
  const t = canvasTex(4, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#84abd6'); gr.addColorStop(0.36, '#bfd4e6'); gr.addColorStop(0.5, '#e6e3da'); gr.addColorStop(1, '#e6e3da'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  sky.geometry = new THREE.SphereGeometry(5000, 32, 16);
  sky.material = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false });
  sky.renderOrder = -10; scene.add(sky);       // drawn first, behind everything, and kept centred on the camera
}
// ground: dusty earth outside, pavers inside the compound
// ground textures are CC0 scans from ambientCG (Grass004, Ground037, Ground048, LeafSet022/024), built by School-Floor-View/scripts/make_tex.py
const TL = new THREE.TextureLoader();
function tex(file, repeat) { const t = TL.load(`tex/${file}`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (repeat) t.repeat.set(repeat, repeat); return t; }
// far land: a painted patchwork of fields (4 km a tile) out to the horizon, under the detailed land near the school
{
  const far = canvasTex(1024, 1024, (g, w, h) => {
    const cols = ['#8fae5f', '#9cb86a', '#86a656', '#cdbf73', '#c4b46a', '#9b7f6a', '#a68a72', '#b8ae8a', '#6f9450'];
    g.fillStyle = '#b3aa86'; g.fillRect(0, 0, w, h);
    for (let by = 0; by < h; by += 18) for (let bx = 0; bx < w; bx += 18) {
      const alongX = rnd() < 0.5; let a = 0;
      while (a < 18) { const sz = Math.min(18 - a, 3 + Math.floor(rnd() * 6)); g.fillStyle = pick(cols); alongX ? g.fillRect(bx + a, by, sz - 0.4, 17.6) : g.fillRect(bx, by + a, 17.6, sz - 0.4); a += sz; }
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? '#4d6b3a' : '#5a7a44'; const r = 1 + rnd() * 2.2, x = rnd() * w, y = rnd() * h; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 6, r, 0, 6.3); g.fill(); } }
  }, 3);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ map: far, roughness: 1 }));
  fg.rotation.x = -Math.PI / 2; fg.position.y = -0.25; fg.receiveShadow = true; scene.add(fg);
}
// near land: dusty ground that fades out into the far patchwork
const fade = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.72, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const ground = new THREE.Mesh(new THREE.CircleGeometry(760, 96), new THREE.MeshStandardMaterial({ map: tex('dry.jpg', 175), alphaMap: fade, transparent: true, depthWrite: false, color: '#e8e0cc', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// ---------- layout of the street (metres; building centred on the origin, long side along z) ----------
const PLOT = { x0: -26, x1: 31, z0: -37, z1: 37 };
const ROAD = { x0: -38, x1: -28.5 };                 // main road on the west, where the lobby and stairs face
const CROSS = { z0: 52, z1: 59 };                    // side street to the north

function plane(w, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; }
function box(w, h, d, mat, x, y, z, cast = true) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; }

// roads
const asphalt = canvasTex(256, 256, (g, w, h) => noise(g, w, h, '#55575a', 0.12, 9000, 1.5), 1);
asphalt.repeat.set(2, 1030);
const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 });
plane(ROAD.x1 - ROAD.x0, 12000, roadMat, (ROAD.x0 + ROAD.x1) / 2, 0.03, 0);
const crossTex = asphalt.clone(); crossTex.repeat.set(1030, 2); crossTex.needsUpdate = true;
plane(12000, CROSS.z1 - CROSS.z0, new THREE.MeshStandardMaterial({ map: crossTex, roughness: 0.95 }), 0, 0.035, (CROSS.z0 + CROSS.z1) / 2);
{ // centre dashes
  const dash = new THREE.MeshBasicMaterial({ color: '#e9e4d6' }); const geos = [];
  for (let z = -2500; z < 2500; z += 9) { if (z > CROSS.z0 - 4 && z < CROSS.z1 + 4) continue; const g = new THREE.PlaneGeometry(0.15, 3); g.rotateX(-Math.PI / 2); g.translate((ROAD.x0 + ROAD.x1) / 2, 0.045, z); geos.push(g); }
  scene.add(new THREE.Mesh(mergeGeometries(geos), dash));
}
// footpaths (raised kerbs)
const paver = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#b9b4aa', 0.1, 3000, 2); g.strokeStyle = 'rgba(60,55,50,.25)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, 1);
paver.repeat.set(1, 1715);
const pathMat = new THREE.MeshStandardMaterial({ map: paver, roughness: 0.9 });
box(2.4, 0.15, 12000, pathMat, ROAD.x1 + 1.2, 0, 0, false);
box(2.4, 0.15, 12000, pathMat, ROAD.x0 - 1.2, 0, 0, false);

// ---------- the school compound ----------
const courtTex = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#c9bfae', 0.08, 2500, 2); g.strokeStyle = 'rgba(90,80,70,.22)'; g.lineWidth = 1.5; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 16); g.lineTo(w, i * 16); g.stroke(); } }, 1);
courtTex.repeat.set(14, 18);
plane(PLOT.x1 - PLOT.x0, PLOT.z1 - PLOT.z0, new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.92 }), (PLOT.x0 + PLOT.x1) / 2, 0.05, 0);
const grass = new THREE.MeshStandardMaterial({ map: tex('grass.jpg', 4), roughness: 1 });
plane(5, 26, grass, -21, 0.07, -22);                         // lawn strips along the front
plane(5, 26, grass, -21, 0.07, 22);
// play area on the east side
plane(15, 30, new THREE.MeshStandardMaterial({ color: '#d8c49a', roughness: 1 }), 21.5, 0.07, 6);
{
  const mats = ['#e07a4f', '#4f9ec4', '#f0c24b', '#7cb36b'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  plane(4, 4, mats[1], 19, 0.09, -2); plane(4, 4, mats[2], 23.5, 0.09, -2); plane(4, 4, mats[3], 19, 0.09, 2.5);
  // slide
  box(1.2, 1.8, 1.2, mats[0], 22, 0, 12); const s = box(0.8, 0.08, 3.6, mats[2], 22, 0.9, 14.2); s.rotation.x = 0.5;
  // swing frame
  const steel = new THREE.MeshStandardMaterial({ color: '#d9534f', metalness: 0.3, roughness: 0.5 });
  for (const z of [16.5, 19.5]) { const a = box(0.12, 2.6, 0.12, steel, 18, 0, z); a.rotation.x = z < 18 ? 0.2 : -0.2; const b = box(0.12, 2.6, 0.12, steel, 25, 0, z); b.rotation.x = a.rotation.x; }
  box(7.2, 0.12, 0.12, steel, 21.5, 2.45, 18);
  for (const x of [19.8, 23.2]) { box(0.6, 0.06, 0.3, mats[1], x, 0.55, 18); }
}
// compound wall with a gate facing the road
{
  const wallTex = canvasTex(128, 64, (g, w, h) => { noise(g, w, h, '#efe6d2', 0.06, 600, 2); g.fillStyle = '#b5553b'; g.fillRect(0, h * 0.82, w, h * 0.18); g.fillStyle = '#8c8173'; g.fillRect(0, 0, w, h * 0.08); });
  wallTex.wrapS = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const W = 1.9, T = 0.22, gate = [-3.5, 3.5];
  const seg = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0); const m = box(len, W, T, wallMat.clone(), (x0 + x1) / 2, 0, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); m.material.map = wallTex.clone(); m.material.map.repeat.set(len / 3, 1); m.material.map.needsUpdate = true; };
  seg(PLOT.x0, PLOT.z0, PLOT.x1, PLOT.z0); seg(PLOT.x0, PLOT.z1, PLOT.x1, PLOT.z1); seg(PLOT.x1, PLOT.z0, PLOT.x1, PLOT.z1);
  seg(PLOT.x0, PLOT.z0, PLOT.x0, gate[0]); seg(PLOT.x0, gate[1], PLOT.x0, PLOT.z1);
  const pillar = new THREE.MeshStandardMaterial({ color: '#b5553b', roughness: 0.9 });
  box(0.7, 3.0, 0.7, pillar, PLOT.x0, 0, gate[0] - 0.2); box(0.7, 3.0, 0.7, pillar, PLOT.x0, 0, gate[1] + 0.2);
  const sign = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#2F5E4E'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6f1e6'; g.font = '600 70px -apple-system, Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KINDERGARTEN SCHOOL', w / 2, h / 2 + 4); });
  const board = box(0.25, 1.0, gate[1] - gate[0] + 1.6, new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 }), PLOT.x0, 3.0, 0);
  // the sign faces the road (-x); only that face needs the text
  board.material = [new THREE.MeshStandardMaterial({ color: '#2F5E4E' }), board.material, ...Array(4).fill(new THREE.MeshStandardMaterial({ color: '#2F5E4E' }))];
  // sliding grill gate, half open
  const grill = canvasTex(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#2b2b2b'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); for (let x = 16; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); });
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.8), new THREE.MeshStandardMaterial({ map: grill, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6 }));
  gm.rotation.y = Math.PI / 2; gm.position.set(PLOT.x0 - 0.2, 0.95, gate[0] + 1.6); gm.castShadow = true; scene.add(gm);
  // driveway from the gate to the lobby
  const pv = paver.clone(); pv.needsUpdate = true; pv.repeat.set(5, 2);
  plane(-PLOT.x0 - 10.5 + 1, 6.5, new THREE.MeshStandardMaterial({ map: pv, roughness: 0.9 }), (PLOT.x0 - 10.5) / 2, 0.06, 0.4);
}

// ---------- neighbourhood: plain 1-5 storey houses and shops, water tanks on the roofs ----------
const PAINT = ['#f0dfb4', '#f2c98a', '#e9b08f', '#a9d3bd', '#b9d3e8', '#f4efe4', '#e8bfb0', '#efe08f', '#c2d9a8', '#f1cfd6', '#cbbfe0', '#9fc9cf', '#f6e7c8'];
const winTex = (two) => canvasTex(128, 128, (g, w, h) => {
  noise(g, w, h, '#ffffff', 0.07, 500, 2);
  const draw = (x0, x1) => { g.fillStyle = '#5b6268'; g.fillRect(x0 - 3, 34, x1 - x0 + 6, 56); g.fillStyle = '#2f3a44'; g.fillRect(x0, 37, x1 - x0, 50); g.strokeStyle = 'rgba(220,225,230,.55)'; g.lineWidth = 2; for (let x = x0 + 8; x < x1; x += 8) { g.beginPath(); g.moveTo(x, 37); g.lineTo(x, 87); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 - 6, 28, x1 - x0 + 12, 6); };
  if (two) { draw(20, 54); draw(74, 108); } else draw(34, 94);
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, h - 5, w, 5);
});
const shopTex = canvasTex(512, 128, (g, w, h) => {
  const signs = ['#c0392b', '#2471a3', '#d4a017', '#1e8449'];
  for (let i = 0; i < 4; i++) {
    const x = i * 128; g.fillStyle = '#efe9dc'; g.fillRect(x, 0, 128, h);
    g.fillStyle = signs[i]; g.fillRect(x + 6, 12, 116, 26); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x + 18, 21, 60 + (i * 9) % 30, 7);
    g.fillStyle = '#8d9196'; g.fillRect(x + 10, 46, 108, 82); g.strokeStyle = 'rgba(60,60,60,.5)'; g.lineWidth = 1;
    for (let y = 50; y < h; y += 5) { g.beginPath(); g.moveTo(x + 10, y); g.lineTo(x + 118, y); g.stroke(); }
  }
});
const roofTex = canvasTex(128, 128, (g, w, h) => noise(g, w, h, '#a9a49a', 0.18, 3000, 2));
[shopTex, roofTex].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const wallMats = [new THREE.MeshStandardMaterial({ map: winTex(false), vertexColors: true, roughness: 0.95 }), new THREE.MeshStandardMaterial({ map: winTex(true), vertexColors: true, roughness: 0.95 })];
wallMats.forEach((m) => { m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; });
const shopMat = new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.9 });
const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 1 });
const bufs = { w0: [], w1: [], shop: [], roof: [], tile: [] };
const tanks = [], heads = [];
// one wall band of a box: four sides, u in bays of 3 m, v in storeys
function band(list, x, z, w, d, y0, y1, color, bay = 3, perStorey = STOREY) {
  const pos = [], uv = [], col = [], idx = [];
  const c = new THREE.Color(color);
  const sides = [[[x - w / 2, z + d / 2], [x + w / 2, z + d / 2]], [[x + w / 2, z + d / 2], [x + w / 2, z - d / 2]], [[x + w / 2, z - d / 2], [x - w / 2, z - d / 2]], [[x - w / 2, z - d / 2], [x - w / 2, z + d / 2]]];
  for (const [a, b] of sides) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const u1 = Math.max(1, Math.round(len / bay)); const v0 = y0 / perStorey, v1 = y1 / perStorey; const n = pos.length / 3;
    pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
    uv.push(0, v0, u1, v0, u1, v1, 0, v1);
    for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); list.push(g);
}
function roof(x, z, w, d, y) { const g = new THREE.BoxGeometry(w + 0.3, 0.18, d + 0.3); g.translate(x, y + 0.09, z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * d / 4); bufs.roof.push(g); }
function house(x, z, w, d, storeys, shop) {
  const color = pick(PAINT), top = storeys * STOREY; const list = rnd() < 0.5 ? bufs.w0 : bufs.w1;
  if (shop) { band(bufs.shop, x, z, w, d, 0, STOREY, '#ffffff', 12, STOREY); band(list, x, z, w, d, STOREY, top, color); }
  else band(list, x, z, w, d, 0, top, color);
  if (storeys === 1 && !shop && rnd() < 0.6) {          // old house: Mangalore-tile hip roof
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w + 1.2, 2.2, d + 1.2); g.translate(x, top + 1.1, z); bufs.tile.push(g); return;
  }
  roof(x, z, w, d, top);
  if (rnd() < 0.8) tanks.push([x + (rnd() - 0.5) * (w - 2), top + 0.18, z + (rnd() - 0.5) * (d - 2)]);
  if (storeys > 1 && rnd() < 0.6) heads.push([x + (rnd() - 0.5) * (w - 4), top, z + (rnd() - 0.5) * (d - 4), color]);
}
// ---------- what stands where: a short strip of houses and shops on the two roads, farmland all around ----------
const houses = [];                                   // footprints (with a margin) of everything built
const trees = [], palms = [];
const onRoad = (x, z, r) => (x + r > ROAD.x0 - 2.6 && x - r < ROAD.x1 + 2.6) || (z + r > CROSS.z0 - 1 && z - r < CROSS.z1 + 1);
const inCompound = (x, z, r) => x + r > PLOT.x0 - 1 && x - r < PLOT.x1 + 1 && z + r > PLOT.z0 - 1 && z - r < PLOT.z1 + 1;
const onHouse = (x, z, r) => houses.some(([a, b, c, d]) => x + r > a && x - r < b && z + r > c && z - r < d);
function addHouse(x, z, w, d, storeys, shop) { house(x, z, w, d, storeys, shop); houses.push([x - w / 2 - 1.5, x + w / 2 + 1.5, z - d / 2 - 1.5, z + d / 2 + 1.5]); }
const storeysRoll = () => { const r = rnd(); return r < 0.35 ? 1 : r < 0.8 ? 2 : 3; };
// plots one after another along a road edge. `alongX`: the road runs along x; `side`: which way the plots go back from it
function frontage(a0, a1, edge, side, alongX) {
  const at = (a, o) => (alongX ? [a, o] : [o, a]);
  for (let a = a0; a < a1;) {
    const w = 8 + rnd() * 5, d = 9 + rnd() * 4;
    if (a + w > a1) break;
    const c = a + w / 2;
    if (rnd() < 0.25) { (rnd() < 0.5 ? palms : trees).push(at(c, edge + side * (3 + rnd() * 6))); a += w + 1; continue; }   // an empty plot
    const m = edge + side * (2 + d / 2);
    const [hx, hz] = at(c, m), [hw, hd] = alongX ? [w, d] : [d, w];
    addHouse(hx, hz, hw, hd, storeysRoll(), rnd() < 0.55);
    if (rnd() < 0.3) { const d2 = 8 + rnd() * 3, [bx, bz] = at(c, edge + side * (2 + d + 3 + d2 / 2)); addHouse(bx, bz, alongX ? w - 1 : d2, alongX ? d2 : w - 1, storeysRoll(), false); }
    if (rnd() < 0.45) (rnd() < 0.45 ? palms : trees).push(at(c + (rnd() - 0.5) * w, edge + side * (2 + d + 2 + rnd() * 5)));
    a += w + 0.6 + (rnd() < 0.3 ? rnd() * 4 : 0);
  }
}
const RW = ROAD.x0 - 2.4, RE = ROAD.x1 + 2.4;          // the footpath edges of the main road
frontage(-150, CROSS.z0 - 1, RW, -1, false); frontage(CROSS.z1 + 1, 160, RW, -1, false);
frontage(-150, PLOT.z0 - 4, RE, 1, false); frontage(CROSS.z1 + 1, 160, RE, 1, false);
frontage(-160, ROAD.x0 - 3, CROSS.z1 + 0.5, 1, true); frontage(ROAD.x1 + 3, 70, CROSS.z1 + 0.5, 1, true);
frontage(-160, ROAD.x0 - 3, CROSS.z0 - 0.5, -1, true); frontage(PLOT.x1 + 14, 70, CROSS.z0 - 0.5, -1, true);
const addMerged = (list, mat) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; scene.add(m); };
addMerged(bufs.w0, wallMats[0]); addMerged(bufs.w1, wallMats[1]); addMerged(bufs.shop, shopMat); addMerged(bufs.roof, roofMat); addMerged(bufs.tile, new THREE.MeshStandardMaterial({ color: '#a8553a', roughness: 0.85, flatShading: true }));
{ // rooftop water tanks and stair heads
  const tg = new THREE.CylinderGeometry(0.62, 0.62, 1.25, 14); tg.translate(0, 0.625, 0);
  const tm = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.6 }), tanks.length);
  tanks.forEach((p, i) => tm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p))); tm.castShadow = true; scene.add(tm);
  const hg = new THREE.BoxGeometry(3, 2.6, 3); hg.translate(0, 1.3, 0);
  const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ roughness: 0.95 }), heads.length);
  heads.forEach((p, i) => { hm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p[0], p[1], p[2])); hm.setColorAt(i, new THREE.Color(p[3])); }); hm.castShadow = true; scene.add(hm);
}

// ---------- farmland: paddy, ripening paddy, ploughed, vegetable and fallow fields between raised bunds ----------
{
  const KINDS = [['paddy', 0.34], ['ripe', 0.14], ['plough', 0.2], ['fallow', 0.2], ['veg', 0.12]];
  const kindOf = () => { let r = rnd(); for (const [k, p] of KINDS) if ((r -= p) < 0) return k; return 'fallow'; };
  const TINT = { paddy: ['#d6e8b4', '#c4df9e', '#e4f1c8'], ripe: ['#f4e38c', '#eadb86', '#f6ecaa'], plough: ['#ffffff', '#efe3d6', '#f6ebe0'], fallow: ['#ffffff', '#ece6d2'], veg: ['#a6c886', '#93b874'] };
  const TILE = { paddy: 7, ripe: 7, plough: 6, fallow: 9, veg: 3.5 };
  const MAP = { paddy: 'paddy.jpg', ripe: 'paddy.jpg', plough: 'plough.jpg', fallow: 'dry.jpg', veg: 'paddy.jpg' };
  const geos = { paddy: [], ripe: [], plough: [], fallow: [], veg: [] }, bunds = [];
  const blockedRect = (x0, x1, z0, z1) => (x1 > PLOT.x0 - 8 && x0 < PLOT.x1 + 8 && z1 > PLOT.z0 - 8 && z0 < PLOT.z1 + 8) || houses.some(([a, b, c, d]) => x1 > a - 3 && x0 < b + 3 && z1 > c - 3 && z0 < d + 3);
  function field(x0, x1, z0, z1) {
    // trim against the roads, drop it if it would run into houses or the school
    if (x0 < ROAD.x1 + 5 && x1 > ROAD.x0 - 5) { if ((x0 + x1) / 2 < (ROAD.x0 + ROAD.x1) / 2) x1 = Math.min(x1, ROAD.x0 - 5); else x0 = Math.max(x0, ROAD.x1 + 5); }
    if (z0 < CROSS.z1 + 4 && z1 > CROSS.z0 - 4) { if ((z0 + z1) / 2 < (CROSS.z0 + CROSS.z1) / 2) z1 = Math.min(z1, CROSS.z0 - 4); else z0 = Math.max(z0, CROSS.z1 + 4); }
    if (x1 - x0 < 8 || z1 - z0 < 8 || blockedRect(x0, x1, z0, z1)) return;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, k = kindOf();
    const g = new THREE.PlaneGeometry(w - 0.7, d - 0.7); g.rotateX(-Math.PI / 2); g.translate(cx, 0.04, cz);
    const uv = g.attributes.uv, turn = rnd() < 0.5, t = TILE[k];
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i) * w / t, v = uv.getY(i) * d / t; turn ? uv.setXY(i, v, u) : uv.setXY(i, u, v); }
    const c = new THREE.Color(pick(TINT[k])), col = []; for (let i = 0; i < uv.count; i++) col.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geos[k].push(g);
    for (const [bx, bz, bw, bd] of [[cx, z0, w, 0.7], [cx, z1, w, 0.7], [x0, cz, 0.7, d], [x1, cz, 0.7, d]]) { const b = new THREE.BoxGeometry(bw, 0.2, bd); b.translate(bx, 0.1, bz); bunds.push(b); }
    // a few trees on the bunds, now and then a line of palms
    if (rnd() < 0.14) for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) trees.push(rnd() < 0.5 ? [x0 + rnd() * w, rnd() < 0.5 ? z0 : z1] : [rnd() < 0.5 ? x0 : x1, z0 + rnd() * d]);
    if (rnd() < 0.06) { const ax = rnd() < 0.5, e = ax ? (rnd() < 0.5 ? z0 : z1) : (rnd() < 0.5 ? x0 : x1); for (let s = 3; s < (ax ? w : d) - 2; s += 6 + rnd() * 3) palms.push(ax ? [x0 + s, e] : [e, z0 + s]); }
  }
  const B = 72;
  for (let bx = -576; bx < 576; bx += B) for (let bz = -576; bz < 576; bz += B) {
    if (Math.hypot(bx + B / 2, bz + B / 2) > 560) continue;
    const ax = rnd() < 0.5, cuts = [0];
    while (cuts.at(-1) < B - 14) cuts.push(Math.min(B, cuts.at(-1) + 14 + rnd() * 22));
    cuts[cuts.length - 1] = B;
    for (let i = 0; i < cuts.length - 1; i++) {
      const s = rnd() < 0.5 ? B * (0.3 + rnd() * 0.4) : B, parts = s < B ? [[0, s], [s, B]] : [[0, B]];
      for (const [b0, b1] of parts) ax ? field(bx + cuts[i], bx + cuts[i + 1], bz + b0, bz + b1) : field(bx + b0, bx + b1, bz + cuts[i], bz + cuts[i + 1]);
    }
  }
  for (const k in geos) {
    if (!geos[k].length) continue;
    const m = new THREE.Mesh(mergeGeometries(geos[k]), new THREE.MeshStandardMaterial({ map: tex(MAP[k]), vertexColors: true, roughness: k === 'paddy' ? 0.7 : 1 }));
    m.receiveShadow = true; scene.add(m);
  }
  const bm = new THREE.Mesh(mergeGeometries(bunds), new THREE.MeshStandardMaterial({ map: tex('grass.jpg'), color: '#c9d6a8', roughness: 1 }));
  bm.receiveShadow = true; scene.add(bm);
}
// groves of big trees out in the fields, and a belt of trees and palms on the horizon
for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, r = 80 + rnd() * 380, gx = Math.cos(a) * r, gz = Math.sin(a) * r; for (let j = 0, n = 3 + rnd() * 9; j < n; j++) (rnd() < 0.2 ? palms : trees).push([gx + (rnd() - 0.5) * 24, gz + (rnd() - 0.5) * 24]); }
for (let i = 0, n = small ? 600 : 1300; i < n; i++) { const a = rnd() * 6.283, r = 470 + rnd() * 150; (rnd() < 0.25 ? palms : trees).push([Math.cos(a) * r, Math.sin(a) * r]); }
if (!small) for (let i = 0; i < 160; i++) { const ang = rnd() * 6.283, r = 640 + rnd() * 1200, gx = Math.cos(ang) * r, gz = Math.sin(ang) * r; for (let j = 0, n = 3 + rnd() * 8; j < n; j++) (rnd() < 0.3 ? palms : trees).push([gx + (rnd() - 0.5) * 40, gz + (rnd() - 0.5) * 40]); }
{ const keep = (a) => { const k = a.filter(([x, z]) => !onRoad(x, z, 1) && !inCompound(x, z, 2) && !onHouse(x, z, 0.5)); a.length = 0; a.push(...k); }; keep(trees); keep(palms); }

const CAM_SPOTS = [[-41, 34], [-45, 13], [28, -14]];
const clearOfCams = (a) => { const k = a.filter(([x, z]) => CAM_SPOTS.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 17)); a.length = 0; a.push(...k); };
// trees inside the compound and along the road
for (const z of [-33, -27, 27, 33]) trees.push([-24.3, z]); for (const z of [-20, -10, 10, 20]) palms.push([-24.5, z]);
for (let z = -30; z <= 30; z += 12) trees.push([29.5, z]);
for (let x = -14; x <= 28; x += 14) { trees.push([x, -35.3]); trees.push([x, 35.3]); }
for (let z = -150; z <= 160; z += 14) if (!(z > CROSS.z0 - 6 && z < CROSS.z1 + 6) && rnd() < 0.5) trees.push([ROAD.x0 - 3.2, z + rnd() * 4]);
clearOfCams(trees); clearOfCams(palms);

// ---------- trees: crowns of leaf cards (CC0 leaf scans, ambientCG) on a trunk ----------
// each card is two-sided by duplication, with normals pointing out from the crown centre so it shades like foliage
function twoSided(g) { const i = g.index.array, r = []; for (let k = 0; k < i.length; k += 3) r.push(i[k], i[k + 2], i[k + 1]); g.setIndex([...i, ...r]); return g; }
{
  const parts = [], v = new THREE.Vector3(), e = new THREE.Euler(), m4 = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) {
    const g = new THREE.PlaneGeometry(1.15, 1.15), q = i % 4, uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (q % 2) * 0.5 + uv.getX(k) * 0.5, (q >> 1) * 0.5 + uv.getY(k) * 0.5);
    const th = rnd() * 6.283, ph = Math.acos(1 - 2 * rnd()), r = i < 3 ? 0.1 : 0.5;
    g.applyMatrix4(m4.makeRotationFromEuler(e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)));
    g.translate(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.8, r * Math.sin(ph) * Math.sin(th));
    const p = g.attributes.position, n = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); v.y += 0.25; v.normalize(); n.setXYZ(k, v.x, v.y, v.z); }
    parts.push(twoSided(g));
  }
  const crown = mergeGeometries(parts);
  const trunk = new THREE.CylinderGeometry(0.12, 0.2, 1, 6); trunk.translate(0, 0.5, 0);
  const leaf = tex('leaves.webp'); leaf.wrapS = leaf.wrapT = THREE.ClampToEdgeWrapping;
  const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.5, roughness: 0.85 }), trees.length);
  const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#5e4b3a', roughness: 1 }), trees.length);
  const greens = ['#7f9a5e', '#6d8a50', '#8ba466', '#5f7d48', '#94a86a', '#73905a'];
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  trees.forEach(([x, z], i) => {
    const R = (rnd() < 0.15 ? 4.2 : 2.6) + rnd() * 1.6, h = 1.6 + rnd() * 1.6;
    tm.setMatrixAt(i, m4.compose(p.set(x, 0, z), q.identity(), s.set(R / 3, h + R * 0.5, R / 3)));
    q.setFromAxisAngle(up, rnd() * 6.283);
    cm.setMatrixAt(i, m4.compose(p.set(x, h + R * 0.62, z), q, s.set(R * 1.6, R * 1.35, R * 1.6)));
    cm.setColorAt(i, new THREE.Color(pick(greens)));
  });
  cm.castShadow = tm.castShadow = true; cm.receiveShadow = true; scene.add(tm, cm);
}
{ // coconut palms: a leaning trunk and a crown of drooping fronds
  const parts = [], SEG = 6;
  for (let i = 0; i < 14; i++) {
    const az = (i / 14) * 6.283 + rnd() * 0.3, lift = -0.15 + rnd() * 0.85, droop = 0.45 + rnd() * 0.25, pos = [], uv = [], nrm = [], idx = [];
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG, hgt = t * Math.sin(lift) - droop * t * t, out = t * Math.cos(lift * 0.5), w = 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.06));
      const cx = Math.cos(az) * out, cz = Math.sin(az) * out, px = -Math.sin(az) * w, pz = Math.cos(az) * w;
      pos.push(cx - px, hgt, cz - pz, cx + px, hgt, cz + pz); uv.push(t, 0, t, 1); nrm.push(0, 1, 0, 0, 1, 0);
      if (s < SEG) { const b = s * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    parts.push(twoSided(g));
  }
  const crown = mergeGeometries(parts);
  const tg = new THREE.CylinderGeometry(0.13, 0.2, 1, 6); tg.translate(0, 0.5, 0);
  const tmesh = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#7d6a55', roughness: 1 }), palms.length);
  const cmesh = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ map: tex('frond.png'), alphaTest: 0.4, roughness: 0.8 }), palms.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  palms.forEach(([x, z], i) => {
    const h = 7 + rnd() * 5, lx = (rnd() - 0.5) * 0.25, lz = (rnd() - 0.5) * 0.25;
    q.setFromEuler(e.set(lx, 0, lz)); tmesh.setMatrixAt(i, m.compose(v.set(x, 0, z), q, sc.set(1, h, 1)));
    const top = new THREE.Vector3(0, h, 0).applyQuaternion(q).add(new THREE.Vector3(x, 0, z));
    q.setFromEuler(e.set(lx, rnd() * 6, lz)); const r = 4 + rnd() * 1.5; cmesh.setMatrixAt(i, m.compose(top, q, sc.set(r, r, r)));
    cmesh.setColorAt(i, new THREE.Color(pick(['#ffffff', '#e8efd8', '#f3f0d0', '#dfe8cc'])));
  });
  tmesh.castShadow = cmesh.castShadow = true; scene.add(tmesh, cmesh);
}
// electric poles and sagging wires along the road
{
  const concrete = new THREE.MeshStandardMaterial({ color: '#9c9890', roughness: 0.9 });
  const pg = new THREE.BoxGeometry(0.22, 9, 0.22); pg.translate(0, 4.5, 0);
  const ag = new THREE.BoxGeometry(1.6, 0.12, 0.12); ag.translate(0, 8.4, 0);
  const pole = mergeGeometries([pg, ag]);
  const xs = ROAD.x1 + 0.4, zs = []; for (let z = -280; z <= 280; z += 30) zs.push(z);
  const im = new THREE.InstancedMesh(pole, concrete, zs.length); zs.forEach((z, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(xs, 0, z))); im.castShadow = true; scene.add(im);
  const pts = [];
  for (let i = 0; i < zs.length - 1; i++) for (const off of [-0.7, 0, 0.7]) for (let k = 0; k < 12; k++) {
    const a = k / 12, b = (k + 1) / 12, sag = (t) => 8.4 - 0.9 * 4 * t * (1 - t);
    pts.push(xs + off, sag(a), zs[i] + 30 * a, xs + off, sag(b), zs[i] + 30 * b);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#2a2a2a', transparent: true, opacity: 0.7 })));
}
// a few vehicles: a school van at the gate, autos and cars on the road
function vehicle(x, z, rot, body, len, wid, hgt, cab) {
  const g = new THREE.Group(); const bm = new THREE.MeshStandardMaterial({ color: body, roughness: 0.45, metalness: 0.2 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(len, hgt * 0.55, wid), bm); b.position.y = 0.35 + hgt * 0.275; g.add(b);
  const c = new THREE.Mesh(new THREE.BoxGeometry(len * cab, hgt * 0.42, wid * 0.94), [bm, bm, bm, bm, new THREE.MeshStandardMaterial({ color: '#28323a', roughness: 0.1, metalness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#28323a', roughness: 0.1, metalness: 0.5 })]);
  c.position.set(-len * (1 - cab) * 0.15, 0.35 + hgt * 0.76, 0); g.add(c);
  const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12); wg.rotateX(Math.PI / 2); const wm = new THREE.MeshStandardMaterial({ color: '#1d1d1d' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(wg, wm); w.position.set(sx * len * 0.33, 0.33, sz * wid * 0.45); g.add(w); }
  g.traverse((o) => { o.castShadow = true; }); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
}
vehicle(-21.5, -6.8, 0, '#f2c230', 5.2, 1.9, 2.2, 0.85);                          // school van, parked inside the gate
vehicle(-31, 18, Math.PI / 2, '#b9c3cc', 4.2, 1.75, 1.45, 0.55);
vehicle(-35.5, -44, -Math.PI / 2, '#8e2f2f', 4.3, 1.8, 1.45, 0.55);
vehicle(-31.2, -12, Math.PI / 2, '#2c7a4b', 2.6, 1.35, 1.75, 0.6);                // auto
vehicle(-35.2, 70, -Math.PI / 2, '#e8e6e0', 4.0, 1.7, 1.5, 0.55);

// ---------- the school building ----------
const floorsGroup = new THREE.Group(); scene.add(floorsGroup);
const pickBoxes = [], glows = [];
const ACCENT = new THREE.Color('#2F5E4E');
async function loadSchool() {
  const draco = new DRACOLoader().setDecoderPath('https://unpkg.com/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('shell.glb', (e) => {
    if (e.total) $('loadText').textContent = `Loading the school… ${Math.round(e.loaded / e.total * 100)}%`;
  });
  const root = gltf.scene;
  const floor = root.getObjectByName('Floor'), top = root.getObjectByName('Top');
  const glass = new THREE.MeshStandardMaterial({ color: '#45606c', metalness: 0.55, roughness: 0.06, envMapIntensity: 1.4, transparent: true, opacity: 0.9 });
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const fix = (m) => {
      if (/glass|translucent|vinyl/i.test(m.name)) return glass;
      m.side = THREE.DoubleSide; m.metalness = 0; m.roughness = Math.max(m.roughness ?? 1, 0.75); return m;
    };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
  });
  const bb = new THREE.Box3().setFromObject(floor); const c = bb.getCenter(new THREE.Vector3());
  const base = PLINTH - bb.min.y;
  for (let i = 0; i < FLOORS.length; i++) {
    const f = floor.clone(); f.position.set(-c.x, base + i * H, -c.z); floorsGroup.add(f);
    // an invisible box per floor for picking, and a soft accent glow for the selected one
    const w = bb.max.x - bb.min.x + 0.6, d = bb.max.z - bb.min.z + 0.6, y = PLINTH + i * H + H / 2;
    const pb = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), new THREE.MeshBasicMaterial({ visible: false })); pb.position.set(0, y, 0); pb.userData.floor = i; scene.add(pb); pickBoxes.push(pb);
    const gm = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.BoxGeometry(w, H - 0.1, d), gm); glow.position.copy(pb.position); glow.renderOrder = 2;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(glow.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }));
    glow.add(edge); scene.add(glow); glows.push({ glow, edge, target: 0 });
  }
  if (top) { top.position.set(-c.x, base + (FLOORS.length - 1) * H, -c.z); floorsGroup.add(top); }
  // plinth under the ground floor
  const pm = new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 0.95 });
  box(bb.max.x - bb.min.x - 0.4, PLINTH, bb.max.z - bb.min.z - 0.4, pm, 0, 0, 0);
  // the floor's own outline of the building, for camera framing
  return { w: bb.max.x - bb.min.x, d: bb.max.z - bb.min.z, height: PLINTH + FLOORS.length * H };
}

// ---------- floor list, selection, walking ----------
let selected = -1, hovered = -1;
const list = $('flList');
for (let i = FLOORS.length - 1; i >= 0; i--) {
  const b = document.createElement('button'); b.dataset.floor = i;
  b.innerHTML = `<span>${FLOORS[i]}</span><small>Walk in</small>`;
  b.onclick = () => select(i, true);
  b.onmouseenter = () => setHover(i); b.onmouseleave = () => setHover(-1);
  list.appendChild(b);
}
function paint() {
  glows.forEach((g, i) => { g.target = i === selected ? 0.28 : i === hovered ? 0.14 : 0; });
  for (const b of list.children) { const i = +b.dataset.floor; b.classList.toggle('on', i === selected); b.classList.toggle('hover', i === hovered); }
}
function setHover(i) { if (hovered === i) return; hovered = i; paint(); renderer.domElement.style.cursor = i >= 0 ? 'pointer' : ''; }
function select(i, frame) {
  selected = i; paint(); setView(null);
  $('card').hidden = false; $('cardTitle').textContent = FLOORS[i]; $('walkBtn').href = WALK_URL(i);
  if (frame) {
    const y = PLINTH + i * H + H / 2, dir = camera.position.clone().sub(controls.target).setY(0).normalize();
    if (!isFinite(dir.x)) dir.set(-1, 0, 0.6).normalize();
    fly(new THREE.Vector3(0, y + 9, 0).addScaledVector(dir, 52), new THREE.Vector3(0, y, 0));
  }
}

// ---------- outside views ----------
const VIEWS = [
  { id: 'aerial', name: 'Aerial', pos: [-58, 46, 52], tgt: [0, 7, 0] },
  { id: 'street', name: 'From the street', pos: [-41, 1.65, 34], tgt: [-6, 8.5, -3] },
  { id: 'gate', name: 'At the gate', pos: [-45, 1.65, 13], tgt: [-16, 6, -1] },
  { id: 'play', name: 'Play area', pos: [28.5, 2.4, -16], tgt: [12, 5, 12] },
  { id: 'area', name: 'Neighbourhood', pos: [-150, 115, -170], tgt: [0, 0, 0] },
];
for (const v of VIEWS) {
  const b = document.createElement('button'); b.textContent = v.name; b.dataset.view = v.id;
  b.onclick = () => { setView(v.id); fly(new THREE.Vector3(...v.pos), new THREE.Vector3(...v.tgt)); };
  $('views').appendChild(b);
}
function setView(id) { for (const b of $('views').children) b.classList.toggle('on', b.dataset.view === id); }
let tween = null;
// on a portrait phone the high views pull back, so the whole building fits across the narrow screen
function fit(pos, tgt) { const k = camera.aspect < 1 && pos.y - tgt.y > 10 ? Math.min(1.9, camera.aspect ** -0.7) : 1; return tgt.clone().addScaledVector(pos.clone().sub(tgt), k); }
function fly(pos, tgt, ms = 1400) { pos = fit(pos, tgt); tween = { t0: performance.now(), ms, p0: camera.position.clone(), t0v: controls.target.clone(), p1: pos, t1: tgt }; }

// ---------- input: hover and tap a floor on the building ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
function floorAt(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickBoxes, false)[0]; return hit ? hit.object.userData.floor : -1;
}
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; tween = null; $('hint').classList.add('gone'); });
renderer.domElement.addEventListener('pointermove', (e) => { if (!down && e.pointerType === 'mouse') setHover(floorAt(e)); });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const f = floorAt(e); if (f >= 0) select(f, false); }
  down = null;
});
controls.addEventListener('start', () => { tween = null; setView(null); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------- start ----------
camera.position.copy(fit(new THREE.Vector3(-58, 46, 52), new THREE.Vector3(0, 7, 0))); camera.lookAt(controls.target);
try {
  await loadSchool();
} catch (err) {
  console.error(err); $('loadText').textContent = 'The school could not be loaded. Check your connection and reload.'; throw err;
}
setView('aerial'); controls.target.set(0, 7, 0);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
renderer.setAnimationLoop((now) => {
  sky.position.copy(camera.position);
  if (tween) {
    const t = Math.min(1, (now - tween.t0) / tween.ms), k = ease(t);
    camera.position.lerpVectors(tween.p0, tween.p1, k); controls.target.lerpVectors(tween.t0v, tween.t1, k);
    if (t >= 1) tween = null;
  }
  for (const g of glows) {
    const o = g.glow.material.opacity; const n = o + (g.target - o) * 0.18;
    g.glow.material.opacity = n; g.edge.material.opacity = Math.min(1, n * 3.2); g.glow.visible = n > 0.005;
  }
  controls.update(); renderer.render(scene, camera);
});
$('loader').classList.add('gone');
