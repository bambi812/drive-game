// familypark.js - the big park in town as a family park: gates and a fence, walks, a fountain square, a playground,
// a duck pond, a picnic lawn, a football pitch and a basketball court, an ice cream kiosk, and people enjoying it all.
// Built into the town's merged meshes. Returns the routes people walk and where others stand.
import * as THREE from 'three';
import { personParts, posedPerson, HIP } from './people.js';

const PI = Math.PI;

// kit: the town's own helpers (see town.js)
export function buildFamilyPark(kit) {
  const { W, add, paint, B, CYL, blob, drapeGrid, tree, bench, bin, solidAdd, solidBox, bigSign, setH, R, pick, rnd } = kit;
  const { x: cx, z: cz } = W.RIVERSIDE, walks = [], stands = [];
  const at = (u, v) => [cx + u, cz + v];                                   // park coordinates: u east, v south of the middle
  const ground = (x, z) => W.terrainH(x, z);
  const put = (mat, u, v, g) => add(mat, cx + u, cz + v, g);
  // a box / cylinder standing on the ground at park point (u, v), its own offset dx, dz turned by ry
  const box = (u, v, w, h, d, y, col, ry = 0, dx = 0, dz = 0, mat = 'solid') => { const [x, z] = at(u, v); put(mat, u, v, paint(new THREE.BoxGeometry(w, h, d).translate(dx, y, dz).rotateY(ry).translate(x, ground(x, z), z), col)); };
  const rod = (u, v, r, h, y, col, n = 8, mat = 'solid') => { const [x, z] = at(u, v); put(mat, u, v, CYL(r, r, h, n, x, ground(x, z) + y, z, col)); };
  const shape = (u, v, g, col, mat = 'solid') => { const [x, z] = at(u, v); put(mat, u, v, paint(g.translate(x, ground(x, z), z), col)); };
  const solid = (u, v, r) => solidAdd(...at(u, v), r);
  const flat = (u0, v0, u1, v1, off, col, mat = 'flat') => { const [x0, z0] = at(u0, v0); drapeGrid(mat, x0, z0, u1 - u0, v1 - v0, off, col); };
  const disc = (u, v, r, off, col, wob = 0, turn = 0, mat = 'flat') => { const [x, z] = at(u, v); blob(mat, x, z, r, ground(x, z) + off, col, wob, turn); };
  const plant = (u, v, s, blossom = false) => { const [x, z] = at(u, v); setH(ground(x, z)); tree(x, z, s, blossom); };

  // ---------------------------------------------------------------- mown lawn over everything
  for (let u = -118; u < 118; u += 8) for (let v = -118; v < 118; v += 8) flat(u, v, u + Math.min(8, 118 - u), v + Math.min(8, 118 - v), 0.05, ((u + 118) / 8) % 2 ? '#eaf6dd' : '#cfe3bf', 'lawn');

  // ---------------------------------------------------------------- walks
  const PATH = '#efe2c4';
  const walk = (pts, wide = 4.4, people = 9) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [au, av] = pts[i], [bu, bv] = pts[i + 1], len = Math.hypot(bu - au, bv - av) || 1, nu = -(bv - av) / len * wide / 2, nv = (bu - au) / len * wide / 2, n = Math.ceil(len / 3);
      for (let k = 0; k < n; k++) {
        const p = t => at(au + (bu - au) * t, av + (bv - av) * t), [x0, z0] = p(k / n), [x1, z1] = p((k + 1) / n);
        const q = [[x0 - nu, z0 - nv], [x0 + nu, z0 + nv], [x1 + nu, z1 + nv], [x1 - nu, z1 - nv]].map(([x, z]) => [x, ground(x, z) + 0.1, z]), tri = [q[0], q[1], q[2], q[0], q[2], q[3]];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(v => [v[0] / 3, v[2] / 3]), 2));
        g.computeVertexNormals(); add('path', x0, z0, paint(g, PATH));
      }
      disc(bu, bv, wide / 2, 0.095, PATH, 0, 0, 'path');
    }
    if (people) { const route = []; for (let i = 0; i + 1 < pts.length; i++) { const [au, av] = pts[i], [bu, bv] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(bu - au, bv - av) / 4));
      for (let k = i ? 1 : 0; k <= n; k++) { const [x, z] = at(au + (bu - au) * k / n, av + (bv - av) * k / n); route.push({ x, y: ground(x, z) + 0.1, z, wide: true }); } }
      route.gap = people; route.family = true; walks.push(route); }
  };
  // the same points joined by a smooth curve
  const curve = pts => new THREE.CatmullRomCurve3(pts.map(([u, v]) => new THREE.Vector3(u, 0, v)), false, 'centripetal').getPoints(pts.length * 7).map(p => [p.x, p.z]);
  const corner = (u, v, r, from) => Array.from({ length: 7 }, (_, i) => [u + Math.cos(from + i / 6 * PI / 2) * r, v + Math.sin(from + i / 6 * PI / 2) * r]);
  const loop = [...corner(84, -84, 18, -PI / 2), ...corner(84, 84, 18, 0), ...corner(-84, 84, 18, PI / 2), ...corner(-84, -84, 18, PI)];
  walk([...loop, loop[0]], 4.2, 14);
  walk([[0, -117], [0, -17]]); walk([[0, 17], [0, 117]]); walk([[-117, 0], [-17, 0]]); walk([[17, 0], [117, 0]]);

  // ---------------------------------------------------------------- the square in the middle, with its fountain
  disc(0, 0, 19, 0.11, '#e8dcc2', 0, 0, 'path');
  rod(0, 0, 6.2, 0.7, 0.35, '#cfc7b6', 32); rod(0, 0, 5.7, 0.06, 0.72, '#5ec3e6', 32);
  rod(0, 0, 0.55, 2.4, 1.2, '#d8d0bd', 12); rod(0, 0, 2, 0.25, 2.2, '#cfc7b6', 24); rod(0, 0, 1.75, 0.05, 2.34, '#7fd0ee', 24); rod(0, 0, 0.18, 1.7, 3.1, '#e4f6ff', 8, 'neon');
  for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI; for (let i = 0; i < 7; i++) { const t = i / 6, d = 4.8 - 3 * t, y = 0.8 + Math.sin(t * PI * 0.75) * 1.9;
    shape(Math.cos(a) * d, Math.sin(a) * d, new THREE.SphereGeometry(0.085, 6, 5).translate(0, y, 0), '#e4f6ff', 'neon'); } }
  solid(0, 0, 6.2);
  for (const a of [0.6, 2.2, 3.75, 5.3]) { const u = Math.cos(a) * 13, v = Math.sin(a) * 13; disc(u, v, 2.6, 0.13, '#4f7a3a', 0.12, a);
    const col = pick(['#e63946', '#f2c230', '#f48fb1', '#8d5bb5']);
    for (let n = 0; n < 90; n++) { const t = R(0, 6.28), d = Math.sqrt(rnd()) * 2.3; shape(u + Math.cos(t) * d, v + Math.sin(t) * d, new THREE.IcosahedronGeometry(R(0.14, 0.26), 0).translate(0, 0.3, 0), n % 4 ? col : '#3f8a44', 'fine'); } }
  for (let a = 0.2; a < 6.2; a += PI / 4) { const u = Math.cos(a) * 17, v = Math.sin(a) * 17; if (Math.abs(u) < 4 || Math.abs(v) < 4) continue; bench(...at(u, v), Math.atan2(-u, -v)); }

  // ---------------------------------------------------------------- people sitting still: on benches and blankets
  const SHIRTS = ['#e0565b', '#3f7fd0', '#f0c040', '#4caf7a', '#f4f2ec', '#9b6fd0', '#f08a3c', '#35495e'], PANTS = ['#26354a', '#4a4038', '#6b7a8f', '#2c2c30', '#8a7a5a'];
  const sit = (x, y, z, ry, ground0, child = false) => {
    const parts = personParts(paint, { shirt: pick(SHIRTS), pants: pick(PANTS), style: pick(['short', 'long', 'tail', 'bun']), hair: pick(['#2a1a10', '#6a4326', '#d8b878', '#17110d']), skin: pick(['#e0ac86', '#c98e66', '#f0c8a8', '#a8714a']) });
    const pose = ground0 ? { hipY: 0.13, thigh: [1.5, 1.35], knee: [0.1, 0.5], arm: [-0.35, 0.5], elbow: [0.2, 0.9], headTurn: R(-0.6, 0.6), lean: -0.12 }
      : { hipY: 0.56, thigh: [1.52, 1.52], knee: [1.5, 1.5], arm: [0.35, 0.3], elbow: [0.9, 0.8], headTurn: R(-0.6, 0.6) };
    const k = child ? 0.62 : 1;
    for (const g of posedPerson(parts, { ...pose, hipY: ground0 ? 0.13 / k : pose.hipY / k })) add('fine', x, z, g.scale(k, k, k).rotateY(ry).translate(x, y, z));
  };
  const benchSit = (u, v, ry, n = 1) => { const [x, z] = at(u, v); bench(x, z, ry); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.7; sit(x + Math.cos(ry) * o, ground(x, z), z - Math.sin(ry) * o, ry, false); } };
  const stand = (u, v, fu, fv, doing = 'chat', height = 1) => { const [x, z] = at(u, v), l = Math.hypot(fu, fv) || 1; stands.push({ x, y: ground(x, z) + 0.1, z, fx: fu / l, fz: fv / l, doing, height }); };

  // ---------------------------------------------------------------- the playground (north-east)
  flat(18, -78, 76, -16, 0.1, '#d9774f');
  disc(34, -62, 9, 0.12, '#3f8fc4'); disc(60, -34, 10, 0.12, '#5aa85a'); disc(60, -64, 7, 0.12, '#e8c24a');
  for (const [u0, gu] of [[30, 0], [30, 12]]) {                            // two rows of swings
    const v = -30 - gu;
    for (const e of [-3.2, 3.2]) { for (const k of [-0.4, 0.4]) shape(u0 + e, v, new THREE.BoxGeometry(0.14, 3.1, 0.14).translate(0, 1.5, 0).rotateX(k).translate(0, 0, -Math.sin(k) * 1.5), '#d33a2c'); solid(u0 + e, v, 0.35); }
    box(u0, v, 6.8, 0.14, 0.14, 2.85, '#d33a2c');
    for (const e of [-1.9, 0, 1.9]) { box(u0 + e, v, 0.62, 0.07, 0.3, 0.65, '#23262b'); for (const k of [-0.27, 0.27]) box(u0 + e + k, v, 0.03, 2.2, 0.03, 1.75, '#6b6f76'); }
  }
  for (const [u, v, roof] of [[58, -34, '#e8a317'], [62, -62, '#2f6fd0']]) {        // slide towers
    for (const e of [-0.9, 0.9]) for (const k of [-0.9, 0.9]) rod(u + e, v + k, 0.08, 3.2, 1.6, '#3c6ea8');
    box(u, v, 2.1, 0.14, 2.1, 1.7, '#c9904a'); for (const e of [-1, 1]) box(u + e, v, 0.08, 0.7, 2, 2.15, '#e8c33a');
    shape(u, v, new THREE.ConeGeometry(1.8, 1.1, 4).rotateY(PI / 4).translate(0, 3.7, 0), roof);
    box(u, v, 0.75, 0.08, 3.6, 0, '#e8c33a'); // chute foot
    shape(u, v, new THREE.BoxGeometry(0.75, 0.08, 3.5).rotateX(0.5).translate(0, 0.95, 2.45), '#f2c230');
    for (const e of [-0.4, 0.4]) shape(u, v, new THREE.BoxGeometry(0.07, 0.22, 3.5).rotateX(0.5).translate(e, 1.08, 2.45), '#d33a2c');
    for (let i = 0; i < 5; i++) box(u, v, 0.8, 0.06, 0.18, 0.3 + i * 0.32, '#8a9199', 0, 0, -2.2 + i * 0.28);
    solid(u, v, 1.3);
  }
  for (const [u, v] of [[44, -22], [50, -22]]) { box(u, v, 0.3, 0.55, 0.5, 0.28, '#555b63'); shape(u, v, new THREE.BoxGeometry(3.6, 0.1, 0.36).rotateZ(0.14).translate(0, 0.62, 0), '#2f9e5a'); for (const e of [-1.5, 1.5]) box(u + e, v, 0.06, 0.35, 0.4, 0.85 + e * 0.14, '#23262b'); solid(u, v, 0.5); }   // seesaws
  { const u = 34, v = -62; rod(u, v, 2.1, 0.14, 0.4, '#d33a2c', 20); rod(u, v, 0.12, 1.1, 0.95, '#e8c33a'); for (let a = 0; a < 6.2; a += PI / 3) { box(u + Math.cos(a) * 1.7, v + Math.sin(a) * 1.7, 0.08, 0.8, 0.08, 0.85, '#e8c33a'); } shape(u, v, new THREE.TorusGeometry(1.7, 0.05, 6, 24).rotateX(PI / 2).translate(0, 1.25, 0), '#e8c33a'); solid(u, v, 2.1); }   // roundabout
  { const u = 46, v = -46; for (let k = 0; k < 6; k++) shape(u, v, new THREE.TorusGeometry(2.4, 0.07, 6, 24, PI).rotateY(k * PI / 6), ['#2f6fd0', '#2f9e5a', '#d33a2c'][k % 3]); shape(u, v, new THREE.TorusGeometry(2.05, 0.06, 6, 28).rotateX(PI / 2).translate(0, 1.25, 0), '#e8c33a'); solid(u, v, 2.4); }   // climbing dome
  for (const [u, v, col] of [[68, -48, '#f06ba0'], [70, -52, '#3fb6c8'], [66, -55, '#f2c230']]) { rod(u, v, 0.09, 0.5, 0.25, '#8a9199'); shape(u, v, new THREE.SphereGeometry(0.42, 10, 8).scale(1.4, 0.85, 0.7).translate(0, 0.72, 0), col); shape(u, v, new THREE.SphereGeometry(0.22, 8, 6).translate(0.55, 1.05, 0), col); solid(u, v, 0.4); }   // spring riders
  box(24, -50, 7, 0.28, 0.3, 0.2, '#b08a58', 0, 0, -3.5); box(24, -50, 7, 0.28, 0.3, 0.2, '#b08a58', 0, 0, 3.5); box(24, -50, 0.3, 0.28, 7, 0.2, '#b08a58', 0, -3.5, 0); box(24, -50, 0.3, 0.28, 7, 0.2, '#b08a58', 0, 3.5, 0);
  flat(20.7, -53.3, 27.3, -46.7, 0.16, '#ead29a');                                                            // sandbox
  for (const [u, v, col] of [[22, -51, '#d33a2c'], [25.5, -48.5, '#2f6fd0'], [24.5, -52, '#2f9e5a']]) { shape(u, v, new THREE.CylinderGeometry(0.2, 0.15, 0.3, 10).translate(0, 0.32, 0), col, 'fine'); shape(u + 0.5, v + 0.3, new THREE.ConeGeometry(0.28, 0.3, 8).translate(0, 0.3, 0), '#e2c47e', 'fine'); }
  for (const [x0, z0, ch] of [[22.6, -50, 0], [25.8, -50.8, 2.4]]) { const [x, z] = at(x0, z0); sit(x, ground(x, z) + 0.05, z, ch, true, true); }
  for (const u of [28, 40, 52, 66]) benchSit(u, -12.5, PI, 1 + (u % 3 === 1 ? 1 : 0));
  for (const v of [-66, -48, -30]) benchSit(80, v, -PI / 2, 2);
  stand(37, -34, -1, 0.4, 'phone'); stand(52, -36, 1, 0, 'look'); stand(41, -57, -1, -0.5); stand(42.2, -57.8, -1, 0.6);
  for (const [u, v, r] of [[46, -46, 5], [34, -62, 4], [58, -34, 6], [44, -30, 8], [62, -52, 9]]) {            // children running about
    const route = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 * PI, [x, z] = at(u + Math.cos(a) * r, v + Math.sin(a) * r * 0.75); route.push({ x, y: ground(x, z) + 0.1, z, wide: false }); }
    route.kids = 3; walks.push(route); }

  // ---------------------------------------------------------------- the duck pond (north-west)
  { const u = -48, v = -48; disc(u, v, 23.9, 0.11, '#8f7c55', 0.14, 1.3); disc(u, v, 22.6, 0.14, '#4aa7c8', 0.14, 1.3, 'water'); solid(u, v, 18);
    for (let a = 0; a < 6.28; a += 0.14) { const d = 23.4 * (1 + 0.14 * (Math.sin(a * 3 + 1.3) * 0.6 + Math.sin(a * 5 + 2.6) * 0.4)); if (rnd() < 0.5) shape(u + Math.cos(a) * d, v + Math.sin(a) * d, new THREE.IcosahedronGeometry(R(0.3, 0.7), 0).scale(1, 0.6, 1).translate(0, 0.15, 0), pick(['#9a948a', '#aaa39a', '#807a72']));
      else for (let k = 0; k < 6; k++) box(u + Math.cos(a) * d + R(-0.5, 0.5), v + Math.sin(a) * d + R(-0.5, 0.5), 0.05, R(0.5, 1.1), 0.05, 0.4, '#6a8a3a', 0, 0, 0, 'fine'); }
    for (let n = 0; n < 11; n++) { const a = R(0, 6.28), d = R(3, 15), turn = R(0, 6.28), white = n % 3 === 0, duck = (g, col) => shape(u + Math.cos(a) * d, v + Math.sin(a) * d, g.rotateY(turn), col, 'fine');
      duck(new THREE.SphereGeometry(0.34, 10, 8).scale(0.8, 0.6, 1.25).translate(0, 0.3, 0), white ? '#f4f4ee' : '#7a5a3c');
      duck(new THREE.SphereGeometry(0.15, 8, 6).translate(0, 0.62, 0.34), white ? '#f4f4ee' : '#1f6b46');
      duck(new THREE.ConeGeometry(0.07, 0.18, 6).rotateX(PI / 2).translate(0, 0.6, 0.55), '#f09a24'); }
    for (let n = 0; n < 16; n++) { const a = R(0, 6.28), d = R(9, 17); disc(u + Math.cos(a) * d, v + Math.sin(a) * d, R(0.35, 0.8), 0.18, '#3f8a44'); }
    walk(curve([[-17, -2], [-20, -24], [-15, -48], [-21, -73], [-48, -81], [-75, -73], [-83, -48], [-74, -22], [-48, -17], [-20, -24]]), 3, 18);
    for (let u2 = -27; u2 < -17; u2 += 1) box(u2 - 3, -48, 0.9, 0.12, 2.6, 0.45, '#a8713f');                    // the jetty
    for (const e of [-1.4, 1.4]) { box(-27.5, -48 + e, 11, 0.07, 0.07, 1.25, '#7a4f2a'); for (let k = 0; k < 6; k++) box(-33 + k * 2.2, -48 + e, 0.1, 0.9, 0.1, 0.8, '#7a4f2a'); }
    stand(-31, -48.6, -1, -0.1, 'look'); stand(-31.4, -47.4, -1, 0.15, 'look', 0.65);
    benchSit(-12, -36, -PI / 2, 2); benchSit(-12, -62, -PI / 2, 1); benchSit(-48, -14, PI, 2); }

  // ---------------------------------------------------------------- the picnic lawn (south-west)
  const table = (u, v) => { box(u, v, 2.2, 0.1, 0.95, 0.78, '#a8713f'); for (const e of [-0.85, 0.85]) { box(u, v, 2.2, 0.08, 0.32, 0.46, '#a8713f', 0, 0, e); box(u + e, v, 0.1, 0.76, 0.7, 0.38, '#6b4a2f'); }
    for (let k = 0; k < 4; k++) shape(u - 0.7 + k * 0.46, v + R(-0.2, 0.2), new THREE.CylinderGeometry(0.1, 0.08, R(0.1, 0.28), 8).translate(0, 0.94, 0), pick(['#d33a2c', '#f4f4f0', '#f2c230', '#2f9e5a']), 'fine');
    solid(u, v, 1.1); };
  for (const [u, v, shade] of [[-34, 28, true], [-60, 24, false], [-72, 46, true], [-30, 58, false], [-54, 70, true]]) {
    table(u, v);
    for (const [e, ry] of [[-0.85, 0], [0.85, PI]]) if (rnd() < 0.8) for (const du of [-0.55, 0.55]) if (rnd() < 0.75) { const [x, z] = at(u + du, v + e); sit(x, ground(x, z) - 0.04, z, ry, false, rnd() < 0.3); }
    if (shade) { rod(u, v, 0.045, 2.4, 1.2, '#d9d9d9'); shape(u, v, new THREE.ConeGeometry(1.8, 0.7, 10).translate(0, 2.6, 0), pick(['#d33a2c', '#2f6fd0', '#2f9e5a'])); } }
  for (const [u, v] of [[-48, 40], [-80, 30], [-44, 56], [-70, 66], [-26, 40], [-40, 80]]) {                  // families on blankets
    const col = pick(['#d33a2c', '#2f6fd0', '#e8a317', '#8d5bb5']);
    flat(u - 1.7, v - 1.3, u + 1.7, v + 1.3, 0.12, col); for (let i = 0; i < 4; i++) flat(u - 1.7 + i * 0.9, v - 1.3, u - 1.25 + i * 0.9, v + 1.3, 0.13, '#f4efe2');
    shape(u + 0.2, v - 0.1, new THREE.BoxGeometry(0.55, 0.35, 0.35).translate(0, 0.32, 0), '#b98a4a', 'fine');
    const n = 2 + ((rnd() * 3) | 0);
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R(0, 1), [x, z] = at(u + Math.cos(a) * 1.05, v + Math.sin(a) * 0.8); sit(x, ground(x, z) + 0.08, z, Math.atan2(-Math.cos(a), -Math.sin(a)), true, i >= 2); } }
  for (const [u, v] of [[-84, 56], [-62, 84]]) { rod(u, v, 0.06, 0.9, 0.45, '#3c4048'); box(u, v, 1.1, 0.35, 0.6, 1.05, '#23262b'); box(u, v, 1, 0.04, 0.5, 1.25, '#b9bdc2'); solid(u, v, 0.7); stand(u, v + 1, 0, -1, 'look'); stand(u + 1.4, v + 0.7, -1, -0.5); }     // barbecues
  walk(curve([[-17, 4], [-24, 20], [-46, 32], [-56, 52], [-44, 68], [-20, 62], [-10, 40], [-4, 18]]), 2.8, 20);

  // ---------------------------------------------------------------- ball games (south-east)
  const line = (u0, v0, u1, v1) => flat(u0, v0, u1, v1, 0.16, '#f4f4f0');
  for (let i = 0; i < 8; i++) flat(24 + i * 6, 20, 30 + i * 6, 52, 0.11, i % 2 ? '#56a04a' : '#4b9142');
  line(24, 20, 72, 20.2); line(24, 51.8, 72, 52); line(24, 20, 24.2, 52); line(71.8, 20, 72, 52); line(47.9, 20, 48.1, 52);
  for (let a = 0; a < 6.28; a += 0.17) disc(48 + Math.cos(a) * 5, 36 + Math.sin(a) * 5, 0.12, 0.17, '#f4f4f0');
  for (const [u, e] of [[24, -1], [72, 1]]) { for (const k of [-3.4, 3.4]) { rod(u, 36 + k, 0.08, 2.3, 1.15, '#f4f4f0'); solid(u, 36 + k, 0.15); } box(u, 36, 0.14, 0.14, 6.9, 2.3, '#f4f4f0');
    for (let k = -3.2; k <= 3.2; k += 0.8) box(u + e * 1.2, 36 + k, 0.03, 2.1, 0.03, 1.05, '#cfd3d8', 0, 0, 0, 'fine'); for (let y = 0.4; y < 2.2; y += 0.45) box(u + e * 1.2, 36, 0.03, 0.03, 6.6, y, '#cfd3d8', 0, 0, 0, 'fine'); }
  shape(46.5, 38, new THREE.SphereGeometry(0.16, 10, 8).translate(0, 0.3, 0), '#f4f4f0');
  for (let i = 0; i < 4; i++) { const route = []; const v = 25 + i * 7; for (let u = 28 + i * 3; u <= 60 + i * 2; u += 4) { const [x, z] = at(u, v + Math.sin(u / 6 + i) * 3); route.push({ x, y: ground(x, z) + 0.12, z, wide: false }); } route.kids = 2; walks.push(route); }
  flat(30, 62, 66, 84, 0.11, '#c96f3c'); line(30, 62, 66, 62.2); line(30, 83.8, 66, 84); line(30, 62, 30.2, 84); line(65.8, 62, 66, 84); line(47.9, 62, 48.1, 84);
  for (const [u, e] of [[30.6, 1], [65.4, -1]]) { rod(u - e * 0.4, 73, 0.1, 3.2, 1.6, '#3c4048'); box(u, 73, 0.1, 1.1, 1.8, 3.25, '#f4f4f0'); shape(u + e * 0.4, 73, new THREE.TorusGeometry(0.32, 0.035, 6, 16).rotateX(PI / 2).translate(0, 3, 0), '#e8641e'); solid(u - e * 0.4, 73, 0.2);
    for (const du of [3.5, 8]) stand(u + e * du, 73 + R(-4, 4), -e, R(-0.4, 0.4), 'look', du > 5 ? 0.8 : 0.95); }
  for (const u of [34, 48, 62]) benchSit(u, 15.5, 0, 2);
  for (const u of [38, 58]) benchSit(u, 89, PI, 1);

  // ---------------------------------------------------------------- the ice cream kiosk and its tables
  { const u = -30, v = -9;
    box(u, v, 5, 2.7, 3.4, 1.35, '#f6ead2'); box(u, v, 3.6, 1.1, 0.1, 1.75, '#35281f', 0, 0, 1.72); box(u, v, 4.2, 0.12, 0.7, 1.15, '#c9904a', 0, 0, 2);
    for (let i = 0; i < 9; i++) box(u, v, 0.64, 0.12, 4.6, 2.9, i % 2 ? '#f4f4f0' : '#e0485a', 0, -2.56 + i * 0.64, 0.3);
    rod(u + 3.4, v + 1, 0.05, 1.4, 0.7, '#8a9199'); shape(u + 3.4, v + 1, new THREE.ConeGeometry(0.38, 0.95, 12).rotateX(PI).translate(0, 1.8, 0), '#d9a05a'); shape(u + 3.4, v + 1, new THREE.SphereGeometry(0.38, 12, 9).translate(0, 2.42, 0), '#f48fb1'); shape(u + 3.4, v + 1, new THREE.SphereGeometry(0.28, 12, 9).translate(0, 2.9, 0), '#f6efd8');
    { const [x, z] = at(u, v); setH(ground(x, z)); bigSign(x, 3.55, z + 2.2, 0, 4.4, 0.9, 'ICE CREAM', null, '#e0485a', '#ffffff'); }
    solidBox(...at(u, v), 2.5, 1.7);
    for (let i = 0; i < 3; i++) stand(u - 1 + i * 0.15, v + 3 + i * 0.95, 0, -1, i ? 'phone' : 'chat', i === 2 ? 0.65 : 1);
    walk([[u, -2], [u, v + 4]], 3, 0); }

  // ---------------------------------------------------------------- benches, lamps and bins along the walks
  const lamp = (u, v) => { rod(u, v, 0.08, 3.6, 1.8, '#2b2f35'); shape(u, v, new THREE.SphereGeometry(0.24, 10, 8).translate(0, 3.75, 0), '#fff1c8', 'neon'); solid(u, v, 0.15); };
  for (let t = -96; t <= -26; t += 14) for (const s of [-1, 1]) {
    const i = Math.round((t + 96) / 14), d = s * (i % 2 ? 3.4 : -3.4);
    if (i % 2) { lamp(3.4, t); lamp(-3.4, -t); lamp(t, 3.4); lamp(-t, -3.4); break; }
    if (s > 0) { bench(...at(d, t), d > 0 ? -PI / 2 : PI / 2); bench(...at(-d, -t), d > 0 ? PI / 2 : -PI / 2); bin(...at(d, t + 1.6)); }
  }
  for (let t = -70; t <= 70; t += 28) for (const [u, v] of [[t, -105.4], [t, 105.4], [-105.4, t], [105.4, t]]) lamp(u, v);

  // ---------------------------------------------------------------- trees: a ring along the fence, and shady clumps between
  for (let t = -110; t <= 110; t += 9.5) for (const [u, v] of [[t, -111], [t, 111], [-111, t], [111, t]]) if (Math.abs(t) > 7) plant(u + R(-0.8, 0.8), v + R(-0.8, 0.8), R(0.6, 0.8), rnd() < 0.12);
  for (const [u, v] of [[-92, -92], [92, -92], [92, 92], [-92, 92], [88, -40], [92, 20], [88, 56], [14, -96], [42, -94], [70, -92], [-96, -10], [-92, 28], [-14, 92], [-70, 96], [14, 70], [16, 94], [-94, 78], [90, -70], [-24, -94], [-68, -94], [88, 90], [64, 98], [32, 98], [-88, -24], [-16, 46], [-80, 14]])
    for (let k = 0; k < 3; k++) plant(u + R(-5, 5), v + R(-5, 5), R(0.55, 0.85), rnd() < 0.15);

  // shade round the pond, on the picnic lawn and between the courts; none on a walk or in the water
  for (const [u, v] of [[-90, -76], [-78, -92], [-58, -94], [-90, -40], [-88, -18], [-40, -92], [-14, -86], [-90, 14], [-70, 12], [-90, 40], [-86, 90], [-40, 94], [-24, 82], [-8, 74], [14, 40], [14, 54], [86, 6], [18, -92], [-62, 40], [-38, 22]])
    plant(u, v, R(0.7, 0.95), rnd() < 0.1);
  // a clipped hedge round the playground, open towards the walks
  for (let t = 20; t <= 74; t += 1.5) for (const [u, v] of [[t, -80], [t, -14], [16, t - 94], [78, t - 94]]) { if (Math.abs(u - 46) < 4 || Math.abs(v + 46) < 4) continue; box(u, v, 1.5, 0.75, 0.7, 0.38, '#3f7a38', u === 16 || u === 78 ? PI / 2 : 0); solid(u, v, 0.45); }

  // ---------------------------------------------------------------- the fence and its four gates
  const rail = (u0, v0, u1, v1) => { const len = Math.hypot(u1 - u0, v1 - v0), n = Math.round(len / 2.4), ry = Math.atan2(-(v1 - v0), u1 - u0);
    for (let i = 0; i <= n; i++) box(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, 0.12, 1.15, 0.12, 0.57, '#2f4a38');
    for (let i = 0; i < n; i++) { const u = u0 + (u1 - u0) * (i + 0.5) / n, v = v0 + (v1 - v0) * (i + 0.5) / n; for (const y of [0.42, 1.0]) box(u, v, len / n, 0.07, 0.06, y, '#2f4a38', ry);
      for (let k = -3; k <= 3; k++) box(u, v, 0.035, 0.8, 0.035, 0.68, '#2f4a38', ry, k * len / n / 7.4, 0, 'fine'); }
    solidBox(...at((u0 + u1) / 2, (v0 + v1) / 2), Math.max(0.12, Math.abs(u1 - u0) / 2), Math.max(0.12, Math.abs(v1 - v0) / 2)); };
  const E = 117, G = 5;
  for (const s of [-E, E]) { rail(-E, s, -G, s); rail(G, s, E, s); rail(s, -E, s, -G); rail(s, G, s, E); }
  for (const [u, v, face] of [[0, -E, PI], [0, E, 0], [-E, 0, -PI / 2], [E, 0, PI / 2]]) {
    const across = Math.abs(v) === E;
    for (const e of [-G, G]) { const pu = across ? u + e : u, pv = across ? v : v + e; box(pu, pv, 0.7, 3.9, 0.7, 1.95, '#c9a27a'); box(pu, pv, 0.95, 0.25, 0.95, 4.0, '#8f4636'); solid(pu, pv, 0.45); }
    box(u, v, across ? 2 * G : 0.3, 0.3, across ? 0.3 : 2 * G, 3.75, '#2f4a38');
    const [x, z] = at(u, v); setH(ground(x, z));
    for (const [ry, k] of [[face, 1], [face + PI, -1]]) bigSign(x + Math.sin(face) * 0.19 * k, 4.55, z + Math.cos(face) * 0.19 * k, ry, 8.6, 1.3, 'RIVERSIDE FAMILY PARK', null, '#2f5a30', '#f6efd8');
  }
  return { walks, stands };
}
