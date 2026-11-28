// houses.js - the house models. Each is its own design (roof shape, storeys, porch, bay, wing, dormers, balcony,
// colours), not one box in eight paints. Local frame: front is +z, the body is 8 x 7 m, ground level is y = 0.2,
// and a garage, when there is one, hangs off the +x side.
import * as THREE from 'three';

const PI = Math.PI;
const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
const cyl = (r1, r2, h, n, x, y, z, col) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), col);
function join(list) {
  const pos = [], nor = [], col = [];
  for (let g of list) { if (g.index) g = g.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o;
}
// loose triangles, corners anticlockwise as seen from outside
const tris = (col, ...v) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals(); return paint(g, col); };
const sheet = (col, a, b, c, d) => [tris(col, a, b, c, a, c, d), tris('#5a5048', c, b, a, d, c, a)];     // a roof slope and its underside
const flat = (w, h, x, y, z, col, turn = 0) => paint(new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z), col);

// a window on a wall plane. face: 0 front, 1 back, 2 right, 3 left; u runs along the wall; out = distance of that wall
function window_(g, face, u, y, out, s, wd = 1.1, ht = 1.2) {
  const turn = [0, PI, PI / 2, -PI / 2][face];
  const put = (w, h, du, dy, off, col) => g.push(paint(new THREE.PlaneGeometry(w, h).translate(u + du, y + dy, out + off).rotateY(turn), col));
  const solid = (w, h, d, du, dy, off, col) => g.push(paint(new THREE.BoxGeometry(w, h, d).translate(u + du, y + dy, out + off).rotateY(turn), col));
  put(wd + 0.18, ht + 0.18, 0, 0, 0.012, s.frame); put(wd, ht, 0, 0, 0.024, '#34495c'); put(wd, ht * 0.45, 0, ht * 0.2, 0.03, '#5f7d96');
  if (s.panes === 'cross') { put(0.07, ht, 0, 0, 0.036, s.frame); put(wd, 0.06, 0, 0, 0.037, s.frame); }
  else if (s.panes === 'grid') { for (const k of [-1, 1]) { put(0.05, ht, k * wd / 6, 0, 0.036, s.frame); put(wd, 0.05, 0, k * ht / 6, 0.037, s.frame); } }
  else if (s.panes === 'sash') put(wd, 0.09, 0, 0.04, 0.036, s.frame);
  else put(0.05, ht, 0, 0, 0.036, s.frame);
  solid(wd + 0.34, 0.1, 0.16, 0, -ht / 2 - 0.13, 0.06, s.sill);
  if (s.lintel) solid(wd + 0.3, 0.16, 0.08, 0, ht / 2 + 0.16, 0.03, s.sill);
  if (s.shutter) for (const k of [-1, 1]) { solid(0.36, ht + 0.1, 0.05, k * (wd / 2 + 0.3), 0, 0.035, s.shutter); for (let r = -2; r <= 2; r++) put(0.28, 0.04, k * (wd / 2 + 0.3), r * ht / 6, 0.062, '#2b2724'); }
}

