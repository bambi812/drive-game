// pedestrians-test.mjs - people move at a walking pace, stay on their pavement, and cross only while the cars stand.
import assert from 'node:assert';
import { createPedestrians } from '../public/pedestrians.js';
import { SIGNALS, crossingArms, stateOf, groupOf } from '../public/signals.js';
import * as W from '../public/world.js';

const d = W.DISTRICTS.find(x => x.kind === 'downtown');
const walk = Array.from({ length: 60 }, (_, i) => ({ x: d.x - 80 + i * 2.6, y: 0, z: d.z }));
const peds = createPedestrians([walk]);
const walkers = peds.all().filter(p => !p.cross && !p.stand), crossers = peds.all().filter(p => p.cross);
assert(walkers.length > 3, 'people on a downtown pavement');
assert(crossers.length > 20, 'people at the lights');

const a = {}, b = {};
for (const p of walkers) for (let t = 0; t < 300; t += 7.3) {
  peds.where(p, t, a); peds.where(p, t + 0.1, b);
  assert(a.x > d.x - 81 && a.x < d.x + 75 && Math.abs(a.z - d.z) < (p.stand ? 4 : 1.6), 'stays on the pavement');
  assert(Math.hypot(b.x - a.x, b.z - a.z) < 0.42, 'never jumps');
}
for (const p of crossers) {
  const sig = SIGNALS.find(s => s.x === p.mx && s.z === p.mz), arm = crossingArms(sig).find(m => Math.hypot((p.a.x + p.b.x) / 2 - sig.x - m.x * 7.4, (p.a.z + p.b.z) / 2 - sig.z - m.z * 7.4) < 0.75);
  const group = groupOf(sig, -arm.x, -arm.z);
  for (let t = 0; t < 96; t += 0.25) {
    peds.where(p, t, a); peds.where(p, t + 0.1, b);
    assert(Math.hypot(b.x - a.x, b.z - a.z) < 0.4, 'never jumps across the road');
    if (a.v > 0) assert(stateOf(sig, group, t) === 'red', 'crosses only on red for the cars');
  }
}
const does = new Set(); for (const p of peds.all()) for (let t = 0; t < 120; t += 3) does.add(peds.where(p, t, a).doing);
for (const k of ['walk', 'run', 'phone', 'chat', 'look', 'wait']) assert(does.has(k), 'somebody is doing: ' + k);
console.log(`pedestrians ok: ${walkers.length} walkers, ${crossers.length} at crossings`);
