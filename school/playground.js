// The kindergarten play area: rubber safety surfacing with a concrete edge, a swing set with chains, a slide tower
// with a ladder and roof, a see-saw, a roundabout, a sandpit and benches. All built here, no downloads.
import * as THREE from 'three';
import { mergeGeometries as mergeRaw } from 'three/addons/utils/BufferGeometryUtils.js';
// extruded shapes come unindexed: merge everything unindexed when they are mixed with boxes and cylinders
const mergeGeometries = (list) => mergeRaw(list.some((g) => !g.index) ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list);

const std = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function speckle(base, dots, n = 9000, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) { g.fillStyle = dots[i % dots.length]; const r = 0.6 + Math.random() * 1.1; g.fillRect(Math.random() * size, Math.random() * size, r, r); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// a cylinder between two points
function rod(a, b, r, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g;
}
const boxAt = (w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
// a rounded rectangle pad, lying on the ground
function pad(w, d, r, y, h) {
  const s = new THREE.Shape(), x0 = -w / 2, z0 = -d / 2;
  s.moveTo(x0 + r, z0); s.lineTo(x0 + w - r, z0); s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r); s.lineTo(x0 + w, z0 + d - r); s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
  s.lineTo(x0 + r, z0 + d); s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r); s.lineTo(x0, z0 + r); s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }); g.rotateX(Math.PI / 2); g.translate(0, y + h, 0);
  // planar uv in metres for the speckle texture
  const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 3, P.getZ(i) / 3);
  return g;
}

