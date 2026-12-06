// The school as a 5-storey building in a semi-urban street. Every floor is the architect's 1st-floor model;
// the outside shell (only the faces you can see from outside) is stacked five times. Tap a floor to walk it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bus, traffic } from './traffic.js?v=6';
import { playground } from './playground.js?v=3';

const $ = (id) => document.getElementById(id);
// ?shot: no interface, for taking clean pictures of the building
if (new URLSearchParams(location.search).has('shot')) document.documentElement.classList.add('shot');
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
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 7000);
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
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);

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
plane(ROAD.x1 - ROAD.x0, 12000, roadMat, (ROAD.x0 + ROAD.x1) / 2, 0.12, 0);
const crossTex = asphalt.clone(); crossTex.repeat.set(1030, 2); crossTex.needsUpdate = true;
plane(12000, CROSS.z1 - CROSS.z0, new THREE.MeshStandardMaterial({ map: crossTex, roughness: 0.95 }), 0, 0.18, (CROSS.z0 + CROSS.z1) / 2);
{ // centre dashes
  const dash = new THREE.MeshBasicMaterial({ color: '#e9e4d6' }); const geos = [];
  for (let z = -2500; z < 2500; z += 9) { if (z > CROSS.z0 - 4 && z < CROSS.z1 + 4) continue; const g = new THREE.PlaneGeometry(0.15, 3); g.rotateX(-Math.PI / 2); g.translate((ROAD.x0 + ROAD.x1) / 2, 0.16, z); geos.push(g); }
  scene.add(new THREE.Mesh(mergeGeometries(geos), dash));
}
// footpaths (raised kerbs)
const paver = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#b9b4aa', 0.1, 3000, 2); g.strokeStyle = 'rgba(60,55,50,.25)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, 1);
paver.repeat.set(1, 1715);
const pathMat = new THREE.MeshStandardMaterial({ map: paver, roughness: 0.9 });
box(2.4, 0.26, 12000, pathMat, ROAD.x1 + 1.2, 0, 0, false);
box(2.4, 0.26, 12000, pathMat, ROAD.x0 - 1.2, 0, 0, false);

// ---------- the school compound ----------
const courtTex = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#c9bfae', 0.08, 2500, 2); g.strokeStyle = 'rgba(90,80,70,.22)'; g.lineWidth = 1.5; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 16); g.lineTo(w, i * 16); g.stroke(); } }, 1);
courtTex.repeat.set(14, 18);
plane(PLOT.x1 - PLOT.x0, PLOT.z1 - PLOT.z0, new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.92 }), (PLOT.x0 + PLOT.x1) / 2, 0.1, 0);
const grass = new THREE.MeshStandardMaterial({ map: tex('grass.jpg', 4), roughness: 1 });
plane(5, 26, grass, -21, 0.16, -22);                         // lawn strips along the front
plane(5, 26, grass, -21, 0.16, 22);
// play area on the east side
plane(15, 30, new THREE.MeshStandardMaterial({ color: '#d3c39e', roughness: 1 }), 21.5, 0.16, 6);
playground(scene, 21.5, 6);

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
  plane(-PLOT.x0 - 10.5 + 1, 6.5, new THREE.MeshStandardMaterial({ map: pv, roughness: 0.9 }), (PLOT.x0 - 10.5) / 2, 0.14, 0.4);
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
// the school bus parked inside the gate, and traffic on the main road and the side street
{ const b = bus(); b.position.set(-20.2, 0.1, -6.4); scene.add(b); }
const cars = traffic(scene, { road: ROAD, cross: CROSS, small, rnd: Math.random });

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
  const floor = root.getObjectByName('Floor');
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
  // The floor's walking surface is 3.77 m above its lowest point (columns and walls hang down into the storey below).
  // Sit that surface on the plinth, so the ground floor stands on the ground instead of on stilts.
  const SLAB = bb.min.y + 3.77, base = PLINTH - SLAB;
  for (let i = 0; i < FLOORS.length; i++) { const f = floor.clone(); f.position.set(-c.x, base + i * H, -c.z); floorsGroup.add(f); }
  // the model's rooftop cage and its stairs ('Top') are left out: the roof gets a clean deck below instead
  const o = dressBuilding(floorsGroup.children[0], FLOORS.length); portico(o); glazeOpenings(o);
  // plinth following the building's outline, a little proud of the walls
  const pm = new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 0.95 });
  const pg = new THREE.ExtrudeGeometry(new THREE.Shape(inflate(o.loop, 0.35).map(([x, z]) => new THREE.Vector2(x, -z))), { depth: PLINTH, bevelEnabled: false }); pg.rotateX(-Math.PI / 2);
  const plinth = new THREE.Mesh(pg, pm); plinth.receiveShadow = true; scene.add(plinth);
  // per floor: an invisible prism for picking and a soft accent glow for the selected one, both the building's own shape
  for (let i = 0; i < FLOORS.length; i++) {
    const prism = (d, h) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(inflate(o.loop, d).map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g; };
    const y = PLINTH + i * H;
    const pb = new THREE.Mesh(prism(0.3, H), new THREE.MeshBasicMaterial({ visible: false })); pb.position.y = y; pb.userData.floor = i; scene.add(pb); pickBoxes.push(pb);
    const gm = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false });
    const glow = new THREE.Mesh(prism(0.4, H - 0.1), gm); glow.position.y = y + 0.05; glow.renderOrder = 2;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(glow.geometry, 30), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }));
    glow.add(edge); scene.add(glow); glows.push({ glow, edge, target: 0 });
  }
  // the floor's own outline of the building, for camera framing
  return { w: bb.max.x - bb.min.x, d: bb.max.z - bb.min.z, height: PLINTH + FLOORS.length * H };
}

