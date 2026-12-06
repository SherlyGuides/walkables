// Vehicles for the street: cars, autos and a school bus, modelled from side profiles so they read as real
// vehicles (shaped bodies, glass cabins, wheels in arches, lights), and a little traffic that drives the roads.
// Local frame of every vehicle: +x is forward, +y up, the width runs along z.
import * as THREE from 'three';
import { mergeGeometries as mergeRaw } from 'three/addons/utils/BufferGeometryUtils.js';
// extruded shapes come unindexed: merge everything unindexed when they are mixed with boxes and cylinders
const mergeGeometries = (list) => mergeRaw(list.some((g) => !g.index) ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list);

const MAT = {
  glass: new THREE.MeshStandardMaterial({ color: '#1c2630', metalness: 0.6, roughness: 0.08, envMapIntensity: 1.5 }),
  dark: new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.7 }),
  tyre: new THREE.MeshStandardMaterial({ color: '#161616', roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.8, roughness: 0.3 }),
  head: new THREE.MeshStandardMaterial({ color: '#f4f1e6', emissive: '#fff6d8', emissiveIntensity: 0.35, roughness: 0.2 }),
  tail: new THREE.MeshStandardMaterial({ color: '#9b1d1d', emissive: '#7a0d0d', emissiveIntensity: 0.4, roughness: 0.3 }),
  plate: new THREE.MeshStandardMaterial({ color: '#f2f0e8', roughness: 0.6 }),
};
const paint = (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.32, envMapIntensity: 1.2 });

