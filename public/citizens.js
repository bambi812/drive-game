// citizens.js - every car parked at a kerb belongs to someone. Its owner comes out of a door, walks to it, gets in and
// drives off; after a lap of the street they park in the same bay again, get out and walk back indoors. A car boxed in by
// others stays put, since it could not pull out without driving through them. Pure math (no THREE):
// it all follows the shared clock, so every player sees the same people leave and come home.
import { place, timeAt, clockOf } from './local-traffic.js';
import { CYCLE } from './signals.js';

const AWAY_AT_ONCE = 2.5;                    // cars of one street that are out on a drive at any moment, about
const ROOM = 12;                             // metres to the next parked car, ahead and behind
const CELL = 16, key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);

// which lane runs past each bay, and how far round it the bay is
function match(lanes, bays) {
  const grid = new Map(), o = {};
  for (const lane of lanes) for (let q = 0; q < lane.loop; q += 1.5) {
    place(lane, q, o); const k = key(o.x, o.z); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push({ lane, q, x: o.x, y: o.y, z: o.z, fx: o.fx, fz: o.fz });
  }
  // a car can only be driven in and out where the bays in front of it and behind it stand empty
  const parked = new Map(); for (const b of bays) { const k = key(b.x, b.z); let l = parked.get(k); if (!l) parked.set(k, l = []); l.push(b); }
  const boxedIn = (b, fx, fz) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of parked.get(key(b.x + i * CELL, b.z + j * CELL)) || []) { const dx = n.x - b.x, dz = n.z - b.z; if (n !== b && Math.abs(dx * fx + dz * fz) < ROOM && Math.abs(dx * -fz + dz * fx) < 1.6) return true; } return false; };
  const found = [];
  for (const bay of bays) {
    const fx = Math.sin(bay.yaw), fz = Math.cos(bay.yaw); let best = null;
    if (boxedIn(bay, fx, fz)) continue;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of grid.get(key(bay.x + i * CELL, bay.z + j * CELL)) || []) {
      const dx = bay.x - p.x, dz = bay.z - p.z, lon = dx * p.fx + dz * p.fz, lat = dx * -p.fz + dz * p.fx;
      // alongside and just to the right, going the same way, and not on the turn at either end
      if (Math.abs(lon) > 1 || lat < 0.4 || lat > 4.5 || p.fx * fx + p.fz * fz < 0.96 || Math.abs(p.y - bay.y) > 1.5) continue;
      const end = p.lane.len, home = p.q > end; if ((home ? p.q - end : p.q) < 16 || (home ? 2 * end - p.q : end - p.q) < 16) continue;
      if (!best || Math.abs(lon) < Math.abs(best.lon)) best = { lane: p.lane, qb: p.q + lon, lat, lon: 0 };
    }
    if (best) found.push({ bay, ...best });
  }
  return found;
}

// the way on foot from the car to a door: [{x, y, z}], starting beside the car
function walkHome(bay, doors, wall, rnd) {
  const fx = Math.sin(bay.yaw), fz = Math.cos(bay.yaw), rx = -fz, rz = fx, y = bay.y + 0.09;
  const at = (lon, lat) => ({ x: bay.x + fx * lon + rx * lat, y, z: bay.z + fz * lon + rz * lat }), kerb = bay.hw + 1.3;
  let door = null;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const d of doors.get(key(bay.x + i * CELL, bay.z + j * CELL)) || []) {
    const dx = d.x - bay.x, dz = d.z - bay.z, lon = dx * fx + dz * fz, lat = dx * rx + dz * rz;
    if (lat > kerb && lat < 11 && Math.abs(lon) < 32 && d.nx * rx + d.nz * rz < -0.8 && (!door || Math.abs(lon) < Math.abs(door.lon))) door = { lon, lat };
  }
  if (door) return [at(0, bay.hw + 0.35), at(0, kerb), at(door.lon, kerb), at(door.lon, door.lat)];
  // no shop door close by: along the pavement a little way, then in towards the houses as far as there is room
  const lon = (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 12); let lat = kerb;
  while (lat < kerb + 6) { const p = at(lon, lat + 0.5); if (wall(p.x, p.z, y)) break; lat += 0.5; }
  return [at(0, bay.hw + 0.35), at(0, kerb), at(lon, kerb), at(lon, lat)];
}

