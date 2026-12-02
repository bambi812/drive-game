// main.js - client. Phase 1: the world (terrain, road, scenery) + a cruise / fly camera to inspect it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as W from './world.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { splitCorners, modelledSteer } from './wheels.js';
import { initLobby } from './lobby.js';
import { newCar, stepCar, groundAt, placeCar, freezeCar, impulseAt, crashBounce, pushOut, syncVel, bodyPoint, settleWheels, probe as probeGround, TEST as PHYS_TEST, EXTRA as PHYS_EXTRA } from './physics.js';
import { CARS, DEFAULT_CAR, carSpec, SPEED_TRAPS, DRIFT_ZONES, DEFAULT_COS, RIMS, RACES } from './catalog.js';
import { initMap, addPlaces } from './map.js';
import { buildTown } from './town.js';
import { buildPromenade } from './promenade.js';
import { createWalker, makeCharacter } from './walker.js';
import { makeTrafficTypes } from './traffic-models.js';
import { createRealTraffic, TRAFFIC_MODELS, hullFor } from './traffic-real.js';
import { addPlates } from './plates.js';
import { createLocalTraffic, densityAt } from './local-traffic.js';
import { buildSignals } from './signals-view.js';
import { createPedestrians } from './pedestrians.js';
import { createCitizens } from './citizens.js';
import { createBreakables } from './breakables.js';
import { createWrecks } from './wrecks.js';
import { buildFrontage } from './frontage.js';
import { buildStreets } from './streets.js';
import { createPavements } from './pavements.js';
import { createInteriors } from './interiors.js';
import { SIGNALS, STOP } from './signals.js';
import { createPedestrianView } from './pedestrians-view.js';
import { EngineSound } from './engine-sound.js';
import { initHud, initDebug, speedLines } from './hud.js';
import { createFx, makeCarFx } from './fx.js';
import { newChaseState, chaseStep } from './chase-cam.js';
import { detailTextures, asphaltTextures, terrainMaterial, grassField, normalFromCanvas, grainNormal } from './visuals.js';
import { makeFoliage } from './foliage.js';
import { createLod, makeImpostor } from './lod.js';
import { createDamage } from './damage.js';
import { createGhost } from './ghost.js';
import { buildJunctions } from './junctions.js';
import { satObb, circleHull, railHit } from './collisions.js';
import { showCredits } from './credits.js';
import { initTouch, isTouch } from './touch.js';
import { showTutorial, tutorialSeen } from './tutorial.js';
import { buildScenery, fieldAt, isDesert } from './scenery.js';
import * as UI from './meta.js';
import { loadSettings, initSettings, keyName } from './settings.js';
import { initMenu } from './menu.js';

const $ = id => document.getElementById(id);            // always null-guard DOM use (elements can be removed)
const setText = (id, t) => { const e = $(id); if (e) e.textContent = t; };
const rnd = W.mulberry(20240611);
const R = (a, b) => a + (b - a) * rnd();
const clamp01 = v => Math.max(0, Math.min(1, v));
const { ROAD, BOUNDS, NX, NZ, CELL, TERRAIN, sstep, terrainH, roadAt, roadQuery } = W;

// ---------------------------------------------------------------- renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = false;        // asking the driver after every shader stalls the loading
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const FOG = 0xbfe0f5;
scene.fog = new THREE.Fog(FOG, 1300, 6200);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.8, 7000);
const canDraw = () => innerWidth > 0 && innerHeight > 0 && !document.hidden;
addEventListener('resize', () => { if (!innerWidth || !innerHeight) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (document.body.classList.contains('ingarage')) frameGarage(true); });

// sky dome: gradient + sun glow
const SUN_DIR = new THREE.Vector3(0.5, 0.68, 0.38).normalize();
const sky = new THREE.Mesh(new THREE.SphereGeometry(5500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN_DIR }, env: { value: 0 } },
  vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 v; uniform vec3 sun; uniform float env; void main(){
    float h=clamp(v.y,0.,1.); vec3 hor=vec3(.66,.82,.96), mid=vec3(.31,.60,.94), top=vec3(.11,.35,.80);
    vec3 c=mix(hor,mid,smoothstep(0.,.16,h)); c=mix(c,top,smoothstep(.12,.8,h));
    if(v.y<0.) c=mix(hor,vec3(.34,.31,.26),env);
    float s=max(dot(normalize(v),sun),0.); c+=vec3(1.,.9,.7)*pow(s,900.)*3. + vec3(1.,.85,.6)*pow(s,12.)*.18;
    gl_FragColor=vec4(c,1.); }`
}));
sky.renderOrder = -10; scene.add(sky);
// image-based lighting: capture the sky once and use it for ambient light + reflections on every PBR material (cars, glass, asphalt, paint)
const envTex = (() => { try { const es = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), sky.material.clone()); m.material.uniforms = { sun: { value: SUN_DIR }, env: { value: 1 } }; es.add(m);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(es, 0.02, 1, 200).texture; pm.dispose(); return t; } catch (e) { console.warn('env map failed', e); return null; } })();
scene.environment = envTex;

scene.add(new THREE.HemisphereLight(0xbfe3ff, 0xc9b98a, 0.55));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.7);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -180, right: 180, top: 180, bottom: -180, near: 1, far: 1000 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- procedural textures
function canvasTex(w, h, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speckle = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { const v = (Math.random() * 255) | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };
// road: u across (12 m), v along (16 m): worn lanes, dashed centre line, edge lines
const asphaltTex = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#3c3e44'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, .22);
  g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(w * .18, 0, w * .12, h); g.fillRect(w * .70, 0, w * .12, h);
  g.fillStyle = '#e9e9e2'; g.fillRect(w * .045, 0, 4, h); g.fillRect(w * .955 - 4, 0, 4, h);              // edge lines
  g.fillStyle = '#f2c230'; for (let k = 0; k < 2; k++) g.fillRect(w / 2 - 2, k * 256 + 24, 4, 112);       // dashed centre (4 m dash, 4 m gap)
});
const plainAsphaltTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#3f4147'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, .2); });
const plankTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#b98a58'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = `hsl(30,${35 + Math.random() * 15}%,${40 + Math.random() * 14}%)`; g.fillRect(0, y, w, 14); g.fillStyle = '#5b3d22'; g.fillRect(0, y + 14, w, 2); } });
const windowTex = canvasTex(64, 64, (g, w, h) => {   // one 4x4 m facade tile: wall + window
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#58759a'; g.fillRect(10, 12, 44, 40);
  g.fillStyle = '#a9d2f2'; g.fillRect(10, 12, 44, 14); g.fillStyle = '#e8eef4'; g.fillRect(31, 12, 2, 40); });
const grainTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1800, .10); });
const waterNormal = (() => { const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), im = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = x / s * 6.2832, v = y / s * 6.2832;
    const dx = Math.cos(u * 2 + Math.sin(v)) * .5 + Math.cos(u * 5 + v * 3) * .25, dy = Math.cos(v * 2 + Math.sin(u)) * .5 + Math.cos(v * 4 - u * 2) * .25, o = (y * s + x) * 4;
    im.data[o] = 128 + dx * 70; im.data[o + 1] = 128 + dy * 70; im.data[o + 2] = 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(300, 300); return t; })();

// ---------------------------------------------------------------- terrain (chunked, vertex-coloured)
const H = TERRAIN.H, D = TERRAIN.D, hAt = (i, j) => H[Math.min(NX - 1, Math.max(0, i)) + Math.min(NZ - 1, Math.max(0, j)) * NX];
const C = hex => new THREE.Color(hex);
const col = { dry: C(0x9d9a55), grass: C(0x6f9a41), grass2: C(0x467331), dark: C(0x3a7035), sand: C(0xe2cc96), wet: C(0xc9b47c), shallow: C(0xd9cc94), deep: C(0x2b8fa6), rock: C(0x8d867c), alpine: C(0x7f8f58), pale: C(0xa9a78e), city: C(0x878a85), lawn: C(0x62c24d), gravel: C(0x9c917e), stone: C(0xcfc8b8), snow: C(0xf4f7fb), desert: C(0xd8b274), desert2: C(0xc89a5c), mesa: C(0xa8603a), dock: C(0x9a968c) };
const tmp = new THREE.Color(), sand = new THREE.Color(), SPLAT = [1, 0, 0, 0];
function terrainColor(i, j, o) {
  const x = BOUNDS.x0 + i * CELL, z = BOUNDS.z0 + j * CELL, h = H[o], d = Math.min(D[o], TERRAIN.DS[o] + 1);   // gravel verges along every road
  const sx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * CELL), sz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * CELL), slope = Math.hypot(sx, sz);
  const n = W.fbm(x / 40, z / 40);
  const c = new THREE.Color().copy(col.grass).lerp(col.grass2, n).lerp(col.dry, sstep((W.fbm(x / 170 + 31, z / 170 + 7) - 0.52) / 0.18) * 0.7);
  const beach = sstep((W.seaward(x, z) + 100) / 40);
  if (beach > 0 && h < 6) c.lerp(h < 0.9 ? col.wet : col.sand, beach * (1 - sstep((h - 3.6) / 2)));
  const hi = sstep((h - 25) / 90); c.lerp(col.dark, hi * 0.55 * (0.6 + n * 0.4));
  c.lerp(col.alpine, sstep((h - 150) / 55)).lerp(col.pale, sstep((h - 215) / 45));
  const rocky = Math.max(sstep((slope - 0.5) / 0.4), sstep((h - 235 + n * 50) / 60) * 0.85);
  const lush = sstep((x - 2920) / 320);                                   // the green highlands: grass and forest right up the slopes
  if (rocky > 0) { tmp.copy(col.rock).multiplyScalar(0.7 + 0.35 * W.fbm(x / 55, z / 55) + 0.2 * W.fbm(x / 17 + 9, z / 17 + h / 60)); c.lerp(tmp, rocky * (1 - 0.82 * lush)); }   // mottled rock faces
  const snow = sstep((h - 205 + (n - 0.5) * 90) / 34) * (1 - 0.75 * sstep((slope - 0.85) / 0.5));
  if (lush > 0) { tmp.copy(col.grass).lerp(col.dark, sstep((W.fbm(x / 75 + 3, z / 75) - 0.4) / 0.2)).lerp(col.grass2, n * 0.5); c.lerp(tmp, 0.8 * lush * (1 - sstep((h - 230) / 40)));
    const crag = lush * sstep((h - 95 + (W.fbm(x / 60 + 8, z / 60) - 0.5) * 150) / 55) * sstep((slope - 0.3) / 0.4);          // bare crags break through the forest higher up
    if (crag > 0) { tmp.copy(col.rock).multiplyScalar(0.75 + 0.5 * W.fbm(x / 28, z / 28)); c.lerp(tmp, crag); } }
  const north = sstep((-z - 2600) / 650) * (1 - sstep((x - 2800) / 450)), white = north * sstep((h - 46 + (n - 0.5) * 40) / 20) * (1 - 0.7 * sstep((slope - 0.9) / 0.5));   // the far north is under snow much lower down
  const sandy = h > -0.5 ? W.dryness(x, z) : 0, dry = sandy > 0.5;
  if (sandy > 0) { sand.copy(col.desert).lerp(col.desert2, n); if (slope > 0.3 || h < 22) { tmp.copy(col.mesa).multiplyScalar(0.75 + 0.5 * W.fbm(x / 60, h / 3.5)); sand.lerp(tmp, Math.max(sstep((slope - 0.3) / 0.35), 1 - sstep((h - 12) / 10))); } c.lerp(sand, sandy); }
  if (Math.max(snow, white) > 0 && !dry) c.lerp(col.snow, Math.max(snow, white));
  const here = W.districtAt(x, z, 1.04), urban = here && ['downtown', 'shopping', 'business', 'casino', 'port', 'food'].includes(here.kind) && h > 1.5;
  const park = W.parkAt(x, z) ? 1 : 0;
  const cw = urban ? 0.92 * (1 - sstep((d - 40) / 16)) * (1 - park) : 0;          // paving hugs the streets; further back is green
  if (cw > 0) c.lerp(here.kind === 'port' ? col.dock : col.city, cw);
  if (h < 0) c.lerp(col.shallow, 1).lerp(col.deep, sstep(-h / 7));
  else if (cw <= 0) c.multiplyScalar(1 - Math.max(-0.1, Math.min(0.22, ((hAt(i + 3, j) + hAt(i - 3, j) + hAt(i, j + 3) + hAt(i, j - 3)) / 4 - h) * 0.09)));   // hollows darker, ridges lighter
  // in town the open ground is one kept lawn, not a patchwork of dry grass, gravel and earth
  if (h > 1.5 && beach <= 0 && sandy <= 0 && W.inCity(x, z)) c.lerp(tmp.copy(col.grass).lerp(col.grass2, 0.25 + n * 0.2), 1 - cw);
  if (park > 0 && h > 1.5) c.lerp(tmp.copy(col.grass2).offsetHSL(0, 0.04, 0.03 + (n - 0.5) * 0.05), park * 0.85);
  if (d > 14 && !urban) { const f = fieldAt(x, z); if (f) c.set(f.type.color).multiplyScalar(0.9 + n * 0.2); }
  if (d < 10) c.lerp(col.gravel, 1 - sstep((d - 6.6) / 3.4));
  let wP = Math.min(1, cw * 0.9);
  for (const p of W.PADS) { const k = 1 - sstep((Math.hypot(x - p.x, z - p.z) - p.r) / 4); c.lerp(col.stone, k); wP = Math.max(wP, k); }
  const wS = h < 0.2 ? 1 : (beach > 0 && h < 6 ? beach * (1 - sstep((h - 3.6) / 2)) : 0), wR = Math.max(sstep((slope - 0.5) / 0.4) * (1 - 0.85 * lush), sstep((h - 160) / 70) * 0.8 * (1 - lush), d < 10 ? 1 - sstep((d - 6.6) / 3.4) : 0);
  const wG = dry ? 0 : Math.max(0, 1 - wS - wR - wP), sum = wG + wS + wR + wP || 1; SPLAT[0] = wG / sum; SPLAT[1] = (wS + (dry ? Math.max(0, 1 - wS - wR - wP) : 0)) / (sum + (dry ? Math.max(0, 1 - wS - wR - wP) : 0)); SPLAT[2] = wR / sum; SPLAT[3] = wP / sum;
  return c;
}
const terrain = new THREE.Group(), terrainTiles = []; scene.add(terrain);
const terrMat = terrainMaterial(detailTextures());
for (let cz = 0; cz < NZ - 1; cz += 64) for (let cx = 0; cx < NX - 1; cx += 64) {
  const i1 = Math.min(cx + 64, NX - 1), j1 = Math.min(cz + 64, NZ - 1), w = i1 - cx + 1, h = j1 - cz + 1;
  const pos = new Float32Array(w * h * 3), nor = new Float32Array(w * h * 3), cl = new Float32Array(w * h * 3), sp = new Float32Array(w * h * 4), uv = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const gi = cx + i, gj = cz + j, o = gi + gj * NX, v = i + j * w;
    pos[v * 3] = BOUNDS.x0 + gi * CELL; pos[v * 3 + 1] = H[o]; pos[v * 3 + 2] = BOUNDS.z0 + gj * CELL;
    const nx = (hAt(gi - 1, gj) - hAt(gi + 1, gj)) / (2 * CELL), nz = (hAt(gi, gj - 1) - hAt(gi, gj + 1)) / (2 * CELL), l = Math.hypot(nx, 1, nz);
    nor[v * 3] = nx / l; nor[v * 3 + 1] = 1 / l; nor[v * 3 + 2] = nz / l;
    const c = terrainColor(gi, gj, o); cl[v * 3] = c.r; cl[v * 3 + 1] = c.g; cl[v * 3 + 2] = c.b; sp.set(SPLAT, v * 4);
    uv[v * 2] = pos[v * 3] / 12; uv[v * 2 + 1] = pos[v * 3 + 2] / 12;
  }
  const edge = [];                                                   // border vertices, in order round the chunk
  for (let i = 0; i < w; i++) edge.push(i); for (let j = 1; j < h; j++) edge.push(w - 1 + j * w); for (let i = w - 2; i >= 0; i--) edge.push(i + (h - 1) * w); for (let j = h - 2; j > 0; j--) edge.push(j * w);
  const arrays = [[pos, 3], [nor, 3], [cl, 3], [sp, 4], [uv, 2]].map(([a, n]) => { const out = new Float32Array((w * h + edge.length) * n); out.set(a); edge.forEach((v, k) => { for (let c = 0; c < n; c++) out[(w * h + k) * n + c] = a[v * n + c]; }); return new THREE.BufferAttribute(out, n); });
  for (let k = 0; k < edge.length; k++) arrays[0].array[(w * h + k) * 3 + 1] -= 9;     // the skirt hangs below the border
  const geos = [1, 2, 4].map(step => {
    const idx = [], cols = [], rows = [];
    for (let i = 0; i < w - 1; i += step) cols.push(i); cols.push(w - 1); for (let j = 0; j < h - 1; j += step) rows.push(j); rows.push(h - 1);
    for (let b = 0; b + 1 < rows.length; b++) for (let a = 0; a + 1 < cols.length; a++) { const v00 = cols[a] + rows[b] * w, v10 = cols[a + 1] + rows[b] * w, v01 = cols[a] + rows[b + 1] * w, v11 = cols[a + 1] + rows[b + 1] * w; idx.push(v00, v01, v10, v10, v01, v11); }
    const ring = edge.map((v, k) => k).filter(k => { const v = edge[k], i = v % w, j = (v / w) | 0; return (j === 0 || j === h - 1) ? cols.includes(i) : rows.includes(j); });
    for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; idx.push(edge[a], edge[b], w * h + a, edge[b], w * h + b, w * h + a); }
    const g = new THREE.BufferGeometry(); ['position', 'normal', 'color', 'aSplat', 'uv'].forEach((n, k) => g.setAttribute(n, arrays[k])); g.setIndex(idx); g.computeBoundingSphere(); return g;
  });
  const m = new THREE.Mesh(geos[0], terrMat); m.receiveShadow = true; terrain.add(m);
  terrainTiles.push({ mesh: m, geos, x: geos[0].boundingSphere.center.x, z: geos[0].boundingSphere.center.z });
}
function updateTerrainLod(cam, k) { for (const t of terrainTiles) { const half = 32 * CELL, d = Math.hypot(Math.max(0, Math.abs(t.x - cam.x) - half), Math.max(0, Math.abs(t.z - cam.z) - half)) / k, g = t.geos[d < 650 ? 0 : d < 1600 ? 1 : 2]; if (t.mesh.geometry !== g) t.mesh.geometry = g; } }   // distance to the tile's edge: a coarser tile cuts sharp ridges off and leaves their trees in the air// ocean: depth-aware water (shallow turquoise -> deep blue, foam bands that roll toward the shore, fresnel sky reflection, two scrolling normal layers)
const seaDepth = (() => { const d = new Uint8Array(NX * NZ); for (let k = 0; k < d.length; k++) d[k] = Math.max(0, Math.min(255, Math.round((H[k] + 6) / 9 * 255))); const tx = new THREE.DataTexture(d, NX, NZ, THREE.RedFormat, THREE.UnsignedByteType); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; return tx; })();
const waterU = { uDepth: { value: seaDepth }, uTime: { value: 0 }, uBox: { value: new THREE.Vector4(BOUNDS.x0, BOUNDS.z0, (NX - 1) * CELL, (NZ - 1) * CELL) } };
const waterMat = new THREE.MeshStandardMaterial({ color: 0x1a8fb0, transparent: true, opacity: 0.86, roughness: 0.1, metalness: 0.0, envMapIntensity: 0.7, normalMap: waterNormal, normalScale: new THREE.Vector2(0.4, 0.4) });
waterMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, waterU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform sampler2D uDepth; uniform float uTime; uniform vec4 uBox;
float wHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(wHash(i), wHash(i+vec2(1,0)), f.x), mix(wHash(i+vec2(0,1)), wHash(i+vec2(1,1)), f.x), f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  float bed = texture2D(uDepth, (vWP.xz - uBox.xy) / uBox.zw).r * 9.0 - 6.0; float dep = max(0.0, -bed);
  vec3 shallow = vec3(0.30, 0.86, 0.80), deepC = vec3(0.03, 0.26, 0.46); diffuseColor.rgb = mix(shallow, deepC, smoothstep(0.1, 7.0, dep));
  float edgeN = wNoise(vWP.xz * 0.35 + vec2(uTime * 0.05, 0.0));
  float band = sin(dep * 7.0 - uTime * 1.4 + edgeN * 6.0) * 0.5 + 0.5; float foam = smoothstep(0.7, 0.0, dep + (edgeN - 0.5) * 0.5) * (0.35 + 0.65 * band); foam += smoothstep(0.12, 0.0, dep) * 0.6; foam = clamp(foam, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), foam);
  diffuseColor.a = mix(0.34, 0.9, smoothstep(0.0, 2.2, dep)); diffuseColor.a = mix(diffuseColor.a, 0.96, foam);`)
    .replace('#include <opaque_fragment>', `float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight = mix(outgoingLight, vec3(0.62, 0.8, 0.96), fr * 0.55);
  #include <opaque_fragment>`);
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), waterMat);water.position.y = 0; scene.add(water);
let townTaken = () => false;
// grass tufts around the player/camera (only on real grass: not sand, road shoulder, city or garages)
const grass = grassField(scene, { count: 22000, cell: 1.75, height: terrainH, ok: (x, z) => {
  const h = terrainH(x, z); if (h < 1.8 || h > 140 || (z < -2800 && x < 3100) || W.isBeach(x, z) || isDesert(x, z) || townTaken(x, z) || W.districtAt(x, z) || W.pavedAt(x, z)) return false;
  if (fieldAt(x, z) || W.terrainSlope(x, z) > 0.42 || W.anyRoadDist(x, z, 12) < 9) return false;
  for (const g of W.GARAGES) if (Math.hypot(x - g.cx, z - g.cz) < 34) return false; const pd = W.PADS[0]; return Math.hypot(x - pd.x, z - pd.z) > pd.r + 8; } });

