// Deep-zoom background for the lab panorama (Street View style).
// The room is a cube of six faces, each cut into a pyramid of 512 px tiles (dz/<face>/<level>/<row>_<col>.jpg,
// built by lab3d/tools/build-deepzoom.py). Level 0 (six tiles, ~0.4 MB) shows the whole room at once; sharper
// tiles load only for the part of the room on screen, at the detail the current zoom needs.
// It draws inside the site's existing three.js viewer, behind the hotspots and the school-logo plane.

const BASE = new URL('../dz/', import.meta.url);
// forward + up of each face in lab coordinates (as rendered by lab3d/tools/render-deepzoom.mjs)
const FACES = {
  px: [[1, 0, 0], [0, 1, 0]], nx: [[-1, 0, 0], [0, 1, 0]], pz: [[0, 0, 1], [0, 1, 0]],
  nz: [[0, 0, -1], [0, 1, 0]], py: [[0, 1, 0], [0, 0, -1]], ny: [[0, -1, 0], [0, 0, 1]],
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
// lab direction -> viewer direction (the teaching wall, lab -z, sits at viewer yaw 90)
const toViewer = (p) => [p[2], p[1], -p[0]];
const KEEP = 120;          // sharp tiles kept in GPU memory before the least recently seen are dropped
const PARALLEL = 6;        // tile downloads at once

export default async function deepZoom(v) {
  // info.json is always fetched fresh; its version stamp goes on every tile URL, so a re-rendered panorama
  // can never be mixed with tiles a browser cached from the previous one
  const info = await fetch(new URL('info.json', BASE), { cache: 'no-store' }).then((r) => r.json());
  const V = info.v ? `?v=${info.v}` : '';
  const MAXL = info.levels - 1;
  // three.js classes, taken from the viewer's own objects so we share its renderer
  const Mesh = v.sphere.constructor, Material = v.sphere.material.constructor;
  const Geometry = Object.getPrototypeOf(v.sphere.geometry.constructor);
  const Attr = v.sphere.geometry.attributes.position.constructor, Texture = v.brandTexture.constructor;
  const maxAniso = Math.min(8, v.renderer.capabilities.getMaxAnisotropy());

  const tiles = new Map();   // key -> { mesh, seen, level }
  const loading = new Set(), queue = [];
  let frameNo = 0, active = 0;

  // geometry of one tile: a flat quad on the cube face (cube faces are planar, so no distortion)
  const corner = (face, a, b) => {
    const [f, u] = FACES[face], r = cross(f, u);
    return norm(toViewer([f[0] + r[0] * a + u[0] * b, f[1] + r[1] * a + u[1] * b, f[2] + r[2] * a + u[2] * b]));
  };
  const span = (L, r, c) => {
    const n = 1 << L;
    return { a0: -1 + (2 * c) / n, a1: -1 + (2 * (c + 1)) / n, b0: 1 - (2 * r) / n, b1: 1 - (2 * (r + 1)) / n };
  };
  const makeMesh = (face, L, r, c, img) => {
    const { a0, a1, b0, b1 } = span(L, r, c), R = 100;
    const pts = [corner(face, a0, b0), corner(face, a1, b0), corner(face, a0, b1), corner(face, a1, b1)];
    // keep the quad flat: scale each corner back onto the face plane
    const [f] = FACES[face], fv = toViewer(f);
    const pos = [];
    for (const p of pts) { const d = p[0] * fv[0] + p[1] * fv[1] + p[2] * fv[2]; pos.push((p[0] / d) * R, (p[1] / d) * R, (p[2] / d) * R); }
    const g = new Geometry();
    g.setAttribute('position', new Attr(new Float32Array(pos), 3));
    g.setAttribute('uv', new Attr(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    g.setIndex([0, 2, 1, 2, 3, 1]);
    const t = new Texture(img);
    t.colorSpace = 'srgb'; t.anisotropy = maxAniso; t.needsUpdate = true;
    const m = new Mesh(g, new Material({ map: t, side: 2, depthTest: false, depthWrite: false }));
    m.renderOrder = -100 + L;   // coarse levels first; sharper tiles paint over them
    m.frustumCulled = true;
    return m;
  };

  const key = (face, L, r, c) => `${face}/${L}/${r}_${c}`;
  const load = (face, L, r, c, prio) => {
    const k = key(face, L, r, c);
    if (tiles.has(k) || loading.has(k)) return;
    loading.add(k); queue.push({ face, L, r, c, k, prio });
  };
  const pump = () => {
    queue.sort((a, b) => a.prio - b.prio);
    while (active < PARALLEL && queue.length) {
      const job = queue.shift(); active++;
      const img = new Image(); img.decoding = 'async'; img.crossOrigin = 'anonymous';
      img.src = new URL(`${job.face}/${job.L}/${job.r}_${job.c}.jpg${V}`, BASE).href;
      img.decode().then(() => {
        const mesh = makeMesh(job.face, job.L, job.r, job.c, img);
        tiles.set(job.k, { mesh, seen: frameNo, level: job.L });
        v.scene.add(mesh);
        v.dirty = true; v.start();
      }).catch(() => {}).finally(() => { loading.delete(job.k); active--; pump(); });
    }
  };

  // which tiles does the current view need?
  const centreDir = (face, L, r, c) => { const s = span(L, r, c); return corner(face, (s.a0 + s.a1) / 2, (s.b0 + s.b1) / 2); };
  const radius = (face, L, r, c) => {
    const s = span(L, r, c), m = centreDir(face, L, r, c);
    let best = 0;
    for (const [a, b] of [[s.a0, s.b0], [s.a1, s.b0], [s.a0, s.b1], [s.a1, s.b1]]) {
      const p = corner(face, a, b); best = Math.max(best, Math.acos(Math.min(1, p[0] * m[0] + p[1] * m[1] + p[2] * m[2])));
    }
    return best;
  };
  const geomCache = new Map();
  const tileGeom = (face, L, r, c) => {
    const k = key(face, L, r, c);
    if (!geomCache.has(k)) geomCache.set(k, { d: centreDir(face, L, r, c), rad: radius(face, L, r, c) });
    return geomCache.get(k);
  };

  const update = (camera) => {
    frameNo++;
    const e = camera.matrixWorld.elements, fwd = [-e[8], -e[9], -e[10]];
    const h = v.renderer.domElement.height || 800, fovR = (camera.fov * Math.PI) / 180;
    const halfDiag = Math.atan(Math.tan(fovR / 2) * Math.hypot(1, camera.aspect));
    // screen pixels per radian at the centre vs tile pixels per radian at a face centre (face size / 2)
    const need = h / 2 / Math.tan(fovR / 2);
    let L = 0;
    while (L < MAXL && (info.tile << L) / 2 < need * 0.85) L++;
    for (const face of Object.keys(FACES)) {
      // walk down the quadtree only where the view is
      const walk = (lv, r, c) => {
        const g = tileGeom(face, lv, r, c);
        const ang = Math.acos(Math.max(-1, Math.min(1, g.d[0] * fwd[0] + g.d[1] * fwd[1] + g.d[2] * fwd[2])));
        if (ang > g.rad + halfDiag) return;
        const t = tiles.get(key(face, lv, r, c));
        if (t) t.seen = frameNo;
        if (lv === L) { if (!t) load(face, lv, r, c, lv * 10 + ang); return; }
        if (!t && lv > 0) load(face, lv, r, c, lv * 10 + ang);
        for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) walk(lv + 1, r * 2 + dr, c * 2 + dc);
      };
      walk(0, 0, 0);
    }
    pump();
    // free GPU memory: drop the sharp tiles that have been off screen the longest
    const sharp = [...tiles.entries()].filter(([, t]) => t.level > 0);
    if (sharp.length > KEEP) {
      sharp.sort((a, b) => a[1].seen - b[1].seen);
      for (const [k, t] of sharp.slice(0, sharp.length - KEEP)) {
        if (t.seen === frameNo) break;
        v.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.map.dispose(); t.mesh.material.dispose(); tiles.delete(k);
      }
    }
  };

  // the six whole-room tiles first, then hand over from the flat panorama
  await Promise.all(Object.keys(FACES).map((face) => new Promise((res) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.src = new URL(`${face}/0/0_0.jpg${V}`, BASE).href;
    img.decode().then(() => {
      const mesh = makeMesh(face, 0, 0, 0, img);
      tiles.set(key(face, 0, 0, 0), { mesh, seen: 0, level: 0 }); v.scene.add(mesh); res();
    }).catch(res);
  })));
  if (tiles.size < 6) throw new Error('deep zoom tiles missing');
  v.sphere.visible = false;
  const render = v.renderer.render.bind(v.renderer);
  v.renderer.render = (scene, camera) => { if (scene === v.scene) update(camera); render(scene, camera); };
  v.dirty = true; v.start();
  // click-to-open fridge and drawers (patches drawn over these tiles)
  import('./openables.js?v=2').then((m) => m.default(v)).catch((e) => console.warn('openables off:', e));
}
