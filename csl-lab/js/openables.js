// Click-to-open items in the lab panorama: the fridge, the food-processing counter drawers, the oven (switches on).
// Each item has an "open" re-render of just the part of the cube faces it changes (same camera, same pixel grid,
// built by lab3d/blender-render/open_state.py + render_patches.py, packed by lab3d/tools/build-openables.py).
// Clicking an item fades its patches in over the deep-zoom tiles; clicking again fades them out.
// Click areas are ray-cast masks (hitmask.py), so things standing in front of an item (the table, the cake) don't open it.
// Loaded by deepzoom.js once the tiles are up; draws in the same three.js scene, above the tiles, below the school sign.

const BASE = new URL('../dz/open/', import.meta.url);
const FACES = {
  px: [[1, 0, 0], [0, 1, 0]], nx: [[-1, 0, 0], [0, 1, 0]], pz: [[0, 0, 1], [0, 1, 0]],
  nz: [[0, 0, -1], [0, 1, 0]], py: [[0, 1, 0], [0, 0, -1]], ny: [[0, -1, 0], [0, 0, 1]],
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toViewer = (p) => [p[2], p[1], -p[0]];
const toLab = (q) => [-q[2], q[1], q[0]];
const FADE_MS = 260, TAP_PX = 6, TAP_MS = 600, R = 100;

export default async function openables(v) {
  const info = await fetch(new URL('open.json', BASE), { cache: 'no-store' }).then((r) => r.json());
  const V = info.v ? `?v=${info.v}` : '';
  const H = info.face / 2;
  const Mesh = v.sphere.constructor, Material = v.sphere.material.constructor;
  const Geometry = Object.getPrototypeOf(v.sphere.geometry.constructor);
  const Attr = v.sphere.geometry.attributes.position.constructor, Texture = v.brandTexture.constructor;
  const canvas = v.renderer.domElement, el = canvas.parentElement || canvas;

  const decode = (masks) => masks.map((m) => ({ ...m, bits: Uint8Array.from(atob(m.bits), (c) => c.charCodeAt(0)) }));
  const items = info.items.map((it) => ({
    ...it, open: false, fade: 0, meshes: null, loading: null, exclIds: it.excl, excl: [],
    hit: { closed: decode(it.hit.closed), open: decode(it.hit.open) },
  }));
  // items whose patches overlap can't both be open: the later patch would paint the other one shut
  const overlap = (a, b) => a.patches.some((p) => b.patches.some((q) => p.face === q.face &&
    p.x0 < q.x0 + q.w && q.x0 < p.x0 + p.w && p.y0 < q.y0 + q.h && q.y0 < p.y0 + p.h));
  // open.json lists which items paint the same pixels; older files without the list fall back to rectangle overlap
  for (const a of items) for (const b of items) {
    if (a !== b && (a.exclIds ? a.exclIds.includes(b.id) : overlap(a, b))) a.excl.push(b);
  }
  const tip = (it) => `${(it.verbs || ['Open', 'Close'])[it.open ? 1 : 0]} the ${it.label.toLowerCase()}`;

  // a flat quad on the cube face over face pixels x0..x0+w, y0..y0+h (same corner maths as the deep-zoom tiles)
  const quad = (p, img) => {
    const [f, u] = FACES[p.face], r = cross(f, u), fv = toViewer(f), pos = [];
    for (const [x, y] of [[p.x0, p.y0], [p.x0 + p.w, p.y0], [p.x0, p.y0 + p.h], [p.x0 + p.w, p.y0 + p.h]]) {
      const a = x / H - 1, b = 1 - y / H;
      const d = toViewer([f[0] + r[0] * a + u[0] * b, f[1] + r[1] * a + u[1] * b, f[2] + r[2] * a + u[2] * b]);
      const s = R / dot(d, fv); pos.push(d[0] * s, d[1] * s, d[2] * s);
    }
    const g = new Geometry();
    g.setAttribute('position', new Attr(new Float32Array(pos), 3));
    g.setAttribute('uv', new Attr(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    g.setIndex([0, 2, 1, 2, 3, 1]);
    const t = new Texture(img);
    t.colorSpace = 'srgb'; t.anisotropy = Math.min(8, v.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    const m = new Mesh(g, new Material({ map: t, side: 2, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    m.renderOrder = 0;          // tiles are -100..-90, the school sign is 5
    m.visible = false;
    return m;
  };
  const load = (it) => it.loading || (it.loading = Promise.all(it.patches.map((p) => {
    const img = new Image(); img.decoding = 'async'; img.crossOrigin = 'anonymous';
    img.src = new URL(`${p.src}${V}`, BASE).href;
    return img.decode().then(() => quad(p, img));
  })).then((meshes) => { it.meshes = meshes; for (const m of meshes) v.scene.add(m); }).catch((e) => { it.loading = null; throw e; }));

  // fades
  let animating = false;
  const tick = () => {
    const now = performance.now(); let busy = false;
    for (const it of items) {
      if (!it.meshes) continue;
      const goal = it.open ? 1 : 0;
      if (it.fade !== goal) {
        const step = (now - (it.last || now)) / FADE_MS || 0.016 / (FADE_MS / 1000);
        it.fade = goal > it.fade ? Math.min(goal, it.fade + step) : Math.max(goal, it.fade - step);
        busy = true;
      }
      it.last = now;
      const o = it.fade * it.fade * (3 - 2 * it.fade);
      for (const m of it.meshes) { m.material.opacity = o; m.visible = o > 0; }
    }
    v.dirty = true; v.start();
    if (busy) requestAnimationFrame(tick); else { animating = false; for (const it of items) it.last = 0; }
  };
  const animate = () => { if (!animating) { animating = true; requestAnimationFrame(tick); } };

  const toggle = (it) => {
    const opening = !it.open;
    if (opening) for (const o of it.excl) o.open = false;
    it.open = opening;
    if (it.meshes) animate(); else load(it).then(animate).catch((e) => { it.open = false; console.warn('open patch failed', e); });
  };

  // screen point -> face pixel -> item under it
  const pick = (cx, cy) => {
    const rc = canvas.getBoundingClientRect(), cam = v.camera;
    if (!cam || !rc.width) return null;
    const x = ((cx - rc.left) / rc.width) * 2 - 1, y = 1 - ((cy - rc.top) / rc.height) * 2;
    const e = cam.matrixWorld.elements, tv = Math.tan((cam.fov * Math.PI) / 360);
    const sx = x * tv * cam.aspect, sy = y * tv;
    const d = toLab([e[0] * sx + e[4] * sy - e[8], e[1] * sx + e[5] * sy - e[9], e[2] * sx + e[6] * sy - e[10]]);
    let face = null, best = -1;
    for (const k of Object.keys(FACES)) { const s = dot(d, FACES[k][0]); if (s > best) { best = s; face = k; } }
    const [f, u] = FACES[face], r = cross(f, u);
    const px = H + (H * dot(d, r)) / best, py = H - (H * dot(d, u)) / best;
    for (const it of items) {
      for (const m of it.hit[it.open ? 'open' : 'closed']) {
        if (m.face !== face) continue;
        const c = Math.floor((px - m.x0) / m.step), rr = Math.floor((py - m.y0) / m.step);
        if (c < 0 || rr < 0 || c >= m.w || rr >= m.h) continue;
        const k = rr * m.w + c;
        if (m.bits[k >> 3] & (1 << (k & 7))) return it;
      }
    }
    return null;
  };

  // a tap (not a drag) in explore mode toggles the item under it; hover shows a hand and preloads the patch
  const downs = new Map();
  el.addEventListener('pointerdown', (e) => downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), multi: downs.size > 0 }), true);
  const up = (e) => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId);
    if (!d || e.type !== 'pointerup' || d.multi || downs.size) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_PX || performance.now() - d.t > TAP_MS) return;
    if (!v.free) return;
    const it = pick(e.clientX, e.clientY);
    if (it) toggle(it);
  };
  el.addEventListener('pointerup', up, true);
  el.addEventListener('pointercancel', up, true);
  let hovered = null, pending = false, lastMove = null;
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    lastMove = e;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const it = v.free && !downs.size ? pick(lastMove.clientX, lastMove.clientY) : null;
      if (it === hovered) return;
      hovered = it;
      canvas.style.cursor = it ? 'pointer' : '';
      canvas.title = it ? tip(it) : '';
      if (it) load(it).catch(() => {});
    });
  });
  // keep the tooltip right after a click
  el.addEventListener('pointerup', () => requestAnimationFrame(() => {
    if (hovered) canvas.title = tip(hovered);
  }));
  v.openables = { items, toggle: (id) => { const it = items.find((i) => i.id === id); if (it) toggle(it); } };
}
