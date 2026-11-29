// citizens-test.js - parked cars have owners who walk out, drive a lap and come home to the same bay.
import { createLocalTraffic, place, clockOf } from '../public/local-traffic.js';
import { createCitizens, ownerAt } from '../public/citizens.js';

let failed = 0; const check = (ok, text) => { console.log((ok ? 'PASS ' : 'FAIL ') + text); if (!ok) failed++; };
const traffic = createLocalTraffic();
// bays made up along the right-hand kerb of every lane
const bays = [], o = {};
for (const lane of traffic.lanes) for (let q = 30; q < lane.len - 30; q += 40) { place(lane, q, o); bays.push({ x: o.x - o.fz * 2, y: o.y, z: o.z + o.fx * 2, yaw: Math.atan2(o.fx, o.fz), hw: 0.9, hl: 2.1, model: 0, color: 1, solids: [] }); }
const { owners } = createCitizens({ lanes: traffic.lanes, bays, away: (car, gone) => { car.gone = gone; } });
check(owners.length > bays.length * 0.8, `owners for ${owners.length} of ${bays.length} bays`);

// follow one citizen through a whole drive
const lane = traffic.lanes.find(l => l.citizens?.length && l.T.total < 200), c = lane.citizens[0], p = owners.find(x => x.owner === c), bay = c.home;
const seen = [], walked = { out: 0, back: 0 };
let prev = null, jump = 0, first = null, last = null;
const start = c.dep - 40;
let end = start;
for (let t = start; t < c.dep + c.lap + 300 && !(t > c.dep + c.lap && clockOf(c, t) > c.lap + 40); t += 0.1) {
  end = t;
  let drawn = null;
  traffic.update(t, 0.1, { x: bay.x, z: bay.z }, { x: 1e6, z: 1e6 }, 1e5, 0.001, (car, q) => { if (car === c) drawn = { x: q.x, z: q.z }; }, null, []);
  ownerAt(p, t, o);
  if (!o.hide) walked[t < c.dep ? 'out' : 'back']++;
  if (drawn) { if (prev) jump = Math.max(jump, Math.hypot(drawn.x - prev.x, drawn.z - prev.z)); first ||= drawn; last = drawn; seen.push(t); }
  prev = drawn;
}
check(walked.out > 10 && walked.back > 10, `owner seen walking to the car (${walked.out / 10}s) and home again (${walked.back / 10}s)`);
check(seen.length > 100, `car out on the road for ${(seen.length / 10).toFixed(0)}s`);
check(first && Math.hypot(first.x - bay.x, first.z - bay.z) < 1.5, 'pulls out from its own bay');
check(last && Math.hypot(last.x - bay.x, last.z - bay.z) < 1.5, 'parks in its own bay again');
check(jump < 2.5, `never jumps (largest step ${jump.toFixed(2)} m)`);
check(!bay.gone && clockOf(c, end) >= c.lap, 'back in the bay at the end');
// a long stretch of one busy neighbourhood: citizens' cars never drive through other cars
let through = 0, most = 0;
for (let t = 5000; t < 5600; t += 0.1) {
  const cars = [], out = new Map();
  traffic.update(t, 0.1, { x: bay.x, z: bay.z }, { x: 1e6, z: 1e6 }, 170, 0.6, (car, q) => cars.push({ car, x: q.x, z: q.z, fx: q.fx, fz: q.fz }), null, []);
  for (const a of cars) { if (!a.car.home) continue;
    const l = traffic.lanes.find(v => v.citizens?.includes(a.car)); out.set(l, (out.get(l) || 0) + 1);
    for (const b of cars) { if (a === b) continue; const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx * a.fx + dz * a.fz) < 3 && Math.abs(dx * -a.fz + dz * a.fx) < 1.2 && a.fx * b.fx + a.fz * b.fz > 0.8) through++; } }
  most = Math.max(most, ...out.values());
}
check(most <= 2, `one car of a street out at a time (most seen: ${most})`);
check(through < 60, `citizens' cars keep their distance (overlapping car-frames: ${through})`);
traffic.rest(); ownerAt(p, c.dep - 5, o);
check(o.hide && !bay.gone, 'with traffic off, everyone is home');
process.exit(failed ? 1 : 0);