// ---------------------------------------------------------------- road + flat strips
function ribbon(pts, halfW, vScale, mat, offset = 0, closed = false) { // pts: {x,y,z,tx,tz,s}
  const n = pts.length, pos = [], uv = [], idx = [];
  pts.forEach(p => { const nx = -p.tz, nz = p.tx, tilt = (p.cross || 0) * halfW; pos.push(p.x - nx * halfW, p.y + offset - tilt, p.z - nz * halfW, p.x + nx * halfW, p.y + offset + tilt, p.z + nz * halfW); uv.push(0, p.s / vScale, 1, p.s / vScale); });
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
}
const AT = asphaltTextures(), roadMat = new THREE.MeshStandardMaterial({ map: AT.map, roughnessMap: AT.rough, roughness: 1, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const flatMat = new THREE.MeshStandardMaterial({ map: plainAsphaltTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
{ const pts = []; for (let i = 0; i <= ROAD.N; i++) { const k = i % ROAD.N; pts.push({ x: ROAD.X[k], y: ROAD.Y[k], z: ROAD.Z[k], tx: ROAD.TX[k], tz: ROAD.TZ[k], s: i * ROAD.ds }); }
  ribbon(pts, W.ROAD_HALF, 16, roadMat);
  { const n = grainNormal(2.2); n.repeat.set(8, 11); roadMat.normalMap = n; roadMat.normalScale.set(0.28, 0.28); }
  // gravel shoulders: the asphalt no longer ends in a hard cut; a rough strip blends it into the sand / grass
  const shTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#8d8372'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},${0.25 + Math.random() * 0.4})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2); } });
  const shMat = new THREE.MeshStandardMaterial({ map: shTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x97999c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
  // a verge cut into stretches: [{pts, town}]
  const stretches = list => { const out = []; let cur = null; for (const p of list) { const town = !!W.districtAt(p.x, p.z, 1.02); if (!cur || cur.town !== town) { if (cur) cur.pts.push(p); out.push(cur = { town, pts: [] }); } cur.pts.push(p); } return out.filter(r => r.pts.length > 1); };
  for (const sg of [-1, 1]) for (const r of stretches(pts.map(p => ({ x: p.x - p.tz * sg * (W.ROAD_HALF + 0.7), y: p.y, z: p.z + p.tx * sg * (W.ROAD_HALF + 0.7), tx: p.tx, tz: p.tz, s: p.s })))) ribbon(r.pts, 0.8, 6, r.town ? concreteMat : shMat, -0.015);
  // side roads: same asphalt, drawn just under the main road so junctions stay clean
  const laneMat = roadMat.clone(), vergeMat = shMat.clone(); laneMat.polygonOffsetFactor = laneMat.polygonOffsetUnits = -1.5; vergeMat.polygonOffsetFactor = vergeMat.polygonOffsetUnits = -0.5;
  const lanes = [], verges = [], paved = [], pavedMat = concreteMat.clone(); pavedMat.polygonOffsetFactor = pavedMat.polygonOffsetUnits = -0.4;
  const kerbTex = asphaltTextures(false, false), streetMat = laneMat.clone(), streets = []; streetMat.map = kerbTex.map; streetMat.roughnessMap = kerbTex.rough;
  for (const [n, lane] of W.SIDE_ROADS.entries()) { const own = !['highway', 'pass', 'ring', 'track'].includes(W.SIDE_ROADS.kinds[n]); (own ? streets : lanes).push(ribbon(lane, W.SIDE_HALF, 16, own ? streetMat : laneMat, -0.02)); for (const sg of [-1, 1]) for (const r of stretches(lane.map(p => ({ x: p.x - p.tz * sg * (W.SIDE_HALF + 0.6), y: p.y + (p.cross || 0) * sg * (W.SIDE_HALF + 0.6), cross: p.cross, z: p.z + p.tx * sg * (W.SIDE_HALF + 0.6), tx: p.tx, tz: p.tz, s: p.s })))) (r.town ? paved : verges).push(ribbon(r.pts, 0.7, 6, r.town ? pavedMat : vergeMat, -0.04)); }
  // one mesh for all side roads and one for their verges (two draw calls instead of forty)
  for (const [list, mat] of [[lanes, laneMat], [streets, streetMat], [verges, vergeMat], [paved, pavedMat]]) if (list.length) { for (const m of list) scene.remove(m); const m = new THREE.Mesh(mergeGeometries(list.map(m => m.geometry)), mat); m.receiveShadow = true; scene.add(m); } }
// intersections: one paved surface where roads meet (main loop, side roads and city avenues)
{ const mainPts = []; for (let i = 0; i <= ROAD.N; i++) { const k = i % ROAD.N; mainPts.push({ x: ROAD.X[k], y: ROAD.Y[k], z: ROAD.Z[k] }); }
  const roads = [{ pts: mainPts, half: W.ROAD_HALF, shoulder: 1.6, closed: true, rank: 3 }, ...W.SIDE_ROADS.map((pts, i) => ({ pts, half: W.SIDE_HALF, rank: W.SIDE_ROADS.kinds[i] === 'local' ? 0.5 + i / 1e5 : 1 + i / 1000 }))];
  const plain = asphaltTextures(true), asphalt = new THREE.MeshStandardMaterial({ map: plain.map, roughnessMap: plain.rough, roughness: 1, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  asphalt.normalMap = roadMat.normalMap; asphalt.normalScale.copy(roadMat.normalScale);
  buildJunctions({ scene, roads, asphalt, clear: SIGNALS.map(s => ({ x: s.x, z: s.z, r: STOP + 0.4 })), paint: new THREE.MeshStandardMaterial({ color: 0xe9e9e2, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }) }); }
// pavements with a kerb along every road inside a district, and zebra crossings where one stops at a side street
const WALKS = [], KERBS = [], pavements = createPavements();
{ const walkTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#6f7072'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 146 + Math.random() * 26 | 0; g.fillStyle = `rgb(${v},${v},${v - 5})`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 3); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x * 128 + 3, y * 128 + 122, 122, 3); } speckle(g, w, h, 14000, .16);
    for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 30, gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, `rgba(50,45,38,${0.06 + Math.random() * 0.14})`); gr.addColorStop(1, 'rgba(50,45,38,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } });
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, normalMap: normalFromCanvas(walkTex.image, 3), roughness: 0.92, side: THREE.DoubleSide }); pavements.material = walkMat; const zebraMat = new THREE.MeshStandardMaterial({ color: 0xdedfd8, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const cells = new Map(), cell = (mat, x, z) => { const k = mat + ',' + Math.floor(x / 400) + ',' + Math.floor(z / 400); let c = cells.get(k); if (!c) cells.set(k, c = { mat, pos: [], uv: [], idx: [] }); return c; };
  const quad = (c, v) => { const o = c.pos.length / 3; for (const [x, y, z] of v) { c.pos.push(x, y, z); c.uv.push(x / 2.4, z / 2.4); } c.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
  const main = []; for (let i = 0; i <= ROAD.N; i += 2) { const k = i % ROAD.N; main.push({ x: ROAD.X[k], y: ROAD.Y[k], z: ROAD.Z[k], tx: ROAD.TX[k], tz: ROAD.TZ[k] }); }
  const SHOPPY = ['downtown', 'shopping', 'business', 'casino', 'food', 'oldtown'];
  // how far from the road centre the pavement reaches at a point (0 = none): in the shop streets it runs up to the shop fronts
  const reach = (p, half) => { const d = W.districtAt(p.x, p.z, 1.02); return !d || d.kind === 'airfield' || p.y - terrainH(p.x, p.z) > 1 ? 0 : SHOPPY.includes(d.kind) ? 11.2 : half + 3.1; };
  for (const [pts, half, parking] of [[main, W.ROAD_HALF, false], ...W.SIDE_ROADS.map((p, i) => [p, W.SIDE_HALF, W.SIDE_ROADS.kinds[i]]).filter(r => r[2] !== 'ring' && r[2] !== 'track').map(([p, h, k]) => [p, h, k !== 'highway' && k !== 'pass'])]) {
    const at = (p, lat, up) => [p.x - p.tz * lat, p.y + (p.cross || 0) * lat + up, p.z + p.tx * lat], inner = half + 0.3;
    const dense = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2.6)); for (let k = 0; k < n; k++) { const f = k / n; dense.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, tx: a.tx + (b.tx - a.tx) * f, tz: a.tz + (b.tz - a.tz) * f, cross: (a.cross || 0) + ((b.cross || 0) - (a.cross || 0)) * f }); } }
    for (const p of dense) p.w = reach(p, half);
    let lastZebra = -99;
    for (const side of [-1, 1]) {
      let prev = null, walk = null, kerb = null;
      dense.forEach((p, i) => {
        const open = l => { const [x, , z] = at(p, side * l, 0); return W.anyRoadDist(x, z, 12) > 6.15; };
        let outer = 0; if (p.w > 0 && open(inner)) { outer = inner; while (outer < p.w - 0.01 && open(Math.min(p.w, outer + 0.7))) outer = Math.min(p.w, outer + 0.7); }
        const free = outer > inner + 1.3; p.edge ||= {}; p.edge[side] = outer;
        if (free && prev) { const c = cell('walk', p.x, p.z), po = prev.edge[side]; const top = [at(prev, side * inner, 0.11), at(prev, side * po, 0.11), at(p, side * inner, 0.11), at(p, side * outer, 0.11)]; quad(c, top); pavements.add(top);
          quad(c, [at(prev, side * inner, -0.05), at(prev, side * inner, 0.11), at(p, side * inner, -0.05), at(p, side * inner, 0.11)]); quad(c, [at(prev, side * po, -0.3), at(prev, side * po, 0.11), at(p, side * outer, -0.3), at(p, side * outer, 0.11)]); }
        // the pavement stops here: paint a crossing a few metres back
        if (side > 0 && !free && prev && p.w && i > 5 && i - lastZebra > 11) { const q = dense[i - 3]; lastZebra = i; if (q.w && W.anyRoadDist(q.x - q.tz * inner, q.z + q.tx * inner, 10) > 6.15 && !SIGNALS.some(s => Math.hypot(s.x - q.x, s.z - q.z) < 22)) { const c = cell('zebra', q.x, q.z), r = dense[i - 2];
            for (let l = -half + 0.6; l < half - 0.5; l += 1.2) quad(c, [at(q, l, 0.07), at(q, l + 0.55, 0.07), at(r, l, 0.07), at(r, l + 0.55, 0.07)]); } }
        if (free) { if (!walk) WALKS.push(walk = []); const [x, y, z] = at(p, side * (inner + (outer > 10 ? 1.9 : 1.1)), 0.11); walk.push({ x, y, z, ox: -p.tz * side, oz: p.tx * side, wide: outer > 10 }); } else walk = null;
        if (free) { if (!kerb) KERBS.push(kerb = { pts: [], side, half, park: parking }); kerb.pts.push(p); } else kerb = null;
        prev = free ? p : null;
      });
    }
  }
  for (const c of cells.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2)); g.setIndex(c.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, c.mat === 'walk' ? walkMat : zebraMat); m.receiveShadow = true; scene.add(m); } }
const AVY = W.ground(W.PLAZA.x, W.PLAZA.z) + 0.06;
{ const lie = (g, up) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + W.PLAZA.x, z = p.getZ(i) + W.PLAZA.z; p.setY(i, Math.max(W.ground(x, z), W.terrainH(x, z)) + up - AVY); } g.computeVertexNormals(); return g; };     // the arena lies on the land
  const plaza = new THREE.Mesh(lie(new THREE.RingGeometry(0.01, W.PLAZA.r, 72, 26).rotateX(-Math.PI / 2), 0.1), new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#44464c'; g.fillRect(0, 0, w, h); speckle(g, w, h, 8000, .2);
    g.strokeStyle = '#f2f2ee'; g.lineWidth = 6; for (const r of [60, 120, 190, 240]) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); } g.fillStyle = '#f2c230'; for (let a = 0; a < 12; a++) { g.save(); g.translate(w / 2, h / 2); g.rotate(a * Math.PI / 6); g.fillRect(122, -3, 60, 6); g.restore(); } }, false), roughness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  plaza.position.set(W.PLAZA.x, AVY, W.PLAZA.z); plaza.receiveShadow = true; scene.add(plaza);
  const rim = new THREE.Mesh(lie(new THREE.RingGeometry(W.PLAZA.r, W.PLAZA.r + 2, 72, 1).rotateX(-Math.PI / 2), 0.15), new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: .8 })); rim.position.set(W.PLAZA.x, AVY, W.PLAZA.z); scene.add(rim); }

// ---------------------------------------------------------------- geometry helpers
const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const merge = gs => mergeGeometries(gs.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }));
const dummy = new THREE.Object3D();
const lod = createLod();
let lodInfo = null;                      // geometry -> {cls, impostor}; filled once the foliage exists
const breakables = createBreakables({ scene, solids: { get: k => solids.get(k) }, sKey: (a, b) => sKey(a, b), ground: (x, z) => pavements.heightAt(x, z) ?? probeGround(x, z).y });
// wherever a plain tree or bush is planted, one of several kinds grows: mostly one kind to a street, a few others
// between; the flowering ones only in town
function mixPlants(kind, list, opts) {
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const town = kind === 'broad' ? ['broad', 'ficus', 'jacaranda', 'broad', 'flame', 'cypress', 'olive', 'ficus'] : ['bush', 'hedge', 'bougain', 'sage', 'hedge', 'bush'];
  const wild = kind === 'broad' ? ['broad', 'broad', 'broad', 'olive', 'cypress', 'ficus'] : ['bush', 'bush', 'sage'];
  const groups = new Map();
  for (const o of list) {
    const set = W.districtAt(o.x, o.z, 1.05) ? town : wild, own = hash(o.x, o.z);
    const k = set[Math.floor((own < 0.72 ? hash(Math.floor(o.x / 90), Math.floor(o.z / 90)) : hash(o.z, o.x)) * set.length)];
    let g = groups.get(k); if (!g) groups.set(k, g = []);
    g.push(k === 'jacaranda' || k === 'flame' || k === 'bougain' ? { ...o, c: 0xffffff } : o);
  }
  let first = null; for (const [k, g] of groups) first = instances(FOL[k].geo, FOL[k].mat, g, { ...opts, mixed: true }) || first;
  return first;
}
const treeSpots = new Map(), treePits = [];
function plantTrees(list) {
  return list.filter(o => {
    if (!W.districtAt(o.x, o.z, 1.05)) return true;                     // woods in the open may stand as close as they like
    const i = Math.floor(o.x / 4), j = Math.floor(o.z / 4), apart = 2.2 + 1.6 * (o.sx || 1);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const t of treeSpots.get(a * 8192 + b) || []) if (Math.hypot(t.x - o.x, t.z - o.z) < apart) {
      const trunks = solids.get(sKey(Math.floor(o.x / 16), Math.floor(o.z / 16))), k = trunks ? trunks.findIndex(q => q.r > 0 && q.r < 0.5 && Math.abs(q.x - o.x) < 0.01 && Math.abs(q.z - o.z) < 0.01) : -1;
      if (k >= 0) trunks.splice(k, 1);                                   // its trunk must not stay behind to crash into
      return false;
    }
    let l = treeSpots.get(i * 8192 + j); if (!l) treeSpots.set(i * 8192 + j, l = []); l.push(o);
    const y = pavements.heightAt(o.x, o.z); if (y !== null) treePits.push({ x: o.x, y, z: o.z });
    return true;
  });
}
function instances(geo, mat, list, { cast = true, receive = false, lod: cls0, mixed = false, cell: size = 0 } = {}) {
  if (!mixed && lodInfo?.get(geo)?.cls === 'near') list = plantTrees(list);
  if (!mixed && (geo === FOL.broad.geo || geo === FOL.bush.geo)) return mixPlants(geo === FOL.broad.geo ? 'broad' : 'bush', list, { cast, receive, lod: cls0 }); // list of {x,y,z,ry,sx,sy,sz,c,rx,rz}; big lists are split into 300 m cells so frustum culling works
  if (!list.length) return null; const cells = new Map(), info = lodInfo?.get(geo), cls = cls0 || info?.cls || 'static', imp = info?.impostor;
  const cell = size || (imp ? 340 : info?.cls === 'small' ? 420 : 480); if (size || list.length > (info ? 60 : 300)) for (const o of list) { const k = Math.floor(o.x / cell) * 4096 + Math.floor(o.z / cell); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(o); } else cells.set(0, list);
  let first = null, cc = new THREE.Color();
  const build = (g, material, sub, castIt, recv) => {
    const m = new THREE.InstancedMesh(g, material, sub.length);
    const tinted = sub.some(o => o.c !== undefined);          // one tinted instance creates the colour buffer, which starts black
    sub.forEach((o, i) => { dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); dummy.scale.set(o.sx || 1, o.sy || o.sx || 1, o.sz || o.sx || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (tinted) m.setColorAt(i, cc.set(o.c ?? 0xffffff)); });
    m.castShadow = castIt; m.receiveShadow = recv; m.computeBoundingSphere(); m.frustumCulled = true; scene.add(m); return m;
  };
  for (const sub of cells.values()) {
    const m = build(geo, mat, sub, cast, receive); first = first || m;
    if (!info) breakables.record(m, sub);          /* (not plants) */
    lod.add(m, imp ? 'near' : cls, cast);
    if (imp) lod.add(build(imp.geo, imp.mat, sub, false, false), 'far', false);     // cheap stand-in for the same trees at long range
  }
  return first;
}
const stdV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const stdVflat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
const FOL = makeFoliage();
lodInfo = new Map([...['pine', 'broad', 'palm', 'sakura', 'cypress', 'olive', 'ficus', 'jacaranda', 'flame'].map(k => [FOL[k].geo, { cls: 'near', impostor: makeImpostor(renderer, FOL[k].geo, FOL[k].mat) }]), ...['bush', 'hedge', 'bougain', 'sage'].map(k => [FOL[k].geo, { cls: 'mid' }]), ...['grass', 'flowers', 'dune', 'wheat', 'crop', 'lavender', 'rape'].map(k => [FOL[k].geo, { cls: 'small' }])]);
const dsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
// box with UVs scaled to metres (texture tile = 1/s metres); faces: 0 +x,1 -x,2 +y,3 -y,4 +z,5 -z
function boxFaces(w, h, d, faces, s = 0.25, color = '#fff') {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, pos = [], nor = [], uv = [];
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (const f of faces) for (let v = f * 6; v < f * 6 + 6; v++) { pos.push(P.getX(v), P.getY(v), P.getZ(v)); nor.push(N.getX(v), N.getY(v), N.getZ(v)); uv.push(U.getX(v) * dims[f][0] * s, U.getY(v) * dims[f][1] * s); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return paint(o, color);
}
const sideOf = (x, z) => ({ x, z });
const free = (x, z, minD) => { if (townTaken(x, z)) return false; for (const g of W.GARAGES) if (Math.hypot(x - g.cx, z - g.cz) < 30) return false; return W.anyRoadDist(x, z, minD + 5) > minD; };
const hasNeighbors = (x, z) => false;

// ---- solid props (lamps, signs, palms, buildings, villas): spatial hash of circles / boxes so the car can crash into them
const solids = new Map(), sKey = (cx, cz) => cx * 4096 + cz;
const solidPut = (cx, cz, o) => { const k = sKey(cx, cz); let a = solids.get(k); if (!a) solids.set(k, a = []); a.push(o); return [a, o]; };
const solidAdd = (x, z, r) => solidPut(Math.floor(x / 16), Math.floor(z / 16), { x, z, r, hw: 0, hd: 0 });
const railAdd = (x, z, tx, tz) => solidPut(Math.floor(x / 16), Math.floor(z / 16), { x, z, r: 0.22, hw: 0, hd: 0, rail: [tx, tz] });
const solidBox = (cx, cz, hw, hd) => { const o = { x: cx, z: cz, r: 0, hw, hd }; for (let a = Math.floor((cx - hw) / 16); a <= Math.floor((cx + hw) / 16); a++) for (let b = Math.floor((cz - hd) / 16); b <= Math.floor((cz + hd) / 16); b++) solidPut(a, b, o); };
// ---------------------------------------------------------------- BEACH: palms and umbrellas along the sandy shores
{ const list = [], ul = [], cols = [0xe94f64, 0xf2b630, 0x35a7d8, 0xf0803c, 0xd94fa8, 0x2f8f9d];
  for (let n = 0; n < 160000 && list.length < 700; n++) { const x = R(BOUNDS.x0, BOUNDS.x1), z = R(BOUNDS.z0, BOUNDS.z1), sw = W.seaward(x, z); if (sw < -75 || sw > -12) continue; const h = terrainH(x, z);
    if (h < 0.9 || h > 5 || !free(x, z, 14) || W.terrainSlope(x, z) > 0.3 || (x > -1300 && z > -1000 && rnd() < 0.75)) continue;
    const s = R(0.8, 1.25); solidAdd(x, z, 0.34 * s); list.push({ x, y: h - 0.2, z, ry: R(0, 6.3), rx: R(-0.07, 0.07), rz: R(-0.07, 0.07), sx: s, sy: s * R(0.9, 1.3), sz: s, c: new THREE.Color().setHSL(0.3, 0.1, R(0.85, 1.1)).getHex() }); }
  instances(FOL.palm.geo, FOL.palm.mat, list);
  const ug = merge([paint(new THREE.ConeGeometry(1.45, 0.62, 10).translate(0, 2.72, 0), '#ffffff')]), ugBase = merge([paint(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 6).translate(0, 1.2, 0), '#d9d9d9'), paint(new THREE.CylinderGeometry(0.16, 0.5, 0.2, 10).translate(0, 0.06, 0), '#cfbf98'), paint(new THREE.SphereGeometry(0.07, 6, 4).translate(0, 3.05, 0), '#d9d9d9')]);
  for (let n = 0; n < 60000 && ul.length < 140; n++) { const x = R(-2900, -1700), z = R(-700, 1550), sw = W.seaward(x, z); if (sw < -45 || sw > -8) continue; const h = terrainH(x, z); if (h < 0.7 || h > 4 || !free(x, z, 12)) continue;
    ul.push({ x, y: h - 0.04, z, ry: R(0, 6), rz: R(-0.06, 0.06), c: cols[(rnd() * cols.length) | 0] }); }
  instances(ug, stdV, ul); instances(ugBase, stdV, ul.map(u => ({ ...u, c: 0xffffff })));
}