// pitched roof over a w x d rectangle, ridge along x. rx = half length of the ridge (shorter than the eaves = hipped)
function pitched(w, d, hgt, rise, roof, wall, hip) {
  const X = w / 2 + 0.35, Z = d / 2 + 0.5, e = hgt - 0.12, r = hgt + rise, rx = hip ? Math.max(0.4, w / 2 - d / 2 + 0.3) : X;
  const g = [...sheet(roof, [-X, e, Z], [X, e, Z], [rx, r, 0], [-rx, r, 0]), ...sheet(roof, [X, e, -Z], [-X, e, -Z], [-rx, r, 0], [rx, r, 0])];
  if (hip) g.push(tris(roof, [X, e, Z], [X, e, -Z], [rx, r, 0]), tris(roof, [-X, e, -Z], [-X, e, Z], [-rx, r, 0]));
  else { const top = hgt + rise * (d / 2) / Z; g.push(tris(wall, [w / 2, hgt, d / 2], [w / 2, hgt, -d / 2], [w / 2, top, 0]), tris(wall, [-w / 2, hgt, -d / 2], [-w / 2, hgt, d / 2], [-w / 2, top, 0])); }
  g.push(box(rx * 2, 0.12, 0.26, 0, r + 0.02, 0, '#34302d'));
  for (const s of [-1, 1]) g.push(box(X * 2, 0.15, 0.12, 0, e - 0.02, s * Z, '#ecebe6'));
  return g;
}
// barn-style roof: a steep lower slope and a flatter upper one
function gambrel(w, d, hgt, roof, wall) {
  const X = w / 2 + 0.3, Z = d / 2 + 0.4, e = hgt - 0.1, mz = d * 0.3, my = hgt + 1.7, r = hgt + 2.7, g = [];
  g.push(...sheet(roof, [-X, e, Z], [X, e, Z], [X, my, mz], [-X, my, mz]), ...sheet(roof, [-X, my, mz], [X, my, mz], [X, r, 0], [-X, r, 0]));
  g.push(...sheet(roof, [X, e, -Z], [-X, e, -Z], [-X, my, -mz], [X, my, -mz]), ...sheet(roof, [X, my, -mz], [-X, my, -mz], [-X, r, 0], [X, r, 0]));
  for (const s of [-1, 1]) { const x = s * w / 2, p = [[x, hgt, d / 2], [x, my - 0.15, mz], [x, r - 0.15, 0], [x, my - 0.15, -mz], [x, hgt, -d / 2]], q = s > 0 ? [...p] : [...p].reverse();
    for (let i = 1; i + 1 < q.length; i++) g.push(tris(wall, q[0], q[i + 1], q[i])); }
  g.push(box(X * 2, 0.12, 0.24, 0, r + 0.02, 0, '#34302d'));
  return g;
}

