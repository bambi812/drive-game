// settings.js - everything the player can change (kept in the browser), the key bindings, and the settings screen.
const $ = id => document.getElementById(id);

export const DEFAULTS = {
  quality: 'high', drawDistance: 1, resolution: 1, autoRes: true, shadows: true, grass: true, speedLines: true, showFps: false,
  camDist: 1, camHeight: 1, fov: 0, camShake: 1,
  volume: 0.8, engineVol: 1, othersVol: 1, hornVol: 1, navVoice: true,
  arcade: true, abs: true, tcs: true, esc: true, countersteer: true, manual: false, tyreHeat: true, launchControl: true, steerSens: 1, mph: false,
  traffic: true, trafficCount: 30, showHitbox: false, damageDrive: true, showHud: true, showMinimap: true, showTeleport: true,
};
// action -> [label, default key]
export const ACTIONS = {
  throttle: ['Throttle', 'KeyW'], brake: ['Brake / reverse', 'KeyS'], left: ['Steer left', 'KeyA'], right: ['Steer right', 'KeyD'], handbrake: ['Handbrake', 'Space'],
  engine: ['Engine on / off', 'KeyI'], lights: ['Headlights', 'KeyL'], blinkLeft: ['Left indicator', 'KeyQ'], blinkRight: ['Right indicator', 'KeyE'], hazards: ['Hazard lights', 'KeyN'], leaveRace: ['Leave race', 'KeyX'], interact: ['Open garage / join race', 'Enter'], horn: ['Horn', 'KeyH'],
  parkBrake: ['Parking brake', 'KeyP'], cruise: ['Cruise control', 'KeyK'], gearbox: ['Automatic / manual gearbox', 'KeyG'], shiftUp: ['Gear up', 'KeyF'], shiftDown: ['Gear down', 'KeyZ'],
  abs: ['ABS on / off', 'Digit1'], tcs: ['Traction control (TCS)', 'Digit2'], esc: ['Stability control (ESC)', 'Digit3'], countersteer: ['Steering assist', 'Digit4'],
  onFoot: ['Get out of the car / back in', 'KeyV'],
  camera: ['Change camera', 'KeyC'], lookBack: ['Look back', 'KeyB'], reset: ['Reset onto road', 'KeyR'], map: ['Map', 'KeyM'],
};
const load = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } };
// first launch: pick graphics from the hardware (the player can change it in Settings at any time)
export function guessQuality() {
  if (matchMedia('(pointer: coarse)').matches) return 'low';
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl'), ext = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '').toLowerCase(); } catch (e) { }
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu) || cores <= 2 || mem <= 2) return 'low';
  if (/intel|uhd|iris|mali|adreno|powervr|radeon\(tm\) graphics|vega 3|vega 8/.test(gpu) || cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}
export function loadSettings() {
  const old = {}; if (localStorage.getItem('quality')) old.quality = localStorage.getItem('quality'); if (localStorage.getItem('units') === 'mph') old.mph = true; if (localStorage.getItem('assists') === 'sim') Object.assign(old, { abs: false, tcs: false, esc: false, countersteer: false });
  const stored = load('settings2'), s = { ...DEFAULTS, ...old, ...stored };
  if (!stored.quality && !old.quality) { s.quality = guessQuality(); localStorage.setItem('settings2', JSON.stringify(s)); }
  const keys = {}, saved = load('keys2');
  for (const [a, [, def]] of Object.entries(ACTIONS)) keys[a] = typeof saved[a] === 'string' ? saved[a] : def;
  migrateKeys(keys, saved);
  return { s, keys };
}
// bindings saved before an action existed: hazards used to be X (now Leave race), and a new action never steals a key you already use
export function migrateKeys(keys, saved) {
  if (saved.leaveRace === undefined && keys.hazards === 'KeyX') keys.hazards = Object.values(keys).includes('KeyN') ? '' : 'KeyN';
  for (const a of ['leaveRace', 'interact', 'hazards', 'onFoot']) if (saved[a] === undefined && Object.entries(keys).some(([b, k]) => b !== a && saved[b] === k && k === keys[a] && k)) keys[a] = '';
}
export const keyName = code => !code ? '-' : code.replace('Enter', 'Enter').replace(/^Key/, '').replace(/^Digit/, '').replace('Arrow', '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Space', 'Space');

