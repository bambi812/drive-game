// pedestrians-view.js - draws the people. The nearest are fully jointed bodies, the rest a light figure that still walks:
// a handful of outfits, each part its own instanced mesh. What a person is doing shows in the arms: swinging, running,
// holding a phone, talking with their hands, hands at rest.
import * as THREE from 'three';
import { personParts, HIP, THIGH, UPPER, LEG_X, ARM_X, ARM_Y } from './people.js';

const LOOKS = [
  { shirt: '#2f6fd0', pants: '#262d3a' },
  { shirt: '#c8443a', pants: '#3b4152', style: 'long', hair: '#1c120c', skin: '#c98e66' },
  { shirt: '#f1ede4', pants: '#2f3338', style: 'bun', hair: '#6a4326', skirt: true, sleeves: 'short' },
  { shirt: '#2f8a5a', pants: '#8a7a5a', hair: '#8b8b8b', jacket: true, skin: '#e8bc96' },
  { shirt: '#e8b53a', pants: '#27406a', style: 'tail', hair: '#2a1a10', sleeves: 'short', skin: '#8d5a3c' },
  { shirt: '#6b4a8a', pants: '#1f2228', style: 'short', hair: '#c89b52', hat: '#2f3338' },
  { shirt: '#23262e', pants: '#4a5568', style: 'short', hair: '#17110d', skin: '#a8714a', jacket: true },
  { shirt: '#e98fb0', pants: '#eef0f2', style: 'long', hair: '#d8b878', sleeves: 'short' },
  { shirt: '#5a7d8c', pants: '#2b2420', style: 'bald', skin: '#f0c8a8' },
];
const NEAR = 5, NEAR_RANGE = 30, FAR = 18;                    // detailed bodies per outfit and how close; light ones per outfit

