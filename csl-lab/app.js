import * as THREE from 'three';

// Panoramas are rendered in Blender, looking along +Y at the image centre and turning
// right (towards +X) as you move right. `lambda` below is that heading in radians.
const $ = (id) => document.getElementById(id);
const small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
const data = await (await fetch(new URLSearchParams(location.search).get('data') || 'views.json', { cache: 'no-cache' })).json();
const views = new Map(data.views.map((v) => [v.id, v]));

$('title').textContent = data.title;
$('sub').textContent = data.subtitle || '360° view';
document.title = `${data.title} · 360° view`;

// ---------- three.js ----------
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 1, 1100);

function makeSphere() {
  const g = new THREE.SphereGeometry(500, 64, 40);
  g.scale(-1, 1, 1);
  const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false, depthTest: false });
  const s = new THREE.Mesh(g, m);
  scene.add(s);
  return s;
}
const front = makeSphere();
const back = makeSphere();
back.renderOrder = 1;

// heading (lambda) and elevation -> direction on the sphere, matching the texture's u/v
function dir(lambda, elev) {
  const phi = 2 * Math.PI * (0.5 + lambda / (2 * Math.PI));
  const theta = Math.PI / 2 - elev;
  return new THREE.Vector3(Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}

let lon = 0, lat = 0, fov = 75, fovMin = 35;
const loader = new THREE.TextureLoader();
const cache = new Map();
function texture(url) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((res, rej) => loader.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      res(t);
    }, undefined, rej)));
  }
  return cache.get(url);
}
// low-power devices get the small image; a strong GPU gets the sharp one
const strong = !small && renderer.capabilities.maxTextureSize >= 8192 && (!navigator.deviceMemory || navigator.deviceMemory >= 8);
const imgFor = (v) => (small && v.imgSmall) ? v.imgSmall : (strong && v.imgLarge) ? v.imgLarge : v.img;
if (data.hint) $('hint').textContent = data.hint;
if (data.home) { const h = $('home'); h.href = data.home; h.hidden = false; }

// ---------- hotspots ----------
const hots = [];
function clearHots() { hots.splice(0).forEach((h) => h.el.remove()); }
function buildHots(v) {
  clearHots();
  for (const id of v.links || []) {
    const t = views.get(id);
    if (!t) continue;
    const dx = t.x - v.x, dy = t.y - v.y;
    const d = Math.hypot(dx, dy);
    const lambda = Math.atan2(dx, dy);
    const elev = Math.atan2(-data.eye, d);           // the circle sits on the floor
    const el = document.createElement('button');
    el.className = 'hot';
    // name the room; add the spot only when this view links to several spots in that room
    const many = v.links.filter((n) => views.get(n)?.room === t.room).length > 1;
    const label = t.room === v.room ? t.label : many ? `${t.room} · ${t.label}` : t.room;
    el.dataset.label = label;
    el.setAttribute('aria-label', `Go to ${label}`);
    el.addEventListener('click', (e) => { e.stopPropagation(); go(id, lambda); });
    document.body.appendChild(el);
    hots.push({ el, vec: dir(lambda, elev).multiplyScalar(400), dist: d });
  }
}
function placeHots() {
  const w = innerWidth, h = innerHeight;
  for (const hot of hots) {
    const p = hot.vec.clone().project(camera);
    const facing = hot.vec.clone().normalize().dot(camera.getWorldDirection(new THREE.Vector3())) > 0.15;
    if (!facing || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) { hot.el.style.display = 'none'; continue; }
    hot.el.style.display = 'block';
    hot.el.style.left = `${(p.x + 1) / 2 * w}px`;
    hot.el.style.top = `${(1 - p.y) / 2 * h}px`;
    const s = Math.max(0.6, Math.min(1.1, 4 / hot.dist + 0.45));
    hot.el.style.transform = `scale(${s})`;
  }
}

// ---------- minimap ----------
const P = data.plan || { x0: 0, z0: 0, ppm: 1, w: 1, h: 1 };
if (!data.plan) $('map').remove();                               // plan image: x0/z0 at its top-left corner, ppm pixels per metre
const ar = P.h / P.w;
const toPlan = (x, y) => [((x - P.x0) * P.ppm / P.w) * 100, ((-y - P.z0) * P.ppm / P.h) * 100];
const svg = data.plan ? $('mapSvg') : document.createElementNS('http://www.w3.org/2000/svg', 'svg');
svg.setAttribute('viewBox', '0 0 100 ' + (100 * ar).toFixed(3));
const NS = 'http://www.w3.org/2000/svg';
const cone = document.createElementNS(NS, 'path'); cone.setAttribute('class', 'cone'); svg.appendChild(cone);
const pts = new Map();
for (const v of data.views) {
  const [px, py] = toPlan(v.x, v.y);
  const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'pt');
  const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'dot');
  c.setAttribute('cx', px); c.setAttribute('cy', py * ar); c.setAttribute('r', 1.9);
  const hit = document.createElementNS(NS, 'circle');
  hit.setAttribute('cx', px); hit.setAttribute('cy', py * ar); hit.setAttribute('r', 5); hit.setAttribute('fill', 'transparent');
  g.append(c, hit);
  g.addEventListener('click', () => go(v.id));
  svg.appendChild(g); pts.set(v.id, { g, px, py: py * ar });
}
function drawCone() {
  const p = pts.get(current?.id); if (!p) return;
  const lambda = THREE.MathUtils.degToRad(lon);
  const half = THREE.MathUtils.degToRad(Math.min(fov * camera.aspect, 110) / 2);
  const r = 9;
  const a1 = lambda - half, a2 = lambda + half;
  const pt = (a) => `${p.px + r * Math.sin(a)} ${p.py - r * Math.cos(a)}`;
  cone.setAttribute('d', `M${p.px} ${p.py} L${pt(a1)} A${r} ${r} 0 0 1 ${pt(a2)} Z`);
}
if (data.plan) $('mapToggle').addEventListener('click', () => $('map').classList.toggle('big'));