// a closed side profile [[x, y], ...] extruded across the width, corners rounded by a small bevel
function profile(pts, width, bevel = 0.05, round = []) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k <= pts.length; k++) {
    const p = pts[k % pts.length];
    if (round.includes(k % pts.length)) { const q = pts[(k + 1) % pts.length]; s.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    else s.lineTo(p[0], p[1]);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -(width - 2 * bevel) / 2); return g;
}
const boxAt = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
function wheel(r, w) {
  const g = new THREE.Group();
  const t = new THREE.CylinderGeometry(r, r, w, 20); t.rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, 12); rim.rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(r * 0.16, r * 0.16, w + 0.03, 8); hub.rotateX(Math.PI / 2);
  // five spokes so the wheel visibly turns
  const sp = []; for (let k = 0; k < 5; k++) { const b = new THREE.BoxGeometry(r * 0.12, r * 1.1, w + 0.02); b.rotateZ((k / 5) * Math.PI * 2); sp.push(b); }
  g.add(new THREE.Mesh(t, MAT.tyre), new THREE.Mesh(mergeGeometries([rim, hub]), MAT.rim), new THREE.Mesh(mergeGeometries(sp), MAT.dark));
  return g;
}
// Everything that is not paint or glass (tyres, rims, bumpers, lights, plates) is baked into one vertex-coloured
// mesh, so a whole vehicle costs three draw calls and the street can carry plenty of traffic.
const TRIM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
const tint = (geo, color) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function finish(g, parts, wheels) {
  const trim = [];
  for (const [list, mat] of parts) {
    if (!list.length) continue;
    if (mat === MAT.glass || !Object.values(MAT).includes(mat)) g.add(new THREE.Mesh(mergeGeometries(list), mat));
    else for (const geo of list) trim.push(tint(geo, mat.color));
  }
  for (const w of wheels) { w.updateMatrix(); for (const m of w.children) { const geo = m.geometry.clone(); geo.applyMatrix4(w.matrix); trim.push(tint(geo, m.material.color)); } }
  if (trim.length) g.add(new THREE.Mesh(mergeRaw(trim), TRIM));
  g.userData.wheels = [];
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---- cars: hatchback, sedan, SUV ----
const CAR = {
  hatch: { L: 3.8, W: 1.68, belt: 0.92, roof: 1.5, hoodEnd: 0.55, roofF: 0.2, roofR: -1.45, rearB: -1.72, trunk: -1.85, r: 0.3 },
  sedan: { L: 4.4, W: 1.74, belt: 0.92, roof: 1.45, hoodEnd: 0.75, roofF: 0.25, roofR: -0.95, rearB: -1.45, trunk: -2.15, r: 0.31 },
  suv: { L: 4.6, W: 1.85, belt: 1.12, roof: 1.78, hoodEnd: 0.85, roofF: 0.45, roofR: -2.05, rearB: -2.2, trunk: -2.25, r: 0.37 },
};
export function car(kind, color) {
  const c = CAR[kind], { L, W, belt, roof, r } = c, f = L / 2, bot = r * 0.95, g = new THREE.Group();
  const body = paint(color), bodyL = [], glassL = [], darkL = [], headL = [], tailL = [], plateL = [];
  // lower body: bumper, bonnet, waist, boot
  bodyL.push(profile([[-f, bot], [f, bot], [f, belt - 0.32], [f - 0.12, belt - 0.12], [c.hoodEnd, belt], [c.trunk, belt + 0.02], [-f, belt - 0.12]], W, 0.07, [3, 6]));
  // glass cabin, a little narrower, then a painted roof over it and the pillars between the windows
  const cab = [[c.hoodEnd + 0.05, belt - 0.02], [c.roofF, roof - 0.02], [c.roofR, roof - 0.02], [c.rearB, belt + 0.02]];
  glassL.push(profile(cab, W - 0.16, 0.03));
  bodyL.push(profile([[c.roofF - 0.06, roof - 0.06], [c.roofF + 0.02, roof], [c.roofR - 0.02, roof], [c.roofR + 0.06, roof - 0.06]], W - 0.12, 0.03));
  const pillar = (x0, y0, x1, y1) => { for (const s of [-1, 1]) { const len = Math.hypot(x1 - x0, y1 - y0), b = new THREE.BoxGeometry(len, 0.07, 0.02); b.rotateZ(Math.atan2(y1 - y0, x1 - x0)); b.translate((x0 + x1) / 2, (y0 + y1) / 2, s * (W / 2 - 0.075)); bodyL.push(b); } };
  pillar(cab[0][0], cab[0][1], cab[1][0], cab[1][1]); pillar(cab[2][0], cab[2][1], cab[3][0], cab[3][1]);
  const bx = (c.roofF + c.roofR) / 2 + 0.1; for (const s of [-1, 1]) bodyL.push(boxAt(0.09, roof - belt, 0.02, bx, (roof + belt) / 2, s * (W / 2 - 0.075)));
  // bumpers, grille, lights, plates, mirrors
  darkL.push(boxAt(0.12, 0.16, W - 0.1, f - 0.02, bot + 0.1, 0), boxAt(0.12, 0.16, W - 0.1, -f + 0.02, bot + 0.1, 0), boxAt(0.04, 0.14, W * 0.45, f + 0.02, belt - 0.3, 0));
  for (const s of [-1, 1]) {
    headL.push(boxAt(0.06, 0.1, 0.3, f - 0.05, belt - 0.2, s * (W / 2 - 0.25)));
    tailL.push(boxAt(0.06, 0.12, 0.28, -f + 0.03, belt - 0.12, s * (W / 2 - 0.22)));
    darkL.push(boxAt(0.12, 0.08, 0.14, c.hoodEnd - 0.05, belt + 0.08, s * (W / 2 + 0.06)));
  }
  plateL.push(boxAt(0.03, 0.12, 0.5, f + 0.05, bot + 0.2, 0), boxAt(0.03, 0.12, 0.5, -f - 0.05, bot + 0.25, 0));
  if (kind === 'suv') for (const s of [-1, 1]) darkL.push(boxAt(c.roofF - c.roofR - 0.3, 0.05, 0.05, (c.roofF + c.roofR) / 2, roof + 0.05, s * (W / 2 - 0.2)));
  // wheels sit in the arches: centre at their radius, outer face flush with the body side
  const ax = [f - 0.82 - (kind === 'suv' ? 0.05 : 0), -f + 0.78], wheels = [];
  for (const x of ax) for (const s of [-1, 1]) { const w = wheel(r, 0.2); w.position.set(x, r, s * (W / 2 - 0.08)); wheels.push(w); }
  // dark arch liners behind the wheels so the body does not look solid above them
  for (const x of ax) for (const s of [-1, 1]) { const a = new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.04, 16, 1, false, 0, Math.PI); a.rotateX(Math.PI / 2); a.rotateZ(Math.PI / 2); a.translate(x, r, s * (W / 2 + 0.005)); darkL.push(a); }
  g.userData.len = L; g.userData.r = r;
  return finish(g, [[bodyL, body], [glassL, MAT.glass], [darkL, MAT.dark], [headL, MAT.head], [tailL, MAT.tail], [plateL, MAT.plate]], wheels);
}