// ---------- what makes the stack read as one building: the outline of the floor, traced from the model ----------
// The floor's triangles are drawn top-down onto a 0.25 m grid; everything the outside cannot reach is the building.
// Its edge, simplified to straight runs, carries the slab bands, the stone base and the roof parapet.
function outlineOf(obj, cell = 0.25) {
  obj.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(obj), x0 = bb.min.x - 1, z0 = bb.min.z - 1;
  const nx = Math.ceil((bb.max.x - x0 + 1) / cell), nz = Math.ceil((bb.max.z - z0 + 1) / cell), g = new Uint8Array(nx * nz);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const mark = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); if (i >= 0 && j >= 0 && i < nx && j < nz) g[j * nx + i] = 1; };
  const line = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (cell * 0.5)) + 1; for (let k = 0; k <= n; k++) mark(p.x + (q.x - p.x) * k / n, p.z + (q.z - p.z) * k / n); };
  obj.traverse((o) => {
    if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, m = o.matrixWorld;
    const n = I ? I.count : P.count;
    for (let t = 0; t < n; t += 3) {
      a.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(m); b.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(m); c.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(m);
      line(a, b); line(b, c); line(c, a);
    }
  });
  // close small gaps (door openings seen from above), then flood the outside
  const dil = (src, r) => { const out = new Uint8Array(src.length); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (!src[j * nx + i]) continue; for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz) out[jj * nx + ii] = 1; } } return out; };
  const closed = dil(g, 3);
  const outside = new Uint8Array(nx * nz), st = [0]; outside[0] = 1;
  while (st.length) { const k = st.pop(), i = k % nx, j = (k - i) / nx; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const q = jj * nx + ii; if (!outside[q] && !closed[q]) { outside[q] = 1; st.push(q); } } }
  // shrink back by the same 3 cells so the edge sits on the walls again
  const inside = new Uint8Array(nx * nz); for (let k = 0; k < inside.length; k++) inside[k] = outside[k] ? 0 : 1;
  const outGrown = dil(outside, 3); const fill = new Uint8Array(nx * nz); for (let k = 0; k < fill.length; k++) fill[k] = outGrown[k] ? 0 : 1;
  for (let k = 0; k < fill.length; k++) if (g[k] && !outside[k]) fill[k] = 1;
  // the edge of the filled cells, chained into a loop (filled on the left: counter-clockwise in x/z)
  const F = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && fill[j * nx + i];
  const next = new Map(), key = (i, j) => i + ',' + j;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!F(i, j)) continue;
    if (!F(i, j - 1)) next.set(key(i, j), [i + 1, j]);
    if (!F(i + 1, j)) next.set(key(i + 1, j), [i + 1, j + 1]);
    if (!F(i, j + 1)) next.set(key(i + 1, j + 1), [i, j + 1]);
    if (!F(i - 1, j)) next.set(key(i, j + 1), [i, j]);
  }
  const loops = [];
  while (next.size) {
    const [k0] = next.keys(); let [i, j] = k0.split(',').map(Number); const pts = [];
    for (let guard = 0; guard < 1e6; guard++) { const k = key(i, j), n = next.get(k); if (!n) break; next.delete(k); pts.push([x0 + i * cell, z0 + j * cell]); [i, j] = n; }
    if (pts.length > 16) loops.push(pts);
  }
  // Douglas-Peucker on a closed loop
  const dp = (pts, tol) => {
    if (pts.length < 3) return pts; const [ax, az] = pts[0], [bx, bz] = pts[pts.length - 1]; let best = -1, bi = 0;
    for (let k = 1; k < pts.length - 1; k++) { const [px, pz] = pts[k], L = Math.hypot(bx - ax, bz - az) || 1e-9, d = Math.abs((bx - ax) * (az - pz) - (ax - px) * (bz - az)) / L; if (d > best) { best = d; bi = k; } }
    return best > tol ? [...dp(pts.slice(0, bi + 1), tol).slice(0, -1), ...dp(pts.slice(bi), tol)] : [pts[0], pts[pts.length - 1]];
  };
  const simple = loops.map((pts) => { let far = 0, fi = 0; pts.forEach(([x, z], k) => { const d = Math.hypot(x - pts[0][0], z - pts[0][1]); if (d > far) { far = d; fi = k; } });
    const A = dp(pts.slice(0, fi + 1), 0.3), B = dp([...pts.slice(fi), pts[0]], 0.3); return [...A.slice(0, -1), ...B.slice(0, -1)]; });
  const area = (p) => p.reduce((s, [x, z], k) => { const [x2, z2] = p[(k + 1) % p.length]; return s + x * z2 - x2 * z; }, 0) / 2;
  simple.sort((p, q) => Math.abs(area(q)) - Math.abs(area(p)));
  return { loop: simple[0], fill, nx, nz, x0, z0, cell };
}
// boxes along a closed loop: `out` is how far the band's outer face stands proud of the wall
function alongLoop(loop, y0, h, thick, out, list, minLen = 0) {
  const n = loop.length, ccw = loop.reduce((s, [x, z], k) => { const [x2, z2] = loop[(k + 1) % n]; return s + x * z2 - x2 * z; }, 0) > 0 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const [ax, az] = loop[k], [bx, bz] = loop[(k + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < minLen || L < 0.05) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L, nxo = dz * ccw, nzo = -dx * ccw, off = out - thick / 2;
    const g = new THREE.BoxGeometry(L + thick, h, thick); g.rotateY(-Math.atan2(dz, dx)); g.translate((ax + bx) / 2 + nxo * off, y0 + h / 2, (az + bz) / 2 + nzo * off); list.push(g);
  }
}
// the loop pushed outward by d metres (each corner moved along the bisector of its two edges)
function inflate(loop, d) {
  const n = loop.length, ccw = loop.reduce((s, [x, z], k) => { const [x2, z2] = loop[(k + 1) % n]; return s + x * z2 - x2 * z; }, 0) > 0 ? 1 : -1;
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [dz / L * ccw, -dx / L * ccw]; };
  return loop.map((p, k) => { const a = nrm(loop[(k - 1 + n) % n], p), b = nrm(p, loop[(k + 1) % n]); let mx = a[0] + b[0], mz = a[1] + b[1]; const L = Math.hypot(mx, mz) || 1; mx /= L; mz /= L; const k2 = d / Math.max(0.35, mx * a[0] + mz * a[1]); return [p[0] + mx * k2, p[1] + mz * k2]; });
}
function dressBuilding(floor, levels) {
  const o = outlineOf(floor); window.__outline = o.loop;
  // the roof slab's height, found by dropping rays onto the top floor inside the outline
  const topFloor = floorsGroup.children[levels - 1], rc = new THREE.Raycaster(), hits = []; floorsGroup.updateMatrixWorld(true);
  for (let j = 1; j < o.nz; j += Math.ceil(o.nz / 9)) for (let i = 1; i < o.nx; i += Math.ceil(o.nx / 9)) {
    if (!o.fill[j * o.nx + i]) continue; rc.set(new THREE.Vector3(o.x0 + i * o.cell, 200, o.z0 + j * o.cell), new THREE.Vector3(0, -1, 0));
    const h = rc.intersectObject(topFloor, true)[0]; if (h) hits.push(h.point.y); }
  hits.sort((p, q) => p - q); const top0 = hits.length ? hits[Math.floor(hits.length / 2)] : PLINTH + levels * H;
  const M = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const bands = [], base = [], parapet = [], coping = [];
  for (let k = 1; k < levels; k++) alongLoop(o.loop, top0 - k * H - 0.3, 0.34, 0.22, 0.14, bands, 0.6);     // slab edges at every floor
  alongLoop(o.loop, 0, PLINTH + 0.75, 0.16, 0.06, base);                                                        // stone base
  alongLoop(o.loop, top0, 1.05, 0.22, 0.02, parapet);                                                           // roof parapet
  alongLoop(o.loop, top0 + 1.05, 0.08, 0.32, 0.07, coping);
  const add = (list, mat) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; floorsGroup.add(m); return m; };
  add(bands, M('#f3efe6', 0.7)); add(base, M('#6f665c', 0.95)); add(parapet, M('#ece6da', 0.9)); add(coping, M('#b5553b', 0.8));
  // roof: a waterproofed deck, the stair and lift head, water tanks and a row of solar panels
  const roofG = [], { fill, nx, nz, x0, z0, cell } = o;
  const free = (x, z, r) => { for (let dz = -r; dz <= r; dz += cell) for (let dx = -r; dx <= r; dx += cell) { const i = Math.floor((x + dx - x0) / cell), j = Math.floor((z + dz - z0) / cell); if (i < 0 || j < 0 || i >= nx || j >= nz || !fill[j * nx + i]) return false; } return true; };
  const shape = new THREE.Shape(o.loop.map(([x, z]) => new THREE.Vector2(x, -z)));
  const deck = new THREE.ShapeGeometry(shape); deck.rotateX(-Math.PI / 2); deck.translate(0, top0 + 0.02, 0); roofG.push(deck);
  add(roofG, M('#b9b2a6', 1));
  // spots well inside the roof, scanned from the centre out
  const spots = []; for (let r = 0; r < 30; r += 1.5) for (let a = 0; a < 6.28; a += 0.5) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z, 3.5)) spots.push([x, z]); }
  const used = []; const take = (r) => { const s = spots.find(([x, z]) => used.every(([ux, uz, ur]) => Math.hypot(x - ux, z - uz) > r + ur)); if (s) used.push([s[0], s[1], r]); return s; };
  const head = take(3.5); if (head) { box(6, 2.9, 5, M('#ece6da', 0.9), head[0], top0, head[1]); box(6.4, 0.18, 5.4, M('#b5553b', 0.8), head[0], top0 + 2.9, head[1]); }
  const tk = take(2.2); if (tk) { const tg = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 16); for (const d of [-0.9, 0.9]) { const t = new THREE.Mesh(tg, M('#1f2124', 0.6)); t.position.set(tk[0] + d, top0 + 0.95, tk[1]); t.castShadow = true; floorsGroup.add(t); } box(3.6, 0.2, 1.8, M('#8d877d'), tk[0], top0, tk[1]); }
  const sp = take(3.5); if (sp) { const pm = new THREE.MeshStandardMaterial({ color: '#1d2b46', metalness: 0.5, roughness: 0.25 });
    for (let r = -1; r <= 1; r++) for (let c = -2; c <= 2; c++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 1.7), pm); p.rotation.x = 0.3; p.position.set(sp[0] + c * 1.1, top0 + 0.55, sp[1] + r * 2.2); p.castShadow = true; floorsGroup.add(p); } }
  return o;
}
// Open stair wells and voids in the facade let you see straight through the building. Find them by looking in from
// outside at two heights along the outline (no wall or window within 1 m behind the outline = an opening),
// then close them on every floor with a tinted glass curtain wall.
function glazeOpenings(o) {
  const t0 = performance.now(), f0 = floorsGroup.children[0], rc = new THREE.Raycaster(); rc.far = 2.6;
  const loop = o.loop, n = loop.length, ccw = loop.reduce((s, [x, z], k) => { const [x2, z2] = loop[(k + 1) % n]; return s + x * z2 - x2 * z; }, 0) > 0 ? 1 : -1;
  const from = new THREE.Vector3(), dir = new THREE.Vector3(), spans = [];
  for (let k = 0; k < n; k++) {
    const [ax, az] = loop[k], [bx, bz] = loop[(k + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz * ccw, nz = -dx * ccw; let run = null;
    // long runs are where the simplified outline cuts across the curved balconies: those stay open
    const close = () => { if (run && run[1] - run[0] >= 0.9 && run[1] - run[0] <= 8) spans.push({ ax, az, dx, dz, nx, nz, t0: Math.max(0, run[0] - 0.3), t1: Math.min(L, run[1] + 0.3) }); run = null; };
    for (let t = 0.25; t < L; t += 0.5) {
      const px = ax + dx * t, pz = az + dz * t; let open = true;
      for (const h of [1.0, 2.2]) { from.set(px + nx * 1.5, PLINTH + h, pz + nz * 1.5); dir.set(-nx, 0, -nz); rc.set(from, dir); if (rc.intersectObject(f0, true).length) { open = false; break; } }
      if (open) { if (run) run[1] = t; else run = [t, t]; } else close();
    }
    close();
  }
  if (!spans.length) return;
  const glassTex = canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#46606c'); gr.addColorStop(0.5, '#2c3e48'); gr.addColorStop(1, '#3a525e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9ccc8'; g.fillRect(0, 0, 6, h); g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); g.fillRect(0, h * 0.64, w, 5);
  });
  const geos = [], hh = H - 0.42;
  for (let i = 0; i < FLOORS.length; i++) for (const s of spans) {
    const len = s.t1 - s.t0, g = new THREE.PlaneGeometry(len, hh), uv = g.attributes.uv;
    for (let q = 0; q < uv.count; q++) uv.setX(q, uv.getX(q) * len / 1.25);
    g.rotateY(Math.atan2(s.nx, s.nz));
    const m = (s.t0 + s.t1) / 2; g.translate(s.ax + s.dx * m + s.nx * 0.04, PLINTH + i * H + 0.02 + hh / 2, s.az + s.dz * m + s.nz * 0.04); geos.push(g);
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: glassTex, metalness: 0.45, roughness: 0.12, envMapIntensity: 1.6, side: THREE.DoubleSide }));
  mesh.receiveShadow = true; floorsGroup.add(mesh);
  console.info(`school: glazed ${spans.length} openings per floor in ${Math.round(performance.now() - t0)} ms`, spans.map((s) => (s.t1 - s.t0).toFixed(1)));
}
// the entrance, facing the gate on the road side: a canopy on two columns, the school's name, and steps
function portico(o) {
  // the west face of the outline where it crosses z = 0
  let fx = Infinity; const n = o.loop.length;
  for (let k = 0; k < n; k++) { const [ax, az] = o.loop[k], [bx, bz] = o.loop[(k + 1) % n]; if ((az - 0.4) * (bz - 0.4) <= 0 && az !== bz) { const x = ax + (bx - ax) * (0.4 - az) / (bz - az); if (x < fx) fx = x; } }
  if (!isFinite(fx)) return; const z = 0.4, out = 3.6, w = 7.5, y = PLINTH + 3.05;
  const white = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.7 });
  box(out + 0.3, 0.3, w, white, fx - out / 2, y, z);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, y - PLINTH, 16), white); c.position.set(fx - out + 0.35, PLINTH + (y - PLINTH) / 2, z + s * (w / 2 - 0.4)); c.castShadow = true; floorsGroup.add(c); }
  const sign = canvasTex(1024, 96, (g, W, Hh) => { g.fillStyle = '#2F5E4E'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#f6f1e6'; g.font = '600 58px -apple-system, Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KINDERGARTEN SCHOOL', W / 2, Hh / 2 + 3); });
  const fas = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, 0.55), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 })); fas.rotation.y = -Math.PI / 2; fas.position.set(fx - out - 0.16, y + 0.32, z); floorsGroup.add(fas);
  const stone = new THREE.MeshStandardMaterial({ color: '#9a9188', roughness: 0.9 });
  for (let s = 0; s < 3; s++) box(1.2 - s * 0.35 + out - 1.0, PLINTH * (s + 1) / 3, w - 1, stone, fx - (out - 1.0 + 1.2 - s * 0.35) / 2 - 0.1, 0, z, false);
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
let last = performance.now();
renderer.setAnimationLoop((now) => {
  sky.position.copy(camera.position);
  cars.update((now - last) / 1000); last = now;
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