// lanes: from local-traffic; bays: the kerbside cars; fronts: shop fronts with doors; wall(x, z, y): something solid there;
// away(bay, bool): takes a car out of its bay or puts it back. Gives each lane its `citizens` and returns their owners.
export function createCitizens({ lanes, bays, fronts = [], wall = () => false, away }) {
  let seed = 515; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const doors = new Map();
  for (const f of fronts) { const x = f.fx + Math.cos(f.ry) * f.door, z = f.fz - Math.sin(f.ry) * f.door, k = key(x, z); let l = doors.get(k); if (!l) doors.set(k, l = []); l.push({ x, z, nx: Math.sin(f.ry), nz: Math.cos(f.ry) }); }
  const perLane = new Map(); for (const m of match(lanes, bays)) { let l = perLane.get(m.lane); if (!l) perLane.set(m.lane, l = []); l.push(m); }
  const owners = []; let id = 200000;
  for (const [lane, list] of perLane) {
    // each car sits through `rest` laps of the street and is out for one
    const rest = Math.max(2, Math.ceil(list.length / AWAY_AT_ONCE)), turns = list.map((_, i) => i % (rest + 1));
    for (let i = turns.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [turns[i], turns[j]] = [turns[j], turns[i]]; }
    lane.citizens = list.map((m, i) => {
      const bay = m.bay, tb = timeAt(lane.T, m.qb), lap = lane.T.total;
      const c = { home: bay, qb: m.qb, off: m.lat, tb, lap, every: (rest + 1) * lap, dep: lane.start + turns[i] * lap + (stopsAt(lane) ? 0 : rnd() * CYCLE) + tb, lag: 0, sw: 0, held: -1, aside: 0, id: id++, color: bay.color, idle: true, setAway: v => away(bay, v) };
      const path = walkHome(bay, doors, wall, rnd), s = [0]; for (let k = 1; k < path.length; k++) s.push(s[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z));
      owners.push({ owner: c, path, s, v: 1.15 + rnd() * 0.35, look: (rnd() * 1000) | 0, height: 0.93 + rnd() * 0.12, phase: rnd() * 6.28, mx: bay.x, mz: bay.z });
      return c;
    });
  }
  return { owners };
}
const stopsAt = lane => lane.stops.length > 0;          // with lights a car may only be a whole number of laps out of step

// where an owner is at shared time t; o.hide while they are indoors or in the car
export function ownerAt(p, t, o) {
  const c = p.owner, len = p.s[p.s.length - 1], took = len / p.v, r = clockOf(c, t);
  const since = r - c.lap - 1.2, until = c.every - r - 0.8;          // after parking / before driving off
  const home = since >= 0 && since < took, out = until >= 0 && until < took;
  const m = home ? since * p.v : out ? until * p.v : 0;              // metres from the car
  let i = 1; while (i < p.s.length - 1 && p.s[i] < m) i++;
  const a = p.path[i - 1], b = p.path[i], l = p.s[i] - p.s[i - 1] || 1, f = Math.max(0, Math.min(1, (m - p.s[i - 1]) / l)), dir = out ? -1 : 1;
  o.x = a.x + (b.x - a.x) * f; o.y = a.y; o.z = a.z + (b.z - a.z) * f; o.fx = (b.x - a.x) / l * dir; o.fz = (b.z - a.z) / l * dir;
  o.hide = c.idle || c.home.wrecked === true || !(home || out);
  o.v = o.hide ? 0 : p.v; o.step = home ? m : len - m; o.doing = 'walk';
  return o;
}
