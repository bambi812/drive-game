// containers.js - shipping containers: corrugated steel walls, a framed shell with corner castings, a door end
// with locking bars, and one painted picture per shipping line (name, numbers, rust).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BOX_L = 9.9, BOX_H = 2.7, BOX_W = 2.5;

// invented lines: [name, owner code, body, lettering]
const LINES = [
  ['NORTHPIER', 'NPRU', '#a13b2c', '#f4efe6'], ['TIDEWAY', 'TDWU', '#1f4d82', '#f4f7fa'], ['BAY CARGO', 'BCGU', '#2d6a4c', '#f1f5ee'],
  ['ANCHOR LINE', 'ANLU', '#c9702a', '#1d2430'], ['SALT QUAY', 'SQYU', '#c4c8cb', '#1f4d82'], ['MERIDIA', 'MRDU', '#d0a32c', '#222222'], ['KORAL', 'KRLU', '#1c7f86', '#ffffff'],
];

// where each surface sits in the 1024 x 1024 picture: x, y, w, h
const SIDE = [0, 0, 1024, 384], DOOR = [0, 384, 384, 416], FRONT = [384, 384, 256, 416], ROOF = [640, 384, 384, 416], FRAME = [0, 800, 256, 224], BAR = [256, 800, 256, 224], DARK = [512, 800, 256, 224];

