import { touches, launch, advance } from '../public/knockdown.js';

let bad = 0;
const ok = (name, good) => { console.log((good ? '  ok   ' : '  FAIL ') + name); if (!good) bad++; };
const car = { x: 0, y: 0, z: 0, yaw: 0, hl: 2.1, hw: 0.9, vx: 0, vz: 14 };
ok('a person against the bumper is touching', touches(car, 0, 0, 2.3));
ok('a person beside the door is touching', touches(car, 1.1, 0, 0));
ok('a person a step away is not', !touches(car, 0, 0, 2.6) && !touches(car, 1.4, 0, 0));
ok('a person on a bridge above is not', !touches(car, 0, 5, 0));

const f = launch(car, 0, 0, 2.2);
ok('a fast car throws them forwards and up', f.vz > 3 && f.vy > 1 && Math.hypot(f.vx, f.vz) <= 9.01);
const seen = []; let alive = true, far = 0, high = 0, jump = 0, px = f.x, pz = f.z;
for (let i = 0; i < 60 * 30 && alive; i++) {
  alive = advance(f, 1 / 60, () => 0, () => false, 0, 2.2);
  if (seen[seen.length - 1] !== f.phase) seen.push(f.phase);
  far = Math.max(far, Math.hypot(f.x, f.z - 2.2)); high = Math.max(high, f.y); jump = Math.max(jump, Math.hypot(f.x - px, f.z - pz)); px = f.x; pz = f.z;
}
ok('they fly, lie, get up and walk back', seen.join() === 'air,down,up,back' && !alive);
ok('they land a few metres on, never far off', far > 2 && far < 16 && high < 2);
ok('they never jump from place to place', jump < 0.3);
const w = launch(car, 0, 0, 2.2);
for (let i = 0; i < 120; i++) advance(w, 1 / 60, () => 0, (x, z) => z > 3, 0, 2.2);
ok('a wall stops them', w.z <= 3);

console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
