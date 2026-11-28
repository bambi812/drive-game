// promenade.js - the pedestrian street in the food quarter: twenty shops and restaurants you can walk into, each with its own
// furnished interior, flats with windows and balconies above, and a paved street with terraces, trees, benches and a fountain.
// Local frame of a unit: front (the door) is +z, the floor is y = 0, the room is UW wide and UD deep.
// Interiors are unlit materials with the shading painted into the vertex colours, so rooms look lit without any real lamps.
import * as THREE from 'three';
import * as W from './world.js';
import { makeShopArt } from './shopart.js';
import { personParts, posedPerson, HIP } from './people.js';

const PI = Math.PI, UW = 11.4, UD = 11, STREET = 7, GAP = 5;          // GAP = half width of the cross passage in the middle
const SHOPS = [   // [kind, name, second line, sign colour, text colour]  - first ten on the north side, then the south side
  ['trattoria', 'TRATTORIA ROMA', 'PASTA & WINE', '#7c1f1a', '#fbefd5'], ['fashion', 'MODE', 'FASHION', '#17181c', '#f4f4f4'], ['cafe', 'CAFE LUNA', 'COFFEE', '#6d4a3a', '#fff0e8'], ['books', 'BOOK NOOK', 'BOOKS', '#244a39', '#f1e7c8'], ['sushi', 'SAKURA', 'SUSHI & NOODLES', '#1d2f55', '#ffffff'],
  ['electronics', 'VOLT', 'ELECTRONICS', '#0f5fb5', '#fff200'], ['icecream', 'GELATO', 'ICE CREAM', '#e9a9bd', '#5a1f38'], ['toys', 'TOY BOX', 'TOYS & GAMES', '#e8a317', '#2b1a08'], ['burger', 'BURGER BAY', 'BURGERS', '#d8461f', '#ffe27a'], ['jewelry', 'AURUM', 'JEWELLERY', '#101418', '#e8c46a'],
  ['bakery', 'GOLDEN CRUST', 'BAKERY', '#d98a2b', '#fff8ea'], ['market', 'SUPER FRESH', 'MARKET', '#e8f4e0', '#c1201a'], ['barber', 'SHARP CUTS', 'BARBER', '#e9e4d6', '#1f3a6b'], ['pizza', 'FORNO', 'WOOD OVEN PIZZA', '#2f5a30', '#fff3d8'], ['flowers', 'BLOOM', 'FLOWERS', '#c8517a', '#fff4f8'],
  ['shoes', 'STEP UP', 'SHOES', '#4a3b2f', '#ffd98a'], ['arcade', 'GAME PARK', 'ARCADE', '#4b1f8f', '#6ef7ff'], ['pharmacy', 'PHARMACY', 'HEALTH', '#1c8f57', '#ffffff'], ['sports', 'PEAK SPORT', 'OUTDOOR GEAR', '#14323f', '#9dff4d'], ['music', 'VINYL CLUB', 'RECORDS & GUITARS', '#2a1d33', '#ff8ad0'],
];
const TERRACE = ['trattoria', 'cafe', 'sushi', 'icecream', 'burger', 'bakery', 'pizza'];
const WALL_IN = { bank: '#e4ded0', trattoria: '#d9a978', fashion: '#efece6', cafe: '#cbb294', books: '#9d8a6c', sushi: '#d8c9a8', electronics: '#c9d3de', icecream: '#f6d9e2', toys: '#bfe0f0', burger: '#f0e4d0', jewelry: '#3b4152', bakery: '#ecd2a6', market: '#e6efe2', barber: '#d5dce2', pizza: '#c98d6b', flowers: '#dfeacb', shoes: '#d8c8b4', arcade: '#2b2350', pharmacy: '#f2f6f4', sports: '#c4d2cc', music: '#4a3a52' };

