// visuals.js - procedural material detail: tileable noise textures (grass / sand / rock / pavement / asphalt), terrain shader patch (4-way splat with
// two detail scales + fake normal perturbation), grass tufts that follow the player.
import * as THREE from 'three';

// ---- tileable value noise (periodic lattice), fbm, returned as Float32Array in 0..1
function tileNoise(size, cells, octaves, seed) {
  const rnd = (() => { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, lat = new Float32Array(n * n); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const x0 = new Int32Array(size), x1 = new Int32Array(size), wx = new Float32Array(size);
    for (let x = 0; x < size; x++) { const fx = x / size * n, ix = Math.floor(fx), u = fx - ix; x0[x] = ix % n; x1[x] = (ix + 1) % n; wx[x] = u * u * (3 - 2 * u); }
    for (let y = 0, i = 0; y < size; y++) {
      const fy = y / size * n, iy = Math.floor(fy), uy = fy - iy, sy = uy * uy * (3 - 2 * uy), r0 = (iy % n) * n, r1 = ((iy + 1) % n) * n;
      for (let x = 0; x < size; x++, i++) {
        const a = lat[r0 + x0[x]], top = a + (lat[r0 + x1[x]] - a) * wx[x], c = lat[r1 + x0[x]], low = c + (lat[r1 + x1[x]] - c) * wx[x];
        out[i] += amp * (top + (low - top) * sy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
function texFrom(size, fn, { repeat = true, srgb = true, normalize = false } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), px = new Float32Array(size * size * 3); let sum = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, [r, gg, b] = fn(x, y, i); px[i * 3] = r; px[i * 3 + 1] = gg; px[i * 3 + 2] = b; sum += r; }
  const shift = normalize ? 127.5 - sum / (size * size) : 0;           // detail maps are re-centred on mid grey so they brighten/darken the base colour without changing its average
  for (let i = 0; i < size * size; i++) { im.data[i * 4] = px[i * 3] + shift; im.data[i * 4 + 1] = px[i * 3 + 1] + shift; im.data[i * 4 + 2] = px[i * 3 + 2] + shift; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
const g8 = v => { v = Math.max(0, Math.min(255, v * 255)); return [v, v, v]; };
// painted ground tile: thousands of small marks, wrapped at the edges, then each channel re-centred on mid grey (it only modulates the base colour)
function paintedTex(size, base, count, mark) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true });
  let a = 1234; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) { const x = r() * size, y = r() * size, seed = a; for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { if (x + ox < -24 || x + ox > size + 24 || y + oy < -24 || y + oy > size + 24) continue; a = seed; mark(g, x + ox, y + oy, r, i / count); } a = seed; mark({ beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {}, ellipse() {}, fill() {} }, 0, 0, r, i / count); }
  const im = g.getImageData(0, 0, size, size), d = im.data, sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, d[i + k] * 127.5 / (sum[k] / (size * size))));
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
// relief from a picture: what is darker lies deeper (mortar joints, window recesses, gaps between stones)
function dataTex(w, h, data) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function normalsOf(w, h, height, strength) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++) {
    const row = y * w, up = ((y + h - 1) % h) * w, down = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++, i += 4) {
      const dx = (height[row + (x + 1 === w ? 0 : x + 1)] - height[row + (x === 0 ? w - 1 : x - 1)]) * strength, dy = (height[down + x] - height[up + x]) * strength, k = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      out[i] = 127.5 - dx * k; out[i + 1] = 127.5 + dy * k; out[i + 2] = 127.5 + k; out[i + 3] = 255;
    }
  }
  return dataTex(w, h, out);
}
const pixels = cv => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
export function normalFromCanvas(cv, strength = 2.5) {
  const d = pixels(cv), n = cv.width * cv.height, h = new Float32Array(n); for (let i = 0; i < n; i++) h[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.55 + d[i * 4 + 2] * 0.15) / 255;
  return normalsOf(cv.width, cv.height, h, strength);
}
// glass is smooth and catches the sun, everything round it is matt: found by its blue tint
export function glossFromCanvas(cv, wall = 0.9) {
  const d = pixels(cv), out = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) { const v = d[i + 2] > d[i] + 22 ? 40 : wall * 255; out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255; }
  return dataTex(cv.width, cv.height, out);
}
// fine stony grain, for asphalt and concrete
export function grainNormal(strength = 3) { const S = 256, a = tileNoise(S, 64, 2, 91), b = tileNoise(S, 16, 3, 17), h = new Float32Array(S * S); for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.8 + b[i] * 0.35; return normalsOf(S, S, h, strength); }
// the painted houses: boards or courses on the walls, rows of tiles on the roofs, weathered paint everywhere (from the
// position in the world, since these models carry colours only)
export function houseMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), noise = texFrom(256, (() => { const a = tileNoise(256, 8, 4, 5), b = tileNoise(256, 64, 2, 8); return (x, y, i) => g8(0.5 + (a[i] - 0.5) * 0.7 + (b[i] - 0.5) * 0.8); })(), { srgb: false, normalize: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.tN = { value: noise };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP; varying vec3 vHN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vHP = (modelMatrix * p).xyz; vHN = normalize(mat3(modelMatrix) * n); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP; varying vec3 vHN; uniform sampler2D tN;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vHN); float along = vHP.x * n.z - vHP.z * n.x; float nearK = 1.0 - smoothstep(60.0, 220.0, length(vHP - cameraPosition));
        float grain = texture2D(tN, vec2(along, vHP.y) / 2.3).r * 0.6 + texture2D(tN, vHP.xz / 9.0 + vHP.y / 13.0).r * 0.4;
        float k = 0.72 + 0.56 * grain;
        if (abs(n.y) < 0.3) { float row = fract(vHP.y / 0.24); k *= 1.0 - nearK * 0.24 * (1.0 - smoothstep(0.0, 0.16, row)); k *= 1.0 + nearK * 0.07 * (row - 0.5); }
        else if (abs(n.y) < 0.97) { float c = vHP.y / 0.2, row = fract(c), col = fract(along / 0.34 + floor(c) * 0.5); k *= 1.0 - nearK * (0.34 * (1.0 - smoothstep(0.0, 0.3, row)) + 0.2 * (1.0 - smoothstep(0.0, 0.08, col))); k *= 0.9 + 0.2 * fract(sin(floor(c) * 37.0 + floor(along / 0.34 + floor(c) * 0.5) * 91.0) * 437.5) * nearK + 0.1 * (1.0 - nearK); }
        diffuseColor.rgb *= k; }`);
  };
  m.customProgramCacheKey = () => 'house-surface';
  return m;
}
// rain streaks under ledges and uneven fading, laid over a facade's own picture by world position; windows stay clean
let weatherNoise = null;
export function weather(m) {
  weatherNoise ||= texFrom(256, (() => { const a = tileNoise(256, 8, 4, 31), b = tileNoise(256, 64, 2, 47); return (x, y, i) => g8(0.5 + (a[i] - 0.5) * 0.9 + (b[i] - 0.5) * 0.5); })(), { srgb: false, normalize: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.tW = { value: weatherNoise };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWx = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWx; uniform sampler2D tW;').replace('#include <map_fragment>', `#include <map_fragment>
      { float u = vWx.x + vWx.z;
        float broad = texture2D(tW, vec2(u / 37.0, vWx.y / 29.0)).r, streak = texture2D(tW, vec2(u / 3.1, vWx.y / 41.0)).r;
        float k = 0.84 + 0.32 * broad - 0.2 * smoothstep(0.52, 0.85, streak);
        float pane = step(0.04, diffuseColor.b - diffuseColor.r);
        diffuseColor.rgb *= mix(k, 1.0, pane); }`);
  };
  m.customProgramCacheKey = () => 'weathered';
}
export function detailTextures() {
  const S = 256, n1 = tileNoise(S, 4, 5, 11), n2 = tileNoise(S, 16, 3, 23), n3 = tileNoise(S, 8, 4, 37), n4 = tileNoise(S, 32, 2, 41);
  const grass = paintedTex(512, '#5c8a38', 9000, (g, x, y, r, t) => {        // individual blades, a few straw-coloured ones
    const len = 7 + r() * 13, lean = (r() - 0.5) * 9, straw = r() < 0.1; g.strokeStyle = straw ? `hsl(${48 + r() * 12},48%,${46 + r() * 20}%)` : `hsl(${78 + r() * 36},${38 + r() * 24}%,${22 + t * 18 + r() * 18}%)`;
    g.lineWidth = 1.4 + r() * 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.3, y - len * 0.6, x + lean, y - len); g.stroke(); });
  const sand = paintedTex(512, '#c9b183', 14000, (g, x, y, r) => {          // grains, small pebbles and shell flecks (no stripes)
    const pebble = r() < 0.025, rad = pebble ? 2.2 + r() * 3.5 : 0.8 + r() * 1.5; g.fillStyle = pebble ? `hsl(${25 + r() * 20},${14 + r() * 20}%,${38 + r() * 45}%)` : `hsl(${34 + r() * 12},${30 + r() * 25}%,${52 + r() * 28}%)`;
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 7); g.fill(); });
  const macro = texFrom(S, (x, y, i) => g8(0.5 + (n1[i] - 0.5) * 1.5), { normalize: true, srgb: false });                              // large dry / lush patches
  const rock = texFrom(S, (x, y, i) => { const r = 1 - Math.abs(n3[i] * 2 - 1); return g8(0.34 + r * 0.5 + (n2[i] - 0.5) * 0.3 + Math.sin((y / S + n1[i] * 0.4) * 6.283 * 7) * 0.05); }, { normalize: true, srgb: false });   // ridged strata
  const pave = texFrom(S, (x, y, i) => { const line = (x % 64 < 2 || y % 64 < 2) ? -0.12 : 0; return g8(0.52 + (n2[i] - 0.5) * 0.3 + (n4[i] - 0.5) * 0.25 + line); }, { normalize: true, srgb: false });
  return { grass, sand, rock, pave, macro };
}
export function asphaltTextures(plain = false, edges = true) {   // 12 m x 16 m tile: worn lanes, tar seams, patches, cracks, aggregate; returns {map, rough}
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d'); g.scale(2, 2); const r = document.createElement('canvas'); r.width = W; r.height = H; const q = r.getContext('2d');
  const rng = (() => { let a = 77; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  g.fillStyle = '#3a3c41'; g.fillRect(0, 0, W, H); q.fillStyle = '#e4e4e4'; q.fillRect(0, 0, W, H);
  for (let i = 0; i < 16000; i++) { const v = 40 + rng() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},${0.18 + rng() * 0.25})`; g.fillRect(rng() * W, rng() * H, 1 + rng() * 2.2, 1 + rng() * 2.2); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(170,170,175,${0.12 + rng() * 0.2})`; g.fillRect(rng() * W, rng() * H, 1, 1); }
  for (const x of plain ? [] : [W * .235, W * .765]) { const wd = W * 0.1, gr = g.createLinearGradient(x - wd, 0, x + wd, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.17)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - wd, 0, wd * 2, H);   // worn wheel tracks: soft gradient, no hard edges
    const gq = q.createLinearGradient(x - wd, 0, x + wd, 0); gq.addColorStop(0, 'rgba(120,120,120,0)'); gq.addColorStop(0.5, 'rgba(120,120,120,.3)'); gq.addColorStop(1, 'rgba(120,120,120,0)'); q.fillStyle = gq; q.fillRect(x - wd, 0, wd * 2, H); }
  for (let k = 0; k < 9; k++) { const x = rng() * W, y = rng() * H, rr = 40 + rng() * 70, gr = g.createRadialGradient(x, y, 4, x, y, rr); const dk = rng() < 0.5; gr.addColorStop(0, dk ? 'rgba(20,20,24,.16)' : 'rgba(150,150,155,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }   // soft mottling instead of hard-edged patches
  g.strokeStyle = 'rgba(8,8,10,.22)'; g.lineWidth = 1.2; for (let y of [H * .31, H * .83]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (rng() - .5) * 6); g.stroke(); }          // tar seams
  g.lineWidth = 0.6; g.strokeStyle = 'rgba(8,8,10,.2)'; for (let k = 0; k < 4; k++) { let x = rng() * W, y = rng() * H; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (rng() - .5) * 22; y += rng() * 16; g.lineTo(x, y); } g.stroke(); }      // cracks
  for (let k = 0; k < 6; k++) { const x = rng() * W, y = rng() * H, rr = 8 + rng() * 14, gr = g.createRadialGradient(x, y, 1, x, y, rr); gr.addColorStop(0, 'rgba(10,10,12,.16)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }  // oil
  // repairs: darker, newer asphalt cut in as rectangles, with their sealed joints; and long cracks filled with tar
  if (!plain) for (let k = 0; k < 2; k++) { const w = 26 + rng() * 46, h = 24 + rng() * 52, x = W * 0.1 + rng() * (W * 0.8 - w), y = rng() * (H - h); g.fillStyle = 'rgba(14,15,18,.3)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(6,6,8,.45)'; g.lineWidth = 0.9; g.strokeRect(x, y, w, h); q.fillStyle = 'rgba(150,150,150,.22)'; q.fillRect(x, y, w, h); }
  g.strokeStyle = 'rgba(7,7,9,.5)'; g.lineWidth = 0.8; for (let k = 0; k < 3; k++) { let x = W * 0.12 + rng() * W * 0.76, y = rng() * H; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 22; s++) { x += (rng() - .5) * 7; y += 3 + rng() * 6; g.lineTo(x, y); } g.stroke(); }
  const edge = (x, a) => { for (let y = 0; y < H; y += 2) if (rng() > 0.06) { g.fillStyle = `rgba(236,236,228,${a * (0.75 + rng() * 0.25)})`; g.fillRect(x, y, 4, 2.2); } };
  if (!plain && edges) { edge(W * 0.045, 0.95); edge(W * 0.955 - 4, 0.95); }                                                                                   // worn edge lines
  for (let k = 0; k < (plain ? 0 : 2); k++) for (let y = k * 256 + 24; y < k * 256 + 136; y += 2) if (rng() > 0.1) { g.fillStyle = `rgba(242,194,48,${0.8 + rng() * 0.2})`; g.fillRect(W / 2 - 2, y, 4, 2.2); }          // dashed centre line
  for (let i = 0; i < 30000; i++) { const v = rng(), x = rng() * W, y = rng() * H, s = 0.4 + rng() * 0.45; g.fillStyle = v < 0.55 ? `rgba(14,15,17,${0.14 + rng() * 0.18})` : v < 0.97 ? `rgba(112,113,117,${0.12 + rng() * 0.16})` : `rgba(185,181,172,${0.14 + rng() * 0.18})`; g.fillRect(x, y, s, s); }   // fine aggregate, over the paint too
  const map = new THREE.CanvasTexture(c), rough = new THREE.CanvasTexture(r); map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; } return { map, rough };
}

// ---- terrain material: vertex colour (macro tint) x detail textures chosen by a per-vertex splat (grass, sand, rock, pavement).
// Per pixel on top: steep ground breaks into rock (mapped from three sides so cliffs do not smear), bare soil patches show through the
// grass, and a bump from the same detail gives the light something to catch.
export function terrainMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.tG = { value: tex.grass }; sh.uniforms.tS = { value: tex.sand }; sh.uniforms.tR = { value: tex.rock }; sh.uniforms.tP = { value: tex.pave }; sh.uniforms.tM = { value: tex.macro };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSplat; varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vWN = normal; vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tG; uniform sampler2D tS; uniform sampler2D tR; uniform sampler2D tP; uniform sampler2D tM; varying vec4 vSplat; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <map_fragment>', `
        vec2 wp = vWP.xz, wr = mat2(0.8, 0.6, -0.6, 0.8) * wp;                                   // rotated second sample hides the tiling
        vec3 wn = normalize(vWN);
        float nearK = 1.0 - smoothstep(180., 720., length(vWP - cameraPosition));                  // fade fine detail with distance: no shimmering
        float big = texture2D(tM, wp / 340.).r, mid = texture2D(tM, wr / 77.).r, fine = texture2D(tM, wp / 23.).r;
        float cliff = smoothstep(0.13, 0.30, (1.0 - wn.y) + (fine - 0.5) * 0.24) * (1.0 - vSplat.w);
        vec4 sp = vSplat * (1.0 - cliff); sp.z += cliff;
        float soil = smoothstep(0.60, 0.74, texture2D(tM, wr / 41.).r * 0.65 + texture2D(tM, wp / 9.).r * 0.35) * sp.x;
        vec3 dg = texture2D(tG, wp / 3.4).rgb * texture2D(tG, wr / 14.0).rgb * 4.0;
        vec3 ds = texture2D(tS, wp / 2.6).rgb * texture2D(tS, wr / 15.0).rgb * 4.0;
        vec3 aw = pow(abs(wn), vec3(4.0)); aw /= (aw.x + aw.y + aw.z);
        float dr = 4.2 * (aw.x * texture2D(tR, vWP.zy / 19.).r * texture2D(tR, vWP.zy / 3.1).r + aw.y * texture2D(tR, wp / 19.).r * texture2D(tR, wp / 3.1).r + aw.z * texture2D(tR, vWP.xy / 19.).r * texture2D(tR, vWP.xy / 3.1).r);
        float dp = texture2D(tP, wp / 8.).r * texture2D(tP, wp / 1.7).r * 4.0;
        vec3 grit = texture2D(tS, wr / 1.9).rgb;
        vec3 dtl = sp.x * mix(dg, grit * 2.0, soil) + sp.y * ds + vec3(sp.z * dr + sp.w * dp);
        dtl = mix(vec3(1.0), dtl, nearK);
        vec3 patches = mix(vec3(0.84, 0.96, 0.96), vec3(1.22, 1.04, 0.70), smoothstep(0.4, 0.62, big)) * (0.70 + 0.60 * mid) * (0.86 + 0.28 * fine);
        float red = smoothstep(1.15, 1.45, diffuseColor.r / max(diffuseColor.g, 0.001));        // only desert rock lies in strata
        vec3 stone = mix(vec3(0.225, 0.215, 0.195) * (0.55 + 0.9 * mid), vec3(0.235, 0.19, 0.15) * (0.85 + 0.3 * sin(vWP.y * 0.45 + mid * 9.0)), red) * (0.65 + 0.75 * fine);
        diffuseColor.rgb = mix(diffuseColor.rgb, stone, cliff * (0.7 + 0.3 * smoothstep(0.35, 0.65, big)));
        diffuseColor.rgb *= clamp(dtl, 0.4, 1.7) * mix(vec3(1.0), patches, sp.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.125, 0.062) * mix(vec3(1.0), grit * 2.0, nearK) * (0.75 + 0.5 * mid), soil * 0.85);
        float tH = nearK * (sp.x * mix(dot(dg, vec3(0.333)) * 0.06, grit.r * 0.035, soil) + sp.y * dot(ds, vec3(0.333)) * 0.025 + sp.z * dr * 0.4 + sp.w * dp * 0.008);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dFdx(tH) * r1 + dFdy(tH) * r2); normal = normalize(abs(det) * normal - grad); }`);
  };
  return mat;
}
// ---- grass tufts: crossed alpha quads scattered on grass around the player, deterministic per world cell so they never "swim"
export function grassField(scene, { ok, height, count = 9000, radius = 80, cell = 1.55 }) {
  const known = new Map();                                       // per cell: ground height, or null where no grass grows (the checks are costly)
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const x = 8 + Math.random() * 112, h = 50 + Math.random() * 74, lean = (Math.random() - .5) * 26, gr = g.createLinearGradient(0, 128, 0, 128 - h); gr.addColorStop(0, '#5c8f34'); gr.addColorStop(1, `hsl(${85 + Math.random() * 25},60%,${42 + Math.random() * 14}%)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - 3, 128); g.quadraticCurveTo(x + lean * .3, 128 - h * .6, x + lean, 128 - h); g.quadraticCurveTo(x + lean * .3 + 2, 128 - h * .55, x + 3, 128); g.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const q1 = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), q2 = q1.clone().rotateY(Math.PI / 2), pos = [], uv = [], idx = [];
  for (const q of [q1, q2]) { const o = pos.length / 3; pos.push(...q.attributes.position.array); uv.push(...q.attributes.uv.array); idx.push(...[...q.index.array].map(v => v + o)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, count); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.count = 0; scene.add(mesh);
  const d = new THREE.Object3D(), col = new THREE.Color(); let lx = 1e9, lz = 1e9, cap = count;
  const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fg = fc.getContext('2d');
  for (const [x, y] of [[18, 22], [42, 14], [32, 34], [50, 36], [12, 42]]) { fg.strokeStyle = '#4f7d2e'; fg.lineWidth = 2; fg.beginPath(); fg.moveTo(32, 64); fg.lineTo(x, y); fg.stroke(); fg.fillStyle = '#ffffff'; for (let a = 0; a < 5; a++) { fg.beginPath(); fg.arc(x + Math.cos(a * 1.257) * 4, y + Math.sin(a * 1.257) * 4, 3.4, 0, 7); fg.fill(); } fg.fillStyle = '#ffd23a'; fg.beginPath(); fg.arc(x, y, 2.4, 0, 7); fg.fill(); }
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace;
  const flowers = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: ftex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }), 2600), stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x9a9388, roughness: 1, flatShading: true }), 2600);
  for (const m of [flowers, stones]) { m.frustumCulled = false; m.receiveShadow = true; m.count = 0; scene.add(m); }
  const PETALS = [0xffffff, 0xffe45c, 0xff9ec4, 0xb9a1ff, 0xff7a5c];
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  return { mesh, setCap(v, r) { cap = Math.min(count, v); if (r) radius = r; lx = 1e9; }, update(px, pz, force) {
    if (!force && Math.hypot(px - lx, pz - lz) < 14) return; if (known.size > 200000) known.clear(); lx = px; lz = pz; let n = 0;
    let nf = 0, ns = 0; flowers.visible = stones.visible = mesh.visible;
    const cx0 = Math.floor((px - radius) / cell), cx1 = Math.floor((px + radius) / cell), cz0 = Math.floor((pz - radius) / cell), cz1 = Math.floor((pz + radius) / cell);
    for (let cz = cz0; cz <= cz1 && n < cap; cz++) for (let cx = cx0; cx <= cx1 && n < cap; cx++) {
      const x = (cx + hash(cx, cz)) * cell, z = (cz + hash(cz + 91, cx - 17)) * cell, dd = Math.hypot(x - px, z - pz); if (dd > radius) continue;
      if (hash(cx * 3 + 1, cz * 5 + 2) > 1 - 0.15 * (1 - dd / radius) - 0.35) continue;                      // thin out with distance
      const key = cx * 65536 + cz; let gy = known.get(key); if (gy === undefined) known.set(key, gy = ok(x, z) ? height(x, z) : null); if (gy === null) continue; const s = 0.55 + hash(cx + 5, cz + 9) * 0.9, fade = Math.min(1, (radius - dd) / 15);
      const kind = hash(cx + 31, cz - 57), patch = hash(Math.floor(x / 9), Math.floor(z / 9));
      if (patch > 0.82 && kind < 0.3 && nf < 2600) { d.position.set(x + 0.5, gy - 0.02, z + 0.3); d.rotation.set(0, kind * 20, 0); d.scale.setScalar((0.28 + kind * 0.6) * fade); d.updateMatrix(); flowers.setMatrixAt(nf, d.matrix); flowers.setColorAt(nf++, col.set(PETALS[Math.floor(hash(Math.floor(x / 9) + 5, Math.floor(z / 9)) * PETALS.length)])); }
      if (kind > 0.965 && ns < 2600) { const r = (0.05 + hash(cx - 3, cz + 8) * 0.14) * fade; d.position.set(x - 0.6, gy + r * 0.25, z - 0.4); d.rotation.set(kind * 40, kind * 90, 0); d.scale.set(r * 1.4, r * 0.75, r); d.updateMatrix(); stones.setMatrixAt(ns++, d.matrix); }
      d.position.set(x, gy - 0.03, z); d.rotation.set(0, hash(cx, cz + 3) * 6.283, 0); d.scale.set(s * 1.1 * fade, s * (0.7 + hash(cx - 7, cz) * 0.5) * fade, s * 1.1 * fade); d.updateMatrix(); mesh.setMatrixAt(n, d.matrix);
      mesh.setColorAt(n, col.setHSL(0.22 + hash(cx, cz - 4) * 0.08, 0.35, 0.72 + hash(cx + 2, cz + 2) * 0.25)); n++; }
    flowers.count = nf; stones.count = ns; for (const m of [flowers, stones]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } };
}
