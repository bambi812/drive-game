import { touches, launch, advance, newMind, think } from '../public/knockdown.js';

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

// brains: a car coming at 8 m/s from 14 m: the person gets out of its path, then comes back once it has gone
const m = newMind(0.2), coming = { x: 0.2, y: 0, z: -14, yaw: 0, hl: 2.1, hw: 0.9, vx: 0, vz: 8 };
let hit = false, most = 0, step = 0, was = 0;
for (let i = 0; i < 60 * 3; i++) { coming.z += 8 / 60; think(m, 1 / 60, 0, 0, 0, [coming], () => false); hit ||= touches(coming, m.ox, 0, m.oz); most = Math.max(most, Math.abs(m.ox)); step = Math.max(step, Math.abs(m.ox - was)); was = m.ox; }
ok('they jump out of the way in time', !hit && most > 1.2);
ok('by running, not by jumping from place to place', step < 0.1);
for (let i = 0; i < 60 * 8; i++) think(m, 1 / 60, 0, 0, 0, [], () => false);
ok('then they go back to where they were', Math.hypot(m.ox, m.oz) < 0.1);
m.scare = 3; m.sx = -2; for (let i = 0; i < 120; i++) think(m, 1 / 60, 0, 0, 0, [], () => false);
ok('they run from trouble', m.ox > 3);
const w2 = newMind(0.2); for (let i = 0; i < 120; i++) think(w2, 1 / 60, 0, 0, 0, [{ x: -0.5, y: 0, z: 0, yaw: 0, hl: 2.1, hw: 0.9, vx: 0, vz: 0 }], () => false);
ok('they walk round a car standing in their way', w2.ox > 0.9);

console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
