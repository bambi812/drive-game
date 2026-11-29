// local-traffic.js - cars on all the side roads: busy streets in town, nearly empty mountain roads. Pure math (no THREE).
// Positions are a function of the server clock, so every player sees the same cars without any network traffic.
// Each side road is a loop: out on one side of the road, a U-turn, back on the other. A driving time table per road makes the
// cars slow for bends, pull away gently and stand at red lights.
import * as W from './world.js';
import { stopsOn, waitAt, stateOf, groupOf, CYCLE, STOP } from './signals.js';

export const PEAK = 36;                      // car slots per km of road (both directions together) in the busiest place
const LINE = STOP + 2.8;                       // where the middle of a car stands, so its nose stops at the painted bar and not on the zebra
const LANE = 2.4, GAP_END = 6, ARC = Math.PI * LANE, STEP = 2;
const URBAN = new Set(['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown']), TOWN = new Set(['suburb', 'town', 'campus', 'port', 'resort']);
// cars per km at a point of a road of the given kind
export function densityAt(x, z, kind) {
  const d = W.districtAt(x, z, 1.05);
  if (d) return URBAN.has(d.kind) ? 30 : TOWN.has(d.kind) ? 17 : d.kind === 'airfield' ? 0 : 6;
  const zone = W.zoneAt(x, z);
  if (zone === 'mountain' || zone === 'highlands') return kind === 'highway' ? 1.4 : 0.6;
  if (zone === 'city') return 18;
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
    for (let i = 0; i <= n; i++) { ta[i] = t; const st = halt.get(i); if (st) t += st.sig ? waitAt(st.sig, st.group, start + t) : st.dwell; td[i] = t; if (i < n) t += ds / ((lim[i] + lim[i + 1]) / 2 * k); }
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

// when, into a lap, a car is q metres round
export const timeAt = (T, q) => { const i = Math.max(0, Math.min(T.n - 1, Math.floor(q / T.ds))); return T.td[i] + (q / T.ds - i) * (T.ta[i + 1] - T.td[i]); };
// a citizen's car (see citizens.js): seconds since its owner last drove off. Under c.lap it is out on the road
export const clockOf = (c, t) => (((t - c.lag - c.dep) % c.every) + c.every) % c.every;
const PARKING = 8;                           // metres it takes to pull out of a bay, or into it
const nearBay = d => { const k = Math.max(0, 1 - d / PARKING); return k * k * (3 - 2 * k); };

// bus routes: the longer streets in town. A bus drives the same loop as the cars but stands at its stops, pulled in to the
// kerb. Returns the stops as places [{x, y, z, fx, fz (the way the bus faces)}].
const DWELL = 9, PULL = 14, ASIDE = 1.15, ROUTES = 16;
function addBuses(lanes) {
  const places = [], o = {};
  const town = lanes.filter(l => l.len > 220 && W.districtAt(l.mid.x, l.mid.z, 1.05)).sort((a, b) => b.len - a.len).slice(0, ROUTES);
  town.forEach((lane, n) => {
    const stops = [];
    for (const from of [0, lane.len + ARC]) {                                 // one way, then back
      let last = -1e9;
      for (let q = from + 45; q < from + lane.len - 45; q += 6) {
        if (q - last < 230 || lane.stops.some(s => Math.abs(s.q - q) < 34)) continue;
        place(lane, q, o);
        const kx = o.x - o.fz * 3.9, kz = o.z + o.fx * 3.9;                   // where the shelter would stand, on the pavement
        if (!W.districtAt(o.x, o.z, 1.0) || W.anyRoadDist(kx, kz, 12) < 6.15 || W.roadQuery(o.x, o.z, 24).d < 16) continue;
        if (places.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 60)) continue;
        places.push({ x: o.x, y: o.y, z: o.z, fx: o.fx, fz: o.fz, route: n + 1 }); stops.push({ q, dwell: DWELL }); last = q;
      }
    }
    if (!stops.length) return;
    const start = n * 5.3, T = timetable(lane, Math.min(lane.v, 10), [...lane.stops, ...stops].sort((a, b) => a.q - b.q), start);
    lane.bus = { T, stops, cars: [0, 0.5].map((f, k) => ({ o: start + f * T.total, id: 100000 + n * 2 + k, color: (n * 3 + 1) % 8, model: n % 2 })) };
  });
  return places;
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
    const loop = 2 * (len + ARC); let slots = Math.floor(loop / 1000 * PEAK / 3); if (!slots) return;      // PEAK is per km of road, the loop is twice the road
    const lane = { pts: best, dens, s0, len, loop, cars: [] };
    // the lights on this road, met once on the way out and once on the way back
    const stops = [];
    for (const { s, sig } of stopsOn(best)) { let k = 0; while (k < best.length - 2 && best[k + 1].s < s) k++; const t = best[k], out = s - s0 - LINE, home = len + ARC + (len - (s - s0 + LINE));
      if (out > 4) stops.push({ q: out, sig, group: groupOf(sig, t.tx, t.tz) }); if (s - s0 + LINE < len - 4) stops.push({ q: home, sig, group: groupOf(sig, -t.tx, -t.tz) }); }
    const v = speedOn(kind, urban) * (0.9 + rnd() * 0.2), start = rnd() * CYCLE, T = timetable(lane, v, stops, start);
    let gaps;
    if (stops.length) { const room = Math.round(T.total / CYCLE); slots = Math.min(slots, room); gaps = Array.from({ length: slots }, (_, k) => Math.floor(k * room / slots) * CYCLE); }
    else { const every = T.total / slots; gaps = Array.from({ length: slots }, (_, k) => (k + 0.25 + rnd() * 0.5) * every); }
    // cars come in ones, twos and threes: a follower keeps its place behind the leader, so a queue forms at the lights and
    // sets off together; nobody drives exactly down the middle of the lane
    // how close the next lot ever gets, g seconds behind (they bunch up in slow bends): followers only go where they fit
    const seen = new Map(), room = g => { const key = Math.floor(g * 2) / 2; let min = seen.get(key); if (min !== undefined) return min; const a = {}, b = {}; min = loop;
      for (let tau = 0; tau < T.total; tau += 0.5) min = Math.min(min, (along(T, (tau + key) % T.total, a).q - along(T, tau, b).q + loop) % loop); seen.set(key, min); return min; };
    // ...and a follower that far back must still be through the lights before they turn red
    const kept = new Map(), lawful = D => { let ok = kept.get(D); if (ok !== undefined) return ok; ok = true; const a = {}; let prev = (along(T, 0, a).q - D + loop) % loop;
      for (let tau = 0.2; ok && tau < T.total + 0.2; tau += 0.2) { const q = (along(T, tau % T.total, a).q - D + loop) % loop; for (const s of stops) if (prev <= s.q + 1.5 && q > s.q + 1.5 && q - prev < 20 && (stateOf(s.sig, s.group, start + tau) === 'red' || stateOf(s.sig, s.group, start + tau - 0.2) === 'red')) ok = false; prev = q; } kept.set(D, ok); return ok; };
    gaps.forEach((gap, n) => {
      const car = extra => ({ o: start + gap, u: rnd(), color: (rnd() * 8) | 0, id: (rnd() * 1e9) | 0, lag: 0, sw: 0, show: null, trail: 0, lead: null, held: -1, aside: (rnd() - 0.5) * 0.5, ...extra });
      const lead = car(); lane.cars.push(lead);
      const r = rnd(), behind = r < 0.35 ? 0 : r < 0.75 ? 1 : 2; if (!behind) return;
      const space = gaps.length > 1 ? room((gaps[(n + 1) % gaps.length] - gap + T.total) % T.total) : loop;
      for (let k = 1, trail = 0; k <= behind; k++) { trail += Math.round(16 + rnd() * 6) / 2; if (trail < space - 5.5 && lawful(trail)) lane.cars.push(car({ lead, trail })); }
    });
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of best) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    lanes.push(Object.assign(lane, { T, stops, v, start, x0, x1, z0, z1, mid }));
  });
  lanes.busStops = addBuses(lanes);
  return lanes;
}

