// Navigation: every teleport spot / point of interest is reachable by road, routes are sensible, guidance advances.
// Run: node test/nav-test.js
import * as W from '../public/world.js';
import { buildGraph, findRoute, guide, remainder } from '../public/nav.js';
let fail = 0; const ck = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fail++; };
const g = buildGraph(W);
const seen = new Uint8Array(g.nodes.length), stack = [0]; seen[0] = 1; while (stack.length) for (const [j] of g.adj[stack.pop()]) if (!seen[j]) { seen[j] = 1; stack.push(j); }
const lost = new Set(g.nodes.filter((_, i) => !seen[i]).map(n => n.road));
ck(lost.size === 0, `all ${g.nodes.length} road points are connected${lost.size ? ' - cut off: ' + [...lost] : ''}`);
const P = { port: [-100, 1800], downtown: [0, -170], resort: [-2300, 360], strip: [2560, -698], summit: [-950, -2300], speedway: [2020, 1470], lake: [520, -1270] };
let worst = 0;
for (const [a, from] of Object.entries(P)) for (const [b, to] of Object.entries(P)) {
  if (a === b) continue; const r = findRoute(g, { x: from[0], z: from[1] }, { x: to[0], z: to[1] });
  if (!r) { ck(false, `no route ${a} -> ${b}`); continue; } worst = Math.max(worst, r.length / Math.hypot(to[0] - from[0], to[1] - from[1]));
}
ck(worst < 7, `longest detour x${worst.toFixed(1)} of the straight line`);
const r = findRoute(g, { x: -100, z: 1800 }, { x: 520, z: -1270 });
ck(r.turns.length >= 2 && r.turns.at(-1).type === 'arrive', `port -> lake: ${(r.length / 1000).toFixed(2)} km, turns: ${r.turns.map(t => t.type).join(' ')}`);
const mid = r.pts[Math.floor(r.pts.length / 2)], gm = guide(r, mid.x, mid.z), start = guide(r, r.pts[0].x, r.pts[0].z);
ck(start.remaining > gm.remaining && gm.off < 1, `guidance advances (${start.remaining.toFixed(0)} m -> ${gm.remaining.toFixed(0)} m left)`);
ck(guide(r, mid.x + 80, mid.z + 80).off > 35, 'leaving the route is detected');
// the route knows which way the car faces, and what has been driven drops off it
{ const R = W.ROAD, i = 50, from = { x: R.X[i], z: R.Z[i] }, tx = R.TX[i], tz = R.TZ[i], yaw = Math.atan2(tx, tz), to = { x: -2300, z: 370 };
  // from here both ways round reach the resort, so the route should follow the nose of the car
  const sets = y => { const q = findRoute(g, { ...from, yaw: y }, to), a = q.pts[0], b = q.pts.find(p => Math.hypot(p.x - a.x, p.z - a.z) > 15); return (b.x - a.x) * Math.sin(y) + (b.z - a.z) * Math.cos(y); };
  ck(sets(yaw) > 0 && sets(yaw + Math.PI) > 0, 'whichever way the car faces, the route sets off ahead');
  // somewhere just behind: not worth a trip round the whole map, so turn back
  const back = findRoute(g, { ...from, yaw }, { x: from.x - tx * 80, z: from.z - tz * 80 });
  ck(back.length < 250 && guide(back, from.x, from.z, yaw).next.type === 'uturn', `a place just behind: turn round (${back.length.toFixed(0)} m)`);
  const q = findRoute(g, { ...from, yaw }, to), p = q.pts[5], h = Math.atan2(q.pts[6].x - p.x, q.pts[6].z - p.z);
  ck(!guide(q, p.x, p.z, h).wrongWay && guide(q, p.x, p.z, h + Math.PI).next.type === 'uturn', 'facing the wrong way asks for a U-turn');
  const left = remainder(q, 500); let len = 0; for (let k = 1; k < left.length; k++) len += Math.hypot(left[k].x - left[k - 1].x, left[k].z - left[k - 1].z);
  ck(Math.abs(len - (q.length - 500)) < 1, `the driven part is gone (${len.toFixed(0)} of ${q.length.toFixed(0)} m left)`); }
console.log(fail ? `FAIL (${fail})` : 'PASS'); process.exit(fail ? 1 : 0);
