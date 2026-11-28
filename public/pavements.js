// pavements.js - how high the raised pavement is at any point, so that people on foot stand on it and shop floors meet it.
// Pure math (no THREE).
const CELL = 8;

export function createPavements() {
  const grid = new Map(), key = (i, j) => i * 8192 + j;
  const file = tri => {
    const xs = tri.map(p => p[0]), zs = tri.map(p => p[2]);
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) {
      let l = grid.get(key(i, j)); if (!l) grid.set(key(i, j), l = []); l.push(tri);
    }
  };
  // the highest pavement over (x, z), or null where there is none
  function heightAt(x, z) {
    let best = null;
    for (const [a, b, c] of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const y = u * a[1] + v * b[1] + w * c[1]; if (best === null || y > best) best = y;
    }
    return best;
  }
  const api = {
    heightAt,
    // one slab: the four corners [x, y, z] in the order the mesh uses them
    add([a, b, c, d]) { file([a, b, c]); file([b, d, c]); },
    // raise each shop floor that the pavement would otherwise cover (a front: {y, fx, fz, ry, door, w}), and where the
    // pavement stops short of the shop, lay a slab up to the door. Returns the new slabs (four corners each)
    level(fronts) {
      const slabs = [];
      for (const f of fronts) {
        const s = Math.sin(f.ry), c = Math.cos(f.ry); let top = null;
        for (const lz of [0.7, 0.15, -0.6, -1.6]) for (const dx of [-1.5, 0, 1.5]) {
          const lx = f.door + dx, y = heightAt(f.fx + lx * c + lz * s, f.fz - lx * s + lz * c);
          if (y !== null && Math.abs(y - f.y) < 0.8 && (top === null || y > top)) top = y;
        }
        if (top !== null && top + 0.02 > f.y) f.y = top + 0.02;
        const at = (lx, lz, y) => [f.fx + lx * c + lz * s, y, f.fz - lx * s + lz * c];
        let gap = 0, far = null;
        for (let lz = 0.1; lz <= 4 && far === null; lz += 0.25) { const [x, , z] = at(f.door, lz, 0), y = heightAt(x, z); if (y !== null) { gap = lz; far = y; } }
        if (far === null || gap < 0.3 || Math.abs(far - f.y) > 0.6) continue;
        const h = f.w / 2, slab = [at(-h, gap + 0.25, far - 0.004), at(h, gap + 0.25, far - 0.004), at(-h, -0.3, f.y - 0.008), at(h, -0.3, f.y - 0.008)];
        slabs.push(slab);
      }
      for (const q of slabs) api.add(q);
      return slabs;
    },
  };
  return api;
}
