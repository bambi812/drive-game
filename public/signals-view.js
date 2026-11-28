// signals-view.js - the traffic lights you see: a pole with an arm over the road at every arm of a signalled junction,
// zebra crossings and stop lines on the asphalt, and lamps that follow the shared clock.
import * as THREE from 'three';
import * as W from './world.js';
import { SIGNALS, stateOf, groupOf, crossingArms, STOP } from './signals.js';

const LAMPS = [['red', 0xff2a20, 5.92], ['amber', 0xffb020, 5.58], ['green', 0x2fe06a, 5.24]], DARK = 0x161616;

export function buildSignals({ scene, merge, paint, instances, stdV, solidAdd }) {
  const heightAt = (x, z) => { const q = W.roadQuery(x, z, 8); if (q.d < 6.5) return q.y; const s = W.sideQuery(x, z, 8); return s.d < 5.5 ? s.y : W.terrainH(x, z); };
  const onRoad = (x, z) => W.roadQuery(x, z, 10).d < 6.6 || W.sideQuery(x, z, 10).d < 5.4;
  const poles = [], heads = [], zebra = [], bars = [];
  for (const sig of SIGNALS) { const crossings = crossingArms(sig); for (const arm of sig.arms) {
    const ax = arm.x, az = arm.z, ry = Math.atan2(ax, az), rx = az, rz = -ax;      // (rx, rz): to the right of a driver coming in
    if (crossings.includes(arm)) for (let k = -4.2; k <= 4.2; k += 1.4) { const x = sig.x + ax * 7.4 + rx * k, z = sig.z + az * 7.4 + rz * k; zebra.push({ x, y: heightAt(x, z) + 0.035, z, ry }); }
    for (let k = 0.6; k <= 4.4; k += 0.95) { const x = sig.x + ax * (STOP + 0.6) + rx * k, z = sig.z + az * (STOP + 0.6) + rz * k; bars.push({ x, y: heightAt(x, z) + 0.035, z, ry }); }
    let side = 6.5; while (side < 10 && onRoad(sig.x + ax * STOP + rx * side, sig.z + az * STOP + rz * side)) side += 1;
    const x = sig.x + ax * STOP + rx * side, z = sig.z + az * STOP + rz * side; if (onRoad(x, z)) continue;
    const y = heightAt(sig.x + ax * STOP, sig.z + az * STOP), reach = side - 2.6, group = groupOf(sig, -ax, -az);
    poles.push({ x, y, z, ry, sx: reach, sy: 1, sz: 1 }); solidAdd(x, z, 0.2);
    for (const off of [0, reach]) heads.push({ x: x - rx * off, y, z: z - rz * off, ry, sig, group });          // one on the pole, one over the lane
  } }
  const box = (w, h, d, x, y, z, c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  // the arm is one metre long here and stretched per pole to reach over the lane
  instances(paint(new THREE.CylinderGeometry(0.11, 0.15, 6.4, 8).translate(0, 3.2, 0), '#454b54'), stdV, poles.map(p => ({ x: p.x, y: p.y, z: p.z, ry: p.ry })));
  instances(box(1, 0.12, 0.12, -0.5, 6.15, 0, '#454b54'), stdV, poles);
  instances(box(0.46, 1.18, 0.36, 0, 5.58, 0, '#1c1f23'), stdV, heads.map(h => ({ x: h.x, y: h.y, z: h.z, ry: h.ry })));
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
  instances(new THREE.BoxGeometry(0.7, 0.02, 2.6), white, zebra, { cast: false, receive: true });
  instances(new THREE.BoxGeometry(0.95, 0.02, 0.4), white, bars, { cast: false, receive: true });
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.14, 12), new THREE.MeshBasicMaterial(), Math.max(1, heads.length * 3)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  heads.forEach((h, i) => LAMPS.forEach(([, , ly], k) => { q.setFromAxisAngle(up, h.ry); v.set(h.x + Math.sin(h.ry) * 0.19, h.y + ly, h.z + Math.cos(h.ry) * 0.19); lamps.setMatrixAt(i * 3 + k, m.compose(v, q, s)); lamps.setColorAt(i * 3 + k, col.setHex(DARK)); }));
  lamps.count = heads.length * 3; lamps.frustumCulled = false; scene.add(lamps);
  let at = 0; const shown = new Array(heads.length);
  return {
    count: SIGNALS.length,
    update(t, now) {
      if (now - at < 200) return; at = now; let changed = false;
      heads.forEach((h, i) => { const st = stateOf(h.sig, h.group, t); if (shown[i] === st) return; shown[i] = st; changed = true; LAMPS.forEach(([name, hex], k) => lamps.setColorAt(i * 3 + k, col.setHex(name === st ? hex : DARK))); });
      if (changed && lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    },
  };
}