const TABS = [
  ['Graphics', [
    ['quality', 'Quality', 'select', [['low', 'Low (smoothest)'], ['medium', 'Medium'], ['high', 'High']]], ['drawDistance', 'Draw distance', 'range', 0.6, 2.2, 0.1], ['resolution', 'Sharpness', 'range', 0.5, 1.5, 0.05],
    ['autoRes', 'Lower sharpness automatically when it lags', 'toggle'], ['shadows', 'Shadows', 'toggle'], ['grass', '3D grass', 'toggle'], ['speedLines', 'Speed lines', 'toggle'], ['showFps', 'Show FPS', 'toggle']]],
  ['Camera', [['camDist', 'Distance', 'range', 0.7, 1.8, 0.05], ['camHeight', 'Height', 'range', 0.6, 1.8, 0.05], ['fov', 'Field of view', 'range', -12, 20, 1], ['camShake', 'Shake', 'range', 0, 2, 0.1]]],
  ['Sound', [['volume', 'Master volume', 'range', 0, 1, 0.05], ['engineVol', 'Engine and tyres', 'range', 0, 1.5, 0.05], ['othersVol', 'Other cars', 'range', 0, 1.5, 0.05], ['hornVol', 'Horn', 'range', 0, 1, 0.05], ['navVoice', 'Navigation voice', 'toggle']]],
  ['Driving', [['arcade', 'Arcade handling', 'toggle'], ['abs', 'ABS', 'toggle'], ['tcs', 'Traction control (TCS)', 'toggle'], ['esc', 'Stability control (ESC)', 'toggle'], ['countersteer', 'Steering assist', 'toggle'], ['manual', 'Manual gearbox', 'toggle'], ['launchControl', 'Launch control (manual: brake + throttle)', 'toggle'], ['tyreHeat', 'Tyre temperature', 'toggle'], ['steerSens', 'Steering speed', 'range', 0.5, 1.8, 0.05], ['mph', 'Miles per hour', 'toggle']]],
  ['Game', [['traffic', 'Traffic', 'toggle'], ['trafficCount', 'Number of cars', 'range', 0, 48, 1], ['damageDrive', 'Damage affects driving', 'toggle'], ['showHitbox', 'Show collision box', 'toggle'], ['showHud', 'Speedometer and panels', 'toggle'], ['showMinimap', 'Minimap', 'toggle']]],
];
// the key help on the start screen, the Esc menu and the map, written from the current bindings
export function renderKeyHints(keys) {
  const k = a => (keys[a] ? keyName(keys[a]) : '-');
  const rows = [[k('throttle') + ' ' + k('brake'), 'gas and brake'], [k('left') + ' ' + k('right'), 'steer'], [k('handbrake'), 'handbrake'], [k('interact'), 'garage / race'], [k('onFoot'), 'get out / in'], [k('map'), 'map'], ['Esc', 'menu and settings']];
  for (const box of document.querySelectorAll('[data-hints]')) { box.textContent = ''; rows.forEach(([key, text], i) => { const b = document.createElement('b'); b.textContent = key; box.append(b, ' ' + text + (i === 2 ? '' : '   ')); if (i === 2) box.appendChild(document.createElement('br')); }); }
  for (const el of document.querySelectorAll('[data-mapkey]')) el.textContent = k('map');
}
// the key page: bindings grouped by what they are for
const KEY_GROUPS = [
  ['Driving', ['throttle', 'brake', 'left', 'right', 'handbrake', 'reset']],
  ['Camera and world', ['camera', 'lookBack', 'map', 'interact', 'onFoot', 'leaveRace']],
  ['Car', ['engine', 'lights', 'blinkLeft', 'blinkRight', 'hazards', 'horn', 'parkBrake', 'cruise']],
  ['Gearbox and assists', ['gearbox', 'shiftUp', 'shiftDown', 'abs', 'tcs', 'esc', 'countersteer']],
];
// state: {s, keys}; onChange(name) applies a setting; redraw() repaints the pause screen
export function initSettings(state, onChange, redraw) {
  let cat = 0, waiting = null;
  const save = () => { localStorage.setItem('settings2', JSON.stringify(state.s)); localStorage.setItem('keys2', JSON.stringify(state.keys)); renderKeyHints(state.keys); };
  renderKeyHints(state.keys);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, cls, run) => { const b = el('button', cls, text); b.type = 'button'; b.onmousedown = e => e.preventDefault(); b.onclick = run; return b; };
  const set = (name, value) => { state.s[name] = value; save(); onChange(name); };
  function row([name, label, type, a, b, step]) {
    const r = el('div', 'srow'); r.appendChild(el('span', '', label));
    if (type === 'toggle') r.appendChild(button(state.s[name] ? 'On' : 'Off', 'stog' + (state.s[name] ? ' on' : ''), () => { set(name, !state.s[name]); redraw(); }));
    else if (type === 'select') { const wrap = el('div', 'sseg'); for (const [v, t] of a) wrap.appendChild(button(t, state.s[name] === v ? 'on' : '', () => { set(name, v); redraw(); })); r.appendChild(wrap); }
    else { const wrap = el('div', 'sslide'), input = el('input'), val = el('b', '', String(+(+state.s[name]).toFixed(2))); input.type = 'range'; input.min = a; input.max = b; input.step = step; input.value = state.s[name]; input.oninput = () => { val.textContent = String(+(+input.value).toFixed(2)); set(name, +input.value); }; input.onchange = () => input.blur(); wrap.append(input, val); r.appendChild(wrap); }
    return r;
  }
  function renderSettings(box) {
    const wrap = el('div', 'set'), cats = el('div', 'scats'), rows = el('div');
    TABS.forEach(([title], i) => cats.appendChild(button(title, i === cat ? 'on' : '', () => { cat = i; redraw(); })));
    for (const r of TABS[cat][1]) rows.appendChild(row(r));
    rows.appendChild(button('Reset ' + TABS[cat][0].toLowerCase(), 'sreset', () => { for (const [n] of TABS[cat][1]) set(n, DEFAULTS[n]); redraw(); }));
    wrap.append(cats, rows); box.appendChild(wrap);
  }
  function renderKeys(box) {
    box.appendChild(el('div', 'snote', 'Click a key, then press the new one. Esc cancels. Arrow keys always drive too.'));
    const grid = el('div', 'kgroups');
    for (const [title, actions] of KEY_GROUPS) { const g = el('div'); g.appendChild(el('div', 'pmh', title));
      for (const action of actions) { const r = el('div', 'srow'), code = state.keys[action]; r.appendChild(el('span', '', ACTIONS[action][0])); r.appendChild(button(waiting === action ? 'Press a key' : keyName(code), 'skey' + (waiting === action ? ' wait' : code ? '' : ' none'), () => { waiting = action; redraw(); })); g.appendChild(r); }
      grid.appendChild(g); }
    box.append(grid, button('Reset all keys', 'sreset', () => { for (const [a, [, d]] of Object.entries(ACTIONS)) state.keys[a] = d; save(); redraw(); }));
  }
  // while waiting for a key, the next key press becomes the binding (a key already in use is moved)
  addEventListener('keydown', e => {
    if (!waiting) return; e.preventDefault(); e.stopImmediatePropagation();
    if (e.code !== 'Escape') { for (const a in state.keys) if (state.keys[a] === e.code) state.keys[a] = ''; state.keys[waiting] = e.code; save(); }
    waiting = null; redraw();
  }, true);
  return { renderSettings, renderKeys, save, refresh: redraw, cancel: () => { waiting = null; } };
}
