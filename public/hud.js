// hud.js - driver HUD (canvas gauge: tachometer, speed, gear, shift lights, ABS/TCS), debug / live-tuning panel (from the Esc menu), speed lines.
const $ = id => document.getElementById(id);
export function initHud() {
  const cv = $('gauge'), g = cv && cv.getContext('2d'); let mph = localStorage.getItem('units') === 'mph';
  const W = 320, H = 320, C = 160, FROM = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
  if (cv) cv.addEventListener('click', () => toggleUnits());
  function toggleUnits() { mph = !mph; localStorage.setItem('units', mph ? 'mph' : 'kmh'); }
  const setUnits = v => { mph = !!v; };
  // speedometer: a round dial with the revs as an arc, the speed in the middle, gear above it and the assists below
  let drawnAt = 0;
  const FONT = '"Segoe UI Variable Display","Segoe UI",Roboto,system-ui,sans-serif';
  const text = (t, x, y, size, color, weight = 600) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = color; g.fillText(t, x, y); };
  const arc = (r, from, to, width, color) => { if (to <= from) return; g.lineWidth = width; g.strokeStyle = color; g.beginPath(); g.arc(C, C, r, FROM + SWEEP * from, FROM + SWEEP * to); g.stroke(); };
  function draw(c, S, flags, now) {
    if (!g || now - drawnAt < 33) return; drawnAt = now; g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.lineCap = 'butt';
    const max = Math.ceil(S.redline / 1000) * 1000, n = Math.max(0, Math.min(1, c.rpm / max)), redN = S.redline / max - 0.05, flash = (c.lim || c.rpm > S.redline * 0.975) && Math.floor(now / 70) % 2 === 0;
    g.fillStyle = 'rgba(14,18,26,.8)'; g.beginPath(); g.arc(C, C, 156, 0, 6.2832); g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke();
    arc(138, 0, redN, 12, 'rgba(255,255,255,.1)'); arc(138, redN, 1, 12, 'rgba(255,90,103,.32)');
    arc(138, 0, Math.min(n, redN), 12, flash ? '#ffffff' : '#3d82f6'); arc(138, redN, n, 12, flash ? '#ffffff' : '#ff5a67');
    for (let k = 0, N = max / 1000; k <= N; k++) {
      const a = FROM + SWEEP * k / N, cos = Math.cos(a), sin = Math.sin(a);
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(C + cos * 126, C + sin * 126); g.lineTo(C + cos * 118, C + sin * 118); g.stroke();
      text(String(k), C + cos * 104, C + sin * 104 + 5, 14, k / N >= redN ? '#ff8a93' : 'rgba(238,241,247,.55)');
    }
    if (flags.boost > 0.05) arc(148, 0, Math.min(1, flags.boost), 4, '#ff8a3d');
    const gear = c.gear < 0 ? 'R' : (Math.abs(c.u) < 0.4 && c.gear === 1 && flags.thr < 0.05 ? 'N' : String(c.gear));
    text(gear, C, 108, 30, flash ? '#ff5a67' : '#f6b948', 700);
    text(String(Math.round(c.kmh * (mph ? 0.621371 : 1))), C, 188, 76, '#ffffff', 700);
    text(mph ? 'MPH' : 'KM/H', C, 210, 14, '#939cae', 700);
    const car = flags.car || {}, tick = (now % 760) < 400;
    if ((car.blink === 1 || car.hazard) && tick) text('\u25C0', 112, 104, 20, '#52d98b');
    if ((car.blink === -1 || car.hazard) && tick) text('\u25B6', 208, 104, 20, '#52d98b');
    if (car.engine === false) text('ENGINE OFF', C, 240, 15, '#ff5a67', 700);
    else if (car.park) text('PARKED', C, 240, 15, '#ff5a67', 700);
    else if (car.cruise) text('CRUISE ' + Math.round(car.cruise * (mph ? 2.237 : 3.6)), C, 240, 15, '#62b9ee', 700);
    else text((flags.manual ? 'MANUAL' : 'AUTO') + (car.lights ? '  \u00B7  LIGHTS' : ''), C, 240, 13, flags.manual ? '#f6b948' : '#939cae', 700);
    const chip = (label, x, on, hot) => text(label, x, 266, 13, !on ? 'rgba(255,255,255,.22)' : hot ? '#f6b948' : '#eef1f7', 700);
    chip('ABS', C - 38, flags.abs, c.absOn); chip('TCS', C, flags.tcs, c.tcsOn); chip('ESC', C + 38, flags.esc, c.escOn);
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
