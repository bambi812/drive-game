// plates.js - the licence plate of this world: white, a blue band with the mountain-over-sea mark, district letters and a number.
// The same seed gives the same plate. Plates are fitted onto a car by looking for the flattest spot on its nose and tail.
import * as THREE from 'three';

export const PLATE_W = 0.5, PLATE_H = 0.125;
const DISTRICTS = ['HC', 'HC', 'HC', 'CS', 'MT'];          // Harbour City, Coast, Mountains

const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export function plateNumber(seed) { const h = hash(seed); return `${DISTRICTS[h % DISTRICTS.length]} ${10 + (h >>> 4) % 90}·${String((h >>> 11) % 1000).padStart(3, '0')}`; }

// draws one plate into the box (x, y, w, h) of a canvas
function paint(g, x, y, w, h, text) {
  const k = w / 512;
  g.save(); g.translate(x, y); g.scale(k, h / 128);
  g.fillStyle = '#16181c'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#f2f3ef'; g.fillRect(7, 7, 498, 114);
  g.fillStyle = '#1c4e9e'; g.fillRect(7, 7, 74, 114);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(18, 58); g.lineTo(36, 30); g.lineTo(46, 45); g.lineTo(54, 36); g.lineTo(70, 58); g.closePath(); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(18, 71); g.bezierCurveTo(31, 60, 31, 82, 44, 71); g.bezierCurveTo(57, 60, 57, 82, 70, 71); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 26px Arial, sans-serif'; g.fillText('DRV', 44, 101);
  g.fillStyle = '#101215'; g.font = 'bold 82px "Arial Narrow", "Roboto Condensed", Arial, sans-serif'; g.fillText(text, 293, 68, 400);
  g.restore();
}
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }

const material = extra => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra });

// Where plates sit on a car. meshes are in world space with the nose towards +z; box is their bounding box.
// Returns two matrices (front, rear), or null for an end where nothing flat enough was found.
export function plateSpots(meshes, box, wants = []) {
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3(), cx = (box.min.x + box.max.x) / 2;
  return [1, -1].map((dir, end) => {
    const edge = dir > 0 ? box.max.z : box.min.z, given = wants[end], want = given ?? box.min.y + (dir > 0 ? 0.45 : 0.72);
    let best = null;
    for (const y of given === undefined ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => box.min.y + 0.36 + i * 0.07) : [given, given - 0.012, given + 0.012]) {
      const hits = [];
      for (const dy of [-0.055, 0.055]) for (const dx of [-0.2, 0, 0.2]) {
        from.set(cx + dx, y + dy, edge + dir); to.set(0, 0, -dir); ray.set(from, to);
        const h = ray.intersectObjects(meshes, false)[0];
        if (h && (edge - h.point.z) * dir < 0.7) hits.push({ dy, d: h.point.z * dir });
      }
      if (hits.length < 6) continue;
      const mean = s => hits.filter(h => Math.sign(h.dy) === s).reduce((a, h) => a + h.d, 0) / 3;
      const slope = Math.max(-0.7, Math.min(0.7, (mean(1) - mean(-1)) / 0.11));
      const flat = hits.map(h => h.d - h.dy * slope), out = Math.max(...flat), score = (out - Math.min(...flat)) * 6 + Math.abs(y - want) * (given === undefined ? 1 : 4) + (edge * dir - out) * 0.3 + Math.abs(slope) * 0.15;
      if (!best || score < best.score) best = { score, y, out, slope };
    }
    if (!best) return null;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(best.slope), dir > 0 ? 0 : Math.PI, 0, 'YXZ'));
    return new THREE.Matrix4().compose(new THREE.Vector3(cx, best.y, (best.out + 0.012) * dir), q, new THREE.Vector3(1, 1, 1));
  });
}

// the number plates a model already carries (found by name and size), and their heights for the nose and the tail
function ownPlates(outer, box, wants) {
  const found = [], b = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3(), mid = box.getCenter(new THREE.Vector3()), len = box.max.z - box.min.z;
  outer.traverse(o => {
    if (!o.isMesh || o.name === 'plate') return;
    const name = o.name + ' ' + (o.material.name || ''); if (!/plate|licen[cs]e/i.test(name) || /template|skid|foot|speaker/i.test(name)) return;
    b.setFromObject(o, true); b.getSize(size); b.getCenter(c);
    if (size.x > 0.75 || size.y > 0.35 || Math.abs(c.x - mid.x) > 0.3 || Math.abs(c.z - mid.z) < len * 0.36) return;
    found.push(o); wants[c.z > mid.z ? 0 : 1] = c.y;
  });
  return found;
}

// ---- the players' cars: one plate per end, each with its own geometry and material so that crashes can bend them
const own = new Map(), spotCache = new Map();
export function addPlates(outer, key, seed) {
  const text = plateNumber(seed);
  let tex = own.get(text);
  if (!tex) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; paint(c.getContext('2d'), 0, 0, 512, 128, text); own.set(text, tex = texture(c)); }
  let spots = spotCache.get(key);
  if (!spots) {
    outer.updateMatrixWorld(true);
    const meshes = []; outer.traverse(o => { if (o.isMesh) meshes.push(o); });
    const box = new THREE.Box3().setFromObject(outer, true), wants = [], old = ownPlates(outer, box, wants);
    spots = plateSpots(meshes.filter(o => !old.includes(o)), box, wants); spots.wants = wants;
    spotCache.set(key, spots);
  }
  for (const o of ownPlates(outer, new THREE.Box3().setFromObject(outer, true), [])) o.visible = false;
  for (const m of spots) {
    if (!m) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PLATE_W, PLATE_H, 8, 2), material({ map: tex }));
    mesh.name = 'plate'; outer.updateMatrixWorld(true);
    // the spot was measured in world space; keep it there whatever way the model itself is turned
    mesh.applyMatrix4(outer.matrixWorld.clone().invert().multiply(m)); outer.add(mesh);
  }
}

// ---- traffic: every number lives in one picture, and each car picks its cell
export const PLATE_COLS = 4, PLATE_ROWS = 16;
let atlasTex = null;
function atlas() {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  for (let i = 0; i < PLATE_COLS * PLATE_ROWS; i++) paint(g, (i % PLATE_COLS) * 256, Math.floor(i / PLATE_COLS) * 64, 256, 64, plateNumber('car' + i));
  return atlasTex = texture(c);
}
// offset into the atlas of plate number i
export const plateCell = i => { const n = i % (PLATE_COLS * PLATE_ROWS); return [(n % PLATE_COLS) / PLATE_COLS, 1 - (Math.floor(n / PLATE_COLS) + 1) / PLATE_ROWS]; };
export function trafficPlateMaterial() {
  const m = material({ map: atlas() });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iPlate;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vMapUv * vec2(${1 / PLATE_COLS}, ${1 / PLATE_ROWS}) + iPlate;`);
  };
  m.customProgramCacheKey = () => 'traffic-plate';
  return m;
}
// the same plate for a car of its own (a wreck)
export function singlePlateMaterial(i) { const map = atlas().clone(), [u, v] = plateCell(i); map.repeat.set(1 / PLATE_COLS, 1 / PLATE_ROWS); map.offset.set(u, v); return material({ map }); }