// ---- auto-rickshaw: green tub, yellow canopy, three wheels ----
export function auto() {
  const g = new THREE.Group(), L = 2.65, W = 1.3, f = L / 2;
  const green = paint('#2f7d4a'), yellow = paint('#f2c230'), bodyL = [], topL = [], darkL = [], headL = [];
  bodyL.push(profile([[-f + 0.1, 0.3], [f - 0.15, 0.3], [f, 0.55], [f - 0.05, 1.05], [f - 0.35, 1.1], [-0.2, 0.85], [-f + 0.05, 0.85]], W, 0.06, [2, 4]));
  // rear seat box and the canvas canopy over the cab
  bodyL.push(boxAt(0.9, 0.35, W - 0.1, -f + 0.55, 1.0, 0));
  topL.push(profile([[-f, 1.45], [f - 0.35, 1.45], [f - 0.15, 1.6], [f - 0.4, 1.82], [-f + 0.1, 1.82], [-f - 0.02, 1.7]], W + 0.04, 0.04, [3, 5]));
  for (const x of [f - 0.35, -f + 0.05]) for (const s of [-1, 1]) darkL.push(boxAt(0.05, 0.6, 0.05, x, 1.15, s * (W / 2 - 0.02)));
  darkL.push(boxAt(0.04, 0.5, W - 0.25, f - 0.18, 1.3, 0));   // windscreen frame
  headL.push(boxAt(0.06, 0.14, 0.18, f + 0.01, 0.8, 0));
  const wheels = [], r = 0.24;
  const w0 = wheel(r, 0.14); w0.position.set(f - 0.3, r, 0); wheels.push(w0);
  for (const s of [-1, 1]) { const w = wheel(r, 0.14); w.position.set(-f + 0.5, r, s * (W / 2 - 0.06)); wheels.push(w); }
  g.userData.len = L; g.userData.r = r;
  return finish(g, [[bodyL, green], [topL, yellow], [darkL, MAT.dark], [headL, MAT.head]], wheels);
}

