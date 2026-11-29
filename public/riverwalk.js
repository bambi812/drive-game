// riverwalk.js - the two banks of the river in town: a promenade that follows the water, with a railing, lamps and
// benches looking out over it, and mown lawn with shady groups of trees and flower beds up to the street behind.
// Built into the town's merged meshes. Returns the routes people stroll.
import * as THREE from 'three';

// kit: the town's own helpers (see town.js)
export function buildRiverwalk({ W, add, paint, CYL, drapeGrid, blob, tree, bench, bin, taken, solidAdd, setH, R, pick, rnd }) {
  const walks = [], STEP = 4, WIDE = 4.4, PATH = '#efe2c4';
  const free = (x, z, room) => !taken(x, z) && !W.parkAt(x, z) && !W.pavedAt(x, z) && W.carve(x, z) < 0.04 && W.terrainH(x, z) > 1.6 && W.anyRoadDist(x, z, room + 2) > room;
  const ground = (x, z) => W.terrainH(x, z);
  // north bank: south from River Drive to the water; south bank: north from South Bank
  for (const [road, dir] of [[-40, 1], [380, -1]]) {
    const line = [];
    for (let x = -1160; x <= 1100; x += STEP) {
      let edge = null;
      for (let z = road + dir * 12; (z - road) * dir < 340; z += dir * 2) if (W.carve(x, z) > 0.04) { edge = z; break; }
      line.push(edge === null ? null : { x, z: edge - dir * 8, room: (edge - road) * dir - 8 });
    }
    // the water's edge is ragged: the walk takes a gentle line along it, never nearer the water than the edge itself
    const smooth = line.map((p, i) => { if (!p) return null; let sum = 0, n = 0, near = p.z * dir; for (let k = -8; k <= 8; k++) { const q = line[i + k]; if (!q) continue; sum += q.z; n++; if (Math.abs(k) <= 3) near = Math.min(near, q.z * dir); } return { x: p.x, z: dir * Math.min(sum / n * dir, near), room: p.room }; });
    let run = [];
    const close = () => { if (run.length > 12) build(run, road, dir); run = []; };
    for (const p of smooth) {
      if (!p || p.room < 14 || !free(p.x, p.z, 10) || (run.length && Math.abs(p.z - run[run.length - 1].z) > 8)) close();
      else run.push(p);
    }
    close();
  }

  function strip(a, b, wide) {                                  // one length of paving from a to b
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    const q = [[a, -1], [a, 1], [b, 1], [b, -1]].map(([p, s]) => { const x = p.x + nx * s * wide / 2, z = p.z + nz * s * wide / 2; return [x, ground(x, z) + 0.1, z]; }), tri = [q[0], q[1], q[2], q[0], q[2], q[3]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(v => [v[0] / 3, v[2] / 3]), 2));
    g.computeVertexNormals(); add('path', a.x, a.z, paint(g, PATH));
  }

  function build(run, road, dir) {
    const route = [];
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i], b = run[i + 1];
      strip(a, b, WIDE);
      // the railing on the water side
      const wx = a.x, wz = a.z + dir * (WIDE / 2 + 0.7), ex = b.x, ez = b.z + dir * (WIDE / 2 + 0.7), l = Math.hypot(ex - wx, ez - wz), ry = Math.atan2(-(ez - wz), ex - wx), h = ground(wx, wz);
      add('solid', wx, wz, paint(new THREE.BoxGeometry(0.1, 1.05, 0.1).translate(wx, h + 0.52, wz), '#38444c'));
      for (const y of [0.55, 1.02]) add('solid', wx, wz, paint(new THREE.BoxGeometry(l, 0.07, 0.06).rotateY(ry).translate((wx + ex) / 2, (h + ground(ex, ez)) / 2 + y, (wz + ez) / 2), '#38444c'));
      for (let k = 0; k < 4; k++) solidAdd(wx + (ex - wx) * k / 4, wz + (ez - wz) * k / 4, 0.55);
      route.push({ x: a.x, y: ground(a.x, a.z) + 0.1, z: a.z, wide: true });
    }
    route.gap = 22; walks.push(route);
    // lamps, benches and bins along the land side
    for (let i = 3; i < run.length - 3; i += 6) {
      const p = run[i], z = p.z - dir * (WIDE / 2 + 0.7), h = ground(p.x, z);
      add('solid', p.x, z, CYL(0.07, 0.09, 3.6, 6, p.x, h + 1.8, z, '#2f3a33'));
      add('neon', p.x, z, paint(new THREE.SphereGeometry(0.24, 10, 8).translate(p.x, h + 3.75, z), '#fff1c4'));
      solidAdd(p.x, z, 0.18);
      const seat = run[Math.min(run.length - 1, i + 2 + ((rnd() * 2) | 0))], sz = seat.z - dir * (WIDE / 2 + 0.9);
      bench(seat.x, sz, dir > 0 ? 0 : Math.PI);
      if (rnd() < 0.3) bin(seat.x + 1.7, sz);
    }
    // the lawn between the street and the walk, in mown stripes
    const back = road + dir * 11;
    for (let i = 0; i + 2 < run.length; i += 2) {
      const x = run[i].x, to = Math.min(run[i].z * dir, run[i + 2].z * dir) * dir - dir * (WIDE / 2);
      for (let z = back; (to - z) * dir > 1; z += dir * 8) {
        const z1 = (to - z) * dir > 8 ? z + dir * 8 : to;
        if (free(x + 4, (z + z1) / 2, 9)) drapeGrid('lawn', x, Math.min(z, z1), 8, Math.abs(z1 - z), 0.05, (x / 8) % 2 ? '#eaf6dd' : '#cfe3bf');
      }
    }
    // winding paths down from the street to the water, wherever there is open lawn the whole way
    const paths = [];
    for (let i = 6 + ((rnd() * 8) | 0); i < run.length - 6; i += 16 + ((rnd() * 14) | 0)) {
      const end = run[i], depth = (end.z - back) * dir; if (depth < 18) continue;
      const lean = R(-22, 22), swing = R(-9, 9), n = Math.ceil(depth / 4), pts = [];
      for (let k = 0; k <= n; k++) { const t = k / n; pts.push({ x: end.x + lean * (1 - t) + Math.sin(t * Math.PI * 2) * swing, z: back + (end.z - back) * t }); }
      if (!pts.every(p => free(p.x, p.z, 9))) continue;
      for (let k = 0; k < n; k++) strip(pts[k], pts[k + 1], 3);
      const down = pts.map(p => ({ x: p.x, y: ground(p.x, p.z) + 0.1, z: p.z, wide: true })); down.gap = 30; walks.push(down); paths.push(...pts);
    }
    // groves with open meadow between them, and a flower bed here and there
    const off = (x, z) => paths.every(p => Math.hypot(p.x - x, p.z - z) > 4);
    for (let i = 2; i < run.length - 2; i += 2) {
      for (let deep = 4; deep < (run[i].z - back) * dir - 6; deep += 8) {
        const x = run[i].x + R(-3.5, 3.5), z = back + dir * deep + R(-3.5, 3.5);
        if (W.fbm(x / 38 + 7, z / 38 + 3) < 0.52 || !free(x, z, 11) || !off(x, z)) continue;
        setH(ground(x, z)); tree(x, z, R(0.5, 0.9), rnd() < 0.12);
      }
      const p = run[i], cz = p.z - dir * R(5, 9);
      if (rnd() < 0.05 && (cz - back) * dir > 3 && free(p.x, cz, 12) && off(p.x, cz)) {
        blob('flat', p.x, cz, 2.8, ground(p.x, cz) + 0.12, '#4f7a3a', 0.14, R(0, 6));
        const col = pick(['#e63946', '#f2c230', '#f48fb1', '#8d5bb5']);
        for (let n = 0; n < 60; n++) { const a = R(0, 6.28), d = Math.sqrt(rnd()) * 2.4, x = p.x + Math.cos(a) * d, z = cz + Math.sin(a) * d; add('fine', x, z, paint(new THREE.IcosahedronGeometry(R(0.14, 0.24), 0).translate(x, ground(x, z) + 0.3, z), n % 4 ? col : '#3f8a44')); }
      }
    }
  }
  return { walks };
}
