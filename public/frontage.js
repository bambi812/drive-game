// frontage.js - what real shops put out on the pavement: crates of fruit at the grocer, buckets at the florist, a rail
// of clothes, a chalk board by the cafe, pots by the bank. Kept against the shop wall and clear of the door.
import * as THREE from 'three';

export function buildFrontage({ merge, paint, instances, stdV, solidAdd, fronts }) {
  let seed = 515; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = (w, h, d, x, y, z, col, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return paint(g.translate(x, y, z), col); };
  const cyl = (r1, r2, h, x, y, z, col, n = 8) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), col);
  const ball = (r, x, y, z, col, sy = 1) => paint(new THREE.IcosahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z), col);

  // +z is the street
  const crates = [];
  for (const [x, fruit] of [[-0.42, '#e8741c'], [0.42, '#c81e24']]) {
    crates.push(box(0.76, 0.46, 0.5, x, 0.23, 0, '#8a6a45'), box(0.74, 0.07, 0.48, x, 0.5, 0.01, '#a07c50', 0.22), box(0.06, 0.5, 0.52, x - 0.37, 0.25, 0, '#6f5336'));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) crates.push(ball(0.085, x - 0.25 + i * 0.17, 0.6 - j * 0.032, -0.14 + j * 0.15, fruit));
  }
  const flowers = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36, z = i % 2 ? 0.14 : -0.1, h = i % 2 ? 0.26 : 0.4, col = ['#e3263f', '#ffd21f', '#ff77b0', '#f4f1ea', '#8a52d6'][i];
    flowers.push(cyl(0.14, 0.1, h, x, h / 2, z, '#7d858d'));
    for (let k = 0; k < 9; k++) { const a = k * 2.4, d = k ? 0.05 + (k % 3) * 0.035 : 0; flowers.push(cyl(0.006, 0.006, 0.2, x + Math.cos(a) * d * 0.6, h + 0.08, z + Math.sin(a) * d * 0.6, '#3d7a2e', 4), ball(0.045, x + Math.cos(a) * d, h + 0.2 + (k % 3) * 0.02, z + Math.sin(a) * d, col, 0.8)); }
  }
  const rail = [box(1.5, 0.03, 0.03, 0, 1.45, 0, '#c9ced4'), cyl(0.018, 0.018, 1.45, -0.74, 0.72, 0, '#c9ced4'), cyl(0.018, 0.018, 1.45, 0.74, 0.72, 0, '#c9ced4'), box(0.04, 0.03, 0.5, -0.74, 0.02, 0, '#8a9199'), box(0.04, 0.03, 0.5, 0.74, 0.02, 0, '#8a9199')];
  ['#c8443a', '#2f6fd0', '#f1ede4', '#2f8a5a', '#e8b53a', '#23262e', '#e98fb0', '#6b4a8a'].forEach((col, i) => { const x = -0.6 + i * 0.172; rail.push(box(0.06, 0.62, 0.4, x, 1.07, 0, col), box(0.05, 0.1, 0.22, x, 1.4, 0, col)); });
  const board = (frame, ink) => [box(0.56, 0.86, 0.04, 0, 0.44, 0.13, frame, -0.24), box(0.46, 0.7, 0.012, 0, 0.47, 0.155, '#23282b', -0.24), box(0.56, 0.86, 0.04, 0, 0.44, -0.13, frame, 0.24),
    ...[0.66, 0.54, 0.44, 0.34].map((y, i) => box(i ? 0.32 - i * 0.03 : 0.36, i ? 0.03 : 0.07, 0.008, 0, y, 0.165 + (0.47 - y) * 0.245, i ? '#e9e6da' : ink, -0.24))];
  const pot = [cyl(0.24, 0.17, 0.46, 0, 0.23, 0, '#b0623c', 10), cyl(0.26, 0.26, 0.05, 0, 0.47, 0, '#9a5232', 10), ball(0.3, 0, 0.76, 0, '#3f7a32', 1.15), ball(0.2, 0.08, 1.05, 0.04, '#4f9040'), ball(0.18, -0.12, 0.92, -0.05, '#356b2a')];
  const books = [box(1.1, 0.06, 0.46, 0, 0.72, 0, '#7a5433'), box(1.0, 0.05, 0.4, 0, 0.3, 0, '#7a5433'), ...[-0.52, 0.52].map(x => box(0.06, 0.72, 0.42, x, 0.36, 0, '#634327'))];
  for (let i = 0; i < 22; i++) { const x = -0.45 + (i % 11) * 0.09; books.push(box(0.065, 0.2 + (i * 7 % 5) * 0.015, 0.24, x, i < 11 ? 0.86 : 0.44, 0, ['#b23a35', '#2f5f9e', '#e2b33c', '#2f7d52', '#e9e4d6'][(i * 3) % 5])); }

  const KINDS = {
    market: { items: [crates, crates], r: 0.34 }, flowers: { items: [flowers, flowers], r: 0.32 }, fashion: { items: [rail], r: 0.3 }, books: { items: [books, board('#7a5433', '#ffd23f')], r: 0.3 },
    cafe: { items: [board('#7a5433', '#ffd23f'), pot], r: 0.25 }, bakery: { items: [board('#c99a5b', '#ff9f5a'), pot], r: 0.25 }, burger: { items: [board('#c8102e', '#ffc72c')], r: 0.25 },
    sushi: { items: [board('#1c1c1c', '#ff5b5b'), pot], r: 0.25 }, trattoria: { items: [board('#2f5a30', '#fff3d8'), pot], r: 0.25 }, pharmacy: { items: [pot], r: 0.25 },
    bank: { items: [pot, pot], r: 0.25 }, electronics: { items: [board('#10429a', '#ffd400')], r: 0.25 }, arcade: { items: [pot], r: 0.25 }, music: { items: [board('#23262e', '#ff5fae')], r: 0.25 },
  };
  const places = new Map();          // geometry parts -> [{x, y, z, ry}]
  for (const f of fronts) {
    const kind = KINDS[f.kind]; if (!kind) continue;
    const s = Math.sin(f.ry), c = Math.cos(f.ry), taken = [[f.door, (f.gap || 1.6) / 2 + 0.55]];
    kind.items.forEach((parts, n) => {
      const half = parts === crates || parts === flowers ? 0.85 : parts === rail || parts === books ? 0.78 : 0.3;
      for (let tries = 0; tries < 8; tries++) {
        const side = (n + tries) % 2 ? -1 : 1, lx = side * (f.w / 2 - half - 0.3 - rnd() * Math.max(0, f.w / 2 - 2.4));
        if (Math.abs(lx) > f.w / 2 - half || taken.some(([at, need]) => Math.abs(lx - at) < need + half)) continue;
        const lz = 0.55, x = f.fx + lx * c + lz * s, z = f.fz - lx * s + lz * c;
        taken.push([lx, half + 0.1]); let l = places.get(parts); if (!l) places.set(parts, l = []); l.push({ x, y: f.y, z, ry: f.ry });
        solidAdd(x, z, kind.r);
        break;
      }
    });
  }
  for (const [parts, list] of places) instances(merge(parts.map(g => g.clone())), stdV, list, { cast: false, receive: true, lod: 'small' });
  return [...places.values()].reduce((n, l) => n + l.length, 0);
}
