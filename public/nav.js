// nav.js - road navigation: a graph of every road, shortest route (A*), turn-by-turn instructions. Pure math, tested in node.
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function buildGraph(W) {
  const nodes = [], adj = [];
  const node = (x, z, road) => { nodes.push({ x, z, road }); adj.push([]); return nodes.length - 1; };
  const link = (a, b) => { if (a === b || adj[a].some(e => e[0] === b)) return; const d = dist(nodes[a], nodes[b]); adj[a].push([b, d]); adj[b].push([a, d]); };
  const line = (pts, road, closed = false) => { let first = -1, prev = -1; pts.forEach(p => { const n = node(p.x, p.z, road); if (prev >= 0) link(prev, n); else first = n; prev = n; }); if (closed) link(prev, first); };
  const R = W.ROAD, main = []; for (let i = 0; i < R.N; i += 3) main.push({ x: R.X[i], z: R.Z[i] }); line(main, 'main', true);
  W.SIDE_ROADS.forEach((pts, k) => line(pts.filter((p, i) => i % 2 === 0 || i === pts.length - 1), 'side' + k));
  // junctions: nodes of different roads that touch
  const G = 20, grid = new Map(); nodes.forEach((p, i) => { const k = Math.floor(p.x / G) * 4096 + Math.floor(p.z / G); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); });
  const best = new Map();      // per (node, other road): only its closest node
  nodes.forEach((p, i) => { const cx = Math.floor(p.x / G), cz = Math.floor(p.z / G);
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) for (const j of grid.get(a * 4096 + b) || []) { const q = nodes[j]; if (q.road === p.road) continue; const d = dist(p, q); if (d > 13) continue; const key = i + '|' + q.road, cur = best.get(key); if (!cur || d < cur[1]) best.set(key, [j, d]); } });
  for (const [key, [j]] of best) link(+key.split('|')[0], j);
  return { nodes, adj };
}
export function nearestNode(g, x, z) { let bi = 0, bd = Infinity; for (let i = 0; i < g.nodes.length; i++) { const d = (g.nodes[i].x - x) ** 2 + (g.nodes[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; }

// the piece of road nearest to a point: its two end nodes and the point on it
function nearestEdge(g, x, z) {
  let best = null, bd = Infinity;
  for (let i = 0; i < g.nodes.length; i++) for (const [j] of g.adj[i]) { if (j < i) continue; const a = g.nodes[i], b = g.nodes[j], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))), px = a.x + ex * u, pz = a.z + ez * u, d = (x - px) ** 2 + (z - pz) ** 2; if (d < bd) { bd = d; best = { a: i, b: j, x: px, z: pz }; } }
  return best;
}
const BACK = 450;       // metres a route is willing to go further rather than make the driver turn round
// A* between two world points; returns {pts, turns, length, to} or null.
// from.yaw (optional) is the way the car faces: the route sets off forwards unless turning round is clearly shorter.
export function findRoute(g, from, to) {
  const t = nearestNode(g, to.x, to.z), n = g.nodes.length, cost = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap = [];
  const push = (f, i) => { heap.push([f, i]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
  const faces = from.yaw !== undefined, e = nearestEdge(g, from.x, from.z), fx = faces ? Math.sin(from.yaw) : 0, fz = faces ? Math.cos(from.yaw) : 0;
  const ahead = !faces ? null : (g.nodes[e.b].x - g.nodes[e.a].x) * fx + (g.nodes[e.b].z - g.nodes[e.a].z) * fz >= 0 ? e.b : e.a, behind = ahead === null ? null : ahead === e.a ? e.b : e.a;
  const seed = (i, extra) => { cost[i] = dist(e, g.nodes[i]) + extra; push(cost[i] + dist(g.nodes[i], g.nodes[t]), i); };
  seed(e.a, e.a === behind ? BACK : 0); seed(e.b, e.b === behind ? BACK : 0);
  while (heap.length) { const [, i] = pop(); if (done[i]) continue; done[i] = 1; if (i === t) break;
    for (const [j, d] of g.adj[i]) { const c = cost[i] + d + (i === ahead && j === behind && prev[i] < 0 ? BACK : 0); if (c < cost[j]) { cost[j] = c; prev[j] = i; done[j] = 0; push(c + dist(g.nodes[j], g.nodes[t]), j); } } }
  if (cost[t] === Infinity) return null;
  const ids = []; for (let i = t; i >= 0 && ids.length <= n; i = prev[i]) ids.push(i); ids.reverse();
  const pts = [{ x: e.x, z: e.z }, ...ids.map(i => ({ x: g.nodes[i].x, z: g.nodes[i].z }))], junction = [false, ...ids.map(i => g.adj[i].length >= 3)];
  if (pts.length > 2 && dist(pts[0], pts[1]) < 0.5) { pts.splice(1, 1); junction.splice(1, 1); }
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i - 1], pts[i]));
  const route = { pts, at, length: at[at.length - 1], to: { x: to.x, z: to.z } };
  route.turns = turnsOf(route, junction);
  return route;
}
// the part of a route still to be driven, from s metres along it
export function remainder(r, s) {
  if (s >= r.length) return [r.pts[r.pts.length - 1]];
  let i = 0; while (i < r.pts.length - 2 && r.at[i + 1] <= s) i++;
  return [along(r, s), ...r.pts.slice(i + 1)];
}
const along = (r, s) => { let i = 0; while (i < r.pts.length - 2 && r.at[i + 1] < s) i++; const a = r.pts[i], b = r.pts[i + 1] || a, u = Math.max(0, Math.min(1, (s - r.at[i]) / ((r.at[i + 1] - r.at[i]) || 1))); return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }; };
// a turn is a junction where the route changes heading (positive angle = left, as the car sees it)
function turnsOf(r, junction) {
  const out = [];
  for (let i = 1; i < r.pts.length - 1; i++) {
    if (!junction[i]) continue; const s = r.at[i], a = along(r, s - 30), m = r.pts[i], b = along(r, s + 30);
    const h0 = Math.atan2(m.x - a.x, m.z - a.z), h1 = Math.atan2(b.x - m.x, b.z - m.z), d = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)) * 180 / Math.PI;
    if (Math.abs(d) < 32) continue;
    const turn = { s, angle: d, type: Math.abs(d) > 135 ? 'uturn' : (d > 0 ? 'left' : 'right') };
    const last = out[out.length - 1]; if (last && s - last.s < 45) { if (Math.abs(d) > Math.abs(last.angle)) out[out.length - 1] = turn; } else out.push(turn);
  }
  out.push({ s: r.length, angle: 0, type: 'arrive' });
  return out;
}
export const TURN_TEXT = { left: 'Turn left', right: 'Turn right', uturn: 'Turn around', arrive: 'Destination' };
// progress along a route for a position: {s, off (distance from the route), wrongWay, next turn, toNext, remaining}
// yaw (optional): facing away from the route's direction asks for a U-turn first
export function guide(r, x, z, yaw) {
  let bd = Infinity, bs = 0;
  for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - a.x - ex * u, z - a.z - ez * u); if (d < bd) { bd = d; bs = r.at[i] + u * (r.at[i + 1] - r.at[i]); } }
  let wrongWay = false;
  if (yaw !== undefined && r.length - bs > 15) { const a = along(r, bs), b = along(r, bs + 12), len = Math.hypot(b.x - a.x, b.z - a.z); if (len > 1) wrongWay = ((b.x - a.x) * Math.sin(yaw) + (b.z - a.z) * Math.cos(yaw)) / len < -0.34; }      // more than 110 degrees off
  const next = wrongWay ? { s: bs, angle: 180, type: 'uturn' } : r.turns.find(t => t.s > bs + 4) || r.turns[r.turns.length - 1];
  return { s: bs, off: bd, wrongWay, next, toNext: Math.max(0, next.s - bs), remaining: Math.max(0, r.length - bs) };
}