function picture([name, code, body, ink], seed) {
  let s = seed * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d');
  g.fillStyle = body; g.fillRect(0, 0, 1024, 1024);
  const number = `${code} ${String(100000 + ((rnd() * 899999) | 0))} ${(rnd() * 10) | 0}`;
  // draws in metres on one surface
  const on = ([x, y, w, h], mw, mh, draw) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(w / mw, h / mh); draw(mw, mh); g.restore(); };
  const text = (str, x, y, size, align = 'left', max) => { g.save(); g.translate(x, y); g.scale(0.01, 0.01); g.font = `bold ${size * 100}px Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(str, 0, 0, max && max * 100); g.restore(); };
  const weather = (mw, mh, streaks) => {
    for (let i = 0; i < streaks; i++) { const x = rnd() * mw, y = rnd() < 0.7 ? rnd() * 0.25 : rnd() * mh * 0.7, len = 0.2 + rnd() * 1.1, wide = 0.015 + rnd() * 0.05;
      const fade = g.createLinearGradient(0, y, 0, y + len); fade.addColorStop(0, 'rgba(96,46,18,.62)'); fade.addColorStop(1, 'rgba(96,46,18,0)'); g.fillStyle = fade; g.fillRect(x, y, wide, len); }
    for (let i = 0; i < streaks * 2; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,32,12,.38)' : 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(rnd() * mw, rnd() < 0.5 ? mh - rnd() * 0.3 : rnd() * mh, 0.01 + rnd() * 0.06, 0.005 + rnd() * 0.03, rnd() * 3, 0, 7); g.fill(); }
    const dirt = g.createLinearGradient(0, mh - 0.7, 0, mh); dirt.addColorStop(0, 'rgba(40,30,20,0)'); dirt.addColorStop(1, 'rgba(40,30,20,.45)'); g.fillStyle = dirt; g.fillRect(0, mh - 0.7, mw, 0.7);
  };
  on(SIDE, BOX_L, BOX_H, (w, h) => {
    text(name, w * 0.5, h * 0.47, 0.92, 'center', w * 0.72);
    g.fillStyle = ink; g.fillRect(w * 0.14, h * 0.69, w * 0.72, 0.07);
    text(number, w - 0.35, 0.36, 0.2, 'right'); text('45G1', w - 0.35, 0.62, 0.17, 'right');
    g.strokeStyle = ink; g.lineWidth = 0.05; g.strokeRect(0.4, 0.3, 0.55, 0.42); text('DRV', 0.675, 0.52, 0.18, 'center');
    weather(w, h, 34);
  });
  on(DOOR, BOX_W, BOX_H, (w, h) => {
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(w / 2 - 0.012, 0.12, 0.024, h - 0.24);                       // the two leaves
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.025; for (const x of [0.13, w / 2 + 0.04]) g.strokeRect(x, 0.15, w / 2 - 0.17, h - 0.3);
    for (let y = 0.55; y < h - 0.3; y += 0.46) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0.14, y, w - 0.28, 0.05); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0.14, y + 0.05, w - 0.28, 0.03); }
    text(number.slice(0, 4), w * 0.75, 0.36, 0.17, 'center'); text(number.slice(5), w * 0.75, 0.57, 0.15, 'center', w * 0.42);
    ['MAX GROSS 30480 KG', 'TARE 3750 KG', 'PAYLOAD 26730 KG', 'CU.CAP. 67.7 M3'].forEach((l, i) => text(l, w * 0.75, 0.86 + i * 0.15, 0.085, 'center', w * 0.42));
    text(name, w * 0.25, 0.36, 0.14, 'center', w * 0.4);
    g.fillStyle = '#e8e4d8'; g.fillRect(w * 0.17, h * 0.66, 0.28, 0.2); g.fillStyle = '#333'; for (let i = 0; i < 4; i++) g.fillRect(w * 0.17 + 0.03, h * 0.66 + 0.035 + i * 0.042, 0.22, 0.014);   // the safety plate
    weather(w, h, 12);
  });
  on(FRONT, BOX_W, BOX_H, (w, h) => { text(number.slice(0, 4), w / 2, 0.42, 0.2, 'center'); text(number.slice(5), w / 2, 0.68, 0.17, 'center'); weather(w, h, 14); });
  on(ROOF, BOX_L, BOX_W, (w, h) => {
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 0, w, h);
    for (let x = 0.3; x < w; x += 0.42) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, 0.1, 0.14, h - 0.2); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(100,52,20,${0.18 + rnd() * 0.3})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 0.1 + rnd() * 0.5, 0.05 + rnd() * 0.2, rnd() * 3, 0, 7); g.fill(); }
  });
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(...FRAME);
  g.fillStyle = '#9ea3a8'; g.fillRect(...BAR);
  g.fillStyle = '#2b2522'; g.fillRect(...DARK);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// points of one surface -> flat shaded triangles with the picture stretched over a rect
const uv = ([x, y, w, h], u, v) => [(x + u * w) / 1024, 1 - (y + (1 - v) * h) / 1024];
function quad(a, b, c, d, ta, tb, tc, td) {          // a b c d anticlockwise seen from outside
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...ta, ...tb, ...tc, ...ta, ...tc, ...td], 2));
  g.computeVertexNormals(); return g;
}
function block(rect, w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) { const [u, v] = uv(rect, 0.2 + a.getX(i) * 0.6, 0.2 + a.getY(i) * 0.6); a.setXY(i, u, v); }
  return g;
}
// a corrugated wall: runs along `at(s, depth, y)` for s in 0..len, ribs pressed inwards
function corrugated(out, rect, at, len, full, y0, y1) {
  const P = 0.36, D = 0.065, profile = [[0, 0]];
  const n = Math.max(1, Math.round(len / P)), p = len / n;
  for (let i = 0; i < n; i++) profile.push([(i + 0.3) * p, 0], [(i + 0.45) * p, D], [(i + 0.75) * p, D], [(i + 0.9) * p, 0]);
  profile.push([len, 0]);
  const start = (full - len) / 2, v0 = (y0 + BOX_H / 2) / BOX_H, v1 = (y1 + BOX_H / 2) / BOX_H;
  for (let i = 1; i < profile.length; i++) {
    const [s0, d0] = profile[i - 1], [s1, d1] = profile[i], u0 = (start + s0) / full, u1 = (start + s1) / full;
    out.push(quad(at(s0, d0, y0), at(s1, d1, y0), at(s1, d1, y1), at(s0, d0, y1), uv(rect, u0, v0), uv(rect, u1, v0), uv(rect, u1, v1), uv(rect, u0, v1)));
  }
}

export function containerGeometry() {
  const L = BOX_L, H = BOX_H, W = BOX_W, x = L / 2, y = H / 2, z = W / 2, parts = [];
  const y0 = -y + 0.16, y1 = y - 0.11, side = L - 0.3, end = W - 0.26;
  corrugated(parts, SIDE, (s, d, h) => [-side / 2 + s, h, z - 0.015 - d], side, L, y0, y1);          // +z
  corrugated(parts, SIDE, (s, d, h) => [side / 2 - s, h, -z + 0.015 + d], side, L, y0, y1);          // -z
  corrugated(parts, FRONT, (s, d, h) => [-x + 0.015 + d, h, -end / 2 + s], end, W, y0, y1);          // the closed end, -x
  // the door end, +x, set back inside the frame
  const dx = x - 0.07;
  parts.push(quad([dx, y0, z - 0.13], [dx, y0, -z + 0.13], [dx, y1, -z + 0.13], [dx, y1, z - 0.13],
    uv(DOOR, 0.05, 0.06), uv(DOOR, 0.95, 0.06), uv(DOOR, 0.95, 0.96), uv(DOOR, 0.05, 0.96)));
  for (const bz of [-0.86, -0.3, 0.3, 0.86]) {                                                        // locking bars, their cams and handles
    parts.push(block(BAR, 0.045, H - 0.22, 0.045, dx + 0.045, 0, bz));
    for (const by of [-y + 0.2, -0.45, 0.45, y - 0.18]) parts.push(block(DARK, 0.05, 0.08, 0.13, dx + 0.035, by, bz));
    parts.push(block(BAR, 0.035, 0.045, 0.34, dx + 0.07, -0.28, bz + (bz < 0 ? 0.16 : -0.16)));
  }
  parts.push(quad([-x + 0.02, y - 0.05, z - 0.02], [x - 0.02, y - 0.05, z - 0.02], [x - 0.02, y - 0.05, -z + 0.02], [-x + 0.02, y - 0.05, -z + 0.02],
    uv(ROOF, 0, 0), uv(ROOF, 1, 0), uv(ROOF, 1, 1), uv(ROOF, 0, 1)));
  for (const cz of [-z + 0.065, z - 0.065]) {
    for (const cx of [-x + 0.08, x - 0.08]) parts.push(block(FRAME, 0.16, H - 0.1, 0.13, cx, 0, cz));          // corner posts
    parts.push(block(FRAME, L - 0.2, 0.17, 0.11, 0, -y + 0.085, cz), block(FRAME, L - 0.2, 0.12, 0.1, 0, y - 0.06, cz));   // side rails
  }
  for (const cx of [-x + 0.055, x - 0.055]) parts.push(block(FRAME, 0.11, 0.17, W - 0.2, cx, -y + 0.085, 0), block(FRAME, 0.11, 0.12, W - 0.2, cx, y - 0.06, 0));
  for (const cx of [-x + 0.1, x - 0.1]) for (const cz of [-z + 0.085, z - 0.085]) for (const cy of [-y + 0.07, y - 0.07]) {
    parts.push(block(FRAME, 0.22, 0.15, 0.19, cx, cy, cz));                                                    // corner castings with their holes
    parts.push(block(DARK, 0.23, 0.06, 0.08, cx, cy, cz));
  }
  return mergeGeometries(parts);
}

// the same box seen from far off: six faces with the same picture
export function containerFarGeometry() {
  const g = new THREE.BoxGeometry(BOX_L, BOX_H, BOX_W), a = g.attributes.uv;
  [DOOR, FRONT, ROOF, ROOF, SIDE, SIDE].forEach((rect, f) => { for (let i = f * 4; i < f * 4 + 4; i++) { const [u, v] = uv(rect, a.getX(i), a.getY(i)); a.setXY(i, u, v); } });
  return g;
}

export const containerLines = () => LINES.map((line, i) => new THREE.MeshStandardMaterial({ map: picture(line, i + 1), roughness: 0.58, metalness: 0.28 }));
