// signals.js - traffic lights: where they stand and what they show. Pure math, shared by the server, the traffic and the renderer.
// A signal stands where roads meet in town. Its colours are a function of the shared clock, so everyone sees the same ones.
import * as W from './world.js';

export const CYCLE = 24;                       // seconds: green 10, amber 2, then the other direction
export const STOP = 9.5;                       // stop line, metres before the middle of the junction
const GREEN = 10, AMBER = 2;
const URBAN = new Set(['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown', 'suburb', 'town', 'campus', 'port', 'resort']);

function roads() {
  const R = W.ROAD, main = []; for (let i = 0; i < R.N; i += 3) main.push({ x: R.X[i], z: R.Z[i] }); main.push(main[0]);
  return [{ pts: main, kind: 'main' }, ...W.SIDE_ROADS.map((pts, i) => ({ pts, kind: W.SIDE_ROADS.kinds[i] }))];
}
function build() {
  const all = roads(), CELL = 40, grid = new Map();
  all.forEach((r, k) => { for (let i = 0; i + 1 < r.pts.length; i++) { const key = Math.floor(r.pts[i].x / CELL) * 8192 + Math.floor(r.pts[i].z / CELL); let l = grid.get(key); if (!l) grid.set(key, l = []); l.push([k, i]); } });
  const segs = (x, z, fn) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) for (const [k, i] of grid.get(a * 8192 + b) || []) fn(k, all[k].pts[i], all[k].pts[i + 1]); };
  // places where two different roads cross or where one runs into another
  const meets = [];
  all.forEach((r, k) => { for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], end = i === 0 ? a : i + 2 === r.pts.length ? b : null;
    segs(a.x, a.z, (j, c, d) => { if (j === k) return; const ex = b.x - a.x, ez = b.z - a.z, fx = d.x - c.x, fz = d.z - c.z, den = ex * fz - ez * fx;
      if (j > k && Math.abs(den) > 0.4 * Math.hypot(ex, ez) * Math.hypot(fx, fz)) { const t = ((c.x - a.x) * fz - (c.z - a.z) * fx) / den, u = ((c.x - a.x) * ez - (c.z - a.z) * ex) / den; if (t >= 0 && t < 1 && u >= 0 && u < 1) meets.push({ x: a.x + ex * t, z: a.z + ez * t, k: [k, j] }); }
      if (end) { const u = Math.max(0, Math.min(1, ((end.x - c.x) * fx + (end.z - c.z) * fz) / (fx * fx + fz * fz || 1))), px = c.x + fx * u, pz = c.z + fz * u; if (Math.hypot(end.x - px, end.z - pz) < 7) meets.push({ x: px, z: pz, k: [k, j] }); } }); } });
  // keep the ones in town that involve a through road, well apart from each other and away from roundabouts
  const rank = m => Math.max(...m.k.map(k => (all[k].kind === 'main' ? 3 : all[k].kind === 'local' ? 0 : 2)));
  const rings = Object.values(W.ROUNDABOUTS), out = [];
  for (const m of meets.map((m, n) => ({ ...m, n })).sort((a, b) => rank(b) - rank(a) || a.n - b.n)) {
    const d = W.districtAt(m.x, m.z);
    if (!rank(m) || !d || !URBAN.has(d.kind) || W.parkAt(m.x, m.z) || W.carve(m.x, m.z) > 0.05) continue;
    if (rings.some(([x, z, r]) => Math.hypot(m.x - x, m.z - z) < r + 35) || out.some(s => Math.hypot(m.x - s.x, m.z - s.z) < 110)) continue;
    // the arms: every direction a road leaves the junction by
    const arms = [];
    segs(m.x, m.z, (k, c, e) => { for (const q of [c, e]) { const dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz); if (l < 12 || l > 24) continue; const ux = dx / l, uz = dz / l; if (!arms.some(a => a.x * ux + a.z * uz > 0.8)) arms.push({ x: ux, z: uz, kind: all[k].kind, y: q.y }); } });
    if (arms.length < 3) continue;
    const main = arms.slice().sort((a, b) => (b.kind !== 'local') - (a.kind !== 'local'))[0];
    out.push({ x: m.x, z: m.z, ax: main.x, az: main.z, arms, offset: (((Math.round(m.x) * 31 + Math.round(m.z) * 17) % CYCLE) + CYCLE) % CYCLE });
  }
  return out;
}
export const SIGNALS = build();

// the arms that get a zebra crossing: where two roads leave at a sharp angle only one does, or the stripes would pile up
export const crossingArms = s => s.arms.reduce((kept, a) => (kept.some(b => a.x * b.x + a.z * b.z > 0.45) ? kept : [...kept, a]), []);

// which of the two phases a car heading (dx, dz) belongs to
export const groupOf = (s, dx, dz) => (Math.abs(dx * s.ax + dz * s.az) > 0.7 ? 0 : 1);
const into = (s, group, t) => (((t + s.offset - group * CYCLE / 2) % CYCLE) + CYCLE) % CYCLE;        // seconds since this direction turned green
export function stateOf(s, group, t) { const u = into(s, group, t); return u < GREEN ? 'green' : u < GREEN + AMBER ? 'amber' : 'red'; }
// how long a driver arriving at time t stands before setting off (they do not set off into the last moments of a green)
export function waitAt(s, group, t) { const u = into(s, group, t); return u < GREEN - 2 ? 0 : CYCLE - u + 0.6; }
// signals a road polyline passes through: [{s (distance along it), sig}]
export function stopsOn(pts, reach = 7) {
  const out = [];
  for (const sig of SIGNALS) {
    let best = reach, at = 0;
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if (Math.abs(a.x - sig.x) > 40 || Math.abs(a.z - sig.z) > 40) continue;
      const ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((sig.x - a.x) * ex + (sig.z - a.z) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(sig.x - a.x - ex * u, sig.z - a.z - ez * u);
      if (d < best) { best = d; at = a.s + (b.s - a.s) * u; } }
    if (best < reach) out.push({ s: at, sig });
  }
  return out.sort((a, b) => a.s - b.s);
}