export function playground(scene, cx, cz) {
  const root = new THREE.Group(); root.position.set(cx, 0.1, cz); scene.add(root);
  const L = { red: [], yellow: [], blue: [], green: [], steel: [], chain: [], black: [], wood: [], concrete: [], sand: [] };
  const M = {
    red: std('#c4473a', 0.45), yellow: std('#f0b429', 0.45), blue: std('#2f78b4', 0.45), green: std('#4c9a5a', 0.5),
    steel: std('#9aa3aa', 0.35, 0.7), chain: std('#6d7278', 0.4, 0.8), black: std('#1e1f21', 0.8), wood: std('#9a6a3e', 0.75),
    concrete: std('#c9c4b9', 0.9), sand: new THREE.MeshStandardMaterial({ map: speckle('#d9c49a', ['#c8b07f', '#e8d6ad', '#b89c6a'], 14000), roughness: 1 }),
  };
  const add = (k, ...g) => L[k].push(...g);

  // rubber safety surfacing in two pads, each with a low concrete edge
  const rubber = (color, dots, w, d, x, z) => {
    const m = new THREE.Mesh(pad(w, d, 1.2, 0.06, 0.07), new THREE.MeshStandardMaterial({ map: speckle(color, dots, 16000), roughness: 0.95 }));
    m.position.set(x, 0, z); m.receiveShadow = true; root.add(m);
    const e = pad(w + 0.36, d + 0.36, 1.38, 0.03, 0.09); e.translate(x, 0, z); add('concrete', e);
  };
  rubber('#b4523f', ['#c8664f', '#93402f', '#d9785c'], 12.5, 11, 0, 9);      // slide and swings
  rubber('#3f8a63', ['#4f9d72', '#2f6e4d', '#6db58a'], 12.5, 8.5, 0, -2.5);  // roundabout and see-saw

  // swing set: A-frames at both ends, a top beam, three seats on chains
  { const z = 12.2, x0 = -3.6, x1 = 3.6, top = 2.45;
    for (const x of [x0, x1]) { add('blue', rod([x, 0.1, z - 1.15], [x, top, z], 0.06), rod([x, 0.1, z + 1.15], [x, top, z], 0.06)); add('blue', rod([x, 0.9, z - 0.73], [x, 0.9, z + 0.73], 0.035)); }
    add('red', rod([x0 - 0.15, top, z], [x1 + 0.15, top, z], 0.07, 12));
    for (const x of [-2.2, 0, 2.2]) {
      for (const dx of [-0.24, 0.24]) add('chain', rod([x + dx, top - 0.05, z], [x + dx, 0.5, z], 0.012, 5));
      add('black', boxAt(0.56, 0.05, 0.2, x, 0.48, z));
    }
  }
  // slide tower: four posts, a deck with guard panels, a pitched roof, a ladder up one side and a chute down the other
  { const x = -2.6, z = 6.6, s = 0.75, deck = 1.5, top = 2.55;
    for (const dx of [-s, s]) for (const dz of [-s, s]) add('yellow', boxAt(0.1, top, 0.1, x + dx, top / 2 + 0.05, z + dz));
    add('wood', boxAt(2 * s + 0.1, 0.08, 2 * s + 0.1, x, deck, z));
    add('red', boxAt(2 * s, 0.7, 0.04, x, deck + 0.42, z - s), boxAt(2 * s, 0.7, 0.04, x, deck + 0.42, z + s));
    add('blue', boxAt(0.04, 0.7, 2 * s, x - s, deck + 0.42, z));
    // roof
    for (const sg of [-1, 1]) { const g = new THREE.BoxGeometry(2 * s + 0.4, 0.05, 1.15); g.rotateX(sg * 0.55); g.translate(x, top + 0.27, z + sg * 0.48); add('red', g); }
    // ladder on the -z side, leaning out
    const lz0 = z - s - 1.0, lz1 = z - s;
    for (const dx of [-0.28, 0.28]) add('yellow', rod([x + dx, 0.05, lz0], [x + dx, deck + 0.6, lz1], 0.035));
    for (let k = 1; k <= 5; k++) { const t = k / 6; add('steel', rod([x - 0.28, 0.05 + t * (deck + 0.55), lz0 + t * 1.0], [x + 0.28, 0.05 + t * (deck + 0.55), lz0 + t * 1.0], 0.022, 6)); }
    // chute: a U-trough following a smooth curve from the deck edge down to a short run-out
    const n = 28, len = 3.6, prof = [[-0.36, 0.28], [-0.33, 0.04], [-0.2, 0], [0.2, 0], [0.33, 0.04], [0.36, 0.28]], pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x + s + t * len, e = Math.min(1, t / 0.82), h = 0.32 + (deck - 0.32) * (1 - e * e * (3 - 2 * e));
      for (const [pz, py] of prof) pos.push(px, h + py, z + pz);
    }
    const m = prof.length; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const ch = new THREE.BufferGeometry(); ch.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ch.setIndex(idx); ch.computeVertexNormals();
    const chute = new THREE.Mesh(ch, new THREE.MeshStandardMaterial({ color: '#f0b429', roughness: 0.35, side: THREE.DoubleSide })); chute.castShadow = chute.receiveShadow = true; root.add(chute);
    add('steel', rod([x + s + len * 0.55, 0.05, z - 0.3], [x + s + len * 0.55, 0.62, z - 0.3], 0.04), rod([x + s + len * 0.55, 0.05, z + 0.3], [x + s + len * 0.55, 0.62, z + 0.3], 0.04));
  }
  // see-saw
  { const x = -2.8, z = -2.5, tilt = 0.16;
    add('steel', rod([x, 0.08, z - 0.25], [x, 0.5, z], 0.05), rod([x, 0.08, z + 0.25], [x, 0.5, z], 0.05));
    add('yellow', boxAt(3.4, 0.07, 0.3, x, 0.55, z, 0, 0, tilt));
    for (const sg of [-1, 1]) { const hx = x + sg * 1.25, hy = 0.55 + Math.sin(tilt) * sg * 1.25;
      add('blue', boxAt(0.36, 0.08, 0.32, x + sg * 1.5, 0.6 + Math.sin(tilt) * sg * 1.5, z, 0, 0, tilt));
      add('red', rod([hx, hy, z - 0.12], [hx, hy + 0.35, z - 0.12], 0.025), rod([hx, hy, z + 0.12], [hx, hy + 0.35, z + 0.12], 0.025), rod([hx, hy + 0.35, z - 0.14], [hx, hy + 0.35, z + 0.14], 0.025)); }
  }
  // roundabout: a painted deck on a hub with grab rails
  { const x = 2.7, z = -2.5, R = 1.05;
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    ['#c4473a', '#f0b429', '#2f78b4', '#4c9a5a'].forEach((col, k) => { g.fillStyle = col; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 128, k * Math.PI / 2, (k + 1) * Math.PI / 2); g.fill(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.08, 40), [std('#5d6166', 0.5, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), std('#5d6166', 0.5, 0.4)]);
    disc.position.set(x, 0.32, z); disc.castShadow = disc.receiveShadow = true; root.add(disc);
    add('steel', rod([x, 0.06, z], [x, 0.3, z], 0.12), rod([x, 0.36, z], [x, 0.95, z], 0.04));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, ex = x + Math.cos(a) * (R - 0.1), ez = z + Math.sin(a) * (R - 0.1);
      add('steel', rod([ex, 0.36, ez], [ex, 0.75, ez], 0.025), rod([ex, 0.75, ez], [x, 0.95, z], 0.025)); }
  }
  // sandpit with a timber edge, outside the rubber pads
  { const x = 3.6, z = -10.6, w = 3.4, d = 3;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.sand); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.17, z); s.receiveShadow = true; root.add(s);
    add('wood', boxAt(w + 0.3, 0.25, 0.15, x, 0.13, z - d / 2), boxAt(w + 0.3, 0.25, 0.15, x, 0.13, z + d / 2), boxAt(0.15, 0.25, d, x - w / 2, 0.13, z), boxAt(0.15, 0.25, d, x + w / 2, 0.13, z));
  }
  // benches along the building side, facing the play equipment
  for (const z of [-1, 9]) { const x = -6.7;
    for (const dz of [-0.75, 0.75]) add('concrete', boxAt(0.4, 0.42, 0.1, x, 0.27, z + dz));
    for (let k = 0; k < 3; k++) add('wood', boxAt(0.12, 0.05, 1.8, x - 0.12 + k * 0.13, 0.5, z));
    add('wood', boxAt(0.05, 0.36, 1.8, x - 0.26, 0.78, z, 0, 0, -0.18));
  }
  for (const [k, list] of Object.entries(L)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), M[k]); m.castShadow = true; m.receiveShadow = true; root.add(m); }
  return root;
}
