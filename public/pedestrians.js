// pedestrians.js - the people on the pavements and the zebra crossings. Pure math (no THREE). Where each one is and what
// they are doing depends only on the shared clock, so every player sees the same people without any network traffic.
// People differ: some stroll and stop (to look in a window, check a phone), some walk in twos and stop to talk, children
// walk beside a grown-up, a few run, and small groups stand chatting outside the shops.
import * as W from './world.js';
import { SIGNALS, groupOf, stateOf, crossingArms, CYCLE } from './signals.js';
import { ownerAt } from './citizens.js';

// metres of pavement per person (or pair)
const SPACING = { downtown: 9, shopping: 8, food: 8, oldtown: 10, casino: 10, business: 13, campus: 16, resort: 18, town: 28, village: 38, suburb: 42, ski: 38, desert: 70, port: 65, villas: 80 };
const LIVELY = new Set(['downtown', 'shopping', 'food', 'oldtown', 'casino', 'business', 'resort']);
const CELL = 60, key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);

// walks: stretches of pavement, each a list of {x, y, z, ox, oz (towards the buildings), wide}
export function createPedestrians(walks, waits = [], standing = []) {
  let seed = 2024; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = new Map(), file = p => { const k = key(p.mx, p.mz); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(p); };
  const person = extra => ({ look: (rnd() * 1000) | 0, height: 0.93 + rnd() * 0.12, phase: rnd() * 6.28, o: 0, lat: 0, ...extra });
  for (const pts of walks) {
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const len = s[s.length - 1]; if (len < 8) continue;
    // long pavements are cut into stretches, so that a person never strays far from where we look for them
    for (let from = 0; from < len - 8; from += 50) {
      const to = Math.min(len, from + 50), mid = pts[Math.min(pts.length - 1, s.findIndex(v => v >= (from + to) / 2))], d = W.districtAt(mid.x, mid.z, 1.05), gap = pts.kids ? 0 : pts.gap || (d && SPACING[d.kind]); if (pts.kids) { const lap = s[s.length - 1]; for (let k = 0; k < pts.kids; k++) file(person({ pts, s, from: 0, to: lap, mx: mid.x, mz: mid.z, v: 1.7 + rnd() * 1.4, o: rnd() * 1000, lat: (rnd() - 0.5) * 0.8, jog: true, height: 0.55 + rnd() * 0.18, go: 9 + rnd() * 20, rest: 1 + rnd() * 3, doing: 'look' })); break; }
      if (!gap) continue;
      const lively = !pts.family && LIVELY.has(d.kind), n = Math.floor((to - from) / gap + rnd()), room = mid.wide ? 1.5 : 0.55;
      for (let k = 0; k < n; k++) {
        const kind = rnd(), jog = kind < 0.06, pair = !jog && kind < (pts.family ? 0.8 : 0.34);
        const one = person({ pts, s, from, to, mx: mid.x, mz: mid.z, v: jog ? 2.6 + rnd() * 0.7 : 0.75 + rnd() * 0.85, o: rnd() * 1000, lat: (rnd() - 0.5) * 2 * room, jog,
          // walk for `go` seconds, then stand for `rest`
          go: 9 + rnd() * 34, rest: jog || rnd() < 0.3 ? 0 : 2.5 + rnd() * 9, doing: rnd() < 0.5 ? 'phone' : 'look' });
        file(one);
        if (pair) { const child = rnd() < (pts.family ? 0.65 : 0.22), aside = one.lat > 0 ? -0.55 : 0.55;
          one.doing = 'chat'; one.rest ||= 3 + rnd() * 5; one.mate = Math.sign(aside);
          file(person({ ...one, look: (rnd() * 1000) | 0, height: child ? 0.6 + rnd() * 0.12 : 0.93 + rnd() * 0.12, phase: one.phase, lat: one.lat + aside, mate: -Math.sign(aside) })); }
      }
      // a few friends standing and talking near the shop windows
      if (lively && mid.wide && rnd() < 0.45) {
        const at = pts[Math.min(pts.length - 1, s.findIndex(v => v >= from + rnd() * (to - from)))], out = 2.2 + rnd() * 0.8, cx = at.x + (at.ox || 0) * out, cz = at.z + (at.oz ?? 1) * out, size = rnd() < 0.65 ? 2 : 3, turn = rnd() * 6.28;
        for (let k = 0; k < size; k++) { const a = turn + k * 6.2832 / size; file(person({ stand: true, x: cx + Math.sin(a) * 0.55, y: at.y, z: cz + Math.cos(a) * 0.55, fx: -Math.sin(a), fz: -Math.cos(a), mx: cx, mz: cz, doing: k === 2 ? 'phone' : 'chat' })); }
      }
    }
  }
  // a few people waiting at each bus stop, under the shelter, watching the road
  for (const b of waits) {
    const rx = -b.fz, rz = b.fx, n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) { const a = -1.4 + k * 1.15 + rnd() * 0.3, out = 3.9 + rnd() * 0.4, x = b.x + b.fx * a + rx * out, z = b.z + b.fz * a + rz * out;
      file(person({ stand: true, x, y: b.y + 0.11, z, fx: -rx, fz: -rz, mx: x, mz: z, doing: rnd() < 0.45 ? 'phone' : 'look' })); }
  }
  // people standing about at set places (in the park)
  for (const w of standing) file(person({ stand: true, ...w, height: w.height * (0.95 + rnd() * 0.1), mx: w.x, mz: w.z }));
  // people waiting at the lights and crossing while the cars stand
  for (const sig of SIGNALS) for (const arm of crossingArms(sig)) {
    const rx = arm.z, rz = -arm.x, wide = W.roadQuery(sig.x + arm.x * 7.4, sig.z + arm.z * 7.4, 8).d < 3 ? 7 : 6.2, group = groupOf(sig, -arm.x, -arm.z);
    // when, within a cycle, this arm's cars turn red
    let red = 0; for (let t = 0; t < CYCLE * 2; t += 0.1) if (stateOf(sig, group, t) === 'red' && stateOf(sig, group, t - 0.1) !== 'red') { red = t % CYCLE; break; }
    const redFor = CYCLE / 2;
    for (let k = 0; k < 4; k++) {
      if (rnd() < 0.3) continue;
      const along = 7.4 + [0.7, -0.7, 0.15, -0.2][k], end = side => ({ x: sig.x + arm.x * along + rx * side * wide, y: arm.y, z: sig.z + arm.z * along + rz * side * wide });
      file(person({ cross: true, a: end(k % 2 ? -1 : 1), b: end(k % 2 ? 1 : -1), red: red + 0.4 + rnd() * 1.6, v: (2 * wide) / (redFor - 3.2 - rnd() * 0.8), mx: sig.x, mz: sig.z }));
    }
  }

  // where one person is at shared time t. Fills and returns `o`: x, y, z, fx, fz (facing), v (speed), step (metres walked),
  // doing ('walk' | 'run' | 'phone' | 'chat' | 'look' | 'wait')
  function where(p, t, o) {
    o.hide = false;
    if (p.owner) return ownerAt(p, t, o);                                              // walking to or from their car
    if (p.stand) { o.x = p.x; o.y = p.y; o.z = p.z; o.fx = p.fx; o.fz = p.fz; o.v = 0; o.step = 0; o.doing = p.doing; return o; }
    if (p.cross) {
      const dx = p.b.x - p.a.x, dz = p.b.z - p.a.z, len = Math.hypot(dx, dz), took = len / p.v;
      // one crossing per cycle, there and back again in the next one
      const n = Math.floor((t - p.red) / CYCLE), u = t - p.red - n * CYCLE, back = ((n % 2) + 2) % 2 === 1, going = u < took, f = going ? u / took : 1, g = back ? 1 - f : f, dir = back ? -1 : 1;
      o.x = p.a.x + dx * g; o.y = p.a.y; o.z = p.a.z + dz * g; o.fx = (dx / len) * dir; o.fz = (dz / len) * dir; o.v = going ? p.v : 0; o.step = going ? u * p.v : 0; o.doing = going ? 'walk' : 'wait';
      return o;
    }
    const clock = t + p.o, cycle = p.go + p.rest, laps = Math.floor(clock / cycle), into = clock - laps * cycle, resting = into >= p.go;
    const walked = p.v * (laps * p.go + Math.min(into, p.go)), span = p.to - p.from, m = (((walked + p.o) % (2 * span)) + 2 * span) % (2 * span), back = m > span, at = p.from + (back ? 2 * span - m : m);
    let lo = 0, hi = p.s.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.s[mid] <= at) lo = mid; else hi = mid; }
    const a = p.pts[lo], b = p.pts[hi], l = p.s[hi] - p.s[lo] || 1, f = (at - p.s[lo]) / l, dir = back ? -1 : 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    const lat = p.lat + Math.sin(walked * 0.13 + p.phase) * 0.18;                       // nobody walks a ruled line
    o.x = a.x + (b.x - a.x) * f - tz * lat; o.y = a.y + (b.y - a.y) * f; o.z = a.z + (b.z - a.z) * f + tx * lat; o.fx = tx * dir; o.fz = tz * dir; o.step = walked;
    o.v = resting ? 0 : p.v; o.doing = resting ? p.doing : p.jog ? 'run' : 'walk';
    if (resting && p.doing === 'chat' && p.mate) { o.fx = -tz * p.mate; o.fz = tx * p.mate; }     // turn to the friend
    else if (resting && p.doing === 'look') { o.fx = a.ox ?? -tz; o.fz = a.oz ?? tx; }          // turn to the window
    return o;
  }

  // the people filed within `range` of a point
  function near(x, z, range) {
    const out = [], r = range + 40;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const p of grid.get(i * 8192 + j) || []) out.push(p);
    return out;
  }
  return { where, near, add: file, all: () => [...grid.values()].flat() };
}
