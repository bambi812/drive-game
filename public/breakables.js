// breakables.js - street furniture that gives way: lamp posts, signs and bollards topple, bins, hydrants and meters
// fly. Anything thin and instanced that has a thin solid under it qualifies; walls, shelters, trees and the wired
// utility poles stay standing. Each player breaks their own; things are put back once nobody is near.
import * as THREE from 'three';

const THIN = 0.35, SPEED = 3.5, TALL = 1.6, RESTORE = 60, CELL = 2;

export function createBreakables({ scene, solids, sKey, ground }) {
  const spots = new Map(), down = [], key = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), colour = new THREE.Color(), q = new THREE.Quaternion(), axis = new THREE.Vector3();

  // remember where every instance stands (called as the world is built)
  function record(mesh, list) {
    list.forEach((o, i) => { if (o.fixed) return; const k = key(o.x, o.z); let l = spots.get(k); if (!l) spots.set(k, l = []); l.push({ mesh, i, x: o.x, z: o.z }); });
  }
  const partsAt = (x, z) => {
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of spots.get(key(x + i * CELL, z + j * CELL)) || []) if (Math.hypot(p.x - x, p.z - z) < 0.12) out.push(p);
    return out;
  };

  // a car moving at (vx, vz) meets the solid `o`. Returns { tall } if it gave way, else null
  function tryBreak(o, vx, vz) {
    const speed = Math.hypot(vx, vz);
    if (o.hw || o.rail || o.r > THIN || speed < SPEED) return null;
    const parts = partsAt(o.x, o.z); if (!parts.length) return null;
    const arr = solids.get(sKey(Math.floor(o.x / 16), Math.floor(o.z / 16))), at = arr ? arr.indexOf(o) : -1; if (at < 0) return null;
    arr.splice(at, 1);
    const group = new THREE.Group(); let base = Infinity, top = -Infinity;
    for (const p of parts) {
      p.mesh.getMatrixAt(p.i, m); p.was = m.clone();
      const mat = p.mesh.instanceColor ? p.mesh.material.clone() : p.mesh.material;
      if (p.mesh.instanceColor) { p.mesh.getColorAt(p.i, colour); mat.color.multiply(colour); }
      const piece = new THREE.Mesh(p.mesh.geometry, mat); m.decompose(piece.position, piece.quaternion, piece.scale); piece.castShadow = p.mesh.castShadow; group.add(piece);
      p.mesh.geometry.boundingBox || p.mesh.geometry.computeBoundingBox();
      base = Math.min(base, piece.position.y); top = Math.max(top, piece.position.y + p.mesh.geometry.boundingBox.max.y * piece.scale.y);
      p.mesh.setMatrixAt(p.i, zero); p.mesh.instanceMatrix.needsUpdate = true;
    }
    group.position.set(o.x, base, o.z);
    for (const piece of group.children) { piece.position.x -= o.x; piece.position.y -= base; piece.position.z -= o.z; }
    scene.add(group);
    const tall = top - base > TALL, dx = vx / speed, dz = vz / speed;
    down.push({ solid: o, arr, parts, group, tall, dx, dz, t: 0, tip: 0, w: tall ? 0.9 + speed * 0.07 : 0, spin: 4 + speed * 0.4,
      vx: dx * speed * (tall ? 0.2 : 0.75), vz: dz * speed * (tall ? 0.2 : 0.75), vy: tall ? 0 : 1.8 + speed * 0.14, rest: false });
    return { tall };
  }

  function update(dt, cam) {
    for (let n = down.length - 1; n >= 0; n--) {
      const d = down[n], g = d.group; d.t += dt;
      if (d.t > RESTORE && Math.hypot(d.solid.x - cam.x, d.solid.z - cam.z) > 90) {
        scene.remove(g); for (const p of d.parts) { p.mesh.setMatrixAt(p.i, p.was); p.mesh.instanceMatrix.needsUpdate = true; }
        d.arr.push(d.solid); down.splice(n, 1); continue;
      }
      if (d.rest) continue;
      axis.set(d.dz, 0, -d.dx);
      if (d.tall) {          // topples about its foot, gathering speed, and bounces once
        d.w += (0.4 + 5 * Math.sin(d.tip)) * dt; d.tip += d.w * dt;
        if (d.tip >= 1.52) { d.tip = 1.52; d.w = d.w > 1.2 ? -d.w * 0.22 : 0; }
        const k = Math.exp(-3 * dt); d.vx *= k; d.vz *= k; g.position.x += d.vx * dt; g.position.z += d.vz * dt;
        g.quaternion.setFromAxisAngle(axis, d.tip);
        g.position.y += (ground(g.position.x, g.position.z) + 0.08 * Math.sin(d.tip) - g.position.y) * Math.min(1, dt * 8);
        d.rest = d.tip >= 1.52 && d.w === 0 && d.t > 3;
      } else {               // flies, tumbles, slides to a stop
        d.vy -= 9.8 * dt; g.position.x += d.vx * dt; g.position.z += d.vz * dt; g.position.y += d.vy * dt;
        const floor = ground(g.position.x, g.position.z) + 0.18;
        if (g.position.y < floor) { g.position.y = floor; d.vy = d.vy < -2 ? -d.vy * 0.3 : 0; const k = Math.exp(-6 * dt); d.vx *= k; d.vz *= k; d.spin *= Math.exp(-8 * dt); d.tip += (Math.round((d.tip - 1.571) / 3.1416) * 3.1416 + 1.571 - d.tip) * Math.min(1, dt * 8); }
        else d.tip += d.spin * dt;
        g.quaternion.copy(q.setFromAxisAngle(axis, d.tip));
        d.rest = d.t > 4;
      }
    }
  }

  return { record, tryBreak, update, fallen: () => down.length };
}