// call every frame. t = shared time (s). amount 0..1.6 scales how busy it is. me = {x, z} of the player.
// draw(car, pos, speed) is called for every car within `range` of the camera.
// how a driver copes with what is on the road. at = {x, z, fx, fz} on their usual line, sw = how far out to the left they
// are. blocks = things standing there (pass them), cars = other drivers last frame (queue, and wait for oncoming ones).
// Returns { free (0 stand .. 1 carry on), want (how far out to be) }
const unit = v => Math.max(0, Math.min(1, v));
export function drive(self, at, sw, blocks, cars) {
  let free = 1, want = 0, near = 99;
  for (const b of blocks) {
    const dx = b.x - at.x, dz = b.z - at.z, ahead = dx * at.fx + dz * at.fz; if (ahead < -7 || ahead > 26) continue;
    const right = dx * -at.fz + dz * at.fx; if (right > 2.2 || right < -2.2) continue;          // not on this line
    const moving = Math.abs(b.u ?? b.speed ?? Math.hypot(b.vx || 0, b.vz || 0)) > 2.5;
    if (!moving) want = Math.max(want, Math.min(4.8, 2.5 - right));                                    // stopped: go round on the left
    if (ahead > 0 && Math.abs(right + sw) < 2.05) { near = Math.min(near, ahead); free = Math.min(free, unit((ahead - (moving ? 8 : 5.5)) / 9)); }
  }
  let waiting = false;
  for (const c of cars) {
    if (c.car === self) continue;
    const dx = c.x - at.x, dz = c.z - at.z, ahead = dx * at.fx + dz * at.fz; if (ahead < -2 || ahead > 32) continue;
    const right = dx * -at.fz + dz * at.fx, same = c.fx * at.fx + c.fz * at.fz;
    if (same > 0.3 && ahead > 0.5 && ahead < c.long + 3 && Math.abs(right + sw) < 1.8) free = Math.min(free, unit((ahead - c.long) / 3));          // never into the one in front
    if (same < -0.3 && want > sw + 0.2 && right < -1 && right > -7) waiting = true;          // someone coming the other way
  }
  if (waiting) { want = sw; free = Math.min(free, unit((near - 8) / 8)); }
  else if (want > sw + 0.2 && near > 5.5 && near < 99) free = Math.max(free, 0.3);          // creep out round it
  return { free, want };
}

