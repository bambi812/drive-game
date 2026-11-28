// local-traffic.js - cars on all the side roads: busy streets in town, nearly empty mountain roads. Pure math (no THREE).
// Positions are a function of the server clock, so every player sees the same cars without any network traffic.
// Each side road is a loop: out on one side of the road, a U-turn, back on the other. A driving time table per road makes the
// cars slow for bends, pull away gently and stand at red lights.
import * as W from './world.js';
import { stopsOn, waitAt, groupOf, CYCLE, STOP } from './signals.js';

export const PEAK = 24;                      // car slots per km of road (both directions together) in the busiest place
const LANE = 2.4, GAP_END = 6, ARC = Math.PI * LANE, STEP = 2;
const URBAN = new Set(['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown']), TOWN = new Set(['suburb', 'town', 'campus', 'port', 'resort']);
// cars per km at a point of a road of the given kind
export function densityAt(x, z, kind) {
  const d = W.districtAt(x, z, 1.05);
  if (d) return URBAN.has(d.kind) ? 18 : TOWN.has(d.kind) ? 9 : d.kind === 'airfield' ? 0 : 4;
  const zone = W.zoneAt(x, z);
  if (zone === 'mountain' || zone === 'highlands') return kind === 'highway' ? 1.4 : 0.6;
  if (zone === 'city') return 12;
  return kind === 'highway' ? 3.5 : 2;
}
// speed (m/s) a driver keeps on that road
const speedOn = (kind, urban) => (kind === 'pass' ? 11 : kind === 'highway' ? (urban ? 14 : 21) : urban ? 9 : 14);

// where a car is when it is q metres round the loop (0..loop). Fills and returns `o`.
export function place(lane, q, o) {
  const len = lane.len, turn = q >= len && q < len + ARC ? q - len : q >= 2 * len + ARC ? q - 2 * len - ARC : -1;
  const back = q >= len + ARC && q < 2 * len + ARC;
  const s = lane.s0 + (turn >= 0 ? (q < len + ARC ? len : 0) : back ? 2 * len + ARC - q : q), P = lane.pts;
  let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], f = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
  let tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  const dir = turn >= 0 ? (q < len + ARC ? 1 : -1) : back ? -1 : 1, fx = tx * dir, fz = tz * dir, rx = -fz, rz = fx;         // forwards and to the driver's right
  const ang = turn >= 0 ? turn / LANE : 0, c = Math.cos(ang), sn = Math.sin(ang), side = LANE * c, fwd = LANE * sn;
  o.x = a.x + (b.x - a.x) * f + rx * side + fx * fwd; o.z = a.z + (b.z - a.z) * f + rz * side + fz * fwd;
  const lat = (rx * -tz + rz * tx) * side;
  o.y = a.y + (b.y - a.y) * f + (a.cross + (b.cross - a.cross) * f) * lat;
  o.fx = fx * c - rx * sn; o.fz = fz * c - rz * sn; o.i = lo;
  o.slope = turn >= 0 ? 0 : dir * (b.y - a.y) / (b.s - a.s || 1);
  return o;
}

// the driving time table of a loop: for each sample, when a car gets there (ta) and when it leaves (td)
function timetable(lane, v, stops, start) {
  const n = Math.ceil(lane.loop / STEP), ds = lane.loop / n, lim = new Float32Array(n + 1), o = {}, p = {};
  for (let i = 0; i <= n; i++) { place(lane, (i * ds) % lane.loop, o); place(lane, (i * ds + 6) % lane.loop, p); const bend = Math.abs(Math.atan2(o.fx * p.fz - o.fz * p.fx, o.fx * p.fx + o.fz * p.fz)) / 6; lim[i] = Math.max(2.6, Math.min(v, Math.sqrt(2.2 / Math.max(bend, 1e-4)))); }
  const halt = new Map(); for (const st of stops) { const i = Math.max(1, Math.min(n - 1, Math.round(st.q / ds))); halt.set(i, st); lim[i] = 1; }
  for (let pass = 0; pass < 2; pass++) { for (let i = n - 1; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * 2.4 * ds)); for (let i = 1; i <= n; i++) lim[i] = Math.min(lim[i], Math.sqrt(lim[i - 1] ** 2 + 2 * 1.8 * ds)); lim[n] = lim[0] = Math.min(lim[0], lim[n]); }
  const run = k => {
    const ta = new Float64Array(n + 1), td = new Float64Array(n + 1); let t = 0;
    for (let i = 0; i <= n; i++) { ta[i] = t; const st = halt.get(i); if (st) t += waitAt(st.sig, st.group, start + t); td[i] = t; if (i < n) t += ds / ((lim[i] + lim[i + 1]) / 2 * k); }
    return { ta, td, total: t };
  };
  if (!halt.size) return { ...run(1), n, ds };
  // with lights, a lap has to last a whole number of light cycles, or the next lap would meet different colours: drive a shade slower until it does
  let best = null;
  for (let k = 1; k > 0.7; k -= 0.004) { const r = run(k), spare = Math.ceil(r.total / CYCLE) * CYCLE - r.total; if (!best || spare < best.spare) best = { ...r, spare }; if (spare < 0.5) break; }
  best.total += best.spare; best.ta[n] = best.td[n] = best.total;
  return { ...best, n, ds };
}
// metres round the loop and speed, tau seconds into a lap
export function along(T, tau, o) {
  let lo = 0, hi = T.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.ta[m] <= tau) lo = m; else hi = m; }
  if (tau <= T.td[lo]) { o.q = lo * T.ds; o.v = 0; return o; }
  const span = T.ta[lo + 1] - T.td[lo] || 1; o.q = (lo + Math.min(1, (tau - T.td[lo]) / span)) * T.ds; o.v = T.ds / span; return o;
}

