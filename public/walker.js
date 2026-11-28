// walker.js - getting out of the car: one character model (the same for everyone), its walk animation, and the walking
// controller with collision against walls and furniture and a camera that follows from behind.
import * as THREE from 'three';
import { personParts, HIP, THIGH, UPPER, LEG_X, ARM_X, ARM_Y } from './people.js';

const R = 0.3;                                                       // body radius
const WALK = 2.4, RUN = 5.6;

// ---- the character: the jointed body from people.js, shared geometry; legs bend at hip and knee, arms at shoulder and elbow
let GEO = null;
function geometry(paint, merge) {
  const parts = personParts(paint, { skin: '#e0ac86', hair: '#3b281c', shirt: '#2f6fd0', pants: '#262d3a', shoe: '#f1f1ee', jacket: true });
  return { body: merge([...parts.body, ...parts.head]), upperArm: merge(parts.upperArm), foreArm: merge(parts.foreArm), thigh: merge(parts.thigh), shin: merge(parts.shin) };
}
export function makeCharacter({ paint, merge, tag }) {
  GEO ||= geometry(paint, merge);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const mesh = (geo, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
  const joint = (parent, x, y) => { const j = new THREE.Group(); j.position.set(x, y, 0); parent.add(j); return j; };
  const limb = (x, y, upper, lower, len) => { const top = joint(rig, x, y), mid = joint(top, 0, -len); mesh(upper, top); mesh(lower, mid); return { top, mid }; };
  mesh(GEO.body, rig).position.y = HIP;
  const legs = [-1, 1].map(s => limb(s * LEG_X, HIP, GEO.thigh, GEO.shin, THIGH)), arms = [-1, 1].map(s => limb(s * ARM_X, HIP + ARM_Y, GEO.upperArm, GEO.foreArm, UPPER));
  if (tag) { tag.position.set(0, 2.08, 0); tag.scale.set(1.7, 0.43, 1); root.add(tag); }          // the driver's name above the head
  let phase = 0, swing = 0;
  return {
    root,
    animate(speed, dt) {
      const want = speed < 0.15 ? 0 : Math.min(0.8, 0.22 + speed * 0.11);
      swing += (want - swing) * (1 - Math.exp(-10 * dt)); phase += dt * (speed < 0.15 ? 0 : 3.2 + speed * 1.35);
      const s = Math.sin(phase) * swing, c = Math.cos(phase), run = Math.min(1, Math.max(0, speed - WALK) / (RUN - WALK));
      [0, 1].forEach(i => {
        const e = i ? -1 : 1;
        legs[i].top.rotation.x = e * s; legs[i].mid.rotation.x = 0.03 + Math.max(0, -e * c) * swing * (1.3 + run * 0.8);     // the knee folds as the leg comes forward
        arms[i].top.rotation.x = -e * s * 0.8; arms[i].mid.rotation.x = -(0.14 + swing * 0.35 + run * 0.9 + Math.max(0, e * s) * 0.4);
        arms[i].top.rotation.z = i ? 0.08 : -0.08;
      });
      rig.position.y = Math.abs(c) * swing * 0.05 - 0.01 * swing; rig.rotation.x = run * 0.12;
    },
  };
}

// ---- walking
// rooms (optional): the shops that can be walked into - at(x, z, y) -> room or null, push(room, p, radius), keepIn(room, camera position)
export function createWalker({ scene, solids, sKey, probe, floorAt, indoorAt, bounds, rooms, crowd = [] }) {
  const w = { active: false, x: 0, y: 0, z: 0, yaw: 0, camYaw: 0, camPitch: 0.2, speed: 0, char: null, car: null };
  let dist = 4.2;
  const ground = (x, z) => { const f = floorAt(x, z); return f !== null ? f : probe(x, z).y; };
  // push a circle out of every wall, post and piece of furniture near it; the parked car is one more obstacle
  function push(p) {
    const room = rooms?.at(p.x, p.z, p.y);
    if (room) rooms.push(room, p, R);                      // inside a shop its own walls and furniture count, not the building's box
    else { const ci = Math.floor(p.x / 16), cj = Math.floor(p.z / 16);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const arr = solids.get(sKey(i, j)); if (!arr) continue;
      for (const o of arr) {
        if (o.hw) {
          const dx = p.x - o.x, dz = p.z - o.z, ox = o.hw + R - Math.abs(dx), oz = o.hd + R - Math.abs(dz);
          if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx || 1) * ox; else p.z += Math.sign(dz || 1) * oz; }
        } else {
          const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), need = o.r + R;
          if (d < need && d > 1e-4) { p.x += dx / d * (need - d); p.z += dz / d * (need - d); }
        }
      }
    } }
    for (const [x, y, z] of crowd) {                          // people are solid too
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), need = R + 0.28;
      if (d < need && d > 1e-4 && Math.abs(p.y - y) < 1.5) { p.x += dx / d * (need - d); p.z += dz / d * (need - d); }
    }
    const c = w.car; if (c && Math.abs(p.y - c.y) < 2.5) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z, f = dx * s + dz * k, l = dx * k - dz * s, of = c.hl + R - Math.abs(f), ol = c.hw + R - Math.abs(l);
      if (of > 0 && ol > 0) { if (ol < of) { const m = Math.sign(l || 1) * ol; p.x += m * k; p.z -= m * s; } else { const m = Math.sign(f || 1) * of; p.x += m * s; p.z += m * k; } }
    }
  }
  const blocked = (x, z, y) => { const p = { x, z, y }; push(p); return Math.hypot(p.x - x, p.z - z) > 0.02; };
  // one small step; refused into deep water, off a high edge or up a cliff
  function step(nx, nz) {
    const p = { x: Math.max(bounds.x0, Math.min(bounds.x1, nx)), z: Math.max(bounds.z0, Math.min(bounds.z1, nz)), y: w.y };
    push(p);
    const g = ground(p.x, p.z), moved = Math.hypot(p.x - w.x, p.z - w.z);
    if (floorAt(p.x, p.z) === null && probe(p.x, p.z).depth > 0.5) return;
    if (g - w.y > 0.35 + moved * 1.3 || w.y - g > 2.5) return;
    w.x = p.x; w.z = p.z;
  }
  w.start = (car, char) => {                                              // car: { x, y, z, yaw, hl, hw }
    w.car = car; w.char = char; scene.add(char.root);
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), side = car.hw + 0.65;
    const spots = [[k * side, -s * side], [-k * side, s * side], [-s * (car.hl + 0.8), -k * (car.hl + 0.8)], [s * (car.hl + 0.8), k * (car.hl + 0.8)]];     // driver's door first
    const [ox, oz] = spots.find(([a, b]) => !blocked(car.x + a, car.z + b, car.y)) || spots[0];
    w.x = car.x + ox; w.z = car.z + oz; w.y = ground(w.x, w.z); w.yaw = w.camYaw = car.yaw; w.camPitch = 0.2; w.speed = 0; dist = 4.2; w.active = true;
    char.root.position.set(w.x, w.y, w.z); char.root.rotation.y = w.yaw;
  };
  w.stop = () => { if (w.char) scene.remove(w.char.root); w.active = false; w.car = null; w.speed = 0; };
  w.carDistance = () => (w.car ? Math.hypot(w.x - w.car.x, w.z - w.car.z) : 0);
  w.update = (inp, dt) => {                                              // inp: { fwd, strafe, turn, run }
    w.camYaw -= inp.turn * dt * 2.4;
    const s = Math.sin(w.camYaw), k = Math.cos(w.camYaw);
    let dx = s * inp.fwd - k * inp.strafe, dz = k * inp.fwd + s * inp.strafe; const len = Math.hypot(dx, dz), going = len > 0.01;
    w.speed += ((going ? (inp.run ? RUN : WALK) : 0) - w.speed) * (1 - Math.exp(-(going ? 9 : 14) * dt));
    if (going) { dx /= len; dz /= len; const want = Math.atan2(dx, dz); w.yaw += Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw)) * (1 - Math.exp(-12 * dt)); w.dx = dx; w.dz = dz; }
    const total = w.speed * dt;
    if (total > 1e-4 && w.dx !== undefined) { const n = Math.ceil(total / 0.12), h = total / n, bx = w.x, bz = w.z; for (let i = 0; i < n; i++) step(w.x + w.dx * h, w.z + w.dz * h); if (dt > 0) w.speed = Math.min(w.speed, Math.hypot(w.x - bx, w.z - bz) / dt + 0.4); }
    w.y += (ground(w.x, w.z) - w.y) * (1 - Math.exp(-18 * dt));
    w.char.root.position.set(w.x, w.y, w.z); w.char.root.rotation.y = w.yaw; w.char.animate(w.speed, dt);
  };
  w.camera = (camera, inp, dragging, dt) => {
    // the view swings round behind while walking forwards
    if (!dragging && !inp.turn && inp.fwd > 0 && w.speed > 0.5) w.camYaw += Math.atan2(Math.sin(w.yaw - w.camYaw), Math.cos(w.yaw - w.camYaw)) * (1 - Math.exp(-0.9 * dt));
    const room = rooms?.at(w.x, w.z, w.y), indoor = !!room || indoorAt(w.x, w.z), p = Math.max(-0.35, Math.min(indoor ? 0.42 : 1.1, w.camPitch));
    const fx = Math.sin(w.camYaw), fz = Math.cos(w.camYaw), tx = w.x, ty = w.y + 1.55, tz = w.z;
    const want = indoor ? 2.9 : 4.2, cx = -fx * Math.cos(p) * want, cy = Math.sin(p) * want, cz = -fz * Math.cos(p) * want;
    let back = 1;                                                          // stop short of walls between the head and the camera
    for (let i = 1; i <= 24 && back === 1 && !room; i++) { const f = i / 24, px = tx + cx * f, pz = tz + cz * f, arr = solids.get(sKey(Math.floor(px / 16), Math.floor(pz / 16))); if (!arr) continue;
      for (const o of arr) if (o.hw && (o.hw < 0.4 || o.hd < 0.4 || o.hw > 2) && Math.abs(px - o.x) < o.hw + 0.18 && Math.abs(pz - o.z) < o.hd + 0.18) { back = Math.max(0.12, f - 0.07); break; } }
    const reach = want * back; dist += (reach - dist) * (reach < dist ? 1 : 1 - Math.exp(-5 * dt));
    const f = dist / want; let y = ty + cy * f;
    if (indoor) y = Math.min(y, w.y + 3.45);
    const px = tx + cx * f, pz = tz + cz * f; y = Math.max(y, ground(px, pz) + 0.35);
    camera.position.set(px, y, pz); if (room) rooms.keepIn(room, camera.position); camera.lookAt(tx + fx * 1.2, ty - 0.1, tz + fz * 1.2);
  };
  return w;
}