export function createLocalTraffic() {
  const lanes = buildLanes(), o = {}, at = {};
  // metres round the loop of a car at time t (into `at`)
  const progress = (lane, c, t) => { const L = lane.T.total; along(lane.T, (((t - c.o - c.lag - (c.lead ? c.lead.lag : 0)) % L) + L) % L, at); at.q = (at.q - c.trail + lane.loop) % lane.loop; return at; };
  const where = (lane, c, t) => { progress(lane, c, t); place(lane, Math.min(at.q, lane.loop - 1e-3), o); o.x += -o.fz * c.aside; o.z += o.fx * c.aside; return at.v; };
  // a citizen on their drive: from the bay, once round the street and back into it. Draws nothing while the car is parked
  const citizen = (self, lane, c, t, dt, cam, range, standing, seen, here, draw) => {
    c.idle = false; c.home.wrecked = self.wrecked(c.home);
    if (c.home.wrecked) { c.lag = 0; return; }                    // someone has crashed into it in its bay: it stays there
    if (self.wrecked(c)) { c.setAway(true); return; }             // crashed on the road
    const r = clockOf(c, t);
    if (r >= c.lap) { c.setAway(false); c.sw = 0; if (r > c.lap + 60 && r < c.every - 90) c.lag = 0; return; }
    along(lane.T, (c.tb + r) % lane.T.total, at);
    let d = (at.q - c.qb + lane.loop) % lane.loop, v = at.v;
    if (r > c.lap * 0.9 && d < lane.loop * 0.25) d = lane.loop; else if (r < c.lap * 0.1 && d > lane.loop * 0.75) d = 0;      // either side of the bay itself
    place(lane, (c.qb + d) % lane.loop, o);
    const from = Math.min(d, lane.loop - d), k = nearBay(from), turn = (nearBay(from + 0.5) - k) * 2 * c.off * (d < lane.loop / 2 ? 1 : -1), bay = c.home;
    // waits in the bay for a gap, and short of it while something is standing there
    const pulling = d < 1 && seen.some(s => { if (s.car === c) return false; const dx = s.x - o.x, dz = s.z - o.z, ahead = dx * o.fx + dz * o.fz; return ahead > -16 && ahead < 7 && s.fx * o.fx + s.fz * o.fz > 0.3 && Math.abs(dx * -o.fz + dz * o.fx) < 3; });
    const taken = lane.loop - d < 20 && lane.loop - d > 2 && standing.some(b => Math.hypot(b.x - bay.x, b.z - bay.z) < 3.5);
    if (pulling || taken) { c.lag += dt; c.held = t; v = 0; }
    c.setAway(true);
    if ((o.x - cam.x) ** 2 + (o.z - cam.z) ** 2 > range * range) { c.sw = 0; return; }
    if (k === 0) {
      const way = drive(c, o, c.sw, standing, seen);
      if (way.free < 1) { c.lag += dt * (1 - way.free); c.held = t; v *= way.free; }
      c.sw += Math.max(-1.6 * dt, Math.min((v > 0.5 ? 2.4 : 1.1) * dt, way.want - c.sw));
    } else c.sw *= Math.max(0, 1 - dt * 3);
    const rx = -o.fz, rz = o.fx, side = c.off * k - c.sw, fx = o.fx + rx * turn, fz = o.fz + rz * turn, l = Math.hypot(fx, fz);
    o.x += rx * side; o.z += rz * side; o.fx = fx / l; o.fz = fz / l;
    if (k < 0.6) here.push({ car: c, x: o.x, z: o.z, fx: o.fx, fz: o.fz, long: 5.4 });
    draw(c, o, v);
  };
  return {
    lanes, where, progress, busStops: lanes.busStops,
    wrecked: () => false,                    // set by the game: has this car been crashed into?
    // no traffic (a race, or switched off): every citizen's car is at home
    rest() { for (const lane of lanes) for (const c of lane.citizens || []) { c.idle = true; c.lag = 0; c.sw = 0; if (!this.wrecked(c.home)) c.setAway(false); } },
    // where a bus is at time t, into the same shape as a car (pulled in to the kerb at its stops)
    bus(lane, b, t, p) {
      const T = lane.bus.T; along(T, (((t - b.o) % T.total) + T.total) % T.total, at); place(lane, Math.min(at.q, lane.loop - 1e-3), p);
      let near = PULL; for (const s of lane.bus.stops) near = Math.min(near, Math.abs(s.q - at.q));
      const k = 1 - near / PULL, side = ASIDE * k * k * (3 - 2 * k); p.x += -p.fz * side; p.z += p.fx * side; p.v = at.v; return p;
    },
    // blocks = [{x, z}] things standing in the road (me, wrecks): drivers stop behind them
    update(t, dt, cam, me, range, amount, draw, drawBus, blocks = [me]) {
      if (amount <= 0) { this.rest(); return; }
      const here = [], standing = [...blocks], buses = [];
      // buses first: one standing at its stop is something to go round, a moving one something to follow
      for (const lane of lanes) {
        if (!lane.bus || cam.x < lane.x0 - range || cam.x > lane.x1 + range || cam.z < lane.z0 - range || cam.z > lane.z1 + range) continue;
        for (const bus of lane.bus.cars) {
          const p = this.bus(lane, bus, t, {});
          if (p.v < 0.5) for (const k of [-3, 0, 3]) standing.push({ x: p.x + p.fx * k, z: p.z + p.fz * k });
          buses.push({ car: bus, x: p.x, z: p.z, fx: p.fx, fz: p.fz, long: 9.5 });
          if (drawBus && Math.hypot(p.x - cam.x, p.z - cam.z) < range) drawBus(bus, p, p.v);
        }
      }
      const seen = [...(this.last || []), ...buses];
      for (const lane of lanes) {
        if (cam.x < lane.x0 - range || cam.x > lane.x1 + range || cam.z < lane.z0 - range || cam.z > lane.z1 + range) continue;
        for (const c of lane.cars) {
          let v = where(lane, c, t);
          const dx = o.x - cam.x, dz = o.z - cam.z, d2 = dx * dx + dz * dz; if (d2 > range * range) { c.show = null; c.lag = 0; c.sw = 0; continue; }
          const want = c.u < lane.dens[o.i] * amount / PEAK;
          if (c.show === null || d2 > 130 * 130) c.show = want;                           // never pop in or out right in front of the player
          if (!c.show) continue;
          const way = drive(c, o, c.sw, standing, seen);
          if (way.free < 1) { c.lag += dt * (1 - way.free); c.held = t; v *= way.free; }
          else if (c.lag > 0 && t - c.held > 0.25) c.lag = Math.max(0, c.lag - dt * 0.25);          // make the time up gently
          const step = Math.max(-1.6 * dt, Math.min((v > 0.5 ? 2.4 : 1.1) * dt, way.want - c.sw)); c.sw += step;
          const lx = o.fz, lz = -o.fx; o.x += lx * c.sw; o.z += lz * c.sw;
          if (step && dt > 0) { const tilt = Math.max(-0.35, Math.min(0.35, step / dt / Math.max(v, 3))), fx = o.fx + lx * tilt, fz = o.fz + lz * tilt, l = Math.hypot(fx, fz); here.push({ car: c, x: o.x, z: o.z, fx: o.fx, fz: o.fz, long: 5.4 }); o.fx = fx / l; o.fz = fz / l; }
          else here.push({ car: c, x: o.x, z: o.z, fx: o.fx, fz: o.fz, long: 5.4 });
          draw(c, o, v);
        }
        for (const c of lane.citizens || []) citizen(this, lane, c, t, dt, cam, range, standing, seen, here, draw);
      }
      this.last = here;
    },
  };
}
