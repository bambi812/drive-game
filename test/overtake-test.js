import { drive } from '../public/local-traffic.js';

let bad = 0;
const ok = (name, good) => { console.log((good ? '  ok   ' : '  FAIL ') + name); if (!good) bad++; };
// a straight road along +z; the driver's left is +x
function run(cars, blocks, secs = 20) {
  const dt = 1 / 30, state = cars.map(c => ({ z: c.z, sw: 0, v: c.v ?? 8 }));
  let least = 99, closest = 99, most = 0;
  for (let i = 0; i < secs / dt; i++) {
    const last = state.map((s, k) => ({ car: k, x: s.sw, z: s.z, fx: 0, fz: 1, long: 5.4 }));
    state.forEach((s, k) => {
      const way = drive(k, { x: 0, z: s.z, fx: 0, fz: 1 }, s.sw, blocks, last);
      const v = s.v * way.free; s.z += v * dt; s.sw += Math.max(-1.6 * dt, Math.min((v > 0.5 ? 2.4 : 1.1) * dt, way.want - s.sw));
      most = Math.max(most, s.sw);
      for (const b of blocks) if (Math.abs(b.z - s.z) < 4.2) closest = Math.min(closest, Math.abs(b.x - s.sw));
    });
    for (let k = 1; k < state.length; k++) if (Math.abs(state[k].sw - state[k - 1].sw) < 1.8) least = Math.min(least, Math.abs(state[k - 1].z - state[k].z));
  }
  return { state, least, closest, most };
}
const stopped = { x: 0, z: 40, u: 0 };
let r = run([{ z: 0 }], [stopped]);
ok('a driver goes round a stopped car and carries on', r.state[0].z > 70);
ok('without touching it', r.closest > 1.9);
ok('and moves back to their own line', r.state[0].sw < 0.05);
r = run([{ z: 14 }, { z: 6 }, { z: -2 }], [stopped]);
ok('a queue of drivers all get past', r.state.every(s => s.z > 60));
ok('never into one another', r.least > 4.6);
r = run([{ z: 0 }], [{ x: 0, z: 40, u: 12 }], 4);
ok('a moving car ahead is followed, not overtaken', r.most === 0 && r.state[0].z < 33);
r = run([{ z: 0 }, { z: 12, v: 0 }], [], 8);
ok('a driver stops behind a standing driver', r.state[0].z < 7);

console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