// ---- school bus: yellow, brown waist band with the name, windows down both sides, door on the kerb (left) side ----
function busSide(L, H, door, flip) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * H / L);
  const g = c.getContext('2d'), sx = c.width / L, sy = c.height / H, Y = (y) => c.height - y * sy;
  if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.fillStyle = '#f2b81d'; g.fillRect(0, 0, c.width, c.height);
  // windows: a dark band with pillars, rounded corners
  const wy0 = 1.45, wy1 = 2.5, x0 = 0.35, x1 = L - 1.25;
  const n = Math.round((x1 - x0) / 1.05), step = (x1 - x0) / n;
  for (let k = 0; k < n; k++) {
    const a = x0 + k * step + 0.06, b = a + step - 0.12;
    if (door && k === n - 1) continue;
    g.fillStyle = '#1c2630'; g.beginPath(); g.roundRect(a * sx, Y(wy1), (b - a) * sx, (wy1 - wy0) * sy, 10); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(a * sx + 6, Y(wy1) + 6, (b - a) * sx * 0.4, (wy1 - wy0) * sy * 0.3);
    g.fillStyle = '#e8e3d6'; g.fillRect(a * sx, Y(wy0 + 0.46), (b - a) * sx, 5);   // sliding window rail
  }
  // waist band with the school's name
  g.fillStyle = '#5a3a22'; g.fillRect(0, Y(1.32), c.width, 0.3 * sy);
  g.fillStyle = '#5a3a22'; g.fillRect(0, Y(0.62), c.width, 0.12 * sy);
  g.save(); if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.fillStyle = '#fff4dc'; g.font = `700 ${Math.round(0.2 * sy)}px -apple-system, Segoe UI, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SCHOOL BUS  ·  KINDERGARTEN SCHOOL', c.width / 2, Y(1.17)); g.restore();
  // door near the front on the kerb side, driver's window on the other
  if (door) {
    const a = L - 1.2 - step + 0.1, b = L - 1.25;
    g.fillStyle = '#2a2f33'; g.fillRect(a * sx, Y(2.55), (b - a) * sx, 2.1 * sy);
    g.fillStyle = '#1c2630'; g.fillRect(a * sx + 8, Y(2.48), (b - a) * sx / 2 - 12, 0.95 * sy); g.fillRect(a * sx + (b - a) * sx / 2 + 4, Y(2.48), (b - a) * sx / 2 - 12, 0.95 * sy);
  }
  g.fillStyle = '#1c2630'; g.beginPath(); g.roundRect((L - 1.15) * sx, Y(2.5), 0.85 * sx, 1.0 * sy, 10); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function busEnd(W, H, front) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * H / W);
  const g = c.getContext('2d'), s = c.width / W, Y = (y) => c.height - y * s;
  g.fillStyle = '#f2b81d'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1c2630'; g.beginPath(); g.roundRect(0.12 * s, Y(front ? 2.35 : 2.5), (W - 0.24) * s, (front ? 1.0 : 0.9) * s, 14); g.fill();
  if (front) { g.fillStyle = '#c9c4b8'; g.fillRect(W / 2 * s - 2, Y(2.35), 4, 1.0 * s); }
  g.fillStyle = '#5a3a22'; g.fillRect(0, Y(front ? 2.72 : 1.32), c.width, 0.3 * s);
  g.fillStyle = '#fff4dc'; g.font = `700 ${Math.round(0.2 * s)}px -apple-system, Segoe UI, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SCHOOL BUS', c.width / 2, Y(front ? 2.57 : 1.17));
  if (front) { g.fillStyle = '#2a2a2a'; g.fillRect(0.7 * s, Y(1.0), (W - 1.4) * s, 0.35 * s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function bus() {
  const L = 8.2, W = 2.35, H = 3.05, f = L / 2, g = new THREE.Group(), lift = 0.42;
  const yellow = paint('#f2b81d'), bodyL = [], darkL = [], headL = [], tailL = [];
  // body: a tall box with a rounded roof edge and a slightly raked windscreen
  bodyL.push(profile([[-f, lift], [f, lift], [f, H - 0.25], [f, H], [f - 0.25, H], [-f + 0.25, H], [-f, H], [-f, H - 0.25]], W, 0.06, [3, 6]));
  const decal = (tex, w, h) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2 });
  const hH = H - lift - 0.12;
  // the side textures are drawn for heights measured from the ground; planes cover lift..H-0.12
  // facing +x the bus's left (kerb side, India drives on the left) is -z: that side carries the door; it is seen front-on-the-left
  const side = (door, s) => { const tex = busSide(L, H, door, s < 0); tex.offset.set(0, lift / H); tex.repeat.set(1, hH / H);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.3, hH), decal(tex)); p.position.set(0, lift + hH / 2, s * (W / 2 + 0.006)); if (s < 0) p.rotation.y = Math.PI; g.add(p); };
  side(false, 1); side(true, -1);
  const eH = H - lift - 0.3;
  const end = (isFront) => { const t = busEnd(W, H, isFront); t.offset.set(0, lift / H); t.repeat.set(1, eH / H);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, eH), decal(t)); m.rotation.y = isFront ? Math.PI / 2 : -Math.PI / 2; m.position.set(isFront ? f + 0.006 : -f - 0.006, lift + eH / 2, 0); g.add(m); };
  end(true); end(false);
  // bumpers, lights, mirrors, roof hatch
  darkL.push(boxAt(0.18, 0.3, W + 0.04, f + 0.06, lift + 0.12, 0), boxAt(0.15, 0.28, W + 0.04, -f - 0.05, lift + 0.12, 0), boxAt(0.6, 0.06, 0.6, -0.5, H + 0.03, 0));
  for (const s of [-1, 1]) {
    headL.push(boxAt(0.06, 0.18, 0.32, f + 0.07, 0.95, s * (W / 2 - 0.3)));
    tailL.push(boxAt(0.05, 0.3, 0.18, -f - 0.02, 1.0, s * (W / 2 - 0.2)));
    darkL.push(boxAt(0.05, 0.05, 0.4, f - 0.05, 2.3, s * (W / 2 + 0.2)), boxAt(0.06, 0.35, 0.16, f - 0.05, 2.1, s * (W / 2 + 0.38)));
  }
  const r = 0.48, wheels = [];
  for (const x of [f - 1.55, -f + 2.1]) for (const s of [-1, 1]) { const w = wheel(r, 0.3); w.position.set(x, r, s * (W / 2 - 0.12)); wheels.push(w); }
  for (const x of [f - 1.55, -f + 2.1]) for (const s of [-1, 1]) { const a = new THREE.CylinderGeometry(r + 0.07, r + 0.07, 0.04, 16, 1, false, 0, Math.PI); a.rotateX(Math.PI / 2); a.rotateZ(Math.PI / 2); a.translate(x, r, s * (W / 2 + 0.012)); darkL.push(a); }
  g.userData.len = L; g.userData.r = r;
  return finish(g, [[bodyL, yellow], [darkL, MAT.dark], [headL, MAT.head], [tailL, MAT.tail]], wheels);
}

