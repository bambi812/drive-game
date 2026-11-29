// pedestrians-view.js - draws the people. The nearest are fully jointed bodies, the rest a light figure that still walks:
// a handful of outfits, each part its own instanced mesh. What a person is doing shows in the arms: swinging, running,
// holding a phone, talking with their hands, hands at rest.
import * as THREE from 'three';
import { personParts, HIP, THIGH, UPPER, LEG_X, ARM_X, ARM_Y } from './people.js';
import { BODY, FAST, touches, launch, advance, newMind, think } from './knockdown.js';

const LOOKS = [
  { shirt: '#2f6fd0', pants: '#262d3a' },
  { shirt: '#c8443a', pants: '#3b4152', style: 'long', hair: '#1c120c', skin: '#c98e66' },
  { shirt: '#f1ede4', pants: '#2f3338', style: 'bun', hair: '#6a4326', skirt: true, sleeves: 'short' },
  { shirt: '#2f8a5a', pants: '#8a7a5a', hair: '#8b8b8b', jacket: true, skin: '#e8bc96' },
  { shirt: '#e8b53a', pants: '#27406a', style: 'tail', hair: '#2a1a10', sleeves: 'short', skin: '#8d5a3c' },
  { shirt: '#6b4a8a', pants: '#1f2228', style: 'short', hair: '#c89b52', hat: '#2f3338' },
  { shirt: '#23262e', pants: '#4a5568', style: 'short', hair: '#17110d', skin: '#a8714a', jacket: true },
  { shirt: '#e98fb0', pants: '#eef0f2', style: 'long', hair: '#d8b878', sleeves: 'short' },
  { shirt: '#5a7d8c', pants: '#2b2420', style: 'bald', skin: '#f0c8a8', glasses: true, beard: true, build: 1.14 },
  { shirt: '#7d8084', pants: '#2e3f5c', hair: '#2b1b10', hood: true, backpack: '#222428', shoe: '#e8e8e8', sole: '#cfcfcf', build: 1.06 },
  { shirt: '#f4f4f2', pants: '#b79a6e', hair: '#4a2f1b', skin: '#c98e66', shorts: true, sleeves: 'short', glasses: true, shoe: '#6b4a2f', build: 0.97 },
  { shirt: '#b3263a', pants: '#20232b', style: 'long', hair: '#7a3b1d', bag: '#2a1d18', jacket: true, build: 0.9 },
];
const NEAR = 4, NEAR_RANGE = 30, FAR = 16;                    // detailed bodies per outfit and how close; light ones per outfit