// ---------------------------------------------------------------- TOWNS: buildings, lamps, road signs
const lampGeo = merge([paint(new THREE.CylinderGeometry(0.1, 0.14, 8.5, 6).translate(0, 4.25, 0), '#59616b'), paint(new THREE.BoxGeometry(2.2, 0.12, 0.12).translate(1, 8.45, 0), '#59616b'), paint(new THREE.BoxGeometry(0.7, 0.18, 0.4).translate(2, 8.35, 0), '#fff3b0')]).scale(0.8, 0.8, 0.8);
const town = buildTown({ lod, scene, R, rnd, merge, paint, instances, canvasTex, boxFaces, ribbon, roadMat, stdV, lampGeo, free, trees: FOL, solidAdd, solidBox });
townTaken = town.taken; addPlaces(town.civic);
const signals = buildSignals({ scene, merge, paint, instances, stdV, solidAdd });
const localTraffic = createLocalTraffic();     /* before the people and the streets: they need the bus stops */
const people = createPedestrians([...WALKS, ...town.park.walks], localTraffic.busStops, town.park.stands);
const wallAt = (x, z, y, over = 0) => { const ci = Math.floor(x / 16), cj = Math.floor(z / 16); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of solids.get(sKey(i, j)) || []) if (s.hw ? Math.abs(x - s.x) < s.hw && Math.abs(z - s.z) < s.hd : s.r > over && Math.hypot(x - s.x, z - s.z) < s.r) return true; return false; };
const pedestrians = createPedestrianView({ scene, merge, paint, material: stdV, peds: people,
  ground: (x, z) => pavements.heightAt(x, z) ?? probeGround(x, z).y,
  wall: wallAt });
// other cars that have been crashed into
const wrecks = createWrecks({ scene, make: (model, color) => realTraffic.make(model, color),
  parked: (x, z) => { const ci = Math.floor(x / 16), cj = Math.floor(z / 16); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of solids.get(sKey(i, j)) || []) if (s.car && Math.hypot(x - s.x, z - s.z) < s.r) return true; return false; },
  ground: (x, z) => probeGround(x, z).y,
  wall: (x, z) => { const ci = Math.floor(x / 16), cj = Math.floor(z / 16); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of solids.get(sKey(i, j)) || []) if (s.car ? false : s.hw ? Math.abs(x - s.x) < s.hw && Math.abs(z - s.z) < s.hd : s.r > 0.35 && Math.hypot(x - s.x, z - s.z) < s.r) return true; return false; } });
// meeting another car: my side is the usual collision; a hard enough knock crumples and shoves theirs too
function meetCar(c, key, car) {
  Object.assign(car, hullFor(car.model));
  const ct = hitCar(c, player.spec, car.x, car.z, car.yaw, car.vx, car.vz, car.mass, car);
  if (ct && ct.speed > 3) wrecks.strike(key, { ...car, color: TCOL[car.color % 8] }, ct);
}
// the cars people can be hit by: mine (driven, or parked while I walk) and the other players'
function carsForPeople(c) {
  const h = hullOf(), sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), driving = mode === 'drive' && !garage.open, cars = [];
  cars.push({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, hl: h.hl, hw: h.hw, vx: driving ? c.u * sy + c.v * cy : 0, vz: driving ? c.u * cy - c.v * sy : 0,
    hit: speed => { if (!driving || !c.b) return; const keep = 1 - Math.min(0.1, speed * 0.004); c.b.vel[0] *= keep; c.b.vel[2] *= keep; shake = Math.max(shake, Math.min(0.5, speed / 30)); if (au) au.crash(Math.min(0.35, speed / 60)); },
    block: driving ? (x, z, r) => { const ct = satObb(hullPose(c, h), { x, z, fx: 0, fz: 1, hl: r, hw: r }); if (ct) { ct.width = 0.5; resolveHit(c, player.spec, ct, [0, 0, 0], undefined, 0, 1); } } : null });
  for (const w of wrecks.all()) cars.push({ x: w.x, y: w.y, z: w.z, yaw: w.yaw, hl: w.hl, hw: w.hw, vx: w.vx, vz: w.vz });
  net.remotes.forEach(r => { const t = r.tgt, P = r.pos; if (!t || !P || t.ft) return; const s = Math.sin(P.yaw), k = Math.cos(P.yaw); cars.push({ x: P.x, y: P.y, z: P.z, yaw: P.yaw, ...hullFrom(r.car), vx: t.u * s + t.v * k, vz: t.u * k - t.v * s }); });
  return cars;
}
PHYS_EXTRA.height = pavements.heightAt;
const streetLife = buildStreets({ pavements, scene, merge, paint, instances, canvasTex, stdV, solidAdd, runs: KERBS, busStops: localTraffic.busStops, extra: town.driveCars, keep: [...town.civic.map(p => ({ x: p.x, z: p.z, r: 45 })), ...W.GARAGES.map(g => ({ x: g.zx, z: g.zz, r: 30 }))] });
const promenade = buildPromenade({ scene, merge, paint, canvasTex, instances, trees: FOL, solidAdd, solidBox });
instances(merge([paint(new THREE.CylinderGeometry(0.68, 0.68, 0.04, 14).translate(0, 0.012, 0), '#4e3a28'), paint(new THREE.RingGeometry(0.68, 0.86, 14).rotateX(-Math.PI / 2).translate(0, 0.045, 0), '#8f8b83')]), stdV, treePits, { cast: false, receive: true, lod: 'mid', cell: 300 });
{ const slabs = pavements.level(town.fronts, terrainH), pos = [], uv = [], idx = [];          /* shop floors level with the pavement, and a slab up to each door */
  for (const q of slabs) { const o = pos.length / 3; for (const [x, y, z] of q) { pos.push(x, y, z); uv.push(x / 2.4, z / 2.4); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, pavements.material); m.receiveShadow = true; scene.add(m); }
buildFrontage({ merge, paint, instances, stdV, solidAdd, fronts: town.fronts });
for (const p of createCitizens({ lanes: localTraffic.lanes, bays: streetLife.bays, fronts: town.fronts, wall: wallAt, away: streetLife.away }).owners) people.add(p);
localTraffic.wrecked = key => wrecks.has(key);
const interiors = createInteriors({ scene, template: promenade.template, fronts: town.fronts });
const cityLots = town.lots;
{
  // streetlights: the main loop and every road wherever it runs through a district or over a bridge
  const ll = [];
  const lamp = (p, nx, nz, off) => { const x = p.x + nx * off, z = p.z + nz * off; if (townTaken(x, z) || W.anyRoadDist(x, z, 12) < Math.abs(off) - 1.6) return; ll.push({ x, y: p.y - 0.1, z, ry: Math.atan2(nz * Math.sign(off), -nx * Math.sign(off)) }); };
  const lit = p => W.districtAt(p.x, p.z, 1.05) || W.carve(p.x, p.z) > 1.2;
  for (let s = 0; s < ROAD.L; s += 36) { const p = roadAt(s); if (lit(p)) lamp(p, -p.tz, p.tx, (s / 36 | 0) % 2 ? 7.6 : -7.6); }
  for (const pts of W.SIDE_ROADS) { let next = 12, k = 0; for (const p of pts) { if (p.s < next) continue; next = p.s + 42; if (lit(p)) lamp(p, -p.tz, p.tx, k++ % 2 ? 6.6 : -6.6); } }
  instances(lampGeo, stdV, ll); ll.forEach(l => solidAdd(l.x, l.z, 0.16));
  // road signs along the loop (panels in the city, yellow chevrons on the outside of mountain bends)
  const signG = merge([paint(new THREE.CylinderGeometry(0.06, 0.06, 3, 5).translate(0, 1.5, 0), '#8a9199'), paint(new THREE.BoxGeometry(1.6, 1.1, 0.08).translate(0, 3.2, 0), '#ffffff')]), sl = [];
  for (let i = 0; i < ROAD.N; i += 120) { const p = roadAt(i * ROAD.ds); if (W.zoneAt(p.x, p.z) === 'mountain') continue; const q = roadAt(i * ROAD.ds, 9.5); sl.push({ x: q.x, y: q.y, z: q.z, ry: Math.atan2(p.tx, p.tz) + Math.PI / 2, c: [0x2e86de, 0x2bb673, 0xffffff][(i / 120 | 0) % 3] }); }
  for (let i = 0; i < ROAD.N; i += 12) { const a = roadAt(i * ROAD.ds), b = roadAt((i + 10) * ROAD.ds); if (W.zoneAt(a.x, a.z) !== 'mountain') continue;
    const turn = a.tx * b.tz - a.tz * b.tx; if (Math.abs(turn) < 0.12) continue; const side = turn > 0 ? 1 : -1, q = roadAt(i * ROAD.ds, -side * 9);
    sl.push({ x: q.x, y: q.y, z: q.z, ry: Math.atan2(a.tx, a.tz) + Math.PI, c: 0xffcc00 }); }
  const signs = sl.filter(l => { const s = W.sideQuery(l.x, l.z, 10); return !(s.d < s.half + 1) && !townTaken(l.x, l.z); }); instances(signG, stdV, signs); signs.forEach(l => solidAdd(l.x, l.z, 0.12));
}

// ---------------------------------------------------------------- BRIDGES: deck, pillars, and tall towers with cables on the long ones
{
  const deck = [], pillar = [], tower = [], cable = [];
  for (const { pts, half } of W.BRIDGES) {
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; deck.push({ a, b, w: half * 2 + 3 }); }
    let along = 14; const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const len = cum[cum.length - 1];
    for (let i = 0; i < pts.length; i++) if (cum[i] >= along) { const p = pts[i], ground = terrainH(p.x, p.z), hh = p.y - 1.1 - ground + 1.5; along = cum[i] + 26; if (hh > 2.5 && W.roadQuery(p.x, p.z, 3).d < 3 === (half === W.ROAD_HALF)) pillar.push({ x: p.x, y: ground - 1.5 + hh / 2, z: p.z, ry: Math.atan2(p.tx, p.tz), sx: half * 1.5, sy: hh, sz: 2.4 }); }
    if (len > 190) for (const f of [0.25, 0.75]) { let i = 0; while (i < pts.length - 1 && cum[i] < len * f) i++; const p = pts[i], nx = -p.tz, nz = p.tx;
      for (const s of [-1, 1]) { const x = p.x + nx * s * (half + 2), z = p.z + nz * s * (half + 2); tower.push({ x, y: p.y + 14, z, ry: Math.atan2(p.tx, p.tz), sx: 1.6, sy: 34, sz: 2.2 }); solidAdd(x, z, 1.1);
        for (const dir of [-1, 1]) for (const reach of [28, 52, 76]) { let k = i; while (k + dir >= 0 && k + dir < pts.length && Math.abs(cum[k] - cum[i]) < reach) k += dir; const q = pts[k]; cable.push(x, p.y + 29 - reach * 0.08, z, q.x - q.tz * s * (half + 1.4), q.y, q.z + q.tx * s * (half + 1.4)); } }
      tower.push({ x: p.x, y: p.y + 30, z: p.z, ry: Math.atan2(p.tx, p.tz), sx: half * 2 + 5.6, sy: 1.8, sz: 1.8 }); }
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  if (deck.length) { const m = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.85 }), deck.length), o = new THREE.Object3D();
    deck.forEach(({ a, b, w }, i) => { o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.75, (a.z + b.z) / 2); o.lookAt(b.x, b.y - 0.75, b.z); o.scale.set(w, 1.3, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) + 0.6); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  instances(unit, new THREE.MeshStandardMaterial({ color: 0xb4b0a6, roughness: 0.9 }), pillar);
  instances(unit.clone(), new THREE.MeshStandardMaterial({ color: 0xc8452f, roughness: 0.6, metalness: 0.2 }), tower);
  if (cable.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cable, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3a3f46 }))); }
}

// ---------------------------------------------------------------- guard rails (drops and bridges), posts, overlook
{
  const postG = merge([paint(new THREE.BoxGeometry(0.12, 1, 0.12).translate(0, 0.5, 0), '#f2f2f2'), paint(new THREE.BoxGeometry(0.14, 0.2, 0.14).translate(0, 0.75, 0), '#e63946')]), ps = [];
  const drop = (i, sg) => { const q = roadAt(i * ROAD.ds, sg * 13); return ROAD.Y[i] - terrainH(q.x, q.z); };
  const flag = [new Uint8Array(ROAD.N), new Uint8Array(ROAD.N)];
  for (let i = 0; i < ROAD.N; i++) for (let k = 0; k < 2; k++) { const sg = k ? 1 : -1; if (drop(i, sg) > 2.2 || W.carve(ROAD.X[i], ROAD.Z[i]) > 1.2) flag[k][i] = 1; }
  for (let i = 0; i < ROAD.N; i += 10) for (let k = 0; k < 2; k++) { const sg = k ? 1 : -1, p = roadAt(i * ROAD.ds, sg * 7.0); if (W.zoneAt(p.x, p.z) === 'mountain' && !flag[k][i]) ps.push({ x: p.x, y: p.y, z: p.z, ry: 0 }); }
  const offLane = l => { const s = W.sideQuery(l.x, l.z, 10); return !(s.d < s.half + 0.8); };
  instances(postG, stdV, ps.filter(offLane));
  const rail = [], gp = [];
  for (let k = 0; k < 2; k++) { const sg = k ? 1 : -1; let i = 0;
    while (i < ROAD.N) { if (!flag[k][i]) { i++; continue; } let j = i; while (j < ROAD.N && flag[k][j]) j++; if (j - i > 6) { let pos = [], idx = [], n = 0;
        const flush = () => { if (n > 1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); rail.push(paint(g, '#c9ced4')); } pos = []; idx = []; n = 0; };
        for (let m = i; m < j; m++) { const p = roadAt(m * ROAD.ds, sg * 7.2); if (!offLane(p)) { flush(); continue; } pos.push(p.x, p.y + 0.55, p.z, p.x, p.y + 0.95, p.z); if (n) { const o = (n - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } n++; if (m % 2 === 0) gp.push({ x: p.x, y: p.y, z: p.z, ry: 0 }); railAdd(p.x, p.z, p.tx, p.tz); const q = roadAt((m + 0.5) * ROAD.ds, sg * 7.2); if (offLane(q)) railAdd(q.x, q.z, q.tx, q.tz); }
        flush(); }
      i = j + 1; } }
  if (rail.length) { const rm = new THREE.Mesh(merge(rail), dsMat); rm.castShadow = true; scene.add(rm); }
  instances(merge([paint(new THREE.BoxGeometry(0.14, 1.1, 0.14).translate(0, 0.55, 0), '#7d858f')]), stdV, gp);
  // side roads: guard rail wherever the ground falls away beside them
  { const gp2 = [], bar = [];
    for (const P of W.SIDE_ROADS) for (const out of [-1, 1]) {
      let prevR = null;
      for (let i = 0; i < P.length; i++) { const p = P[i], x = p.x - p.tz * out * (W.SIDE_HALF + 0.9), z = p.z + p.tx * out * (W.SIDE_HALF + 0.9), far = terrainH(p.x - p.tz * out * 12, p.z + p.tx * out * 12);
        if ((p.y - far < 3 && W.carve(p.x, p.z) <= 1.2) || W.anyRoadDist(x, z, 10) < W.ROAD_HALF + 0.6) { prevR = null; continue; }
        const cur = { x, y: p.y, z }; gp2.push({ x, y: p.y - 0.1, z, ry: 0 }); railAdd(x, z, p.tx, p.tz); if (prevR) { const n = Math.min(10, Math.ceil(Math.hypot(x - prevR.x, z - prevR.z) / 0.9)); if (n < 10) for (let k = 1; k < n; k++) railAdd(prevR.x + (x - prevR.x) * k / n, prevR.z + (z - prevR.z) * k / n, x - prevR.x, z - prevR.z); }
        if (prevR && Math.hypot(cur.x - prevR.x, cur.z - prevR.z) < 9) bar.push([prevR, cur]);
        prevR = cur; }
    }
    instances(merge([paint(new THREE.BoxGeometry(0.16, 1.05, 0.16).translate(0, 0.5, 0), '#e9ecef')]), stdV, gp2);
    if (bar.length) { const rm = new THREE.InstancedMesh(merge([paint(new THREE.BoxGeometry(0.09, 0.34, 1), '#f1f3f5')]), stdV, bar.length), o = new THREE.Object3D(); bar.forEach(([a, b], k) => { o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.75, (a.z + b.z) / 2); o.lookAt(b.x, b.y + 0.75, b.z); o.scale.set(1, 1, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); o.updateMatrix(); rm.setMatrixAt(k, o.matrix); }); rm.computeBoundingSphere(); scene.add(rm); }
  }
  // overlook at the summit: stone deck, low wall facing away from the road, binoculars, flag
  const pd = W.PADS[0], pr = roadQuery(pd.x, pd.z), toward = Math.atan2(pd.z - roadAt(pr.s).z, pd.x - roadAt(pr.s).x);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(pd.r - 1, pd.r - 1, 0.3, 40), new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.85 })); deck.position.set(pd.x, pd.h + 0.12, pd.z); deck.receiveShadow = true; scene.add(deck);
  const segs = [], posts = []; for (let a = -1.5; a <= 1.5; a += 0.075) { const ang = toward + a, x = pd.x + Math.cos(ang) * (pd.r - 2), z = pd.z + Math.sin(ang) * (pd.r - 2); posts.push({ x, y: pd.h + 0.25, z, ry: 0 });
    segs.push({ x, y: pd.h + 1.15, z, ry: -(ang + Math.PI / 2), sx: 1 }); }
  instances(merge([paint(new THREE.BoxGeometry(0.16, 1.1, 0.16).translate(0, 0.55, 0), '#8c8f94')]), stdV, posts);
  instances(merge([paint(new THREE.BoxGeometry(1.8, 0.12, 0.14), '#b9bec5')]), stdV, segs);
  const bino = merge([paint(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 6).translate(0, 0.7, 0), '#555'), paint(new THREE.BoxGeometry(0.5, 0.35, 0.8).translate(0, 1.5, 0), '#e63946')]);
  instances(bino, stdV, [{ x: pd.x + Math.cos(toward) * (pd.r - 5), y: pd.h + 0.25, z: pd.z + Math.sin(toward) * (pd.r - 5), ry: -toward }]);
  const flagG = merge([paint(new THREE.CylinderGeometry(0.07, 0.07, 9, 6).translate(0, 4.5, 0), '#ddd'), paint(new THREE.BoxGeometry(2.4, 1.3, 0.05).translate(1.3, 8.2, 0), '#ff595e')]);
  instances(flagG, stdV, [{ x: pd.x - Math.cos(toward) * 6, y: pd.h + 0.25, z: pd.z - Math.sin(toward) * 6, ry: 0.5 }]);
}