function house(s) {
  const w = 8, d = 7, hgt = s.h, two = hgt > 4.4, front = d / 2, g = [];
  const trim = s.trim || '#f1f0ea', st = { frame: trim, sill: s.sill || '#c9c6bd', panes: s.panes || 'cross', shutter: s.shutter, lintel: s.lintel };
  g.push(box(w, hgt + 2.2, d, 0, (hgt - 2.2) / 2, 0, s.wall), box(w + 0.12, 0.55, d + 0.12, 0, 0.2, 0, s.plinth || '#8b8780'));
  if (s.upper && two) g.push(box(w + 0.06, hgt - 2.9, d + 0.06, 0, 2.9 + (hgt - 2.9) / 2, 0, s.upper));          // another material upstairs
  if (s.band && two) g.push(box(w + 0.16, 0.16, d + 0.16, 0, 2.9, 0, trim));
  if (s.corners) for (const x of [-w / 2, w / 2]) for (const z of [-front, front]) g.push(box(0.22, hgt - 0.4, 0.22, x, (hgt - 0.4) / 2 + 0.4, z, trim));
  if (s.boards) for (let y = 0.75; y < hgt; y += 0.34) g.push(box(w + 0.05, 0.04, d + 0.05, 0, y, 0, s.boards));

  // roof
  const roofTall = s.rise || (s.shape === 'front' ? 2.5 : 2.35);
  if (s.shape === 'gable' || s.shape === 'hip') g.push(...pitched(w, d, hgt, roofTall, s.roof, s.wall, s.shape === 'hip'));
  else if (s.shape === 'front') { g.push(...pitched(d, w, hgt, roofTall, s.roof, s.upper && two ? s.upper : s.wall, false).map(p => p.rotateY(PI / 2))); window_(g, 0, 0, hgt + 0.75, front, { ...st, shutter: null }, 0.8, 0.7); }
  else if (s.shape === 'gambrel') { g.push(...gambrel(d, w, hgt, s.roof, s.wall).map(p => p.rotateY(PI / 2))); window_(g, 0, 0, hgt + 0.95, front, st, 1, 0.9); }
  else {                                                                   // flat: parapet, deck, a skylight and a roof plant
    g.push(box(w - 0.2, 0.1, d - 0.2, 0, hgt + 0.05, 0, s.roof));
    for (const [bw, bd, x, z] of [[w + 0.2, 0.24, 0, front], [w + 0.2, 0.24, 0, -front], [0.24, d - 0.2, w / 2, 0], [0.24, d - 0.2, -w / 2, 0]]) g.push(box(bw, 0.55, bd, x, hgt + 0.27, z, s.wall), box(bw + 0.1, 0.08, bd + 0.1, x, hgt + 0.58, z, s.cap || '#5a5f66'));
    g.push(box(1.4, 0.18, 1, -1.8, hgt + 0.2, -1, '#8fb3cc'), box(0.9, 0.55, 0.7, 2.2, hgt + 0.37, -1.4, '#b9bec4'));
    if (s.vigas) for (let x = -3.2; x <= 3.3; x += 1.28) g.push(cyl(0.11, 0.11, 0.6, 6, 0, 0, 0, '#6e4a2c').rotateX(PI / 2).translate(x, hgt - 0.35, front + 0.2));
  }
  // chimney
  if (s.chimney === 'side') g.push(box(0.55, hgt + 3, 1.1, -w / 2 - 0.2, (hgt + 3) / 2 - 0.3, -0.6, s.brick || '#9a6a55'), box(0.7, 0.14, 1.25, -w / 2 - 0.2, hgt + 2.75, -0.6, '#4a4440'));
  else if (s.chimney) g.push(box(0.55, 1.7, 0.55, w * 0.27, hgt + roofTall * 0.72, -1, s.brick || '#9a6a55'), box(0.68, 0.12, 0.68, w * 0.27, hgt + roofTall * 0.72 + 0.9, -1, '#4a4440'));

  // door
  const dx = s.door || 0;
  g.push(flat(1.22, 2.38, dx, 1.2, front + 0.015, trim), flat(0.98, 2.18, dx, 1.15, front + 0.03, s.doorCol || '#5b3a28'), flat(0.09, 0.2, dx + 0.3, 1.1, front + 0.045, '#d8c27a'), flat(0.6, 0.4, dx, 1.85, front + 0.045, '#5f7d96'));
  g.push(box(1.5, 0.2, 0.8, dx, 0.1, front + 0.4, '#a6a29a'));

  // windows: ground floor either side of the door (a wing or bay takes one side), upstairs, and round the other walls
  const low = 1.6, high = hgt - 1.3, cols = s.cols || [-2.45, 2.45];
  const taken = u => (s.wing && Math.sign(u) === s.wing) || (s.bay && Math.sign(u) === s.bay) || Math.abs(u - dx) < 1.1;
  for (const u of cols) if (!taken(u)) window_(g, 0, u, low, front, st, s.wide || 1.15);
  if (two) for (const u of s.up || [-2.45, 0, 2.45]) if (!(s.wing && Math.sign(u) === s.wing)) window_(g, 0, u, high, front, st, u ? 1.05 : 0.85);
  for (const y of two ? [low, high] : [low]) { for (const u of [-2.1, 2.1]) window_(g, 1, u, y, front, { ...st, shutter: null }); window_(g, 2, 0, y, w / 2, { ...st, shutter: null }, 0.95); window_(g, 3, s.chimney === 'side' ? -1.9 : 0, y, w / 2, { ...st, shutter: null }, 0.95); }

  // front wing: a gabled bump on one side
  if (s.wing) { const x = s.wing * 2.3, ww = 3.2, deep = 1.4, top = two ? hgt - 0.5 : hgt - 0.1;
    g.push(box(ww, top + 2.2, deep, x, (top - 2.2) / 2, front + deep / 2, s.wall), box(ww + 0.12, 0.55, deep + 0.12, x, 0.2, front + deep / 2, s.plinth || '#8b8780'));
    g.push(...pitched(deep + 0.2, ww, top, 1.15, s.roof, s.wall, false).map(p => p.rotateY(PI / 2).translate(x, 0, front + deep / 2)));
    window_(g, 0, x, low, front + deep, st, 1.5); if (two) window_(g, 0, x, top - 1.1, front + deep, st, 1.2, 1.05); }
  // bay window
  if (s.bay) { const x = s.bay * 2.45, deep = 0.7;
    g.push(box(2.3, 0.75, deep, x, 0.55, front + deep / 2, s.wall), box(2.3, 1.5, deep, x, 1.68, front + deep / 2, trim), box(2.55, 0.14, deep + 0.28, x, 2.5, front + deep / 2, s.roof));
    window_(g, 0, x, 1.66, front + deep, { ...st, shutter: null, lintel: false }, 1.8, 1.15); for (const k of [-1, 1]) g.push(flat(deep - 0.16, 1.15, x + k * 1.155, 1.66, front + deep / 2, '#34495c', k * PI / 2)); }
  // porch, canopy or hood over the door
  if (s.porch) { const pw = s.porch === 'full' ? w : 3.6, px = s.porch === 'full' ? 0 : dx, deep = 1.7, post = s.post || trim;
    g.push(box(pw, 0.3, deep, px, 0.15, front + deep / 2, s.deck || '#9a7a58'), ...sheet(s.roof, [px - pw / 2 - 0.15, 2.55, front + deep + 0.2], [px + pw / 2 + 0.15, 2.55, front + deep + 0.2], [px + pw / 2 + 0.15, 3.05, front], [px - pw / 2 - 0.15, 3.05, front]), box(pw + 0.2, 0.14, 0.14, px, 2.5, front + deep + 0.1, post));
    const n = s.porch === 'full' ? 5 : 3;
    for (let k = 0; k < n; k++) { const x = px - pw / 2 + 0.12 + k * (pw - 0.24) / (n - 1); if (n === 3 && k === 1) continue; g.push(box(0.14, 2.3, 0.14, x, 1.4, front + deep - 0.1, post)); }
    for (const k of [-1, 1]) { const a = px + k * 0.75, b = px + k * (pw / 2 - 0.12); if ((b - a) * k < 0.4) continue; g.push(box(Math.abs(b - a), 0.08, 0.08, (a + b) / 2, 1.1, front + deep - 0.1, post)); for (let x = Math.min(a, b) + 0.15; x < Math.max(a, b); x += 0.32) g.push(box(0.05, 0.75, 0.05, x, 0.68, front + deep - 0.1, post)); } }
  else if (s.hood === 'gable') g.push(...pitched(1.1, 1.8, 2.55, 0.6, s.roof, trim, false).map(p => p.rotateY(PI / 2).translate(dx, 0, front + 0.55)), box(0.09, 0.5, 0.09, dx - 0.8, 2.3, front + 0.1, trim), box(0.09, 0.5, 0.09, dx + 0.8, 2.3, front + 0.1, trim));
  else if (!s.noHood) g.push(box(1.9, 0.12, 1, dx, 2.55, front + 0.5, s.shape === 'flat' ? s.cap || '#5a5f66' : s.roof));
  // dormers on the front slope
  if (s.dormers) for (const x of s.dormers === 1 ? [0] : [-1.9, 1.9]) { const z = 2.2, y = hgt + roofTall * 0.34, dw = 1.25;
    g.push(box(dw, 1.15, 1.5, x, y + 0.4, z - 0.45, s.wall)); window_(g, 0, x, y + 0.55, z + 0.3, { ...st, shutter: null, lintel: false }, 0.75, 0.65);
    g.push(...pitched(1.7, dw, y + 0.98, 0.5, s.roof, s.wall, false).map(p => p.rotateY(PI / 2).translate(x, 0, z - 0.45))); }
  // balcony upstairs
  if (s.balcony && two) { const bw = s.balcony === 'full' ? w - 0.6 : 3.4, y = 3, rail = s.rail || '#3a3f46';
    g.push(box(bw, 0.14, 1.15, 0, y, front + 0.57, '#cfcac0'), box(bw, 0.07, 0.07, 0, y + 1, front + 1.1, rail));
    for (let x = -bw / 2 + 0.05; x <= bw / 2; x += (bw - 0.1) / Math.round(bw / 0.3)) g.push(box(0.04, 0.95, 0.04, x, y + 0.52, front + 1.1, rail));
    for (const k of [-1, 1]) g.push(box(0.05, 0.07, 1.1, k * bw / 2, y + 1, front + 0.57, rail)); }
  if (s.timber) { for (let y = s.upper ? 3 : 0.8; y < hgt; y += 0.9) g.push(box(w + 0.1, 0.09, d + 0.1, 0, y, 0, s.timber)); }
  if (s.panel) g.push(box(2, hgt - 0.35, 0.1, s.panelX || -2.9, (hgt - 0.35) / 2 + 0.35, front + 0.02, s.panel), box(0.1, hgt - 0.35, 2.6, w / 2 + 0.01, (hgt - 0.35) / 2 + 0.35, -1.6, s.panel));
  // window boxes with flowers
  if (s.flowers) for (const u of cols) if (!taken(u)) { g.push(box(1.2, 0.18, 0.24, u, low - 0.82, front + 0.14, '#6e4a2c')); for (let k = -2; k <= 2; k++) g.push(paint(new THREE.OctahedronGeometry(0.13, 0).translate(u + k * 0.23, low - 0.66, front + 0.15), k % 2 ? '#4c9440' : s.flowers)); }

  // garage
  if (s.garage) { const gx = w / 2 + 1.65, gd = d - 1.2, gz = -0.3, face = gz + gd / 2;
    g.push(box(3.3, 5, gd, gx, 0.4, gz, s.garageWall || s.wall));
    if (s.shape === 'flat') g.push(box(3.5, 0.2, gd + 0.2, gx, 3, gz, s.cap || '#5a5f66'));
    else g.push(...pitched(gd, 3.3, 2.9, 0.95, s.roof, s.wall, s.shape === 'hip').map(p => p.rotateY(PI / 2).translate(gx, 0, gz)));
    g.push(flat(2.8, 2.35, gx, 1.2, face + 0.015, trim), flat(2.6, 2.22, gx, 1.14, face + 0.03, s.gdoor || '#d6d7d3'));
    for (let k = 1; k < 4; k++) g.push(flat(2.6, 0.04, gx, k * 0.56, face + 0.045, '#8d8f8c')); }
  return join(g);
}