export function buildLanes() {
  const lanes = []; let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  W.SIDE_ROADS.forEach((pts, i) => {
    const kind = W.SIDE_ROADS.kinds[i]; if (kind === 'ring' || kind === 'track') return;
    // the usable part: not on top of the main road, and not right at the ends
    const usable = pts.filter(p => p.s > GAP_END && p.s < pts[pts.length - 1].s - GAP_END && W.roadQuery(p.x, p.z, 16).d > 11);
    let run = [], best = []; for (const p of usable) { if (run.length && p.s - run[run.length - 1].s > 12) run = []; run.push(p); if (run.length > best.length) best = run; }
    if (best.length < 12) return;
    const s0 = best[0].s, len = best[best.length - 1].s - s0, mid = best[best.length >> 1];
    const urban = best.filter(p => W.districtAt(p.x, p.z)).length > best.length * 0.5;
    const dens = Float32Array.from(best, p => densityAt(p.x, p.z, kind) * (kind === 'local' ? 0.6 : 1));      // back streets are quieter
    const loop = 2 * (len + ARC); let slots = Math.floor(loop / 1000 * PEAK / 2); if (!slots) return;      // PEAK is per km of road, the loop is twice the road
    const lane = { pts: best, dens, s0, len, loop, cars: [] };
    // the lights on this road, met once on the way out and once on the way back
    const stops = [];
    for (const { s, sig } of stopsOn(best)) { let k = 0; while (k < best.length - 2 && best[k + 1].s < s) k++; const t = best[k], out = s - s0 - STOP, home = len + ARC + (len - (s - s0 + STOP));
      if (out > 4) stops.push({ q: out, sig, group: groupOf(sig, t.tx, t.tz) }); if (s - s0 + STOP < len - 4) stops.push({ q: home, sig, group: groupOf(sig, -t.tx, -t.tz) }); }
    const v = speedOn(kind, urban) * (0.9 + rnd() * 0.2), start = rnd() * CYCLE, T = timetable(lane, v, stops, start);
    let gaps;
    if (stops.length) { const room = Math.round(T.total / CYCLE); slots = Math.min(slots, room); gaps = Array.from({ length: slots }, (_, k) => Math.floor(k * room / slots) * CYCLE); }
    else { const every = T.total / slots; gaps = Array.from({ length: slots }, (_, k) => (k + 0.25 + rnd() * 0.5) * every); }
    for (const gap of gaps) lane.cars.push({ o: start + gap, u: rnd(), color: (rnd() * 8) | 0, id: (rnd() * 1e9) | 0, lag: 0, show: null });
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of best) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    lanes.push(Object.assign(lane, { T, stops, v, x0, x1, z0, z1, mid }));
  });
  return lanes;
}

// call every frame. t = shared time (s). amount 0..1.6 scales how busy it is. me = {x, z} of the player.
// draw(car, pos, speed) is called for every car within `range` of the camera.
export function createLocalTraffic() {
  const lanes = buildLanes(), o = {}, at = {};
  const where = (lane, c, t) => { const L = lane.T.total; along(lane.T, (((t - c.o - c.lag) % L) + L) % L, at); place(lane, Math.min(at.q, lane.loop - 1e-3), o); return at.v; };
  return {
    lanes, where,
    update(t, dt, cam, me, range, amount, draw) {
      if (amount <= 0) return;
      for (const lane of lanes) {
        if (cam.x < lane.x0 - range || cam.x > lane.x1 + range || cam.z < lane.z0 - range || cam.z > lane.z1 + range) continue;
        for (const c of lane.cars) {
          let v = where(lane, c, t);
          const dx = o.x - cam.x, dz = o.z - cam.z, d2 = dx * dx + dz * dz; if (d2 > range * range) { c.show = null; c.lag = 0; continue; }
          const want = c.u < lane.dens[o.i] * amount / PEAK;
          if (c.show === null || d2 > 130 * 130) c.show = want;                           // never pop in or out right in front of the player
          if (!c.show) continue;
          // wait behind the player instead of driving through; afterwards make the time up gently
          const px = me.x - o.x, pz = me.z - o.z, ahead = px * o.fx + pz * o.fz, side = Math.abs(px * -o.fz + pz * o.fx);
          if (ahead > 0 && ahead < 11 && side < 2.2) { c.lag += dt; v = 0; }
          else if (c.lag > 0) c.lag = Math.max(0, c.lag - dt * 0.25);
          draw(c, o, v);
        }
      }
    },
  };
}