const scenery = buildScenery({ scene, rnd, merge, paint, instances, foliage: FOL, solidAdd, solidBox, taken: townTaken });
// neon signs on some city towers
{ const WORDS = ['HOTEL', 'DINER', 'MUSIC', 'PIZZA', 'ARCADE', 'GRILL', 'CINEMA', 'COFFEE'], HUES = [350, 190, 45, 290, 130, 20];
  const mats = WORDS.map((word, i) => new THREE.MeshBasicMaterial({ map: canvasTex(96, 384, (g, w, h) => { g.fillStyle = '#12141c'; g.fillRect(0, 0, w, h); const col = `hsl(${HUES[i % HUES.length]},95%,62%)`; g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = col; g.font = `bold ${Math.min(62, 340 / word.length)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...word].forEach((ch, k) => g.fillText(ch, w / 2, h * (k + 0.5) / word.length)); }, false), side: THREE.DoubleSide, toneMapped: false }));
  const plane = new THREE.PlaneGeometry(1.7, 6.8);
  const bySign = mats.map(() => []);
  cityLots.forEach((l, i) => { if (i % 3) return; const side = i % 2 ? 1 : -1; bySign[i % mats.length].push(plane.clone().translate(l.cx + side * (l.w / 2 + 1.4), l.y + 9, l.cz + l.d / 2 - 2)); });
  bySign.forEach((list, k) => { if (list.length) scene.add(new THREE.Mesh(mergeGeometries(list), mats[k])); }); }

// clouds
const clouds = new THREE.Group(); {
  const cvs = document.createElement('canvas'); cvs.width = 256; cvs.height = 128; const cg = cvs.getContext('2d');
  for (let i = 0; i < 46; i++) { const x = 40 + Math.random() * 176, y = 36 + Math.random() * 56, r = 22 + Math.random() * 30, gr = cg.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(250,252,255,.25)'); gr.addColorStop(1, 'rgba(240,247,255,0)'); cg.fillStyle = gr; cg.fillRect(x - r, y - r, r * 2, r * 2); }
  const ct = new THREE.CanvasTexture(cvs); ct.colorSpace = THREE.SRGBColorSpace;
  // all clouds are one instanced billboard (one draw call instead of 70 sprites)
  const at = [], size = [], alpha = []; for (let i = 0; i < 70; i++) { const s = R(450, 1100); size.push(s * 2, s); at.push(R(-3200, 3200), R(650, 1000), R(-3200, 3200)); alpha.push(R(0.55, 0.95)); }
  const quad = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 2)); geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(alpha), 1)); geo.instanceCount = 70;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: ct } },
    vertexShader: 'attribute vec3 aPos; attribute vec2 aSize; attribute float aAlpha; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = aAlpha; vec4 mv = viewMatrix * modelMatrix * vec4(aPos, 1.0); mv.xy += position.xy * aSize; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb, c.a * vA); if (gl_FragColor.a < 0.01) discard;\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; clouds.add(mesh);  scene.add(clouds); }

// ---------------------------------------------------------------- PHASE 2: player car, controls, camera, FX, audio, HUD
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

let damageSys = null;   // crash effects (created once the effects system exists)
const damage = { impact: (...a) => damageSys?.impact(...a), update: (...a) => damageSys?.update(...a), repair: () => damageSys?.repair(), prepare: o => damageSys?.prepare(o) };
let shownDamage = -1, tyreKey = '';
function showTyres(c) {
  const el = document.getElementById('tyres'); if (!el) return; const show = settings.tyreHeat ? 'grid' : 'none'; if (el.style.display !== show) el.style.display = show;
  const cols = c.w.map(w => (w.temp < 55 ? '#4aa8ff' : w.temp < 105 ? '#37c871' : w.temp < 130 ? '#ffb02e' : '#ff3b30')), key = cols.join(); if (key === tyreKey) return; tyreKey = key; cols.forEach((col, i) => { el.children[i].style.background = col; });
}
function showDamage() { const p = damageSys ? damageSys.percent() : 0; if (p === shownDamage) return; shownDamage = p; const el = document.getElementById('dmg'); if (el) { el.style.display = p > 0 ? 'block' : 'none'; el.textContent = 'DAMAGE ' + p + '%  ·  R / garage to repair'; el.classList.toggle('bad', p > 50); } }
const player = { id: DEFAULT_CAR, cos: { paint: '#e53935', finish: 'gloss', rims: 0, underglow: '', spoiler: 0 }, up: {}, spec: carSpec(DEFAULT_CAR), st: null, root: new THREE.Group(), body: new THREE.Group(), model: null, vis: { pitch: 0, roll: 0 } };
player.root.add(player.body); scene.add(player.root);

function procCar(color = 0xe53935) {            // instant fallback car (never waits on a model)
  const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.5, envMap: envTex }); paint.userData = { role: 'paint' };
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.55, 4.2), paint); body.position.y = 0.62;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 1.4), paint); hood.position.set(0, 0.95, 1.2);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.5, 1.9), new THREE.MeshStandardMaterial({ color: 0x1d2b3a, roughness: 0.1, metalness: 0.6, envMap: envTex })); cab.position.set(0, 1.12, -0.3);
  g.add(body, hood, cab);
  for (const [x, z] of [[-.93, 1.35], [.93, 1.35], [-.93, -1.3], [.93, -1.3]]) { const wm = new THREE.MeshStandardMaterial({ color: 0x151515 }); wm.userData = { role: 'rims', base: wm.color.clone() }; const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.26, 14).rotateZ(Math.PI / 2), wm); w.position.set(x, 0.33, z); g.add(w); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
const flips = JSON.parse(localStorage.getItem('carFlip') || '{}');   // per-car 180-degree flip (key V)
// "transmission" glass makes three.js draw the whole world a second time every frame, just to show it through one window:
// plain see-through paint looks the same from the road and costs nothing
function tintedGlass(m) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, m.color.getHex() ? 0.8 : 0.6); m.depthWrite = false; }
// normalise a loaded glTF: longest horizontal axis -> +z, scale to real length, wheels on the ground
function normalizeModel(scene3, def, flip) {
  const inner = new THREE.Group(), outer = new THREE.Group(); inner.add(scene3); outer.add(inner);
  const box = () => { outer.updateMatrixWorld(true); return new THREE.Box3().setFromObject(outer, true); };   // exact: loose boxes of rotated parts shrink the car
  let b = box(), s = b.getSize(new THREE.Vector3());
  if (s.x > s.z) { inner.rotation.y = Math.PI / 2; b = box(); s = b.getSize(new THREE.Vector3()); }
  inner.scale.setScalar(def.length / s.z); b = box(); const c = b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -b.min.y + (def.lift || 0), -c.z);
  if (def.tire) {                                              // some models carry stray geometry under the car: ground it by the lowest tyre instead
    let mn = Infinity; outer.updateMatrixWorld(true);
    outer.traverse(o => { if (o.isMesh && (Array.isArray(o.material) ? o.material : [o.material]).some(m => def.tire.test(m.name || ''))) mn = Math.min(mn, new THREE.Box3().setFromObject(o, true).min.y); });
    if (isFinite(mn)) inner.position.y -= mn - (def.lift || 0);
  }
  outer.rotation.y = (def.yaw || 0) + (flip ? Math.PI : 0);
  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = true; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m?.transmission > 0) tintedGlass(m); if (m && envTex && m.isMeshStandardMaterial) { m.envMap = envTex; m.envMapIntensity = 0.9; } }); } });
  return outer;
}
// ---- car rig: wheels become spin/steer pivots (found by geometry: small, low, outboard parts), plus glow sprites for tail / reverse / head lights
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _bx = new THREE.Box3(), _qs = new THREE.Quaternion(), _qp = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const glowSprite = (() => { const tx = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  return color => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.renderOrder = 4; return s; }; })();
// lamp glows sit on the body surface: cast a ray at each lamp position from in front of / behind the car (cached per model)
const lampZ = new Map(), _ray = new THREE.Raycaster();
function lampSurface(outer, key, x, y, dir, edge) {
  const k = `${key}|${x.toFixed(2)}|${y.toFixed(2)}|${dir}`; let z = lampZ.get(k); if (z !== undefined) return z;
  _ray.set(new THREE.Vector3(x, y, edge + dir), new THREE.Vector3(0, 0, -dir)); const hit = _ray.intersectObject(outer, true)[0];
  z = hit && Math.abs(hit.point.z - edge) < 1.2 ? hit.point.z + dir * 0.04 : edge - dir * 0.15; lampZ.set(k, z); return z;
}
function rigCar(outer, id) {
  outer.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(outer, true), size = box.getSize(new THREE.Vector3()), parts = [];
  outer.traverse(o => { if (!o.isMesh) return; _bx.setFromObject(o, true); const s = _bx.getSize(_a), c = _bx.getCenter(_b);
    if (s.y > 0.1 && s.y < 0.95 && s.z < 0.95 && s.x < 0.62 && c.y < 0.55 && Math.abs(c.x) > size.x * 0.28 && Math.abs(c.z) > size.z * 0.16) parts.push({ o, c: c.clone(), s: s.clone() }); });
  const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(outer.quaternion.clone().invert()), groups = {}, wheels = [];
  for (const p of parts) (groups[(p.c.x > 0 ? 1 : 0) + (p.c.z > 0 ? 2 : 0)] ||= []).push(p);
  for (const k in groups) { const main = groups[k].reduce((a, p) => p.s.y * p.s.z > a.s.y * a.s.z ? p : a), g = groups[k].filter(p => Math.abs(p.c.z - main.c.z) < 0.22 && Math.abs(p.c.x - main.c.x) < 0.3), ub = new THREE.Box3(); let r = 0; for (const p of g) { ub.union(_bx.setFromObject(p.o, true)); r = Math.max(r, p.s.y / 2); }   // a wheel is only what sits with its biggest part
    const piv = new THREE.Group(), cen = ub.getCenter(new THREE.Vector3()); outer.add(piv); piv.userData.wheel = true; piv.position.copy(outer.worldToLocal(cen.clone())); piv.updateMatrixWorld(true); const hub = new THREE.Group(), turned = (k & 2) ? modelledSteer(main.o) : 0; piv.add(hub); hub.updateMatrixWorld(true); for (const p of g) hub.attach(p.o); if (Math.abs(turned) > 0.07 && Math.abs(turned) < 0.6) hub.rotation.y = turned;
    wheels.push({ piv, front: (k & 2) !== 0, idx: ((k & 2) ? 0 : 2) + ((k & 1) ? 0 : 1), base: piv.position.clone(), r: Math.max(0.25, r), spin: 0 }); }
  const H = size.y, lights = { tail: [], rev: [], head: [], indL: [], indR: [] }, yb = box.min.y;
  const lamps = CARS[id]?.lamps || { head: [size.x * 0.32, H * 0.5], tail: [size.x * 0.32, H * 0.6] }, spots = [];
  for (const sx of [-1, 1]) {
    spots.push([sx > 0 ? 'indL' : 'indR', 0xffa31a, sx * (lamps.head[0] + 0.12), yb + lamps.head[1] - 0.04, 1], [sx > 0 ? 'indL' : 'indR', 0xffa31a, sx * (lamps.tail[0] + 0.1), yb + lamps.tail[1] - 0.05, -1]);
    spots.push(['tail', 0xff1a1a, sx * lamps.tail[0], yb + lamps.tail[1], -1], ['rev', 0xffffff, sx * lamps.tail[0] * 0.62, yb + lamps.tail[1] - 0.07, -1], ['head', 0xfff1cc, sx * lamps.head[0], yb + lamps.head[1], 1]); }
  const placed = spots.map(([kind, color, x, y, dir]) => ({ kind, color, x, y, z: lampSurface(outer, id, x, y, dir, dir > 0 ? box.max.z : box.min.z) }));   // all rays first: sprites cannot be ray-cast
  for (const l of placed) { const s = glowSprite(l.color); s.position.set(l.x, l.y, l.z); outer.add(s); lights[l.kind].push(s); }
  const glows = []; for (const w of wheels) { const gs = glowSprite(0xff7a2a); gs.material.opacity = 0; gs.visible = false; gs.scale.set(w.r * 1.7, w.r * 1.7, 1); gs.position.set(0, 0, 0); w.piv.add(gs); glows.push({ s: gs, idx: w.idx }); }
  outer.userData.rig = { wheels, ax, lights, glows, len: size.z, width: size.x };
  lightsRig(outer.userData.rig, false, false, 1);                    // a freshly built car starts with the right sizes (no 1 m white squares)
}
function updateRig(rig, c, S, brake, dt) {                 // local car: wheels follow the physics (own spin = real wheelspin / lockup, per-wheel steer, suspension travel)
  if (!rig) return;
  for (const w of rig.wheels) { const pw = c.w[w.idx]; _qp.setFromAxisAngle(rig.ax, pw.ang); if (w.front) { _qs.setFromAxisAngle(UP, pw.steer); w.piv.quaternion.copy(_qs).multiply(_qp); } else w.piv.quaternion.copy(_qp);
    w.piv.position.y = w.base.y - Math.max(-0.14, Math.min(0.14, pw.sus_rel || 0)); }
  rig.beam = car.lights; rig.blinkL = car.hazard || car.blink === 1; rig.blinkR = car.hazard || car.blink === -1; beam.intensity = car.lights ? 260 : 0;
  lightsRig(rig, brake, c.gear < 0, dt);
}
function updateRigRemote(rig, u, steer, brake, rev, dt) {  // remote cars: spin from their speed
  if (!rig) return;
  for (const w of rig.wheels) { w.spin += u / w.r * dt; _qp.setFromAxisAngle(rig.ax, w.spin); if (w.front) { _qs.setFromAxisAngle(UP, steer); w.piv.quaternion.copy(_qs).multiply(_qp); } else w.piv.quaternion.copy(_qp); }
  lightsRig(rig, brake, rev, dt);
}
function lightsRig(rig, brake, rev, dt) {
  const L = rig.lights, b = brake ? 1 : 0;
  for (const s of L.tail) { s.material.opacity += ((0.3 + 0.7 * b) - s.material.opacity) * Math.min(1, 25 * dt); const k = 0.26 + 0.3 * b; s.scale.set(k, k, 1); }
  for (const s of L.rev) { s.material.opacity = rev ? 0.85 : 0; s.scale.set(0.22, 0.22, 1); }
  for (const s of L.head) { s.material.opacity = rig.beam ? 0.95 : 0.22; const k = rig.beam ? 0.55 : 0.26; s.scale.set(k, k, 1); }
  const on = (performance.now() % 760) < 400;
  for (const [list, lit] of [[L.indL, rig.blinkL], [L.indR, rig.blinkR]]) for (const s of list) { s.material.opacity = lit && on ? 1 : 0; s.scale.set(0.36, 0.36, 1); }
  for (const list of [L.rev, L.indL, L.indR]) for (const s of list) if (!s.userData.broken) s.visible = s.material.opacity > 0.01;     // unlit lamps cost nothing
}
// the local car's own headlights also light the road
const beam = new THREE.SpotLight(0xfff0d0, 0, 90, 0.55, 0.7, 1.2); beam.position.set(0, 0.8, 1.6); beam.target.position.set(0, -0.6, 18); player.root.add(beam, beam.target);
const contactTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
const contactBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
contactBlob.renderOrder = 1; contactBlob.position.y = 0.045; contactBlob.scale.set(2.5, 1, 5.4); scene.add(contactBlob);
// ---- cosmetics engine: per-instance cloned materials, finish, rims, underglow, spoiler. Works for GLB cars and the fallback car.
const FINISH = { gloss: { r: 0.12, m: 0.35 }, matte: { r: 0.9, m: 0.04 }, metallic: { r: 0.3, m: 0.95 } };
const glowTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.55, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
// clone every material (cars must not share materials) and tag paint / rim materials using the per-car regexes in car-data.js.
// "solid" cars come from models that mark nearly every part see-through: everything but the glass is made opaque
function prepareModel(root, id) {
  const pc = CARS[id].paint, drop = CARS[id].drop;
  if (drop) { const gone = []; root.traverse(o => { if (o.isMesh && (drop.test(o.name) || drop.test(o.material.name || ''))) gone.push(o); }); for (const o of gone) o.parent.remove(o); }   // a painted-on ground shadow, or a see-through shell that dulls or speckles the paint
  root.traverse(o => { if (!o.isMesh) return; const arr = Array.isArray(o.material) ? o.material : [o.material];
    const out = arr.map(m => { const c = m.clone(), n = m.name || ''; if (CARS[id].solid && c.transparent && !/glass/i.test(n)) { if (c.opacity < 0.01) c.visible = false; else { c.transparent = false; c.depthWrite = true; c.opacity = 1; } } for (const t of [c.map, c.normalMap, c.roughnessMap]) if (t) t.anisotropy = 8; c.userData = { role: pc.body.test(n) ? 'paint' : pc.rims.test(n) || pc.rimPart?.test(o.name + '/' + n) ? 'rims' : '', base: c.color ? c.color.clone() : null }; if (CARS[id].flatPaint && c.userData.role === 'paint') c.map = null; return c; }); o.material = Array.isArray(o.material) ? out : out[0]; });
}
function buildSpoiler(level, mat, pos) {
  const g = new THREE.Group(), box = (w, h, d, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); };
  if (level === 1) box(1.5, 0.07, 0.28, 0, 0, 0, -0.15);
  if (level === 2) { box(1.55, 0.09, 0.42, 0, 0.04, -0.05, -0.28); box(0.06, 0.18, 0.4, -0.78, 0.1, -0.05); box(0.06, 0.18, 0.4, 0.78, 0.1, -0.05); }
  if (level === 3) { box(1.8, 0.06, 0.5, 0, 0.42, -0.1, -0.12); for (const sx of [-0.55, 0.55]) box(0.07, 0.5, 0.35, sx, 0.18, 0); for (const sx of [-0.9, 0.9]) box(0.08, 0.22, 0.55, sx, 0.42, -0.1); }
  g.position.set(0, pos.y, pos.z); return g;
}
function styleHolder(holder, id, cos) {
  const def = CARS[id] || CARS[DEFAULT_CAR], ud = holder.userData; cos = cos || DEFAULT_COS; ud.cos = cos; const f = FINISH[cos.finish] || FINISH.gloss;
  holder.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { const r = m.userData && m.userData.role;
    if (r === 'paint') { m.color.set(cos.paint); m.roughness = f.r; m.metalness = f.m; if (m.clearcoat !== undefined) m.clearcoat = cos.finish === 'matte' ? 0 : 1; }
    else if (r === 'rims' && m.userData.base) { if (cos.rims > 0) m.color.set(RIMS[cos.rims].color); else m.color.copy(m.userData.base); } }); });
  if (cos.underglow) {                                                                         // underglow: additive glow plane under the car
    if (!ud.glow) { ud.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })); ud.glow.renderOrder = 3; }
    ud.glow.scale.set(2.9, 1, (def.length || 4.3) + 1.4); ud.glow.position.y = 0.07; ud.glow.material.color.set(cos.underglow); if (!ud.glow.parent) holder.add(ud.glow);
  } else if (ud.glow && ud.glow.parent) ud.glow.parent.remove(ud.glow);
  if (!ud.spoilerMat) ud.spoilerMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });
  ud.spoilerMat.color.set(cos.paint); ud.spoilerMat.roughness = f.r + 0.15; ud.spoilerMat.metalness = f.m;
  if (ud.spoilerLevel !== cos.spoiler || (ud.spoiler && !ud.spoiler.parent && cos.spoiler)) { if (ud.spoiler && ud.spoiler.parent) ud.spoiler.parent.remove(ud.spoiler); ud.spoiler = cos.spoiler ? buildSpoiler(cos.spoiler, ud.spoilerMat, def.paint.spoiler) : null; ud.spoilerLevel = cos.spoiler; }
  if (ud.spoiler && !ud.spoiler.parent) holder.add(ud.spoiler);
}const rawModels = {}, loading = {};
// shows the procedural fallback instantly, swaps in the real glTF when it arrives; never blocks, safe for any holder (player or remote)
function fillCar(holder, id, cos) {
  const def = CARS[id] || CARS[DEFAULT_CAR], token = {}; holder.userData.token = token; holder.userData.rig = null; holder.userData.cos = cos || DEFAULT_COS; holder.clear();   // the car gets the paint asked for, not the previous car's
  const fallback = () => { holder.add(procCar()); styleHolder(holder, id, cos); };       // only if there is no model, or it failed to load
  if (!def.model) return fallback();
  const apply = raw => { if (holder.userData.token !== token) return; if (!raw) return fallback(); const mdl = raw.clone(true); prepareModel(mdl, id); const nm = normalizeModel(mdl, def, flips[id]); rigCar(nm, id); addPlates(nm, id, holder === player.body ? (net.name || 'driver') : (holder.userData.plate || id)); holder.clear(); holder.add(nm); holder.userData.rig = nm.userData.rig; if (holder === player.body) damage.prepare(holder); if (holder === player.body) contactBlob.scale.set(nm.userData.rig.width * 1.25, 1, nm.userData.rig.len * 1.12); styleHolder(holder, id, holder.userData.cos); };
  if (rawModels[id]) apply(rawModels[id]); else loadRaw(id).then(apply);
}
function loadRaw(id) {                                   // cached promise of the raw glTF scene
  const def = CARS[id]; if (!def || !def.model) return Promise.resolve(null); if (rawModels[id]) return Promise.resolve(rawModels[id]);
  return loading[id] || (loading[id] = new Promise(res => loader.load(def.model, g => { if (def.split) splitCorners(g.scene, def.split); rawModels[id] = g.scene; delete loading[id]; res(g.scene); }, undefined, e => { delete loading[id]; console.warn('model load failed (fallback kept):', id, e); res(null); })));
}
// car models are downloaded only when needed: your own car, and other drivers' cars when they are near (see netFrame)
function setCarModel(id) { fillCar(player.body, id, player.cos); player.model = player.body; }
function chooseCar(id, up) { damage.repair(); player.id = id; player.up = up || {}; player.spec = carSpec(id, player.up); setCarModel(id); setText('carname', CARS[id].name); if (window.__netReady) sendCar(); }
window.__chooseCar = chooseCar;
let walker = null;                       // set once the walking character exists (getting out of the car)
function respawn(s, keepSpeed) {
  announceTeleport(); const p = roadAt(s), c = newCar(p.x, p.z, Math.atan2(p.tx, p.tz)); if (keepSpeed && player.st) { c.u = player.st.u; } player.st = c; camS.yaw = c.yaw; if (window.__resetFx) window.__resetFx(); damage.repair();
}
const camS = { mode: 1, yaw: 0, orbitYaw: 0, orbitPitch: 0, drag: false, fov: 60, idle: 9, back: 1 };
chooseCar(CARS[localStorage.getItem('lastCar')] ? localStorage.getItem('lastCar') : DEFAULT_CAR); startAt(W.SPAWN);   // start with the car used last time
function startAt({ x, z, yaw }) { announceTeleport(); player.st = newCar(x, z, yaw); camS.yaw = yaw; if (window.__resetFx) window.__resetFx(); damage.repair(); }

// ---- input
const prefs = loadSettings();
// switches of the car itself (key bindings in the Settings screen)
const car = { engine: true, lights: false, blink: 0, hazard: false, park: false, cruise: 0 };
let lookBack = 0;
const keys = {}, inp = { throttle: 0, brake: 0, steer: 0, handbrake: false }; let steerRaw = 0;
const SPOTS = [['Downtown', 0, -150], ['Shopping District', 60, 720], ['Old Market Promenade', -722, 420], ['The Port', -100, 1800], ['The Strip', 2560, -690], ['Summit', -950, -2300], ['Snow Village', -40, -3330], ['Dragon Pass', -1010, -2850], ['Green Highlands', 3700, -1300], ['Palm Resort', -2300, 370], ['Mirror Lake', 520, -1270], ['Speedway', 2020, 1470]];   // same names as on the map
let mode = 'drive', fly = { yaw: 0, pitch: -0.2 };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (lobby?.isOpen()) { if (e.code === 'Escape') { e.preventDefault(); lobby.escape(); } return; }   // the lobby takes the keyboard
  if (e.code === 'Escape') { e.preventDefault(); if (e.repeat) return;                          // Esc closes whatever is open, otherwise opens the menu
    if (document.body.classList.contains('photo')) photoMode(false); else if (garage.open) closeGarage(); else if (mapUI.isOpen()) mapUI.toggle(); else if (UI.leaderboardOpen()) UI.toggleLeaderboard(); else menu.toggle(); return; }
  const K = prefs.keys;
  if (e.code === K.map) { if (!e.repeat && !garage.open) { menu.close(); releaseKeys(); mapUI.toggle(); } return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat || menu.isOpen()) return; keys[e.code] = true; initAudio();
  if (e.code === prefs.keys.onFoot && !garage.open && mode !== 'fly') { toggleFoot(); return; }
  if (mode === 'drive' && !garage.open) carSwitch(e.code);
});
// one press = one switch
function carSwitch(code) {
  const K = prefs.keys, s = prefs.s, say = (text, on) => UI.toast(text + (on === undefined ? '' : on ? ' ON' : ' OFF'), 'blue');
  const flip = (name, label) => { s[name] = !s[name]; settingsUI.save(); settingsUI.refresh(); say(label, s[name]); };
  if (code === K.engine) { car.engine = !car.engine; say('Engine', car.engine); }
  else if (code === K.lights) { car.lights = !car.lights; say('Headlights', car.lights); }
  else if (code === K.blinkLeft) car.blink = car.blink === 1 ? 0 : 1;
  else if (code === K.blinkRight) car.blink = car.blink === -1 ? 0 : -1;
  else if (code === K.hazards) car.hazard = !car.hazard;
  else if (code === K.leaveRace) leaveRace();
  else if (code === K.interact) interact();
  else if (code === K.parkBrake) { car.park = !car.park; say('Parking brake', car.park); }
  else if (code === K.cruise) { car.cruise = car.cruise || player.st.u < 5 ? 0 : player.st.u; say(car.cruise ? 'Cruise ' + Math.round(car.cruise * 3.6) + ' km/h' : 'Cruise OFF'); }
  else if (code === K.gearbox) { s.manual = !s.manual; settingsUI.save(); settingsUI.refresh(); say(s.manual ? 'Manual gearbox' : 'Automatic gearbox'); }
  else if (code === K.shiftUp && s.manual) inp.shiftReq = 1;
  else if (code === K.shiftDown && s.manual) inp.shiftReq = -1;
  else if (code === K.abs) flip('abs', 'ABS');
  else if (code === K.tcs) flip('tcs', 'Traction control');
  else if (code === K.esc) flip('esc', 'Stability control');
  else if (code === K.countersteer) flip('countersteer', 'Steering assist');
  else if (code === K.camera) camS.mode = (camS.mode + 1) % 4;
  else if (code === K.reset && !race.id) placeOnRoad(player.st.x, player.st.z);
}
addEventListener('keyup', e => { keys[e.code] = false; });
const releaseKeys = () => { for (const k in keys) keys[k] = false; };
addEventListener('blur', releaseKeys); document.addEventListener('visibilitychange', releaseKeys);
addEventListener('contextmenu', e => { if (!(e.target && e.target.tagName === 'INPUT')) e.preventDefault(); });   // the browser's right-click menu swallowed key releases (car kept driving)
addEventListener('pointerdown', initAudio);
renderer.domElement.addEventListener('mousedown', () => { camS.drag = true; }); addEventListener('mouseup', () => { camS.drag = false; });
addEventListener('mousemove', e => {
  if (!e.buttons) camS.drag = false;                                  // button released outside the window
  if (!camS.drag) return;
  if (garage.open) { garage.az -= e.movementX * 0.006; garage.el = Math.max(0.03, Math.min(1.2, garage.el + e.movementY * 0.004)); return; }
  if (mode === 'fly') { fly.yaw -= e.movementX * 0.004; fly.pitch = Math.max(-1.5, Math.min(1.5, fly.pitch - e.movementY * 0.004)); }
  else if (mode === 'foot') { walker.camYaw -= e.movementX * 0.005; walker.camPitch = Math.max(-0.35, Math.min(1.1, walker.camPitch + e.movementY * 0.004)); }
  else { camS.idle = 0; camS.orbitYaw = shortAng(camS.orbitYaw - e.movementX * 0.006); camS.orbitPitch = Math.max(-0.3, Math.min(0.9, camS.orbitPitch + e.movementY * 0.005)); }
});
function readInput(dt) {
  const K = prefs.keys, s = prefs.s, down = a => !!keys[K[a]];
  inp.throttle = (down('throttle') || keys.ArrowUp) ? 1 : 0; inp.brake = (down('brake') || keys.ArrowDown) ? 1 : 0;
  const want = ((down('left') || keys.ArrowLeft || touch?.left) ? 1 : 0) - ((down('right') || keys.ArrowRight || touch?.right) ? 1 : 0);     // + = left
  const calm = 1 / (1 + Math.abs(player.st?.u || 0) / 48);                       // the faster you go, the gentler a key press turns the wheel
  const rate = (want === 0 ? 6.5 : (Math.sign(want) === Math.sign(steerRaw) || steerRaw === 0 ? 5 * calm : 9)) * s.steerSens;
  steerRaw += Math.max(-rate * dt, Math.min(rate * dt, want - steerRaw)); inp.steer = steerRaw;
  inp.handbrake = down('handbrake') || car.park;
  if (touch) { if (touch.gas) inp.throttle = 1; if (touch.brake) inp.brake = 1; if (touch.hb) inp.handbrake = true; }
  inp.arcade = s.arcade; inp.abs = s.abs; inp.tcs = s.tcs; inp.esc = s.esc; inp.cs = s.countersteer; inp.assist = s.esc; inp.manual = s.manual; inp.engineOff = !car.engine; inp.heat = s.tyreHeat; inp.launch = s.launchControl;
  readPad();
  if (car.cruise) { if (inp.brake > 0.05 || inp.handbrake || !car.engine) car.cruise = 0; else if (inp.throttle < 0.05) inp.throttle = Math.max(0, Math.min(1, (car.cruise - player.st.u) * 0.35 + 0.15)); }
  if (race.id && race.state === 'countdown') { inp.throttle = 0; inp.brake = 0; inp.handbrake = true; }               // hold the car on the grid
}

// ---- skid marks: one continuous soft-edged ribbon per wheel (ring buffer of quads), tread texture, alpha by slip intensity, slow fade
const SK = 4000, skPos = new Float32Array(SK * 4 * 3).fill(-1e5), skUv = new Float32Array(SK * 4 * 2), skInfo = new Float32Array(SK * 4 * 2), skIdx = new Uint32Array(SK * 6); for (let i = 0; i < SK; i++) skIdx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
const skGeo = new THREE.BufferGeometry(); skGeo.setAttribute('position', new THREE.BufferAttribute(skPos, 3)); skGeo.setAttribute('uv', new THREE.BufferAttribute(skUv, 2)); skGeo.setAttribute('aInfo', new THREE.BufferAttribute(skInfo, 2)); skGeo.setIndex(new THREE.BufferAttribute(skIdx, 1));
const treadTex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(6, y, w - 12, 3); } for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .35})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
const skMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: { value: 0 }, tex: { value: treadTex } },
  vertexShader: 'attribute vec2 aInfo; varying vec2 vUv; varying vec2 vInfo; void main(){ vUv=uv; vInfo=aInfo; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float uT; uniform sampler2D tex; varying vec2 vUv; varying vec2 vInfo; void main(){ float age=uT-vInfo.y; float fade=1.-smoothstep(30.,80.,age); float edge=smoothstep(0.,.28,vUv.x)*smoothstep(1.,.72,vUv.x); float tr=texture2D(tex,vUv).r; float a=edge*vInfo.x*fade*(.5+.5*tr)*.85; if(a<.01) discard; gl_FragColor=vec4(vec3(.025),a); }' });
const skMesh = new THREE.Mesh(skGeo, skMat); skMesh.frustumCulled = false; skMesh.renderOrder = 2; scene.add(skMesh);
let skN = 0; const skLast = [null, null, null, null];
function skidTo(k, x, z, y, on, inten = 1) {
  if (!on) { skLast[k] = null; return; }
  const l = skLast[k]; if (!l) { skLast[k] = { x, z, y, len: 0, nx: 0, nz: 0, i: 0, has: false }; return; }
  const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < 0.2) return; if (d > 6) { skLast[k] = { x, z, y, len: 0, nx: 0, nz: 0, i: 0, has: false }; return; }
  const nx = -dz / d * 0.15, nz = dx / d * 0.15, px = l.has ? l.nx : nx, pz = l.has ? l.nz : nz, q = skN % SK, o = q * 12, u = q * 8, L0 = l.len / 0.55, L1 = (l.len + d) / 0.55; skN++;
  skPos.set([l.x - px, l.y + 0.035, l.z - pz, l.x + px, l.y + 0.035, l.z + pz, x - nx, y + 0.035, z - nz, x + nx, y + 0.035, z + nz], o);
  skUv.set([0, L0, 1, L0, 0, L1, 1, L1], u); skInfo.set([l.i, t, l.i, t, inten, t, inten, t], u);
  skGeo.attributes.position.needsUpdate = skGeo.attributes.uv.needsUpdate = skGeo.attributes.aInfo.needsUpdate = true; skLast[k] = { x, z, y, len: l.len + d, nx, nz, i: inten, has: true };
}
// ---- effects: soft particles (smoke / dust / spray), grains, sparks, ruts - see fx.js. All emitters are fed from the per-wheel physics.
const FX = createFx({ scene, camera, groundAt, sun, sea: W.SEA || 0 }), carFxState = makeCarFx(FX);
window.__resetFx = () => { FX.reset(); carFxState.resetDirt(); };
const dustCol = new THREE.Color(), baseCol = new THREE.Color();
function setDirt(v, col) { baseCol.set((player.body.userData.cos || player.cos).paint); if (garage.open) v = 0; /* the colour on show: in the garage it may be a preview or another car */ dustCol.setRGB(col[0], col[1], col[2]); player.body.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m && m.userData && m.userData.role === 'paint') m.color.copy(baseCol).lerp(dustCol, v * 0.55); }); }); }
function carFx(c, S, dt) {
  contactBlob.position.set(c.x, groundAt(c.x, c.z) + 0.045, c.z); contactBlob.rotation.y = c.yaw; contactBlob.visible = !c.air || c.y - groundAt(c.x, c.z) < 2;
  carFxState.update(c, S, inp, dt, t, { skidTo, au, rig: player.body.userData.rig, setDirt });
}
function updateFx(dt) { FX.update(dt, t); skMat.uniforms.uT.value = t; }
// F3: force vectors per wheel (green = load, red = longitudinal, blue = lateral), drawn only while the debug panel is open
const dbgV = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false })); dbgV.frustumCulled = false; dbgV.renderOrder = 20; dbgV.visible = false; scene.add(dbgV);
dbgV.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3 * 6), 3)); dbgV.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * 3 * 6), 3));
function updateDbgVectors(c) {
  dbgV.visible = !!(dbg && dbg.isOn()) && !!c.w; if (!dbgV.visible) return; const P = dbgV.geometry.attributes.position.array, C = dbgV.geometry.attributes.color.array; let o = 0;
  const seg = (a, b, col) => { P.set(a, o); P.set(b, o + 3); C.set(col, o); C.set(col, o + 3); o += 6; };
  c.w.forEach(w => { if (!w.hit) { for (let k = 0; k < 3; k++) seg([0, -1e4, 0], [0, -1e4, 0], [0, 0, 0]); return; } const p = [w.cx, w.cy + 0.05, w.cz], k = 1 / 6000;
    seg(p, [p[0] + w.nrm[0] * w.N * k, p[1] + w.nrm[1] * w.N * k, p[2] + w.nrm[2] * w.N * k], [0.2, 1, 0.3]); seg(p, [p[0] + w.Fg[0] * w.Fx * k, p[1] + w.Fg[1] * w.Fx * k, p[2] + w.Fg[2] * w.Fx * k], [1, 0.25, 0.2]); seg(p, [p[0] + w.Lg[0] * w.Fy * k, p[1] + w.Lg[1] * w.Fy * k, p[2] + w.Lg[2] * w.Fy * k], [0.3, 0.5, 1]); });
  dbgV.geometry.attributes.position.needsUpdate = dbgV.geometry.attributes.color.needsUpdate = true;
}
// ---- audio (WebAudio, created on first user gesture): engine model per car (engine-sound.js) + tyre squeal, wind, road noise
let AC = null, au = null, audioMaster = null;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); const master = AC.createGain(); master.gain.value = 0.7 * settings.volume; master.connect(AC.destination); audioMaster = master; au = new EngineSound(AC, master); au.setCar(CARS[player.id].snd); }
  catch (e) { console.warn('audio unavailable', e); AC = null; au = null; }
}
function updateAudio(c, S, t) {
  if (!au || !AC) return; au.setCar(CARS[player.id].snd);
  const thr = inp.throttle || (c.gear < 0 ? inp.brake : 0); let sq = 0; for (const w of c.w) if (w.hit && (w.kind === 'road' || w.kind === 'wood') && (w.slipN || 0) > 0.75) sq = Math.max(sq, Math.min(0.5, ((w.slipN - 0.75) * 0.22) * Math.min(1, (Math.hypot(w.vx || 0, w.vy || 0) + Math.abs(w.sv || 0)) / 6)));   // squeal per wheel, from its own slip
  au.update(c, S, thr, t, sq);
  au.bus.gain.setTargetAtTime(car.engine || c.kmh > 6 ? settings.engineVol : 0, AC.currentTime, 0.2); updateHorn();
}
// ---- HUD + drift tracker
const drift = { score: 0, combo: 1, t: 0, idle: 0, best: 0 };
let wasLaunching = false;
function updateDrift(c, dt) {
  if (c.launch && !wasLaunching) UI.toast('Launch control: release the brake to go', 'orange'); wasLaunching = !!c.launch;
  const drifting = !c.air && c.kmh > 35 && Math.abs(c.slip) > 12;
  if (drifting) { drift.t += dt; drift.idle = 0; drift.combo = 1 + Math.floor(drift.t / 2); drift.score += dt * c.kmh * 0.2 * Math.min(Math.abs(c.slip), 60) / 30 * drift.combo; }
  else if (drift.score > 0) { drift.idle += dt; if (drift.idle > 1.2) bankDrift(); }
  setText('drift', drift.score > 1 ? `DRIFT  ${Math.abs(c.slip).toFixed(0)}\u00B0   x${drift.combo}   ${Math.round(drift.score)}` : '');
}
// a finished drift is banked with a short flourish; hitting something loses it
function driftFlash(text, bad) { const el = $('banked'); if (!el) return; el.textContent = text; el.className = bad ? 'bad' : ''; void el.offsetWidth; el.classList.add('show'); }
function bankDrift() { const n = Math.round(drift.score); if (n >= 20) { drift.best = Math.max(drift.best, n); driftFlash('BANKED  +' + n.toLocaleString()); } drift.score = 0; drift.t = 0; drift.combo = 1; drift.idle = 0; }
function failDrift() { if (drift.score < 20 && !zoneScore) return; driftFlash('DRIFT LOST', true); drift.score = 0; drift.t = 0; drift.combo = 1; zoneScore = ''; UI.setZoneHud(''); net.sock?.emit('driftfail'); }
let zoneScore = '', zoneHintAt = 0;
// where is the nearest drift zone: name, distance and an arrow relative to where the car is heading
function driftZoneHint(c, now) {
  if (now - zoneHintAt < 250) return; zoneHintAt = now; const el = $('dzone'); if (!el) return;
  let best = null, bd = 700; for (const z of DRIFT_ZONES) { const p = W.roadAt(z.s0), d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = { z, p }; } }
  if (!best || race.id || zoneScore) { el.style.display = 'none'; return; }
  const rel = shortAng(Math.atan2(best.p.x - c.x, best.p.z - c.z) - c.yaw), arrow = Math.abs(rel) < 0.5 ? '\u2191' : Math.abs(rel) > 2.6 ? '\u2193' : rel > 0 ? '\u2190' : '\u2192';
  el.style.display = 'block'; el.textContent = bd < 30 ? `DRIFT ZONE: ${best.z.name}` : `Drift zone ${best.z.name}  ${Math.round(bd / 10) * 10} m  ${arrow}`;
}
function updateHud(c, S) { hud.draw(c, S, { thr: inp.throttle, abs: settings.abs, tcs: settings.tcs, esc: settings.esc, manual: settings.manual, car, boost: S.turbo ? c.boost : 0 }, performance.now()); }

// ---- camera
// GTA-style third person. modes (C): 0 close, 1 medium, 2 far, 3 first person. Fixed-distance follow (chase-cam.js), a heading that trails the car, free look with the mouse held (drifts back once you drive on), ground and building collision, impact shake, look-back (B)
const chase = newChaseState();
function chaseCamera(c, dt) {
  const m = camS.mode, sp = Math.abs(c.u), slip = Math.atan2(c.v, Math.max(sp, 4));
  const slideSwing = sp > 6 ? Math.max(-0.4, Math.min(0.4, -Math.sign(slip) * Math.max(0, Math.abs(slip) - 0.22) * 0.7)) : 0;   // swing only in a real drift (> 12 degrees): ordinary cornering does not move the view
  const step = chaseStep(chase, { y: c.y, kmh: c.kmh }, m, dt), cam = { ...step, dist: step.dist * settings.camDist, height: step.height * settings.camHeight, fov: step.fov + settings.fov };
  lookBack += ((keys[prefs.keys.lookBack] ? 1 : 0) - lookBack) * (1 - Math.exp(-9 * dt));
  const want = c.yaw + slideSwing * (m < 3 ? 1 : 0.2), d = Math.atan2(Math.sin(want - camS.yaw), Math.cos(want - camS.yaw));
  camS.yaw += d * (1 - Math.exp(-(camS.drag ? 0 : (c.u < -1 ? 1.8 : 5.5)) * dt));
  camS.idle = camS.drag ? 0 : camS.idle + dt;
  if (camS.idle > 1.4 && sp > 2) { camS.orbitYaw *= Math.exp(-2.4 * dt); camS.orbitPitch *= Math.exp(-2.4 * dt); }      // parked, the view stays where you left it
  const ang = camS.yaw + camS.orbitYaw + lookBack * Math.PI, fx = Math.sin(ang), fz = Math.cos(ang);
  shake *= Math.exp(-5 * dt);                                  // the view only shakes when something is hit: never from the road
  const sh = shake * 0.3 * settings.camShake, nx = (Math.sin(t * 61) + Math.sin(t * 37.3)) * 0.5 * sh, ny = (Math.sin(t * 53.1) + Math.cos(t * 29)) * 0.5 * sh;
  if (m >= 3) {                                              // first person: rigidly attached, slight lag in orientation
    const s0 = Math.sin(c.yaw), c0 = Math.cos(c.yaw), fwd = 0.45, hgt = 1.28;
    camera.position.set(c.x + s0 * fwd + nx, c.y + hgt + ny, c.z + c0 * fwd); const ly = c.yaw + camS.orbitYaw + lookBack * Math.PI; camera.lookAt(camera.position.x + Math.sin(ly) * 30, camera.position.y - 0.1 + camS.orbitPitch * 2, camera.position.z + Math.cos(ly) * 30);
  } else {
    const tx = c.x - fx * cam.dist, tz = c.z - fz * cam.dist, ty = Math.max(cam.y + cam.height + camS.orbitPitch * 6, groundAt(tx, tz) + 0.9);
    // keep the camera out of buildings: march from the car toward the camera and stop short of solid props
    let back = 1;
    for (let k = 1; k <= 8; k++) { const f = k / 8, px = c.x + (tx - c.x) * f, pz = c.z + (tz - c.z) * f, arr = solids.get(sKey(Math.floor(px / 16), Math.floor(pz / 16))); if (!arr) continue; let hit = false; for (const o of arr) { if (o.hw) { if (Math.abs(px - o.x) < o.hw + 0.3 && Math.abs(pz - o.z) < o.hd + 0.3) { hit = true; break; } } } if (hit) { back = Math.max(0.18, f - 0.14); break; } }
    camS.back += (back - camS.back) * (1 - Math.exp(-(back < camS.back ? 9 : 1.2) * dt)); back = camS.back;     // glide in quickly, ease out slowly: no jumping past building corners
    camera.position.set(c.x + (tx - c.x) * back + nx, cam.y + (ty - cam.y) * back + ny, c.z + (tz - c.z) * back);
    const ahead = (2.4 + cam.ahead) * (1 - lookBack * 2); camera.lookAt(c.x + fx * ahead, cam.y + 1.4, c.z + fz * ahead);
  }
  camS.fov = cam.fov; if (Math.abs(camera.fov - camS.fov) > 0.05) { camera.fov = camS.fov; camera.updateProjectionMatrix(); }
}
// ---- PHASE 3: networking, remote players, AI traffic, speed traps / drift zones
const net = { sock: null, id: null, joined: false, remotes: new Map(), sendT: 0, traf: [], trafOn: true, trafMax: 30, rxT: 0 };
// which traffic cars this player sees: none during a race, otherwise the chosen number, spread along the whole road
const trafficShown = T => net.trafOn && !race.id && (T.i * 31) % 48 < net.trafMax;
const wrapS = d => { d = ((d % W.ROAD_LEN) + W.ROAD_LEN) % W.ROAD_LEN; return d > W.ROAD_LEN / 2 ? d - W.ROAD_LEN : d; };
const shortAng = d => Math.atan2(Math.sin(d), Math.cos(d));
const labelTex = (text, color) => canvasTex(512, 128, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h - 14, w, 14); g.fillStyle = '#fff'; g.font = 'bold 64px system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 - 4); }, false);
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = 'bold 30px system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(text, 128, 32); g.fillStyle = '#fff'; g.fillText(text, 128, 32);   // canvas text: no HTML, safe for any name
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(4.4, 1.1, 1); s.renderOrder = 10; return s;
}
function addRemote(p) {
  if (net.remotes.has(p.id) || p.id === net.id) return;
  const holder = new THREE.Group(), body = new THREE.Group(), root = new THREE.Group(); root.add(body); scene.add(root);
  const tag = nameTag(p.name); tag.position.y = 2.7; root.add(tag);
  net.remotes.set(p.id, { id: p.id, name: p.name, car: p.car, cos: p.cos, root, body, tag, tgt: null, pos: null, pitch: 0, roll: 0, needsModel: true }); refreshPlayers();
}
function removeRemote(id) { const r = net.remotes.get(id); if (!r) return; scene.remove(r.root); if (r.man) scene.remove(r.man.root); net.remotes.delete(id); refreshPlayers(); }
// another driver who got out: their character walks about while their car stays parked
function remoteWalker(r, dt, k) {
  const ft = r.tgt.ft;
  if (!ft) { if (r.man?.root.parent) scene.remove(r.man.root); r.foot = null; return; }
  r.man ||= makeCharacter({ paint, merge, tag: nameTag(r.name) });
  if (!r.man.root.parent) scene.add(r.man.root);
  const Q = r.foot ||= { x: ft[0], y: ft[1], z: ft[2], yaw: ft[3] }, jump = Math.hypot(ft[0] - Q.x, ft[2] - Q.z) > 8, m = jump ? 1 : k;
  Q.x += (ft[0] - Q.x) * m; Q.y += (ft[1] - Q.y) * m; Q.z += (ft[2] - Q.z) * m; Q.yaw += shortAng(ft[3] - Q.yaw) * m;
  r.man.root.position.set(Q.x, Q.y, Q.z); r.man.root.rotation.y = Q.yaw; r.man.animate(ft[4], dt);
  r.man.root.visible = Math.hypot(Q.x - camera.position.x, Q.z - camera.position.z) < 300;
}
const worldTitle = () => { const w = net.world; return !w ? 'Players' : w.mode === 'solo' ? 'Solo' : w.mode === 'public' ? 'Public world' : 'Friends  ·  code ' + w.code; };
function refreshPlayers() { UI.setPlayers([{ name: net.name || 'You', car: CARS[player.id].name, self: true }, ...[...net.remotes.values()].map(r => ({ name: r.name, car: CARS[r.car]?.name || r.car }))], worldTitle()); }
// ---- worlds: the server keeps players, traffic and races per world; the lobby chooses which one
function forgetWorld() {                                   // whatever belonged to the world just left
  [...net.remotes.keys()].forEach(removeRemote); net.traf = [];
  race.id = null; race.state = null; race.list = []; race.status = {}; race.cp = null; race.goUntil = 0; cpBeam.visible = false; UI.setRaceHud(''); UI.setCount(''); ghost.reset(); zoneScore = ''; UI.setZoneHud('');
  const results = document.getElementById('raceresults'); if (results) results.style.display = 'none';
}
function joinWorld(req) {
  return new Promise(res => {
    if (!net.sock || !net.joined) return res({ ok: false, error: 'No connection to the server yet' });
    net.sock.timeout(15000).emit('world:join', req, (err, r) => {
      if (err) return res({ ok: false, error: 'The server did not answer, try again' });
      if (r.ok) {
        const same = net.inWorld && net.world && net.world.mode === r.mode && net.world.code === r.code;
        if (!same) forgetWorld();
        net.world = { mode: r.mode, code: r.code }; net.inWorld = true; r.players.forEach(addRemote); refreshPlayers();
        if (!same && r.mode === 'private') UI.toast(`World code ${r.code}  -  send it to your friends`, 'gold');
        if (!tutorialSeen()) showTutorial(prefs.keys, matchMedia('(pointer: coarse)').matches);
      }
      res(r);
    });
  });
}
const lobby = initLobby({
  join: joinWorld,
  info: () => new Promise(res => (net.sock && net.joined ? net.sock.timeout(5000).emit('world:info', (err, d) => res(err ? null : d)) : res(null))),
  onClose: () => releaseKeys(),
});
function openLobby() { if (!net.sock) return; if (garage.open) closeGarage(); if (mapUI.isOpen()) mapUI.toggle(); menu.close(); releaseKeys(); freezeCar(player.st); lobby.show('', net.inWorld); }
async function copyCode() { const code = net.world?.code; if (!code) return; try { await navigator.clipboard.writeText(code); UI.toast('Copied ' + code, 'green'); } catch (e) { window.prompt('Your world code:', code); } }
function sendCar() { refreshPlayers(); }

// traffic cars: one InstancedMesh (body tinted by instance colour)
const TCOL = [0xf2f2f2, 0xb8bcc2, 0x2a2d33, 0x1f3a5f, 0x8a1f26, 0x5f6b6b, 0xdcdcdc, 0x3b5a3a];            // believable paint colours: whites, silvers, blacks, dark blue / red / green
const trafTypes = makeTrafficTypes(merge).map(t => {
  const body = new THREE.InstancedMesh(t.body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45, envMap: envTex, envMapIntensity: 0.7 }), 128), lights = new THREE.InstancedMesh(t.lights, new THREE.MeshBasicMaterial({ vertexColors: true }), 128);
  for (const m of [body, lights]) { m.frustumCulled = false; m.count = 0; scene.add(m); } body.castShadow = true; return { body, lights, n: 0 }; });
const trafCol = new THREE.Color();   // traffic is always on: the server simulates 48 cars for everyone
let clockSkew = null;          // server clock minus performance.now(), so everyone sees the same cars
const realTraffic = createRealTraffic({ scene, loader, envTex, renderer, camera });   // near traffic: real everyday car models (traffic-real.js)

// gates for speed traps and drift zones (posts + beam + banner across the road)
const farHidden = [];   // gates and garages: only drawn when near enough to see
let farAt = 0;
function hideFar(now) { if (now - farAt < 400) return; farAt = now; const R = 750 * settings.drawDistance; for (const g of farHidden) g.visible = Math.hypot(g.position.x - camera.position.x, g.position.z - camera.position.z) < R; }
function gate(s, text, color, tall = 6.2) {
  const p = W.roadAt(s), yaw = Math.atan2(p.tx, p.tz), g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = yaw;
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.6 });
  const frame = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.5, tall, 0.5).translate(-8.2, tall / 2, 0), new THREE.BoxGeometry(0.5, tall, 0.5).translate(8.2, tall / 2, 0), new THREE.BoxGeometry(17.4, 0.4, 0.5).translate(0, tall, 0)]), mat); frame.castShadow = true; g.add(frame);
  g.add(new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(14, 2.4).rotateY(Math.PI).translate(0, tall - 1.4, 0.02), new THREE.PlaneGeometry(14, 2.4).translate(0, tall - 1.4, -0.02)]), new THREE.MeshBasicMaterial({ map: labelTex(text, color) })));
  farHidden.push(g);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, transparent: true, opacity: 0.85 })); line.position.y = 0.06; g.add(line);
  scene.add(g);
}
for (const t of SPEED_TRAPS) gate(t.s, 'SPEED TRAP', '#0f9bd7');
for (const z of DRIFT_ZONES) { gate(z.s0, 'DRIFT START', '#e8590c'); gate(z.s1, 'DRIFT END', '#2f9e44', 5.4); }
const zoneName = id => (DRIFT_ZONES.find(z => z.id === id) || {}).name || id;

let profile = null;
function applyProfile(p) {                                   // server is the source of truth for money, cars, upgrades, cosmetics
  const first = !profile, selChanged = first || profile.sel !== p.sel || player.id !== p.sel; profile = p; localStorage.setItem('lastCar', p.sel); UI.setMoney(p.money); player.cos = p.cos[p.sel]; if (first) UI.setAccount(p.kind);
  if (selChanged) chooseCar(p.sel, p.up[p.sel]); else { player.up = p.up[p.sel]; player.spec = carSpec(p.sel, player.up); if (!garage.open && JSON.stringify(player.cos) !== JSON.stringify(net.lastCos)) styleHolder(player.body, player.id, player.cos); }
  net.lastCos = player.cos; refreshPlayers(); if (garage.ui) garage.ui.refresh();
}function connect(token) {
  if (typeof io === 'undefined') { setText('net', 'offline (no server)'); refreshPlayers(); return; }
  const sock = net.sock = io({ auth: { token } });
  UI.serverWaiting(true); let answered = false; const up = () => { if (!answered) { answered = true; UI.serverWaiting(false); } }; sock.once('welcome', up); sock.once('connect_error', e => { if (e.message === 'auth') up(); });
  sock.on('connect', () => setText('net', 'online'));
  sock.on('connect_error', e => { if (e.message === 'auth') { UI.logoutLocal(); UI.showLogin(startLogin, 'Session expired - please sign in again'); } });
  sock.on('disconnect', () => { net.joined = false; net.inWorld = false; setText('net', 'reconnecting...'); });
  sock.on('kicked', () => { net.joined = false; net.inWorld = false; sock.close(); UI.showKicked(); });
  sock.on('welcome', async d => {
    forgetWorld(); net.id = d.id; net.joined = true; net.inWorld = false; UI.setLeaderboard(d.lb); net.name = d.profile.name; applyProfile(d.profile);
    if (!net.world) return lobby.show('', false);
    const was = net.world, r = await joinWorld({ mode: was.mode === 'private' ? 'code' : was.mode, code: was.code, rejoin: true });   // back to the same world after a dropped connection
    if (!r.ok) { net.world = null; refreshPlayers(); lobby.show(r.error, false); }
  });
  sock.on('profile', applyProfile); sock.on('earn', d => UI.toast('+$' + d.amount.toLocaleString() + (EARN_WHY[d.reason] || ''), 'green'));
  sock.on('found', d => UI.toast(`Discovered ${d.name}  (${d.n}/${d.of})`, 'gold'));
  sock.on('pjoin', addRemote); sock.on('pleave', removeRemote);
  sock.on('pcar', d => { const r = net.remotes.get(d.id); if (r) { r.car = d.car; r.spec = null; r.cos = d.cos; r.needsModel = true; r.body.clear(); r.body.userData.rig = null; refreshPlayers(); } });
  sock.on('lb', UI.setLeaderboard); raceEvents(sock);
  sock.on('snap', d => {
    const now = performance.now();
    for (const a of d.p) { const r = net.remotes.get(a[0]); if (!r) continue; r.tgt = { x: a[1], y: a[2], z: a[3], yaw: a[4], u: a[5], v: a[6], r: a[7], p: a[8], rl: a[9], rpm: a[10], g: a[11], sw: a[12], br: a[13], nt: a[14], ft: a[15] || null, t: now }; if (!r.pos) r.pos = { x: a[1], y: a[2], z: a[3], yaw: a[4] }; }
    { const skew = d.t - performance.now(); clockSkew = clockSkew === null || Math.abs(skew - clockSkew) > 2000 ? skew : clockSkew + (skew - clockSkew) * 0.02; }
    net.traf = d.tr.map(a => { const o = net.traf.find(t => t.i === a[0]); return { i: a[0], s: a[1], dir: a[2], v: a[3], color: a[4], type: a[5], t: now, ds: o ? o.ds : a[1] }; });
  });
  sock.on('trap', d => { UI.toast(`SPEED TRAP  ${d.kmh} km/h` + (d.best ? '  -  NEW RECORD' : ''), d.best ? 'gold' : 'blue'); });
  sock.on('driftlive', d => (zoneScore = d.id) && UI.setZoneHud(`${zoneName(d.id)}: ${d.score} pts`));
  sock.on('driftdone', d => { UI.setZoneHud(''); zoneScore = ''; UI.toast(`${zoneName(d.id)}  drift score ${d.score}` + (d.best ? '  -  NEW RECORD' : ''), d.best ? 'gold' : 'orange'); });
}
const EARN_WHY = { daily: '  daily bonus', discover: '  new place', race: '  race prize', trap: '  speed trap', drift: '  drift' };
const startLogin = token => connect(token);
const DEV = new URLSearchParams(location.search).has('dev');   // developer tools and the console hook only with ?dev=1
function freeCamera(on) {
  mode = on ? 'fly' : walker?.active ? 'foot' : 'drive'; if (!on) return; const d = new THREE.Vector3(); camera.getWorldDirection(d); fly.yaw = Math.atan2(d.x, d.z); fly.pitch = Math.asin(d.y); releaseKeys();
}
function photoMode(on) { document.body.classList.toggle('photo', on); freeCamera(on); if (on) UI.toast('Photo mode: drag to look, WASD to move, Q / E down and up, Esc to leave', 'blue'); }
const _v = new THREE.Vector3();
function netFrame(dt, c) {
  const now = performance.now();
  // send my state at 20 Hz
  net.sendT += dt;
  if (net.sendT >= 0.05 && net.sock && net.joined && net.inWorld && mode !== 'fly') { net.sendT = 0; const f = n => Math.round(n * 1000) / 1000; net.sock.volatile.emit('state', { x: f(c.x), y: f(c.y), z: f(c.z), yaw: f(c.yaw), u: f(c.u), v: f(c.v), r: f(c.r), p: f(c.pitch), rl: f(c.roll), rpm: Math.round(c.rpm), g: c.gear, sw: f(c.steer), br: inp.brake > 0.05 ? 1 : 0, ft: footState() }); }
  // remote players: velocity prediction from the last snapshot + smoothed follow
  net.remotes.forEach(r => {
    if (!r.tgt || !r.pos) { r.root.visible = false; return; } r.root.visible = true;
    const t = r.tgt, age = Math.min(0.25, (now - t.t) / 1000), sy = Math.sin(t.yaw), cy = Math.cos(t.yaw);
    const px = t.x + (t.u * sy + t.v * cy) * age, pz = t.z + (t.u * cy - t.v * sy) * age, pyaw = t.yaw + t.r * age, k = 1 - Math.exp(-12 * dt), P = r.pos;
    if (Math.hypot(px - P.x, pz - P.z) > 40) { P.x = px; P.z = pz; P.y = t.y; P.yaw = pyaw; }
    P.x += (px - P.x) * k; P.z += (pz - P.z) * k; P.y += (t.y - P.y) * k; P.yaw += shortAng(pyaw - P.yaw) * k;
    r.pitch += (-t.p - r.pitch) * k; r.roll += (t.rl - r.roll) * k;
    r.root.position.set(P.x, P.y, P.z); r.root.rotation.y = P.yaw; r.body.rotation.set(r.pitch, 0, r.roll); updateRigRemote(r.body.userData.rig, t.u, t.sw || 0, !!t.br, (t.g | 0) < 0, dt);
    remoteWalker(r, dt, k);
    const d = Math.hypot(P.x - c.x, P.z - c.z); r.root.visible = d < (settings.quality === 'high' ? 900 : 450); if (r.needsModel && d < 400) { r.needsModel = false; r.body.userData.plate = r.name; fillCar(r.body, r.car, r.cos); } if ((r.shadowed ?? true) !== d < 45) { r.shadowed = d < 45; r.body.traverse(o => { if (o.isMesh) o.castShadow = r.shadowed; }); } r.tag.visible = d < 350 && !r.tgt.ft; { const f = Math.max(Math.min(1, Math.max(0.4, d / 18)), d / 40); r.tag.scale.set(4.4 * f, 1.1 * f, 1); }
    if (mode === 'drive' && d < 5.5 && Math.abs(P.y - c.y) < 2 && !garage.open && race.id && race.list.some(m => m.id === r.id)) hitCar(c, player.spec, P.x, P.z, P.yaw, t.u * sy + t.v * cy, t.u * cy - t.v * sy, 1500, hullFrom(r.car));
  });
  // traffic: advance server positions by their speed, ease the shown value toward it
  for (const k of trafTypes) k.n = 0;
  realTraffic.begin(); const nearR = 170 * settings.drawDistance; camera.getWorldDirection(camAhead);
  signals.update(((now + (clockSkew ?? Date.now() - now)) / 1000) % 86400, now);
  breakables.update(Math.min(dt, 0.05), camera.position);
  pedestrians.update(((now + (clockSkew ?? Date.now() - now)) / 1000) % 86400, dt, camera.position, carsForPeople(c), walker?.active ? walker : c, 110 * settings.drawDistance);
  for (const T of net.traf) {
    if (!trafficShown(T)) { T.ds = T.s; T.quiet = undefined; continue; }
    const age = Math.min(0.3, (now - T.t) / 1000), tgt = T.s + T.dir * T.v * age; T.ds += wrapS(tgt - T.ds) * (1 - Math.exp(-14 * dt)); T.ds = (T.ds + W.ROAD_LEN) % W.ROAD_LEN;
    const p = W.roadAt(T.ds, T.dir * 3.1), yawT = Math.atan2(p.tx, p.tz) + (T.dir < 0 ? Math.PI : 0); T.spin = ((T.spin || 0) + T.v * dt / 0.33) % (Math.PI * 2);
    if (T.quiet === undefined || Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > 220) { const dens = densityAt(p.x, p.z, 'highway'); T.quiet = ((T.i * 17) % 48) / 48 > Math.max(0.2, Math.min(1, dens / 8)); }
    if (T.quiet || wrecks.has('t' + T.i)) continue;
    const slope = (W.roadAt(T.ds + T.dir * 2, T.dir * 3.1).y - W.roadAt(T.ds - T.dir * 2, T.dir * 3.1).y) / 4;
    drawTrafficCar(T.i | 0, p.x, p.y, p.z, yawT, T.color, T.type | 0, T.spin, nearR, -Math.atan(slope));
    if (mode === 'drive' && !garage.open && Math.abs(p.x - c.x) < 6 && Math.abs(p.z - c.z) < 6 && Math.abs(p.y - c.y) < 2) { const sg = T.dir; meetCar(c, 't' + T.i, { x: p.x, y: p.y, z: p.z, yaw: yawT, vx: p.tx * T.v * sg, vz: p.tz * T.v * sg, mass: 1400, color: T.color, model: realTraffic.modelFor(T.i | 0) }); }
  }
  // cars on all the other roads
  wrecks.update(Math.min(dt, 0.05), camera.position);
  const inRoad = [walker?.active ? walker : c, ...wrecks.all(), ...pedestrians.down];
  if (mode === 'drive' && !garage.open) for (const w of wrecks.all()) if (Math.abs(w.x - c.x) < 6 && Math.abs(w.z - c.z) < 6 && Math.abs(w.y - c.y) < 2) { const ct = hitCar(c, player.spec, w.x, w.z, w.yaw, w.vx, w.vz, w.mass, w); if (ct && ct.speed > 1.5) wrecks.strike(w.key, w, ct); else if (ct) { const d = Math.min(ct.depth, 0.5) * 0.5; wrecks.nudge(w, -ct.nx * d, -ct.nz * d); } }
  if (net.trafOn && !race.id && clockSkew !== null) localTraffic.update((now + clockSkew) / 1000 % 86400, dt, camera.position, walker?.active ? walker : c, 380 * settings.drawDistance, net.trafMax / 30, (car, p, v) => {
    const own = car.home ? car.home.model : car.lead ? realTraffic.shortFor(car.id) : undefined;          /* a citizen drives the car that stood in the bay */
    if (wrecks.has(car)) return;
    const yawT = Math.atan2(p.fx, p.fz); car.spin = ((car.spin || 0) + v * dt / 0.33) % (Math.PI * 2);
    drawTrafficCar(car.id, p.x, p.y, p.z, yawT, car.color, car.id % 4, car.spin, nearR, -Math.atan(p.slope), own);
    if (mode === 'drive' && !garage.open && Math.abs(p.x - c.x) < 6 && Math.abs(p.z - c.z) < 6 && Math.abs(p.y - c.y) < 2) meetCar(c, car, { x: p.x, y: p.y, z: p.z, yaw: yawT, vx: p.fx * v, vz: p.fz * v, mass: 1400, color: car.color, model: own ?? realTraffic.modelFor(car.id) });
  }, (bus, p, v) => { if (wrecks.has(bus)) return;
    const yawT = Math.atan2(p.fx, p.fz); bus.spin = ((bus.spin || 0) + v * dt / 0.5) % (Math.PI * 2);
    drawTrafficCar(bus.id, p.x, p.y, p.z, yawT, bus.color, 3, bus.spin, nearR, -Math.atan(p.slope), BUS_MODELS[bus.model]);
    if (mode === 'drive' && !garage.open && Math.abs(p.x - c.x) < 8 && Math.abs(p.z - c.z) < 8 && Math.abs(p.y - c.y) < 2.5) meetCar(c, bus, { x: p.x, y: p.y, z: p.z, yaw: yawT, vx: p.fx * v, vz: p.fz * v, mass: 9000, color: bus.color, model: BUS_MODELS[bus.model] });
  }, inRoad);
  else localTraffic.rest();
  // parked cars last, so the moving traffic gets the models and the instances first
  { let near = 0; streetLife.update(camera.position, 260 * settings.drawDistance, p => { if (wrecks.has(p)) return; const close = near < 24 && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 42 * settings.drawDistance; if (close) near++; drawTrafficCar(p.model, p.x, p.y, p.z, p.yaw, p.color, p.model % 4, 0, close ? 1e9 : 0, 0, p.model); }); }
  realTraffic.end();
  for (const k of trafTypes) { k.body.count = k.lights.count = k.n; k.body.instanceMatrix.needsUpdate = k.lights.instanceMatrix.needsUpdate = true; if (k.body.instanceColor) k.body.instanceColor.needsUpdate = true; }
}
const camAhead = new THREE.Vector3(), BUS_MODELS = ['erga', 'townbus'].map(id => TRAFFIC_MODELS.findIndex(m => m.id === id));
// one traffic car: near, a real car model (the same one for this car on every client); far, or while it downloads, the simple shape
function drawTrafficCar(i, x, y, z, yaw, color, type, spin, nearR, pitch = 0, model = realTraffic.modelFor(i)) {
  const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz);
  if (d > 30 && dx * camAhead.x + dz * camAhead.z < -0.2 * d) return;                 /* well behind the camera: nothing to see */
  if (d < nearR && realTraffic.add(model, x, y, z, yaw, TCOL[color % 8], spin, pitch)) return;
  const k = trafTypes[type] || trafTypes[0]; if (k.n >= 128) return;
  dummy.position.set(x, y, z); dummy.rotation.set(pitch, yaw, 0, 'YXZ'); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); dummy.rotation.set(0, 0, 0, 'XYZ');
  k.body.setMatrixAt(k.n, dummy.matrix); k.body.setColorAt(k.n, trafCol.setHex(TCOL[color % 8])); k.lights.setMatrixAt(k.n, dummy.matrix); k.n++;
}
// optional wireframe of the collision hull (Settings > Game)
let hitboxLines = null;
function updateHitbox(c) {
  if (!settings.showHitbox) { if (hitboxLines) hitboxLines.visible = false; return; }
  const h = hullOf(); if (!hitboxLines) { hitboxLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x00ff66, depthTest: false })); hitboxLines.renderOrder = 20; scene.add(hitboxLines); }
  hitboxLines.visible = true; hitboxLines.position.set(c.cx, c.cy, c.cz); hitboxLines.rotation.set(0, c.yaw, 0); hitboxLines.scale.set(h.hw * 2, 1, h.hl * 2);
}
// ---- collisions: the car's rectangular hull vs props (circles / boxes) and vs other cars. Impulses act at the contact point (the body spins on off-centre hits), with wall friction.
let shake = 0;
const hullFrom = id => { const def = CARS[id] || CARS[DEFAULT_CAR]; return { hl: (def.length || 4.4) / 2 - 0.08, hw: (def.width || 1.85) / 2 }; };
const hullOf = () => { const def = CARS[player.id] || CARS[DEFAULT_CAR], rig = player.body.userData.rig; return { hl: (def.length || 4.4) / 2 - 0.08, hw: (def.width || (rig ? rig.width - 0.18 : 1.85)) / 2 }; };   // body only: no mirrors
function crashFx(c, S, ct, vn) {              // feedback for a hit: shake, sound, sparks
  if (vn > 2.5) failDrift();
  if (vn < 1.5) return; shake = Math.max(shake, Math.min(1, vn / 14)); if (au) au.crash(Math.min(1, vn / 20)); if (FX) FX.sparks(ct.px, c.cy - 0.2, ct.pz, c.F[0] * c.u * 0.3, c.F[2] * c.u * 0.3, Math.min(60, Math.round(vn * 3.4)), Math.min(1.4, vn / 10)); lastHit = vn;
  // take the contact into the car's own frame, then onto the drawn car: the picture can be a frame behind the physics
  const k = Math.hypot(c.F[0], c.F[2]) || 1, fx = c.F[0] / k, fz = c.F[2] / k, dx = ct.px - c.cx, dz = ct.pz - c.cz; player.root.updateMatrixWorld(true);
  const point = player.root.localToWorld(new THREE.Vector3(dx * fz - dz * fx, 0.55, dx * fx + dz * fz)), normal = new THREE.Vector3(ct.nx * fz - ct.nz * fx, 0, ct.nx * fx + ct.nz * fz).transformDirection(player.root.matrixWorld);
  damage.impact(player.body, point, normal, new THREE.Vector3(c.F[0] * c.u, 0, c.F[2] * c.u), vn, player.cos.paint, ct.width);
}
let lastHit = 0;
function resolveHit(c, S, ct, ov, mOther, e, push, mu = 0.4) {
  const vn = impulseAt(c, S, [ct.px, c.cy - 0.02, ct.pz], [ct.nx, 0, ct.nz], e, mu, ov, mOther), d = Math.min(ct.depth, 0.9) * push; pushOut(c, S, ct.nx * d, 0, ct.nz * d); syncVel(c); if (vn > 4) settleWheels(c, S); crashFx(c, S, ct, vn); return vn;
}
const hullPose = (c, h) => { const n = Math.hypot(c.F[0], c.F[2]) || 1; return { x: c.cx, z: c.cz, fx: c.F[0] / n, fz: c.F[2] / n, hl: h.hl, hw: h.hw }; };
function collideProps(c, S, dt) {
  if (c.air || !c.b || c.cy - groundAt(c.cx, c.cz) > 3.2) return; const h = hullOf(), a = hullPose(c, h), cx0 = Math.floor(c.cx / 16), cz0 = Math.floor(c.cz / 16);
  const seen = new Set();
  for (let i = cx0 - 1; i <= cx0 + 1; i++) for (let j = cz0 - 1; j <= cz0 + 1; j++) { const arr = solids.get(sKey(i, j)); if (!arr) continue;
    for (const o of [...arr]) { if (Math.abs(o.x - c.cx) > o.hw + o.r + 6 || Math.abs(o.z - c.cz) > o.hd + o.r + 6 || seen.has(o.car || o)) continue; seen.add(o.car || o); const ct = o.car ? satObb(a, { x: o.car.x, z: o.car.z, fx: Math.sin(o.car.yaw), fz: Math.cos(o.car.yaw), hl: o.car.hl, hw: o.car.hw }) : o.rail ? railHit(a, o.x, o.z, o.rail[0], o.rail[1], o.r) : o.hw ? satObb(a, { x: o.x, z: o.z, fx: 0, fz: 1, hl: o.hd, hw: o.hw }) : circleHull(a, o.x, o.z, o.r, Math.abs(c.u)); if (ct) { ct.width = o.car ? 1.1 : o.hw ? 1.35 : o.rail ? 1.2 : Math.max(0.35, o.r * 1.6);
      const gave = breakables.tryBreak(o, c.b.vel[0], c.b.vel[2]);          /* thin things give way: a dent and some speed lost, no dead stop */
      if (gave) { const sp = Math.hypot(c.b.vel[0], c.b.vel[2]), keep = gave.tall ? 0.82 : 0.94; c.b.vel[0] *= keep; c.b.vel[2] *= keep; syncVel(c); crashFx(c, S, ct, Math.min(gave.tall ? 7 : 2.5, sp * 0.3)); continue; }
      if (o.car) { const car = o.car, vn = resolveHit(c, S, ct, [0, 0, 0], 1400, crashBounce(0.2), 0.55);
        if (vn > 3 && wrecks.strike(car, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, hl: car.hl, hw: car.hw, model: car.model, vx: 0, vz: 0, mass: 1400, color: TCOL[car.color % 8], restore: () => car.solids.forEach(([list, s]) => list.push(s)) }, { ...ct, speed: vn })) car.solids.forEach(([list, s]) => { const k = list.indexOf(s); if (k >= 0) list.splice(k, 1); });
        continue; }
      resolveHit(c, S, ct, [0, 0, 0], Infinity, crashBounce(0.12), 0.55, o.rail ? 0.1 : 0.4); a.x = c.cx; a.z = c.cz; } } }
}
function hitCar(c, S, x, z, yaw, ovx, ovz, mOther, size) {      // another car (remote player or traffic): mass-based impulse, only my side reacts
  const h = hullOf(), a = hullPose(c, h), ct = satObb(a, { x, z, fx: Math.sin(yaw), fz: Math.cos(yaw), hl: size?.hl || 2.2, hw: size?.hw || 0.93 }); if (ct) { ct.width = 1.1; ct.speed = resolveHit(c, S, ct, [ovx, 0, ovz], mOther, crashBounce(0.22), 0.5); }
  return ct;
}
damageSys = createDamage({ scene, fx: FX, groundAt });
UI.login(startLogin);

window.__netReady = true;

// ---- PHASE 5: garages (3 buildings beside the road, glowing drive-in zones) + garage mode (E to enter; car stays visible, camera orbits)
const garageFx = [];
{
  const doorTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d7dde4'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = y % 32 ? '#c3cad3' : '#b4bcc7'; g.fillRect(0, y, w, 14); } }, false);
  const beamTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  const signTex = (txt, col) => canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#10151f'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, h - 18, w, 18); g.fillStyle = '#fff'; g.font = 'bold 66px system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 - 8); }, false);
  const accent = { beach: '#19c6d8', city: '#ff9f1c', mountain: '#7bd34a' };
  for (const g of W.GARAGES) {
    const grp = new THREE.Group(), a = accent[g.id] || '#19c6d8'; grp.position.set(g.bx, g.y - 0.15, g.bz); grp.rotation.y = g.yaw;
    const wall = new THREE.MeshStandardMaterial({ color: 0xe8ebef, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.7 }), acc = new THREE.MeshStandardMaterial({ color: a, roughness: 0.5, emissive: a, emissiveIntensity: 0.25 });
    const add = (geo, mat, x, y, z, cast = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; grp.add(o); return o; };
    add(new THREE.BoxGeometry(18, 6.4, 13), wall, 0, 3.2, 0);                                   // main block (front face = +z, faces the road)
    add(new THREE.BoxGeometry(19.2, 0.5, 14.2), dark, 0, 6.6, 0);                                // roof slab
    add(new THREE.BoxGeometry(19.2, 0.9, 0.3), acc, 0, 5.9, 6.65);                               // accent stripe
    const door = add(new THREE.PlaneGeometry(9, 4.6), new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.6 }), 0, 2.4, 6.52, false);
    add(new THREE.BoxGeometry(9.8, 0.4, 0.4), dark, 0, 4.85, 6.6); for (const sx of [-4.9, 4.9]) add(new THREE.BoxGeometry(0.4, 4.9, 0.4), dark, sx, 2.45, 6.6);
    const sign = add(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: signTex(g.name.toUpperCase(), a) }), 0, 7.9, 6.6, false); sign.rotation.y = 0;
    add(new THREE.BoxGeometry(8.4, 2.4, 0.3), dark, 0, 7.9, 6.45); for (const sx of [-3.2, 3.2]) add(new THREE.BoxGeometry(0.3, 1.4, 0.3), dark, sx, 7.0, 6.45);
    for (const sx of [-7, 7]) add(new THREE.BoxGeometry(2.6, 1.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x7fb5d8, roughness: 0.1, metalness: 0.5 }), sx, 3.4, 6.52, false);
    scene.add(grp); farHidden.push(grp);
    // glowing drive-in zone: pulsing disc + ring + light beam
    const z = new THREE.Group(); z.position.set(g.zx, g.y - 0.05, g.zz); const gm = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(g.r, 48).rotateX(-Math.PI / 2), gm(a)), ring = new THREE.Mesh(new THREE.RingGeometry(g.r - 0.5, g.r, 48).rotateX(-Math.PI / 2), gm('#ffffff')), beam = new THREE.Mesh(new THREE.CylinderGeometry(g.r - 0.3, g.r - 0.3, 9, 32, 1, true), gm(a));
    beam.material.map = beamTex; beam.position.y = 4.5; disc.position.y = 0.03; ring.position.y = 0.05; ring.material.opacity = 0.9; z.add(disc, ring, beam); scene.add(z); garageFx.push({ disc, beam });
  }
}
const garage = { open: false, g: null, az: 0.6, el: 0.25, viewId: DEFAULT_CAR, ui: null };
const nearGarage = c => W.GARAGES.find(g => Math.hypot(c.x - g.zx, c.z - g.zz) < g.r) || null;
const estCache = {};
function estimate(id, up) {                 // real 0-100 km/h from the physics model on flat tarmac, plus spec numbers
  const key = id + JSON.stringify(up || {}); if (estCache[key]) return estCache[key];
  const S = carSpec(id, up); PHYS_TEST.flat = true; const c = newCar(0, 0, 0); let t100 = null;     // a flat strip, wherever the map's hills are
  for (let t = 0; t < 16; t += 1 / 60) { stepCar(c, { throttle: 1, brake: 0, steer: 0, handbrake: false }, S, 1 / 60); if (c.kmh >= 100) { t100 = t; break; } }
  PHYS_TEST.flat = false;
  return (estCache[key] = { t100: t100 || 16, mass: Math.round(S.mass), torque: Math.round(S.torque), grip: +S.muR.toFixed(2), brake: +S.brakeG.toFixed(2) });
}
garage.ui = UI.createGarage({
  profile: () => profile, estimate,
  viewCar: id => { garage.viewId = id; fillCar(player.body, id, (profile.cos[id]) || DEFAULT_COS); },
  previewCos: cos => styleHolder(player.body, garage.viewId, cos),
  buy: payload => new Promise(res => (net.sock && net.joined ? net.sock.emit('buy', payload, res) : res({ ok: false, error: 'Offline' }))),
  close: () => closeGarage(),
});
function openGarage(g) {
  const c = player.st; if (!profile) return; if (Math.abs(c.u) > 20) { UI.toast('Slow down to enter the garage', 'blue'); return; }
  garage.open = true; garage.g = g; garage.az = g.roadYaw + 2.4; garage.el = 0.22; teleportCar(g.zx, g.zz, g.roadYaw + 0.5); UI.setPrompt('');
  if (garage.ui) garage.ui.open(g); camera.fov = 50; frameGarage(true);
}
// while the garage is open the picture is shifted so the car sits in the middle of the space left of the panel, and the HUD is hidden
function frameGarage(on) {
  document.body.classList.toggle('ingarage', on);
  if (on && innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, 212, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
function closeGarage() {
  if (!garage.open) return; garage.open = false; if (garage.ui) garage.ui.close(); frameGarage(false);
  fillCar(player.body, profile.sel, profile.cos[profile.sel]); player.id = profile.sel; camS.fov = 62; camS.yaw = player.st.yaw;
}
function garageCamera(c, dt) {
  if (!camS.drag) garage.az += dt * 0.35; const d = innerWidth > 760 ? Math.min(13, Math.max(8.2, 5 * innerHeight / Math.max(200, innerWidth - 424))) : 8.2, ce = Math.cos(garage.el);   // step back when the space beside the panel is narrow
  camera.position.set(c.x + Math.sin(garage.az) * ce * d, Math.max(c.y + Math.sin(garage.el) * d + 0.8, groundAt(c.x, c.z) + 0.6), c.z + Math.cos(garage.az) * ce * d); camera.lookAt(c.x, c.y + 0.75, c.z);
}
// ---- PHASE 6: races (world markers + HUD + flow), minimap / full map / GPS waypoint, T = garage teleport
const race = { id: null, state: null, left: 0, recvAt: 0, t: 0, n: 0, list: [], status: {}, goUntil: 0, cp: null };
const raceBeamTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
const beamMesh = (color, r, h) => new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, h, 20, 1, true), new THREE.MeshBasicMaterial({ color, map: raceBeamTex, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
const raceLabels = {};
function raceLabel(def) {                                                               // floating label above each race start (canvas text, redrawn when the status changes)
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); spr.scale.set(30, 11.7, 1); spr.renderOrder = 11;
  const draw = third => { const g = cv.getContext('2d'); g.clearRect(0, 0, 512, 200); g.fillStyle = 'rgba(10,14,22,.85)'; g.fillRect(0, 0, 512, 200); g.fillStyle = def.color; g.fillRect(0, 0, 512, 14);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 46px system-ui,Arial'; g.fillText(def.name.toUpperCase(), 256, 72); g.font = '28px system-ui,Arial'; g.fillText(`${(def.length / 1000).toFixed(1)} km  -  prize $${def.prize.toLocaleString()}`, 256, 118); g.fillStyle = def.color; g.font = 'bold 32px system-ui,Arial'; g.fillText(third, 256, 168); tex.needsUpdate = true; };
  draw('Drive up and press Join'); return { spr, draw, text: '' };
}
for (const def of RACES) {
  const p = W.roadAt(def.s0, 11), b = beamMesh(def.color, 2.4, 70); b.position.set(p.x, p.y + 35, p.z); scene.add(b);
  const L = raceLabel(def); L.spr.position.set(p.x, p.y + 26, p.z); scene.add(L.spr); raceLabels[def.id] = L;
  gate(def.s0, 'RACE START', def.color); if ((def.cps[def.cps.length - 1] - def.s0) % W.ROAD_LEN > 1) gate(def.cps[def.cps.length - 1], 'FINISH', '#2f9e44');
}
const ghost = createGhost(scene);
const cpBeam = beamMesh('#ffe600', 4.5, 60); cpBeam.visible = false; scene.add(cpBeam);
const wpBeam = beamMesh('#ff2bd6', 3.2, 120); wpBeam.visible = false; scene.add(wpBeam);
const nearRace = c => RACES.map(r => { const p = W.roadAt(r.s0); return { r, d: Math.hypot(c.x - p.x, c.z - p.z) }; }).filter(e => e.d < 38).sort((a, b) => a.d - b.d)[0]?.r || null;
function interact() { const c = player.st, g = nearGarage(c); if (g) openGarage(g); else joinNearbyRace(); }
// every on-screen hint names the key that is bound right now
const keyHint = action => (prefs.keys[action] ? keyName(prefs.keys[action]) : 'menu');
function joinNearbyRace() { if (race.id || garage.open || !net.sock || !net.joined) return; const r = nearRace(player.st); if (r) net.sock.emit('race:join', r.id); }
function leaveRace() { if (race.id && net.sock) net.sock.emit('race:leave'); }
// from anywhere: put the car on the start line, then join once the server knows where it is
function startRace(id) { if (race.id || garage.open || !net.sock || !net.joined) return; toStartLine(id); setTimeout(() => net.sock.emit('race:join', id), 500); }
function toStartLine(id) { const def = RACES.find(r => r.id === id); if (!def) return; const p = W.roadAt(def.s0 - 6, 3); teleportCar(p.x, p.z, Math.atan2(p.tx, p.tz)); }
function restartRace() { if (race.id && net.sock) net.sock.emit('race:restart'); }
function raceAgain(id) { startRace(id); }
function teleportGarage() {
  if (race.id || garage.open || mode === 'fly') return; const c = player.st; let best = null, bd = 1e9;
  for (const g of W.GARAGES) { const d = Math.hypot(c.x - g.zx, c.z - g.zz); if (d < bd) { bd = d; best = g; } }
  teleportCar(best.zx, best.zz, best.roadYaw); UI.toast('Teleported to ' + best.name, 'blue');
}
const mapUI = initMap({
  me: () => (walker?.active ? { x: walker.x, z: walker.z, yaw: walker.yaw, speed: walker.speed } : { x: player.st.x, z: player.st.z, yaw: player.st.yaw, speed: Math.abs(player.st.u) }),
  toast: text => UI.toast(text, 'green'),
  voice: () => settings.navVoice, setVoice: v => { settings.navVoice = v; settingsUI.save(); },
  others: () => [...net.remotes.values()].filter(r => r.pos).map(r => ({ name: r.name, x: r.pos.x, z: r.pos.z })),
  race: () => race.cp,
  onWaypoint: wp => { wpBeam.visible = !!wp; if (wp) wpBeam.position.set(wp.x, W.terrainH(wp.x, wp.z) + 60, wp.z); },
});
function raceEvents(sock) {
  sock.on('races', list => { for (const s of list) { race.status[s.id] = s; const L = raceLabels[s.id], txt = s.state === 'lobby' ? `LOBBY ${Math.ceil(s.left / 1000)}s  -  ${s.n} racer${s.n === 1 ? '' : 's'}` : s.state === 'idle' ? 'Drive up and press Join' : s.state === 'results' ? 'Race finished' : 'RACE IN PROGRESS'; if (L && L.text !== txt) { L.text = txt; L.draw(txt); } } });
  sock.on('race:joined', d => { toStartLine(d.id); race.id = d.id; race.state = 'lobby'; race.list = []; UI.toast('Joined ' + RACES.find(r => r.id === d.id).name + ` - press ${keyHint('leaveRace')} to leave`, 'orange'); });
  sock.on('race:error', d => UI.toast(d.error, 'orange'));
  sock.on('race:update', d => {
    const wasRun = race.state === 'running'; Object.assign(race, { state: d.state, left: d.left, t: d.t, n: d.n, list: d.list, recvAt: performance.now() }); if (!wasRun && d.state === 'running') race.goUntil = performance.now() + 1300;
    if (race.id !== d.id && d.list.some(m => m.id === net.id)) race.id = d.id; const mine = d.list.find(m => m.id === net.id); if (mine && (mine.done || mine.dnf) && race.id) { race.id = null; race.cp = null; cpBeam.visible = false; }
  });
  sock.on('race:results', res => { UI.showResults(res, net.id, () => raceAgain(res.id)); ghost.finish(res.id, res.mine); race.id = null; });
  sock.on('race:restarted', d => { toStartLine(d.id); race.id = d.id; race.state = 'countdown'; ghost.reset(); UI.toast('Race restarted', 'orange'); });
  sock.on('race:out', d => { race.id = null; race.state = null; race.cp = null; cpBeam.visible = false; UI.setRaceHud(''); UI.setCount(''); UI.toast(d.reason, 'orange'); });
}
function raceFrame(dt, c) {
  ghost.update(c, race, performance.now());
  const now = performance.now(), mine = race.list.find(m => m.id === net.id), def = race.id ? RACES.find(r => r.id === race.id) : null;
  if (def && race.state === 'lobby') UI.setRaceHud(`${def.name}  -  starts in ${Math.ceil(Math.max(0, race.left - (now - race.recvAt)) / 1000)} s  -  ${race.list.length} racer(s)  -  ${keyHint('leaveRace')} to leave`);
  else if (def && race.state === 'running' && mine) UI.setRaceHud(`${def.name}   POS ${mine.pos}/${race.list.length}   CP ${mine.k}/${race.n}   ${UI.raceTime(race.t + now - race.recvAt)}`);
  else if (def && race.state === 'countdown') UI.setRaceHud(def.name); else UI.setRaceHud('');
  UI.setCount(def && race.state === 'countdown' ? String(Math.max(1, Math.ceil((race.left - (now - race.recvAt)) / 1000))) : (now < race.goUntil ? 'GO!' : ''));
  if (def && race.state === 'running' && mine && !mine.done && mine.k < def.cps.length) { const p = W.roadAt(def.cps[mine.k]); race.cp = { x: p.x, z: p.z }; cpBeam.position.set(p.x, p.y + 30, p.z); cpBeam.visible = true; } else { race.cp = null; cpBeam.visible = false; }
  wpBeam.material.opacity = 0.34 + 0.1 * Math.sin(now / 250); cpBeam.material.opacity = 0.36 + 0.12 * Math.sin(now / 180);
}
// ---- settings, quality presets, gamepad, positional engine voices for other players + traffic
const settings = prefs.s;
const hud = initHud(), fxLines = speedLines(); let fpsAvg = 60;
const dbg = initDebug(() => player.st, () => player.spec, () => ({ fps: fpsAvg, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, quality: settings.quality, particles: FX.stats() }));
// pixels drawn are the biggest cost on laptops: cap the device pixel ratio, scale it by the setting and (if 'auto') by the measured frame rate
let autoScale = 1, autoAt = 0, floorWarned = false;
function applyResolution() {
  if (!innerWidth || !innerHeight) return;
  const base = Math.min(devicePixelRatio || 1, settings.quality === 'high' ? 1.5 : settings.quality === 'medium' ? 1.25 : 1) * (settings.quality === 'low' ? 0.8 : 1);
  renderer.setPixelRatio(Math.max(0.45, base * settings.resolution * (settings.autoRes ? autoScale : 1))); renderer.setSize(innerWidth, innerHeight);
}
function autoResolution(now) {
  if (!settings.autoRes || now - autoAt < 2000) return; autoAt = now;
  const next = fpsAvg < 35 ? Math.max(0.92, autoScale - 0.04) : fpsAvg > 50 ? Math.min(1, autoScale + 0.06) : autoScale;
  if (next !== autoScale) { autoScale = next; applyResolution(); }
  if (autoScale <= 0.93 && fpsAvg < 28 && !floorWarned && settings.quality !== 'low') { floorWarned = true; UI.toast('Running slowly: try a lower quality in Settings (Graphics)', 'orange'); }
}
function applyQuality(q, announce) {
  settings.quality = q; FX.setQuality(q); FX.setLight(sun); const dpr = devicePixelRatio || 1;
  applyResolution();
  sun.castShadow = q !== 'low' && settings.shadows !== false; const size = q === 'high' ? 2048 : 1024; if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  grass.setCap(q === 'high' ? 15000 : q === 'medium' ? 8000 : 2000, q === 'high' ? 130 : q === 'medium' ? 95 : 60); lod.set(q, settings.drawDistance); if (announce) UI.toast('Quality: ' + q.toUpperCase(), 'blue');
}
applyQuality(settings.quality);
let padPrev = [];
function readPad() {
  const gp = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(g => g && g.connected); if (!gp) { padPrev = []; return null; }
  const b = i => gp.buttons[i] ? gp.buttons[i].value : 0, edge = i => b(i) > 0.5 && !(padPrev[i] > 0.5), ax = gp.axes[0] || 0, dz = 0.12, s = Math.abs(ax) < dz ? 0 : Math.sign(ax) * Math.pow((Math.abs(ax) - dz) / (1 - dz), 1.5);
  if (Math.abs(s) > 0.01) { inp.steer = -s; steerRaw = -s; } if (b(7) > 0.04) inp.throttle = b(7); if (b(6) > 0.04) inp.brake = b(6); if (b(0) > 0.5) inp.handbrake = true;
  if (edge(3)) camS.mode = (camS.mode + 1) % 4; if (edge(8) && !race.id) respawn(roadQuery(player.st.x, player.st.z, 1e4).s); padPrev = gp.buttons.map(x => x.value); return gp;
}
let rumbleT = 0;
function rumble(c, gp, now) {
  if (!gp || !gp.vibrationActuator || now - rumbleT < 90) return; rumbleT = now;
  const strong = Math.min(1, shake * 1.3 + (c.locked ? 0.35 : 0) + (c.landed > 6 ? 0.4 : 0)), weak = Math.min(1, (c.kmh > 20 ? c.rearSlip * 0.9 : 0) + (c.kind !== 'road' ? Math.min(0.4, c.kmh / 250) : 0) + (c.absOn ? 0.3 : 0));
  if (strong > 0.05 || weak > 0.05) gp.vibrationActuator.playEffect('dual-rumble', { duration: 100, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
}
const voices = []; let lastCamPos = new THREE.Vector3(), camVel = new THREE.Vector3();
function ensureVoices() { if (voices.length || !AC || !audioMaster) return; for (let i = 0; i < 4; i++) { const pan = AC.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 10; pan.rolloffFactor = 1.5; pan.maxDistance = 400; pan.connect(audioMaster); voices.push({ pan, es: new EngineSound(AC, pan) }); } }
function setPan(pan, x, y, z) { if (pan.positionX) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; } else pan.setPosition(x, y, z); }
function updateVoices(c, dt, tnow) {
  if (!AC || !au) return; ensureVoices(); if (!voices.length) return; const L = AC.listener, cam = camera.position; camVel.copy(cam).sub(lastCamPos).multiplyScalar(1 / Math.max(dt, 1e-3)); lastCamPos.copy(cam); _v.set(0, 0, -1).applyQuaternion(camera.quaternion);
  if (L.positionX) { L.positionX.value = cam.x; L.positionY.value = cam.y; L.positionZ.value = cam.z; L.forwardX.value = _v.x; L.forwardY.value = _v.y; L.forwardZ.value = _v.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
  const now = AC.currentTime, cand = []; net.remotes.forEach(r => { if (r.pos && r.tgt && r.tgt.rpm) { const d = Math.hypot(r.pos.x - cam.x, r.pos.z - cam.z); if (d < 250) cand.push({ d, r }); } }); cand.sort((a, b) => a.d - b.d);
  const dopp = (px, pz, vx, vz) => { const dx = px - cam.x, dz = pz - cam.z, dd = Math.hypot(dx, dz) || 1, vr = ((vx - camVel.x) * dx + (vz - camVel.z) * dz) / dd; return Math.max(0.8, Math.min(1.2, 343 / (343 + vr))); };
  for (let i = 0; i < 3; i++) { const v = voices[i], s = cand[i]; v.es.bus.gain.setTargetAtTime(s ? settings.othersVol : 0, now, 0.15); if (!s) continue;
    const r = s.r, t = r.tgt, def = CARS[r.car] || CARS[DEFAULT_CAR]; v.es.setCar(def.snd); r.spec = r.spec && r.specId === r.car ? r.spec : carSpec(r.car); r.specId = r.car; setPan(v.pan, r.pos.x, r.pos.y + 0.8, r.pos.z);
    const vx = t.u * Math.sin(t.yaw), vz = t.u * Math.cos(t.yaw), thr = t.br ? 0 : (t.rpm > (r.lastRpm || 0) + 20 ? 0.9 : 0.3); r.lastRpm = t.rpm;
    v.es.update({ rpm: t.rpm * dopp(r.pos.x, r.pos.z, vx, vz), kmh: Math.abs(t.u) * 3.6, boost: thr, shiftT: 0, lim: false, air: false, kind: 'road', ax: 0, shifts: 0, gear: t.g }, r.spec, thr, tnow, 0); }
  let best = null, bd = 1e9; for (const T of net.traf) { if (!trafficShown(T)) continue; const p = W.roadAt(T.ds, T.dir * 3.1), d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d < bd) { bd = d; best = { T, p }; } }
  const v = voices[3]; v.es.bus.gain.setTargetAtTime(best && bd < 140 ? 0.8 * settings.othersVol : 0, now, 0.2); if (best && bd < 140) { const { T, p } = best; v.es.setCar({ kind: 'i6', cyl: 4, rough: 0.5 }); setPan(v.pan, p.x, p.y + 0.7, p.z);
    const spd = T.v * 3.6, vx = p.tx * T.v * T.dir, vz = p.tz * T.v * T.dir; v.es.update({ rpm: (1100 + T.v * 85) * dopp(p.x, p.z, vx, vz), kmh: spd, boost: 0, shiftT: 0, lim: false, air: false, kind: 'road', ax: 0, shifts: 0, gear: 3 }, { redline: 6500 }, 0.35, tnow, 0); }
}
// horn: two slightly detuned square waves through a low-pass
let horn = null;
function updateHorn() {
  if (!AC || !audioMaster) return; const want = !!keys[prefs.keys.horn] && !garage.open;
  if (!horn) { const g = AC.createGain(); g.gain.value = 0; const drive = AC.createWaveShaper(), curve = new Float32Array(512); for (let i = 0; i < 512; i++) curve[i] = Math.tanh((i / 256 - 1) * 2.6); drive.curve = curve; const bp = AC.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 2300; bp.Q.value = 1.3; bp.gain.value = 11; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4800; g.connect(drive); drive.connect(bp); bp.connect(lp); const vol = AC.createGain(); vol.gain.value = 0.3; lp.connect(vol); vol.connect(audioMaster); for (const [f, type] of [[405, 'sawtooth'], [407.5, 'square'], [508, 'sawtooth'], [511, 'square']]) { const o = AC.createOscillator(), a = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f * 0.94, AC.currentTime); o.frequency.linearRampToValueAtTime(f, AC.currentTime + 0.06); a.gain.value = 0.3; o.connect(a); a.connect(g); o.start(); } horn = g; }
  horn.gain.setTargetAtTime(want ? 0.9 * settings.hornVol : 0, AC.currentTime, 0.012);
}
function applyAudio() { if (audioMaster) audioMaster.gain.value = 0.7 * settings.volume; }
function applySetting(name) {
  if (name === 'quality') applyQuality(settings.quality);
  if (name === 'drawDistance') { lod.set(settings.quality, settings.drawDistance); scene.fog.near = 1300 * settings.drawDistance; scene.fog.far = 6200 * settings.drawDistance; camera.far = Math.max(5600, 7000 * settings.drawDistance); camera.updateProjectionMatrix(); }
  if (name === 'resolution' || name === 'autoRes') { autoScale = 1; applyResolution(); }
  if (name === 'shadows') sun.castShadow = settings.shadows && settings.quality !== 'low';
  if (name === 'grass') { grass.mesh.visible = settings.grass; grass.update(camera.position.x, camera.position.z, true); }
  if (name === 'volume') applyAudio();
  if (name === 'mph') hud.setUnits(settings.mph);
  net.trafOn = settings.traffic; net.trafMax = settings.trafficCount;
  for (const [flag, cls] of [['showHud', 'nohud'], ['showMinimap', 'nomap'], ['showTeleport', 'notp']]) document.body.classList.toggle(cls, !settings[flag]);
  const fpsBox = $('fps'); if (fpsBox) fpsBox.style.display = settings.showFps ? 'block' : 'none';
}
const settingsUI = initSettings(prefs, applySetting, () => menu.refresh());
for (const name of ['drawDistance', 'shadows', 'grass', 'mph', 'traffic']) applySetting(name);
// ---- Esc menu + teleport box
function nextCar() { if (net.sock && profile) { const own = profile.cars, id = own[(own.indexOf(player.id) + 1) % own.length]; net.sock.emit('buy', { kind: 'select', car: id }); } }
function teleportTo(name, x, z) { if (race.id || garage.open) return; if (walker?.active) endWalk(); mode = 'drive'; placeOnRoad(x, z); UI.toast('Teleported to ' + name, 'blue'); }
// every teleport and respawn goes through here: fresh marks, bodywork, tyres and drift score (and the server is told)
function announceTeleport() { if (walker?.active) endWalk(); try { if (net.sock && net.joined) net.sock.emit('teleport'); } catch (e) { /* the very first spawn happens before networking exists */ } }
function teleportCar(x, z, yaw) {
  announceTeleport();
  placeCar(player.st, x, z, yaw); for (const w of player.st.w) w.temp = 65; camS.yaw = yaw;
  if (window.__resetFx) window.__resetFx(); damage.repair(); drift.score = 0; drift.t = 0; drift.combo = 1;
}
function placeOnRoad(x, z) {                                   // nearest point of any road, car facing along it
  const q = roadQuery(x, z, 1e4); let bd = q.d, best = roadAt(q.s);
  for (const lane of W.SIDE_ROADS) for (const o of lane) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } }
  teleportCar(best.x, best.z, Math.atan2(best.tx, best.tz));
}
const menu = initMenu({
  onOpen: releaseKeys, onClose: () => settingsUI.cancel(),
  onMap: () => { if (!garage.open) { releaseKeys(); if (!mapUI.isOpen()) mapUI.toggle(); } },
  pages: { settings: box => settingsUI.renderSettings(box), keys: box => settingsUI.renderKeys(box) },
  spots: [...SPOTS.map(([name, x, z]) => ({ name, run: () => teleportTo(name, x, z) })), { name: 'Garage', run: () => teleportGarage() }],
  items: [
    { page: 'game', group: 'Drive', label: () => 'Resume', run: () => {}, main: true },
    ...RACES.map(r => ({ page: 'game', group: 'Races', label: () => 'Race: ' + r.name + ' (' + (r.length / 1000).toFixed(1) + ' km)', run: () => startRace(r.id), show: () => !race.id && !!net.sock })),
    { page: 'game', group: 'Drive', label: () => 'Leave race', run: () => leaveRace(), show: () => !!race.id },
    { page: 'game', group: 'Drive', label: () => 'Restart race', run: () => restartRace(), show: () => !!race.id && race.list.length <= 1 },
    { page: 'game', group: 'Drive', label: () => 'Reset car on the road', run: () => placeOnRoad(player.st.x, player.st.z), show: () => !race.id },
    { page: 'game', group: 'Car and view', label: () => 'Next car', run: () => nextCar(), stay: true },
    { page: 'game', group: 'Car and view', label: () => 'Camera: ' + ['close', 'medium', 'far', 'first person'][camS.mode], run: () => { camS.mode = (camS.mode + 1) % 4; }, stay: true },
    { page: 'game', group: 'Car and view', label: () => 'Photo mode', run: () => photoMode(true), show: () => !race.id && !touch },
    { page: 'game', group: 'Developer', label: () => 'Flip car model', run: () => { flips[player.id] = !flips[player.id]; localStorage.setItem('carFlip', JSON.stringify(flips)); setCarModel(player.id); }, stay: true, show: () => DEV },
    { page: 'game', group: 'Developer', label: () => 'Free camera', run: () => freeCamera(mode !== 'fly'), show: () => DEV },
    { page: 'game', group: 'Developer', label: () => 'Debug panel', run: () => dbg.toggle(), show: () => DEV },
    { page: 'online', group: 'World', label: () => 'Lobby: change world', run: () => openLobby(), show: () => !!net.sock },
    { page: 'online', group: 'World', label: () => 'Copy world code: ' + net.world?.code, run: () => copyCode(), show: () => net.world?.mode === 'private', stay: true },
    { page: 'online', group: 'World', label: () => 'Leaderboard', run: () => UI.toggleLeaderboard() },
    { page: 'online', group: 'World', label: () => 'Credits', run: () => showCredits() },
  ],
});
// ---- start screen: the camera circles the car, which sits to the right of the sign-in panel
function startCamera(c) {
  const a = c.yaw + 2.4 + t * 0.12, d = 8.5; camera.position.set(c.x + Math.sin(a) * d, c.y + 2.2, c.z + Math.cos(a) * d);
  const shift = innerWidth > 700 ? 2.4 : 0; camera.lookAt(c.x + Math.cos(a) * shift, c.y + 0.8, c.z - Math.sin(a) * shift);
}
// ---- a menu, the map or the settings are open: the world cannot pause online, so the car stops itself and holds
const overlayOpen = () => lobby.isOpen() || menu.isOpen() || mapUI.isOpen() || UI.leaderboardOpen();
function holdCar(c) {
  inp.steer = steerRaw = 0; inp.handbrake = Math.abs(c.u) < 4; car.cruise = 0;
  inp.brake = c.u > 0.6 ? 1 : 0; inp.throttle = c.u < -0.6 ? 1 : 0;      // brake forwards motion; in reverse the throttle is the brake
  if (Math.abs(c.u) <= 0.6) inp.handbrake = true;
}
// a hidden tab does not simulate: stop the car so it does not shoot off on return, and tell the others it is standing
document.addEventListener('visibilitychange', () => { if (!document.hidden || !player.st) return; freezeCar(player.st); const c = player.st; if (net.sock && net.joined && net.inWorld) net.sock.emit('state', { x: c.x, y: c.y, z: c.z, yaw: c.yaw, u: 0, v: 0, r: 0, ft: footState() }); });
// ---- on foot: V gets out of the (stopped) car and back in; the car stays where it was left
walker = createWalker({ scene, solids, sKey, probe: probeGround, floorAt: (x, z) => promenade.floorAt(x, z) ?? interiors.floorAt(x, z) ?? pavements.heightAt(x, z), indoorAt: promenade.indoorAt, bounds: BOUNDS, rooms: interiors, crowd: pedestrians.bodies });
let me3d = null, engineWas = true, footInp = { fwd: 0, strafe: 0, turn: 0, run: false };
const footState = () => (walker?.active ? [walker.x, walker.y, walker.z, walker.yaw, walker.speed].map(n => Math.round(n * 100) / 100) : undefined);
function toggleFoot() {
  const c = player.st;
  if (walker.active) {
    if (walker.carDistance() > 4.2) { UI.toast(`Walk back to your car (${Math.round(walker.carDistance())} m)`, 'blue'); return; }
    endWalk(); return;
  }
  if (mode !== 'drive' || garage.open || document.body.classList.contains('atstart')) return;
  if (race.id) { UI.toast('You cannot get out during a race', 'blue'); return; }
  if (Math.abs(c.kmh) > 6 || c.air || c.U[1] < 0.8) { UI.toast('Stop the car first', 'blue'); return; }
  freezeCar(c); releaseKeys(); inp.throttle = inp.brake = inp.steer = steerRaw = 0; car.cruise = 0; engineWas = car.engine; car.engine = false;
  const name = net.name || 'You';
  if (!me3d || me3d.name !== name) me3d = { name, man: makeCharacter({ paint, merge, tag: nameTag(name) }) };
  const h = hullOf();
  walker.start({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, hl: h.hl, hw: h.hw }, me3d.man);
  mode = 'foot'; document.body.classList.add('onfoot'); camera.near = 0.12; camera.fov = 62; camera.updateProjectionMatrix();
}
function endWalk() {
  walker.stop(); car.engine = engineWas; releaseKeys(); if (mode === 'foot') mode = 'drive'; document.body.classList.remove('onfoot');
  camera.near = 0.8; camera.updateProjectionMatrix(); camS.yaw = player.st.yaw; camS.orbitYaw = camS.orbitPitch = 0; camS.fov = camera.fov;
}
function walkFrame(c, dt) {
  const K = prefs.keys, down = a => !!keys[K[a]], quiet = overlayOpen();
  const fwd = (down('throttle') || keys.ArrowUp || touch?.gas ? 1 : 0) - (down('brake') || keys.ArrowDown || touch?.brake ? 1 : 0);
  const strafe = (down('right') || keys.ArrowRight ? 1 : 0) - (down('left') || keys.ArrowLeft ? 1 : 0);
  const turn = (touch?.right ? 1 : 0) - (touch?.left ? 1 : 0);
  footInp = quiet ? { fwd: 0, strafe: 0, turn: 0, run: false } : { fwd, strafe, turn, run: !!(keys.ShiftLeft || keys.ShiftRight) };
  freezeCar(c); walker.update(footInp, dt); walker.camera(camera, footInp, camS.drag, dt);
  updateAudio(c, player.spec, t);
  const how = touch ? 'Tap:' : `[${keyHint('onFoot')}]`;
  UI.setPrompt(walker.carDistance() < 4.2 ? `${how} Get in the car` : '', toggleFoot);
  setText('zone', ZONES[W.zoneAt(walker.x, walker.z)]);
}
// ---- phones and tablets get on-screen controls; the Esc menu then also carries the teleport spots
const touch = isTouch() ? initTouch({ foot: () => toggleFoot(), menu: () => menu.toggle(), map: () => { if (!garage.open) { menu.close(); mapUI.toggle(); } } }) : null;
addEventListener('pointerdown', () => { if (touch) initAudio(); });
// ---- main loop
const ZONES = { highlands: 'GREEN HIGHLANDS', city: 'HARBOUR CITY', mountain: 'THE PEAKS', desert: 'RED DESERT', port: 'THE PORT', track: 'SPEEDWAY', island: 'PALM ISLAND', valley: 'GREEN VALLEY' };
const clock = new THREE.Clock(), v3 = new THREE.Vector3(); let t = 0, frameNo = 0, flipT = 0;
setText('info', touch ? 'tap MENU for settings and teleport' : 'Esc = menu and settings');
function frame() {
  requestAnimationFrame(frame);                                   // scheduled first so one bad frame can never freeze the game
  const dt = Math.min(clock.getDelta(), 0.25); t += dt;          // real time down to 4 FPS; longer gaps (a hidden tab) are skipped
  const c = player.st, S = player.spec;
  if (mode === 'drive') {
    if (garage.open) { freezeCar(c); inp.throttle = inp.brake = 0; stepCar(c, inp, S, 0); } else { const overlay = overlayOpen(); readInput(dt); if (overlay) holdCar(c); else if (settings.damageDrive) damageSys?.affect(inp, c.kmh); for (let left = dt; left > 1e-6; left -= 1 / 60) { const h = Math.min(left, 1 / 60); stepCar(c, inp, S, h); collideProps(c, S, h); } }
    if (c.drowned && !race.id) { UI.toast('Your car was swept away - back on the road', 'blue'); respawn(roadQuery(c.x, c.z, 1e4).s); }
    // lying on the roof or a side and not moving: put it back on its wheels where it is (works in a race too)
    flipT = c.U[1] < 0.35 && Math.abs(c.kmh) < 8 ? flipT + dt : 0;
    if (flipT > 2.5) { flipT = 0; placeCar(c, c.x, c.z, c.yaw); UI.toast('Car flipped - back on its wheels', 'blue'); }
    // the body is a real rigid body: pose comes straight from the physics quaternion (pitch / roll / dive / squat emerge from the suspension)
    player.root.position.set(c.x, c.y, c.z); player.root.quaternion.set(c.mq[0], c.mq[1], c.mq[2], c.mq[3]); player.body.rotation.set(0, 0, 0);
    // FX: tyre marks, smoke, dust, spray - all driven by per-wheel physics
    carFx(c, S, dt); updateDbgVectors(c);
    updateRig(player.body.userData.rig, c, S, inp.brake > 0.05 && c.u > 0.5 || inp.handbrake, dt);
    updateDrift(c, dt); driftZoneHint(c, performance.now()); updateHud(c, S); updateAudio(c, S, t);
    if (garage.open) garageCamera(c, dt); else chaseCamera(c, dt);
    if (document.body.classList.contains('atstart')) startCamera(c);
    { const ng = garage.open ? null : nearGarage(c); const nr = (garage.open || race.id) ? null : nearRace(c); const how = touch ? 'Tap:' : `[${keyHint('interact')}]`;
      const out = !ng && !nr && !garage.open && !race.id && Math.abs(c.kmh) < 3 && Math.hypot(c.x - W.PROMENADE.x, c.z - W.PROMENADE.z) < 150;      // by the pedestrian street: offer to get out
      UI.setPrompt(ng ? `${how} Open ${ng.name}` : nr ? `${how} Join ${nr.name}` : out ? `${touch ? 'Tap:' : `[${keyHint('onFoot')}]`} Get out and walk` : '', ng ? () => openGarage(ng) : out ? toggleFoot : joinNearbyRace); }
    garageFx.forEach((f, i) => { const k = 0.16 + 0.07 * Math.sin(t * 3 + i); f.disc.visible = f.beam.visible = !garage.open; f.disc.material.opacity = k; f.beam.material.opacity = k * 0.6; });
    setText('zone', ZONES[W.zoneAt(c.x, c.z)]);
  } else if (mode === 'foot') walkFrame(c, dt);
  else {
    const k = keys, sp = (k.ShiftLeft ? 260 : 70) * dt, f = new THREE.Vector3(Math.sin(fly.yaw) * Math.cos(fly.pitch), Math.sin(fly.pitch), Math.cos(fly.yaw) * Math.cos(fly.pitch)), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(-1);
    if (k.KeyW) camera.position.addScaledVector(f, sp); if (k.KeyS) camera.position.addScaledVector(f, -sp); if (k.KeyD) camera.position.addScaledVector(r, -sp); if (k.KeyA) camera.position.addScaledVector(r, sp);
    if (k.KeyE) camera.position.y += sp; if (k.KeyQ) camera.position.y -= sp; camera.lookAt(camera.position.clone().add(f));
  }
  netFrame(dt, c); raceFrame(dt, c); mapUI.draw(); damage.update(dt, { c: null }, player.root); updateHitbox(c); showDamage(); showTyres(c);
  updateFx(dt);
  sky.position.copy(camera.position);
  const fx = mode === 'drive' ? player.root.position : mode === 'foot' ? walker.char.root.position : camera.position;
  sun.position.copy(fx).addScaledVector(SUN_DIR, 400); sun.target.position.copy(fx);
  waterNormal.offset.set(t * 0.004, t * 0.002); waterU.uTime.value = t; clouds.position.x = (t * 6) % 600;
  if (!canDraw()) return;
  hideFar(performance.now()); promenade.update(camera.position); interiors.update(camera, settings.drawDistance, performance.now(), walker?.active ? interiors.at(walker.x, walker.z, walker.y) : null); grass.update(camera.position.x, camera.position.z); lod.update(camera.position, performance.now()); updateTerrainLod(camera.position, settings.drawDistance); autoResolution(performance.now());
  fpsAvg += (1 / Math.max(dt, 1e-3) - fpsAvg) * 0.05; if (mode === 'drive') { fxLines.draw(settings.quality === 'low' || !settings.speedLines ? 0 : Math.min(1, Math.max(0, (c.kmh - 160) / 140))); updateVoices(c, dt, t); rumble(c, navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null, performance.now()); } dbg.update(performance.now());
  if (settings.showFps && (frameNo = (frameNo + 1) % 20) === 0) setText('fps', Math.round(fpsAvg) + ' FPS');
  if (canDraw()) renderer.render(scene, camera);
  if (ld && (player.body.userData.rig || performance.now() - bootAt > 20000)) { ld.remove(); ld = null; if (settings.traffic) realTraffic.preload(); }
}
let ld = $('load'); const bootAt = performance.now();
frame();
if (DEV) window.__dbg = { solids, tick: (n = 1) => { for (let i = 0; i < n; i++) { stepCar(player.st, inp, player.spec, 1 / 60); collideProps(player.st, player.spec, 1 / 60); } const c = player.st; player.root.position.set(c.x, c.y, c.z); player.root.quaternion.set(c.mq[0], c.mq[1], c.mq[2], c.mq[3]); showDamage(); }, damage: () => damageSys, solids, scenery, FX,placeCar, walker, toggleFoot, net, respawn, inp, settings, skN: () => skN, styleHolder, fillCar, openGarage, garage, scene, camera, player, W, renderer, keys, get mode() { return mode; }, set mode(v) { mode = v; }, fly, camS };
