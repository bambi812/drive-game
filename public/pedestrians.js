// pedestrians.js - the people on the pavements and the zebra crossings. Pure math (no THREE). Where each one is depends
// only on the shared clock, so every player sees the same people without any network traffic.
import * as W from './world.js';
import { SIGNALS, groupOf, stateOf, crossingArms, CYCLE } from './signals.js';

const SPACING = { downtown: 16, shopping: 15, food: 15, oldtown: 17, casino: 18, business: 24, campus: 28, resort: 32, town: 48, village: 60, suburb: 70, ski: 60, desert: 90, port: 90, villas: 110 };
const CELL = 60, key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);

// walks: stretches of pavement, each a list of {x, y, z} points
export function createPedestrians(walks) {
  let seed = 2024; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = new Map(), file = p => { const k = key(p.mx, p.mz); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(p); };
  for (const pts of walks) {
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const len = s[s.length - 1]; if (len < 8) continue;
    // long pavements are cut into stretches, so that a person never strays far from where we look for them
    for (let from = 0; from < len - 8; from += 50) {
      const to = Math.min(len, from + 50), mid = pts[Math.min(pts.length - 1, s.findIndex(v => v >= (from + to) / 2))], d = W.districtAt(mid.x, mid.z, 1.05), gap = d && SPACING[d.kind]; if (!gap) continue;
      const n = Math.floor((to - from) / gap + rnd());
      for (let k = 0; k < n; k++) file({ pts, s, from, to, mx: mid.x, mz: mid.z, v: 0.9 + rnd() * 0.7, o: rnd() * 1000, lat: (rnd() - 0.5) * 0.9, look: (rnd() * 1000) | 0, height: 0.93 + rnd() * 0.12 });
    }
  }
  // people waiting at the lights and crossing while the cars stand
  for (const sig of SIGNALS) for (const arm of crossingArms(sig)) {
    const rx = arm.z, rz = -arm.x, wide = W.roadQuery(sig.x + arm.x * 7.4, sig.z + arm.z * 7.4, 8).d < 3 ? 7 : 6.2, group = groupOf(sig, -arm.x, -arm.z);
    // when, within a cycle, this arm's cars turn red
    let red = 0; for (let t = 0; t < CYCLE * 2; t += 0.1) if (stateOf(sig, group, t) === 'red' && stateOf(sig, group, t - 0.1) !== 'red') { red = t % CYCLE; break; }
    const redFor = CYCLE / 2;
    for (let k = 0; k < 2; k++) {
      if (rnd() < 0.45) continue;
      const along = 7.4 + (k ? 0.7 : -0.7), end = side => ({ x: sig.x + arm.x * along + rx * side * wide, y: arm.y, z: sig.z + arm.z * along + rz * side * wide });
      file({ cross: true, a: end(k ? 1 : -1), b: end(k ? -1 : 1), red: red + 0.4 + rnd() * 1.2, v: (2 * wide) / (redFor - 3), mx: sig.x, mz: sig.z, o: 0, lat: 0, look: (rnd() * 1000) | 0, height: 0.93 + rnd() * 0.12 });
    }
  }

  // where one person is at shared time t. Fills and returns `o`: x, y, z, fx, fz (facing), v (speed), step (metres walked)
  function where(p, t, o) {
    if (p.cross) {
      const dx = p.b.x - p.a.x, dz = p.b.z - p.a.z, len = Math.hypot(dx, dz), took = len / p.v;
      // one crossing per cycle, there and back again in the next one
      const n = Math.floor((t - p.red) / CYCLE), u = t - p.red - n * CYCLE, back = ((n % 2) + 2) % 2 === 1, going = u < took, f = going ? u / took : 1, g = back ? 1 - f : f, dir = back ? -1 : 1;
      o.x = p.a.x + dx * g; o.y = p.a.y; o.z = p.a.z + dz * g; o.fx = (dx / len) * dir; o.fz = (dz / len) * dir; o.v = going ? p.v : 0; o.step = going ? u * p.v : 0;
      return o;
    }
    const span = p.to - p.from, walked = t * p.v + p.o, m = ((walked % (2 * span)) + 2 * span) % (2 * span), back = m > span, at = p.from + (back ? 2 * span - m : m);
    let lo = 0, hi = p.s.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.s[mid] <= at) lo = mid; else hi = mid; }
    const a = p.pts[lo], b = p.pts[hi], l = p.s[hi] - p.s[lo] || 1, f = (at - p.s[lo]) / l, dir = back ? -1 : 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    o.x = a.x + (b.x - a.x) * f - tz * p.lat; o.y = a.y + (b.y - a.y) * f; o.z = a.z + (b.z - a.z) * f + tx * p.lat; o.fx = tx * dir; o.fz = tz * dir; o.v = p.v; o.step = walked;
    return o;
  }

  // the people filed within `range` of a point
  function near(x, z, range) {
    const out = [], r = range + 40;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const p of grid.get(i * 8192 + j) || []) out.push(p);
    return out;
  }
  return { where, near, all: () => [...grid.values()].flat() };
}