// the catalogue. set: where it is built ('town' also covers villages and suburbs)
const SPECS = [
  { set: 'town', h: 3.2, shape: 'gable', wall: '#e9dfc8', roof: '#8a4b3a', porch: 'full', chimney: true, garage: true, shutter: '#3f6b52' },
  { set: 'town', h: 5.6, shape: 'front', wall: '#a8604a', roof: '#3f4249', bay: -1, door: 1.4, up: [-2.2, 2.2], lintel: true, sill: '#e4ddcd', panes: 'sash', hood: 'gable', chimney: 'side' },
  { set: 'town', h: 3.2, shape: 'hip', wall: '#b9c6cd', roof: '#464a52', garage: true, wide: 1.5, panes: 'grid', corners: true, flowers: '#d6334a' },
  { set: 'town', h: 5.4, shape: 'gable', wall: '#d7ab72', roof: '#6e3f33', wing: -1, door: 0.7, up: [0.4, 2.6], band: true, chimney: true, hood: 'gable' },
  { set: 'town', h: 5.8, shape: 'flat', wall: '#eeede8', roof: '#8d8a82', panel: '#8a5a38', door: -0.6, cols: [1.9], wide: 2.6, up: [1.8], balcony: 'half', panes: 'plain', trim: '#3a3f46', garage: true, gdoor: '#4a4f56' },
  { set: 'town', h: 3.5, shape: 'gambrel', wall: '#9db39a', roof: '#7c3f34', porch: 'small', boards: '#8aa088', chimney: 'side', up: [] },
  { set: 'town', h: 3.4, shape: 'gable', wall: '#efd58f', roof: '#5b646e', dormers: 2, porch: 'full', chimney: true, panes: 'grid', rise: 2.8 },
  { set: 'town', h: 5.6, shape: 'hip', wall: '#f2efe6', roof: '#a85a42', balcony: 'full', band: true, corners: true, shutter: '#2f5877', door: 0 },
  { set: 'town', h: 3.1, shape: 'front', wall: '#bfd8cc', roof: '#5a4034', porch: 'full', boards: '#a9c4b7', flowers: '#f2c230' },
  { set: 'town', h: 5.5, shape: 'gable', wall: '#b56a52', roof: '#33373d', shutter: '#e9e4d6', lintel: true, panes: 'sash', garage: true, garageWall: '#cfc6b4', chimney: true, sill: '#e4ddcd' },
  { set: 'town', h: 3.2, shape: 'hip', wall: '#f0c4a4', roof: '#4d6350', bay: 1, door: -1.2, chimney: true, flowers: '#c8517a', corners: true },
  { set: 'town', h: 3.3, shape: 'flat', wall: '#a8adb2', roof: '#6f6c66', cap: '#26292e', panel: '#33373d', panelX: 2.9, door: 0.8, cols: [-2], wide: 2.8, panes: 'plain', trim: '#26292e', noHood: false },
  { set: 'town', h: 5.6, shape: 'front', wall: '#42607e', roof: '#2f3338', shutter: '#c9a24a', up: [-1.9, 1.9], porch: 'small', corners: true, band: true },
  { set: 'town', h: 3.2, shape: 'gable', wall: '#c9c4b8', roof: '#93493c', wing: 1, door: -0.8, garage: false, chimney: 'side', brick: '#8f5a48', panes: 'grid', plinth: '#6f6a62' },
  { set: 'town', h: 5.4, shape: 'gable', wall: '#e8e2d4', upper: '#e8e2d4', roof: '#4a3a30', timber: '#5a3c28', corners: true, trim: '#5a3c28', chimney: true, hood: 'gable', garage: true },

  { set: 'ski', h: 3.4, shape: 'front', wall: '#8a5a3a', roof: '#e8edf2', boards: '#6e4528', porch: 'full', rise: 3.1, chimney: 'side', brick: '#7a7670', post: '#6e4528' },
  { set: 'ski', h: 3.2, shape: 'gable', wall: '#9a6a44', roof: '#dfe7ee', boards: '#7a5032', dormers: 2, rise: 3, chimney: true, shutter: '#8f2f28', brick: '#7a7670' },
  { set: 'ski', h: 5.4, shape: 'front', wall: '#b9b3a8', upper: '#7d4f30', roof: '#eef2f6', balcony: 'full', rail: '#5a3c28', rise: 2.8, up: [-2, 2], chimney: 'side', brick: '#7a7670', garage: true, garageWall: '#7d4f30' },

  { set: 'desert', h: 3.4, shape: 'flat', wall: '#cf9d6e', roof: '#b08258', cap: '#b88458', vigas: true, trim: '#7a4a32', panes: 'plain', plinth: '#b0845c', porch: false },
  { set: 'desert', h: 5.3, shape: 'flat', wall: '#dcb48a', roof: '#b08258', cap: '#c09064', vigas: true, trim: '#3f7f8c', balcony: 'half', rail: '#6e4a2c', door: -1.4, doorCol: '#3f7f8c', plinth: '#b0845c' },
  { set: 'desert', h: 3.3, shape: 'hip', wall: '#e6c9a0', roof: '#b5603c', porch: 'full', post: '#6e4a2c', deck: '#b98a60', rise: 1.5, trim: '#6e4a2c', garage: true, plinth: '#b0845c' },

  { set: 'resort', h: 3.3, shape: 'hip', wall: '#fbf6ea', roof: '#c96b4a', porch: 'full', shutter: '#2f8f9d', rise: 1.8 },
  { set: 'resort', h: 3.2, shape: 'front', wall: '#f6c9c0', roof: '#f1efe8', porch: 'small', shutter: '#f4f4f0', boards: '#ecb8ae', flowers: '#d94fa8' },
  { set: 'resort', h: 5.6, shape: 'flat', wall: '#ffffff', roof: '#d9d2c0', cap: '#2f8f9d', trim: '#2f8f9d', balcony: 'full', rail: '#e9ecef', panes: 'plain', cols: [-2.2, 2.2], wide: 1.9, doorCol: '#2f8f9d', garage: true },
];

export function houseModels() { return SPECS.map(s => ({ set: s.set, garage: !!s.garage, door: s.door || 0, geo: house(s) })); }
