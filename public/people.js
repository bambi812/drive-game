// people.js - one jointed human body, used by the walking character and by the staff and customers in the shops.
// Parts are built at their joint (limbs hang down from it) so they can be posed once or swung every frame.
// Body origin is between the hips; standing, the hips are HIP above the ground and the figure is about 1.8 m tall.
import * as THREE from 'three';

const PI = Math.PI;
export const HIP = 0.92, THIGH = 0.43, UPPER = 0.28, LEG_X = 0.092, ARM_X = 0.2, ARM_Y = 0.47;

export function personParts(paint, look = {}) {
  const { skin = '#e0ac86', hair = '#3b281c', shirt = '#2f6fd0', pants = '#262d3a', shoe = '#2a2724', style = 'short', sleeves = 'long', jacket = false, apron = null, hat = null, skirt = false,
    shorts = false, backpack = null, bag = null, glasses = false, beard = false, hood = false, sole = null, build = 1 } = look;
  const shadeOf = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();
  // a turned shape: profile is [radius, height] from the bottom up, depth squashes it front to back
  const turned = (profile, col, depth = 1, seg = 12) => paint(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg).scale(1, 1, depth), col);
  const ball = (r, x, y, z, col, sx = 1, sy = 1, sz = 1, a = 10, b = 8) => paint(new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), col);
  const box = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);

  // ---- trunk: hips, waist, chest, shoulders
  const body = [
    turned([[0.001, -0.125], [0.115, -0.105], [0.166, -0.03], [0.154, 0.05], [0.136, 0.1], [0.001, 0.1]], pants, 0.76, 14),
    turned([[0.001, 0.05], [0.14, 0.07], [0.13, 0.14], [0.14, 0.22], [0.172, 0.34], [0.188, 0.43], [0.176, 0.49], [0.12, 0.535], [0.055, 0.56], [0.001, 0.565]], shirt, 0.66, 16),
    ball(0.062, -0.148, 0.462, 0, shirt, 1.05, 0.95, 0.95), ball(0.062, 0.148, 0.462, 0, shirt, 1.05, 0.95, 0.95),   // shoulder joints
    turned([[0.052, 0.53], [0.047, 0.6], [0.05, 0.66]], skin, 0.95, 10),                                      // neck
  ];
  if (jacket) body.push(box(0.008, 0.4, 0.012, 0, 0.29, 0.117, shadeOf(shirt, 0.55)), box(0.07, 0.014, 0.012, -0.08, 0.2, 0.098, shadeOf(shirt, 0.6)), box(0.07, 0.014, 0.012, 0.08, 0.2, 0.098, shadeOf(shirt, 0.6)));
  else for (let k = 0; k < 4; k++) body.push(ball(0.008, 0, 0.17 + k * 0.085, 0.092 + Math.min(k, 3) * 0.009, '#e8e4da', 1, 1, 0.5, 6, 4));
  for (const e of [-1, 1]) body.push(paint(new THREE.BoxGeometry(0.062, 0.022, 0.05).rotateZ(e * 0.55).rotateX(0.35).translate(e * 0.04, 0.545, 0.052), shadeOf(shirt, 1.15)));   // collar
  if (!skirt) body.push(turned([[0.139, 0.062], [0.139, 0.098]], '#1c1a1a', 0.71, 16), box(0.036, 0.028, 0.012, 0, 0.08, 0.1, '#c9c4b8'));
  else body.push(turned([[0.235, -0.38], [0.2, -0.22], [0.162, -0.04], [0.14, 0.09]], pants, 0.76, 16));
  if (apron) body.push(box(0.25, 0.27, 0.018, 0, 0.26, 0.128, apron), box(0.3, 0.42, 0.018, 0, -0.08, 0.135, apron), box(0.022, 0.2, 0.014, -0.075, 0.46, 0.108, apron), box(0.022, 0.2, 0.014, 0.075, 0.46, 0.108, apron), box(0.31, 0.022, 0.022, 0, 0.13, 0.126, shadeOf(apron, 0.75)));

  // sloping muscles from neck to shoulders, so the shoulders are not a shelf
  for (const e of [-1, 1]) body.push(paint(new THREE.CylinderGeometry(0.026, 0.05, 0.15, 8).rotateZ(e * 1.2).scale(1, 1, 0.8).translate(e * 0.082, 0.515, -0.006), shirt));
  if (backpack) body.push(ball(0.12, 0, 0.3, -0.165, backpack, 1.05, 1.35, 0.62, 12, 9), ball(0.085, 0, 0.23, -0.215, shadeOf(backpack, 0.78), 1, 1, 0.5, 10, 7),
    box(0.032, 0.34, 0.016, -0.105, 0.34, 0.108, shadeOf(backpack, 0.7)), box(0.032, 0.34, 0.016, 0.105, 0.34, 0.108, shadeOf(backpack, 0.7)));
  if (bag) body.push(box(0.09, 0.19, 0.25, 0.215, -0.04, 0, bag), box(0.095, 0.05, 0.255, 0.215, 0.05, 0, shadeOf(bag, 0.75)), paint(new THREE.BoxGeometry(0.022, 0.62, 0.014).rotateZ(0.55).translate(0.02, 0.24, 0.128), shadeOf(bag, 0.7)));
  if (hood) body.push(ball(0.085, 0, 0.5, -0.095, shadeOf(shirt, 0.9), 1.25, 0.8, 0.75, 12, 8), box(0.012, 0.12, 0.012, -0.03, 0.46, 0.122, '#e8e4da'), box(0.012, 0.12, 0.012, 0.03, 0.46, 0.122, '#e8e4da'));

  // ---- head: skull with a narrower jaw, then the face
  const HY = 0.76, skull = new THREE.SphereGeometry(0.108, 20, 16), p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.108, jaw = y < 0 ? 1 - 0.3 * y * y : 1; p.setXYZ(i, p.getX(i) * 0.9 * jaw, p.getY(i) * 1.14, p.getZ(i) * (y < 0 ? 0.98 - 0.08 * y * y : 0.98)); }
  skull.computeVertexNormals();
  const head = [paint(skull.translate(0, HY, 0), skin)];
  for (const e of [-1, 1]) head.push(
    ball(0.0135, e * 0.037, HY + 0.012, 0.092, '#ddd5cc', 1.2, 0.56, 0.6, 8, 6), ball(0.007, e * 0.037, HY + 0.011, 0.0992, '#3a2a1e', 1, 0.95, 0.55, 7, 5), ball(0.0032, e * 0.037, HY + 0.011, 0.1033, '#0c0a09', 1, 1, 0.5, 5, 4),
    box(0.036, 0.008, 0.012, e * 0.037, HY + 0.022, 0.1, shadeOf(skin, 0.86)),                     // upper lid
    paint(new THREE.BoxGeometry(0.048, 0.01, 0.012).rotateZ(-e * 0.09).translate(e * 0.039, HY + 0.048, 0.099), shadeOf(hair, 0.85)),   // brow
    ball(0.027, e * 0.097, HY - 0.004, -0.004, skin, 0.4, 1.1, 0.75, 8, 6), ball(0.014, e * 0.106, HY - 0.004, 0, shadeOf(skin, 0.8), 0.3, 1.1, 0.7, 6, 4),   // ears
    ball(0.0085, e * 0.012, HY - 0.034, 0.108, skin, 1, 0.8, 1, 6, 4));                                        // nostrils
  head.push(paint(new THREE.CylinderGeometry(0.0065, 0.013, 0.052, 7).rotateX(-0.28).translate(0, HY - 0.008, 0.106), skin), ball(0.0125, 0, HY - 0.032, 0.113, skin, 1, 0.9, 1, 8, 6),
    ball(0.026, 0, HY - 0.059, 0.09, shadeOf('#b5625a', 1), 1.05, 0.24, 0.5, 10, 6), ball(0.023, 0, HY - 0.069, 0.088, '#c4766c', 1, 0.32, 0.5, 10, 6));
  if (glasses) { for (const e of [-1, 1]) head.push(paint(new THREE.TorusGeometry(0.023, 0.0035, 5, 12).translate(e * 0.038, HY + 0.012, 0.112), '#1b1b1f'), box(0.004, 0.004, 0.11, e * 0.098, HY + 0.016, 0.055, '#1b1b1f')); head.push(box(0.03, 0.004, 0.004, 0, HY + 0.018, 0.113, '#1b1b1f')); }
  if (beard) head.push(ball(0.062, 0, HY - 0.083, 0.052, shadeOf(hair, 0.9), 1.12, 0.62, 0.82, 12, 8), box(0.05, 0.012, 0.012, 0, HY - 0.048, 0.108, shadeOf(hair, 0.9)));
  // ---- hair
  const cap = (r, spread, tilt, y = 0, z = -0.008) => paint(new THREE.SphereGeometry(r, 20, 10, 0, PI * 2, 0, PI * spread).scale(0.94, 1.12, 1.03).rotateX(-tilt).translate(0, HY + y, z), hair);
  if (style !== 'bald') {
    head.push(cap(0.115, 0.5, 0.42, 0.006), cap(0.113, 0.34, 1.35, 0.002, -0.006));
    for (const e of [-1, 1]) head.push(ball(0.03, e * 0.09, HY + 0.035, 0.022, hair, 0.45, 1.35, 0.8, 8, 6));     // sideburns
    head.push(ball(0.06, 0.02, HY + 0.1, 0.055, hair, 1.35, 0.45, 0.8, 10, 6));                                // fringe
  }
  if (style === 'long') head.push(ball(0.1, 0, HY - 0.05, -0.052, hair, 1.12, 1.45, 0.62, 14, 10), ball(0.05, -0.083, HY - 0.07, -0.01, hair, 0.6, 2, 0.85, 8, 8), ball(0.05, 0.083, HY - 0.07, -0.01, hair, 0.6, 2, 0.85, 8, 8));
  if (style === 'bun') head.push(ball(0.052, 0, HY + 0.07, -0.108, hair, 1, 0.95, 1, 12, 9));
  if (style === 'tail') head.push(ball(0.032, 0, HY + 0.035, -0.117, '#7c1f3a', 1, 1, 0.8, 8, 6), turned([[0.001, -0.22], [0.022, -0.16], [0.042, -0.06], [0.026, 0.01], [0.001, 0.02]], hair, 0.8, 10).rotateX(0.28).translate(0, HY + 0.03, -0.125));
  if (hat) head.push(turned([[0.108, 0], [0.1, 0.06], [0.122, 0.1], [0.1, 0.135], [0.001, 0.145]], hat, 1, 16).translate(0, HY + 0.07, -0.006), paint(new THREE.CylinderGeometry(0.111, 0.111, 0.028, 16).translate(0, HY + 0.074, -0.006), shadeOf(hat, 0.88)));

  // ---- limbs, hanging from their joint
  const bare = sleeves === 'short';
  const upperArm = [turned([[0.001, -UPPER - 0.02], [0.038, -UPPER], [0.046, -0.17], [0.056, -0.06], [0.05, 0.015], [0.001, 0.04]], shirt, 0.95, 10)];
  if (bare) upperArm.push(turned([[0.037, -UPPER - 0.005], [0.043, -0.16]], skin, 0.95, 10));
  upperArm.push(ball(0.0355, 0, -UPPER, 0, bare ? skin : shirt, 1, 1, 0.95, 8, 6));          // the elbow stays whole when the arm bends
  const foreArm = [turned([[0.001, -0.255], [0.025, -0.245], [0.034, -0.17], [0.043, -0.06], [0.037, 0.005], [0.001, 0.025]], bare ? skin : shirt, 0.92, 10)];
  if (!bare) foreArm.push(turned([[0.029, -0.245], [0.03, -0.215]], shadeOf(shirt, 0.75), 0.92, 10));
  foreArm.push(ball(0.036, 0, -0.288, 0.004, skin, 0.62, 1.15, 1, 9, 7), ball(0.016, 0, -0.325, 0.008, skin, 1, 1.9, 1.7, 8, 6), paint(new THREE.CylinderGeometry(0.01, 0.012, 0.05, 6).rotateX(-0.7).translate(0, -0.29, 0.036), skin));
  const legCol = skirt || shorts ? shadeOf(skin, 0.97) : pants;
  const thigh = [turned([[0.001, -THIGH - 0.03], [0.054, -THIGH], [0.062, -0.31], [0.082, -0.12], [0.078, -0.01], [0.001, 0.04]], skirt ? skin : pants, 0.96, 12)];
  if (shorts) thigh.push(turned([[0.057, -THIGH - 0.005], [0.066, -0.31]], skin, 0.98, 12));
  thigh.push(ball(0.0515, 0, -THIGH, 0.002, legCol, 1, 1, 0.96, 8, 6));
  const shin = [turned([[0.001, -0.43], [0.037, -0.42], [0.04, -0.36], [0.058, -0.15], [0.054, -0.03], [0.001, 0.035]], legCol, 0.98, 10),
    ball(0.058, 0, -0.455, 0.045, shoe, 0.95, 0.66, 2.05, 12, 8), ball(0.052, 0, -0.43, -0.005, shoe, 0.92, 0.82, 1.1, 10, 7), box(0.1, 0.022, 0.235, 0, -0.487, 0.042, sole || shadeOf(shoe, 0.55))];
  // heavier and slighter people
  if (build !== 1) for (const g of [...body, ...upperArm, ...foreArm, ...thigh, ...shin]) g.scale(build, 1, build);
  return { body, head, upperArm, foreArm, thigh, shin };
}