// ---- traffic on the two roads: India drives on the left; the main road has right of way at the junction ----
export function traffic(scene, { road, cross, small, rnd }) {
  const midX = (road.x0 + road.x1) / 2, midZ = (cross.z0 + cross.z1) / 2, SPAN = small ? 260 : 340;
  const lanes = [
    { axis: 'z', dir: 1, at: midX + 2.3 }, { axis: 'z', dir: -1, at: midX - 2.3 },
    { axis: 'x', dir: 1, at: midZ - 1.7 }, { axis: 'x', dir: -1, at: midZ + 1.7 },
  ];
  const COLORS = ['#e9e7e2', '#c4c8cc', '#8e2f2f', '#2b2f36', '#e9e7e2', '#5b6f86', '#c4c8cc', '#3d5a45', '#b6582e', '#f1efe8'];
  const make = () => { const p = rnd(); if (p < 0.22) return auto(); const k = p < 0.55 ? 'hatch' : p < 0.82 ? 'sedan' : 'suv'; return car(k, COLORS[Math.floor(rnd() * COLORS.length)]); };
  const cars = [];
  lanes.forEach((ln, li) => {
    const n = Math.round((ln.axis === 'z' ? 10 : 5) * (small ? 0.6 : 1));
    for (let k = 0; k < n; k++) {
      const v = make(); v.rotation.y = ln.axis === 'z' ? -ln.dir * Math.PI / 2 : ln.dir > 0 ? 0 : Math.PI;
      const s = -SPAN + (2 * SPAN) * (k + rnd() * 0.5) / n;
      const vmax = (v.userData.len < 3 ? 8 : 11) + rnd() * 3;
      cars.push({ v, ln, li, s, speed: vmax * 0.8, vmax }); scene.add(v);
    }
  });
  // positions along each lane: s grows in the direction of travel
  const world = (c) => c.ln.axis === 'z' ? [c.ln.at, c.ln.dir * c.s] : [c.ln.dir * c.s, c.ln.at];
  const inJunction = (x, z, pad = 0) => x > road.x0 - pad && x < road.x1 + pad && z > cross.z0 - pad && z < cross.z1 + pad;
  // where each lane must stop before the junction (in s)
  const stopAt = (ln) => ln.axis === 'z' ? (ln.dir > 0 ? cross.z0 - 1.5 : -(cross.z1 + 1.5)) : (ln.dir > 0 ? road.x0 - 1.5 : -(road.x1 + 1.5));
  function update(dt) {
    dt = Math.min(dt, 0.1);
    const pos = cars.map(world);
    const crossInside = cars.some((c, i) => c.ln.axis === 'x' && inJunction(pos[i][0], pos[i][1], 0.5));
    const mainNear = cars.some((c, i) => c.ln.axis === 'z' && Math.abs(pos[i][1] - midZ) < 22 && (inJunction(pos[i][0], pos[i][1], 0.5) || (c.ln.dir * (midZ - pos[i][1]) > 0)));
    for (const c of cars) {
      let target = c.vmax;
      // follow the vehicle ahead in the same lane
      let gap = Infinity;
      for (const o of cars) if (o !== c && o.li === c.li && o.s > c.s) gap = Math.min(gap, o.s - c.s - (o.v.userData.len + c.v.userData.len) / 2);
      target = Math.min(target, Math.max(0, (gap - 2.5) * 1.1));
      // give way at the junction
      const stop = stopAt(c.ln), toStop = stop - (c.s + c.v.userData.len / 2);
      const mustWait = c.ln.axis === 'x' ? mainNear : crossInside;
      if (mustWait && toStop > -0.2 && toStop < 25) target = Math.min(target, Math.max(0, toStop * 0.9));
      const a = target > c.speed ? 2.2 : -7; c.speed = Math.max(0, c.ln && target > c.speed ? Math.min(target, c.speed + a * dt) : Math.max(target, c.speed + a * dt));
      c.s += c.speed * dt;
      if (c.s > SPAN) c.s -= 2 * SPAN;
      const [x, z] = world(c); c.v.position.set(x, c.ln.axis === 'z' ? 0.12 : 0.18, z);
      // far out where a lane loops back, vehicles shrink away instead of popping
      c.v.scale.setScalar(Math.min(1, Math.max(0.001, (SPAN - Math.abs(c.s)) / 30)));
    }
  }
  return { update, cars };
}
