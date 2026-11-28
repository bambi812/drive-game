// Side-road traffic: busy in town, sparse in the mountains, on the road, and no two cars on top of each other.
// Run: node test/traffic-test.js
import * as W from '../public/world.js';
import { createLocalTraffic, along } from '../public/local-traffic.js';
import { SIGNALS, stateOf, CYCLE } from '../public/signals.js';
import { Traffic, MAIN_LIGHTS } from '../traffic.js';
let fail = 0; const ck = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fail++; };

const T = createLocalTraffic(), far = { x: 1e7, z: 1e7 };
const around = (x, z, amount = 1) => { const out = []; T.update(1000, 0.016, { x, z }, far, 300, amount, (c, p) => out.push({ x: p.x, y: p.y, z: p.z })); return out; };
const city = around(30, -330), shops = around(40, 660), peaks = around(-1200, -3100), high = around(4300, -2400), none = around(30, -330, 0);
ck(city.length >= 20, `downtown is busy (${city.length} cars within 300 m)`);
ck(shops.length >= 20, `shopping district is busy (${shops.length})`);
ck(peaks.length <= city.length / 4 && high.length <= city.length / 4, `mountains are quiet (${peaks.length} snow, ${high.length} highlands)`);
ck(none.length === 0, 'traffic amount 0 shows nothing');
ck(around(30, -330).length === city.length, 'same time gives the same cars');
ck(city.concat(shops, peaks).every(p => W.sideQuery(p.x, p.z, 8).d <= 4), 'every car is on a road');
let close = 0; for (const lane of T.lanes) for (let t = 0; t < 120; t += 7) { const pos = lane.cars.map(c => T.progress(lane, c, t).q).sort((a, b) => a - b); for (let i = 1; i < pos.length; i++) if (pos[i] - pos[i - 1] < 4.5) close++; }
ck(close === 0, `cars on the same road keep their distance (${close} bunched)`);
// traffic lights
ck(SIGNALS.length >= 12, `${SIGNALS.length} signalled junctions in town, ${MAIN_LIGHTS} of them on the main road`);
ck(SIGNALS.every(s => [0, 5, 13, 19].every(t => !(stateOf(s, 0, t) === 'green' && stateOf(s, 1, t) === 'green'))), 'the two directions are never green together');
let stopped = 0, ran = 0, passes = 0;
for (const lane of T.lanes) { if (!lane.stops.length) continue; for (const c of lane.cars.slice(0, 3)) { let prev = null;
  for (let t = c.o; t < c.o + lane.T.total * 2; t += 0.2) {
    const o = T.progress(lane, c, t); if (prev !== null) for (const st of lane.stops) if (prev <= st.q + 1.5 && o.q > st.q + 1.5 && o.q - prev < 20) { passes++; if (stateOf(st.sig, st.group, t) === 'red') ran++; }
    if (o.v === 0) stopped++; prev = o.q; } } }
ck(passes > 50 && ran === 0 && stopped > 0, `side-road cars stop at red lights (${ran} of ${passes} passes ran a red, over two laps)`);
{ const city = new Traffic(48), t0 = 1000; let red = 0, through = 0; for (let i = 0; i < 4000; i++) { const before = city.cars.map(c => c.s); city.step(0.05, [], t0 + i * 0.05); void before; if (i % 20 === 0) red += city.cars.filter(c => c.v < 0.3).length; through += 0; }
  ck(red > 0, `main-road cars stop for the lights too (${red} standing samples)`); }
// a driver copes with a player standing in front: waits, or steers round (which one depends on who is coming the other way)
let first = null; T.update(1000, 0.016, { x: 30, z: -330 }, far, 200, 1, (c, p) => { first ||= { c, x: p.x, z: p.z, fx: p.fx, fz: p.fz }; });
const me = { x: first.x + first.fx * 7, z: first.z + first.fz * 7 };
let closest = null;
for (let i = 1; i <= 120; i++) T.update(1000 + i / 60, 1 / 60, { x: 30, z: -330 }, me, 200, 1, (c, p) => { if (c === first.c) closest = Math.min(closest ?? 99, Math.hypot(p.x - me.x, p.z - me.z)); });
ck(closest !== null && closest > 2.2, `a car waits behind the player or goes round, never into them (closest ${closest?.toFixed(1)} m)`);
console.log(fail ? 'FAIL' : 'PASS'); process.exit(fail ? 1 : 0);
