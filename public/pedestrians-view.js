// pedestrians-view.js - draws the nearest pedestrians as jointed people, instanced: a handful of outfits, each limb its own mesh.
import * as THREE from 'three';
import { personParts, HIP, THIGH, UPPER, LEG_X, ARM_X, ARM_Y } from './people.js';

const LOOKS = [
  { shirt: '#2f6fd0', pants: '#262d3a' },
  { shirt: '#c8443a', pants: '#3b4152', style: 'long', hair: '#1c120c', skin: '#c98e66' },
  { shirt: '#f1ede4', pants: '#2f3338', style: 'bun', hair: '#6a4326', skirt: true, sleeves: 'short' },
  { shirt: '#2f8a5a', pants: '#8a7a5a', hair: '#8b8b8b', jacket: true, skin: '#e8bc96' },
  { shirt: '#e8b53a', pants: '#27406a', style: 'tail', hair: '#2a1a10', sleeves: 'short', skin: '#8d5a3c' },
  { shirt: '#6b4a8a', pants: '#1f2228', style: 'short', hair: '#c89b52', hat: '#2f3338' },
];
const EACH = 12;                                              // at most this many of one outfit on screen

export function createPedestrianView({ scene, merge, paint, material, peds }) {
  const sets = LOOKS.map(look => {
    const P = personParts(paint, look), mesh = (parts, n) => { const m = new THREE.InstancedMesh(merge(parts.map(g => g.clone())), material, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; };
    return { body: mesh([...P.body, ...P.head], EACH), upperArm: mesh(P.upperArm, EACH * 2), foreArm: mesh(P.foreArm, EACH * 2), thigh: mesh(P.thigh, EACH * 2), shin: mesh(P.shin, EACH * 2), n: 0 };
  });
  const o = {}, list = [], dodge = new WeakMap();
  const root = new THREE.Matrix4(), part = new THREE.Matrix4(), limb = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const joint = (out, parent, x, y, z, rx, rz = 0) => { out.makeTranslation(x, y, z); if (rz) out.multiply(tmp.makeRotationZ(rz)); out.multiply(tmp.makeRotationX(rx)); return out.premultiply(parent); };

  return {
    // t = shared time (s); cam = camera position; me = {x, z, speed} of the player
    update(t, dt, cam, me, range) {
      list.length = 0;
      for (const p of peds.near(cam.x, cam.z, range)) { peds.where(p, t, o); const d = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2; if (d < range * range) list.push([d, p]); }
      list.sort((a, b) => a[0] - b[0]);
      for (const s of sets) s.n = 0;
      for (const [, p] of list) {
        const set = sets[p.look % sets.length]; if (set.n >= EACH) continue; const i = set.n++;
        peds.where(p, t, o);
        // step out of the way of a car that is coming too close
        let d = dodge.get(p); const dx = o.x - me.x, dz = o.z - me.z, gap = Math.hypot(dx, dz), danger = gap < 3.4 && Math.abs(me.speed) > 1.5;
        if (danger || d) { d ||= { x: 0, z: 0 }; const k = Math.min(1, dt * (danger ? 9 : 1.2)), tx = danger ? (dx / (gap || 1)) * (3.4 - gap) : 0, tz = danger ? (dz / (gap || 1)) * (3.4 - gap) : 0; d.x += (tx - d.x) * k; d.z += (tz - d.z) * k; dodge.set(p, d); o.x += d.x; o.z += d.z; }
        const walking = o.v > 0.05, ph = (o.step / 1.35) * Math.PI * 2, swing = walking ? Math.sin(ph) : 0, bob = walking ? Math.abs(Math.cos(ph)) * 0.035 : 0;
        q.setFromAxisAngle(up, Math.atan2(o.fx, o.fz)); pos.set(o.x, o.y, o.z); size.setScalar(p.height); root.compose(pos, q, size);
        set.body.setMatrixAt(i, joint(part, root, 0, HIP + bob, 0, 0));
        for (let k = 0; k < 2; k++) {
          const side = k ? 1 : -1, leg = swing * side * 0.5, knee = walking ? Math.max(0, Math.cos(ph) * side) * 0.9 + 0.03 : 0.02, n = i * 2 + k;
          set.thigh.setMatrixAt(n, joint(part, root, side * LEG_X, HIP + bob, 0, -leg));
          set.shin.setMatrixAt(n, joint(limb, part, 0, -THIGH, 0, knee));
          set.upperArm.setMatrixAt(n, joint(part, root, side * ARM_X, HIP + ARM_Y + bob, 0, leg * 0.75, side * 0.09));
          set.foreArm.setMatrixAt(n, joint(limb, part, 0, -UPPER, 0, -0.2 - (walking ? Math.max(0, -swing * side) * 0.35 : 0)));
        }
      }
      for (const s of sets) for (const [m, k] of [[s.body, 1], [s.upperArm, 2], [s.foreArm, 2], [s.thigh, 2], [s.shin, 2]]) { m.count = s.n * k; m.instanceMatrix.needsUpdate = true; }
    },
  };
}