// ground(x, z) = floor height there; wall(x, z, y) = something solid there
export function createPedestrianView({ scene, merge, paint, material, peds, ground, wall }) {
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
  const tipQ = new THREE.Quaternion(), axis = new THREE.Vector3(), hip = new THREE.Vector3();
  const bodies = [], fallen = new Set();           // bodies: people standing near the player [x, y, z], for someone on foot to bump into
  const down = [], scares = [];                    // down: where people lie or fly right now [{x, z}], for drivers to stop at
  const joint = (out, parent, x, y, z, rx, rz = 0) => { out.makeTranslation(x, y, z); if (rz) out.multiply(tmp.makeRotationZ(rz)); out.multiply(tmp.makeRotationX(rx)); return out.premultiply(parent); };

  return {
    bodies, down,
    // t = shared time (s); cam = camera position; cars = [{x, y, z, yaw, hl, hw, vx, vz, mine, hit(speed), block(x, z)}]
    update(t, dt, cam, cars, me, range) {
      list.length = 0; bodies.length = 0; down.length = 0;
      // the knocked-down fly, lie, get up and walk back
      for (const p of fallen) {
        const m = memo.get(p); peds.where(p, t, o);
        const was = m.fall.phase;
        if (!advance(m.fall, Math.min(dt, 0.05), ground, wall, o.x + m.mind.ox, o.z + m.mind.oz)) { m.fall = null; fallen.delete(p); continue; }
        if (m.fall.phase !== 'back') down.push({ x: m.fall.x, z: m.fall.z });
        if (was === 'up' && m.fall.phase === 'back') m.angry = 2.6;          // back on their feet and not happy about it
      }
      for (const p of peds.near(cam.x, cam.z, range)) {
        peds.where(p, t, o); let m = memo.get(p);
        if (o.hide && !m?.fall) { if (m) memo.delete(p); continue; }                 // indoors, or sitting in their car
        if (!m) memo.set(p, m = { yaw: Math.atan2(o.fx, o.fz), fall: null, angry: 0, walked: 0, mind: newMind(0.12 + (p.phase % 1) * 0.35) });
        const f = m.fall;
        if (!f) {
          for (const s of scares) if (Math.hypot(o.x + m.mind.ox - s.x, o.z + m.mind.oz - s.z) < 13) { m.mind.scare = 3 + (p.phase % 2); m.mind.sx = s.x; m.mind.sz = s.z; }
          think(m.mind, Math.min(dt, 0.05), o.x, o.y, o.z, cars, wall); m.walked += Math.hypot(m.mind.vx, m.mind.vz) * dt;
        }
        const x = f ? f.x : o.x + m.mind.ox, y = f ? f.y : o.y, z = f ? f.z : o.z + m.mind.oz, d = (x - cam.x) ** 2 + (z - cam.z) ** 2;
        if (d >= range * range) continue;
        list.push([d, p]);
        if (f && f.phase !== 'back') continue;
        for (const c of cars) {
          if (!touches(c, x, y, z)) continue;
          const speed = Math.hypot(c.vx, c.vz);
          if (speed > FAST) { m.fall = launch(c, x, y, z); fallen.add(p); c.hit?.(speed); scares.push({ x, z, born: true }); }
          else if (speed > 0.4) c.block?.(x, z, BODY);
          break;
        }
        if (!m.fall && Math.abs(x - me.x) < 4 && Math.abs(z - me.z) < 4) bodies.push([x, y, z]);
      }
      list.sort((a, b) => a[0] - b[0]);
      for (let i = scares.length - 1; i >= 0; i--) if (scares[i].born) scares[i].born = false; else scares.splice(i, 1);          // heard by everyone once
      for (const s of sets) s.n = s.f = 0;
      let phones = 0;
      for (const [d2, p] of list) {
        const set = sets[p.look % sets.length], close = d2 < NEAR_RANGE * NEAR_RANGE && set.n < NEAR;
        if (!close && set.f >= FAR) continue;
        peds.where(p, t, o);
        const m = memo.get(p), fall = m.fall, down = fall && fall.phase !== 'back';
        const spooked = !fall && Math.hypot(m.mind.vx, m.mind.vz);
        if (!fall) { o.x += m.mind.ox; o.z += m.mind.oz; if (spooked > 0.3) { o.fx = m.mind.vx / spooked; o.fz = m.mind.vz / spooked; o.v = spooked; o.step = m.walked; o.doing = spooked > 2.2 ? 'run' : 'walk'; } }
        m.angry = Math.max(0, m.angry - dt);
        if (fall) { o.x = fall.x; o.y = fall.y; o.z = fall.z; o.doing = fall.phase === 'back' ? 'walk' : fall.phase; o.v = fall.phase === 'back' ? 1.4 : 0; o.step = fall.phase === 'back' ? t * 1.4 : 0; o.fx = fall.dirx; o.fz = fall.dirz; }
        const want = down ? m.yaw : Math.atan2(o.fx, o.fz);
        m.yaw += Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw)) * Math.min(1, dt * 6);          // people turn, they do not snap round
        const run = o.doing === 'run', walking = o.v > 0.05, ph = (o.step / (run ? 2.2 : 1.35)) * Math.PI * 2 + p.phase, swing = walking ? Math.sin(ph) : 0;
        const air = down && fall.phase === 'air', lying = down && fall.phase === 'down', flail = air ? Math.sin(t * 17 + p.phase) : 0;
        const bob = walking ? Math.abs(Math.cos(ph)) * (run ? 0.09 : 0.035) : Math.sin(t * 1.7 + p.phase) * 0.004;
        q.setFromAxisAngle(up, m.yaw + (walking ? 0 : Math.sin(t * 0.43 + p.phase * 3) * 0.16)); pos.set(o.x, o.y, o.z);
        const wide = 0.93 + ((p.phase * 7.13) % 1) * 0.16; size.set(p.height * wide, p.height, p.height * wide);          // no two quite alike
        if (down) {          // tip over about the hips, towards where the car sent them
          axis.set(fall.dirz, 0, -fall.dirx).normalize(); tipQ.setFromAxisAngle(axis, fall.tip); q.premultiply(tipQ);
          hip.set(0, 0.8 * p.height, 0).applyQuaternion(q); pos.set(o.x - hip.x, o.y + fall.lift - hip.y, o.z - hip.z);
        }
        root.compose(pos, q, size);
        const reach = run ? 0.8 : 0.5;
        if (!close) {
          const i = set.f++;
          set.far.setMatrixAt(i, joint(part, root, 0, HIP + bob, 0, run ? 0.16 : 0));
          for (let k = 0; k < 2; k++) set.farLeg.setMatrixAt(i * 2 + k, joint(part, root, (k ? 1 : -1) * LEG_X, HIP + bob, 0, air ? flail * (k ? 1 : -1) * 0.9 : -swing * (k ? 1 : -1) * reach));
          continue;
        }
        const i = set.n++;
        // the shoulders turn against the legs and the weight rocks from foot to foot; standing, it shifts now and then
        const twist = walking ? -swing * (run ? 0.14 : 0.08) : Math.sin(t * 0.31 + p.phase) * 0.04, sway = walking ? Math.cos(ph) * 0.025 : Math.sin(t * 0.23 + p.phase * 2) * 0.03;
        joint(part, root, 0, HIP + bob, 0, run ? 0.16 : o.doing === 'phone' ? 0.07 : walking ? 0.025 : 0, sway); part.multiply(tmp.makeRotationY(down ? 0 : twist)); set.body.setMatrixAt(i, part);
        for (let k = 0; k < 2; k++) {
          const side = k ? 1 : -1, leg = air ? flail * side * 0.9 : lying ? 0.12 + side * 0.18 : swing * side * reach, knee = air ? 0.6 + flail * side * 0.4 : lying ? (k ? 0.7 : 0.15) : walking ? Math.max(0, Math.cos(ph) * side) * (run ? 1.7 : 0.9) + 0.03 : 0.02, n = i * 2 + k;
          set.thigh.setMatrixAt(n, joint(part, root, side * LEG_X, HIP + bob, 0, -leg));
          set.shin.setMatrixAt(n, joint(limb, part, 0, -THIGH, 0, knee));
          // arm and elbow angles by what they are doing
          let arm = leg * (run ? 1.1 : 0.75), elbow = -0.2 - (walking ? Math.max(0, -swing * side) * 0.35 : 0), out = 0.09;
          const holding = o.doing === 'phone' && k === 1;
          if (air) { arm = -1.9 + flail * side * 0.9; elbow = -0.5; out = 0.7; }
          else if (lying) { arm = -0.3; elbow = -0.5; out = 1.15 - k * 0.5; }
          else if (down) { arm = -0.9 * Math.sin(fall.tip); elbow = -0.6; out = 0.25; }          // pushing up off the ground
          else if (m.angry > 0 && k === 1) { arm = -2.3; elbow = -0.9 + Math.sin(t * 13) * 0.5; out = 0.2; }          // a raised fist
          else if (run) elbow = -1.5;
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
