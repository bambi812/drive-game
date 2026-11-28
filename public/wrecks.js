// wrecks.js - other cars (traffic, buses, parked) that take a real hit: the car gets its own copy of the model, the metal
// crumples where it was struck, and it is shoved and spun and left there. The normal car is hidden until the wreck has
// been left alone for a while. Each player sees their own.
import * as THREE from 'three';
import { crush } from './damage.js';

const LIFE = 45, FAR = 60, FRICTION = 6.5, MY_MASS = 1300;

// squash the struck side in (world space). into = the direction the blow travels into this car. Returns true if anything moved
function dent(mesh, point, into, ground, depth) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, moved = new Uint8Array(P.count);
  const v = new THREE.Vector3(), step = new THREE.Vector3(), inv = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert(); let any = false;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); if (v.y < ground + 0.25) continue;
    const dx = v.x - point.x, dz = v.z - point.z, k = crush(dx * into.x + dz * into.z, dx * into.z - dz * into.x, v.y - point.y, depth, false); if (!k) continue;
    step.set(into.x * k.along, k.up, into.z * k.along).applyMatrix3(inv); v.fromBufferAttribute(P, i).add(step);
    P.setXYZ(i, v.x, v.y, v.z); moved[i] = 1; any = true;
  }
  if (!any) return false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < P.count; i += 3) {
    if (!(moved[i] || moved[i + 1] || moved[i + 2])) continue;
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); b.sub(a); c.sub(a); b.cross(c).normalize();
    for (let k = 0; k < 3; k++) N.setXYZ(i + k, b.x, b.y, b.z);
  }
  P.needsUpdate = N.needsUpdate = true; return true;
}

// ground(x, z) = height there; wall(x, z, y) = something solid there; parked(x, z) = a standing car there;
// make(model, colour) = a car mesh of its own, or null
export function createWrecks({ scene, ground, wall, parked, make }) {
  const all = new Map();          // key (which car this was) -> wreck

  // car: { x, y, z, yaw, vx, vz, model, color, mass }; hit: { px, pz (contact), nx, nz (towards me), speed }
  function strike(key, car, hit) {
    let w = all.get(key);
    if (!w) {
      const body = make(car.model, car.color); if (!body) return null;
      w = { key, restore: car.restore, hl: car.hl || 2.2, hw: car.hw || 0.93, x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz, spin: 0, t: 0, body, mass: car.mass || 1400, hurt: 0 };
      scene.add(body); all.set(key, w); place(w);
    }
    const share = MY_MASS / (MY_MASS + w.mass), push = hit.speed * 1.15 * share;
    w.vx -= hit.nx * push; w.vz -= hit.nz * push;
    const rx = hit.px - w.x, rz = hit.pz - w.z;
    w.spin += Math.max(-3, Math.min(3, (rx * hit.nz - rz * hit.nx) * push * 0.22));
    w.t = 0; w.hurt += hit.speed;
    w.body.updateMatrixWorld(true);
    const depth = Math.min(0.4, hit.speed * 0.026) / (w.mass > 4000 ? 2 : 1), at = new THREE.Vector3(hit.px, w.y + 0.65, hit.pz), l = Math.hypot(hit.nx, hit.nz) || 1, into = new THREE.Vector3(-hit.nx / l, 0, -hit.nz / l);
    if (depth > 0.02) w.body.traverse(o => { if (o.isMesh && !o.userData.flat) dent(o, at, into, w.y, depth); });
    return w;
  }
  const place = w => { w.body.position.set(w.x, w.y, w.z); w.body.rotation.y = w.yaw; };

  // would moving to (x, z) push a corner or an end of this car into another one? (a corner already touching does not count)
  const taken = (w, x, z) => { if (parked(x, z)) return true; for (const o of all.values()) { if (o === w) continue; const dx = x - o.x, dz = z - o.z, s = Math.sin(o.yaw), c = Math.cos(o.yaw); if (Math.abs(dx * s + dz * c) < o.hl && Math.abs(dx * c - dz * s) < o.hw) return true; } return false; };
  function blocked(w, nx, nz) {
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), l = w.hl - 0.15, h = w.hw - 0.1;
    return [[l, h], [l, -h], [-l, h], [-l, -h], [l, 0], [-l, 0], [0, h], [0, -h]].some(([a, b]) => { const ox = s * a + c * b, oz = c * a - s * b; return taken(w, nx + ox, nz + oz) && !taken(w, w.x + ox, w.z + oz); });
  }
  function update(dt, cam) {
    for (const [key, w] of all) {
      w.t += dt;
      if (w.t > LIFE && Math.hypot(w.x - cam.x, w.z - cam.z) > FAR) { scene.remove(w.body); w.body.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); all.delete(key); w.restore?.(); continue; }
      const speed = Math.hypot(w.vx, w.vz); if (speed < 0.02 && Math.abs(w.spin) < 0.02) continue;
      const nx = w.x + w.vx * dt, nz = w.z + w.vz * dt;
      if (wall(nx + (w.vx / (speed || 1)) * 1.6, nz + (w.vz / (speed || 1)) * 1.6, w.y) || blocked(w, nx, nz)) { w.vx *= -0.2; w.vz *= -0.2; } else { w.x = nx; w.z = nz; }
      const keep = Math.max(0, speed - FRICTION * dt) / (speed || 1); w.vx *= keep; w.vz *= keep;
      w.yaw += w.spin * dt; w.spin *= Math.exp(-2.4 * dt);
      w.y += (ground(w.x, w.z) - w.y) * Math.min(1, dt * 12); place(w);
    }
  }

  // leaned on slowly: it gives way instead of being driven into, unless something is behind it
  function nudge(w, dx, dz) {
    const x = w.x + dx, z = w.z + dz, l = Math.hypot(dx, dz) || 1;
    if (wall(x + dx / l * 0.9, z + dz / l * 0.9, w.y) || blocked(w, x, z)) return;
    w.x = x; w.z = z; w.t = 0; place(w);
  }
  return { strike, nudge, update, has: key => all.has(key), get: key => all.get(key), all: () => all.values() };
}
