// streets.js - what makes a road in town look like a street: a raised kerb stone with a gutter (red where you may not
// park), cars parked along it, parking meters, fire hydrants, bins, newspaper boxes, stop signs and manhole covers.
import * as THREE from 'three';
import * as W from './world.js';
import { SIGNALS } from './signals.js';
import { TRAFFIC_MODELS } from './traffic-real.js';

const PI = Math.PI;
const SHOPPY = new Set(['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown']);
const SMALL = TRAFFIC_MODELS.map((m, i) => ({ ...m, i })).filter(m => m.len < 5.2 && m.wid < 2 && !['police', 'ambulance', 'taxi1'].includes(m.id));
const CELL = 100;

// runs: stretches of pavement edge, each {pts: [{x, y, z, tx, tz, cross}], side, half, park}
// extra: cars standing in private driveways [{x, y, z, yaw}]; keep: places whose way in must stay clear [{x, z, r}]
export function buildStreets({ pavements, scene, merge, paint, instances, canvasTex, stdV, solidAdd, runs, extra = [], keep = [], busStops = [] }) {
  keep = [...keep, ...busStops.map(b => ({ x: b.x, z: b.z, r: 13 }))];
  let seed = 7331; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[(rnd() * a.length) | 0];
  const cells = new Map(), parked = new Map();
  const total = SMALL.reduce((s, m) => s + m.w, 0), model = () => { let k = rnd() * total; for (const m of SMALL) if ((k -= m.w) <= 0) return m.i; return SMALL[0].i; };
  const bays = [];                                   // the cars at the kerb: each has an owner (citizens.js)
  const park = (x, y, z, yaw, m = model()) => {
    const k = Math.floor(x / CELL) * 8192 + Math.floor(z / CELL); let l = parked.get(k); if (!l) parked.set(k, l = []);
    const { len, wid } = TRAFFIC_MODELS[m], car = { x, y, z, yaw, model: m, color: (rnd() * 8) | 0, hl: len / 2 - 0.05, hw: wid / 2, solids: [] }; l.push(car);
    const fx = Math.sin(yaw), fz = Math.cos(yaw); for (const s of [-1, 0, 1]) { const [list, solid] = solidAdd(x + fx * s * (len - wid) / 2, z + fz * s * (len - wid) / 2, wid / 2); solid.car = car; car.solids.push([list, solid]); }
    return car;
  };
  const quad = (key, x, z, v, col) => {
    const k = key + ',' + Math.floor(x / 400) + ',' + Math.floor(z / 400); let c = cells.get(k); if (!c) cells.set(k, c = { pos: [], col: [], idx: [] });
    const o = c.pos.length / 3; for (const p of v) { c.pos.push(...p); c.col.push(col.r, col.g, col.b); } c.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  };
  const STONE = new THREE.Color('#bfbdb6'), STONE2 = new THREE.Color('#a9a7a1'), RED = new THREE.Color('#c42f24'), BLUE = new THREE.Color('#1f5fc4'), WHITE = new THREE.Color('#eceae2'), YELLOW = new THREE.Color('#e8b81f'), GUTTER = new THREE.Color('#2f3034'), LINE = new THREE.Color('#d8d8d0');
  const L = { hydrant: [], meter: [], bin: [], news: [], stop: [], pole: [], hole: [], drain: [] };

  for (const run of runs) {
    const { pts, side, half } = run; if (pts.length < 4) continue;
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const len = s[s.length - 1];
    const at = (p, lat, up) => [p.x - p.tz * side * lat, p.y + (p.cross || 0) * side * lat + up, p.z + p.tx * side * lat];
    // kerb stones and gutter. In town the stones are painted: blue and white where you may park, red and white where you
    // may not (junctions, lights, ways in), red and yellow at a bus stop
    const town = !!W.districtAt(pts[pts.length >> 1].x, pts[pts.length >> 1].z, 1.05);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], end = Math.min(s[i], len - s[i - 1]), in0 = half + 0.08, in1 = half + 0.34, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const atStop = busStops.some(g => Math.hypot(g.x - mx, g.z - mz) < 10);
      const banned = end < 13 || SIGNALS.some(g => Math.hypot(g.x - mx, g.z - mz) < 24) || keep.some(k => Math.hypot(k.x - mx, k.z - mz) < Math.min(k.r, 13));
      const paintPair = atStop ? [RED, YELLOW] : !town ? null : banned ? [RED, WHITE] : run.park ? [BLUE, WHITE] : null;
      const cuts = paintPair ? 3 : 1, mix = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, tx: p.tx, tz: p.tz, cross: p.cross });
      for (let k = 0; k < cuts; k++) {
        const c0 = mix(a, b, k / cuts), c1 = mix(a, b, (k + 1) / cuts), col = paintPair ? paintPair[Math.floor((s[i - 1] + (k + 0.5) / cuts * (s[i] - s[i - 1])) / 0.85) % 2] : i % 2 ? STONE : STONE2;
        const top = [at(c0, in0, 0.12), at(c0, in1, 0.12), at(c1, in0, 0.12), at(c1, in1, 0.12)]; quad('k', b.x, b.z, top, col); pavements.add(top);
        quad('k', b.x, b.z, [at(c0, in0, 0), at(c0, in0, 0.12), at(c1, in0, 0), at(c1, in0, 0.12)], col);
      }
      if (paintPair && paintPair[0] === BLUE) quad('g', b.x, b.z, [at(a, half - 2.22, 0.028), at(a, half - 2.12, 0.028), at(b, half - 2.22, 0.028), at(b, half - 2.12, 0.028)], LINE);     // the outer line of the parking lane
      quad('g', b.x, b.z, [at(a, half - 0.12, 0.022), at(a, in0, 0.022), at(b, half - 0.12, 0.022), at(b, in0, 0.022)], GUTTER);
    }
    const sample = d => { let i = 1; while (i < pts.length - 1 && s[i] < d) i++; const a = pts[i - 1], b = pts[i], f = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1)));
      const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1; return { x: a.x + tx * f, y: a.y + (b.y - a.y) * f, z: a.z + tz * f, tx: tx / l, tz: tz / l, cross: a.cross || 0 }; };
    const mid = pts[pts.length >> 1], district = W.districtAt(mid.x, mid.z, 1.05); if (!district) continue;
    const shoppy = SHOPPY.has(district.kind), heading = p => Math.atan2(p.tx * side, p.tz * side);            // the way traffic goes on this side
    const place = (list, d, lat, turn = 0, r = 0) => { const p = sample(d), [x, y, z] = at(p, lat, 0.11); list.push({ x, y, z, ry: heading(p) + turn }); if (r) solidAdd(x, z, r); };
    // parked cars, nose along the traffic, clear of junctions, lights and ways in
    // never two cars nose to tail: each has the room to be driven out by its owner (citizens.js)
    if (run.park) for (let d = 13, last = -99; d < len - 13; d += 6.4) {
      if (d - last < 12 || rnd() > (shoppy ? 0.8 : 0.22)) continue;
      const m = model(), p = sample(d), [x, y, z] = at(p, half - 0.1 - TRAFFIC_MODELS[m].wid / 2, 0.02);
      if (SIGNALS.some(g => Math.hypot(g.x - x, g.z - z) < 24) || keep.some(k => Math.hypot(k.x - x, k.z - z) < k.r) || W.anyRoadDist(x, z, 8) < half - 1.2) continue;
      last = d; bays.push(park(x, y, z, heading(p) + (rnd() - 0.5) * 0.03, m));
      if (shoppy) place(L.meter, d + 2.9 * side, half + 0.65, 0, 0.12);
    }
    // parking bays marked out along the blue and white kerb
    if (run.park) for (let d = 13 - 3.2; d < len - 9; d += 6.4) {
      const p = sample(d), [x, , z] = at(p, half - 0.5, 0);
      if (SIGNALS.some(g => Math.hypot(g.x - x, g.z - z) < 24) || keep.some(k => Math.hypot(k.x - x, k.z - z) < Math.min(k.r, 13)) || W.anyRoadDist(x, z, 8) < half - 1.2) continue;
      const q = sample(d + 0.12); quad('g', p.x, p.z, [at(p, half - 2.22, 0.03), at(p, half - 0.1, 0.03), at(q, half - 2.22, 0.03), at(q, half - 0.1, 0.03)], LINE);
    }
    for (let d = 8 + rnd() * 30; d < len - 8; d += 55 + rnd() * 25) place(L.hydrant, d, half + 0.7, 0, 0.2);
    if (shoppy) { for (let d = 11; d < len - 8; d += 34 + rnd() * 20) place(L.bin, d, half + 0.75, 0, 0.3); if (len > 30 && rnd() < 0.4) { const d = 10 + rnd() * (len - 20); for (let k = 0; k < 3; k++) place(L.news, d + k * 0.6, half + 0.7, -PI / 2, 0.2); } }
    for (let d = 6 + rnd() * 20; d < len - 6; d += 38) place(L.hole, d, half - 2.6, 0);
    if (len > 14) for (const d of [4, len - 4]) place(L.drain, d, half - 0.25, 0);
    // a stop sign where a quiet street meets a bigger road without lights
    if (!shoppy && len > 24) { const d = side > 0 ? len - 2.5 : 2.5, p = sample(d), [x, , z] = at(p, half + 0.8, 0);
      if (!SIGNALS.some(g => Math.hypot(g.x - x, g.z - z) < 30)) { place(L.pole, d, half + 0.8, 0, 0.1); place(L.stop, d, half + 0.8, PI); } }
  }
  for (const c of extra) park(c.x, c.y, c.z, c.yaw);

  // bus stops: a painted bay on the road, and on the pavement a shelter with a bench and the stop's sign
  const shelters = [], signs = new Map();
  for (const b of busStops) {
    const rx = -b.fz, rz = b.fx, off = (a, r, up = 0.035) => [b.x + b.fx * a + rx * r, b.y + up, b.z + b.fz * a + rz * r];
    const line = (a0, r0, a1, r1) => { const ex = a1 === a0 ? 0.14 : 0, ey = r1 === r0 ? 0.14 : 0; quad('g', b.x, b.z, [off(a0, r0), off(a0 + ex, r0 + ey), off(a1, r1), off(a1 + ex, r1 + ey)], YELLOW); };
    line(-7.5, 0.2, 7.5, 0.2); line(-7.5, 0.2, -7.5, 2.4); line(7.5, 0.2, 7.5, 2.4);
    for (let a = -6; a < 6; a += 3) { line(a, 0.35, a + 1.5, 1.2); line(a + 1.5, 1.2, a + 3, 0.35); }
    const x = b.x + rx * 4.4, z = b.z + rz * 4.4, ry = Math.atan2(-rx, -rz);
    shelters.push({ x, y: b.y + 0.11, z, ry });
    for (const a of [-1.5, 0, 1.5]) solidAdd(x + b.fx * a + rx * 0.7, z + b.fz * a + rz * 0.7, 0.4);
    let l = signs.get(b.route); if (!l) signs.set(b.route, l = []); l.push({ x: x + b.fx * 2.9 - rx * 1.1, y: b.y + 0.11, z: z + b.fz * 2.9 - rz * 1.1, ry: Math.atan2(-b.fx, -b.fz) });
  }

  const mats = { k: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
    g: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) };
  for (const [k, c] of cells) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.setIndex(c.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mats[k[0]]); m.receiveShadow = true; scene.add(m); }

  const box = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
  const cyl = (r1, r2, h, n, x, y, z, col) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), col);
  const make = (parts, list, lod = 'small') => instances(merge(parts), stdV, list, { cast: false, receive: true, lod });
  make([cyl(0.13, 0.16, 0.55, 8, 0, 0.28, 0, '#d9a514'), paint(new THREE.SphereGeometry(0.14, 8, 5).translate(0, 0.57, 0), '#d9a514'), cyl(0.06, 0.06, 0.42, 6, 0, 0.38, 0, '#b8890f').rotateZ(0), box(0.42, 0.1, 0.1, 0, 0.38, 0, '#b8890f')], L.hydrant);
  make([cyl(0.04, 0.05, 1.05, 6, 0, 0.52, 0, '#6b727a'), box(0.2, 0.34, 0.14, 0, 1.2, 0, '#3f4750'), box(0.14, 0.1, 0.02, 0, 1.27, 0.08, '#bfe4ff')], L.meter);
  make([cyl(0.28, 0.24, 0.9, 10, 0, 0.45, 0, '#2f5a43'), cyl(0.31, 0.31, 0.07, 10, 0, 0.93, 0, '#1c2f25')], L.bin);
  make([box(0.5, 0.9, 0.45, 0, 0.75, 0, '#c8372e'), box(0.4, 0.34, 0.02, 0, 0.95, 0.23, '#e9eef2'), box(0.1, 0.3, 0.1, 0, 0.15, 0, '#44484f')], L.news);
  make([cyl(0.05, 0.05, 2.5, 6, 0, 1.25, 0, '#8d949c')], L.pole, 'mid');
  make([cyl(0.42, 0.42, 0.012, 14, 0, -0.08, 0, '#3a3b40'), cyl(0.3, 0.3, 0.014, 14, 0, -0.078, 0, '#4a4b50')], L.hole);
  make([box(0.7, 0.012, 0.4, 0, -0.075, 0, '#15161a'), ...[-0.2, 0, 0.2].map(x => box(0.06, 0.016, 0.36, x, -0.074, 0, '#55585f'))], L.drain);
  if (shelters.length) {
    // local frame: x along the road, +z towards it
    const steel = '#4a525c', glass = '#9fc4da';
    make([box(4.3, 0.1, 1.8, 0, 2.62, -0.05, '#26303b'), box(4.4, 0.05, 1.9, 0, 2.69, -0.05, '#3d82f6'),
      ...[-2.05, 0, 2.05].map(x => box(0.09, 2.55, 0.09, x, 1.3, -0.78, steel)), box(0.08, 2.55, 0.08, -2.05, 1.3, 0.55, steel), box(0.08, 2.55, 0.08, 2.05, 1.3, 0.55, steel),
      box(4.1, 0.07, 0.05, 0, 2.25, -0.78, steel), box(4.1, 0.07, 0.05, 0, 0.62, -0.78, steel), box(0.06, 0.07, 1.3, -2.05, 2.25, -0.12, steel),
      ...[-0.18, 0, 0.18].map(d => box(2.5, 0.05, 0.14, -0.5, 0.5, -0.42 + d, '#a8713f')), box(2.5, 0.16, 0.05, -0.5, 0.85, -0.7, '#a8713f'), box(0.07, 0.5, 0.4, -1.6, 0.25, -0.42, steel), box(0.07, 0.5, 0.4, 0.6, 0.25, -0.42, steel),
      box(0.08, 1.7, 1.05, 2.05, 1.35, -0.15, '#e9eef2'), box(0.1, 1.4, 0.82, 2.05, 1.35, -0.15, '#e0653f')], shelters, 'mid');
    instances(new THREE.BoxGeometry(4.05, 1.55, 0.03).translate(0, 1.43, -0.78), new THREE.MeshStandardMaterial({ color: glass, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.3, depthWrite: false }), shelters, { cast: false, lod: 'small' });
    make([cyl(0.05, 0.06, 2.9, 8, 0, 1.45, 0, '#8d949c'), box(0.66, 0.82, 0.05, 0, 2.7, 0, '#1b4f9c')], [...signs.values()].flat(), 'mid');
    const face = new THREE.PlaneGeometry(0.6, 0.76).translate(0, 2.7, 0.03), back = face.clone().rotateY(PI);
    for (const [route, list] of signs) {
      const tex = canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#1b4f9c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 30px Arial, sans-serif'; g.fillText('\u05EA\u05D7\u05E0\u05D4', w / 2, 24); g.font = 'bold 18px Arial, sans-serif'; g.fillText('BUS STOP', w / 2, 52);
        g.fillStyle = '#ffd23f'; g.fillRect(18, 72, w - 36, 70); g.fillStyle = '#10233f'; g.font = 'bold 54px Arial, sans-serif'; g.fillText(String(route), w / 2, 110); }, false);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
      instances(face, mat, list, { cast: false, lod: 'small' }); instances(back, mat, list, { cast: false, lod: 'small' });
    }
  }
  if (L.stop.length) {
    const tex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c4161c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 8; k++) { const a = PI / 8 + k * PI / 4; g.lineTo(w / 2 + Math.cos(a) * 57, h / 2 + Math.sin(a) * 57); } g.closePath(); g.stroke(); g.fillStyle = '#ffffff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', w / 2, h / 2 + 2); }, false);
    instances(new THREE.CircleGeometry(0.46, 8, PI / 8).translate(0, 2.35, 0.06), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), L.stop, { cast: false, lod: 'mid' });
  }

  return {
    bays,
    // takes a car out of its bay (it has been driven off) or puts it back
    away(car, gone) {
      if (!!car.gone === gone) return; car.gone = gone;
      for (const [list, s] of car.solids) { const k = list.indexOf(s); if (!gone) { if (k < 0) list.push(s); } else if (k >= 0) list.splice(k, 1); }
    },
    count: [...parked.values()].reduce((n, l) => n + l.length, 0),
    // draw(car) for every parked car within `range` of the camera, nearest cells first
    update(cam, range, draw) {
      const r2 = range * range, i0 = Math.floor(cam.x / CELL), j0 = Math.floor(cam.z / CELL), n = Math.ceil(range / CELL);
      for (let ring = 0; ring <= n; ring++) for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
        for (const c of parked.get((i0 + a) * 8192 + j0 + b) || []) if (!c.gone && (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 < r2) draw(c);
      }
    },
  };
}
