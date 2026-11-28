// damage.js - what a crash looks like: dented bodywork, flying bits of paint / plastic / glass, a screen jolt, smoke from a battered engine.
import * as THREE from 'three';

const MAX = 260;
// smooth noise 0..1: the same for every mesh at the same spot, so layers of the body fold together
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  const at = (a, b, c) => hash(i + a, j + b, k + c);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// How a car body gives way, for a point: a = metres in from the struck face, l = sideways from the blow, h = above its
// height. Returns how far it moves in (and, on top surfaces, up), or null if it does not move. The movement shrinks
// evenly from the face to the end of the crumple zone, so nothing passes through what lies behind it.
export function crush(a, l, h, depth, narrow) {
  const zone = depth * 1.5 + 0.25, wide = narrow ? 0.45 : 1.1;
  if (a >= zone || a < -0.5 || Math.abs(l) >= wide || h > 0.62 || h < -0.5) return null;
  const across = narrow ? 1 - (l / wide) * (l / wide) : 1 - ease(wide * 0.62, wide, Math.abs(l));       // a wall flattens the whole end, a post cuts a notch
  const height = (1 - ease(0.18, 0.62, h)) * ease(-0.5, -0.25, h);                                       // bumper height takes the blow
  const c = depth * across * height * (0.92 + 0.16 * noise3(l * 1.7, h * 1.9, 0.5));
  const along = c * (1 - Math.max(0, a) / zone);
  const fold = Math.max(0, 1 - Math.abs(a - zone * 0.72) / (zone * 0.3));                                 // the one crease across the bonnet or boot lid
  const up = depth * 0.3 * across * fold * ease(0.08, 0.28, h) * (1 - ease(0.45, 0.62, h));
  return along < 0.003 && up < 0.003 ? null : { along, up, c, zone };
}
// a star of cracks in a window, drawn by the glass itself around uCrack
function crackable(m, scale) {
  const u = { uCrack: { value: new THREE.Vector3() }, uSize: { value: 0 }, uScale: { value: scale } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrackP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrackP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrackP;\nuniform vec3 uCrack;\nuniform float uSize;\nuniform float uScale;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
if (uSize > 0.0) {
  vec3 d = (vCrackP - uCrack) * uScale; float r = length(d);
  if (r < uSize) {
    float a = atan(d.y, d.x + d.z) + 0.12 * sin(r * 31.0) + 0.05 * sin(r * 83.0);
    float rays = 1.0 - smoothstep(0.0, 0.012, abs(sin(a * 6.5)) * r / 6.5);
    float rings = (1.0 - smoothstep(0.0, 0.009, abs(fract(r * 9.0 + 0.18 * sin(a * 5.0)) - 0.5) / 9.0)) * step(r, uSize * 0.55);
    float core = 1.0 - smoothstep(0.02, 0.09, r);
    float c = clamp(max(max(rays, rings * 0.8), core) * (1.0 - r / uSize * 0.6), 0.0, 1.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.9, 0.93), c); gl_FragColor.a = max(gl_FragColor.a, c);
  }
}`);
  };
  m.customProgramCacheKey = () => 'cracked-glass';
  return u;
}
export function createDamage({ scene, fx, groundAt }) {
  const broken = new Set(); let glass = [];
  let soft = [], oldP = null, accN = null, moved = null; let total = 0, smokeAcc = 0, pull = 0;
  // debris pool
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35 }), MAX);
  mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh);
  const bits = Array.from({ length: MAX }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3() }));
  const dummy = new THREE.Object3D(), color = new THREE.Color(); let next = 0;
  for (let i = 0; i < MAX; i++) { dummy.scale.set(0, 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color.set(0)); }
  function throwBits(point, normal, vel, strength, paint) {
    const n = Math.min(45, Math.round(strength * 2.2));
    for (let k = 0; k < n; k++) {
      const b = bits[next], i = next; next = (next + 1) % MAX;
      const kind = Math.random(), glass = strength > 9 && kind < 0.35, plastic = !glass && kind < 0.88;
      b.life = 3 + Math.random() * 3; b.p.set(point.x + (Math.random() - 0.5) * 0.7, point.y + Math.random() * 0.5, point.z + (Math.random() - 0.5) * 0.7);
      const sp = 1.5 + Math.random() * strength * 0.45;
      b.v.set(vel.x * 0.5 + normal.x * sp * (Math.random() - 0.2) + (Math.random() - 0.5) * sp, 1 + Math.random() * sp * 0.7, vel.z * 0.5 + normal.z * sp * (Math.random() - 0.2) + (Math.random() - 0.5) * sp);
      b.w.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7); b.r.set(Math.random() * 3, Math.random() * 3, 0);
      if (glass) b.s.set(0.035 + Math.random() * 0.05, 0.012, 0.03 + Math.random() * 0.04); else b.s.set(0.03 + Math.random() * 0.1, 0.012 + Math.random() * 0.018, 0.025 + Math.random() * 0.06);
      mesh.setColorAt(i, color.set(glass ? 0xcfe8ff : plastic ? 0x17181b : paint));
    }
    if (strength > 8) {                                           // pieces of the car itself: bumper, grille, trim
      const parts = [[1.25, 0.17, 0.11, paint], [0.62, 0.15, 0.04, 0x15171a], [0.24, 0.13, 0.14, paint], [0.5, 0.04, 0.07, 0x15171a]];
      for (const [w, h, d, col] of parts.slice(0, strength > 15 ? 4 : strength > 11 ? 2 : 1)) {
        const b = bits[next], i = next; next = (next + 1) % MAX;
        b.life = 25; b.p.set(point.x + normal.x * 0.2, point.y, point.z + normal.z * 0.2);
        b.v.set(vel.x * 0.45 + normal.x * 2 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, vel.z * 0.45 + normal.z * 2 + (Math.random() - 0.5) * 3);
        b.w.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 4 - 2); b.r.set(0, Math.atan2(normal.x, normal.z), 0); b.s.set(w, h, d); mesh.setColorAt(i, color.set(col));
      }
    }
    mesh.instanceColor.needsUpdate = true;
  }
  const matsOf = o => (Array.isArray(o.material) ? o.material : [o.material]);
  // Done once when the car model is loaded, so a crash only has to move numbers around: the packed model data is unpacked into
  // plain arrays, a paint-scuff colour layer is added and the shaders are built for it (doing this at the moment of impact froze the game).
  function prepare(body) {
    soft = []; broken.clear(); glass = []; let most = 0;
    body.updateWorldMatrix(true, true);
    body.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || !o.material.transparent || o.material.opacity >= 0.95 || !/glass|window|wind|screen|vitre/i.test(o.name + ' ' + o.material.name)) return;
      o.material = o.material.clone(); o.material.userData = { ...o.material.userData }; glass.push({ o, u: crackable(o.material, o.matrixWorld.getMaxScaleOnAxis()) }); });
    body.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position) return; for (let p = o; p && p !== body; p = p.parent) if (p.userData.wheel) return;
      const src = o.geometry, g = src.clone(), n = src.attributes.position.count;
      const unpack = a => { const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(f, 3); };
      g.setAttribute('position', unpack(src.attributes.position)); if (src.attributes.normal) g.setAttribute('normal', unpack(src.attributes.normal));
      g.setAttribute('color', src.attributes.color ? unpack(src.attributes.color) : new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      g.computeBoundingSphere(); g.computeBoundingBox(); for (const name of ['position', 'normal', 'color']) g.attributes[name]?.setUsage(THREE.DynamicDrawUsage); o.geometry = g; for (const m of matsOf(o)) { m.vertexColors = true; m.needsUpdate = true; }
      const A = g.attributes; soft.push({ o, dirty: false, pos: A.position.array.slice(), nor: A.normal ? A.normal.array.slice() : null, col: A.color.array.slice() }); most = Math.max(most, n);
    });
    oldP = new Float32Array(most * 3); accN = new Float32Array(most * 3); moved = new Uint8Array(most);
    // rehearse one crash now, while loading: the browser compiles the dent code, so the first real hit is as quick as the rest
    body.updateWorldMatrix(true, true); for (let k = 0; k < 2; k++) dent(body, body.localToWorld(new THREE.Vector3(0, 0.55, 2)), new THREE.Vector3(0, 0, -1).transformDirection(body.matrixWorld), 20, 1.3);
    restore();
  }
  function restore() { for (const s of soft) { if (!s.dirty) continue; const A = s.o.geometry.attributes; for (const [a, saved] of [[A.position, s.pos], [A.normal, s.nor], [A.color, s.col]]) if (a && saved) { a.array.set(saved); a.clearUpdateRanges?.(); a.needsUpdate = true; } s.dirty = false; } }
  // Crush the bodywork the way sheet metal folds. The new position is a smooth function of the old one, the same for every mesh,
  // so panels, lights and interior stay layered (no parts poking through each other):
  //   the struck face is squashed inwards (a post leaves a narrow notch, a wall flattens the end), the hood buckles upwards,
  //   the sides bulge a little, and long creases run across the damaged area.
  function dent(body, point, normal, strength, width) {
    const narrow = width < 0.8, latR = narrow ? 0.45 : 1.1, upR = 0.65, depth = Math.min(narrow ? 0.5 : 0.36, (strength - 2) * (narrow ? 0.032 : 0.022));
    if (depth <= 0) return;
    const nx = normal.x, nz = normal.z, px = point.x, py = point.y, pz = point.z, zone = depth * 1.5 + 0.25, reach = Math.hypot(latR, upR, zone) + 0.1;
    const sphere = new THREE.Sphere(), inv = new THREE.Matrix3(), delta = new THREE.Vector3();
    body.updateWorldMatrix(true, true);
    for (const s of soft) {
      const o = s.o; sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (sphere.center.distanceTo(point) > sphere.radius + reach) continue;
      const g = o.geometry, P = g.attributes.position.array, e = o.matrixWorld.elements, count = g.attributes.position.count;
      const paintMesh = matsOf(o).some(m => m.userData?.role === 'paint'), C = g.attributes.color.array;
      inv.setFromMatrix4(o.matrixWorld).invert();
      oldP.set(P.subarray(0, count * 3)); moved.fill(0, 0, count);
      let any = false, stiff = null;
      if (o.name === 'plate') {                    // measured once, at its middle
        const dx = e[12] - px, dz = e[14] - pz, k = crush(Math.max(0, dx * nx + dz * nz), dx * nz - dz * nx, e[13] - py, depth, narrow); if (!k) continue;
        stiff = new THREE.Vector3(nx * k.along, 0, nz * k.along).applyMatrix3(inv);
        for (let j = 0; j < count * 3; j += 3) { P[j] += stiff.x; P[j + 1] += stiff.y; P[j + 2] += stiff.z; }
        s.dirty = true; g.attributes.position.needsUpdate = true; continue;
      }
      for (let i = 0, j = 0; i < count; i++, j += 3) {                 // measured in the world: the packed models have uneven scales
        const x = P[j], y = P[j + 1], z = P[j + 2];
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13], h = wy - py; if (h > upR || h < -upR) continue;
        const dx = e[0] * x + e[4] * y + e[8] * z + e[12] - px, dz = e[2] * x + e[6] * y + e[10] * z + e[14] - pz;
        const a = dx * nx + dz * nz; if (a >= zone || a < -0.5) continue;          // a: distance into the car from the struck face
        const l = dx * nz - dz * nx, k = crush(a, l, h, depth, narrow); if (!k) continue;
        delta.set(nx * k.along, k.up, nz * k.along).applyMatrix3(inv);
        P[j] = x + delta.x; P[j + 1] = y + delta.y; P[j + 2] = z + delta.z;
        moved[i] = 1; any = true;
        // paint: scraped only on the face that touched
        const touch = 1 - ease(0.04, 0.22, a), scrape = Math.max(0, noise3(l * 14, h * 38, 3) - 0.5) * 2;
        const mark = 1 - Math.min(0.55, touch * Math.min(1, k.c / depth) * (paintMesh ? 0.12 + scrape : 0.22));
        if (mark < C[j]) C[j] = C[j + 1] = C[j + 2] = mark;
      }
      if (!any) continue;
      s.dirty = true;
      if (g.attributes.normal) relight(g, count);
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }
  }
  // turn the normals by as much as the faces around them turned: creases catch the light, original hard edges stay
  function relight(g, count) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, idx = g.index?.array, tris = (idx ? idx.length : count) / 3;
    accN.fill(0, 0, count * 3);
    const face = (A, a, b, c, out) => {
      const ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], vx = A[c] - A[a], vy = A[c + 1] - A[a + 1], vz = A[c + 2] - A[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      out[0] = x / l; out[1] = y / l; out[2] = z / l;
    };
    const was = [0, 0, 0], now = [0, 0, 0];
    for (let t = 0; t < tris; t++) {
      const i = idx ? idx[t * 3] : t * 3, j = idx ? idx[t * 3 + 1] : t * 3 + 1, k = idx ? idx[t * 3 + 2] : t * 3 + 2;
      if (!(moved[i] | moved[j] | moved[k])) continue;
      face(oldP, i * 3, j * 3, k * 3, was); face(P, i * 3, j * 3, k * 3, now);
      for (const v of [i, j, k]) { accN[v * 3] += (now[0] - was[0]) * 0.45; accN[v * 3 + 1] += (now[1] - was[1]) * 0.45; accN[v * 3 + 2] += (now[2] - was[2]) * 0.45; }
    }
    for (let v = 0; v < count; v++) {
      const j = v * 3; if (!accN[j] && !accN[j + 1] && !accN[j + 2]) continue;
      const x = N[j] + accN[j], y = N[j + 1] + accN[j + 1], z = N[j + 2] + accN[j + 2], l = Math.hypot(x, y, z) || 1;
      N[j] = x / l; N[j + 1] = y / l; N[j + 2] = z / l;
    }
    g.attributes.normal.needsUpdate = true;
  }
  function breakLamps(body, point) {          // a lamp close to the hit goes dark
    const w = new THREE.Vector3();
    body.traverse(o => { if (!o.isSprite) return; for (let p = o.parent; p && p !== body; p = p.parent) if (p.userData.wheel) return; if (o.getWorldPosition(w).distanceTo(point) < 0.75) { o.visible = false; o.userData.broken = true; broken.add(o); } });
  }
  const flash = () => document.getElementById('hit');
  return {
    prepare,
    // point: world contact, normal: world direction from the obstacle into the car, strength: closing speed (m/s)
    impact(body, point, normal, vel, strength, paint, width = 1.2) {
      if (strength < 1.8) return;
      total += strength;
      if (strength > 4) { breakLamps(body, point); const local = body.worldToLocal(point.clone()); pull = Math.max(-1, Math.min(1, pull + Math.sign(local.x) * strength / 30)); }
      dent(body, point, normal, strength, width);
      if (strength > 8 && glass.length) {
        const sill = point.y + 0.3;   // windows are above the bonnet line                           // the nearest window cracks, from the point closest to the blow
        let best = null; const v = new THREE.Vector3();
        for (const g of glass) { const P = g.o.geometry.attributes.position; g.o.updateWorldMatrix(true, false);
          for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(g.o.matrixWorld); if (v.y < sill) continue; const d = v.distanceToSquared(point) + Math.random() * 0.15; if (!best || d < best.d) best = { d, g, i }; } }
        if (best) { best.g.u.uCrack.value.fromBufferAttribute(best.g.o.geometry.attributes.position, best.i); best.g.u.uSize.value = Math.min(1.1, Math.max(best.g.u.uSize.value, strength * 0.05)); }
      }
      throwBits(point, normal, vel, strength, paint);
      for (let i = 0; i < Math.min(14, strength); i++) fx.smoke(point.x + (Math.random() - 0.5), point.y + 0.2, point.z + (Math.random() - 0.5), normal.x * 2 + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 1.5, normal.z * 2 + (Math.random() - 0.5) * 3, 0.35, 1.8 + Math.random(), 1.1 + Math.random(), 0.3, [0.62, 0.6, 0.58], 1.4, 0.1, 0.6);
      const el = flash(); if (el && strength > 5) { el.style.transition = 'none'; el.style.opacity = String(Math.min(0.85, strength / 24)); requestAnimationFrame(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; }); }
    },
    update(dt, car, root) {
      let moved = false;
      for (let i = 0; i < MAX; i++) {
        const b = bits[i]; if (b.life <= 0) continue; moved = true; b.life -= dt;
        b.v.y -= 9.81 * dt; b.p.addScaledVector(b.v, dt);
        const g = groundAt(b.p.x, b.p.z) + 0.02 + (b.s.y > 0.03 ? b.s.y / 2 : 0);
        if (b.p.y < g) { b.p.y = g; b.v.y = Math.abs(b.v.y) * 0.28; b.v.x *= 0.7; b.v.z *= 0.7; b.w.multiplyScalar(0.6); if (b.v.y < 0.4) { b.v.y = 0; b.r.x = 0; b.r.z = 0; b.w.set(0, 0, 0); } }
        b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
        dummy.position.copy(b.p); dummy.rotation.copy(b.r); dummy.scale.copy(b.s).multiplyScalar(Math.max(0, Math.min(1, b.life))); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true;
      if (total > 18 && root) {                                   // a battered engine smokes
        smokeAcc += dt * Math.min(26, (total - 14) * 0.4);
        const p = new THREE.Vector3(0, 0.85, 1.45).applyQuaternion(root.quaternion).add(root.position), dark = total > 70;
        while (smokeAcc >= 1) { smokeAcc--; fx.smoke(p.x + (Math.random() - 0.5) * 0.4, p.y, p.z + (Math.random() - 0.5) * 0.4, (car.c?.[0] || 0), 1 + Math.random(), 0, 0.2, 1.2 + Math.random(), 1.6 + Math.random(), dark ? 0.45 : 0.25, dark ? [0.12, 0.12, 0.13] : [0.75, 0.76, 0.78], 0.8, 0.6, 0.6); }
      }
    },
    repair() {                                   // put the saved shape and paint back
      restore(); for (const g of glass) g.u.uSize.value = 0;
      for (const s of broken) { s.visible = true; s.userData.broken = false; } broken.clear(); total = 0; pull = 0;
    },
    percent: () => Math.min(100, Math.round(total * 0.8)),
    // a battered car loses power and pulls to the damaged side
    affect(inp, kmh) { const p = Math.min(100, total * 0.8); if (p > 25) inp.throttle *= 1 - Math.min(0.4, (p - 25) * 0.0055); if (p > 35 && kmh > 20) inp.steer = Math.max(-1, Math.min(1, inp.steer - pull * Math.min(0.07, (p - 35) * 0.0015))); },
    level: () => total,
  };
}
