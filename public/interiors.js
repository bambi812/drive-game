// interiors.js - the furnished room behind every shop window in town. One interior is modelled per kind of shop (by the
// promenade's furniture) and copied into the nearest shops the camera can see; the others keep a painted front.
import * as THREE from 'three';

const CELL = 50;

// fronts: [{x, y, z, ry, sx, sz, kind, fx, fz, hide(), show()}]   template(kind) -> [{geo, mat}]
export function createInteriors({ scene, template, fronts }) {
  const grid = new Map(), key = (i, j) => i * 8192 + j;
  for (const f of fronts) { const k = key(Math.floor(f.fx / CELL), Math.floor(f.fz / CELL)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(f); }
  const parts = new Map(), pool = new Map(), active = new Map(), dir = new THREE.Vector3();
  let last = -1e9;

  function room(kind) {
    const spare = pool.get(kind)?.pop(); if (spare) return spare;
    const g = new THREE.Group();
    for (const p of parts.get(kind)) g.add(new THREE.Mesh(p.geo, p.mat));
    scene.add(g); return g;
  }
  function release(f, g) { g.visible = false; let l = pool.get(g.userData.kind); if (!l) pool.set(g.userData.kind, l = []); l.push(g); f.show(); active.delete(f); }

  return {
    get shown() { return active.size; },
    update(camera, draw, now) {
      if (now - last < 120) return;
      last = now;
      const c = camera.position, range = 70 * draw, max = Math.max(6, Math.round(14 * Math.min(1.3, draw))), n = Math.ceil(range / CELL);
      camera.getWorldDirection(dir);
      const i0 = Math.floor(c.x / CELL), j0 = Math.floor(c.z / CELL), found = [];
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) for (const f of grid.get(key(i, j)) || []) {
        const dx = f.fx - c.x, dz = f.fz - c.z, d = Math.hypot(dx, dz);
        if (d > range || c.y - f.y > 60) continue;
        if (-(dx * Math.sin(f.ry) + dz * Math.cos(f.ry)) < -1) continue;                       // we are behind this shop
        const ahead = dx * dir.x + dz * dir.z; if (d > 16 && ahead < d * 0.35) continue;       // off to the side or behind the camera
        found.push([active.has(f) ? d * 0.85 : d, f]);
      }
      found.sort((a, b) => a[0] - b[0]);
      const want = new Set(found.slice(0, max).map(e => e[1]));
      for (const [f, g] of active) if (!want.has(f)) release(f, g);
      let made = false;
      for (const f of want) {
        if (active.has(f)) continue;
        if (!parts.has(f.kind)) { if (made) continue; made = true; parts.set(f.kind, template(f.kind)); }      // model one new kind at a time
        const g = room(f.kind); g.userData.kind = f.kind; g.visible = true; g.position.set(f.x, f.y, f.z); g.rotation.y = f.ry; g.scale.set(f.sx, 1, f.sz);
        f.hide(); active.set(f, g);
      }
    },
  };
}