export function buildPromenade({ scene, merge, paint, canvasTex, instances, trees, solidAdd, solidBox }) {
  const P = W.PROMENADE, H = W.terrainH(P.x, P.z), FLOOR = H + 0.07;
  const rnd = W.mulberry(90210), R = (a, b) => a + (b - a) * rnd(), pick = a => a[(rnd() * a.length) | 0];
  const art = makeShopArt(canvasTex);
  const lists = { ext: [], pane: [], glass: [], inner: [], glow: [], sign: [], pave: [], art: [], screen: [], shadow: [] };
  for (const name in art.surfaces) lists['s_' + name] = [];

  // ---------------------------------------------------------------- textures and materials
  const signTex = canvasTex(2048, 2000, g => (g.scale(2, 2), SHOPS).forEach(([, name, sub, bg, fg], i) => {
    const x = (i % 2) * 512, y = ((i / 2) | 0) * 100;
    g.fillStyle = bg; g.fillRect(x, y, 512, 100); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 498, 86);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 44px Georgia,serif'; g.fillText(name, x + 256, y + 39, 470); g.font = 'bold 20px system-ui,Arial'; g.fillText(sub, x + 256, y + 76, 440); }), false);
  const paveTex = canvasTex(512, 512, g => { const w = 256, h = 256; g.scale(2, 2); g.fillStyle = '#8f877c'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const v = rnd() * 34 | 0; g.fillStyle = `rgb(${176 + v},${163 + v},${146 + v})`; g.fillRect(k * 56 + (r % 2) * 28 + 1, r * 32 + 1, 54, 30); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(60,45,30,${rnd() * 0.14})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, true);
  const mats = {
    ext: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    pane: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfe2f2, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.16, depthWrite: false }),
    inner: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    sign: new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0x555555, roughness: 0.55 }),
    pave: new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    art: new THREE.MeshBasicMaterial({ map: art.atlas, vertexColors: true }),
    screen: new THREE.MeshBasicMaterial({ map: art.atlas, vertexColors: true, toneMapped: false }),
    shadow: new THREE.MeshBasicMaterial({ map: art.shadow, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  for (const [name, [map]] of Object.entries(art.surfaces)) mats['s_' + name] = new THREE.MeshBasicMaterial({ map, vertexColors: true });

  // ---------------------------------------------------------------- the current unit and its drawing helpers
  let ux = P.x, uz = P.z, ry = 0, lift = FLOOR, mute = null;       // mute: modelling a room to be copied elsewhere; collisions are noted here
  const put = (list, g) => lists[list].push(g.rotateY(ry).translate(ux, lift, uz));
  const world = (x, z) => ry ? [ux - x, uz - z] : [ux + x, uz + z];
  const geo = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
  const E = (w, h, d, x, y, z, col) => put('ext', geo(w, h, d, x, y, z, col));
  const pane = (w, h, d, x, y, z, col) => put('pane', geo(w, h, d, x, y, z, col));
  const glass = (w, h, d, x, y, z) => put('glass', geo(w, h, d, x, y, z, '#ffffff'));
  const glow = (w, h, d, x, y, z, col) => put('glow', geo(w, h, d, x, y, z, col));
  const shade = g => { const n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < n.count; i++) { const k = n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.6 : Math.abs(n.getZ(i)) > 0.6 ? 0.84 : 0.7; const y = g.attributes.position.getY(i), f = k * (y < 0.9 ? 0.74 + 0.29 * Math.max(0, y) : 1); c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); } return g; };
  const I = (w, h, d, x, y, z, col) => put('inner', shade(geo(w, h, d, x, y, z, col)));
  const IC = (r1, r2, h, n, x, y, z, col) => put('inner', shade(paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), col)));
  const IS = (r, x, y, z, col) => put('inner', shade(paint(new THREE.SphereGeometry(r, 7, 5).translate(x, y, z), col)));
  const IG = g => put('inner', shade(g));
  let furnishing = false;
  const soft = (x, z, hw, hd, y = 0.012) => put('shadow', paint(new THREE.PlaneGeometry(hw * 2, hd * 2).rotateX(-PI / 2).translate(x, y, z), '#ffffff'));
  const block = (x, z, hw, hd) => { const [a, b] = world(x, z); if (mute) mute.push({ x, z, hw, hd }); else solidBox(a, b, hw, hd); if (furnishing) soft(x, z, hw * 1.5 + 0.12, hd * 1.5 + 0.12); };
  const post = (x, z, r) => { const [a, b] = world(x, z); if (mute) mute.push({ x, z, r }); else solidAdd(a, b, r); if (furnishing) soft(x, z, r * 1.7, r * 1.7); };

  // ---------------------------------------------------------------- printed things: a tile of the atlas on a box, a can or a flat sheet
  const toTile = (g, name) => { const [u0, v0, u1, v1] = art.rect(name), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return g; };
  const artBox = (w, h, d, x, y, z, name, tint = '#ffffff') => put('art', shade(toTile(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), tint), name)));
  const label = (r, h, x, y, z, name) => put('art', toTile(paint(new THREE.CylinderGeometry(r, r, h, 8, 1, true).translate(x, y, z), '#ffffff'), name));
  const sheet = (w, h, x, y, z, face, name, list = 'art') => put(list, toTile(paint(new THREE.PlaneGeometry(w, h).rotateY(face).translate(x, y, z), '#ffffff'), name));
  const flat = (w, d, x, y, z, name, turn = 0) => put('art', toTile(paint(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2).rotateY(turn).translate(x, y, z), '#ffffff'), name));
  // a framed print on the back wall ('b') or a side wall (-1 left, 1 right)
  const hang = (wall, a, y, w, h, name, frame = '#2f2822') => {
    if (wall === 'b') { I(w + 0.1, h + 0.1, 0.04, a, y, -5.215, frame); sheet(w, h, a, y, -5.19, 0, name); }
    else { const x = wall * (UW / 2 - 0.235); I(0.04, h + 0.1, w + 0.1, x, y, a, frame); sheet(w, h, x - wall * 0.027, y, a, -wall * PI / 2, name); }
  };

  // ---------------------------------------------------------------- the room's shell: textured floor, walls and ceiling with the corners shaded
  const near = (d, r) => Math.min(1, Math.max(0, d / r));
  const surf = (name, g, tint, ao) => {
    const per = art.surfaces[name][1], p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; paint(g, tint); const c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = ao(x, y, z);
      uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? z : x) / per, (Math.abs(n.getY(i)) > 0.5 ? z : y) / per); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
    put('s_' + name, g);
  };
  const FLOOR_OF = { bank: ['marble', '#efe9dc'], trattoria: ['wood', '#e8d2bc'], fashion: ['wood', '#f4e6d2'], cafe: ['wood', '#d9bc9c'], books: ['wood', '#c8a888'], sushi: ['wood', '#f2dcc0'], electronics: ['tile', '#dfe4ea'], icecream: ['checker', '#ffd9e6'], toys: ['tile', '#ffeec8'], burger: ['checker', '#ffffff'], jewelry: ['marble', '#b9bccb'],
    bakery: ['tile', '#f2d2ae'], market: ['tile', '#eef2ea'], barber: ['checker', '#f2ead8'], pizza: ['tile', '#d99a78'], flowers: ['tile', '#dfe6cc'], shoes: ['wood', '#eaddc8'], arcade: ['carpet', '#4a4272'], pharmacy: ['marble', '#f4faf7'], sports: ['wood', '#d8dccc'], music: ['wood', '#a8808a'] };
  const BACK_OF = { trattoria: ['brick', '#ffffff'], pizza: ['brick', '#f6e2d2'], bakery: ['brick', '#ffeedd'], cafe: ['brick', '#e0cabb'], music: ['brick', '#8a7090'], books: ['panel', '#c8a68a'], sushi: ['panel', '#f2dcc2'], barber: ['walltile', '#ffffff'], icecream: ['walltile', '#ffe6ee'], burger: ['walltile', '#fff2e4'], market: ['walltile', '#eef6ea'], pharmacy: ['walltile', '#ffffff'], flowers: ['walltile', '#e9f2da'] };
  const shell = kind => {
    const hw = UW / 2, hd = UD / 2, X = hw - 0.212, Z = -hd + 0.262, [fName, fTint] = FLOOR_OF[kind], [bName, bTint] = BACK_OF[kind] || ['plaster', WALL_IN[kind]], dark = kind === 'arcade' || kind === 'jewelry';
    surf(fName, new THREE.PlaneGeometry(X * 2, hd - 0.2 - Z, 22, 20).rotateX(-PI / 2).translate(0, 0.004, (hd - 0.2 + Z) / 2), fTint, (x, y, z) => (0.6 + 0.4 * near(Math.min(X - Math.abs(x), z - Z), 1.0)) * (0.86 + 0.16 * near(z - Z, 9)));
    const wall = d => (x, y) => (0.68 + 0.32 * near(y, 0.75)) * (0.72 + 0.28 * near(3.9 - y, 0.9)) * (0.72 + 0.28 * near(d(x), 0.9));
    surf(bName, new THREE.PlaneGeometry(X * 2, 3.9, 22, 14).translate(0, 1.95, Z), bTint, wall(x => X - Math.abs(x)));
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(hd - 0.2 - Z, 3.9, 20, 14).rotateY(-side * PI / 2).translate(side * X, 1.95, (hd - 0.2 + Z) / 2), flatZ = g.attributes.position;
      const per = art.surfaces.plaster[1], c = paint(g, WALL_IN[kind]).attributes.color, uv = g.attributes.uv, f = wall(z => z - Z);
      for (let i = 0; i < flatZ.count; i++) { const y = flatZ.getY(i), z = flatZ.getZ(i), k = f(z, y) * 0.95; uv.setXY(i, z / per, y / per); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
      put('s_plaster', g);
      I(0.05, 0.14, hd - 0.2 - Z, side * (X - 0.02), 0.07, (hd - 0.2 + Z) / 2, '#5a4a3a'); I(0.07, 0.09, hd - 0.2 - Z, side * (X - 0.03), 3.85, (hd - 0.2 + Z) / 2, dark ? '#2a2d3a' : '#e9e4da');
    }
    I(X * 2, 0.14, 0.05, 0, 0.07, Z + 0.02, '#5a4a3a'); I(X * 2, 0.09, 0.07, 0, 3.85, Z + 0.03, dark ? '#2a2d3a' : '#e9e4da');
    surf('ceil', new THREE.PlaneGeometry(X * 2, hd - 0.2 - Z, 14, 14).rotateX(PI / 2).translate(0, 3.9, (hd - 0.2 + Z) / 2), dark ? '#2c2f3c' : '#ffffff', (x, y, z) => 0.76 + 0.24 * near(Math.min(X - Math.abs(x), z - Z), 1.4));
    I(1.6, 0.025, 0.7, 0, 0.012, hd - 0.75, '#3a3430'); I(1.45, 0.03, 0.56, 0, 0.013, hd - 0.75, '#5a5048');   // door mat
    for (const x of [-3.6, 3.6]) for (const z of [-3, 1.4]) { IC(0.19, 0.19, 0.04, 12, x, 3.88, z, '#8a8f96'); put('glow', paint(new THREE.CircleGeometry(0.14, 12).rotateX(PI / 2).translate(x, 3.857, z), '#fff6e0')); }
  };

  // ---------------------------------------------------------------- furniture
  const chair = (x, z, face, col = '#6b4630') => { if (furnishing) soft(x, z, 0.38, 0.38); const dx = Math.sin(face), dz = Math.cos(face); I(0.44, 0.06, 0.44, x, 0.46, z, col); for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) I(0.05, 0.44, 0.05, x + a, 0.22, z + b, '#3a2a20'); I(Math.abs(dz) * 0.42 + 0.06, 0.52, Math.abs(dx) * 0.42 + 0.06, x - dx * 0.2, 0.76, z - dz * 0.2, col); };
  const stool = (x, z, col, h = 0.7) => { IC(0.19, 0.19, 0.08, 10, x, h, z, col); IC(0.035, 0.035, h, 6, x, h / 2, z, '#8a9199'); IC(0.2, 0.2, 0.03, 10, x, 0.02, z, '#5a6068'); };
  const table = (x, z, cloth, seats = 2) => {
    IC(0.55, 0.55, 0.05, 20, x, 0.76, z, cloth); if (cloth === '#c63a2e') flat(0.76, 0.76, x, 0.787, z, 'gingham', PI / 4);
    IC(0.07, 0.07, 0.05, 8, x, 0.815, z, '#d9d4ca'); IS(0.045, x, 0.87, z, '#3f8a44'); IC(0.05, 0.05, 0.74, 6, x, 0.37, z, '#4a4e55'); IC(0.3, 0.3, 0.04, 10, x, 0.02, z, '#4a4e55');
    for (let s = 0; s < seats; s++) { const a = s * PI * 2 / seats + PI / 2, cx = x + Math.sin(a) * 0.82, cz = z + Math.cos(a) * 0.82; chair(cx, cz, Math.round((a + PI) / (PI / 2)) * (PI / 2));
      const px = x + Math.sin(a) * 0.3, pz = z + Math.cos(a) * 0.3; IC(0.13, 0.13, 0.015, 16, px, 0.795, pz, '#f8f6f0'); I(0.025, 0.008, 0.17, px - 0.16, 0.793, pz, '#c9ced4'); IC(0.05, 0.05, 0.04, 8, px, 0.82, pz, pick(['#d9792b', '#8f2d1d', '#4f7a2d', '#e0b84a'])); IC(0.03, 0.025, 0.13, 6, px + 0.17, 0.85, pz, '#cfe3ea'); }
    post(x, z, 0.5);
  };
  const lamp = (x, z, col = '#ffd890', y = 2.75) => { I(0.02, 3.85 - y, 0.02, x, y + (3.85 - y) / 2, z, '#222222'); put('inner', shade(paint(new THREE.ConeGeometry(0.28, 0.22, 10).translate(x, y + 0.02, z), '#2f2620'))); put('glow', paint(new THREE.SphereGeometry(0.09, 8, 6).translate(x, y - 0.08, z), col)); };
  const plant = (x, z, s = 1) => { IC(0.22 * s, 0.17 * s, 0.42 * s, 8, x, 0.21 * s, z, '#a8603a'); for (let i = 0; i < 6; i++) IS(R(0.16, 0.26) * s, x + R(-0.17, 0.17) * s, R(0.55, 1.05) * s, z + R(-0.17, 0.17) * s, pick(['#3f8a44', '#4f9a3e', '#2f7040'])); post(x, z, 0.28 * s); };
  const picture = (side, y, z, w = 1.1, h = 0.8) => hang(side, z, y, w, h, 'paint' + ((rnd() * 4) | 0), '#5a3f26');
  const counter = (x, z, w, col, top = '#e8e2d6') => { I(w, 0.96, 0.7, x, 0.48, z, col); I(w + 0.12, 0.07, 0.82, x, 1.0, z, top); for (let k = -w / 2 + 0.35; k < w / 2; k += 0.5) I(0.04, 0.7, 0.02, x + k, 0.48, z + 0.36, '#3a2a20'); block(x, z, w / 2 + 0.06, 0.4); };
  const register = (x, z) => { I(0.34, 0.1, 0.3, x, 1.09, z, '#2f3338'); glow(0.28, 0.18, 0.03, x, 1.25, z - 0.05, '#7fe0ff'); };
  // a shelf unit: `along` x or z, filled by item(x, y, z, width) along every board
  const shelves = (x, z, len, along, boards, item, col = '#a8825c', gap = 0.32) => {
    const X = along === 'x', w = X ? len : 0.42, d = X ? 0.42 : len;
    for (const e of [-1, 1]) I(X ? 0.06 : w, boards * 0.5 + 0.25, X ? d : 0.06, x + (X ? e * len / 2 : 0), (boards * 0.5 + 0.25) / 2, z + (X ? 0 : e * len / 2), col);
    for (let b = 0; b <= boards; b++) { const y = 0.16 + b * 0.5; I(w, 0.05, d, x, y, z, col); if (b === boards) continue;
      for (let t = -len / 2 + gap * 0.7; t < len / 2 - gap * 0.4; t += gap) item(x + (X ? t : 0), y + 0.025, z + (X ? 0 : t), X); }
    block(x, z, w / 2 + 0.03, d / 2 + 0.03);
  };
  const goods = (prefix, n, lo = 0.2, hi = 0.38) => (x, y, z, X) => { const h = R(lo, hi), w = R(0.19, 0.27); artBox(X ? w : 0.28, h, X ? 0.28 : w, x, y + h / 2, z, prefix + ((rnd() * n) | 0)); };
  const bottles = cols => (x, y, z) => { const c = pick(cols); IC(0.055, 0.055, 0.22, 7, x, y + 0.11, z, c); IC(0.022, 0.03, 0.1, 6, x, y + 0.27, z, c); IC(0.026, 0.026, 0.025, 6, x, y + 0.33, z, '#d9c9a0'); label(0.057, 0.1, x, y + 0.11, z, 'label' + ((rnd() * 8) | 0)); };
  const spines = (x, y, z, X) => { const h = R(0.24, 0.38), t = R(0.055, 0.092); artBox(X ? t : 0.26, h, X ? 0.26 : t, x, y + h / 2, z, 'spine' + ((rnd() * 8) | 0)); };
  const person = (x, z, shirt) => { for (const s of [-1, 1]) IC(0.07, 0.07, 0.85, 7, x + s * 0.1, 0.43, z, '#e8e4dc'); IC(0.19, 0.15, 0.68, 10, x, 1.18, z, shirt); IS(0.13, x, 1.68, z, '#e8e4dc'); for (const s of [-1, 1]) IC(0.045, 0.045, 0.62, 6, x + s * 0.25, 1.16, z, shirt); post(x, z, 0.3); };   // a mannequin
  const rack = (x, z, cols) => { for (const e of [-1, 1]) I(0.05, 1.55, 0.05, x, 0.78, z + e * 1.15, '#b9bec5'); I(0.05, 0.05, 2.35, x, 1.55, z, '#b9bec5');
    for (let k = -1.0; k <= 1.0; k += 0.16) { const c = pick(cols), h = R(0.6, 0.95), fab = rnd() < 0.35 ? 'fab' + ((rnd() * 4) | 0) : null; if (fab) { artBox(0.5, h, 0.07, x, 1.45 - h / 2, z + k, fab); artBox(0.64, 0.2, 0.065, x, 1.35, z + k, fab); } else { I(0.5, h, 0.07, x, 1.45 - h / 2, z + k, c); I(0.64, 0.2, 0.065, x, 1.35, z + k, c); } I(0.015, 0.1, 0.015, x, 1.5, z + k, '#b9bec5'); } block(x, z, 0.35, 1.2); };
  const BRIGHT = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#e9c46a', '#8d5bb5', '#f4f4f4', '#264653'];

  // ---------------------------------------------------------------- the twenty interiors (back wall at z = -5.2, door at z = +5.5)
  const FURNISH = {
    bank() {
      counter(0, -2.4, 9, '#1f3a6b', '#d9d0bd'); glass(9, 1.0, 0.05, 0, 1.55, -2.4); I(9, 0.06, 0.1, 0, 2.08, -2.4, '#c9a35b'); for (let x = -4.5; x <= 4.5; x += 2.25) I(0.07, 1.05, 0.1, x, 1.55, -2.4, '#c9a35b');
      for (const x of [-3.4, -1.1, 1.1, 3.4]) { staff(x, -3.2, 0, '#1f3a6b'); I(0.5, 0.32, 0.04, x + 0.55, 1.24, -2.55, '#17181b'); glow(0.44, 0.27, 0.02, x + 0.55, 1.24, -2.575, '#9fd8ff'); }
      IG(paint(new THREE.CylinderGeometry(1.15, 1.15, 0.2, 28).rotateX(PI / 2).translate(2.6, 1.5, -5.1), '#9aa2ac')); IG(paint(new THREE.CylinderGeometry(0.85, 0.85, 0.28, 28).rotateX(PI / 2).translate(2.6, 1.5, -5.06), '#c3c9d0')); IG(paint(new THREE.TorusGeometry(0.42, 0.05, 6, 22).translate(2.6, 1.5, -4.88), '#5a6068'));
      for (let k = 0; k < 4; k++) IG(paint(new THREE.BoxGeometry(0.84, 0.05, 0.05).rotateZ(k * PI / 4).translate(2.6, 1.5, -4.88), '#5a6068'));
      for (const z of [-0.9, 0.4]) { for (let x = -3; x <= 1; x += 1.33) { IC(0.035, 0.035, 1.0, 8, x, 0.5, z, '#c9a35b'); IC(0.17, 0.17, 0.04, 12, x, 0.02, z, '#c9a35b'); IS(0.055, x, 1.03, z, '#c9a35b'); post(x, z, 0.18); } I(3.99, 0.06, 0.04, -1.0, 0.9, z, '#8f1d2a'); }
      human(-2.2, -0.25, PI, {}); human(-1.0, -0.3, PI, { long: true }); human(0.3, -0.2, PI, {});
      for (let k = 0; k < 3; k++) { const z = 0.6 + k * 1.15; I(0.5, 1.7, 0.85, -5.05, 0.85, z, '#2f3a4a'); glow(0.03, 0.34, 0.46, -4.79, 1.3, z, '#8fd4ff'); I(0.08, 0.1, 0.4, -4.76, 0.98, z, '#c9ced4'); block(-5.05, z, 0.3, 0.45); } human(-4.15, 1.75, -PI / 2, {});
      for (const z of [0.4, 3.2]) { I(1.6, 0.07, 0.85, 3.6, 0.76, z, '#8a5a3a'); I(1.5, 0.7, 0.07, 3.6, 0.38, z + 0.36, '#6b4630'); chair(3.6, z - 0.75, 0, '#23262f'); chair(3.6, z + 0.85, PI, '#1f3a6b'); I(0.5, 0.32, 0.04, 3.95, 1.06, z, '#17181b'); I(0.06, 0.14, 0.06, 3.95, 0.86, z, '#8a9199'); flat(0.24, 0.32, 3.3, 0.8, z, 'mag1', 0.1); guest(3.6, z - 0.75, 0, 0.47); guest(3.6, z + 0.85, PI, 0.47); block(3.6, z, 0.8, 0.45); }
    },
    trattoria() {
      counter(-2.6, -3.6, 4.4, '#7c3a24'); register(-1.2, -3.6); shelves(-2.8, -4.95, 4.6, 'x', 4, bottles(['#2f5a30', '#5a1f28', '#7a5a2a']), '#6b4630', 0.22);
      for (let k = 0; k < 6; k++) IC(0.16, 0.16, 0.03, 12, -4.2 + k * 0.55, 1.06, -3.6, '#f8f6f0');
      surf('brick', new THREE.BoxGeometry(2.6, 2.0, 0.5).translate(3.2, 1.0, -4.9), '#d8b0a0', (x, y) => 0.7 + 0.3 * near(y, 0.8)); glow(0.9, 0.5, 0.04, 3.2, 1.0, -4.62, '#ff8a2a'); I(0.5, 1.7, 0.4, 3.2, 2.9, -4.95, '#7a7f86'); block(3.2, -4.9, 1.35, 0.3);
      for (const x of [-3.4, 3.4]) for (const z of [-1.4, 1.1, 3.6]) { table(x, z, '#c63a2e'); lamp(x, z); IC(0.025, 0.025, 0.2, 6, x, 0.89, z, '#f2ead8'); put('glow', paint(new THREE.SphereGeometry(0.03, 6, 4).translate(x, 1.02, z), '#ffb43a')); }
      for (const s of [-1, 1]) for (const z of [-0.2, 2.4]) picture(s, 2.2, z);
    },
    burger() {
      for (let i = 0; i < 12; i++) for (let k = 0; k < 11; k++) if ((i + k) % 2) I(0.93, 0.012, 0.98, -5.1 + i * 0.93, 0.006, -4.9 + k * 0.98, '#2b2b2e');
      counter(0, -2.9, 7, '#d8461f', '#e9edf0'); register(-1.8, -2.9); register(1.8, -2.9); I(7, 0.9, 0.6, 0, 0.45, -4.75, '#b9bec5');
      for (let k = -1; k <= 1; k++) { I(2.36, 1.24, 0.08, k * 2.5, 2.85, -5.16, '#17181b'); sheet(2.24, 1.12, k * 2.5, 2.85, -5.11, 0, 'menu_burger' + (k + 1), 'screen'); }
      for (let k = -2; k <= 2; k++) { IC(0.13, 0.15, 0.07, 10, k * 0.7, 1.08, -2.9, '#d9a35b'); IC(0.15, 0.15, 0.04, 10, k * 0.7, 1.135, -2.9, '#6b3a20'); IS(0.13, k * 0.7, 1.17, -2.9, '#d9a35b'); }
      for (const s of [-1, 1]) for (const z of [-0.3, 2.9]) { for (const e of [-1, 1]) { I(1.7, 0.45, 0.55, s * 4.3, 0.23, z + e * 0.9, '#b3221c'); I(1.7, 0.75, 0.16, s * 4.3, 0.82, z + e * 1.15, '#c93228'); } I(1.5, 0.06, 0.85, s * 4.3, 0.76, z, '#e9edf0'); I(0.1, 0.74, 0.1, s * 4.3, 0.37, z, '#8a9199'); IC(0.06, 0.06, 0.2, 8, s * 4.1, 0.9, z, '#e63946'); IC(0.06, 0.06, 0.2, 8, s * 4.5, 0.9, z, '#e9c46a'); block(s * 4.3, z, 0.9, 1.25); lamp(s * 4.3, z, '#fff0c0'); }
      for (let k = -3; k <= 3; k += 1.2) stool(k, -1.9, '#d8461f');
    },
    sushi() {
      counter(0, -1.6, 8.4, '#8a5a34', '#d9b080'); I(8.4, 0.9, 0.6, 0, 0.45, -4.5, '#6b4630'); shelves(0, -5.0, 8, 'x', 4, bottles(['#2f4a6e', '#7a2a2a', '#e4d9c0']), '#4a3020', 0.36);
      for (let k = -3.8; k <= 3.8; k += 0.75) { IC(0.2, 0.2, 0.025, 12, k, 1.05, -1.55, pick(['#1d2f55', '#8f1d18', '#17181b'])); for (let j = -1; j <= 1; j++) { I(0.09, 0.05, 0.13, k + j * 0.11, 1.09, -1.55, '#f8f6f0'); I(0.095, 0.03, 0.12, k + j * 0.11, 1.13, -1.55, pick(['#e8603a', '#d93a4a', '#f2a65a'])); } }
      for (let k = -3.6; k <= 3.6; k += 1.2) { stool(k, -0.6, '#2b2018'); post(k, -0.6, 0.22); }
      for (let k = -3; k <= 3; k += 2) { put('glow', paint(new THREE.SphereGeometry(0.28, 10, 8).scale(1, 1.25, 1).translate(k, 2.9, -1.2), '#ff6a3a')); I(0.02, 0.6, 0.02, k, 3.55, -1.2, '#222222'); }
      I(7.4, 0.06, 0.06, 0, 3.02, -3.6, '#5a3a20'); sheet(7.2, 0.82, 0, 2.58, -3.6, 0, 'noren'); sheet(7.2, 0.82, 0, 2.58, -3.61, PI, 'noren');
      for (const x of [-3.3, 3.3]) for (const z of [1.6, 3.8]) { table(x, z, '#d9b080'); lamp(x, z); }
      plant(-5, 4.6); plant(5, 4.6);
    },
    cafe() {
      counter(1.6, -3.1, 6, '#6d4a3a'); register(4.2, -3.1);
      I(0.9, 0.55, 0.55, 3.0, 1.32, -3.1, '#c9ced4'); I(0.7, 0.12, 0.5, 3.0, 1.65, -3.1, '#2f3338'); for (const s of [-0.22, 0.22]) IC(0.04, 0.03, 0.18, 7, 3.0 + s, 1.14, -2.8, '#2f3338');
      for (let k = 0; k < 7; k++) IC(0.055, 0.045, 0.09, 8, 1.7 + k * 0.14, 1.09, -3.3, '#f8f6f0');
      glass(2.2, 0.55, 0.65, -0.1, 1.32, -3.1); for (let k = 0; k < 9; k++) IS(0.1, -1.0 + k * 0.23, 1.12, -3.1 + (k % 2) * 0.16, pick(['#c88a3a', '#e8b86a', '#7a4a2a', '#e8718a']));
      shelves(2.4, -5.0, 5, 'x', 4, bottles(['#7a4a2a', '#c9a35b', '#e4d9c0']), '#8a5a3a', 0.3);
      hang('b', -3.4, 2.45, 2.4, 1.55, 'menu_cafe', '#7a5434');
      for (const [x, z] of [[-3.6, -2.2], [-3.4, 0.6], [-3.6, 3.4], [3.5, 0.3], [3.4, 3.3]]) { table(x, z, '#c8a070'); lamp(x, z, '#ffe2a8'); }
      plant(-5, -4.6, 1.3); plant(5, 4.6); for (const z of [-1, 2]) picture(1, 2.2, z);
    },
    bakery() {
      const loaf = (x, y, z, X) => IG(paint(new THREE.SphereGeometry(0.12, 7, 5).scale(X ? 1.1 : 1.6, 0.75, X ? 1.6 : 1.1).translate(x, y + 0.09, z), pick(['#c88a3a', '#a8662a', '#dba85a'])));
      shelves(-2.7, -5.0, 4.6, 'x', 4, loaf, '#b48a5c', 0.34); shelves(2.7, -5.0, 4.6, 'x', 4, loaf, '#b48a5c', 0.34); shelves(-5.1, -1.4, 4, 'z', 3, loaf, '#b48a5c', 0.34);
      counter(1.2, -2.6, 5.4, '#c87a3a'); register(3.4, -2.6);
      glass(3.4, 0.6, 0.7, 0.5, 1.35, -2.6); for (let k = 0; k < 5; k++) { const x = -0.8 + k * 0.68; IC(0.2, 0.2, 0.16, 12, x, 1.12, -2.6, pick(['#f2e4d0', '#8a4a34', '#e8a0b0'])); IC(0.21, 0.21, 0.04, 12, x, 1.22, -2.6, '#fff6ea'); IS(0.045, x, 1.28, -2.6, '#c4202a'); }
      for (const x of [-3.6, -2.2]) { IC(0.4, 0.32, 0.7, 10, x, 0.35, 2.6, '#b48a5c'); for (let k = 0; k < 6; k++) IG(paint(new THREE.CylinderGeometry(0.055, 0.055, 0.8, 6).rotateX(R(-0.25, 0.25)).rotateZ(R(-0.25, 0.25)).translate(x + R(-0.18, 0.18), 0.95, 2.6 + R(-0.18, 0.18)), '#d9a35b')); post(x, 2.6, 0.45); }
      table(3.4, 1.8, '#f2ead8'); for (const x of [-2, 1.5]) lamp(x, -1.4, '#fff0c8');
    },
    icecream() {
      counter(0, -2.4, 7.4, '#f2a9c0', '#fff6f8'); register(3.1, -2.4);
      glass(5, 0.45, 0.7, -0.8, 1.28, -2.4); const FL = ['#f4e4b8', '#7a4a2a', '#e8718a', '#9fd48f', '#f2c230', '#c8a0e0', '#f8f6f0', '#e8603a'];
      for (let k = 0; k < 8; k++) { const x = -2.9 + k * 0.6; I(0.5, 0.14, 0.5, x, 1.1, -2.4, '#d9dde1'); IS(0.17, x, 1.15, -2.4, FL[k]); }
      for (let k = -1; k <= 1; k++) { put('inner', shade(paint(new THREE.ConeGeometry(0.28, 0.75, 10).rotateX(PI).translate(k * 2.6, 2.4, -5.0), '#d9a35b'))); IS(0.33, k * 2.6, 2.9, -5.0, FL[2 + k]); IS(0.26, k * 2.6, 3.3, -5.0, FL[5 + k]); }
      for (const [x, z] of [[-3.4, 0.4], [-3.4, 3.2], [3.4, 0.4], [3.4, 3.2]]) { IC(0.4, 0.4, 0.05, 12, x, 0.72, z, '#ffffff'); IC(0.04, 0.04, 0.7, 6, x, 0.36, z, '#c8517a'); for (const s of [-0.65, 0.65]) stool(x + s, z, '#7fd0d8', 0.46); post(x, z, 0.75); lamp(x, z, '#fff4f8'); }
      for (let k = -5; k <= 5; k += 1) I(0.5, 0.9, 0.03, k, 0.45, -5.17, k % 2 ? '#f2a9c0' : '#ffffff');
    },
    fashion() {
      rack(-3.6, -2, BRIGHT); rack(-1.7, -2, ['#17181c', '#4a4e55', '#8a9199', '#f4f4f4']); rack(3.6, -2, ['#c8517a', '#e9c46a', '#f4f4f4', '#8d5bb5']); rack(-3.9, 1.6, ['#1f4f96', '#457b9d', '#a8c6e0']); rack(3.9, 1.6, BRIGHT);
      for (const x of [-3.9, -2.5, 3.1]) person(x, 4.4, pick(BRIGHT));
      I(1.8, 0.08, 1.1, 0.9, 0.75, -0.2, '#d9c9a8'); for (const [a, b] of [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]]) I(0.07, 0.72, 0.07, 0.9 + a, 0.36, -0.2 + b, '#8a6a44');
      for (let k = 0; k < 4; k++) for (let h = 0; h < 4; h++) I(0.34, 0.055, 0.42, 0.3 + k * 0.4, 0.82 + h * 0.062, -0.2, BRIGHT[(k * 3 + h) % 8]); block(0.9, -0.2, 0.95, 0.6);
      for (const x of [-3.6, -1.6]) { I(1.8, 2.5, 0.08, x, 1.25, -4.3, '#7c1f3a'); for (let k = -0.75; k <= 0.75; k += 0.3) I(0.12, 2.4, 0.06, x + k, 1.25, -4.24, '#98294a'); I(0.06, 2.6, 0.9, x - 0.93, 1.3, -4.75, '#d9d4ca'); } block(-2.6, -4.6, 2.0, 0.4);
      pane(1.3, 2.3, 0.05, 0.9, 1.35, -5.15, '#9fc4d8'); counter(3.5, -3.7, 2.4, '#2f2a28'); register(3.5, -3.7);
      for (const x of [-3, 0, 3]) for (const z of [-2.4, 1.8]) glow(0.9, 0.04, 0.9, x, 3.86, z, '#fff8ea');
    },
    shoes() {
      const shoe = (x, y, z, X) => { const c = pick(['#17181b', '#8a4a2a', '#f4f4f4', '#c4202a', '#1f4f96', '#d9a35b']); I(X ? 0.12 : 0.28, 0.07, X ? 0.28 : 0.12, x, y + 0.05, z, c); I(X ? 0.11 : 0.12, 0.07, X ? 0.12 : 0.11, x - (X ? 0 : 0.07), y + 0.12, z - (X ? 0.07 : 0), c); I(X ? 0.13 : 0.29, 0.025, X ? 0.29 : 0.13, x, y + 0.012, z, '#e8e4da'); };
      shelves(-5.1, -1.5, 6.4, 'z', 4, shoe, '#d9c9a8', 0.4); shelves(5.1, -1.5, 6.4, 'z', 4, shoe, '#d9c9a8', 0.4); shelves(-2.2, -5.0, 3.8, 'x', 4, shoe, '#d9c9a8', 0.4);
      for (const z of [-1.4, 1.2]) { I(2.4, 0.14, 0.7, 0, 0.46, z, '#5a3a2a'); for (const s of [-1.05, 1.05]) I(0.12, 0.4, 0.6, s, 0.2, z, '#2f2a28'); block(0, z, 1.2, 0.35); }
      for (const x of [-3.2, 3.2]) { IC(0.4, 0.4, 0.9, 12, x, 0.45, 3.4, '#f4f2ec'); shoe(x, 0.9, 3.4, false); post(x, 3.4, 0.45); }
      counter(2.6, -4.0, 3, '#4a3b2f'); register(2.6, -4.0); for (const x of [-2.5, 2.5]) for (const z of [-2, 2]) lamp(x, z, '#fff4dc', 3.1);
    },
    electronics() {
      for (let k = 0; k < 4; k++) for (let r = 0; r < 2; r++) { const x = -3.75 + k * 2.5, y = 1.55 + r * 1.35; I(2.15, 1.18, 0.08, x, y, -5.14, '#101216'); sheet(2.03, 1.07, x, y, -5.095, 0, 'tv' + ((k + r * 2 + k * r) % 4), 'screen'); }
      for (const x of [-3, 0, 3]) for (const z of [-1.6, 1.5]) { I(2.0, 0.07, 1.0, x, 0.9, z, '#e9edf0'); for (const s of [-0.85, 0.85]) I(0.1, 0.88, 0.85, x + s, 0.44, z, '#b9bec5'); block(x, z, 1.0, 0.5);
        for (let k = -0.7; k <= 0.7; k += 0.35) { if (z < 0) { I(0.15, 0.015, 0.3, x + k, 0.945, z, '#17181b'); put('screen', toTile(paint(new THREE.PlaneGeometry(0.13, 0.26).rotateX(-PI / 2).translate(x + k, 0.955, z), '#ffffff'), 'phone')); artBox(0.12, 0.06, 0.04, x + k, 0.965, z + 0.3, 'price' + ((rnd() * 4) | 0)); } }
        if (z > 0) for (const k of [-0.5, 0.5]) { I(0.55, 0.025, 0.38, x + k, 0.945, z, '#8a9199'); I(0.55, 0.36, 0.025, x + k, 1.13, z - 0.2, '#2f3338'); sheet(0.51, 0.32, x + k, 1.13, z - 0.185, 0, 'laptop' + ((rnd() * 2) | 0), 'screen'); for (let r = 0; r < 3; r++) I(0.44, 0.006, 0.04, x + k, 0.961, z - 0.07 + r * 0.06, '#2f3338'); } }
      for (const x of [-4.9, 4.9]) for (const z of [-3.4, 3.4]) { I(0.45, 1.5, 0.45, x, 0.75, z, '#17181b'); for (const y of [0.4, 0.95, 1.3]) IC(0.14, 0.14, 0.05, 10, x, y, z + 0.23, '#4a4e55'); post(x, z, 0.32); }
      counter(3.6, 4.0, 2.2, '#0f5fb5'); register(3.6, 4.0); for (const x of [-3, 0, 3]) glow(1.4, 0.04, 0.3, x, 3.86, 0, '#f4fbff');
    },
    books() {
      shelves(-5.1, -0.6, 8.4, 'z', 5, spines, '#6b4630', 0.085); shelves(5.1, -0.6, 8.4, 'z', 5, spines, '#6b4630', 0.085); shelves(0, -5.0, 8.6, 'x', 5, spines, '#6b4630', 0.085);
      shelves(-2.2, -1.2, 3.6, 'z', 3, spines, '#8a5a3a', 0.09); shelves(2.2, -1.2, 3.6, 'z', 3, spines, '#8a5a3a', 0.09);
      table(-2.6, 3.0, '#8a5a3a', 2); for (let k = 0; k < 5; k++) I(0.32, 0.06, 0.24, -2.6 + R(-0.1, 0.1), 0.82 + k * 0.062, 3.0 + R(-0.1, 0.1), pick(BRIGHT));
      I(0.9, 0.42, 0.85, 3.2, 0.21, 3.1, '#2f6a50'); I(0.9, 0.75, 0.22, 3.2, 0.75, 2.78, '#2f6a50'); for (const s of [-0.52, 0.52]) I(0.16, 0.3, 0.85, 3.2 + s, 0.57, 3.1, '#27573f'); block(3.2, 3.1, 0.65, 0.5);
      counter(0, 1.2, 1.9, '#244a39'); register(0, 1.2); for (const [x, z] of [[-2.6, 3], [3.2, 3.2], [0, -2.6]]) lamp(x, z, '#ffdc98');
    },
    market() {
      for (const x of [-2.4, 2.4]) { shelves(x - 0.24, -0.9, 5.6, 'z', 3, goods('box', 8), '#d9dde1'); shelves(x + 0.24, -0.9, 5.6, 'z', 3, bottles(['#d6322c', '#2f8f4a', '#e8a317', '#2160c4']), '#d9dde1', 0.18); }
      for (let k = -4; k <= 4; k += 2) { I(1.9, 2.5, 0.5, k, 1.25, -4.95, '#e9edf0'); glow(1.7, 2.1, 0.02, k, 1.3, -4.68, '#dff4ff'); for (let r = 0; r < 4; r++) for (let j = -0.65; j <= 0.65; j += 0.22) { label(0.075, 0.24, k + j, 0.42 + r * 0.52, -4.62, 'label' + ((rnd() * 8) | 0)); IC(0.07, 0.07, 0.015, 8, k + j, 0.547 + r * 0.52, -4.62, '#c9ced4'); } } block(0, -4.95, 5.1, 0.35);
      for (const [x, col] of [[-4.3, '#d6322c'], [-3.0, '#e8a317'], [-1.7, '#7ab03a']]) { I(1.15, 0.55, 0.9, x, 0.28, 3.9, '#a8713f'); for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) IS(0.11, x - 0.42 + a * 0.21, 0.62 + R(0, 0.03), 3.6 + b * 0.2, col); block(x, 3.9, 0.6, 0.48); }
      counter(3.6, 2.7, 2.6, '#2e8b45'); register(3.0, 2.7); I(0.9, 0.03, 0.5, 4.2, 1.05, 2.7, '#17181b');
      for (const x of [-3, 0, 3]) for (const z of [-2, 1.6]) glow(1.6, 0.04, 0.35, x, 3.86, z, '#f6fff4');
    },
    toys() {
      const toy = (x, y, z) => { const c = pick(BRIGHT), t = rnd(); if (rnd() < 0.42) artBox(0.28, 0.24, 0.24, x, y + 0.12, z, 'toybox' + ((rnd() * 4) | 0)); else if (t < 0.35) IS(0.13, x, y + 0.13, z, c); else if (t < 0.7) { I(0.2, 0.2, 0.2, x, y + 0.1, z, c); I(0.12, 0.12, 0.12, x, y + 0.26, z, pick(BRIGHT)); } else { IS(0.12, x, y + 0.12, z, '#b8804a'); IS(0.085, x, y + 0.29, z, '#b8804a'); for (const s of [-0.065, 0.065]) IS(0.035, x + s, y + 0.37, z, '#b8804a'); } };
      shelves(-5.1, -1, 7, 'z', 4, toy, '#f2c230', 0.38); shelves(5.1, -1, 7, 'z', 4, toy, '#e8603a', 0.38); shelves(0, -5.0, 8.4, 'x', 4, toy, '#4a9fe0', 0.4);
      I(3.2, 0.08, 2.0, 0, 0.62, -0.6, '#7fbf6a'); for (const [a, b] of [[-1.4, -0.85], [1.4, -0.85], [-1.4, 0.85], [1.4, 0.85]]) I(0.1, 0.6, 0.1, a, 0.3, -0.6 + b, '#a8713f');
      put('inner', shade(paint(new THREE.TorusGeometry(0.75, 0.025, 5, 24).rotateX(PI / 2).scale(1.6, 1, 1).translate(0, 0.68, -0.6), '#4a4e55'))); for (let k = 0; k < 4; k++) I(0.2, 0.14, 0.12, -0.4 + k * 0.23, 0.76, 0.15 - 0.6, BRIGHT[k]); block(0, -0.6, 1.65, 1.05);
      for (let k = 0; k < 14; k++) IS(0.17, -3.3 + R(-0.5, 0.5), 0.2 + R(0, 0.35), 2.8 + R(-0.5, 0.5), pick(BRIGHT)); I(1.4, 0.35, 1.4, -3.3, 0.18, 2.8, '#2160c4'); block(-3.3, 2.8, 0.7, 0.7);
      counter(3.3, 2.9, 2.2, '#d6322c'); register(3.3, 2.9); for (const x of [-2.6, 2.6]) for (const z of [-2, 2]) lamp(x, z, '#fff4c8', 3.1);
    },
    flowers() {
      const bucket = (x, y, z) => { IC(0.17, 0.12, 0.34, 8, x, y + 0.17, z, '#8a9199'); const c = pick(['#e63946', '#f2c230', '#f48fb1', '#ffffff', '#8d5bb5', '#ff7a30']); for (let i = 0; i < 6; i++) { const a = R(-0.13, 0.13), b = R(-0.13, 0.13), h = R(0.45, 0.68); I(0.015, h - 0.3, 0.015, x + a, y + 0.3 + (h - 0.3) / 2, z + b, '#3f7a34'); IS(0.065, x + a, y + h, z + b, c); } };
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { const x = s * (5.0 - r * 0.42); I(0.42, 0.12 + r * 0, 6.6, x, 0.75 - r * 0.3, -1, '#a8825c'); for (let z = -4; z <= 2; z += 0.48) bucket(x, 0.81 - r * 0.3, z); }
      block(-4.6, -1, 0.65, 3.35); block(4.6, -1, 0.65, 3.35);
      for (const [x, z] of [[-1.6, -1.8], [1.6, -0.4], [-1.4, 1.6]]) { IC(0.55, 0.65, 0.5, 12, x, 0.25, z, '#c8a070'); for (let k = 0; k < 5; k++) bucket(x + Math.sin(k * 1.26) * 0.32, 0.5, z + Math.cos(k * 1.26) * 0.32); post(x, z, 0.65); }
      for (const x of [-3.4, 0, 3.4]) { plant(x, -4.6, 1.5); } counter(2.4, 3.3, 2, '#c8517a'); register(2.4, 3.3);
      for (const x of [-2.4, 0, 2.4]) { for (let i = 0; i < 12; i++) IS(R(0.1, 0.18), x + R(-0.35, 0.35), 3.3 + R(-0.2, 0.15), R(-1.5, 0), pick(['#3f8a44', '#4f9a3e', '#e8718a'])); I(0.02, 0.5, 0.02, x, 3.65, -0.7, '#4a3020'); }
    },
    jewelry() {
      const jcase = (x, z, w, d) => { I(w, 0.82, d, x, 0.41, z, '#23262f'); I(w - 0.1, 0.04, d - 0.1, x, 0.85, z, '#5a1f38'); glass(w, 0.3, d, x, 1.02, z); I(w + 0.04, 0.03, 0.03, x, 1.18, z + d / 2, '#c9a35b'); I(w + 0.04, 0.03, 0.03, x, 1.18, z - d / 2, '#c9a35b');
        for (let a = -w / 2 + 0.2; a < w / 2 - 0.1; a += 0.24) for (let b = -d / 2 + 0.2; b < d / 2 - 0.1; b += 0.28) { if (rnd() < 0.6) put('glow', paint(new THREE.TorusGeometry(0.05, 0.012, 4, 10).rotateX(PI / 2).translate(x + a, 0.885, z + b), '#ffd45a')); else put('glow', paint(new THREE.OctahedronGeometry(0.04).translate(x + a, 0.91, z + b), pick(['#bfeaff', '#ff6a8a', '#7affc0']))); } block(x, z, w / 2, d / 2); };
      jcase(-3.6, -1, 1.2, 4.6); jcase(3.6, -1, 1.2, 4.6); jcase(0, -2.6, 3.4, 0.9); jcase(0, 1.0, 2.2, 1.0);
      for (const x of [-3, 0, 3]) { I(1.5, 1.9, 0.12, x, 2.0, -5.1, '#12141a'); glow(1.3, 0.05, 0.03, x, 2.9, -5.02, '#fff2c0'); for (let k = 0; k < 3; k++) { put('inner', shade(paint(new THREE.ConeGeometry(0.16, 0.4, 8).translate(x - 0.42 + k * 0.42, 1.7, -5.0), '#2a2d38'))); put('glow', paint(new THREE.TorusGeometry(0.09, 0.012, 4, 14).translate(x - 0.42 + k * 0.42, 1.72, -4.9), '#ffd45a')); } }
      plant(-5, 4.5); plant(5, 4.5); for (const x of [-3.6, 0, 3.6]) for (const z of [-1.8, 1]) lamp(x, z, '#ffffff', 3.2);
    },
    barber() {
      for (let k = 0; k < 3; k++) { const z = -3.4 + k * 2.7;
        I(0.55, 0.85, 1.5, -5.05, 0.42, z, '#e9e4d6'); pane(0.05, 1.5, 1.35, -5.17, 1.95, z, '#9fc4d8'); I(0.07, 1.62, 0.07, -5.14, 1.95, z - 0.72, '#8a6a44'); I(0.07, 1.62, 0.07, -5.14, 1.95, z + 0.72, '#8a6a44'); for (let j = 0; j < 4; j++) IC(0.04, 0.04, 0.22, 7, -4.95, 0.96, z - 0.45 + j * 0.3, pick(BRIGHT));
        IC(0.34, 0.4, 0.1, 14, -3.7, 0.05, z, '#8a9199'); IC(0.1, 0.1, 0.45, 10, -3.7, 0.3, z, '#b9bec5'); I(0.6, 0.16, 0.62, -3.7, 0.58, z, '#8f1d18'); I(0.16, 0.8, 0.6, -3.38, 1.02, z, '#8f1d18'); I(0.15, 0.24, 0.32, -3.36, 1.55, z, '#8f1d18'); for (const s of [-0.34, 0.34]) I(0.5, 0.09, 0.1, -3.72, 0.82, z + s, '#17181b'); post(-3.7, z, 0.42); glow(0.12, 0.05, 1.3, -5.05, 2.85, z, '#fff6d8'); }
      block(-5.05, -0.7, 0.3, 3.5);
      for (let z = -1; z <= 2.6; z += 0.9) { I(0.6, 0.45, 0.82, 4.7, 0.23, z, '#2f3a4a'); I(0.16, 0.55, 0.82, 5.05, 0.72, z, '#2f3a4a'); } block(4.75, 0.8, 0.4, 2.2); I(0.9, 0.05, 0.9, 3.4, 0.45, 0.8, '#a8713f'); I(0.1, 0.42, 0.1, 3.4, 0.21, 0.8, '#5a4a3a'); for (let k = 0; k < 3; k++) I(0.3, 0.02, 0.4, 3.3 + k * 0.1, 0.49 + k * 0.021, 0.8, BRIGHT[k]); post(3.4, 0.8, 0.5);
      counter(2.8, -3.9, 2.4, '#1f3a6b'); register(2.8, -3.9); shelves(2.8, -5.0, 3.2, 'x', 4, bottles(['#2f8f9d', '#c9a35b', '#17181b']), '#d9d4c6', 0.24); plant(5, 4.6);
      IC(0.12, 0.12, 0.9, 10, 5.35, 2.0, 4.9, '#f4f4f4'); for (let k = 0; k < 4; k++) IC(0.123, 0.123, 0.07, 10, 5.35, 1.66 + k * 0.23, 4.9, k % 2 ? '#c4202a' : '#2160c4');
    },
    pizza() {
      IG(paint(new THREE.SphereGeometry(1.45, 16, 8, 0, PI * 2, 0, PI / 2).translate(-3.1, 1.0, -4.1), '#a8483a')); I(3.0, 1.0, 1.9, -3.1, 0.5, -4.2, '#7a6a5a'); glow(1.05, 0.55, 0.08, -3.1, 1.35, -2.68, '#ff7a1a'); I(1.35, 0.18, 0.16, -3.1, 1.72, -2.72, '#4a3a30'); I(0.5, 1.6, 0.5, -3.1, 2.9, -4.4, '#8a4a3a'); block(-3.1, -4.1, 1.5, 1.4);
      for (let k = 0; k < 5; k++) IG(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6).rotateX(PI / 2).translate(-4.85, 0.14 + (k % 3) * 0.19, -2.2 + (k % 2) * 0.15), '#7a5030'));
      counter(1.9, -2.7, 5.2, '#2f5a30', '#e8e2d6'); register(3.9, -2.7);
      for (const x of [0.1, 1.3, 2.5]) { IC(0.42, 0.42, 0.03, 18, x, 1.05, -2.7, '#d9a35b'); IC(0.36, 0.36, 0.02, 18, x, 1.075, -2.7, '#c4402a'); for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 0.08 + (k % 3) * 0.1; IC(0.05, 0.05, 0.02, 8, x + Math.cos(a) * r, 1.09, -2.7 + Math.sin(a) * r, k % 3 ? '#f2e2a0' : '#8f1d18'); } }
      shelves(2.4, -5.0, 5, 'x', 4, bottles(['#2f5a30', '#5a1f28', '#c4402a']), '#8a5a3a', 0.26);
      for (const x of [-3.4, 3.4]) for (const z of [0.5, 3.4]) { table(x, z, '#e8e2d6', 4); lamp(x, z); }
      for (const s of [-1, 1]) picture(s, 2.2, 2);
    },
    arcade() {
      const cab = (x, z, face) => { const c = pick(['#c4202a', '#2160c4', '#e8a317', '#8d5bb5', '#16a085']), dz = face; I(0.8, 1.9, 0.7, x, 0.95, z, c); I(0.7, 0.62, 0.05, x, 1.35, z + dz * 0.36, '#101216'); sheet(0.6, 0.52, x, 1.35, z + dz * 0.392, dz > 0 ? 0 : PI, 'game' + ((rnd() * 4) | 0), 'screen'); I(0.72, 0.08, 0.28, x, 0.95, z + dz * 0.45, '#17181b'); IS(0.045, x - 0.18, 1.05, z + dz * 0.48, '#ff3030'); IS(0.035, x + 0.12, 1.01, z + dz * 0.48, '#ffd23f'); glow(0.74, 0.18, 0.03, x, 1.82, z + dz * 0.36, '#fff06a'); block(x, z, 0.42, 0.4); };
      for (let x = -4.4; x <= 4.4; x += 1.1) cab(x, -4.75, 1);
      for (const s of [-1, 1]) for (let z = -2.8; z <= 0.2; z += 1.1) { const c = pick(['#c4202a', '#2160c4', '#e8a317']); I(0.7, 1.9, 0.8, s * 5.0, 0.95, z, c); sheet(0.6, 0.5, s * 4.64, 1.35, z, -s * PI / 2, 'game' + ((rnd() * 4) | 0), 'screen'); I(0.28, 0.08, 0.72, s * 4.55, 0.95, z, '#17181b'); block(s * 5.0, z, 0.4, 0.45); }
      I(1.7, 0.2, 2.9, 0, 0.82, 0.6, '#2160c4'); glow(1.5, 0.01, 2.7, 0, 0.926, 0.6, '#dff4ff'); for (const [a, b] of [[-0.7, -1.2], [0.7, -1.2], [-0.7, 1.2], [0.7, 1.2]]) I(0.16, 0.72, 0.16, a, 0.36, 0.6 + b, '#17181b'); IC(0.14, 0.14, 0.09, 12, 0.2, 0.97, -0.2, '#ff3030'); IC(0.14, 0.14, 0.09, 12, -0.3, 0.97, 1.5, '#2160c4'); IC(0.07, 0.07, 0.02, 10, 0, 0.94, 0.7, '#17181b'); block(0, 0.6, 0.9, 1.5);
      for (const y of [3.3]) { glow(10.8, 0.07, 0.04, 0, y, -5.14, '#ff2bd6'); for (const s of [-1, 1]) glow(0.04, 0.07, 10.4, s * 5.44, y, 0, '#00e5ff'); }
      counter(3.5, 3.5, 2.2, '#4b1f8f'); register(3.5, 3.5);
    },
    pharmacy() {
      shelves(-5.1, -0.8, 7.4, 'z', 4, goods('med', 6, 0.17, 0.3), '#e9edf0', 0.24); shelves(5.1, -0.8, 7.4, 'z', 4, bottles(['#ffffff', '#7ac0a0', '#4a9fe0', '#e8a317']), '#e9edf0', 0.22); shelves(0, -5.0, 8.6, 'x', 5, goods('med', 6, 0.17, 0.3), '#e9edf0', 0.24);
      counter(0, -3.1, 5, '#1c8f57', '#f4f6f4'); register(-1.4, -3.1); register(1.4, -3.1);
      for (const x of [-2.1, 2.1]) shelves(x, 0.6, 3, 'z', 2, goods('med', 6, 0.17, 0.3), '#d9dde1', 0.22);
      glow(0.9, 0.28, 0.04, 0, 3.4, -4.7, '#2fe070'); glow(0.28, 0.9, 0.045, 0, 3.4, -4.7, '#2fe070');
      for (const x of [-3, 0, 3]) for (const z of [-2, 2]) glow(1.1, 0.04, 1.1, x, 3.86, z, '#ffffff');
    },
    sports() {
      I(4.4, 0.08, 0.1, -2.6, 2.4, -5.1, '#8a9199'); for (let k = 0; k < 5; k++) { const c = pick(BRIGHT), x = -4.4 + k * 0.9; I(0.52, 0.7, 0.07, x, 2.0, -5.05, c); I(0.8, 0.2, 0.065, x, 2.22, -5.05, c); I(0.2, 0.2, 0.01, x, 2.0, -5.0, '#ffffff'); }
      for (let r = 0; r < 3; r++) { I(4, 0.05, 0.4, 2.7, 0.5 + r * 0.55, -4.95, '#8a9199'); for (let k = 0; k < 7; k++) IS(0.17, 0.95 + k * 0.58, 0.7 + r * 0.55, -4.95, pick(['#e8601a', '#f4f4f4', '#d6e02a', '#17181b'])); } block(2.7, -4.95, 2.05, 0.25);
      for (const z of [-2, 1]) { const x = -4.2, c = pick(['#c4202a', '#2160c4', '#e8a317']); for (const s of [-0.55, 0.55]) { IG(paint(new THREE.TorusGeometry(0.34, 0.035, 6, 20).rotateY(PI / 2).translate(x, 0.38, z + s), '#17181b')); IG(paint(new THREE.TorusGeometry(0.24, 0.01, 4, 16).rotateY(PI / 2).translate(x, 0.38, z + s), '#b9bec5')); }
        for (const [len, tilt, y, dz] of [[1.1, 0, 0.72, 0], [0.75, 0.7, 0.55, -0.22], [0.75, -0.7, 0.55, 0.22]]) IG(paint(new THREE.BoxGeometry(0.05, 0.05, len).rotateX(tilt).translate(x, y, z + dz), c)); I(0.09, 0.05, 0.24, x, 0.88, z - 0.4, '#17181b'); I(0.45, 0.04, 0.05, x, 0.95, z + 0.5, '#4a4e55'); I(0.05, 0.4, 0.05, x, 0.75, z + 0.52, c); block(x, z, 0.3, 0.95); }
      rack(3.8, -1.2, ['#14323f', '#e8601a', '#9dff4d', '#457b9d']); for (let k = 0; k < 3; k++) { IG(paint(new THREE.BoxGeometry(0.16, 1.7, 0.04).rotateZ(-0.12).translate(5.15, 0.88, 2.0 + k * 0.35), pick(BRIGHT))); } block(5.15, 2.35, 0.2, 0.55);
      person(1.6, 4.3, '#e8601a'); person(3.0, 4.3, '#2160c4'); put('inner', shade(paint(new THREE.ConeGeometry(0.9, 1.0, 4).rotateY(PI / 4).translate(0.2, 0.5, -1.2), '#2f7d55'))); I(0.35, 0.55, 0.02, 0.2, 0.28, -0.56, '#14323f'); post(0.2, -1.2, 0.8);
      counter(2.8, 1.8, 2.2, '#14323f'); register(2.8, 1.8); for (const x of [-3, 0, 3]) glow(1.2, 0.04, 0.4, x, 3.86, 0, '#f6fbff');
    },
    music() {
      for (let k = 0; k < 7; k++) { const x = -4.2 + k * 1.4, c = pick(['#c4202a', '#d9a35b', '#17181b', '#2160c4', '#f4f4f4']); IG(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 14).rotateX(PI / 2).translate(x, 1.7, -5.08), c)); IG(paint(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14).rotateX(PI / 2).translate(x, 2.05, -5.08), c)); I(0.07, 0.75, 0.04, x, 2.55, -5.08, '#6b4630'); I(0.13, 0.18, 0.05, x, 2.97, -5.08, '#2f2018'); IG(paint(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10).rotateX(PI / 2).translate(x, 1.78, -5.02), '#101216')); }
      for (const x of [-3.4, -1.2]) for (const z of [-1.4, 1.0]) { I(1.6, 0.72, 0.8, x, 0.36, z, '#4a3020'); for (let k = -0.7; k <= 0.7; k += 0.09) artBox(0.025, 0.4, 0.4, x + k, 0.9 + R(-0.02, 0.02), z, 'record' + ((rnd() * 6) | 0)); block(x, z, 0.8, 0.4); }
      I(2.8, 0.14, 2.4, 3.2, 0.07, -3.0, '#7c1f3a'); IG(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.55, 16).rotateX(PI / 2).translate(3.2, 0.66, -2.8), '#e8e4da')); for (const [a, b, r] of [[-0.75, -3.1, 0.24], [0.75, -3.1, 0.28], [-0.35, -3.45, 0.2], [0.35, -3.45, 0.2]]) { IC(r, r, 0.28, 12, 3.2 + a, 0.8, b, '#c4202a'); IC(r, r, 0.02, 12, 3.2 + a, 0.95, b, '#f4f4f4'); I(0.03, 0.55, 0.03, 3.2 + a, 0.4, b, '#b9bec5'); }
      for (const a of [-1.0, 1.0]) { I(0.03, 1.2, 0.03, 3.2 + a, 0.6, -2.6, '#b9bec5'); IC(0.32, 0.32, 0.015, 14, 3.2 + a, 1.22, -2.6, '#d9a31a'); } block(3.2, -3.0, 1.3, 1.1);
      counter(3.4, 2.6, 2.4, '#2a1d33'); register(3.4, 2.6); IC(0.2, 0.2, 0.03, 18, 2.6, 1.06, 2.6, '#101216'); IC(0.06, 0.06, 0.035, 10, 2.6, 1.065, 2.6, '#c4202a');
      for (const x of [-2.4, 2.4]) for (const z of [-2, 2]) lamp(x, z, '#ff9ae0', 3.1); for (const s of [-1, 1]) for (const z of [-1, 2.4]) picture(s, 2.3, z, 0.8, 0.8);
    },
  };

  // ---------------------------------------------------------------- people: shop staff and customers (they stand or sit, they don't move)
  const SKIN = ['#e8b894', '#c98f68', '#8d5a3c', '#f2c9a8', '#a8714a'], HAIR = ['#2a1c14', '#5a3a22', '#17181b', '#c8a060', '#a8a29a', '#7a3a22', '#3a2418'];
  // light from above and a little from the front, smooth over round shapes (the box shading would band a face)
  const soften = g => { const n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < n.count; i++) { const k = 0.8 + 0.2 * n.getY(i) + 0.07 * Math.abs(n.getZ(i)) - 0.05 * Math.abs(n.getX(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; };
  const human = (x, z, face, o = {}) => {
    const { shirt = pick(BRIGHT), pants = pick(['#23304a', '#2f3338', '#5a4a3a', '#4a5568']), apron, seat, hat, k = 1 } = o, woman = o.long ?? rnd() < 0.45, sitting = seat !== undefined;
    const style = woman ? pick(['long', 'long', 'bun', 'tail']) : rnd() < 0.1 ? 'bald' : 'short';
    const parts = personParts(paint, { skin: pick(SKIN), hair: pick(HAIR), shirt, pants, apron, hat, style, sleeves: rnd() < 0.5 ? 'short' : 'long', skirt: woman && !sitting && !o.reach && rnd() < 0.3, shoe: pick(['#2a2724', '#5a3a2a', '#e8e6e0', '#33405a']) });
    // nobody stands quite the same way
    const turn = R(-0.35, 0.35), phone = !sitting && !o.reach && rnd() < 0.25;
    const pose = sitting ? { hipY: seat + 0.08, thigh: [1.5, 1.46], knee: [1.5, 1.4], arm: [R(0.3, 0.5), R(0.3, 0.5)], elbow: [R(1.0, 1.3), R(1.0, 1.3)], headTurn: turn, spread: 0.07 }
      : o.reach ? { arm: [0.34, 0.3], elbow: [1.1, 1.2], headTurn: turn * 0.5, thigh: [0.02, -0.03] }
        : phone ? { arm: [0.35, 0.04], elbow: [1.5, 0.12], headTurn: turn * 0.3, thigh: [0.05, -0.06] }
          : { arm: [R(-0.08, 0.1), R(-0.08, 0.1)], elbow: [R(0.08, 0.3), R(0.08, 0.3)], headTurn: turn, thigh: [R(0, 0.09), R(-0.08, 0)], knee: [R(0.02, 0.12), 0.02] };
    const list = posedPerson(parts, { hipY: HIP, ...pose });
    if (phone) list.push(paint(new THREE.BoxGeometry(0.07, 0.13, 0.014).rotateX(-0.6).translate(-0.18, 1.3, 0.38), '#17181b'));
    const wide = k * (woman ? 0.94 : R(1, 1.08)), tall = k * (woman ? R(0.94, 0.99) : R(0.98, 1.04));
    for (const g of list) put('inner', soften(g.scale(wide, sitting ? k : tall, wide).rotateY(face).translate(x, 0, z)));
    post(x, z, 0.26 * k);                                              // you walk round people, sitting or standing
  };
  const staff = (x, z, face, shirt, o = {}) => human(x, z, face, { shirt, pants: '#23262b', reach: true, ...o });
  const guest = (x, z, face, seat = 0.49) => human(x, z, face, { seat });
  const clock = (x, y = 3.2) => sheet(0.5, 0.5, x, y, -5.19, 0, 'clock');
  const board = (name, x, y, z, w = 1.5) => { I(w + 0.06, w / 4 + 0.06, 0.04, x, y, z, '#23262b'); sheet(w, w / 4, x, y, z + 0.025, 0, name); sheet(w, w / 4, x, y, z - 0.025, PI, name); };
  const sign = (name, x, y, z, w) => { board(name, x, y, z, w); for (const e of [-0.4, 0.4]) I(0.012, 3.9 - y - w / 8, 0.012, x + e * w, (3.9 + y + w / 8) / 2, z, '#4a4e55'); };   // hanging from the ceiling
  const tag = (x, y, z) => { sheet(0.2, 0.1, x, y, z, 0, 'price' + ((rnd() * 4) | 0)); I(0.012, 0.09, 0.012, x, y - 0.09, z - 0.005, '#4a4e55'); };
  const bin = (x, z) => { IC(0.18, 0.15, 0.55, 10, x, 0.275, z, '#6a7078'); IC(0.19, 0.19, 0.04, 10, x, 0.57, z, '#3a3e44'); post(x, z, 0.2); };
  const cup = (x, y, z, col = '#f4f1ea') => { IC(0.045, 0.035, 0.09, 8, x, y + 0.045, z, col); IC(0.04, 0.04, 0.008, 8, x, y + 0.092, z, '#5a3520'); };

  const EXTRAS = {
    bank() { clock(-0.4, 3.25); hang('b', -3.4, 2.9, 1.4, 0.93, 'paint2', '#c9a35b'); for (const z of [-2.6, 4.2]) hang(1, z, 2.3, 1.1, 0.73, 'paint' + (z < 0 ? 0 : 1), '#c9a35b'); staff(4.7, -3.9, -PI / 4, '#17181c'); plant(-4.9, -4.4, 1.3); plant(5, 4.6); plant(-5, 4.6); bin(-4.9, -0.4); for (const x of [-3, 0, 3]) for (const z of [-1.4, 1.8]) glow(1.1, 0.04, 1.1, x, 3.86, z, '#fff8ea'); },
    trattoria() { hang('b', 0.55, 2.85, 1.9, 1.22, 'menu_trattoria', '#7a5434'); hang('b', 4.75, 2.6, 1.0, 0.67, 'paint1', '#c9a35b'); hang('b', -4.2, 3.2, 1.0, 0.67, 'paint0', '#c9a35b'); clock(-2.4, 3.25);
      staff(-2.9, -4.3, 0, '#f4f4f0', { apron: '#17181b' }); staff(2.1, -3.9, 0.3, '#f4f4f0', { hat: '#ffffff', apron: '#f4f4f0' }); staff(0.9, -0.2, -PI / 2, '#23262b', { apron: '#7c1f1a' });
      guest(-2.58, -1.4, -PI / 2); guest(-4.22, -1.4, PI / 2); guest(4.22, 1.1, -PI / 2); guest(2.58, 3.6, PI / 2);
      for (const x of [-3.4, 3.4]) { IC(0.15, 0.12, 0.07, 10, x + 0.2, 0.82, 1.1, '#a8713f'); for (let k = 0; k < 3; k++) IS(0.065, x + 0.16 + k * 0.05, 0.87, 1.06 + k * 0.04, '#d9a35b'); }
      for (let k = 0; k < 7; k++) IG(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).rotateX(PI / 2).translate(-0.4 + (k % 4) * 0.12, 1.1 + ((k / 4) | 0) * 0.1, -3.6), '#2f4a30')); plant(5, 4.6); },
    fashion() { sign('s_fitting', -2.6, 3.15, -3.9, 1.8); hang('b', 2.5, 2.75, 0.85, 1.2, 'post_fashion'); hang('b', 4.3, 2.75, 0.85, 1.2, 'post_fashion'); for (const z of [-3.2, 0, 3.2]) { hang(-1, z, 2.6, 0.9, 1.28, 'post_fashion'); hang(1, z, 2.6, 0.9, 1.28, z ? 'paint2' : 'post_fashion'); }
      staff(3.6, -4.45, 0, '#17181c', { long: true }); human(-2.7, -0.4, -PI / 2, { long: true }); sheet(0.6, 0.15, 3.5, 0.75, -3.33, 0, 's_pay'); tag(0.2, 1.2, -0.2); tag(1.6, 1.2, -0.2);
      for (const [x, z] of [[2.4, 2.2], [-1.2, 3.0]]) { IC(0.02, 0.02, 1.2, 6, x, 0.6, z, '#b9bec5'); IG(paint(new THREE.LatheGeometry([[0.001, 0], [0.15, 0.02], [0.17, 0.14], [0.115, 0.3], [0.17, 0.46], [0.19, 0.56], [0.15, 0.64], [0.05, 0.69], [0.001, 0.7]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1, 1, 0.72).translate(x, 1.02, z), pick(BRIGHT))); IS(0.05, x, 1.78, z, '#c9a35b'); IC(0.25, 0.25, 0.02, 12, x, 0.012, z, '#8a8f96'); post(x, z, 0.28); } },
    cafe() { hang('b', -1.35, 2.8, 0.75, 1.06, 'post_coffee'); clock(-4.9, 3.5); for (const z of [-3.2, 3.8]) hang(-1, z, 2.3, 0.8, 1.13, 'post_coffee');
      staff(2.2, -3.85, 0, '#f4f4f0', { apron: '#4a3020' }); human(0.7, -2.15, PI, {}); guest(-3.6, -1.38, PI); guest(-2.58, 0.6, -PI / 2); guest(2.58, 3.3, PI / 2);
      for (const [x, z] of [[-3.6, -2.2], [-3.4, 0.6], [-3.6, 3.4], [3.5, 0.3], [3.4, 3.3]]) { cup(x + 0.05, 0.785, z + 0.3); cup(x - 0.3, 0.785, z - 0.05, '#c8517a'); }
      for (let k = 0; k < 5; k++) for (let r = 0; r < 2; r++) cup(4.1 + k * 0.12, 1.035 + r * 0.1, -3.3); artBox(0.16, 0.22, 0.12, 0.9, 1.15, -3.2, 'box7'); artBox(0.16, 0.22, 0.12, 1.12, 1.15, -3.2, 'box7'); for (let k = 0; k < 4; k++) flat(0.2, 0.27, -0.9 + k * 0.5, 1.04, -2.86, 'mag' + k, R(-0.2, 0.2)); },
    books() { sign('s_new', 0, 3.35, -3.9, 2.0); hang('b', -3.4, 3.35, 0.7, 0.9, 'post_books'); hang('b', 3.4, 3.35, 0.7, 0.9, 'post_books'); for (const z of [-3, 0.5]) { hang(-1, z, 3.3, 0.7, 0.9, 'post_books'); hang(1, z, 3.3, 0.7, 0.9, 'paint' + (z < 0 ? 0 : 3)); }
      staff(0, 0.45, 0, '#244a39'); human(-3.9, -1.6, -PI / 2, {}); guest(3.2, 3.0, 0, 0.42); flat(0.34, 0.24, 3.2, 0.62, 3.35, 'mag0');
      I(1.3, 0.06, 0.45, -3.9, 0.5, 4.5, '#8a5a3a'); I(1.3, 0.9, 0.06, -3.9, 0.95, 4.75, '#8a5a3a'); I(1.3, 0.5, 0.45, -3.9, 0.25, 4.5, '#6b4630'); for (let k = 0; k < 4; k++) { sheet(0.28, 0.38, -4.35 + k * 0.3, 0.73, 4.4, PI, 'mag' + k); sheet(0.28, 0.38, -4.35 + k * 0.3, 1.17, 4.68, PI, 'mag' + ((k + 2) % 4)); } block(-3.9, 4.55, 0.68, 0.28);
      for (const x of [-0.55, 0.55]) for (let k = 0; k < 6; k++) artBox(0.24, 0.05, 0.32, x, 1.065 + k * 0.052, 1.2, 'spine' + k); },
    sushi() { for (const s of [-1, 1]) hang(s, -1.6, 2.45, 1.7, 1.1, 'menu_sushi', '#4a3020'); hang(-1, 2.7, 2.4, 1.1, 0.73, 'paint2', '#4a3020'); hang(1, 2.7, 2.4, 1.1, 0.73, 'paint3', '#4a3020'); clock(4.8, 3.4);
      staff(-1.8, -2.55, 0, '#f4f4f0', { hat: '#ffffff', apron: '#233f73' }); staff(2.0, -2.55, 0, '#f4f4f0', { hat: '#ffffff' }); for (const x of [-2.4, 1.2, 3.6]) guest(x, -0.6, PI, 0.74); guest(-2.48, 1.6, -PI / 2); guest(4.12, 3.8, -PI / 2);
      glass(8.2, 0.34, 0.42, 0, 1.2, -1.85); for (let k = -3.6; k <= 3.6; k += 0.42) { I(0.3, 0.06, 0.16, k, 1.07, -1.85, pick(['#e8603a', '#d93a4a', '#f2a65a', '#f4d8c8'])); I(0.3, 0.012, 0.04, k, 1.106, -1.85, '#fff2ea'); } },
    electronics() { for (const z of [-1.7, 1.7]) { hang(-1, z, 2.75, 0.95, 1.35, 'post_tech'); hang(1, z, 2.75, 0.95, 1.35, 'post_tech'); } sign('s_pay', 3.6, 3.0, 4.0, 1.2);
      staff(3.6, 3.3, 0, '#0f5fb5'); human(-1.7, -3.3, PI, {}); human(1.4, 0.2, 0, {}); for (const x of [-3, 0, 3]) for (const z of [-1.6, 1.5]) { tag(x - 0.95, 1.1, z + 0.35); artBox(0.42, 0.3, 0.3, x + 0.4, 0.15, z, 'techbox'); } bin(-5, 4.7); },
    market() { sign('s_drinks', -2.4, 3.1, 0.2, 1.7); sign('s_snacks', 2.4, 3.1, 0.2, 1.7); board('s_dairy', 0, 3.1, -5.19, 2.2); sign('s_pay', 3.6, 3.0, 2.7, 1.1); clock(-4.2, 3.3);
      staff(3.9, 1.95, 0, '#2e8b45', { apron: '#1f5a30' }); human(0.2, -2.6, PI / 2, {}); human(-0.4, 1.2, -PI / 2, {}); for (const x of [-4.3, -3.0, -1.7]) tag(x, 0.95, 4.35);
      for (let k = 0; k < 6; k++) for (let r = 0; r < 3 - (k % 2); r++) label(0.09, 0.15, 5.0, 0.08 + r * 0.155, -1.9 + k * 0.2, 'label' + ((k + r) % 8));
      for (let k = 0; k < 4; k++) for (let r = 0; r < 4 - (k % 3); r++) artBox(0.4, 0.26, 0.4, -4.95, 0.13 + r * 0.265, -3.2 + k * 0.45, 'box' + ((k * 3 + r) % 8)); block(-4.95, -2.5, 0.25, 0.9); block(5.0, -1.4, 0.15, 0.65);
      for (let k = 0; k < 3; k++) { I(0.5, 0.26, 0.35, 5.0, 0.14 + k * 0.1, 4.3, '#d6322c'); I(0.44, 0.02, 0.29, 5.0, 0.28 + k * 0.1, 4.3, '#5a1210'); } block(5.0, 4.3, 0.3, 0.22); },
    toys() { for (const [k, z] of [[-1, -2.4], [-1, 0.8], [1, -2.4], [1, 0.8]]) hang(k, z, 3.0, 0.85, 1.2, 'post_toys'); sign('s_prize', 3.3, 3.1, 2.9, 1.3); clock(0, 3.3);
      staff(3.3, 2.2, 0, '#d6322c'); human(0.1, 0.9, PI, { k: 0.68 }); human(-1.9, -0.6, PI / 2, { k: 0.74 }); human(-1.6, 1.4, 2.4, {});
      for (let k = 0; k < 5; k++) for (let r = 0; r < 3 - (k % 2); r++) artBox(0.42, 0.34, 0.3, 4.6, 0.17 + r * 0.345, 4.5 - k * 0.34, 'toybox' + ((k + r) % 4)); block(4.6, 3.85, 0.25, 0.85);
      for (const [x, y, c] of [[-4.6, 3.0, '#d6322c'], [-4.2, 3.3, '#2160c4'], [-3.8, 2.9, '#e8a317']]) { IS(0.22, x, y, 4.4, c); I(0.008, y - 0.9, 0.008, x, (y + 0.9) / 2, 4.4, '#d9d9d9'); } IC(0.1, 0.1, 0.9, 8, -4.2, 0.45, 4.4, '#8a9199'); post(-4.2, 4.4, 0.2); },
    burger() { clock(-4.9, 3.5); for (const s of [-1, 1]) { hang(s, 1.3, 2.5, 1.5, 0.75, 'menu_burger' + (s + 1)); hang(s, -2.4, 2.4, 1.0, 0.67, 'paint' + (s + 1)); }
      for (const x of [-2.2, 0.2, 2.4]) staff(x, -3.75, 0, '#d8461f', { hat: '#d8461f', apron: '#2b130a' }); human(-1.8, -1.2, PI, {}); human(1.9, -1.2, PI + 0.3, {});
      for (const s of [-1, 1]) for (const z of [-0.3, 2.9]) { if (z * s > 0) { guest(s * 3.9, z - 0.82, 0, 0.47); guest(s * 4.6, z + 0.82, PI, 0.47); } I(0.5, 0.025, 0.34, s * 4.3, 0.805, z + 0.18, '#7c5a3a'); IS(0.09, s * 4.2, 0.88, z + 0.18, '#d9a35b'); I(0.09, 0.14, 0.05, s * 4.45, 0.89, z + 0.18, '#d6322c'); for (let k = 0; k < 4; k++) I(0.012, 0.08, 0.012, s * 4.42 + k * 0.02, 0.99, z + 0.18, '#f2c230'); }
      for (let k = 0; k < 3; k++) { I(0.5, 0.62, 0.5, -2.4 + k * 0.62, 1.22, -4.75, '#8a9199'); glow(0.12, 0.08, 0.02, -2.4 + k * 0.62, 1.38, -4.49, ['#ff3030', '#35c46a', '#ffd23f'][k]); } bin(5.0, 4.7); bin(-5.0, 4.7); },
    jewelry() { for (const s of [-1, 1]) for (const z of [-3.4, 0, 3.0]) hang(s, z, 2.45, 0.85, 1.2, 'post_gems', '#c9a35b'); clock(0, 3.45);
      staff(0, -3.75, 0, '#17181c', { long: true }); staff(-4.75, 0.2, PI / 2, '#17181c'); human(-2.4, -1.2, -PI / 2, { long: true, shirt: '#7c1f3a' }); human(1.9, 2.0, PI + 0.6, { shirt: '#23304a' });
      I(5.2, 0.02, 7.0, 0, 0.012, -0.6, '#3a1830'); I(4.9, 0.025, 6.7, 0, 0.013, -0.6, '#55203c'); for (const x of [-3.6, 3.6]) for (const z of [-2.6, -1, 0.6]) tag(x + (x < 0 ? 0.3 : -0.3), 1.27, z); },
    bakery() { hang('b', 0, 3.15, 2.1, 1.35, 'menu_bakery', '#7a5434'); clock(3.4, 3.25); hang(1, -2.4, 2.4, 1.1, 0.73, 'paint1', '#7a5434'); hang(1, 0.4, 2.4, 0.8, 1.13, 'post_coffee', '#7a5434'); hang(-1, 2.8, 2.4, 1.1, 0.73, 'paint0', '#7a5434');
      staff(1.6, -3.4, 0, '#f4f4f0', { hat: '#ffffff', apron: '#c87a3a' }); staff(-2.4, -3.9, 0.5, '#f4f4f0', { apron: '#c87a3a' }); human(1.2, -1.65, PI, {}); human(2.4, -0.4, PI - 0.4, { long: true }); guest(3.4, 2.62, PI);
      for (const x of [-4.2, -2.7, -1.2, 1.2, 2.7, 4.2]) tag(x, 0.77, -4.74);
      I(1.0, 0.07, 1.8, 2.4, 0.74, 3.9, '#a8713f'); for (const z of [-0.75, 0.75]) I(0.9, 0.72, 0.07, 2.4, 0.36, 3.9 + z, '#8a5a3a'); for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) IG(paint(new THREE.SphereGeometry(0.11, 8, 6).scale(1.2, 0.8, 1).translate(2.1 + a * 0.3, 0.86, 3.2 + b * 0.35), pick(['#c88a3a', '#a8662a', '#dba85a']))); block(2.4, 3.9, 0.55, 0.95); },
    icecream() { for (const s of [-1, 1]) hang(s, 1.8, 2.55, 1.8, 1.16, 'menu_ice', '#f2a9c0'); hang(1, -2.8, 2.5, 1.0, 0.67, 'paint3', '#f2a9c0'); clock(-4.9, 3.4);
      staff(-1.2, -3.1, 0, '#f4f4f0', { hat: '#f2a9c0', apron: '#f2a9c0' }); staff(1.6, -3.1, 0, '#f4f4f0', { hat: '#f2a9c0' }); human(-1.2, -1.45, PI, { k: 0.7 }); human(-0.4, -1.4, PI, { long: true }); guest(-4.05, 0.4, PI / 2, 0.5); guest(-2.75, 0.4, -PI / 2, 0.5); guest(2.75, 3.2, PI / 2, 0.5);
      for (let k = 0; k < 8; k++) tag(-2.9 + k * 0.6, 1.58, -2.1); for (let k = 0; k < 6; k++) { put('inner', shade(paint(new THREE.ConeGeometry(0.06, 0.18, 8).rotateX(PI).translate(2.0 + k * 0.15, 1.13, -2.2), '#d9a35b'))); } bin(5.0, 4.7); },
    barber() { hang('b', -1.0, 2.7, 1.8, 1.16, 'menu_barber', '#7a5434'); clock(-3.6, 3.3); for (const z of [-3.2, 0, 3.2]) hang(1, z, 2.35, 0.85, 1.2, 'post_hair'); sign('s_open', -2.2, 3.15, 4.3, 1.0);
      guest(-3.68, -3.4, -PI / 2, 0.66); staff(-2.85, -3.35, -PI / 2, '#23262b', { apron: '#1f3a6b' }); I(0.5, 0.05, 0.62, -3.78, 1.12, -3.4, '#e9eef4'); guest(-3.68, 2.0, -PI / 2, 0.66); staff(-2.85, 2.1, -PI / 2, '#f4f4f0'); guest(4.68, -0.1, -PI / 2, 0.47); guest(4.68, 1.7, -PI / 2, 0.47); staff(2.8, -4.5, 0, '#1f3a6b');
      for (let z = -4; z <= 3; z += 0.5) I(0.04, 0.012, 0.03, -2.9 + R(-0.7, 0.3), 0.012, z + R(-0.2, 0.2), pick(['#2a1c14', '#5a3a22'])); },
    pizza() { hang('b', 1.9, 3.1, 2.1, 1.35, 'menu_pizza', '#7a5434'); clock(4.6, 3.4); hang('b', -0.6, 2.7, 0.9, 0.6, 'paint0', '#c9a35b');
      staff(-1.5, -3.2, -0.6, '#f4f4f0', { hat: '#ffffff', apron: '#f4f4f0' }); staff(2.4, -3.45, 0, '#f4f4f0', { apron: '#2f5a30' }); I(0.05, 0.04, 1.5, -1.75, 1.05, -2.85, '#a8713f'); human(2.6, -1.5, PI, {});
      guest(-2.58, 0.5, -PI / 2); guest(-4.22, 0.5, PI / 2); guest(-3.4, 1.32, PI); guest(2.58, 3.4, PI / 2); guest(4.22, 3.4, -PI / 2);
      for (let r = 0; r < 7; r++) artBox(0.5, 0.075, 0.5, 4.35, 1.08 + r * 0.077, -2.7, 'pizzabox', r % 2 ? '#ffffff' : '#f2ece0'); sheet(0.5, 0.5, 1.9, 0.5, -2.33, 0, 'pizzabox');
      for (const x of [-3.4, 3.4]) { IC(0.28, 0.28, 0.018, 16, x, 0.8, 0.5, '#d9a35b'); IC(0.24, 0.24, 0.012, 16, x, 0.815, 0.5, '#c4402a'); for (let k = 0; k < 7; k++) IC(0.035, 0.035, 0.008, 8, x + Math.cos(k * 2.4) * 0.14, 0.826, 0.5 + Math.sin(k * 2.4) * 0.14, '#8f1d18'); } plant(5, 4.6); },
    arcade() { for (const z of [2.2, 3.9]) { hang(-1, z, 2.4, 0.9, 1.28, 'post_music', '#17181b'); hang(1, z - 3.0, 2.75, 0.8, 1.13, 'post_tech', '#17181b'); } sign('s_prize', 3.5, 3.0, 3.5, 1.3);
      staff(3.5, 2.8, 0, '#4b1f8f'); for (const x of [-3.3, -1.1, 2.2]) human(x, -3.9, PI, { reach: true, k: x > 0 ? 0.8 : 1 }); human(0, -1.5, 0, { reach: true }); human(0.3, 2.6, PI, { reach: true }); human(-4.0, -1.7, -PI / 2, { reach: true });
      for (let k = 0; k < 3; k++) { I(1.8, 0.05, 0.35, 3.8, 1.4 + k * 0.45, 5.0 - 0.1, '#b9bec5'); for (let j = 0; j < 6; j++) IS(0.11, 3.1 + j * 0.28, 1.54 + k * 0.45, 4.9, pick(BRIGHT)); } },
    flowers() { board('s_wrap', 2.4, 3.2, -5.19, 1.7); hang('b', -2.2, 2.9, 0.9, 1.28, 'post_flowers'); hang('b', 0, 3.0, 1.1, 0.73, 'paint0'); for (const z of [-3, 0.6]) { hang(-1, z, 2.5, 0.8, 1.13, 'post_flowers'); hang(1, z, 2.5, 0.8, 1.13, 'post_flowers'); }
      staff(2.4, 2.6, 0, '#dfeacb', { apron: '#c8517a', long: true }); human(2.4, 4.3, PI, {}); human(0.2, -2.4, PI - 0.8, { long: true });
      for (let k = 0; k < 5; k++) IG(paint(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 10).rotateZ(PI / 2).translate(2.4, 1.12 + (k % 2) * 0.12, 3.15 + (k / 2 | 0) * 0.13), pick(['#c8a070', '#f2a9c0', '#a8c6e0', '#f4f1e0'])));
      for (const x of [-4.5, 4.5]) for (let z = -3.5; z <= 1.5; z += 1.7) tag(x, 0.95, z); },
    shoes() { hang('b', 0.9, 2.85, 0.95, 1.35, 'post_shoes'); hang('b', -4.2, 3.1, 0.7, 0.99, 'post_shoes'); clock(-1.8, 3.2); for (const z of [-2.8, 1.0]) { hang(-1, z, 3.1, 0.75, 1.06, 'post_shoes'); hang(1, z, 3.1, 0.75, 1.06, 'post_shoes'); }
      staff(2.6, -4.65, 0, '#4a3b2f'); guest(-0.55, -1.4, 0, 0.53); staff(-0.55, -0.45, PI, '#23262b'); human(3.6, -1.0, PI / 2, { long: true });
      for (const [x, z, n] of [[-4.9, 3.1, 4], [-4.9, 3.75, 3], [4.9, 3.1, 3], [0.9, 1.2, 2]]) for (let r = 0; r < n; r++) artBox(0.34, 0.18, 0.55, x, (x === 0.9 ? 0.62 : 0.09) + r * 0.182, z, 'shoebox'); block(-4.9, 3.4, 0.2, 0.65); block(4.9, 3.1, 0.2, 0.3);
      for (const z of [-3.4, -1.5, 0.4]) { tag(-4.82, 0.77, z); tag(4.82, 0.77, z); } },
    pharmacy() { sign('s_rx', 0, 3.0, -2.6, 2.2); clock(-4.2, 3.45); hang(-1, 3.9, 2.0, 0.85, 1.2, 'post_health'); hang(1, 3.9, 2.0, 0.85, 1.2, 'post_health'); hang('b', 3.4, 3.25, 0.7, 0.99, 'post_health');
      staff(-1.2, -3.85, 0, '#f7f9f8'); staff(1.4, -4.3, 0.4, '#f7f9f8', { long: true }); human(-1.3, -2.15, PI, {}); human(0.9, 3.4, PI + 0.5, { long: true });
      for (let k = 0; k < 4; k++) artBox(0.2, 0.15, 0.14, 0.2 + k * 0.23, 1.11, -3.0, 'med' + k); for (const x of [-1.6, 0, 1.6]) tag(x, 1.15, -2.7); for (let k = 0; k < 3; k++) { I(0.55, 0.45, 0.55, -4.6 + k * 0.65, 0.23, 4.5, '#2f8f9d'); I(0.55, 0.55, 0.1, -4.6 + k * 0.65, 0.72, 4.75, '#2f8f9d'); } block(-3.95, 4.55, 0.95, 0.3); },
    sports() { for (const z of [-3.2, -0.2]) { hang(1, z, 2.75, 0.95, 1.35, 'post_peak'); hang(-1, z, 2.75, 0.95, 1.35, z < -1 ? 'post_peak' : 'post_shoes'); } hang('b', 0, 3.05, 1.5, 1.0, 'paint0'); clock(4.6, 3.4);
      staff(2.8, 1.1, 0, '#e8601a'); human(-3.0, -1.5, -PI / 2, {}); human(-1.9, -3.6, PI, {});
      rack(-1.8, 2.3, ['#e8601a', '#14323f', '#9dff4d', '#f4f4f4']); for (let r = 0; r < 2; r++) { I(0.4, 0.05, 2.6, -5.25, 1.15 + r * 0.65, -1.7, '#8a9199'); for (let k = 0; k < 5; k++) { const c = pick(BRIGHT), z = -2.7 + k * 0.5; I(0.26, 0.4, 0.34, -5.23, 1.38 + r * 0.65, z, c); I(0.1, 0.16, 0.26, -5.07, 1.31 + r * 0.65, z, '#23262b'); IS(0.15, -5.23, 1.56 + r * 0.65, z, c); } }
      IC(0.12, 0.12, 0.9, 10, 1.4, 0.12, -0.2, '#2160c4'); IG(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.85, 12).rotateZ(PI / 2).translate(1.5, 0.17, -0.3), '#c4202a')); IC(0.1, 0.12, 0.28, 10, -0.9, 0.14, -0.4, '#e8a317'); put('glow', paint(new THREE.SphereGeometry(0.07, 8, 6).translate(-0.9, 0.34, -0.4), '#fff0b0'));
      for (let k = 0; k < 4; k++) for (let r = 0; r < 3 - (k % 2); r++) artBox(0.34, 0.18, 0.55, -4.9, 0.09 + r * 0.182, 3.0 + k * 0.38, 'shoebox'); block(-4.9, 3.6, 0.2, 0.75);
      for (let k = 0; k < 4; k++) { IC(0.09, 0.09, 0.9 - (k % 2) * 0.2, 10, 1.5 + k * 0.22, 0.45 - (k % 2) * 0.1, -3.9, pick(BRIGHT)); } post(1.8, -3.9, 0.45); tag(3.8, 1.75, -2.4); },
    music() { for (let k = 0; k < 6; k++) hang(1, -3.9 + k * 0.78, 3.35, 0.58, 0.58, 'record' + k, '#17181b'); for (let k = 0; k < 6; k++) hang(-1, -3.9 + k * 0.78, 3.35, 0.58, 0.58, 'record' + ((k + 3) % 6), '#17181b'); hang(-1, 3.9, 2.2, 0.95, 1.35, 'post_music'); hang(1, 3.9, 2.2, 0.95, 1.35, 'post_music'); clock(0, 3.55);
      staff(3.4, 1.9, 0, '#2a1d33'); human(-3.4, -0.55, PI, { long: true }); human(-1.2, 1.85, PI, {}); human(1.7, -1.7, 2.6, { reach: true });
      for (const [x, z] of [[1.4, -4.3], [5.0, -4.3]]) { I(0.55, 0.9, 0.42, x, 0.45, z, '#17181b'); I(0.45, 0.6, 0.02, x, 0.42, z + 0.22, '#3a3e44'); for (let k = 0; k < 4; k++) IC(0.03, 0.03, 0.03, 8, x - 0.15 + k * 0.1, 0.8, z + 0.23, '#d9dde1'); post(x, z, 0.34); } },
  };

  // ---------------------------------------------------------------- one building: the shop you can enter, flats above
  const DOOR = 2.6, units = [];
  const TINTS = ['#e8d6b0', '#d9a98a', '#eeeae0', '#c9d4cc', '#c98d6b', '#e3c9a8', '#b9c8d6', '#e6bfa8', '#d7d2c8', '#cdb48c'];
  function unit(i, x, z, turn) {
    const [kind] = SHOPS[i]; ux = x; uz = z; ry = turn;
    const tint = TINTS[(i * 7 + 3) % TINTS.length], hw = UW / 2, hd = UD / 2, floors = 1 + ((i * 5) % 3 === 0 ? 2 : (i % 2));
    units.push({ x, z, hw, hd });
    // the room's floor, walls and ceiling, then the outer skin
    shell(kind);
    E(UW, 4.2, 0.2, 0, 2.1, -hd + 0.1, tint);
    for (const s of [-1, 1]) E(0.1, 4.2, UD, s * (hw - 0.05), 2.1, 0, tint);
    // shop front: sill, glass, frames, open double door, sign band above
    const side = hw - DOOR / 2, mid = DOOR / 2 + side / 2;
    for (const s of [-1, 1]) {
      E(side, 0.45, 0.28, s * mid, 0.22, hd - 0.14, '#4a4540'); glass(side - 0.2, 2.45, 0.04, s * mid, 1.7, hd - 0.14);
      for (const e of [DOOR / 2 + 0.05, hw - 0.12]) E(0.16, 3.0, 0.3, s * e, 1.5, hd - 0.13, '#2b2f35'); E(0.07, 2.45, 0.12, s * mid, 1.7, hd - 0.14, '#2b2f35');
      E(side, 0.07, 0.12, s * mid, 2.35, hd - 0.14, '#2b2f35');
      E(0.07, 2.7, 0.07, s * (DOOR / 2 - 0.05), 1.35, hd - 0.22, '#2b2f35'); E(0.07, 2.7, 0.07, s * (DOOR / 2 - 0.05), 1.35, hd - 1.35, '#2b2f35'); for (const y of [0.06, 2.68]) E(0.07, 0.1, 1.1, s * (DOOR / 2 - 0.05), y, hd - 0.78, '#2b2f35'); glass(0.03, 2.5, 1.06, s * (DOOR / 2 - 0.05), 1.37, hd - 0.78); E(0.04, 0.35, 0.05, s * (DOOR / 2 - 0.1), 1.15, hd - 1.18, '#e6e9ec');
      block(s * mid, hd - 0.14, side / 2, 0.25);
    }
    E(UW, 0.12, 0.34, 0, 3.0, hd - 0.12, '#2b2f35'); E(UW, 1.16, 0.3, 0, 3.64, hd - 0.15, tint); E(DOOR - 0.1, 0.06, 0.5, 0, 0.01, hd - 0.2, '#8f877c');
    { const g = new THREE.PlaneGeometry(UW - 1.6, 0.98), uv = g.attributes.uv, u0 = (i % 2) / 2, v0 = 1 - (((i / 2) | 0) + 1) / 10; for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) * 0.1); put('sign', paint(g.translate(0, 3.66, hd + 0.02), '#ffffff')); }
    block(0, -hd + 0.1, hw, 0.25); block(-hw + 0.1, 0, 0.2, hd); block(hw - 0.1, 0, 0.2, hd);
    // awning (striped) over the windows, a hanging blade sign
    const aw = ['#c0392b', '#1f6f50', '#1d4e89', '#d98a2b', '#7b2d8b', '#2d2f36'][(i * 5 + 1) % 6];
    if (i % 4 !== 3) for (let k = 0, n = 18; k < n; k++) { const sx = -hw + 0.35 + (k + 0.5) * (UW - 0.7) / n, col = k % 2 ? '#f4efe2' : aw; put('ext', paint(new THREE.BoxGeometry((UW - 0.7) / n, 0.05, 1.35).rotateX(0.32).translate(sx, 2.96, hd + 0.62), col)); E((UW - 0.7) / n, 0.2, 0.03, sx, 2.66, hd + 1.26, col); }
    E(0.06, 0.06, 0.9, -hw + 0.4, 4.05, hd + 0.45, '#2b2f35'); E(0.07, 0.62, 0.62, -hw + 0.4, 3.62, hd + 0.62, aw); glow(0.085, 0.14, 0.14, -hw + 0.4, 3.62, hd + 0.62, '#fff2c0');
    // flats above
    const top = 4.2 + floors * 3.1;
    E(UW - 0.02, floors * 3.1, UD, 0, 4.2 + floors * 3.1 / 2, 0, tint);
    for (let f = 0; f < floors; f++) {
      const y = 4.2 + f * 3.1, balcony = f === 0 && i % 3 === 1;
      E(UW + 0.06, 0.16, UD + 0.12, 0, y + 0.08, 0, '#d8d2c4');
      for (const wx of [-3.5, 0, 3.5]) for (const zs of [1, -1]) {
        const zf = zs * (hd + 0.01), door = balcony && zs > 0 && wx === 0, wh = door ? 2.35 : 1.7, wy = y + (door ? 1.35 : 1.7);
        E(1.5, wh + 0.16, 0.07, wx, wy, zf, '#f2efe8'); pane(1.3, wh, 0.05, wx, wy, zf + zs * 0.025, rnd() < 0.16 ? '#c8a45a' : '#3b556e');
        E(0.06, wh, 0.05, wx, wy, zf + zs * 0.045, '#f2efe8'); E(1.3, 0.06, 0.05, wx, wy + wh * 0.2, zf + zs * 0.045, '#f2efe8');
        if (!door) E(1.75, 0.1, 0.22, wx, wy - wh / 2 - 0.1, zf + zs * 0.08, '#cfc8b8');
        E(1.7, 0.14, 0.14, wx, wy + wh / 2 + 0.17, zf + zs * 0.04, '#cfc8b8');
        if (zs > 0 && !door && i % 3 === 0) for (const s of [-1, 1]) { E(0.42, wh + 0.1, 0.07, wx + s * 1.02, wy, zf + 0.05, aw); for (let k = -2; k <= 2; k++) E(0.34, 0.035, 0.02, wx + s * 1.02, wy + k * 0.3, zf + 0.09, '#2b2f35'); }
        if (zs > 0 && !door && rnd() < 0.3) { E(1.3, 0.22, 0.28, wx, wy - wh / 2 + 0.02, zf + 0.22, '#7a4a2a'); for (let k = -0.5; k <= 0.5; k += 0.2) put('ext', paint(new THREE.IcosahedronGeometry(0.13, 0).translate(wx + k, wy - wh / 2 + 0.2, zf + 0.22), pick(['#3f8a44', '#d94a5a', '#e8a317']))); }
      }
      if (balcony) { E(UW - 1.2, 0.14, 1.2, 0, y + 0.16, hd + 0.6, '#d8d2c4'); E(UW - 1.2, 0.07, 0.07, 0, y + 1.22, hd + 1.16, '#2b2f35'); for (let k = -(UW - 1.2) / 2; k <= (UW - 1.2) / 2 + 0.01; k += 0.36) E(0.035, 1.0, 0.035, k, y + 0.72, hd + 1.16, '#2b2f35'); for (const s of [-1, 1]) E(0.07, 0.07, 1.15, s * (UW - 1.2) / 2, y + 1.22, hd + 0.6, '#2b2f35'); }
      for (const s of [-1, 1]) E(0.1, 0.1, 0.14, s * (hw - 0.35), y + 2.9, hd + 0.05, '#cfc8b8');
    }
    E(UW + 0.35, 0.22, UD + 0.5, 0, top + 0.1, 0, '#b9b2a4'); E(UW, 0.55, UD, 0, top + 0.45, 0, tint); E(UW - 0.6, 0.12, UD - 0.6, 0, top + 0.73, 0, '#5a5f66');
    E(1.6, 0.8, 1.2, R(-3, 3), top + 1.15, R(-3, 1), '#b4bac0'); E(0.5, 0.9, 0.5, R(-4, 4), top + 1.2, R(-4, -2), '#8a6a5a');
    if (i % 3 === 2) for (const s of [-1, 1]) put('ext', paint(new THREE.BoxGeometry(UW + 0.3, 0.14, UD / 2 + 0.45).rotateX(s * 0.34).translate(0, top + 1.55, s * (UD / 4 + 0.05)), '#8a4b3a'));
    E(0.14, 4.1, 0.14, hw - 0.12, 2.05, hd + 0.06, '#7c828b');                                     // drainpipe
    // the room itself, a pot by the door, tables outside for the places that serve food
    furnishing = true; FURNISH[kind](); EXTRAS[kind]();
    for (const s of [-1, 1]) { E(0.42, 0.45, 0.42, s * (DOOR / 2 + 0.45), 0.22, hd + 0.3, '#7a6a5a'); put('ext', paint(new THREE.IcosahedronGeometry(0.3, 0).scale(1, 1.4, 1).translate(s * (DOOR / 2 + 0.45), 0.82, hd + 0.3), '#3f8a44')); post(s * (DOOR / 2 + 0.45), hd + 0.3, 0.27); }
    if (TERRACE.includes(kind)) for (const s of [-1, 1]) { const tx = s * 3.9, tz = hd + 1.95; table(tx, tz, kind === 'trattoria' || kind === 'pizza' ? '#c63a2e' : '#e8e4da');
      if (s > 0) guest(tx - 0.82, tz, PI / 2);
      E(0.05, 2.35, 0.05, tx, 1.18, tz, '#d9d9d9'); put('ext', paint(new THREE.ConeGeometry(1.2, 0.45, 8).translate(tx, 2.45, tz), aw)); put('ext', paint(new THREE.ConeGeometry(0.2, 0.18, 8).translate(tx, 2.72, tz), '#f4efe2')); }
    furnishing = false;
  }
  for (let i = 0; i < 20; i++) {
    const north = i < 10, k = i % 10, east = k >= 5, slot = east ? k - 5 : 4 - k;
    unit(i, P.x + (east ? 1 : -1) * (GAP + UW / 2 + slot * UW), P.z + (north ? -1 : 1) * (STREET + UD / 2), north ? 0 : PI);
  }

  // ---------------------------------------------------------------- the street itself
  ux = P.x; uz = P.z; ry = 0;
  const END = GAP + 5 * UW;                                                                          // where the rows of shops end
  const pave = (x0, z0, x1, z1) => { const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d).rotateX(-PI / 2).translate((x0 + x1) / 2, -0.015, (z0 + z1) / 2), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 4, uv.getY(k) * d / 4); put('pave', paint(g, '#ffffff')); };
  pave(-P.hl, -STREET, P.hl, STREET); pave(-GAP, -P.hw, GAP, -STREET); pave(-GAP, STREET, GAP, P.hw);
  for (const s of [-1, 1]) E(P.hl * 2, 0.03, 0.35, 0, -0.005, s * 2.6, '#7c7266');                  // two darker bands along the middle
  // fountain
  put('ext', paint(new THREE.CylinderGeometry(2.7, 2.9, 0.55, 28, 1, true).translate(0, 0.27, 0), '#cfc8b8'));
  put('ext', paint(new THREE.RingGeometry(2.4, 2.75, 28).rotateX(-PI / 2).translate(0, 0.55, 0), '#d8d2c4'));
  put('pane', paint(new THREE.CircleGeometry(2.45, 28).rotateX(-PI / 2).translate(0, 0.42, 0), '#2f8fb5'));
  for (const [r1, r2, h, y] of [[0.3, 0.45, 1.5, 0.75], [1.1, 0.35, 0.35, 1.6], [0.14, 0.2, 0.8, 2.1], [0.5, 0.15, 0.22, 2.55]]) put('ext', paint(new THREE.CylinderGeometry(r1, r2, h, 16).translate(0, y, 0), '#cfc8b8'));
  for (let k = 0; k < 10; k++) { const a = k * PI / 5; put('glow', paint(new THREE.SphereGeometry(0.05, 5, 4).translate(Math.cos(a) * 1.25, 1.35, Math.sin(a) * 1.25), '#cfeeff')); put('glow', paint(new THREE.SphereGeometry(0.04, 5, 4).translate(Math.cos(a) * 1.45, 0.85, Math.sin(a) * 1.45), '#cfeeff')); }
  solidAdd(P.x, P.z, 2.9);
  // benches, trees in raised beds, lamps, strings of lights across the street
  const bench = (x, z, face) => { for (let k = 0; k < 3; k++) E(1.8, 0.05, 0.13, x, 0.46, z + (k - 1) * 0.15, '#a8713f'); for (let k = 0; k < 2; k++) E(1.8, 0.13, 0.05, x, 0.68 + k * 0.17, z - face * 0.24, '#a8713f'); for (const s of [-0.8, 0.8]) { E(0.08, 0.45, 0.46, x + s, 0.23, z, '#34383f'); E(0.08, 0.5, 0.06, x + s, 0.68, z - face * 0.25, '#34383f'); } block(x, z, 0.92, 0.28); };
  const treeList = [];
  for (const s of [-1, 1]) for (const d of [14, 31, 48]) {
    const x = s * d; E(2.0, 0.42, 2.0, x, 0.21, 0, '#b9b2a4'); E(1.8, 0.06, 1.8, x, 0.43, 0, '#4a3a2a');
    for (let k = 0; k < 14; k++) put('ext', paint(new THREE.IcosahedronGeometry(R(0.12, 0.22), 0).translate(x + R(-0.75, 0.75), 0.52, R(-0.75, 0.75)), pick(['#3f8a44', '#4f9a3e', '#d94a5a', '#f2c230', '#ffffff'])));
    treeList.push({ x: P.x + x, y: FLOOR + 0.3, z: P.z, ry: R(0, 6), sx: R(0.42, 0.52), c: 0xffffff }); block(x, 0, 1.0, 1.0);
    for (const side of [-1, 1]) bench(x + side * 2.6, 0, side);
  }
  instances(trees.broad.geo, trees.broad.mat, treeList);
  for (const s of [-1, 1]) for (const d of [7.5, 22.5, 39.5, 56.5]) { const x = s * d;
    E(0.12, 3.6, 0.12, x, 1.8, 0, '#23272e'); E(0.34, 0.1, 0.34, x, 0.05, 0, '#23272e'); E(0.4, 0.07, 0.4, x, 4.05, 0, '#23272e'); glow(0.26, 0.4, 0.26, x, 3.8, 0, '#fff0c0'); post(x, 0, 0.14); }
  for (let x = -END + 5; x <= END - 5; x += 8.5) { if (Math.abs(x) < GAP) continue;
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const z = s * (k + 0.5) * STREET / 9, sag = 4.7 + (z / STREET) ** 2 * 0.55; E(0.015, 0.015, STREET / 9 + 0.05, x, sag + 0.09, z, '#222222'); glow(0.07, 0.09, 0.07, x, sag, z, ['#ffe9a8', '#ffd27a', '#fff6dc'][k % 3]); } }
  // gateways with the street's name, and bollards that keep cars out
  const nameTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#2a1d14'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8c46a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#f6e3b0'; g.font = 'bold 62px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OLD MARKET PROMENADE', w / 2, h / 2 + 2, w - 60); }, false);
  const nameMat = new THREE.MeshStandardMaterial({ map: nameTex, emissiveMap: nameTex, emissive: 0x666666, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const x = s * (END + 0.8);
    for (const z of [-STREET + 0.3, STREET - 0.3]) { E(0.45, 5.6, 0.45, x, 2.8, z, '#23272e'); E(0.65, 0.35, 0.65, x, 0.17, z, '#4a4540'); post(x, z, 0.35); }
    E(0.3, 1.25, STREET * 2 - 0.4, x, 5.3, 0, '#23272e');
    for (const f of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.05), nameMat); m.position.set(P.x + x + f * 0.17, FLOOR + 5.3, P.z); m.rotation.y = f * PI / 2; scene.add(m); }
    for (let z = -STREET + 1.7; z <= STREET - 1.6; z += 1.75) { E(0.24, 0.85, 0.24, x, 0.42, z, '#3c4048'); E(0.28, 0.09, 0.28, x, 0.78, z, '#f2c230'); post(x, z, 0.18); }
    for (let bx = -GAP + 1; bx <= GAP - 0.9; bx += 1.7) { E(0.24, 0.85, 0.24, bx, 0.42, s * (P.hw - 0.5), '#3c4048'); E(0.28, 0.09, 0.28, bx, 0.78, s * (P.hw - 0.5), '#f2c230'); post(bx, s * (P.hw - 0.5), 0.18); }
  }

  // ---------------------------------------------------------------- build
  const root = new THREE.Group(), inside = new THREE.Group(); scene.add(root); root.add(inside);
  for (const [name, list] of Object.entries(lists)) {
    if (!list.length) continue; const m = new THREE.Mesh(merge(list), mats[name]);
    m.castShadow = name === 'ext'; m.receiveShadow = name === 'ext' || name === 'pave' || name === 'pane';
    (['inner', 'glow', 'art', 'screen', 'shadow'].includes(name) || name.startsWith('s_') ? inside : root).add(m);
  }
  for (const list of Object.values(lists)) list.length = 0;                                   // thousands of small pieces: let them be freed
  // the same room modelled on its own (floor at 0, door towards +z), for the shops in town
  function template(kind) {
    ux = 0; uz = 0; ry = 0; lift = 0; const hits = mute = [];
    shell(kind); furnishing = true; FURNISH[kind](); EXTRAS[kind](); furnishing = false;
    const out = [];
    for (const [name, list] of Object.entries(lists)) if (list.length) { out.push({ geo: merge(list), mat: mats[name] }); list.length = 0; }
    mute = null;
    return { meshes: out, hits };
  }
  return {
    template,
    update(cam) { inside.visible = Math.hypot(cam.x - P.x, cam.z - P.z) < 260; },
    indoorAt: (x, z) => units.some(u => Math.abs(x - u.x) < u.hw - 0.1 && Math.abs(z - u.z) < u.hd + 0.1),
    floorAt: (x, z) => (Math.abs(x - P.x) < P.hl && Math.abs(z - P.z) < STREET + UD) || (Math.abs(x - P.x) < GAP && Math.abs(z - P.z) < P.hw) ? FLOOR : null,
  };
}