// ---------- room tabs ----------
const rooms = [];
for (const v of data.views) if (!rooms.find((r) => r.room === v.room)) rooms.push({ room: v.room, first: v.id });
for (const r of rooms) {
  const b = document.createElement('button');
  b.textContent = r.room; b.dataset.room = r.room;
  b.addEventListener('click', () => go(r.first));
  $('tabs').appendChild(b);
}

// ---------- navigation ----------
let current = null, fading = null, turning = null;
async function go(id, keepHeading) {
  const v = views.get(id); if (!v || v === current) return;
  const tex = await texture(imgFor(v));
  const first = !current, same = current && imgFor(current) === imgFor(v);
  current = v;
  if (same) {
    let to = v.heading ?? 0; while (to - lon > 180) to -= 360; while (to - lon < -180) to += 360;
    turning = { t0: performance.now(), lon0: lon, lat0: lat, lon1: to, lat1: v.pitch ?? 0 };
  } else if (first) {
    front.material.map = tex; front.material.needsUpdate = true;
  } else {
    back.material.map = front.material.map; back.material.opacity = 1; back.material.needsUpdate = true;
    front.material.map = tex; front.material.needsUpdate = true;
    fading = { t0: performance.now() };
  }
  if (!same) {
    lon = keepHeading !== undefined ? THREE.MathUtils.radToDeg(keepHeading) : v.heading ?? 0;
    lat = v.pitch ?? 0;
  }
  buildHots(v);
  for (const [k, p] of pts) p.g.classList.toggle('on', k === id);
  for (const b of $('tabs').children) {
    const on = b.dataset.room === v.room;
    b.classList.toggle('on', on);
    if (on) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }
  const rn = $('roomName'); rn.textContent = v.label; rn.classList.add('show');
  clearTimeout(go.t); go.t = setTimeout(() => rn.classList.remove('show'), 1400);
  history.replaceState(null, '', `#${id}`);
  // warm the neighbours
  (v.links || []).forEach((n) => views.get(n) && texture(imgFor(views.get(n))));
}

// ---------- input ----------
let drag = null;
const pointers = new Map();
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  turning = null;
  drag = { x: e.clientX, y: e.clientY, lon, lat, fov, pinch: null };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    drag.pinch = Math.hypot(a.x - b.x, a.y - b.y);
  }
  $('hint').classList.add('gone');
});
el.addEventListener('pointermove', (e) => {
  if (!drag || !pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && drag.pinch) {
    const [a, b] = [...pointers.values()];
    fov = THREE.MathUtils.clamp(drag.fov * drag.pinch / Math.hypot(a.x - b.x, a.y - b.y), fovMin, 95);
    return;
  }
  const k = fov / innerHeight;
  lon = drag.lon - (e.clientX - drag.x) * k;
  lat = THREE.MathUtils.clamp(drag.lat + (e.clientY - drag.y) * k, -80, 80);
});
const up = (e) => { pointers.delete(e.pointerId); if (!pointers.size) drag = null; };
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
el.addEventListener('wheel', (e) => { fov = THREE.MathUtils.clamp(fov * Math.exp(e.deltaY * 0.0012), fovMin, 95); e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') lon -= 6; if (e.key === 'ArrowRight') lon += 6;
  if (e.key === 'ArrowUp') lat = Math.min(80, lat + 5); if (e.key === 'ArrowDown') lat = Math.max(-80, lat - 5);
});
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ---------- loop ----------
function frame(now) {
  camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  camera.lookAt(dir(THREE.MathUtils.degToRad(lon), THREE.MathUtils.degToRad(lat)));
  if (turning) {
    const t = Math.min(1, (now - turning.t0) / 800), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    lon = turning.lon0 + (turning.lon1 - turning.lon0) * e; lat = turning.lat0 + (turning.lat1 - turning.lat0) * e;
    if (t >= 1) turning = null;
  }
  if (fading) {
    const t = Math.min(1, (now - fading.t0) / 450);
    back.material.opacity = 1 - t;
    back.visible = t < 1;
    if (t >= 1) fading = null;
  } else back.visible = false;
  renderer.render(scene, camera);
  placeHots(); drawCone();
  requestAnimationFrame(frame);
}

const startId = views.has(location.hash.slice(1)) ? location.hash.slice(1) : data.start || data.views[0].id;
await go(startId);
$('loader').classList.add('gone');
requestAnimationFrame(frame);
// Deep zoom: the room as a cube of tiles, sharper ones loading only where you look, so you can zoom in until the
// labels read. Then the click-to-open fridge, drawers and oven, drawn over the tiles. Both come from the CSL site.
if (data.deepZoom && new URLSearchParams(location.search).get('dz') !== '0') {
  const v = { sphere: front, brandTexture: new THREE.Texture(), renderer, scene, camera, dirty: true, start() {}, free: true };
  import('./js/deepzoom.js?v=1').then((m) => m.default(v)).then(() => { fovMin = 10; }).catch((e) => console.warn('deep zoom off:', e));
}
