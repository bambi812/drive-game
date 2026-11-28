// wrecks.js - other cars (traffic, buses, parked) that take a real hit: the car gets its own copy of the model, the metal
// crumples where it was struck, and it is shoved and spun and left there. The normal car is hidden until the wreck has
// been left alone for a while. Each player sees their own.
import * as THREE from 'three';

const LIFE = 45, FAR = 60, FRICTION = 6.5, MY_MASS = 1300;

// push the metal in around a point (all in the model's own frame). Returns true if anything moved
function dent(mesh, point, depth, radius) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, moved = new Uint8Array(P.count), centre = new THREE.Vector3(0, 0.7, 0);
  const v = new THREE.Vector3(), inward = centre.clone().sub(point).setY(0).normalize(); let any = false;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const d = Math.hypot(v.x - point.x, (v.y - point.y) * 0.7, v.z - point.z); if (d >= radius || v.y < 0.25) continue;
    const rough = 0.75 + 0.5 * Math.abs(Math.sin(v.x * 17.3 + v.y * 29.1 + v.z * 11.7));          // crumpled, not a smooth dish
    v.addScaledVector(inward, depth * Math.pow(1 - d / radius, 1.2) * rough); v.y -= depth * 0.18 * (1 - d / radius) * rough;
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

// ground(x, z) = height there; wall(x, z, y) = something solid there; make(model, colour) = a car mesh of its own, or null
export function createWrecks({ scene, ground, wall, make }) {
  const all = new Map();          // key (which car this was) -> wreck

  // car: { x, y, z, yaw, vx, vz, model, color, mass }; hit: { px, pz (contact), nx, nz (towards me), speed }
  function strike(key, car, hit) {
    let w = all.get(key);
    if (!w) {
      const body = make(car.model, car.color); if (!body) return null;
      w = { key, restore: car.restore, x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz, spin: 0, t: 0, body, mass: car.mass || 1400, hurt: 0 };
      scene.add(body); all.set(key, w); place(w);
    }
    const share = MY_MASS / (MY_MASS + w.mass), push = hit.speed * 1.15 * share;
    w.vx -= hit.nx * push; w.vz -= hit.nz * push;
    const rx = hit.px - w.x, rz = hit.pz - w.z;
    w.spin += Math.max(-3, Math.min(3, (rx * hit.nz - rz * hit.nx) * push * 0.22));
    w.t = 0; w.hurt += hit.speed;
    w.body.updateMatrixWorld(true);
    const depth = Math.min(0.42, hit.speed * 0.032) / (w.mass > 4000 ? 2 : 1), at = new THREE.Vector3(hit.px, w.y + 0.65, hit.pz);
    w.body.traverse(o => { if (o.isMesh) dent(o, o.worldToLocal(at.clone()), depth, 1.25); });
    return w;
  }
  const place = w => { w.body.position.set(w.x, w.y, w.z); w.body.rotation.y = w.yaw; };

  function update(dt, cam) {
    for (const [key, w] of all) {
      w.t += dt;
      if (w.t > LIFE && Math.hypot(w.x - cam.x, w.z - cam.z) > FAR) { scene.remove(w.body); w.body.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); all.delete(key); w.restore?.(); continue; }
      const speed = Math.hypot(w.vx, w.vz); if (speed < 0.02 && Math.abs(w.spin) < 0.02) continue;
      const nx = w.x + w.vx * dt, nz = w.z + w.vz * dt;
      if (wall(nx + (w.vx / (speed || 1)) * 1.6, nz + (w.vz / (speed || 1)) * 1.6, w.y)) { w.vx *= -0.2; w.vz *= -0.2; } else { w.x = nx; w.z = nz; }
      const keep = Math.max(0, speed - FRICTION * dt) / (speed || 1); w.vx *= keep; w.vz *= keep;
      w.yaw += w.spin * dt; w.spin *= Math.exp(-2.4 * dt);
      w.y += (ground(w.x, w.z) - w.y) * Math.min(1, dt * 12); place(w);
    }
  }

  return { strike, update, has: key => all.has(key), get: key => all.get(key), all: () => all.values() };
}
