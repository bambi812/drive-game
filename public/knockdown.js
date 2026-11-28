// knockdown.js - what happens when a car meets a person: a body that cannot be driven through, thrown if the car is fast,
// lying where it lands, getting up and walking back to where it was. Pure math (no THREE); each player sees their own.

export const BODY = 0.28;          // a person's radius, metres
export const FAST = 2.2;           // m/s: faster than this a car knocks people down, slower it only stops against them
const HIP = 0.8, FLAT = 0.16, DOWN = 3.2, RISE = 1.1, WALK = 1.5, G = 9.8;

// is a person at (x, y, z) inside the car's footprint? car: { x, y, z, yaw, hl, hw }
export function touches(car, x, y, z) {
  if (Math.abs(y - car.y) > 2) return false;
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw), dx = x - car.x, dz = z - car.z;
  return Math.abs(dx * s + dz * c) < car.hl + BODY && Math.abs(dx * c - dz * s) < car.hw + BODY;
}

// the car (with velocity vx, vz) hits a person standing at (x, y, z): the start of their flight
export function launch(car, x, y, z) {
  const speed = Math.hypot(car.vx, car.vz), dx = x - car.x, dz = z - car.z, d = Math.hypot(dx, dz) || 1, shove = 1 + speed * 0.08;
  let vx = car.vx * 0.55 + (dx / d) * shove, vz = car.vz * 0.55 + (dz / d) * shove;
  const h = Math.hypot(vx, vz), k = Math.min(1, 9 / (h || 1)); vx *= k; vz *= k;
  const n = Math.hypot(vx, vz) || 1;
  return { phase: 'air', x, y, z, vx, vz, vy: Math.min(4.5, 1 + speed * 0.2), dirx: vx / n, dirz: vz / n, tip: 0, lift: HIP, t: 0 };
}

// advance a knocked person by dt. ground(x, z) = floor height; wall(x, z, y) = something solid there;
// (homeX, homeZ) = where they would be by now. Returns false once they are back there
export function advance(f, dt, ground, wall, homeX, homeZ) {
  f.t += dt;
  if (f.phase === 'air' || f.phase === 'down') {
    const nx = f.x + f.vx * dt, nz = f.z + f.vz * dt;
    if (wall(nx, nz, f.y)) f.vx = f.vz = 0; else { f.x = nx; f.z = nz; }
  }
  if (f.phase === 'air') {
    f.vy -= G * dt; f.y += f.vy * dt; f.tip = Math.min(Math.PI / 2, f.tip + dt * 4.5);
    const g = ground(f.x, f.z);
    if (f.vy < 0 && f.y <= g) { f.y = g; f.phase = 'down'; f.t = 0; }
  } else if (f.phase === 'down') {
    const slow = Math.exp(-5 * dt); f.vx *= slow; f.vz *= slow; f.y = ground(f.x, f.z);
    f.tip = Math.min(Math.PI / 2, f.tip + dt * 7);
    f.lift += (HIP * Math.cos(f.tip) + FLAT * Math.sin(f.tip) - f.lift) * Math.min(1, dt * 14);
    if (f.t > DOWN) { f.phase = 'up'; f.t = 0; }
  } else if (f.phase === 'up') {
    f.tip = (Math.PI / 2) * Math.max(0, 1 - f.t / RISE); f.lift = HIP * Math.cos(f.tip) + FLAT * Math.sin(f.tip);
    if (f.t >= RISE) { f.phase = 'back'; f.t = 0; }
  } else {
    const dx = homeX - f.x, dz = homeZ - f.z, d = Math.hypot(dx, dz), go = WALK * (1 + f.t * 0.15) * dt;
    if (d <= Math.max(go, 0.15) || f.t > 20) return false;
    f.x += (dx / d) * go; f.z += (dz / d) * go; f.y = ground(f.x, f.z); f.dirx = dx / d; f.dirz = dz / d;
  }
  return true;
}
