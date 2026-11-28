// hud.js - driver HUD (canvas gauge: tachometer, speed, gear, shift lights, ABS/TCS), debug / live-tuning panel (from the Esc menu), speed lines.
const $ = id => document.getElementById(id);
export function initHud() {
  const cv = $('gauge'), g = cv && cv.getContext('2d'); let mph = localStorage.getItem('units') === 'mph';
  const W = 360, H = 230;
  if (cv) cv.addEventListener('click', () => toggleUnits());
  function toggleUnits() { mph = !mph; localStorage.setItem('units', mph ? 'mph' : 'kmh'); }
  const setUnits = v => { mph = !!v; };
  // speedometer: outlined numbers straight on the picture, a segmented rev bar underneath, gear and assist marks
  let drawnAt = 0;
  const FONT = '"Bahnschrift Condensed","Bahnschrift","Arial Narrow",system-ui,sans-serif';
  const text = (t, x, y, size, color, align = 'right', weight = 700) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.lineWidth = Math.max(3, size / 12); g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); };
  const quad = (x, y, w, h, color, skew = 5) => { g.fillStyle = color; g.beginPath(); g.moveTo(x + skew, y); g.lineTo(x + w + skew, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); g.fill(); };
  function draw(c, S, flags, now) {
    if (!g || now - drawnAt < 33) return; drawnAt = now; g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const max = Math.ceil(S.redline / 1000) * 1000, n = Math.max(0, Math.min(1, c.rpm / max)), redN = S.redline / max, flash = (c.lim || c.rpm > S.redline * 0.975) && Math.floor(now / 70) % 2 === 0;
    const back = g.createRadialGradient(270, 175, 20, 270, 175, 190); back.addColorStop(0, 'rgba(0,0,0,.42)'); back.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = back; g.fillRect(0, 0, W, H);
    text(String(Math.round(c.kmh * (mph ? 0.621371 : 1))), 288, 168, 112, '#ffffff');
    text(mph ? 'MPH' : 'KM/H', 296, 168, 19, '#c9ccd2', 'left');
    const gear = c.gear < 0 ? 'R' : (Math.abs(c.u) < 0.4 && c.gear === 1 && flags.thr < 0.05 ? 'N' : String(c.gear));
    text(gear, 296, 132, 52, flash ? '#e0464f' : '#f2b93b', 'left');
    for (let k = 0, N = 30; k < N; k++) { const f = (k + 0.5) / N, lit = f <= n, red = f >= redN - 0.05; quad(40 + k * 10, 182, 7, 12, lit ? (flash ? '#ffffff' : red ? '#e0464f' : '#f4f4f2') : red ? 'rgba(224,70,79,.35)' : 'rgba(255,255,255,.18)'); }
    if (flags.boost > 0.05) quad(40, 199, 300 * flags.boost, 4, '#ff8a3d', 2);
    const chip = (label, x, on, hot) => text(label, x, 222, 15, !on ? 'rgba(255,255,255,.28)' : hot ? '#f2b93b' : '#ffffff');
    chip('ESC', 345, flags.esc, c.escOn); chip('TCS', 310, flags.tcs, c.tcsOn); chip('ABS', 276, flags.abs, c.absOn);
    text(flags.manual ? 'MANUAL' : 'AUTO', 240, 222, 15, flags.manual ? '#f2b93b' : '#c9ccd2');
    const car = flags.car || {}, tick = (now % 760) < 400;
    if ((car.blink === 1 || car.hazard) && tick) text('\u25C0', 130, 78, 24, '#72cc72', 'center');
    if ((car.blink === -1 || car.hazard) && tick) text('\u25B6', 270, 78, 24, '#72cc72', 'center');
    if (car.engine === false) text('ENGINE OFF', 338, 70, 17, '#e0464f');
    else if (car.park) text('PARKED', 338, 70, 17, '#e0464f');
    else if (car.cruise) text('CRUISE ' + Math.round(car.cruise * (mph ? 2.237 : 3.6)), 338, 70, 17, '#5db6e5');
    if (car.lights) text('LIGHTS', 100, 78, 15, '#5db6e5', 'center');
  }
  return { draw, toggleUnits, setUnits };
}
export function initDebug(getCar, getSpec, getInfo) {
  const el = $('debug'); if (!el) return { toggle() {}, update() {} }; let on = false, last = 0; const TUNE = [['mass', 700, 2600, 10], ['torque', 100, 1000, 5], ['muF', 0.6, 1.8, 0.01], ['muR', 0.6, 1.8, 0.01], ['brakeG', 0.6, 2, 0.01], ['cdA', 0.3, 1.2, 0.01], ['clA', 0, 3, 0.05]];
  el.innerHTML = '<pre id="dbgtxt"></pre><div id="dbgtune"></div>'; const tune = el.querySelector('#dbgtune');
  for (const [k, lo, hi, st] of TUNE) { const row = document.createElement('label'); row.innerHTML = `${k} <input type="range" min="${lo}" max="${hi}" step="${st}"> <span></span>`; const inp = row.querySelector('input'), sp = row.querySelector('span'); inp.addEventListener('input', () => { getSpec()[k] = +inp.value; sp.textContent = inp.value; }); row._k = k; row._inp = inp; row._sp = sp; tune.appendChild(row); }
  const sync = () => { for (const row of tune.children) { const v = getSpec()[row._k]; row._inp.value = v; row._sp.textContent = (+v).toFixed(2); } };
  return { toggle() { on = !on; el.style.display = on ? 'block' : 'none'; if (on) sync(); }, resync: sync, isOn: () => on, update(now) { if (!on || now - last < 120) return; last = now; const c = getCar(), S = getSpec(), i = getInfo(); if (!c.w) return; const G = 9.81, f2 = (v, n = 2) => (+v).toFixed(n), d = c.dbg || {};
    const rows = ['FL', 'FR', 'RL', 'RR'].map((nm, k) => { const w = c.w[k]; return `${nm} ${w.hit ? f2(w.N / 1000, 1).padStart(5) : '  air'}kN  slip ${f2(w.kapR || 0).padStart(5)}  ang ${f2((w.alp || 0) * 57.3, 1).padStart(5)}  Fx ${f2((w.Fx || 0) / 1000, 1).padStart(5)} Fy ${f2((w.Fy || 0) / 1000, 1).padStart(5)}  ${f2(w.om * 9.549, 0).padStart(5)}rpm  comp ${f2((w.x || 0) * 100, 0).padStart(3)}cm  ${w.kind}`; });
    el.querySelector('#dbgtxt').textContent =
    `FPS ${i.fps.toFixed(0)}   calls ${i.calls}   tris ${(i.tris / 1000).toFixed(0)}k   particles ${i.particles}   quality ${i.quality}\nspeed ${c.kmh.toFixed(0)} km/h   rpm ${c.rpm.toFixed(0)}/${S.redline}   gear ${c.gear}   thr ${c.thr.toFixed(2)}   boost ${c.boost.toFixed(2)}   clutch ${f2(d.eng == null ? 1 : d.eng)}   Te ${f2(d.Te || 0, 0)} Tcl ${f2(d.Tcl || 0, 0)} Nm\nyaw rate ${f2(c.r)} rad/s   slip angle ${c.slip.toFixed(1)} deg   long ${f2(c.ax / G)} g   lat ${f2(c.ay / G)} g   air ${c.air}  scrape ${f2(c.scrape)}\nABS ${c.absOn}  TCS ${c.tcsOn}  ESC ${c.escOn}  spin ${c.spin}  surface ${c.kind}  wet ${f2(c.wetT)}\nmass ${S.mass.toFixed(0)} kg   drive ${S.drive}/${S.diff}   front ${(S.front * 100).toFixed(0)}%   steer ${c.steer.toFixed(2)}\n\n${rows.join('\n')}`; } };
}
export function speedLines() {
  const cv = $('fx'); if (!cv) return { draw() {} }; const g = cv.getContext('2d'); let w = 0, h = 0; const fit = () => { w = cv.width = innerWidth; h = cv.height = innerHeight; }; fit(); addEventListener('resize', fit);
  return { draw(k) { g.clearRect(0, 0, w, h); if (k < 0.02) return; const cx = w / 2, cy = h * 0.52, n = 36 + k * 40; g.lineWidth = 1.5; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r0 = (0.28 + Math.random() * 0.25) * Math.min(w, h), r1 = r0 + (40 + Math.random() * 160) * k; g.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.16 * k})`; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0 * 1.25, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1 * 1.25, cy + Math.sin(a) * r1); g.stroke(); } } };
}