export function createPedestrianView({ scene, merge, paint, material, peds }) {
  const instanced = (parts, n, cast = false) => { const m = new THREE.InstancedMesh(merge(parts.map(g => g.clone())), material, n); m.count = 0; m.frustumCulled = false; m.castShadow = cast; scene.add(m); return m; };
  const cyl = (r1, r2, h, y, col) => paint(new THREE.CylinderGeometry(r1, r2, h, 6).translate(0, y, 0), col);
  const sets = LOOKS.map(look => {
    const P = personParts(paint, look), skin = look.skin || '#e0ac86', hair = look.hair || '#3b281c', shirt = look.shirt, pants = look.pants;
    const light = [cyl(0.19, 0.14, 0.52, 0.27, shirt), cyl(0.15, 0.15, 0.1, 0.02, pants), paint(new THREE.SphereGeometry(0.115, 7, 6).translate(0, 0.74, 0), skin), cyl(0.05, 0.05, 0.1, 0.6, skin),
      cyl(0.04, 0.045, 0.55, 0.22, shirt).translate(-0.23, 0, 0), cyl(0.04, 0.045, 0.55, 0.22, shirt).translate(0.23, 0, 0)];
    if (look.style !== 'bald') light.push(paint(new THREE.SphereGeometry(0.125, 7, 4, 0, 6.2832, 0, 1.5).translate(0, 0.76, -0.012), hair));
    if (look.skirt) light.push(cyl(0.15, 0.24, 0.42, -0.17, pants));
    return { body: instanced([...P.body, ...P.head], NEAR, true), upperArm: instanced(P.upperArm, NEAR * 2), foreArm: instanced(P.foreArm, NEAR * 2), thigh: instanced(P.thigh, NEAR * 2), shin: instanced(P.shin, NEAR * 2),
      far: instanced(light, FAR), farLeg: instanced([cyl(0.07, 0.05, HIP, -HIP / 2, look.skirt ? skin : pants)], FAR * 2), n: 0, f: 0 };
  });
  const phone = instanced([paint(new THREE.BoxGeometry(0.075, 0.14, 0.014), '#17181b')], 24);
  const o = {}, list = [], memo = new WeakMap();
  const root = new THREE.Matrix4(), part = new THREE.Matrix4(), limb = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const joint = (out, parent, x, y, z, rx, rz = 0) => { out.makeTranslation(x, y, z); if (rz) out.multiply(tmp.makeRotationZ(rz)); out.multiply(tmp.makeRotationX(rx)); return out.premultiply(parent); };

  return {
    // t = shared time (s); cam = camera position; me = {x, z, speed} of the player
    update(t, dt, cam, me, range) {
      list.length = 0;
      for (const p of peds.near(cam.x, cam.z, range)) { peds.where(p, t, o); const d = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2; if (d < range * range) list.push([d, p]); }
      list.sort((a, b) => a[0] - b[0]);
      for (const s of sets) s.n = s.f = 0;
      let phones = 0;
      for (const [d2, p] of list) {
        const set = sets[p.look % sets.length], close = d2 < NEAR_RANGE * NEAR_RANGE && set.n < NEAR;
        if (!close && set.f >= FAR) continue;
        peds.where(p, t, o);
        let m = memo.get(p); const want = Math.atan2(o.fx, o.fz);
        if (!m) memo.set(p, m = { yaw: want, x: 0, z: 0 });
        m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 6);          // people turn, they do not snap round
        // step out of the way of a car that is coming too close
        const dx = o.x - me.x, dz = o.z - me.z, gap = Math.hypot(dx, dz), danger = gap < 3.4 && Math.abs(me.speed) > 1.5;
        if (danger || m.x || m.z) { const k = Math.min(1, dt * (danger ? 9 : 1.2)), tx = danger ? (dx / (gap || 1)) * (3.4 - gap) : 0, tz = danger ? (dz / (gap || 1)) * (3.4 - gap) : 0; m.x += (tx - m.x) * k; m.z += (tz - m.z) * k; o.x += m.x; o.z += m.z; }
        const run = o.doing === 'run', walking = o.v > 0.05, ph = (o.step / (run ? 2.2 : 1.35)) * Math.PI * 2 + p.phase, swing = walking ? Math.sin(ph) : 0;
        const bob = walking ? Math.abs(Math.cos(ph)) * (run ? 0.09 : 0.035) : Math.sin(t * 1.7 + p.phase) * 0.004;
        q.setFromAxisAngle(up, m.yaw + (walking ? 0 : Math.sin(t * 0.43 + p.phase * 3) * 0.16)); pos.set(o.x, o.y, o.z); size.setScalar(p.height); root.compose(pos, q, size);
        const reach = run ? 0.8 : 0.5;
        if (!close) {
          const i = set.f++;
          set.far.setMatrixAt(i, joint(part, root, 0, HIP + bob, 0, run ? 0.16 : 0));
          for (let k = 0; k < 2; k++) set.farLeg.setMatrixAt(i * 2 + k, joint(part, root, (k ? 1 : -1) * LEG_X, HIP + bob, 0, -swing * (k ? 1 : -1) * reach));
          continue;
        }
        const i = set.n++;
        set.body.setMatrixAt(i, joint(part, root, 0, HIP + bob, 0, run ? 0.16 : o.doing === 'phone' ? 0.07 : 0));
        for (let k = 0; k < 2; k++) {
          const side = k ? 1 : -1, leg = swing * side * reach, knee = walking ? Math.max(0, Math.cos(ph) * side) * (run ? 1.7 : 0.9) + 0.03 : 0.02, n = i * 2 + k;
          set.thigh.setMatrixAt(n, joint(part, root, side * LEG_X, HIP + bob, 0, -leg));
          set.shin.setMatrixAt(n, joint(limb, part, 0, -THIGH, 0, knee));
          // arm and elbow angles by what they are doing
          let arm = leg * (run ? 1.1 : 0.75), elbow = -0.2 - (walking ? Math.max(0, -swing * side) * 0.35 : 0), out = 0.09;
          const holding = o.doing === 'phone' && k === 1;
          if (run) elbow = -1.5;
          else if (holding) { arm = -0.35; elbow = -1.65; out = 0.03; }
          else if (o.doing === 'chat' && k === ((p.look >> 1) & 1)) { const g = Math.max(0, Math.sin(t * 1.3 + p.phase * 2)); arm = -0.15 - g * 0.3; elbow = -0.4 - g * (1.1 + Math.sin(t * 5 + p.phase) * 0.2); }
          set.upperArm.setMatrixAt(n, joint(part, root, side * ARM_X, HIP + ARM_Y + bob, 0, arm, side * out));
          set.foreArm.setMatrixAt(n, joint(limb, part, 0, -UPPER, 0, elbow));
          if (holding && phones < 24) phone.setMatrixAt(phones++, joint(part, limb, 0, -0.3, 0.05, 1.2));
        }
      }
      phone.count = phones; phone.instanceMatrix.needsUpdate = true;
      for (const s of sets) {
        for (const [m, k] of [[s.body, 1], [s.upperArm, 2], [s.foreArm, 2], [s.thigh, 2], [s.shin, 2]]) { m.count = s.n * k; m.instanceMatrix.needsUpdate = true; }
        s.far.count = s.f; s.farLeg.count = s.f * 2; s.far.instanceMatrix.needsUpdate = s.farLeg.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
