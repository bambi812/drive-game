// yards.js - the ground behind and between the buildings. Every house gets a fenced back yard; what is still open in a
// block becomes courts, playgrounds, allotments, orchards, gardens or paved courtyards, so no block is left bare.
import * as THREE from 'three';
import * as W from './world.js';

const PI = Math.PI;
const HOMES = new Set(['suburb', 'town', 'village', 'villas', 'resort', 'ski', 'desert']);
const URBAN = new Set(['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown', 'campus']);

export function buildYards({ add, claim, taken, paint, merge, instances, stdV, solidAdd, trees, cars }) {
  let seed = 4711; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const R = (a, b) => a + rnd() * (b - a), pick = a => a[(rnd() * a.length) | 0];
  const at = (cx, cz, ry, lx, lz) => [cx + lx * Math.cos(ry) + lz * Math.sin(ry), cz - lx * Math.sin(ry) + lz * Math.cos(ry)];
  const L = { fence: [], hedge: [], shed: [], pool: [], deck: [], bed: [], tramp: [], swing: [], line: [], table: [], umbrella: [], bench: [], slide: [], sand: [], hoop: [], net: [], goal: [], bush: [], bin: [] };
  const put = (list, x, z, ry = 0, o) => { const e = { x, y: W.terrainH(x, z), z, ry, ...o }; list.push(e); return e; };

  // a turned rectangle of ground cover that follows the land
  function ground(mat, cx, cz, ry, lx, lz, w, d, col, off = 0.06) {
    const g = paint(new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(d / 4))).rotateX(-PI / 2).translate(lx, 0, lz).rotateY(ry).translate(cx, 0, cz), col), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setY(i, W.terrainH(p.getX(i), p.getZ(i)) + off); uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6); }
    g.computeVertexNormals(); add(mat, cx, cz, g);
  }
  // fence panels or hedge along a straight run, in local coordinates of the plot
  function run(list, cx, cz, ry, ax, az, bx, bz, c) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2)), turn = ry + Math.atan2(-(bz - az), bx - ax);
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, [x, z] = at(cx, cz, ry, ax + (bx - ax) * f, az + (bz - az) * f); put(list, x, z, turn, { sx: len / n / 2, sy: 1, sz: 1, c }); }
  }
  const grass = kind => (kind === 'desert' ? pick(['#d9c08c', '#cfb27c', '#e0c999']) : kind === 'ski' ? pick(['#eef3f8', '#e2eaf2', '#f6f9fc']) : pick(['#c3cfa2', '#b2c28f', '#d3d2a6', '#a4b886', '#cfc79a', '#bccfa6']));
  const surface = kind => (kind === 'desert' || kind === 'ski' ? 'flat' : 'lawn');
  const tree = (x, z, kind, s) => {
    const t = kind === 'ski' ? trees.pine : kind === 'desert' || kind === 'resort' ? trees.palm : trees.broad;
    put(t, x, z, R(0, 6), { sx: s }); solidAdd(x, z, 0.35);
  };

  // one household's garden: grass, boundary, a place to sit and a thing or two. (0, +d/2) is the side by the house.
  function garden(cx, cz, ry, w, d, kind) {
    const hw = w / 2, hd = d / 2;
    ground(surface(kind), cx, cz, ry, 0, 0, w - 0.2, d - 0.1, grass(kind));
    const hedge = (kind === 'resort' || kind === 'villas') ? rnd() < 0.7 : rnd() < 0.2, col = pick([0xf4f1e8, 0x9b6b43, 0x7a5236, 0xd8cdb4, 0x6f7a84]);
    const list = hedge ? L.hedge : L.fence, c = hedge ? pick([0x3f7a3a, 0x4d8a42, 0x356b34]) : col;
    run(list, cx, cz, ry, -hw + 0.1, hd, -hw + 0.1, -hd + 0.1, c); run(list, cx, cz, ry, hw - 0.1, hd, hw - 0.1, -hd + 0.1, c); run(list, cx, cz, ry, -hw + 0.1, -hd + 0.1, hw - 0.1, -hd + 0.1, c);
    const spot = (lx, lz) => at(cx, cz, ry, lx, lz);
    if (d >= 7) {                                                            // patio by the house
      const px = R(-hw + 2.4, hw - 2.4), pw = Math.min(4.4, w - 1), [x, z] = spot(px, hd - 1.7);
      ground('pave', cx, cz, ry, px, hd - 1.7, pw, 3, pick(['#d9cbb0', '#c9c4bb', '#b98f6a']), 0.09);
      put(L.table, x, z, ry); if (rnd() < 0.5) put(L.umbrella, x, z, 0, { c: pick([0xd6322c, 0x2160c4, 0xf2c230, 0x2f9e44, 0xf4f4f4]) });
    }
    // the rest of the yard: rows of small places, each with something in it
    const room = d - 3.6; if (room < 2.5) { const [x, z] = spot(R(-hw + 1.5, hw - 1.5), -hd + 1.4); put(L.bush, x, z, R(0, 6), { sx: R(0.8, 1.3) }); return; }
    const cols = w > 8.5 ? 2 : 1, rows = Math.max(1, Math.round(room / 4.6)), pw = (w - 1) / cols, rd = room / rows;
    const wet = kind === 'resort' || kind === 'villas' ? 0.6 : kind === 'suburb' || kind === 'town' || kind === 'desert' ? 0.18 : 0;
    let pool = rd >= 4.2 && pw >= 3.8 && rnd() < wet ? (rnd() * rows * cols) | 0 : -1;
    // a path from the patio to the back, and shrubs along one side
    if (rows > 1 && rnd() < 0.65) ground('pave', cx, cz, ry, 0, -1.8, 0.9, room - 0.4, pick(['#d9d2c4', '#b9b2a6', '#c99f7d']), 0.095);
    { const side = rnd() < 0.5 ? -1 : 1; for (let z = -hd + 1; z < hd - 3.5; z += R(1.4, 3.2)) put(L.bush, ...spot(side * (hw - 0.7), z), R(0, 6), { sx: R(0.55, 1.05), c: pick([0xffffff, 0xffffff, 0xd8f0c0, 0xffd0dc, 0xfff0a8]) }); }
    const dry = kind === 'desert', cold = kind === 'ski';
    for (let r = 0, i = 0; r < rows; r++) for (let q = 0; q < cols; q++, i++) {
      const lx = -(w - 1) / 2 + (q + 0.5) * pw, lz = -hd + 0.3 + (r + 0.5) * rd, [x, z] = spot(lx, lz);
      if (i === pool) { const sx = Math.min(1.2, (pw - 0.6) / 3.8), sz = Math.min(1.2, (rd - 0.4) / 6); ground('pave', cx, cz, ry, lx, lz, 3.8 * sx + 0.9, 6 * sz + 0.5, '#e7e2d6', 0.11); put(L.pool, x, z, ry, { sx, sy: 1, sz }); continue; }
      let thing = pick(cold ? ['shed', 'trees', 'trees', 'line', 'logs', 'trees'] : dry ? ['shed', 'trees', 'line', 'gravel', 'tramp', 'deck'] : ['trees', 'trees', 'trees', 'beds', 'beds', 'shed', 'deck', 'lawn', 'tramp', 'swing', 'line', 'gravel']);
      if ((thing === 'tramp' || thing === 'swing') && (pw < 3.2 || rd < 3)) thing = 'trees';
      if (thing === 'shed') { put(L.shed, x, z, ry + (rnd() < 0.5 ? 0 : PI), { c: pick([0xffffff, 0xc98a62, 0x9fb4c4, 0xa9bf95, 0xd9d2c2]), sx: R(0.85, 1.15) }); solidAdd(x, z, 1.1); }
      else if (thing === 'beds') { ground('flat', cx, cz, ry, lx, lz, pw - 0.7, rd - 0.6, '#8f6f4e', 0.1); for (let k = -(rd - 1.6) / 2; k <= (rd - 1.6) / 2; k += 1.35) put(L.bed, ...spot(lx, lz + k), ry, { sx: Math.min(1.5, (pw - 1) / 2.8), sy: 1, sz: 0.8 }); }
      else if (thing === 'deck') { ground('pave', cx, cz, ry, lx, lz, pw - 0.8, rd - 0.8, pick(['#c99f7d', '#b9a58c', '#cfd0d2']), 0.1); put(L.table, x, z, ry + (rnd() < 0.5 ? 0 : PI / 2)); if (rnd() < 0.6) put(L.umbrella, x, z, 0, { c: pick([0xd6322c, 0x2160c4, 0xf2c230, 0x2f9e44, 0xf4f4f4]) }); }
      else if (thing === 'gravel') { ground('flat', cx, cz, ry, lx, lz, pw - 0.6, rd - 0.6, dry ? '#c9a877' : '#bdb7aa', 0.1); put(L.bench, ...spot(lx, lz - rd / 2 + 0.9), ry); put(L.bush, ...spot(lx + pw / 2 - 0.9, lz + rd / 2 - 0.9), R(0, 6), { sx: R(0.8, 1.2) }); }
      else if (thing === 'tramp') put(L.tramp, x, z, ry);
      else if (thing === 'swing') put(L.swing, x, z, ry);
      else if (thing === 'line') put(L.line, x, z, ry + (rnd() < 0.5 ? 0 : PI / 2));
      else if (thing === 'logs') for (let k = 0; k < 3; k++) put(L.bed, ...spot(lx, lz - 0.8 + k * 0.8), ry, { sx: 0.8, sy: 1.6, sz: 0.5 });
      else if (thing === 'trees') for (let k = rnd() < 0.5 ? 2 : 3; k > 0; k--) tree(...spot(lx + R(-pw / 2.6, pw / 2.6), lz + R(-rd / 2.6, rd / 2.6)), kind, R(0.3, 0.56));
    }
  }

  // ---- shared places in the middle of a block
  const line = (cx, cz, ry, lx, lz, w, d) => ground('flat', cx, cz, ry, lx, lz, w, d, '#f4f4ee', 0.12);
  function court(cx, cz, ry, w, d, type) {
    const cw = Math.min(26, w - 3), cd = Math.min(15, d - 3);
    ground('flat', cx, cz, ry, 0, 0, cw + 2, cd + 2, type === 'tennis' ? '#3f7f58' : '#7d838c', 0.07);
    ground('flat', cx, cz, ry, 0, 0, cw, cd, type === 'tennis' ? '#b8603f' : type === 'ball' ? '#c7744a' : '#5b9a4a', 0.095);
    for (const s of [-1, 1]) { line(cx, cz, ry, 0, s * (cd / 2 - 0.2), cw - 0.4, 0.14); line(cx, cz, ry, s * (cw / 2 - 0.2), 0, 0.14, cd - 0.4); }
    line(cx, cz, ry, 0, 0, 0.14, cd - 0.4);
    for (const s of [-1, 1]) { const [x, z] = at(cx, cz, ry, s * (cw / 2 - 0.6), 0); if (type === 'ball') put(L.hoop, x, z, ry - s * PI / 2); else if (type === 'foot') put(L.goal, x, z, ry - s * PI / 2); if (type !== 'tennis') solidAdd(x, z, 0.25); }
    if (type === 'tennis') { const [x, z] = at(cx, cz, ry, 0, 0); put(L.net, x, z, ry + PI / 2, { sx: cd / 10, sy: 1, sz: 1 }); }
    run(L.fence, cx, cz, ry, -w / 2 + 0.2, -d / 2 + 0.2, w / 2 - 0.2, -d / 2 + 0.2, 0x5f6b74);
    for (const s of [-1, 1]) { const [x, z] = at(cx, cz, ry, s * 4, d / 2 - 0.7); put(L.bench, x, z, ry + PI); }
  }
  function playground(cx, cz, ry, w, d, kind) {
    ground(surface(kind), cx, cz, ry, 0, 0, w - 0.4, d - 0.4, grass(kind));
    ground('flat', cx, cz, ry, 0, 0, w * 0.7, d * 0.7, pick(['#d9a15c', '#c96a54', '#5c9bb8']), 0.09);
    const spot = (fx, fz) => at(cx, cz, ry, fx * w, fz * d);
    put(L.swing, ...spot(-0.2, -0.17), ry); put(L.slide, ...spot(0.18, -0.1), ry); put(L.sand, ...spot(-0.15, 0.18), ry); put(L.tramp, ...spot(0.2, 0.2), ry);
    for (const s of [-1, 1]) { put(L.bench, ...at(cx, cz, ry, s * (w / 2 - 0.9), 0), ry - s * PI / 2); tree(...at(cx, cz, ry, s * (w / 2 - 1.6), d / 2 - 1.6), kind, R(0.4, 0.6)); tree(...at(cx, cz, ry, s * (w / 2 - 1.6), -d / 2 + 1.6), kind, R(0.4, 0.6)); }
  }
  function allotments(cx, cz, ry, w, d) {
    ground('flat', cx, cz, ry, 0, 0, w - 0.4, d - 0.4, '#a98a63', 0.07);
    for (let x = -w / 2 + 2.4; x <= w / 2 - 2.2; x += 3.8) for (let z = -d / 2 + 1.6; z <= d / 2 - 1.4; z += 1.9) { if (rnd() < 0.12) continue; put(L.bed, ...at(cx, cz, ry, x, z), ry, { sx: 1.1, sy: 1, sz: 1 }); }
    for (const s of [-1, 1]) run(L.fence, cx, cz, ry, -w / 2 + 0.2, s * (d / 2 - 0.2), w / 2 - 0.2, s * (d / 2 - 0.2), 0x9b6b43);
    put(L.shed, ...at(cx, cz, ry, w / 2 - 1.6, 0), ry - PI / 2, { c: 0xc98a62 });
  }
  function green(cx, cz, ry, w, d, kind) {                                  // a shared lawn or orchard with a path across it
    ground(surface(kind), cx, cz, ry, 0, 0, w - 0.4, d - 0.4, grass(kind));
    ground('pave', cx, cz, ry, 0, 0, 1.8, d - 0.4, '#e0d6c2', 0.09);
    for (let x = -w / 2 + 2.5; x <= w / 2 - 2; x += 5) for (let z = -d / 2 + 2.5; z <= d / 2 - 2; z += 5) { if (Math.abs(x) < 2.2 || rnd() < 0.3) continue; tree(...at(cx, cz, ry, x + R(-0.7, 0.7), z + R(-0.7, 0.7)), kind, R(0.34, 0.6)); }
    put(L.bench, ...at(cx, cz, ry, 1.5, R(-d / 4, d / 4)), ry - PI / 2);
  }
  // behind shops and towers, no two alike: parking, a service yard, a cafe terrace or a planted corner
  function courtyard(cx, cz, ry, w, d, kind) {
    const spot = (lx, lz) => at(cx, cz, ry, lx, lz), side = () => (rnd() < 0.5 ? -1 : 1);
    const type = w >= 12 && d >= 9 ? pick(['park', 'park', 'service', 'terrace', 'garden']) : pick(['service', 'terrace', 'garden', 'garden']);
    ground(type === 'park' || type === 'service' ? 'lot' : 'pave', cx, cz, ry, 0, 0, w - 0.2, d - 0.2, type === 'park' ? '#d4d4d4' : type === 'service' ? pick(['#c4c4c4', '#b6b4b0']) : pick(['#cfc8ba', '#bdb9b2', '#d6c3a8']), 0.07);
    if (type === 'park') {
      for (let x = -w / 2 + 1.8; x <= w / 2 - 1.6; x += 3.1) for (const s of d >= 15 ? [-1, 1] : [-1]) { ground('flat', cx, cz, ry, x + 1.55, s * (d / 2 - 2.9), 0.12, 4.8, '#e8e8e2', 0.11); if (rnd() < 0.55) { const [px, pz] = spot(x, s * (d / 2 - 2.9)); cars.push({ x: px, y: W.terrainH(px, pz) + 0.08, z: pz, ry: ry + (s > 0 ? PI : 0) + R(-0.04, 0.04), c: pick([0xf4f4f4, 0x23262b, 0xb9bec5, 0x9d1f26, 0x1f4f96, 0x6a6f77]) }); solidAdd(px, pz, 1.2); } }
    } else if (type === 'service') {
      const s = side();
      for (let k = 0; k < 3; k++) if (rnd() < 0.75) { const [px, pz] = spot(s * (w / 2 - 1.4), -d / 2 + 1.5 + k * 2.4); put(L.shed, px, pz, ry - s * PI / 2, { sx: R(0.5, 0.75), sy: R(0.6, 0.85), sz: 0.6, c: pick([0x8fa0a8, 0x6f7f66, 0xb9b4aa, 0x9a6a52]) }); solidAdd(px, pz, 0.8); }
      for (let k = (rnd() * 4) | 0; k >= 0; k--) put(L.bin, ...spot(R(-w / 2 + 1, w / 2 - 1), d / 2 - R(0.7, 1.4)), ry + R(-0.2, 0.2), { c: pick([0x3f6b3a, 0x2d5c9a, 0x5a5e66]) });
    } else if (type === 'terrace') {
      for (let x = -w / 2 + 1.9; x <= w / 2 - 1.9; x += 3.4) for (let z = -d / 2 + 1.6; z <= d / 2 - 1.6; z += 3) { if (rnd() < 0.45) continue; const [px, pz] = spot(x + R(-0.4, 0.4), z + R(-0.4, 0.4)); put(L.table, px, pz, ry + R(-0.6, 0.6)); if (rnd() < 0.5) put(L.umbrella, px, pz, 0, { c: pick([0xd6322c, 0x2160c4, 0xf2c230, 0x2f9e44, 0xf4f4f4]) }); }
      for (let x = -w / 2 + 1; x <= w / 2 - 1; x += R(2, 3.5)) put(L.bush, ...spot(x, -d / 2 + 0.6), R(0, 6), { sx: R(0.6, 1) });
    } else {
      const lw = w * R(0.4, 0.75), ld = d * R(0.35, 0.65), lx = side() * (w - lw) / 2 * R(0.4, 0.9), lz = side() * (d - ld) / 2 * R(0.4, 0.9);
      ground('lawn', cx, cz, ry, lx, lz, lw, ld, grass('suburb'), 0.1);
      for (let k = 1 + ((rnd() * 3) | 0); k > 0; k--) tree(...spot(lx + R(-lw / 3, lw / 3), lz + R(-ld / 3, ld / 3)), kind, R(0.34, 0.6));
      put(L.bench, ...spot(-lx, R(-d / 4, d / 4)), ry + (lx > 0 ? PI / 2 : -PI / 2));
      for (let k = 0; k < 5; k++) put(L.bush, ...spot(R(-w / 2 + 0.8, w / 2 - 0.8), side() * (d / 2 - 0.7)), R(0, 6), { sx: R(0.5, 1.1) });
    }
  }

  // behind a house whose lot is centred on (mx, mz) with this depth
  function backYard({ mx, mz, ry, w, depth, kind }) {
    for (const d of [22, 17, 13, 9, 6]) {
      const [x, z] = at(mx, mz, ry, 0, -depth / 2 - d / 2 - 0.03);
      if (claim(x, z, w - 0.05, d, ry, 5, 8.8)) { garden(x, z, ry, w, d, kind); return true; }
    }
    return false;
  }

  // everything still open inside the districts, biggest pieces first. headingAt(x, z) = direction of the nearest street.
  function fill(headingAt) {
    for (const [w, d, step] of [[30, 19, 9], [19, 16, 7], [13, 12, 5], [9, 9, 4.5], [6, 6, 4]]) {
      for (const dist of W.DISTRICTS) {
        const home = HOMES.has(dist.kind); if (!home && !URBAN.has(dist.kind)) continue;
        if (dist.box && (w < 13 || w >= 26)) continue;
        for (let x = dist.x - dist.rx; x <= dist.x + dist.rx; x += step) for (let z = dist.z - dist.rz; z <= dist.z + dist.rz; z += step) {
          if (W.spread(dist, x, z) > 1.02 || (dist.box && W.districtAt(x, z) !== dist) || taken(x, z) || W.terrainH(x, z) < 1.8) continue;
          if (dist.kind === 'desert' && W.anyRoadDist(x, z, 40) > 34) continue;                   // beyond the houses the desert stays desert
          const ry = headingAt(x, z), turned = rnd() < 0.5 && w !== d, a = ry + (turned ? PI / 2 : 0);
          if (!claim(x, z, w, d, a, 5, 9.4)) continue;
          if (!home) { courtyard(x, z, a, w, d, dist.kind); continue; }
          if (dist.box) { if (rnd() < 0.3) green(x, z, a, w, d, dist.kind); else garden(x, z, a, w, d, dist.kind); }
          else if (w >= 26) { const t = pick(['ball', 'foot', 'tennis', 'play', 'beds', 'green']); if (t === 'play') playground(x, z, a, w, d, dist.kind); else if (t === 'beds' && dist.kind !== 'ski' && dist.kind !== 'desert') allotments(x, z, a, w, d); else if (t === 'ball' || t === 'foot' || t === 'tennis') court(x, z, a, w, d, t); else green(x, z, a, w, d, dist.kind); }
          else if (w >= 19) { const t = pick(['play', 'beds', 'green', 'garden', 'garden']); if (t === 'play') playground(x, z, a, w, d, dist.kind); else if (t === 'beds' && dist.kind !== 'ski' && dist.kind !== 'desert') allotments(x, z, a, w, d); else if (t === 'green') green(x, z, a, w, d, dist.kind); else garden(x, z, a, w, d, dist.kind); }
          else garden(x, z, a, w, d, dist.kind);
        }
      }
    }
  }

  // ---- build all the props as instances
  function finish() {
    const box = (w, h, d, x, y, z, c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
    const cyl = (r1, r2, h, n, x, y, z, c) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), c);
    const make = (parts, list, lod = 'small', cast = false) => instances(merge(parts), stdV, list, { cast, receive: true, lod });
    make([box(1.96, 0.8, 0.05, 0, 0.62, 0, '#ffffff'), box(0.1, 1.15, 0.1, -0.95, 0.55, 0, '#d8d8d8'), box(0.1, 1.15, 0.1, 0.95, 0.55, 0, '#d8d8d8')], L.fence, 'mid');
    make([box(2.02, 1.1, 0.55, 0, 0.5, 0, '#ffffff')], L.hedge, 'mid');
    make([box(2.6, 2.1, 2.2, 0, 1.05, 0, '#ffffff'), paint(new THREE.BoxGeometry(2.9, 0.14, 2.6).rotateX(0.14).translate(0, 2.22, 0), '#5b4a42'), box(0.9, 1.7, 0.06, 0, 0.85, 1.12, '#6b5138')], L.shed, 'mid', true);
    make([box(3.8, 0.34, 6, 0, 0.17, 0, '#f4f2ec'), box(3.2, 0.08, 5.4, 0, 0.36, 0, '#35b7e6'), box(0.5, 0.5, 0.08, 1.3, 0.55, 2.7, '#c9ced4')], L.pool, 'mid');
    make([box(2.8, 0.26, 1, 0, 0.13, 0, '#6e4a2c'), ...[-1, -0.35, 0.35, 1].map((x, i) => paint(new THREE.IcosahedronGeometry(0.24, 0).translate(x, 0.38, i % 2 ? 0.15 : -0.12), i % 3 ? '#4c9440' : '#79ad3a'))], L.bed, 'mid');
    make([cyl(1.4, 1.4, 0.14, 12, 0, 0.75, 0, '#2a5fb8'), cyl(1.15, 1.15, 0.16, 12, 0, 0.76, 0, '#1c1f24'), ...[0, 1, 2, 3].map(k => cyl(0.05, 0.05, 0.75, 5, Math.cos(k * PI / 2) * 1.15, 0.37, Math.sin(k * PI / 2) * 1.15, '#8a9199'))], L.tramp, 'mid');
    make([box(3, 0.1, 0.1, 0, 2.1, 0, '#d6322c'), ...[-1.45, 1.45].flatMap(x => [-1, 1].map(s => paint(new THREE.BoxGeometry(0.09, 2.2, 0.09).rotateX(s * 0.22).translate(x, 1.05, -s * 0.23), '#d6322c'))), ...[-0.6, 0.6].flatMap(x => [box(0.5, 0.07, 0.22, x, 0.65, 0, '#2f3338'), box(0.03, 1.4, 0.03, x - 0.22, 1.38, 0, '#6b6f76'), box(0.03, 1.4, 0.03, x + 0.22, 1.38, 0, '#6b6f76')])], L.swing);
    make([box(0.07, 1.9, 0.07, -1.6, 0.95, 0, '#8a9199'), box(0.07, 1.9, 0.07, 1.6, 0.95, 0, '#8a9199'), box(3.2, 0.03, 0.03, 0, 1.85, 0, '#e8e8e8'), box(0.6, 0.7, 0.03, -0.8, 1.48, 0, '#e8e4da'), box(0.5, 0.55, 0.03, 0.05, 1.55, 0, '#3f7fc4'), box(0.7, 0.45, 0.03, 0.9, 1.6, 0, '#d65a4a')], L.line);
    make([cyl(0.55, 0.55, 0.07, 10, 0, 0.74, 0, '#e8e4da'), cyl(0.05, 0.05, 0.72, 5, 0, 0.37, 0, '#6b6f76'), ...[-0.95, 0.95].flatMap(x => [box(0.46, 0.07, 0.46, x, 0.45, 0, '#8a5a3a'), box(0.07, 0.5, 0.46, x * 1.22, 0.72, 0, '#8a5a3a'), box(0.36, 0.42, 0.36, x, 0.21, 0, '#3c3f45')])], L.table);
    make([paint(new THREE.ConeGeometry(1.25, 0.5, 8).translate(0, 2.35, 0), '#ffffff'), cyl(0.035, 0.035, 2.2, 5, 0, 1.1, 0, '#d9d9d9')], L.umbrella, 'mid');
    make([box(1.7, 0.09, 0.5, 0, 0.45, 0, '#a8713f'), box(1.7, 0.4, 0.08, 0, 0.78, -0.24, '#a8713f'), box(0.1, 0.45, 0.45, -0.7, 0.22, 0, '#34383f'), box(0.1, 0.45, 0.45, 0.7, 0.22, 0, '#34383f')], L.bench);
    make([box(0.9, 0.1, 0.9, 0, 1.5, -0.9, '#f2c230'), ...[-0.4, 0.4].flatMap(x => [box(0.08, 1.5, 0.08, x, 0.75, -1.3, '#2160c4'), box(0.08, 1.5, 0.08, x, 0.75, -0.5, '#2160c4')]), paint(new THREE.BoxGeometry(0.7, 0.07, 2.4).rotateX(0.6).translate(0, 0.83, 0.5), '#d6322c')], L.slide);
    make([box(2.6, 0.2, 2.6, 0, 0.1, 0, '#a8713f'), box(2.3, 0.04, 2.3, 0, 0.21, 0, '#ecd9a0'), cyl(0.18, 0.14, 0.26, 8, 0.5, 0.35, 0.3, '#d6322c')], L.sand);
    make([cyl(0.08, 0.1, 3.2, 8, 0, 1.6, 0, '#4a4f57'), box(1.6, 1, 0.08, 0, 3.3, 0.25, '#f4f4f0'), paint(new THREE.TorusGeometry(0.24, 0.025, 6, 12).rotateX(PI / 2).translate(0, 2.98, 0.55), '#e8622a')], L.hoop, 'mid');
    make([box(10, 0.9, 0.04, 0, 0.55, 0, '#e9ecef'), box(0.1, 1.1, 0.1, -5, 0.55, 0, '#3c4048'), box(0.1, 1.1, 0.1, 5, 0.55, 0, '#3c4048')], L.net);
    make([box(0.12, 2.2, 0.12, -2.4, 1.1, 0, '#f4f4f4'), box(0.12, 2.2, 0.12, 2.4, 1.1, 0, '#f4f4f4'), box(4.9, 0.12, 0.12, 0, 2.2, 0, '#f4f4f4'), box(4.8, 0.05, 0.9, 0, 0.05, -0.45, '#c9ced4')], L.goal, 'mid');
    make([paint(new THREE.IcosahedronGeometry(0.55, 0).scale(1, 0.8, 1).translate(0, 0.38, 0), '#4f9a3e'), paint(new THREE.IcosahedronGeometry(0.34, 0).translate(0.42, 0.28, 0.12), '#3f8a44')], L.bush, 'mid');
    make([box(0.7, 1.05, 0.75, 0, 0.53, 0, '#ffffff'), box(0.76, 0.1, 0.82, 0, 1.1, 0, '#c9c9c9')], L.bin);
  }

  return { backYard, fill, finish, garden };
}
