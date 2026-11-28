// interiors.js - the furnished room behind every shop window in town. One interior is modelled per kind of shop (by the
// promenade's furniture) and copied into the nearest shops the camera can see; the others keep a painted front. On foot
// every one of them can be walked into: the room's local frame has x along the front, z out of the door, 0 at the front.
import * as THREE from 'three';

const CELL = 50;

// fronts: [{x, y, z, ry, sx, sz, kind, fx, fz, w, depth, door, gap, hide(), show()}]   template(kind) -> {meshes, hits}
export function createInteriors({ scene, template, fronts }) {
  const grid = new Map(), key = (i, j) => i * 8192 + j;
  for (const f of fronts) { const k = key(Math.floor(f.fx / CELL), Math.floor(f.fz / CELL)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(f); }
  const parts = new Map(), pool = new Map(), active = new Map(), dir = new THREE.Vector3();
  let last = -1e9;

  const model = kind => { let p = parts.get(kind); if (!p) parts.set(kind, p = template(kind)); return p; };
  const local = (f, x, z) => { const dx = x - f.fx, dz = z - f.fz, s = Math.sin(f.ry), c = Math.cos(f.ry); return [dx * c - dz * s, dx * s + dz * c]; };
  const toWorld = (f, lx, lz, out) => { const s = Math.sin(f.ry), c = Math.cos(f.ry); out.x = f.fx + lx * c + lz * s; out.z = f.fz - lx * s + lz * c; };
  // within the walls, or in the doorway just outside
  const holds = (f, x, z, y) => { if (y !== undefined && Math.abs(y - f.y) > 1.5) return false; const [lx, lz] = local(f, x, z);
    return Math.abs(lx) < f.w / 2 - 0.05 && lz > -f.depth && (lz <= 0 || (lz < 1 && Math.abs(lx - f.door) < f.gap / 2 - 0.2)); };
  let was = null;
  function at(x, z, y) {
    if (was && holds(was, x, z, y)) return was;
    const i0 = Math.floor(x / CELL), j0 = Math.floor(z / CELL);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const f of grid.get(key(i, j)) || []) if (Math.abs(f.fx - x) < 14 && Math.abs(f.fz - z) < 14 && holds(f, x, z, y)) return (was = f);
    return null;
  }
  // push a walker of radius r out of the furniture and keep them inside the walls, except through the door
  function push(f, p, r) {
    let [lx, lz] = local(f, p.x, p.z);
    for (const o of model(f.kind).hits) {
      const dx = lx - o.x * f.sx, dz = lz - (-0.1 - (5.3 - o.z) * f.sz);
      if (o.r !== undefined) { const need = o.r * Math.min(f.sx, f.sz) + r * 0.8, d = Math.hypot(dx, dz); if (d < need && d > 1e-4) { lx += dx / d * (need - d); lz += dz / d * (need - d); } }
      else { const ox = o.hw * f.sx + r * 0.8 - Math.abs(dx), oz = o.hd * f.sz + r * 0.8 - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) lx += Math.sign(dx || 1) * ox; else lz += Math.sign(dz || 1) * oz; } }
    }
    const side = f.w / 2 - 0.12 - r; lx = Math.max(-side, Math.min(side, lx)); lz = Math.max(lz, -f.depth + 0.2 + r);
    if (Math.abs(lx - f.door) > f.gap / 2 - 0.22) lz = Math.min(lz, -0.07 - r);
    toWorld(f, lx, lz, p);
  }
  // the camera stays between the side walls and under the ceiling; it may hang back outside the window
  function keepIn(f, pos) {
    let [lx, lz] = local(f, pos.x, pos.z);
    lx = Math.max(-f.w / 2 + 0.3, Math.min(f.w / 2 - 0.3, lx)); lz = Math.max(-f.depth + 0.45, Math.min(2.2, lz));
    toWorld(f, lx, lz, pos); pos.y = Math.min(pos.y, f.y + (lz > -0.35 ? 2.6 : 3.4));
  }
  const floorAt = (x, z) => { const f = at(x, z); return f ? f.y : null; };

  function room(kind) {
    const spare = pool.get(kind)?.pop(); if (spare) return spare;
    const g = new THREE.Group();
    for (const p of model(kind).meshes) g.add(new THREE.Mesh(p.geo, p.mat));
    scene.add(g); return g;
  }
  function release(f, g) { g.visible = false; let l = pool.get(g.userData.kind); if (!l) pool.set(g.userData.kind, l = []); l.push(g); f.show(); active.delete(f); }

  return {
    at, push, keepIn, floorAt,
    get shown() { return active.size; },
    // here: the shop the player is standing in, if any
    update(camera, draw, now, here = null) {
      if (now - last < 120) return;
      last = now;
      const c = camera.position, range = 60 * draw, max = Math.max(5, Math.round(10 * Math.min(1.3, draw))), n = Math.ceil(range / CELL);
      camera.getWorldDirection(dir);
      const i0 = Math.floor(c.x / CELL), j0 = Math.floor(c.z / CELL), found = [];
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) for (const f of grid.get(key(i, j)) || []) {
        const dx = f.fx - c.x, dz = f.fz - c.z, d = Math.hypot(dx, dz);
        if (f === here) continue;
        if (d > range || c.y - f.y > 60) continue;
        if (-(dx * Math.sin(f.ry) + dz * Math.cos(f.ry)) < -1) continue;                       // we are behind this shop
        const ahead = dx * dir.x + dz * dir.z; if (d > 16 && ahead < d * 0.35) continue;       // off to the side or behind the camera
        found.push([active.has(f) ? d * 0.85 : d, f]);
      }
      found.sort((a, b) => a[0] - b[0]);
      const want = new Set(found.slice(0, max).map(e => e[1])); if (here) want.add(here);
      for (const [f, g] of active) if (!want.has(f)) release(f, g);
      let made = false;
      for (const f of want) {
        if (active.has(f)) continue;
        if (!parts.has(f.kind)) { if (made && f !== here) continue; made = true; model(f.kind); }      // model one new kind at a time
        const g = room(f.kind); g.userData.kind = f.kind; g.visible = true; g.position.set(f.x, f.y, f.z); g.rotation.y = f.ry; g.scale.set(f.sx, 1, f.sz);
        f.hide(); active.set(f, g);
      }
    },
  };
}