// a still figure in one pose, feet on y = 0 (or hips on a seat). Angles are forwards for thighs, arms and elbows, back for knees.
export function posedPerson(parts, { hipY = HIP, thigh = [0, 0], knee = [0.02, 0.02], arm = [0.03, 0.03], elbow = [0.15, 0.15], spread = 0.09, headTurn = 0, lean = 0 } = {}) {
  const out = [], copy = list => list.map(g => g.clone());
  const trunk = copy(parts.body), neck = copy(parts.head).map(g => g.rotateY(headTurn));
  for (const g of [...trunk, ...neck]) out.push(g.rotateX(lean).translate(0, hipY, 0));
  [-1, 1].forEach((side, i) => {
    for (const g of copy(parts.thigh)) out.push(g.rotateX(-thigh[i]).translate(side * LEG_X, hipY, 0));
    for (const g of copy(parts.shin)) out.push(g.rotateX(knee[i]).translate(0, -THIGH, 0).rotateX(-thigh[i]).translate(side * LEG_X, hipY, 0));
    const place = g => g.rotateZ(side * spread).translate(side * ARM_X, ARM_Y, 0).rotateX(lean).translate(0, hipY, 0);
    for (const g of copy(parts.upperArm)) out.push(place(g.rotateX(-arm[i])));
    for (const g of copy(parts.foreArm)) out.push(place(g.rotateX(-elbow[i]).translate(0, -UPPER, 0).rotateX(-arm[i])));
  });
  return out;
}
