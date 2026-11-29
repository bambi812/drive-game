// town.js - everything built on the map: shops, restaurants, malls, towers, homes, the casino strip, the port, the airfield and
// the attractions. Buildings stand along the roads of each district; a lot is only used if no road, water or other building is there.
// Geometry is merged per 400 m cell (few draw calls, hidden when off screen); repeated small things are instanced.
import * as THREE from 'three';
import { buildFamilyPark } from './familypark.js';
import { buildRiverwalk } from './riverwalk.js';
import { containerGeometry, containerFarGeometry, containerLines, BOX_H } from './containers.js';
import { BRAND, drawMark } from './brands.js';
import * as W from './world.js';
import { villaGeo } from './scenery.js';
import { houseModels } from './houses.js';
import { normalFromCanvas, glossFromCanvas, houseMaterial, weather } from './visuals.js';
import { buildYards } from './yards.js';

// shopfront atlas: [name, second line, sign colour, text colour, kind]
const SHOPS = [
  [...BRAND.noodles.slice(0, 4), 'food', BRAND.noodles[4]], ['THE CATCH', 'SEAFOOD', '#1d2f55', '#ffffff', 'food'], ['THE TAVERN', 'PUB', '#3b2416', '#ffd98a', 'food'], [...BRAND.coffee.slice(0, 4), 'cafe', BRAND.coffee[4]],
  [...BRAND.bakery.slice(0, 4), 'cafe', BRAND.bakery[4]], [...BRAND.konbini.slice(0, 4), 'mart', BRAND.konbini[4]], [...BRAND.pharmacy.slice(0, 4), 'shop', BRAND.pharmacy[4]], [...BRAND.books.slice(0, 4), 'shop', BRAND.books[4]],
  [...BRAND.zura.slice(0, 4), 'shop', BRAND.zura[4]], [...BRAND.electronics.slice(0, 4), 'shop', BRAND.electronics[4]], ['BLOOM', 'FLOWERS', '#c8517a', '#fff4f8', 'shop'], [...BRAND.burger.slice(0, 4), 'food', BRAND.burger[4]],
  ['HARBOUR BANK', 'BANK', '#e9e4d6', '#1f3a6b', 'bank'], ['GAME PARK', 'ARCADE', '#4b1f8f', '#6ef7ff', 'shop'], [...BRAND.market.slice(0, 4), 'mart', BRAND.market[4]], ['KARAOKE', 'MUSIC BOX', '#c21f6b', '#ffffff', 'shop'],
];
const FOOD = [0, 1, 2, 11], CAFES = [3, 4], RETAIL = [6, 7, 8, 9, 10, 13, 15], ANY = [...FOOD, ...CAFES, ...RETAIL, 5, 12];

const relief = (m, tex, strength, wall) => { m.normalMap = normalFromCanvas(tex.image, strength); if (wall !== undefined) { m.roughnessMap = glossFromCanvas(tex.image, wall); m.roughness = 1; } };
export function buildTown(c) {
  const { lod, scene, R, rnd, merge, paint, instances, canvasTex, boxFaces, stdV, trees: TG } = c;
  let H = 6;                                        // ground height of the lot being built
  const PI = Math.PI, pick = a => a[(rnd() * a.length) | 0], snap4 = v => Math.max(8, Math.round(v / 4) * 4);
  const B = (w, h, d, x, y, z, col) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
  const CYL = (r1, r2, h, n, x, y, z, col) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), col);

  // ---------------------------------------------------------------- textures
  const sky = (g, x, y, w, h, a, b) => { const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(x, y, w, h); };
  const glassTex = canvasTex(512, 512, (g, w, h) => {                      // office curtain wall: 8 panes x 4 floors
    g.fillStyle = '#c3ced8'; g.fillRect(0, 0, w, h);
    for (let f = 0; f < 4; f++) for (let k = 0; k < 8; k++) { const x = k * 64, y = f * 128, v = rnd() * 50 | 0;
      sky(g, x + 3, y + 8, 58, 98, `rgb(${185 + v},${205 + v * 0.8},${232 + v * 0.4})`, `rgb(${70 + v},${92 + v},${122 + v})`);
      if (rnd() < 0.3) { g.fillStyle = 'rgba(235,240,245,.55)'; g.fillRect(x + 3, y + 8, 58, 12 + rnd() * 40); }          // blinds
      if (rnd() < 0.14) { g.fillStyle = 'rgba(255,226,150,.6)'; g.fillRect(x + 8, y + 40, 48, 60); }                      // lights on
      g.fillStyle = 'rgba(30,40,55,.35)'; g.fillRect(x + 3, y + 106, 58, 18); }                                           // spandrel
    g.fillStyle = '#56636f'; for (let k = 0; k <= 8; k++) g.fillRect(k * 64 - 2, 0, 4, h);
    g.fillStyle = '#e6ebf0'; for (let f = 0; f < 4; f++) g.fillRect(0, f * 128, w, 5); }, true);
  const aptTex = canvasTex(512, 512, (g, w, h) => {                        // homes / offices over shops: 4 windows x 4 floors
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(90,80,70,${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2, 2 + rnd() * 5); }   // render grain
    for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) { const x = k * 128, y = f * 128, lit = rnd() < 0.13;
      g.fillStyle = '#7d8389'; g.fillRect(x + 22, y + 22, 84, 80); g.fillStyle = '#eef0f2'; g.fillRect(x + 25, y + 25, 78, 74);
      if (lit) sky(g, x + 29, y + 29, 70, 66, '#fff0bd', '#e9b866'); else sky(g, x + 29, y + 29, 70, 66, '#a8c6e0', '#2a4260');
      if (rnd() < 0.45) { g.fillStyle = pick(['#f2dfc4', '#dce6ee', '#e9c9c9', '#cfe0cc']); g.fillRect(x + 29, y + 29, 14 + rnd() * 30, 66); }  // curtain
      g.fillStyle = '#eef0f2'; g.fillRect(x + 62, y + 29, 4, 66); g.fillStyle = '#9aa0a6'; g.fillRect(x + 18, y + 102, 92, 6); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 20, y + 108, 90, 7);
      if (rnd() < 0.3) { g.fillStyle = '#d6d9dc'; g.fillRect(x + 4, y + 80, 20, 20); g.strokeStyle = '#8b9096'; g.lineWidth = 2; g.beginPath(); g.arc(x + 14, y + 90, 7, 0, 7); g.stroke(); } }  // AC unit
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let f = 0; f < 4; f++) g.fillRect(0, f * 128 + 122, w, 6);
    g.fillStyle = '#b9bdc2'; g.fillRect(124, 0, 5, h); }, true);
  const bays = fn => { for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) fn(k * 128, f * 128, k, f); };
  const grain = (g, col, n = 2600) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${rnd() * 0.09})`; g.fillRect(rnd() * 512, rnd() * 512, 2, 2 + rnd() * 4); } };
  const glazing = (g, x, y, w, h) => { if (rnd() < 0.12) sky(g, x, y, w, h, '#ffeab0', '#d9a456'); else sky(g, x, y, w, h, '#9dbbd4', '#1f3248'); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.6, y); g.lineTo(x, y + h * 0.55); g.fill(); };
  const brickTex = canvasTex(512, 512, (g, w, h) => {                      // red brick, tall sash windows, stone lintels
    g.fillStyle = '#c9b8a8'; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 8, row++) for (let x = -(row % 2) * 10; x < w; x += 20) { g.fillStyle = `hsl(${8 + rnd() * 14},${38 + rnd() * 22}%,${35 + rnd() * 17}%)`; g.fillRect(x + 1, y + 1, 18, 6); }
    bays((x, y) => { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + 36, y + 22, 58, 90); glazing(g, x + 37, y + 24, 54, 84);
      g.strokeStyle = '#efe9de'; g.lineWidth = 5; g.strokeRect(x + 37, y + 24, 54, 84); g.fillStyle = '#efe9de'; g.fillRect(x + 62, y + 24, 4, 84); g.fillRect(x + 37, y + 62, 54, 5);
      g.fillStyle = '#d8cfbf'; g.fillRect(x + 30, y + 12, 68, 12); g.fillRect(x + 30, y + 108, 68, 9); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 32, y + 117, 66, 5); }); }, true);
  const modernTex = canvasTex(512, 512, (g, w, h) => {                     // floor-to-ceiling glazing between white slabs, timber panels
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h); grain(g, '90,90,95', 1200);
    bays((x, y, k) => { const timber = (k + (y / 128 | 0)) % 3 === 0; g.fillStyle = '#2b3138'; g.fillRect(x, y + 16, 128, 98); glazing(g, x + 4, y + 20, timber ? 74 : 120, 90);
      g.fillStyle = '#454c55'; g.fillRect(x + 42, y + 20, 3, 90); if (!timber) g.fillRect(x + 84, y + 20, 3, 90);
      if (timber) for (let t = 80; t < 126; t += 7) { g.fillStyle = `hsl(26,45%,${34 + rnd() * 16}%)`; g.fillRect(x + t, y + 20, 6, 90); }
      if (rnd() < 0.3) { g.fillStyle = 'rgba(240,238,230,.75)'; g.fillRect(x + 4, y + 20, 38, 26 + rnd() * 50); } });
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let f = 0; f < 4; f++) g.fillRect(0, f * 128 + 114, w, 4); }, true);
  const shutterTex = canvasTex(512, 512, (g, w, h) => {                    // old plaster, shutters, flower boxes
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); grain(g, '120,90,60', 5200);
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(150,125,95,.07)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 40, 10 + rnd() * 24, 0, 0, 7); g.fill(); }
    const paintCol = ['#3f6b52', '#2f5877', '#7a4a32'];
    bays((x, y, k, f) => { const col = paintCol[(k * 7 + f * 3) % 3]; glazing(g, x + 42, y + 28, 44, 72); g.strokeStyle = '#e9e2d2'; g.lineWidth = 5; g.strokeRect(x + 42, y + 28, 44, 72); g.fillStyle = '#e9e2d2'; g.fillRect(x + 62, y + 28, 4, 72);
      for (const sx of [x + 18, x + 88]) { g.fillStyle = col; g.fillRect(sx, y + 27, 22, 75); g.fillStyle = 'rgba(0,0,0,.28)'; for (let r = 33; r < 98; r += 7) g.fillRect(sx + 3, y + r, 16, 2); }
      g.fillStyle = '#b9ae99'; g.fillRect(x + 36, y + 102, 56, 7);
      if (rnd() < 0.4) { g.fillStyle = '#8a5a3a'; g.fillRect(x + 38, y + 108, 52, 9); for (let n = 0; n < 22; n++) { g.fillStyle = pick(['#d6334a', '#f06ba0', '#3f8a44', '#3f8a44', '#f2c230']); g.beginPath(); g.arc(x + 40 + rnd() * 48, y + 104 + rnd() * 6, 2 + rnd() * 2.5, 0, 7); g.fill(); } } }); }, true);
  const ribbonTex = canvasTex(512, 512, (g, w, h) => {                     // offices: continuous windows between stone bands
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); grain(g, '80,80,85', 1800);
    for (let f = 0; f < 4; f++) { const y = f * 128; sky(g, 0, y + 40, w, 74, '#8fb0c9', '#23374d'); for (let x = 0; x < w; x += 32) { if (rnd() < 0.18) { g.fillStyle = 'rgba(232,236,240,.55)'; g.fillRect(x + 2, y + 40, 28, 14 + rnd() * 40); } g.fillStyle = '#3d4650'; g.fillRect(x, y + 40, 3, 74); }
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y + 114, w, 5); g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(0, y + 20, w, 2); } }, true);
  const stoneTex = canvasTex(512, 512, (g, w, h) => {                     // dressed stone, tall arched windows
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); grain(g, '120,105,80', 3600);
    g.strokeStyle = 'rgba(110,95,70,.28)'; g.lineWidth = 2; for (let y = 0, row = 0; y < h; y += 32, row++) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (row % 2) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
    bays((x, y) => { for (const dx of [26, 72]) { g.fillStyle = '#cfc4ae'; g.beginPath(); g.arc(x + dx + 15, y + 38, 20, Math.PI, 0); g.fill(); g.fillRect(x + dx - 5, y + 38, 40, 70);
      glazing(g, x + dx, y + 38, 30, 66); g.beginPath(); g.fillStyle = '#41586e'; g.arc(x + dx + 15, y + 39, 15, Math.PI, 0); g.fill(); g.fillStyle = '#efe7d6'; g.fillRect(x + dx + 13, y + 24, 3, 80); g.fillRect(x + dx, y + 60, 30, 3); }
      g.fillStyle = '#d9cfba'; g.fillRect(x + 14, y + 108, 100, 8); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 16, y + 116, 96, 5); }); }, true);
  const DOORS = [];                                                        // where each shopfront's door is painted (px of 512)
  const atlasTex = canvasTex(2048, 1024, g => {                           // 16 shopfronts, 512 x 256 each
    SHOPS.forEach(([jp, en, bg, fg, kind, mark], i) => {
      g.save(); g.translate((i % 4) * 512, ((i / 4) | 0) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip();
      g.fillStyle = kind === 'bank' ? '#cdc8bb' : kind === 'food' ? '#4a342a' : '#d9d6cf'; g.fillRect(0, 0, 512, 256);
      // sign board
      g.fillStyle = bg; g.fillRect(6, 6, 500, 66); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 66);
      g.fillStyle = fg; g.textBaseline = 'middle'; g.font = 'bold 40px sans-serif'; g.textAlign = 'left'; drawMark(g, mark, 46, 39, 26, bg, fg); g.fillText(jp, mark ? 84 : 22, 41, mark ? 250 : 300); g.font = 'bold 22px sans-serif'; g.textAlign = 'right'; g.fillText(en, 492, 42, 160);
      if (kind === 'mart') { for (const [y, col] of [[74, '#ee7b22'], [82, '#1c9c4e'], [90, '#d6251f']]) { g.fillStyle = col; g.fillRect(0, y, 512, 7); } }
      // windows with a lit interior
      const warm = kind === 'food' || kind === 'cafe', door = DOORS[i] = 196 + (rnd() < 0.5 ? 0 : 56);
      const pane = (x, y, w, h) => { sky(g, x, y, w, h, warm ? '#ffe3ae' : '#e8f6ff', warm ? '#b9743a' : '#8fb3cc');
        for (let s = 0; s < 3; s++) { const sy = y + h * (0.34 + s * 0.22); g.fillStyle = 'rgba(70,50,40,.55)'; g.fillRect(x + 4, sy, w - 8, 4);
          for (let px = x + 8; px < x + w - 12; px += 9 + rnd() * 9) { const ph = 8 + rnd() * 18; g.fillStyle = kind === 'bank' ? '#9fb2c4' : `hsl(${rnd() * 360},${warm ? 45 : 65}%,${38 + rnd() * 30}%)`; g.fillRect(px, sy - ph, 5 + rnd() * 6, ph); } }
        g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.45, y); g.lineTo(x, y + h * 0.7); g.fill();
        g.strokeStyle = kind === 'food' ? '#241610' : '#3c4046'; g.lineWidth = 7; g.strokeRect(x, y, w, h); g.lineWidth = 3; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke(); };
      pane(18, 104, door - 36, 128); pane(door + 118, 104, 512 - door - 136, 128);
      // door
      sky(g, door, 104, 100, 148, '#bcd6e6', '#51708a'); g.strokeStyle = '#2b2f35'; g.lineWidth = 8; g.strokeRect(door, 104, 100, 148); g.beginPath(); g.moveTo(door + 50, 104); g.lineTo(door + 50, 252); g.stroke(); g.fillStyle = '#e6e9ec'; g.fillRect(door + 38, 170, 6, 28); g.fillRect(door + 56, 170, 6, 28);
      if (kind === 'food') { g.fillStyle = i === 1 ? '#1d3b73' : '#8f1d18'; for (let s = 0; s < 4; s++) g.fillRect(door - 6 + s * 29, 104, 25, 46);
        g.fillStyle = '#f4ead2'; g.fillRect(24, 176, 46, 58); g.fillStyle = '#5a3b24'; for (let s = 0; s < 5; s++) g.fillRect(29, 183 + s * 10, 36, 3); }   // menu board
      g.fillStyle = '#6c7076'; g.fillRect(0, 246, 512, 10); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 72, 512, 6);
      g.restore(); }); }, false);
  const VWORDS = ['HOTEL', 'DINER', 'MUSIC', 'PIZZA', 'ARCADE', 'GRILL', 'COFFEE', 'SPA'];
  const vTex = canvasTex(1024, 384, g => VWORDS.forEach((word, i) => { const x = i * 128, hue = [8, 320, 36, 205, 265, 130, 0, 185][i];
    g.fillStyle = `hsl(${hue},75%,38%)`; g.fillRect(x, 0, 128, 384); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(x + 8, 8, 112, 368); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${Math.min(78, 320 / word.length)}px sans-serif`;
    [...word].forEach((ch, k) => g.fillText(ch, x + 64, 384 * (k + 0.5) / word.length)); }), false);
  const paveTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c7c9cc'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 8; x++) { const v = 178 + rnd() * 38 | 0; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 32 + 1, 30, 30); }
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.1})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, true);
  const lotTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#54565c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { const v = 60 + rnd() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v + 5},.5)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(20,20,22,.18)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 14, 4 + rnd() * 8, rnd() * 3, 0, 7); g.fill(); } }, true);
  const lawnTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5b8239'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = (i * 97) % w, y = (i * 57) % h, r = 12 + (i * 7) % 26, gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, i % 3 ? 'rgba(48,74,30,.4)' : 'rgba(150,138,74,.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 5200; i++) { g.strokeStyle = `hsl(${70 + rnd() * 42},${26 + rnd() * 24}%,${22 + rnd() * 28}%)`; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 3 - 1.5, y - 3 - rnd() * 4); g.stroke(); } }, true);

  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const flatOff = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const mats = {
    shop: std({ map: atlasTex, emissiveMap: atlasTex, emissive: 0x2a2a2a, roughness: 0.45 }), apt: std({ map: aptTex, roughness: 0.75 }), glass: std({ map: glassTex, roughness: 0.12, metalness: 0.55 }),
    brick: std({ map: brickTex, roughness: 0.85 }), modern: std({ map: modernTex, roughness: 0.45, metalness: 0.15 }), shutter: std({ map: shutterTex, roughness: 0.9 }), stone: std({ map: stoneTex, roughness: 0.85 }), ribbon: std({ map: ribbonTex, roughness: 0.35, metalness: 0.25 }),
    solid: std({ roughness: 0.8 }), vsign: std({ map: vTex, emissiveMap: vTex, emissive: 0x777777, side: THREE.DoubleSide }),
    pave: std({ map: paveTex, roughness: 0.92 }), lot: std({ map: lotTex, roughness: 0.95, ...flatOff }), drive: std({ map: lotTex, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), path: std({ map: paveTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), lawn: std({ map: lawnTex, roughness: 1, ...flatOff }), flat: std({ roughness: 0.85, ...flatOff }),
    window: new THREE.MeshStandardMaterial({ color: 0x9fd0ea, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.28 }),
    shopGlass: new THREE.MeshStandardMaterial({ color: 0xbfe2f2, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.14, depthWrite: false }),
    water: new THREE.MeshStandardMaterial({ color: 0x2f8fb5, roughness: 0.05, metalness: 0.3, ...flatOff }),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  mats.fine = mats.solid;     // small details: no shadows, and only drawn from close by
  const STORES = ['BAY CARGO', 'NORTHPIER STORAGE', 'SALT QUAY LOGISTICS', 'ANCHOR MARINE SUPPLY', 'DOCKSIDE COLD STORE', 'TIDEWAY FREIGHT'];
  STORES.forEach((name, k) => { const tex = canvasTex(1024, 116, (g, w, h) => { g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#233447'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#233447'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${h * 0.62}px sans-serif`; g.fillText(name, w / 2, h * 0.53, w - 50); }, false);
    mats['store' + k] = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x555555, roughness: 0.5 }); });
  const CAST = { fine: false, shop: false, apt: true, glass: true, brick: true, modern: true, shutter: true, stone: true, ribbon: true, solid: true, vsign: false, pave: false, lot: false, lawn: false, flat: false, drive: false, path: false, neon: false };
  for (const [name, tex, k, wall] of [['apt', aptTex, 2.6, 0.8], ['brick', brickTex, 3, 0.9], ['modern', modernTex, 2, 0.55], ['shutter', shutterTex, 2.8, 0.9], ['stone', stoneTex, 3, 0.85], ['ribbon', ribbonTex, 2, 0.5], ['glass', glassTex, 1.2]]) { relief(mats[name], tex, k, wall); if (name !== 'glass') weather(mats[name]); }
  relief(mats.pave, paveTex, 3); mats.path.normalMap = mats.pave.normalMap; relief(mats.lawn, lawnTex, 2.2); relief(mats.lot, lotTex, 2.5); mats.drive.normalMap = mats.lot.normalMap;
  const houseMat = houseMaterial();
  const quads = new Map();   // merged geometry per 400 m cell
  const add = (mat, x, z, geo) => { const c = mat === 'fine' ? 200 : 400, k = (Math.floor(x / c) * 256 + Math.floor(z / c)) * 2 + (c === 200 ? 1 : 0); let q = quads.get(k); if (!q) quads.set(k, q = {}); (q[mat] ||= []).push(geo); };

  // ---------------------------------------------------------------- placement helpers (local frame: the front of a building is +z)
  const place = (g, cx, cz, ry, lx = 0, ly = 0, lz = 0) => g.translate(lx, ly, lz).rotateY(ry).translate(cx, H, cz);
  const at = (cx, cz, ry, lx, lz) => [cx + lx * Math.cos(ry) + lz * Math.sin(ry), cz - lx * Math.sin(ry) + lz * Math.cos(ry)];
  const solidRect = (cx, cz, w, d, ry) => {                  // square to the axes: one box; turned: a row of circles
    const k = Math.abs(Math.sin(ry * 2)); if (k < 0.2) { const side = Math.abs(Math.sin(ry)) > 0.5; c.solidBox(cx, cz, (side ? d : w) / 2, (side ? w : d) / 2); return; }
    const long = Math.max(w, d), short = Math.min(w, d), along = w >= d ? 0 : PI / 2, n = Math.max(1, Math.ceil(long / (short * 0.6)));
    for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : -long / 2 + short / 2 + i * (long - short) / (n - 1), a = ry + along; c.solidAdd(cx + Math.cos(a) * o, cz - Math.sin(a) * o, short / 2); } };
  const atlasQuad = (i, w, h) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, u0 = (i % 4) / 4, v0 = 1 - (((i / 4) | 0) + 1) / 4; for (let k = 0; k < u.count; k++) u.setXY(k, u0 + u.getX(k) * 0.25, v0 + u.getY(k) * 0.25); return paint(g, '#ffffff'); };
  // a horizontal strip of a shopfront cell (0 = bottom of the cell, 1 = top)
  const atlasPart = (i, w, h, lo, hi) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, u0 = (i % 4) / 4, v0 = 1 - (((i / 4) | 0) + 1) / 4; for (let k = 0; k < u.count; k++) u.setXY(k, u0 + u.getX(k) * 0.25, v0 + (lo + u.getY(k) * (hi - lo)) * 0.25); return paint(g, '#ffffff'); };
  const vQuad = i => { const g = new THREE.PlaneGeometry(1, 3), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + u.getX(k)) / 8, u.getY(k)); return paint(g, '#ffffff'); };
  const flatRect = (mat, x0, z0, x1, z1, y, col = '#ffffff', tile = 4) => add(mat, (x0 + x1) / 2, (z0 + z1) / 2, boxFaces(x1 - x0, 0.04, z1 - z0, [2], 1 / tile, col).translate((x0 + x1) / 2, H + y, (z0 + z1) / 2));
  // a standing sign with its own texture (mall, gas station, cinema...)
  function bigSign(x, y, z, ry, w, h, main, sub, bg, fg) {
    const tex = canvasTex(1024, Math.round(1024 * h / w), (g, cw, ch) => { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, cw - 20, ch - 20); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `bold ${ch * (sub ? 0.46 : 0.62)}px sans-serif`; g.fillText(main, cw / 2, ch * (sub ? 0.37 : 0.52), cw - 50); if (sub) { g.font = `bold ${ch * 0.24}px sans-serif`; g.fillText(sub, cw / 2, ch * 0.76, cw - 50); } }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x666666, roughness: 0.5 }));
    m.position.set(x, H + y, z); m.rotation.y = ry; scene.add(m);
  }

  // ---------------------------------------------------------------- repeated small things (instanced at the end)
  const I = { sill: [], lantern: [], table: [], chair: [], umbrella: [], car: [], bench: [], vendR: [], vendB: [], balcony: [], bay: [], pole: [], busstop: [], post: [], bollard: [], tree: [], sakura: [], planter: [], bin: [], palm: [], pine: [], box: [], mailbox: [] };
  const CAR_COLS = [0xf4f4f4, 0x23262b, 0xb9bec5, 0x9d1f26, 0x1f4f96, 0xe8c33a, 0x2f7d55, 0x6a6f77, 0xdadde1, 0x111316];
  const parkCar = (x, z, ry) => { I.car.push({ x, y: H + 0.07, z, ry: ry + (rnd() - 0.5) * 0.04, c: pick(CAR_COLS) }); solidRect(x, z, 1.85, 4.3, ry); };
  const tree = (x, z, s = R(0.45, 0.6), sak = false) => { (sak ? I.sakura : I.tree).push({ x, y: H, z, ry: R(0, 6), sx: s, c: sak ? 0xffffff : new THREE.Color().setHSL(R(0.27, 0.34), 0.3, R(0.8, 1.0)).getHex() }); c.solidAdd(x, z, 0.35); };
  const prop = (list, x, z, ry = 0, r = 0.3, y = 0.05) => { list.push({ x, y: H + y, z, ry }); if (r) c.solidAdd(x, z, r); };

  // ---------------------------------------------------------------- one small shop: front on the street, 0-3 floors above
  const WALLS = ['#f1e6d3', '#e3c9a8', '#d9a98a', '#c98d6b', '#eeeeea', '#cfd8dc', '#e8d6b0', '#b7c7d6', '#d7d2c8', '#a9b8a2', '#8f9aa6'];
  const AWN = ['#c0392b', '#1f6f50', '#1d4e89', '#d98a2b', '#7b2d8b', '#2d2f36'];
  // only the faces of a box that can be seen from the street (front, top, sides)
  const face = (w, h, d, col) => boxFaces(w, h, d, [4, 2, 0, 1], 0.25, col);
  // the relief of a shop's ground floor, built once for a 10 m front and stretched to fit: frames, glass, window display, step,
  // pilasters and the ledge the sign sits on. Two door positions (as painted) times two sets of goods.
  const KIT = {};
  function frontKit(door0, set) {
    const d = 10, gh = 4.2, sh = 2.9, rec = 0.8, zf = d / 2, w = 10, solid = [], glass = [], frame = set ? '#241610' : '#2f343b';
    const put = (g, x, y, z) => solid.push(g.translate(x, y, z));
    put(face(w, gh - sh, rec, '#d9d3c6'), 0, (sh + gh) / 2, zf - rec / 2);
    put(boxFaces(w, 0.1, rec, [3], 0.25, '#6d665c'), 0, sh + 0.05, zf - rec / 2);
    put(face(w + 0.1, 0.14, rec + 0.2, '#cfc8b8'), 0, gh - 0.02, zf - rec / 2 + 0.05);
    for (const s of [-1, 1]) put(face(0.24, sh, rec, '#8d867a'), s * (w / 2 - 0.12), sh / 2, zf - rec / 2);
    const inner = w - 0.4, door = ((door0 + 50) / 512 - 0.5) * inner, dw = 100 / 512 * inner;
    for (const [a, b] of [[-w / 2 + 0.24, door - dw / 2], [door + dw / 2, w / 2 - 0.24]]) {
      const len = b - a, x = (a + b) / 2; if (len < 0.5) continue;
      put(face(len, 0.5, 0.2, '#4a4540'), x, 0.25, zf - 0.1);
      glass.push(paint(new THREE.PlaneGeometry(len, sh - 0.5), '#ffffff').translate(x, 0.5 + (sh - 0.5) / 2, zf - 0.07));
      put(face(len, 0.07, 0.1, frame), x, sh - 0.05, zf - 0.07); put(face(0.06, sh - 0.5, 0.1, frame), x, 0.5 + (sh - 0.5) / 2, zf - 0.07);
    }
    for (const s of [-1, 1]) put(face(0.09, sh, 0.12, frame), door + s * dw / 2, sh / 2, zf - 0.07);
    put(face(dw, 0.09, 0.12, frame), door, 2.5, zf - 0.07);
    for (const y of [0.12, 2.4]) put(face(0.05, 0.1, 0.85, frame), door - dw / 2 + 0.07, y, zf - 0.55);                      // the door, swung open into the shop
    put(face(0.05, 2.38, 0.07, frame), door - dw / 2 + 0.07, 1.25, zf - 0.96); put(face(0.05, 0.4, 0.05, '#e6e9ec'), door - dw / 2 + 0.11, 1.15, zf - 0.85);
    put(face(dw + 0.2, 0.1, 0.45, '#9a948a'), door, 0.05, zf + 0.15);
    return { solid: merge(solid), glass: merge(glass), at: [] };
  }
  // one shop bay, `depth` deep behind the front at local z = off: walls, sign, glazed front and a record of the room, which
  // interiors.js furnishes when the camera comes near (until then a painted picture of it stands behind the glass)
  const KIND = ['sushi', 'trattoria', 'trattoria', 'cafe', 'bakery', 'market', 'pharmacy', 'books', 'fashion', 'electronics', 'flowers', 'burger', 'bank', 'arcade', 'market', 'music'];
  const fronts = [];
  function bay(cx, cz, ry, lx, off, w, depth, type, tint) {
    const gh = 4.2, sh = 2.9, rec = 0.8, deep = depth - rec, mid = off - rec - deep / 2, put = (mat, g, x, y, z) => add(mat, cx, cz, place(g, cx, cz, ry, x, y, z));
    put('solid', B(w, gh, 0.2, 0, 0, 0, tint), lx, gh / 2, off - depth + 0.1);
    for (const s of [-1, 1]) put('solid', B(0.12, gh, deep, 0, 0, 0, tint), lx + s * (w / 2 - 0.06), gh / 2, mid);
    put('solid', B(w, 0.2, deep, 0, 0, 0, tint), lx, gh - 0.1, mid);
    put('shop', atlasPart(type, w - 0.3, gh - sh - 0.16, 0.7, 0.985), lx, (sh + gh) / 2, off + 0.02);
    const set = SHOPS[type][4] === 'food' || SHOPS[type][4] === 'cafe' ? 1 : 0, key = DOORS[type] + ':' + set, [kx, kz] = at(cx, cz, ry, lx, off - 5);
    (KIT[key] ||= frontKit(DOORS[type], set)).at.push({ x: kx, y: H, z: kz, ry, sx: w / 10, sy: 1, sz: 1 });
    const front = off - 0.1, sz = (front - (off - depth + 0.2)) / 10.54, [ix, iz] = at(cx, cz, ry, lx, front - 5.3 * sz), [fx, fz] = at(cx, cz, ry, lx, off);
    fronts.push({ x: ix, y: H + 0.06, z: iz, ry, sx: (w - 0.3) / 11.4, sz, kind: KIND[type], fx, fz, w, depth, door: ((DOORS[type] + 50) / 512 - 0.5) * 9.6 * (w / 10), gap: (100 / 512) * 9.6 * (w / 10), painted: place(atlasPart(type, w - 0.4, sh, 0, 0.69), cx, cz, ry, lx, sh / 2, off - rec + 0.02) });
  }
  // the ground floor of a shop
  function storefront(cx, cz, ry, w, type, tint) { bay(cx, cz, ry, 0, 5, w, 10, type, tint); }
  const STYLES = [
    { mat: 'apt', tints: WALLS, trim: '#e8e2d4', sills: true },
    { mat: 'brick', tints: ['#ffffff', '#f0ddd2', '#d8c4b4', '#f6e6c8'], trim: '#ded4c2', sills: true },
    { mat: 'shutter', tints: ['#f2c98a', '#e8a98a', '#f4e2b0', '#c9d8c0', '#f1ebdd', '#d8b4a0', '#bcd0da'], trim: '#efe6d4', sills: false },
    { mat: 'modern', tints: ['#ffffff', '#eceae4', '#c9ced4', '#8d939b', '#e8dcc8'], trim: '#3a4048', sills: false },
    { mat: 'stone', tints: ['#e9ddc4', '#d8cfc0', '#f1e8d8', '#d9c3a4', '#cdd0cc'], trim: '#e6dcc6', sills: false },
  ];
  const BASE = { brick: '#9c5a48', modern: '#55595f' };
  // what is built out from the upper floors of a shop house, a different choice on each building
  function dress(cx, cz, ry, w, d, gh, floors, style, tint, wallCol) {
    const put = (g, x, y, z) => add('fine', cx, cz, place(g, cx, cz, ry, x, y, z)), box = (bw, bh, bd, col, x, y, z) => put(B(bw, bh, bd, 0, 0, 0, col), x, y, z);
    const big = (bw, bh, bd, col, x, y, z) => add('solid', cx, cz, place(B(bw, bh, bd, 0, 0, 0, col), cx, cz, ry, x, y, z));
    const front = d / 2 - 0.5, span = w - 0.1, n = Math.max(1, Math.floor((span - 0.4) / 3.2)), X = k => -span / 2 + 1.6 + k * 3.2, uh = floors * 3.2, m = style.mat;
    const old = m !== 'modern';
    const bayAt = n > 1 && m !== 'modern' && rnd() < 0.28 ? (rnd() * n) | 0 : -1;
    if (bayAt >= 0) {                                                       // a column of bay windows standing out
      add(m, cx, cz, place(boxFaces(2.5, uh - 0.7, 0.7, [4, 0, 1], 1 / 12.8, tint), cx, cz, ry, X(bayAt), gh + 0.4 + (uh - 0.7) / 2, front + 0.35));
      big(2.8, 0.22, 0.95, style.trim, X(bayAt), gh + 0.35, front + 0.4); big(2.8, 0.28, 0.95, style.trim, X(bayAt), gh + uh - 0.2, front + 0.4);
    }
    const feat = pick(old ? ['lintel', 'flowers', 'juliet', 'awnings', 'pilasters', 'lintel', 'juliet'] : m === 'brick' && rnd() < 0.35 ? ['stairs'] : ['fins', 'frame', 'boards', 'none']);
    const cloth = pick(AWN), flower = pick(['#d6334a', '#f06ba0', '#f2c230', '#ffffff']);
    for (let fl = 0; fl < floors; fl++) for (let k = 0; k < n; k++) {
      if (k === bayAt) continue; const x = X(k), y = gh + fl * 3.2;
      if (feat === 'lintel') { box(m === 'apt' ? 2.4 : 1.7, 0.2, 0.2, style.trim, x, y + 2.8, front + 0.07); box(0.22, 0.34, 0.24, style.trim, x, y + 2.85, front + 0.08); }
      else if (feat === 'flowers') { if (rnd() < 0.75) { box(1.5, 0.22, 0.32, '#7a5236', x, y + 0.5, front + 0.18); for (let i = -2; i <= 2; i++) put(paint(new THREE.OctahedronGeometry(0.17, 0), i % 2 ? '#4c9440' : flower), x + i * 0.3, y + 0.72, front + 0.2); } }
      else if (feat === 'juliet') { box(1.9, 0.07, 0.07, '#23262b', x, y + 1.45, front + 0.28); box(1.9, 0.1, 0.32, '#b9b3a8', x, y + 0.45, front + 0.16); for (let i = -4; i <= 4; i++) box(0.04, 0.95, 0.04, '#23262b', x + i * 0.22, y + 0.97, front + 0.28); }
      else if (feat === 'awnings') { if (rnd() < 0.8) put(B(1.9, 0.07, 0.75, 0, 0, 0, cloth).rotateX(0.5), x, y + 2.75, front + 0.3); }
    }
    if (feat === 'pilasters') for (let k = 0; k <= n; k++) { const x = Math.min(span / 2 - 0.15, X(k) - 1.6 + (k ? 0 : 0.15)); big(0.3, uh, 0.18, style.trim, x, gh + uh / 2, front + 0.06); big(0.46, 0.25, 0.28, style.trim, x, gh + uh - 0.1, front + 0.1); }
    if (feat === 'fins') { const col = pick(['#a8713f', '#3a4048', '#e9e9e4', '#8f3f34']); for (let k = 0; k <= n; k++) big(0.14, uh + 0.5, 0.75, col, Math.min(span / 2 - 0.1, X(k) - 1.6 + (k ? 0 : 0.1)), gh + uh / 2 + 0.2, front + 0.35); }
    if (feat === 'frame') { const col = pick(['#f4f4f0', '#26292e', '#c9803f']); for (const e of [-1, 1]) big(0.35, uh + 0.3, 0.7, col, e * (span / 2 - 0.18), gh + uh / 2, front + 0.3); big(span, 0.35, 0.7, col, 0, gh + uh + 0.02, front + 0.3); big(span, 0.3, 0.7, col, 0, gh + 0.1, front + 0.3); }
    if (feat === 'boards') for (let y = gh + 0.4; y < gh + uh; y += 0.55) box(1.1, 0.14, 0.16, '#8a5a38', span / 2 - 0.7, y, front + 0.08);
    if (feat === 'stairs' && floors > 1) { const x = n > 1 ? X(n - 1) - 0.8 : 0;                    // an iron fire escape
      for (let fl = 0; fl < floors; fl++) { const y = gh + fl * 3.2 + 0.35; box(3.2, 0.08, 0.95, '#2b2e33', x, y, front + 0.48); box(3.2, 0.06, 0.06, '#2b2e33', x, y + 1, front + 0.92); for (let i = -3; i <= 3; i++) box(0.04, 1, 0.04, '#2b2e33', x + i * 0.52, y + 0.5, front + 0.92); if (fl) put(B(0.7, 0.07, 3.9, 0, 0, 0, '#34383f').rotateX(-0.95).rotateY(Math.PI / 2), x, y - 1.6, front + 0.5); } }
    if (m !== 'modern' && rnd() < 0.3) for (let k = 0; k < 1 + (rnd() * 3 | 0); k++) { const x = X((rnd() * n) | 0) + 1.25, y = gh + ((rnd() * floors) | 0) * 3.2 + 0.7; box(0.6, 0.45, 0.28, '#d6d9dc', Math.min(x, span / 2 - 0.4), y, front + 0.16); }
  }
  // the top of a flat-roofed front: a gable, steps or a curved crest standing above the parapet
  function crest(cx, cz, ry, w, d, top, wall, trim) {
    const put = (g, x, y, z) => add('solid', cx, cz, place(g, cx, cz, ry, x, y, z)), box = (bw, bh, bd, col, x, y) => put(B(bw, bh, bd, 0, 0, 0, col), x, y, d / 2 - 0.55);
    const kind = pick(['step', 'curve', 'point', 'attic']), y = top + 0.5, W0 = Math.min(w - 1, 6);
    if (kind === 'step') for (let k = 0; k < 3; k++) { box(W0 - k * 1.7, 0.6, 0.35, wall, 0, y + 0.3 + k * 0.6); box(W0 - k * 1.7 + 0.2, 0.1, 0.45, trim, 0, y + 0.62 + k * 0.6); }
    else if (kind === 'curve') { put(paint(new THREE.CylinderGeometry(W0 / 3, W0 / 3, 0.35, 18, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), wall), 0, y, d / 2 - 0.55); box(W0, 0.5, 0.35, wall, 0, y + 0.05); box(W0 + 0.2, 0.1, 0.45, trim, 0, y + 0.33); put(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.44, 14).rotateX(Math.PI / 2), trim), 0, y + W0 / 6 + 0.2, d / 2 - 0.55); }
    else if (kind === 'point') { for (const e of [-1, 1]) put(B(W0 / 1.8, 0.2, 0.45, 0, 0, 0, trim).rotateZ(-e * 0.5), e * W0 / 4.2, y + W0 / 7 + 0.1, d / 2 - 0.55); box(W0 * 0.62, W0 / 6, 0.3, wall, 0, y + W0 / 12); box(W0 * 0.28, W0 / 12, 0.3, wall, 0, y + W0 / 6 + W0 / 24); }
    else { box(W0, 1.3, 0.35, wall, 0, y + 0.65); box(W0 + 0.35, 0.16, 0.55, trim, 0, y + 1.38); for (let x = -W0 / 2 + 0.8; x < W0 / 2 - 0.4; x += 1.4) put(B(0.7, 0.6, 0.05, 0, 0, 0, '#31465a'), x, y + 0.65, d / 2 - 0.36); }
  }
  // a mansard: a steep slate storey with dormer windows
  function mansard(cx, cz, ry, w, d, top, trim) {
    const put = (g, x, y, z) => add('solid', cx, cz, place(g, cx, cz, ry, x, y, z)), slate = pick(['#3d4450', '#4a4540', '#2f4a45', '#5a3c38']), h = 2.1, front = d / 2 - 0.5, back = -d / 2 + 0.25;
    const mid = (front + back) / 2, half = (front - back) / 2;
    for (const e of [-1, 1]) put(B(w - 0.1, 0.18, 2.3, 0, 0, 0, slate).rotateX(e * 1.2), 0, top + h / 2, mid + e * (half - 0.42));
    put(B(w - 0.1, h, 2 * half - 1.7, 0, 0, 0, slate), 0, top + h / 2, mid); put(B(w, 0.16, 2 * half - 0.8, 0, 0, 0, trim), 0, top + h + 0.05, mid);
    for (let x = -w / 2 + 1.7; x < w / 2 - 0.9; x += 2.6) for (const [g, y, z] of [[B(1.2, 1.35, 0.9, 0, 0, 0, trim), 0.85, front - 0.4], [B(0.8, 0.95, 0.05, 0, 0, 0, '#31465a'), 0.82, front + 0.07], [B(1.45, 0.14, 1.1, 0, 0, 0, slate), 1.6, front - 0.4]]) add('fine', cx, cz, place(g, cx, cz, ry, x, top + y, z));
  }
  // what stands on a flat roof: a parapet round a gravel deck, then plant, tanks, panels or a terrace
  function flatRoof(cx, cz, ry, w, d, top, wall, trim) {
    const put = (g, x, y, z) => add('solid', cx, cz, place(g, cx, cz, ry, x, y, z)), box = (bw, bh, bd, col, x, y, z) => put(B(bw, bh, bd, 0, 0, 0, col), x, y, z);
    box(w - 0.3, 0.12, d - 0.3, pick(['#77746c', '#5f6266', '#8a8478', '#6d5f55']), 0, top + 0.06, 0);
    const ph = R(0.45, 1.05);
    for (const [bw, bd, x, z] of [[w, 0.25, 0, d / 2 - 0.12], [w, 0.25, 0, -d / 2 + 0.12], [0.25, d - 0.5, w / 2 - 0.12, 0], [0.25, d - 0.5, -w / 2 + 0.12, 0]]) { box(bw, ph, bd, wall, x, top + ph / 2, z); box(bw + 0.14, 0.12, bd + 0.14, trim, x, top + ph + 0.06, z); }
    const small = (g, x, y, z) => add('fine', cx, cz, place(g, cx, cz, ry, x, y, z)), bit = (bw, bh, bd, col, x, y, z) => small(B(bw, bh, bd, 0, 0, 0, col), x, y, z);
    const spots = [[-w / 4, -d / 4], [w / 4, -d / 4], [-w / 4, d / 5], [w / 4, d / 5]];
    for (let n = 0, count = 1 + ((rnd() * 3) | 0); n < count; n++) {
      const [x, z] = spots.splice((rnd() * spots.length) | 0, 1)[0], what = (rnd() * 6) | 0;
      if (what === 0) { for (let k = 0; k < 2; k++) { bit(1.1, 0.7, 0.8, '#c3c8cd', x + k * 1.25 - 0.6, top + 0.55, z); small(CYL(0.28, 0.28, 0.06, 10, 0, 0, 0, '#3d4248'), x + k * 1.25 - 0.6, top + 0.94, z); } }
      else if (what === 1) { bit(2.2, 2.2, 2.4, wall, x, top + 1.1, z); bit(2.4, 0.18, 2.6, trim, x, top + 2.28, z); bit(0.8, 1.7, 0.06, '#4a4038', x, top + 0.95, z + 1.22); }
      else if (what === 2) { for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) bit(0.1, 1, 0.1, '#4a4d52', x + dx, top + 0.5, z + dz); small(CYL(0.85, 0.85, 1.4, 12, 0, 0, 0, pick(['#d7dade', '#8a6a4a', '#b9c2c8'])), x, top + 1.7, z); small(CYL(0.05, 0.92, 0.35, 12, 0, 0, 0, '#6b6f76'), x, top + 2.57, z); }
      else if (what === 3) { for (let k = 0; k < 2; k++) { small(B(2.6, 0.08, 1.1, 0, 0, 0, '#1f3556').rotateX(0.42), x, top + 0.55, z + k * 1.35 - 0.7); bit(2.4, 0.4, 0.08, '#8a9199', x, top + 0.3, z + k * 1.35 - 1.05); } }
      else if (what === 4) { for (const dx of [-1.1, 1.1]) for (const dz of [-0.9, 0.9]) bit(0.1, 2.1, 0.1, '#7a5636', x + dx, top + 1.05, z + dz); for (let k = -4; k <= 4; k++) bit(0.1, 0.09, 2.1, '#8a6642', x + k * 0.27, top + 2.14, z); bit(1, 0.55, 0.4, '#8a5a3a', x, top + 0.38, z - 0.9); bit(1.1, 0.35, 0.55, '#3f8a44', x, top + 0.8, z - 0.9); }
      else { bit(0.7, 0.9, 0.7, wall, x, top + 0.55, z); bit(0.9, 0.14, 0.9, trim, x, top + 1.07, z); small(CYL(0.04, 0.04, 2.2, 6, 0, 0, 0, '#55595f'), x + 0.9, top + 1.2, z); bit(0.8, 0.04, 0.04, '#55595f', x + 0.9, top + 2.1, z); }
    }
  }
  function tileRoof(cx, cz, ry, w, d, base, roof) {
    const add1 = g => add('solid', cx, cz, g);
    for (const s of [-1, 1]) add1(place(B(w + 0.3, 0.22, d / 2 + 0.9, 0, 0, 0, roof).rotateX(s * 0.38), cx, cz, ry, 0, base + 1.05, s * (d / 4 + 0.1)));
    add1(place(B(w + 0.4, 0.28, 0.5, 0, 0, 0, '#23272e'), cx, cz, ry, 0, base + 2.05, 0));
    for (const e of [-1, 1]) { const g = new THREE.BufferGeometry(), x = e * (w / 2 - 0.05), tri = e > 0 ? [[x, 0, d / 2], [x, 0, -d / 2], [x, 1.95, 0]] : [[x, 0, -d / 2], [x, 0, d / 2], [x, 1.95, 0]];      // gable ends
      g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); g.computeVertexNormals(); add1(place(paint(g, '#d9d0c0'), cx, cz, ry, 0, base, 0)); }
    if (rnd() < 0.6) { add1(place(B(0.6, 1.4, 0.6, 0, 0, 0, '#9a5a46'), cx, cz, ry, R(-w / 3, w / 3), base + 1.9, -d / 5)); }
  }
  function shop(cx, cz, ry, w, type, floors) {
    const d = 10, kind = SHOPS[type][4], gh = 4.2, uh = floors * 3.2, top = gh + uh, add1 = (mat, g) => add(mat, cx, cz, g);
    const style = pick(STYLES), tint = pick(style.tints), base = BASE[style.mat] || tint, roofCol = pick(['#3d4350', '#8f4636', '#a8583a', '#2f4a45']);
    storefront(cx, cz, ry, w, type, base);
    { const back = -d / 2 - 0.02, put = (bw, bh, bd, col, x, y, z = back) => add1('fine', place(B(bw, bh, bd, 0, 0, 0, col), cx, cz, ry, x, y, z)), dx = (rnd() < 0.5 ? -1 : 1) * w * 0.27;
      put(1.15, 2.35, 0.06, '#e6e0d4', dx, 1.18); put(0.95, 2.2, 0.1, pick(['#4a5560', '#6b4a34', '#3f5a48', '#7a3a32']), dx, 1.12); put(1.5, 0.1, 0.6, '#5a5f66', dx, 2.55, back - 0.28);
      for (const x of [-dx, -dx * 0.15]) { put(1.3, 1.1, 0.05, '#e6e0d4', x, 2.1); put(1.1, 0.92, 0.09, '#31465a', x, 2.1); put(0.06, 0.92, 0.12, '#e6e0d4', x, 2.1); put(1.45, 0.1, 0.16, '#b9b3a8', x, 1.52); }
      put(0.12, 4.1, 0.12, '#6a6f76', w / 2 - 0.35, 2.05, back - 0.04); put(0.55, 0.8, 0.16, '#b9bec4', -w / 2 + 0.8, 1.3, back - 0.04);
      for (const e of [-1, 1]) { const x = e * (w / 2 + 0.01);                // and windows in the side walls, seen at the end of a row
        for (const z of [-2.4, 1.6]) { put(0.05, 1.35, 1.3, '#e6e0d4', x, 2.05, z); put(0.09, 1.17, 1.12, '#31465a', x, 2.05, z); put(0.12, 1.17, 0.06, '#e6e0d4', x, 2.05, z); put(0.16, 0.1, 1.45, '#b9b3a8', x, 1.34, z); }
        put(0.08, 0.28, d - 0.2, '#6a625a', x, 0.14, 0); put(0.14, 0.16, d - 0.2, '#d6d0c4', x, 3.35, 0); } }
    const old = style.mat === 'brick' || style.mat === 'shutter' || style.mat === 'stone';
    if (floors) {
      dress(cx, cz, ry, w, d, gh, floors, style, tint, base);
      add1(style.mat, place(boxFaces(w - 0.1, uh, d - 0.5, [0, 1, 4, 5], 1 / 12.8, tint), cx, cz, ry, 0, gh + uh / 2, -0.25));
      add1('solid', place(B(w + 0.1, 0.22, d - 0.1, 0, 0, 0, style.trim), cx, cz, ry, 0, gh + 0.08, -0.2));                    // string course over the shop
      for (let f = 0; f < floors; f++) { const y = gh + f * 3.2;
        if (style.mat === 'modern') { if (f) { add1('solid', place(B(w - 0.2, 0.18, 1, 0, 0, 0, '#e4e4e0'), cx, cz, ry, 0, y, d / 2 - 0.05)); add1('window', place(B(w - 0.4, 0.95, 0.05, 0, 0, 0, '#ffffff'), cx, cz, ry, 0, y + 0.56, d / 2 + 0.4)); add1('solid', place(B(w - 0.35, 0.08, 0.1, 0, 0, 0, '#2b3036'), cx, cz, ry, 0, y + 1.06, d / 2 + 0.4)); } continue; }
        if (style.sills) for (let x = -(w - 0.1) / 2 + 1.6; x + 1.2 < (w - 0.1) / 2; x += 3.2) { const [wx, wz] = at(cx, cz, ry, x, d / 2 - 0.44); I.sill.push({ x: wx, y: H + y, z: wz, ry }); }
        if (rnd() < (old ? 0.16 : 0.3)) { const [x, z] = at(cx, cz, ry, R(-w / 5, w / 5), d / 2 - 0.5); I.balcony.push({ x, y: H + y + 0.1, z, ry }); } }
      for (const e of [-1, 1]) add1('solid', place(B(0.14, uh, 0.14, 0, 0, 0, old ? '#5a5148' : style.trim), cx, cz, ry, e * (w / 2 - 0.12), gh + uh / 2, d / 2 - 0.46));      // downpipes and edge trim
      if (old && floors <= 2 && rnd() < 0.55) { add1('solid', place(B(w + 0.1, 0.3, d - 0.1, 0, 0, 0, style.trim), cx, cz, ry, 0, top + 0.1, -0.2)); tileRoof(cx, cz, ry, w, d - 0.3, top, roofCol); }
      else if (style.mat !== 'modern' && rnd() < 0.2) { add1('solid', place(B(w + 0.3, 0.3, d + 0.05, 0, 0, 0, style.trim), cx, cz, ry, 0, top - 0.05, -0.15)); mansard(cx, cz, ry, w - 0.05, d, top + 0.08, style.trim); }
      else { if (old) add1('solid', place(B(w + 0.35, 0.34, d + 0.05, 0, 0, 0, style.trim), cx, cz, ry, 0, top - 0.05, -0.15));                                  // cornice
        flatRoof(cx, cz, ry, w - 0.05, d - 0.4, top + 0.1, BASE[style.mat] || tint, style.trim);
        if (style.mat !== 'modern' && rnd() < 0.45) crest(cx, cz, ry, w, d, top + 0.1, BASE[style.mat] || tint, style.trim); }
      if (rnd() < 0.4) add1('vsign', place(vQuad((rnd() * 8) | 0).rotateY(PI / 2), cx, cz, ry, w / 2 - 0.5, gh + 1.7, d / 2 + 0.35));
    } else if (rnd() < 0.6) tileRoof(cx, cz, ry, w, d, gh, roofCol);
    else flatRoof(cx, cz, ry, w, d - 0.3, gh, base, style.trim);
    if (kind !== 'bank' && kind !== 'mart') add1('solid', place(B(w - 0.7, 0.09, 1.5, 0, 0, 0, kind === 'food' ? '#2a2018' : pick(AWN)).rotateX(0.3), cx, cz, ry, 0, 2.88, d / 2 + 0.7));
    if (kind === 'food') for (const lx of [-w / 2 + 0.8, -w / 2 + 1.7, w / 2 - 1.7, w / 2 - 0.8]) { const [x, z] = at(cx, cz, ry, lx, d / 2 + 1.15); I.lantern.push({ x, y: H + 2.3, z, ry }); }
    if (kind === 'cafe') for (const lx of [-w / 4, w / 4]) { const [x, z] = at(cx, cz, ry, lx, d / 2 + 2.1); prop(I.table, x, z, ry, 0.4); I.umbrella.push({ x, y: H + 0.05, z, ry: R(0, 6), c: pick([0xd8433b, 0xf2efe6, 0x2f7d6b, 0xe9a32f]) });
      for (const s of [-1, 1]) { const [px, pz] = at(x, z, ry, s * 0.75, 0); I.chair.push({ x: px, y: H + 0.05, z: pz, ry: ry + s * PI / 2 }); } }
    solidRect(cx, cz, w, d, ry);
  }
  // a row of shops along one side of a rectangle, facing outwards ('n' = the -z side, 's' = +z, 'w' = -x, 'e' = +x)
  function edge(x0, z0, x1, z1, side, types, minF = 0, maxF = 3) {
    const ry = { n: PI, s: 0, w: -PI / 2, e: PI / 2 }[side], horizontal = side === 'n' || side === 's';
    let p = horizontal ? x0 : z0 + 11; const end = horizontal ? x1 : z1 - 11; let last = -1;
    while (p < end - 7) {
      let w = Math.round(R(8, 12.5) * 2) / 2; if (end - p - w < 8) w = Math.min(14, end - p);
      let type = pick(types); if (type === last) type = pick(types); last = type;
      const back = SHOPS[type][4] === 'cafe' ? 8 : 5;                       // cafes are set back to leave room for their terrace
      const cx = horizontal ? p + w / 2 : side === 'w' ? x0 + back : x1 - back, cz = horizontal ? (side === 'n' ? z0 + back : z1 - back) : p + w / 2;
      shop(cx, cz, ry, w - 0.2, type, minF + ((rnd() * (maxF - minF + 1)) | 0));
      p += w;
      if (rnd() < 0.16 && p < end - 12) {                                   // an alley with vending machines
        const mx = horizontal ? p + 1.2 : side === 'w' ? x0 + 1.5 : x1 - 1.5, mz = horizontal ? (side === 'n' ? z0 + 1.5 : z1 - 1.5) : p + 1.2, [ax, az] = at(mx, mz, ry, -0.55, 0), [bx, bz] = at(mx, mz, ry, 0.55, 0);
        prop(I.vendR, ax, az, ry, 0.55); prop(I.vendB, bx, bz, ry, 0.55); p += 2.6; }
    }
  }

  // ---------------------------------------------------------------- towers: shop base, tiers, balconies on homes, rooftop gear
  const lots = [];
  const GLASS = ['#8fb9d8', '#7aa6c4', '#93c9cf', '#8497ad', '#6f8aa6', '#a7c3d6'];
  function tower(cx, cz, w, d, floors, kind) {
    const tint = pick(kind === 'glass' ? GLASS : WALLS), pod = 4.6, add1 = (mat, g) => add(mat, cx, cz, g); c.solidBox(cx, cz, w / 2 + 1, d / 2 + 1);
    const W2 = w + 1.9, D2 = d + 1.9, dep = Math.min(7, D2 / 2 - 0.3), sides = D2 - 2 * dep >= 7 && W2 - 2 * dep >= 4, STONE = pick(['#cfcac0', '#b9a48c', '#8f9298', '#e6e2da', '#9c6a56', '#5f646c', '#d8c8a8']);
    add1('solid', B(sides ? W2 - 2 * dep : W2, pod, D2 - 2 * dep, cx, H + pod / 2, cz, STONE)); add1('solid', B(W2, pod - 4.2, D2, cx, H + (pod + 4.2) / 2, cz, STONE));
    for (const [ry, old, len, off] of [[0, w + 2, W2, D2 / 2], [PI, w + 2, W2, D2 / 2], [PI / 2, d + 2, sides ? D2 - 2 * dep : 0, W2 / 2], [-PI / 2, d + 2, sides ? D2 - 2 * dep : 0, W2 / 2]]) {
      const types = Array.from({ length: Math.max(1, Math.round(old / 10)) }, () => pick(ANY)), n = Math.max(1, Math.round(len / 10));
      const street = len && W.anyRoadDist(cx + Math.sin(ry) * (off + 8), cz + Math.cos(ry) * (off + 8), 30) < 15;      // shops open onto streets only
      if (street) for (let i = 0; i < n; i++) bay(cx, cz, ry, -len / 2 + (i + 0.5) * len / n, off, len / n, dep, types[i % types.length], STONE);
      else {
        if (len) add1('solid', place(B(len, 4.2, 0.3, 0, 0, 0, STONE), cx, cz, ry, 0, 2.1, off - 0.2));              // a plain wall where a shop would have faced a garden
        const span = len ? len - 2 : D2 - 3, lobby = pick(['glass', 'columns', 'windows']);
        if (lobby === 'glass') add1('glass', place(boxFaces(span, 2.6, 0.1, [4], 1 / 16, '#bcd6e8'), cx, cz, ry, 0, 2.1, off + 0.01));
        else if (lobby === 'columns') { add1('glass', place(boxFaces(span, 3.2, 0.1, [4], 1 / 16, '#8fb0c8'), cx, cz, ry, 0, 1.8, off + 0.01)); for (let x = -span / 2; x <= span / 2 + 0.1; x += span / Math.max(2, Math.round(span / 3.5))) add1('solid', place(B(0.5, 4.2, 0.5, 0, 0, 0, '#e6e2da'), cx, cz, ry, x, 2.1, off + 0.25)); }
        else for (let x = -span / 2 + 1; x <= span / 2 - 0.9; x += 2.6) { add1('fine', place(B(1.6, 2.1, 0.06, 0, 0, 0, '#2f4458'), cx, cz, ry, x, 2, off + 0.02)); add1('fine', place(B(1.85, 0.14, 0.2, 0, 0, 0, '#ece8df'), cx, cz, ry, x, 0.9, off + 0.08)); }
        const mark = pick(['#2b3036', '#8f2f28', '#1f4a5c', '#d8d2c4']);                // the way in, under its own canopy
        add1('solid', place(B(2.4, 2.9, 0.12, 0, 0, 0, '#26333f'), cx, cz, ry, 0, 1.45, off + 0.04)); add1('solid', place(B(0.1, 2.9, 0.16, 0, 0, 0, '#c9ccd2'), cx, cz, ry, 0, 1.45, off + 0.07));
        add1('solid', place(B(4, 0.22, 1.7, 0, 0, 0, mark), cx, cz, ry, 0, 3.15, off + 0.8));
      }
    }
    add1('solid', B(w + 3, 0.5, d + 3, cx, H + pod + 0.25, cz, '#80858e'));
    const skin = kind === 'glass' ? pick(['glass', 'glass', 'ribbon', 'ribbon']) : pick(['apt', 'brick', 'modern', 'modern', 'shutter', 'stone']);
    const hue = skin === 'brick' ? pick(['#ffffff', '#ecd8cc', '#d8c0ae']) : skin === 'stone' ? pick(['#e9ddc4', '#d8cfc0', '#f1e8d8', '#d9c3a4']) : skin === 'ribbon' ? pick(['#e8e2d6', '#d8d4cc', '#c9b8a0', '#f2f2ee', '#b8c0c8', '#c89a84']) : skin === 'modern' ? pick(['#ffffff', '#e8e4da', '#b9c0c8', '#d8c8ac']) : tint;
    const trim = skin === 'glass' ? pick(['#4f5a66', '#c9d2da', '#2b3036', '#8a7a5c']) : skin === 'brick' || skin === 'stone' ? pick(['#d8cfbf', '#efe7d6', '#b8a890']) : pick(['#8a8f96', '#e4e4e0', '#4a4f56']), yb0 = pod + 0.5, tall = floors * 4;
    let yb = yb0, tw = w, td = d;
    const balconies = (bx, bz, bw, bd, y0, f) => { if (skin !== 'apt' && skin !== 'modern') return; for (let level = 0; level < f; level++) for (const s of [-1, 1]) for (let x = -bw / 2 + 2; x <= bw / 2 - 2; x += skin === 'apt' ? 4 : 8) I.balcony.push({ x: bx + x, y: H + y0 + level * 4 + 0.5, z: bz + s * bd / 2, ry: s > 0 ? 0 : PI }); };
    const relief = pick(skin === 'glass' ? ['piers', 'bands', 'corners', 'blades', 'none'] : skin === 'ribbon' ? ['bands', 'bands', 'corners', 'blades'] : ['piers', 'bands', 'corners', 'belts', 'belts']);
    const accent = pick(['#e4e8ec', '#2b3036', '#a8713f', '#c9b48a', '#8f4636', '#2f6470']);
    const stand = (bx, bz, bw, bd, y0, h) => {
      const mid = H + y0 + h / 2;
      if (relief === 'piers') { for (let x = -bw / 2 + 4; x < bw / 2 - 1; x += skin === 'glass' ? 4 : 8) for (const e of [-1, 1]) add1('solid', B(0.34, h, 0.4, bx + x, mid, bz + e * (bd / 2 + 0.16), trim)); for (let z = -bd / 2 + 4; z < bd / 2 - 1; z += skin === 'glass' ? 4 : 8) for (const e of [-1, 1]) add1('solid', B(0.4, h, 0.34, bx + e * (bw / 2 + 0.16), mid, bz + z, trim)); }
      else if (relief === 'bands') for (let y = 4; y < h - 1; y += 4) add1('solid', B(bw + 0.7, 0.2, bd + 0.7, bx, H + y0 + y, bz, trim));
      else if (relief === 'belts') for (let y = 12; y < h - 3; y += 12) { add1('solid', B(bw + 0.8, 0.55, bd + 0.8, bx, H + y0 + y, bz, trim)); add1('solid', B(bw + 0.35, 0.3, bd + 0.35, bx, H + y0 + y - 0.5, bz, accent)); }
      else if (relief === 'corners') for (const i of [-1, 1]) for (const j of [-1, 1]) add1('solid', B(1.5, h, 1.5, bx + i * (bw / 2 - 0.45), mid, bz + j * (bd / 2 - 0.45), skin === 'glass' ? trim : accent));
      else if (relief === 'blades') { for (const e of [-1, 1]) { add1('solid', B(1.1, h + 2.5, 0.9, bx + e * bw * 0.22, mid + 1.2, bz + e * (bd / 2 + 0.35), accent)); } }
    };
    const block = (bx, bz, bw, bd, y0, h) => {
      stand(bx, bz, bw, bd, y0, h);
      add1(skin, boxFaces(bw, h, bd, [0, 1, 4, 5], 1 / 16, hue).translate(bx, H + y0 + h / 2, bz));
      if (skin === 'glass') for (let i = 0; i <= 1; i++) for (let j = 0; j <= 1; j++) add1('solid', B(0.5, h, 0.5, bx + (i - 0.5) * bw, H + y0 + h / 2, bz + (j - 0.5) * bd, '#c9d2da'));
      add1('solid', B(bw + 0.9, 0.8, bd + 0.9, bx, H + y0 + h + 0.4, bz, trim));
    };
    const shape = floors > 8 ? pick(kind === 'glass' ? ['setback', 'shaft', 'slab', 'round', 'twin', 'fins'] : ['setback', 'shaft', 'slab', 'twin']) : pick(['shaft', 'slab', 'shaft']);
    if (shape === 'setback') {
      for (const [fr, sc] of floors > 16 ? [[0.55, 1], [0.27, 0.76], [0.18, 0.5]] : [[0.7, 1], [0.3, 0.72]]) {
        const f = Math.max(2, Math.round(floors * fr)), h = f * 4; tw = snap4(w * sc); td = snap4(d * sc); block(cx, cz, tw, td, yb, h); balconies(cx, cz, tw, td, yb, f); yb += h + 0.8; }
    } else if (shape === 'round') {
      const r = Math.min(w, d) / 2, n = Math.round(2 * PI * r / 16), g = new THREE.CylinderGeometry(r, r, tall, 28, 1, true), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, n), uv.getY(i) * tall / 16);
      add1(skin, paint(g, hue).translate(cx, H + yb + tall / 2, cz));
      const every = pick([1, 2, 4]); for (let f = 0; f <= floors; f += every) add1('solid', CYL(r + 0.25, r + 0.25, every === 1 ? 0.18 : 0.35, 28, cx, H + yb + f * 4, cz, trim));
      if (rnd() < 0.5) for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * PI; add1('solid', B(0.4, tall, 0.4, cx + Math.cos(a) * (r + 0.2), H + yb + tall / 2, cz + Math.sin(a) * (r + 0.2), '#e4e8ec')); }
      yb += tall; add1('solid', CYL(r + 0.4, r + 0.4, 1, 28, cx, H + yb + 0.5, cz, trim)); add1('solid', CYL(r * 0.55, r * 0.7, 3.2, 24, cx, H + yb + 2.6, cz, '#c9d2da')); yb += 4.2; tw = td = r;
    } else if (shape === 'twin') {
      const bw = snap4(w * 0.45), tallA = tall, tallB = Math.round(floors * R(0.62, 0.85)) * 4;
      block(cx - w / 2 + bw / 2, cz, bw, d, yb, tallA); block(cx + w / 2 - bw / 2, cz, bw, d, yb, tallB); balconies(cx - w / 2 + bw / 2, cz, bw, d, yb, floors);
      if (w - 2 * bw > 0.5) add1('solid', B(w - 2 * bw + 0.4, 3, 6, cx, H + yb + Math.round(tallB * 0.7), cz, trim));                         // sky bridge
      add1('solid', B(bw - 2, 0.6, d - 2, cx + w / 2 - bw / 2, H + yb + tallB + 1.1, cz, '#3f8a44'));                                              // roof garden on the lower one
      yb += tallA + 0.8; tw = bw; td = d;
    } else {
      td = shape === 'slab' ? snap4(d * 0.6) : d; block(cx, cz, w, td, yb, tall); balconies(cx, cz, w, td, yb, floors);
      if (shape === 'slab') add1('solid', B(3.2, tall + 3.5, td + 0.7, cx + w * 0.18, H + yb + (tall + 3.5) / 2, cz, skin === 'brick' ? '#8f4f3e' : '#c9ccd2'));              // lift core standing proud
      if (shape === 'fins') for (let x = -w / 2; x <= w / 2 + 0.1; x += 4) for (const s of [-1, 1]) add1('solid', B(0.35, tall + 2.4, 0.9, cx + x, H + yb + tall / 2 + 1.2, cz + s * (td / 2 + 0.3), '#e4e8ec'));
      yb += tall + 0.8;
      if (shape === 'shaft' && floors > 10) { for (const s of [-1, 1]) { add1('solid', B(w * 0.8, 3.4, 0.4, cx, H + yb + 1.7, cz + s * td * 0.4, trim)); add1('solid', B(0.4, 3.4, td * 0.8, cx + s * w * 0.4, H + yb + 1.7, cz, trim)); } }
    }
    const roofW = shape === 'twin' ? tw : shape === 'round' ? tw : tw, roofX = shape === 'twin' ? cx - w / 2 + tw / 2 : cx;
    const crown = shape === 'round' || shape === 'twin' ? 'none' : pick(['none', 'none', 'frame', 'tiers', 'slope', 'tank', 'garden']);
    if (crown === 'frame') { for (const i of [-1, 0, 1]) for (const j of [-1, 1]) add1('solid', B(0.4, 4.2, 0.4, roofX + i * (roofW / 2 - 0.4), H + yb + 2.1, cz + j * (td / 2 - 0.4), accent)); for (const j of [-1, 1]) add1('solid', B(roofW, 0.45, 0.45, roofX, H + yb + 4.3, cz + j * (td / 2 - 0.4), accent)); for (const i of [-1, 1]) add1('solid', B(0.45, 0.45, td - 0.8, roofX + i * (roofW / 2 - 0.4), H + yb + 4.3, cz, accent)); }
    else if (crown === 'tiers') for (let k = 0; k < 3; k++) { const sc = 0.72 - k * 0.2; add1('solid', B(roofW * sc, 2.2, td * sc, roofX, H + yb + 1.1 + k * 2.2, cz, k % 2 ? trim : STONE)); add1('solid', B(roofW * sc + 0.5, 0.25, td * sc + 0.5, roofX, H + yb + 2.2 + k * 2.2, cz, accent)); }
    else if (crown === 'slope') { const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateZ(PI / 2).rotateX(PI); g.computeVertexNormals(); add1('solid', paint(g.scale(roofW * 0.86, 3.4, td * 0.5), accent).translate(roofX, H + yb + 1.7, cz)); }
    else if (crown === 'tank') { for (const i of [-1, 1]) for (const j of [-1, 1]) add1('solid', B(0.25, 2.4, 0.25, roofX + i * 1.5, H + yb + 1.2, cz + j * 1.5, '#4a4d52')); add1('solid', CYL(2.1, 2.1, 3, 14, roofX, H + yb + 3.9, cz, '#8a6a4a')); add1('solid', CYL(0.1, 2.3, 1.1, 14, roofX, H + yb + 5.95, cz, '#5a4438')); }
    else if (crown === 'garden') { add1('solid', B(roofW - 1.4, 0.35, td - 1.4, roofX, H + yb + 0.18, cz, '#4f8a3e')); for (let k = 0; k < 9; k++) add1('solid', paint(new THREE.IcosahedronGeometry(R(0.6, 1.2), 0), pick(['#3f7a3a', '#5a9a44', '#6aa84a'])).translate(roofX + R(-roofW / 2 + 1.8, roofW / 2 - 1.8), H + yb + 0.9, cz + R(-td / 2 + 1.8, td / 2 - 1.8))); }
    for (let i = 0, n = shape === 'round' || crown !== 'none' ? 0 : 2 + ((rnd() * 3) | 0); i < n; i++) add1('solid', B(R(1.6, 3), R(1, 1.8), R(1.4, 2.6), roofX + R(-roofW / 2 + 2.2, roofW / 2 - 2.2), H + yb + 0.7, cz + R(-td / 2 + 2.2, td / 2 - 2.2), '#a2a8ae'));
    if (floors >= 10 && crown === 'none' && rnd() < 0.7) { const mx = roofX + (shape === 'round' ? 0 : roofW * 0.2); add1('solid', B(0.18, 7 + floors * 0.25, 0.18, mx, H + yb + 3.5 + floors * 0.12, cz, '#bcc2c9')); add1('solid', B(0.5, 0.5, 0.5, mx, H + yb + 7 + floors * 0.25, cz, '#ff3b30')); }
    else if (floors >= 22 && shape !== 'round' && crown === 'none') { add1('solid', CYL(Math.min(roofW, td) / 2.6, Math.min(roofW, td) / 2.6, 0.2, 20, roofX, H + yb + 0.1, cz, '#3a3f46')); add1('solid', B(0.6, 0.05, 4, roofX, H + yb + 0.23, cz, '#ffffff')); }
    lots.push({ cx, cz, w, d, h: yb, y: H });
  }
  // fill a rectangle with towers on a loose grid
  function towers(x0, z0, x1, z1, minF, maxF, glassShare) {
    const nx = Math.max(1, Math.floor((x1 - x0) / 48)), nz = Math.max(1, Math.floor((z1 - z0) / 48)), sx = (x1 - x0) / nx, sz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const w = snap4(Math.min(sx - 14, R(20, 34))), d = snap4(Math.min(sz - 14, R(20, 34))), cx = x0 + (i + 0.5) * sx, cz = z0 + (j + 0.5) * sz;
      tower(cx, cz, w, d, Math.round(R(minF, maxF)), rnd() < glassShare ? 'glass' : 'apt');
      if (rnd() < 0.6) tree(cx - sx / 2 + 3, cz - sz / 2 + 3);
    }
  }
  // car park with painted bays, parked cars and a few trees
  function carPark(x0, z0, x1, z1, fill = 0.55) {
    flatRect('lot', x0, z0, x1, z1, 0.05, '#ffffff', 8);
    for (let z = z0 + 4; z <= z1 - 4; z += 14) for (let x = x0 + 3; x <= x1 - 3; x += 3.1) {
      I.bay.push({ x: x - 1.55, y: H + 0.09, z, ry: 0 }); if (rnd() < fill) parkCar(x, z, rnd() < 0.5 ? 0 : PI);
    }
    for (let x = x0 + 8; x < x1 - 6; x += 26) for (const z of [z0 + 0.8, z1 - 0.8]) { tree(x, z, 0.42); prop(I.planter, x + 4, z, 0, 0.5); }
  }

  // ---------------------------------------------------------------- the big buildings
  function mall(x0, z0, x1, z1, name) {
    const cx = (x0 + x1) / 2, w = x1 - x0 - 16, d = 40, cz = z0 + 6 + d / 2, h = 17, front = cz + d / 2, add1 = (mat, g) => add(mat, cx, cz, g);
    add1('solid', B(w, h - 5, d, cx, H + 5 + (h - 5) / 2, cz, '#ece6da')); solidRect(cx, cz, w, d, 0);
    add1('solid', B(w - 14, 5, d - 14, cx, H + 2.5, cz, '#ece6da')); add1('solid', B(w, 0.8, d, cx, H + 4.6, cz, '#ece6da'));
    for (const [y, th, col] of [[5.1, 0.7, '#b08a5a'], [10.8, 0.45, '#c9c2b4'], [h + 0.5, 1, '#8a8f98']]) add1('solid', B(w + 0.8, th, d + 0.8, cx, H + y, cz, col));
    for (const [ry, len, off] of [[0, w, d / 2], [PI, w, d / 2], [PI / 2, d, w / 2], [-PI / 2, d, w / 2]]) {      // shops all round, glazing above
      const long = ry === 0 || ry === PI, run = long ? len : len - 14, n = Math.round(run / 10), types = Array.from({ length: Math.round(len / 10) }, () => pick([8, 9, 7, 10, 3, 4, 13, 6])); let edge = run / 2;
      for (let i = 0; i < n; i++) { const lx = -run / 2 + (i + 0.5) * run / n; if (ry === 0 && Math.abs(lx) < 25) continue; edge = Math.min(edge, Math.abs(lx) - run / n / 2); bay(cx, cz, ry, lx, off, run / n, 7, types[i % types.length], '#ece6da'); }
      if (ry === 0) add1('solid', B(edge * 2, 4.2, 7, cx, H + 2.1, front - 3.5, '#ece6da'));
      for (const y of [8, 13.7]) add1('glass', place(boxFaces(len - 6, 4, 0.1, [4], 1 / 16, '#bcd6e8'), cx, cz, ry, 0, y, off + 0.03)); }
    // entrance atrium
    add1('glass', boxFaces(46, 15, 9, [0, 1, 4], 1 / 16, '#a8d4ee').translate(cx, H + 12.5, front + 4.5)); add1('glass', boxFaces(46, 5, 9, [0, 1], 1 / 16, '#a8d4ee').translate(cx, H + 2.5, front + 4.5)); add1('solid', B(48, 0.8, 10.5, cx, H + 20.4, front + 4.5, '#e8ecef')); c.solidBox(cx, front + 4.5, 23, 4.5);
    add1('solid', B(52, 0.35, 6, cx, H + 5, front + 11, '#d64545')); for (const x of [-24, -12, 0, 12, 24]) { add1('solid', CYL(0.18, 0.18, 5, 8, cx + x, H + 2.5, front + 13.5, '#d9dde1')); c.solidAdd(cx + x, front + 13.5, 0.25); }
    bay(cx, cz, 0, -16, d / 2 + 9.05, 11, 7, 3, '#dfe4e8'); bay(cx, cz, 0, 16, d / 2 + 9.05, 11, 7, 8, '#dfe4e8');
    for (const [x, len] of [[8.25, 4.5], [22.25, 1.5]]) for (const s of [-1, 1]) add1('solid', B(len, 5, 0.3, cx + s * x, H + 2.5, front + 8.85, '#35546b')); add1('solid', B(46, 0.8, 0.4, cx, H + 4.6, front + 8.9, '#35546b'));
    add1('solid', B(12, 4.4, 0.2, cx, H + 2.2, front + 9.02, '#35546b')); for (const x of [-4, 0, 4]) add1('solid', B(0.18, 4.4, 0.1, cx + x, H + 2.2, front + 9.17, '#dfe4e8'));
    const tone = ['#b3243c', '#1f4f96', '#7b2d8b', '#1f6f50', '#c8641e'][name.length % 5];
    bigSign(cx, 22.6, front + 9.2, 0, 40, 4.2, name, 'SHOPPING MALL', tone, '#ffffff');
    bigSign(x1 - 8 + 0.1, 12, cz, PI / 2, 26, 3.4, name, null, tone, '#ffffff'); bigSign(x0 + 8 - 0.1, 12, cz, -PI / 2, 26, 3.4, name, null, tone, '#ffffff');
    bigSign(cx, 12, z0 + 6 - 0.15, PI, 36, 3.6, name, 'FASHION · FOOD · CINEMA', tone, '#ffffff');
    for (let i = 0; i < 22; i++) add1('solid', B(R(3, 7), R(1, 2.2), R(3, 6), cx + R(-w / 2 + 6, w / 2 - 6), H + h + 1.6, cz + R(-d / 2 + 5, d / 2 - 5), pick(['#b4bac0', '#9aa1a8', '#c9ced3'])));
    flatRect('pave', x0 - 4, z0 - 6, x1 + 4, front, 0.06, '#e9e4da');          // a paved walk all round: there are shops on every side
    // forecourt with fountain, then the car park
    flatRect('pave', x0, front, x1, front + 24, 0.07, '#e9e4da');
    add1('solid', CYL(5, 5.4, 0.8, 24, cx, H + 0.4, front + 20, '#cfc8b8')); add('water', cx, front + 20, CYL(4.5, 4.5, 0.1, 24, cx, H + 0.82, front + 20, '#ffffff')); add1('solid', CYL(0.5, 0.8, 2.4, 10, cx, H + 1.6, front + 20, '#cfc8b8')); c.solidAdd(cx, front + 20, 5.2);
    for (let x = x0 + 10; x <= x1 - 10; x += 22) { if (Math.abs(x - cx) < 12) continue; tree(x, front + 17, 0.5, true); prop(I.bench, x + 5, front + 19, 0, 0.8); }
    carPark(x0 + 4, front + 28, x1 - 4, z1 - 2, 0.6);
    bigSign(x0 + 14, 7, z1 - 2, 0, 9, 3, 'P', 'MALL PARKING', '#1565c0', '#ffffff'); add1('solid', B(0.3, 5.5, 0.3, x0 + 14, H + 2.75, z1 - 2.2, '#8a9199')); c.solidAdd(x0 + 14, z1 - 2.2, 0.25);
  }
  function gasStation(cx, cz) {                                             // canopy faces +z
    const add1 = (mat, g) => add(mat, cx, cz, g);
    flatRect('lot', cx - 22, cz - 12, cx + 22, cz + 18, 0.06, '#d8d8d8', 8);
    for (const [x, z] of [[-11, -5], [11, -5], [-11, 7], [11, 7]]) { add1('solid', B(0.55, 5.4, 0.55, cx + x, H + 2.7, cz + z, '#eef0f2')); c.solidAdd(cx + x, cz + z, 0.4); }
    add1('solid', B(28, 0.5, 17, cx, H + 5.65, cz + 1, '#f4f5f7')); add1('solid', B(28.3, 0.55, 17.3, cx, H + 6.1, cz + 1, '#d92d27'));
    for (const x of [-6, 6]) { add1('solid', B(1.6, 0.25, 8, cx + x, H + 0.18, cz + 1, '#c9ccd0'));
      for (const z of [-1.5, 3.5]) { add1('solid', B(0.75, 1.7, 0.55, cx + x, H + 1.1, cz + z, '#e8eaed')); add1('solid', B(0.8, 0.45, 0.6, cx + x, H + 1.75, cz + z, '#d92d27')); add1('solid', B(0.5, 0.3, 0.58, cx + x, H + 1.35, cz + z, '#24303c')); c.solidAdd(cx + x, cz + z, 0.5); } }
    bigSign(cx, 6.1, cz + 9.75, 0, 12, 0.9, 'PAZZ', null, '#ffd100', '#14377d');
    add1('solid', B(0.5, 9, 0.5, cx - 20, H + 4.5, cz + 15, '#9aa0a8')); bigSign(cx - 20, 8, cz + 15.3, 0, 4.4, 3.4, 'PAZZ', '95  7.12   98  8.05', '#ffd100', '#14377d'); c.solidAdd(cx - 20, cz + 15, 0.35);
    shop(cx + 4, cz - 19, 0, 14, 5, 0);                                     // station shop
  }
  function konbini(cx, cz) {                                                // faces +z, parking in front
    const add1 = (mat, g) => add(mat, cx, cz, g);
    add1('solid', B(22, 4.4, 4, cx, H + 2.2, cz - 3.6, '#f2f2ee')); add1('solid', B(22, 0.2, 11, cx, H + 4.3, cz - 0.1, '#f2f2ee')); for (const x of [-5.5, 5.5]) bay(cx, cz, 0, x, 5.45, 11, 7, 5, '#f2f2ee');
    add1('solid', B(22.6, 0.7, 11.6, cx, H + 4.75, cz, '#e9ecef')); for (const [y, col] of [[4.6, '#ee7b22'], [4.85, '#1c9c4e']]) add1('solid', B(22.8, 0.2, 11.8, cx, H + y, cz, col));
    solidRect(cx, cz, 22, 11, 0); flatRect('lot', cx - 13, cz + 6, cx + 13, cz + 20, 0.06, '#d8d8d8', 8);
    for (let k = -3; k <= 3; k++) { I.bay.push({ x: cx + k * 3.1, y: H + 0.09, z: cz + 13, ry: 0 }); if (k < 3 && rnd() < 0.55) parkCar(cx + k * 3.1 + 1.55, cz + 13, PI); }
    for (const x of [-12.2, 12.2]) { prop(I.bin, cx + x, cz + 6.5, 0, 0.35); prop(I.vendB, cx + x, cz + 4, 0, 0.55); }
  }
  function supermarket(x0, z0, x1, z1) {                                    // building on the east side, car park on the west
    const d = 34, w = z1 - z0 - 30, cx = x1 - d / 2 - 3, cz = (z0 + z1) / 2, ry = -PI / 2, add1 = (mat, g) => add(mat, cx, cz, g);
    add1('solid', place(B(w, 4.4, d, 0, 0, 0, '#f0ede4'), cx, cz, ry, 0, 6.8, 0)); solidRect(cx, cz, w, d, ry);
    add1('solid', place(B(w, 4.6, d - 7, 0, 0, 0, '#f0ede4'), cx, cz, ry, 0, 2.3, -3.5)); add1('solid', place(B(w, 0.4, 7, 0, 0, 0, '#f0ede4'), cx, cz, ry, 0, 4.4, d / 2 - 3.5));
    add1('solid', place(B(w + 0.6, 1.1, d + 0.6, 0, 0, 0, '#2e8b45'), cx, cz, ry, 0, 8.6, 0));
    const n = Math.round(w / 10); for (let i = 0; i < n; i++) bay(cx, cz, ry, -w / 2 + (i + 0.5) * w / n, d / 2, w / n, 7, 14, '#f0ede4');
    add1('solid', place(B(w, 0.25, 3.4, 0, 0, 0, '#d6251f'), cx, cz, ry, 0, 4.9, d / 2 + 1.7));
    const [sx, sz] = at(cx, cz, ry, 0, d / 2 + 0.2); bigSign(sx, 7, sz, ry, 28, 2.6, 'SHUFERSOL', 'SUPERMARKET', '#ffffff', '#d6121f');
    carPark(x0 + 3, z0 + 6, x1 - d - 11, z1 - 6, 0.5);
    flatRect('pave', x1 - d - 11, z0 + 6, x1 - 3, z1 - 6, 0.065, '#e4ded2');
    for (let z = cz - 24; z <= cz + 24; z += 3) prop(I.bollard, x1 - d - 7, z, 0, 0.18);
  }
  function cinema(cx, cz) {                                                 // faces -z (the avenue north of it)
    const add1 = (mat, g) => add(mat, cx, cz, g);
    add1('solid', B(54, 10.4, 30, cx, H + 9.8, cz, '#3a2d4d')); add1('solid', B(54, 4.6, 23, cx, H + 2.3, cz + 3.5, '#3a2d4d')); add1('solid', B(54, 0.4, 7, cx, H + 4.4, cz - 11.5, '#3a2d4d')); for (const s of [-1, 1]) add1('solid', B(0.75, 4.2, 7, cx + s * 26.625, H + 2.1, cz - 11.5, '#3a2d4d')); solidRect(cx, cz, 54, 30, 0); add1('solid', B(55, 1, 31, cx, H + 15.5, cz, '#211a2e'));
    for (let i = -2; i <= 2; i++) bay(cx, cz, PI, -i * 10.5, 15, 10.5, 7, i === 0 ? 13 : i % 2 ? 11 : 3, '#3a2d4d');
    add1('solid', B(40, 0.8, 4, cx, H + 5.3, cz - 17, '#e8b53a')); for (let x = -19; x <= 19; x += 2) add1('solid', B(0.35, 0.25, 0.35, cx + x, H + 4.8, cz - 18.7, '#fff3b0'));
    bigSign(cx, 12.6, cz - 15.15, PI, 24, 3.8, 'CINEMA CITI', '7 SCREENS', '#1a1026', '#ffd24d');
    ['NIGHT DRIFT', 'MOUNTAIN AIR', 'SKY CITY', 'LAST LAP'].forEach((t, i) => bigSign(cx - 19.5 + i * 13, 8.2, cz - 15.1, PI, 7, 4.6, t, 'NOW SHOWING', ['#7d1f2b', '#1f3f7d', '#17635a', '#6a4510'][i], '#ffffff'));
  }
  // a bank that looks like one: stone front with columns and a pediment, steps up to the doors, cash machines beside them
  function bank(cx, cz, ry) {                                               // front faces local +z
    const add1 = g => add('solid', cx, cz, g), part = (w, h, d, x, y, z, col) => add1(place(B(w, h, d, 0, 0, 0, col), cx, cz, ry, x, y, z));
    flatRect('pave', cx - 17, cz - 17, cx + 17, cz + 17, 0.06, '#e4ded2', 3);
    part(24, 11, 15, 0, 5.5, -4.5, '#d9d2c0'); part(25, 0.8, 16, 0, 11.4, -4.5, '#b9b19c'); solidRect(...at(cx, cz, ry, 0, -4.5), 24, 15, ry);
    for (let k = 0; k < 3; k++) part(22 - k * 0.8, 0.28, 6.4 - k * 0.9, 0, 0.14 + k * 0.28, 5.4 - k * 0.45, '#cbc5b6');
    for (let x = -9; x <= 9; x += 3.6) { add1(place(CYL(0.5, 0.58, 7.4, 12, 0, 0, 0, '#f1ece0'), cx, cz, ry, x, 4.55, 6)); part(1.35, 0.4, 1.35, x, 8.45, 6, '#e4ded0'); c.solidAdd(...at(cx, cz, ry, x, 6), 0.6); }
    part(22, 1.7, 5.4, 0, 9.5, 4.8, '#e4ded0');
    add1(place(CYL(1, 1, 1, 3, 0, 0, 0, '#cfc8b5').rotateX(PI / 2).rotateZ(PI).scale(12.7, 3.2, 0.9), cx, cz, ry, 0, 11.95, 7.05));
    const sign = (lx, y, lz, w, h, main, sub, bg, fg) => { const [x, z] = at(cx, cz, ry, lx, lz); bigSign(x, y, z, ry, w, h, main, sub, bg, fg); };
    sign(0, 9.5, 7.56, 15, 1.3, 'HARBOUR BANK', null, '#e4ded0', '#1f3a6b');
    part(3.6, 4.4, 0.2, 0, 3.05, 3.05, '#2b3a4a'); part(0.12, 4.4, 0.1, 0, 3.05, 3.2, '#c9a24a'); part(4.2, 0.35, 0.35, 0, 5.4, 3.1, '#c9a24a');
    for (const x of [-9, -5.4, 5.4, 9]) { part(2, 4.4, 0.12, x, 3.9, 3.04, '#3f5a70'); part(2.3, 0.25, 0.3, x, 6.2, 3.05, '#f1ece0'); }
    // windows round the sides and the back, a stone band and a service door
    for (const y of [3.4, 8]) { for (let x = -9; x <= 9; x += 4.5) if (y > 5 || Math.abs(x) > 1) { part(1.9, 2.9, 0.12, x, y, -12.04, '#3f5a70'); part(2.3, 0.25, 0.3, x, y + 1.6, -12.05, '#f1ece0'); }
      for (const side of [-1, 1]) for (let z = -9; z <= 0; z += 4.5) { part(0.12, 2.9, 1.9, side * 12.04, y, z, '#3f5a70'); part(0.3, 0.25, 2.3, side * 12.05, y + 1.6, z, '#f1ece0'); } }
    part(24.4, 0.35, 15.4, 0, 5.8, -4.5, '#c4bca8'); part(2, 2.9, 0.15, 0, 1.45, -12.06, '#4a5058');
    for (const x of [-7.2, -2.9]) { part(1.1, 1.7, 0.35, x, 1.7, 3.15, '#1f3a6b'); part(0.7, 0.45, 0.1, x, 2.05, 3.35, '#9fe0ff'); }
    sign(-5.1, 3.2, 3.12, 3.4, 0.55, 'ATM 24H', null, '#1f3a6b', '#ffffff');
    for (const x of [-14, 14]) { const [px, pz] = at(cx, cz, ry, x, 9); prop(I.planter, px, pz, ry, 0.7); const [bx, bz] = at(cx, cz, ry, x, 4); prop(I.bench, bx, bz, ry + (x < 0 ? PI / 2 : -PI / 2), 0.8); }
    for (let x = -12; x <= 12; x += 4) { const [px, pz] = at(cx, cz, ry, x, 11.5); prop(I.bollard, px, pz, 0, 0.18); }
  }
  function showroom(cx, cz) {                                               // glass hall full of cars, faces -z
    const add1 = (mat, g) => add(mat, cx, cz, g);
    flatRect('pave', cx - 20, cz - 13, cx + 20, cz + 13, 0.1, '#f4f4f4', 3);
    add1('solid', B(42, 0.9, 28, cx, H + 6.9, cz, '#e9ecef')); add1('solid', B(40, 6.5, 0.6, cx, H + 3.25, cz + 13, '#c9ced4'));
    for (const x of [-20, -10, 0, 10, 20]) { add1('solid', B(0.4, 6.5, 0.4, cx + x, H + 3.25, cz - 13, '#8a9199')); }
    const pane = new THREE.Mesh(new THREE.BoxGeometry(40, 6.4, 26), mats.window); pane.position.set(cx, H + 3.25, cz); scene.add(pane); solidRect(cx, cz, 40, 26, 0);
    for (const x of [-13, 0, 13]) for (const z of [-5, 5]) I.car.push({ x: cx + x, y: H + 0.14, z: cz + z, ry: PI / 2 + R(-0.5, 0.5), c: pick([0x9d1f26, 0x1f4f96, 0xe8c33a, 0xf4f4f4]) });
    bigSign(cx, 8.6, cz - 14.1, PI, 22, 2.4, 'AUTO SHOWROOM', null, '#101418', '#ffffff');
  }
  function school(cx, cz, ry) {                                             // 64 x 60 site, the street on local +z
    const add1 = (mat, g) => add(mat, cx, cz, g), part = (w, h, d, x, y, z, col) => add1('solid', place(B(w, h, d, 0, 0, 0, col), cx, cz, ry, x, y, z)), spot = (x, z) => at(cx, cz, ry, x, z);
    const rect = (x0, z0, x1, z1, col, up, mat = 'flat') => add1(mat, place(boxFaces(x1 - x0, 0.04, z1 - z0, [2], 1 / 6, col), cx, cz, ry, (x0 + x1) / 2, up, (z0 + z1) / 2));
    rect(-32, -30, 32, 30, '#b9d49a', 0.05, 'lawn');
    // front court: paving from the gate to the doors, staff parking on one side
    rect(-8, 17, 8, 30, '#cfc6b4', 0.11); rect(-31, 17.5, -10, 30, '#c9c9c9', 0.08, 'lot');
    for (let x = -30; x <= -12; x += 3.2) { rect(x - 0.06, 18, x + 0.06, 23, '#f0f0ea', 0.11); if (x < -13 && rnd() < 0.7) { const [px, pz] = spot(x + 1.6, 20.5); I.car.push({ x: px, y: H + 0.1, z: pz, ry, c: pick(CAR_COLS) }); c.solidAdd(px, pz, 1.2); } }
    for (const x of [11, 18, 25]) { const [px, pz] = spot(x, 23); tree(px, pz, 0.55, true); const [bx, bz] = spot(x + 3.5, 20); prop(I.bench, bx, bz, ry, 0.8); }
    // the classrooms, with the entrance hall and its clock in the middle
    add1('apt', place(boxFaces(44, 9.6, 11, [0, 1, 4, 5], 1 / 12.8, '#f6f1e4'), cx, cz, ry, 0, 4.8, 11)); part(44.6, 0.5, 11.6, 0, 9.85, 11, '#9a8f7c'); solidRect(...spot(0, 11), 44, 12, ry);
    part(11, 12, 13, 0, 6, 11, '#c96f4a'); part(11.6, 0.5, 13.6, 0, 12.2, 11, '#8f4636');
    add1('solid', place(CYL(1.5, 1.5, 0.2, 24, 0, 0, 0, '#ffffff').rotateX(PI / 2), cx, cz, ry, 0, 10, 17.6)); part(0.14, 1.1, 0.1, 0, 10.45, 17.75, '#222222'); part(0.8, 0.14, 0.1, 0.35, 10, 17.75, '#222222');
    part(4, 3.2, 0.2, 0, 1.6, 17.55, '#2b3a4a'); part(7, 0.3, 2.4, 0, 3.5, 18.6, '#e9e4d6');
    { const [sx, sz] = spot(0, 17.62); bigSign(sx, 5, sz, ry, 9, 1.4, 'HARBOUR SCHOOL', null, '#ffffff', '#1f3a6b'); }
    // behind: a basketball court and a play area
    rect(-31, -5, 31, 4.5, '#a9a7a2', 0.09);
    rect(-27, -4.2, -7, 3.8, '#c7744a', 0.12); for (const [x0, z0, x1, z1] of [[-27, -4.2, -7, -4], [-27, 3.6, -7, 3.8], [-27, -4.2, -26.8, 3.8], [-7.2, -4.2, -7, 3.8], [-17.1, -4.2, -16.9, 3.8]]) rect(x0, z0, x1, z1, '#f4f4ee', 0.14);
    for (const [x, sd] of [[-26.5, 1], [-7.5, -1]]) { part(0.18, 3.2, 0.18, x, 1.6, -0.2, '#4a4f57'); part(0.1, 1, 1.6, x + sd * 0.25, 3.2, -0.2, '#f4f4f0'); c.solidAdd(...spot(x, -0.2), 0.2); }
    for (let x = 6; x <= 27; x += 7) { const [px, pz] = spot(x, -3.6); prop(I.bench, px, pz, ry, 0.8); const [tx, tz] = spot(x + 2, 2); tree(tx, tz, 0.4, false); }
    // the sports field: running track round a pitch
    rect(-30, -28.5, 30, -6.5, '#b4553f', 0.09);
    for (const k of [1, 2.2]) { for (const z of [-28.5 + k, -6.5 - k]) rect(-30 + k, z - 0.06, 30 - k, z + 0.06, '#ecd9d0', 0.11); for (const x of [-30 + k, 30 - k]) rect(x - 0.06, -28.5 + k, x + 0.06, -6.5 - k, '#ecd9d0', 0.11); }
    for (let k = 0; k < 8; k++) rect(-26 + k * 6.5, -25, -26 + (k + 1) * 6.5, -10, k % 2 ? '#4f9446' : '#5aa24e', 0.12);
    for (const [x0, z0, x1, z1] of [[-26, -25, 26, -24.84], [-26, -10.16, 26, -10], [-26, -25, -25.84, -10], [25.84, -25, 26, -10], [-0.08, -25, 0.08, -10]]) rect(x0, z0, x1, z1, '#f4f4ee', 0.14);
    for (const x of [-26, 26]) { for (const z of [-20.5, -14.5]) { part(0.15, 2.2, 0.15, x, 1.1, z, '#ffffff'); c.solidAdd(...spot(x, z), 0.2); } part(0.15, 0.15, 6.2, x, 2.2, -17.5, '#ffffff'); }
    // the fence, open at the gate and at the way into the car park
    const fence = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 2.5), along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (let k = 0; k <= n; k++) part(0.12, 1.7, 0.12, x0 + (x1 - x0) * k / n, 0.85, z0 + (z1 - z0) * k / n, '#2f4f3a');
      for (const y of [0.5, 1.5]) part(along ? len : 0.06, 0.1, along ? 0.06 : len, (x0 + x1) / 2, y, (z0 + z1) / 2, '#3f6a4c'); };
    fence(-31.8, -29.8, 31.8, -29.8); fence(-31.8, -29.8, -31.8, 29.8); fence(31.8, -29.8, 31.8, 29.8); fence(-31.8, 29.8, -26, 29.8); fence(-18, 29.8, -4.5, 29.8); fence(4.5, 29.8, 31.8, 29.8);
    for (const x of [-4.5, 4.5]) { part(0.7, 2.6, 0.7, x, 1.3, 29.6, '#c96f4a'); c.solidAdd(...spot(x, 29.6), 0.4); }
  }
  // ---- parks: kept lawn, paths that lead from the streets, a pond, a playground, a gazebo, benches, lamps and groves
  function drapeGrid(mat, x0, z0, w, d, off, col, tile = 6) {              // a patch of ground cover that follows the land
    const g = paint(new THREE.PlaneGeometry(w, d, 2, 2).rotateX(-PI / 2).translate(x0 + w / 2, 0, z0 + d / 2), col), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setY(i, W.terrainH(p.getX(i), p.getZ(i)) + off); uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); }
    g.computeVertexNormals(); add(mat, x0 + w / 2, z0 + d / 2, g);
  }
  function blob(mat, x, z, r, y, col, wob = 0.14, turn = 0) {              // a rounded, slightly irregular flat shape
    const g = new THREE.CircleGeometry(r, 36).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + wob * (Math.sin(a * 3 + turn) * 0.6 + Math.sin(a * 5 + turn * 2) * 0.4); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    add(mat, x, z, paint(g.translate(x, y, z), col));
  }
  // walking routes over the free ground of a park: every feature and street entrance joined to the network (cheapest way, slightly wandering)
  function routes(inside, cx, cz, rx, rz, used) {
    const S = 4, nx = Math.ceil(rx * 2 / S) + 1, nz = Math.ceil(rz * 2 / S) + 1, N = nx * nz, at = i => [cx - rx + (i % nx) * S, cz - rz + Math.floor(i / nx) * S];
    const open = new Uint8Array(N), road = new Float32Array(N), cost = new Float32Array(N);
    for (let i = 0; i < N; i++) { const [x, z] = at(i); road[i] = W.anyRoadDist(x, z, 16); cost[i] = 0.4 + 2.2 * W.fbm(x / 22, z / 22);
      open[i] = inside(x, z) && road[i] > 7.5 && W.carve(x, z) < 0.1 && W.terrainH(x, z) > 1.8 && !taken(x, z) && !used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + 1.8) ? 1 : 0; }
    const targets = used.map(u => { const l = []; for (let i = 0; i < N; i++) { const [x, z] = at(i); if (open[i] && Math.hypot(u[0] - x, u[1] - z) < u[2] + 6) l.push(i); } return l; });
    const doors = [];                                                          // ways in from the pavement, well apart
    for (let i = 0; i < N && doors.length < 11; i++) { const j = (i * 389) % N; if (!open[j] || road[j] > 12) continue; const [x, z] = at(j); if (doors.some(d => { const [a, b] = at(d); return Math.hypot(a - x, b - z) < 62; })) continue; doors.push(j); }
    for (const d of doors) targets.push([d]);
    const net = new Set(), out = [];
    for (const goal of targets) {
      if (!goal.length) continue;
      if (!net.size) { net.add(goal[0]); continue; }
      const want = new Set(goal), dist = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), queue = [...net];
      for (const i of queue) dist[i] = 0;
      let found = -1;
      while (queue.length) {
        let b = 0; for (let k = 1; k < queue.length; k++) if (dist[queue[k]] < dist[queue[b]]) b = k;
        const i = queue[b]; queue[b] = queue[queue.length - 1]; queue.pop();
        if (want.has(i)) { found = i; break; }
        const ix = i % nx, iz = Math.floor(i / nx);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const x = ix + dx, z = iz + dz; if ((!dx && !dz) || x < 0 || z < 0 || x >= nx || z >= nz) continue; const j = z * nx + x; if (!open[j]) continue;
          const d = dist[i] + Math.hypot(dx, dz) * cost[j]; if (d < dist[j]) { if (dist[j] === Infinity) queue.push(j); dist[j] = d; from[j] = i; } }
      }
      if (found < 0) { net.add(goal[0]); continue; }                          // across a street: that side gets its own network
      let way = []; for (let i = found; i >= 0; i = from[i]) { way.push(at(i)); net.add(i); }
      for (let n = 0; n < 8; n++) way = way.map((p, i) => i && i < way.length - 1 ? [(way[i - 1][0] + p[0] * 2 + way[i + 1][0]) / 4, (way[i - 1][1] + p[1] * 2 + way[i + 1][1]) / 4] : p);
      if (way.length > 2) out.push(way);
    }
    return out;
  }
  function greenPark(cx, cz, rx, rz, { own = false, name = null, area = null } = {}) {
    const inside = (x, z, k = 1) => area ? area(x, z) : ((x - cx) / (rx * k)) ** 2 + ((z - cz) / (rz * k)) ** 2 < 1;
    const free = (x, z, gap = 10) => inside(x, z) && (own || !taken(x, z)) && W.anyRoadDist(x, z, gap + 6) > gap && W.carve(x, z) < 0.1 && W.terrainH(x, z) > 1.8;
    const ground = (x, z) => (H = W.terrainH(x, z));
    for (let x = cx - rx; x < cx + rx; x += 5) for (let z = cz - rz; z < cz + rz; z += 5) if (own && free(x + 2.5, z + 2.5, 9.5)) drapeGrid('lawn', x, z, 5, 5, 0.06, '#e6f2dc');
    // paths (small parks): a wandering loop and four ways in from the corners
    const trails = [], loop = [];
    for (let i = 0; i <= 64; i++) { const a = i / 64 * PI * 2, k = 0.6 + 0.07 * Math.sin(a * 3 + cx) + 0.05 * Math.sin(a * 5 + cz); loop.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]); }
    trails.push(loop);
    for (let s = 0; s < 4; s++) { const a = s * PI / 2 + 0.35, way = [], bend = R(-0.18, 0.18); for (let t = 0; t <= 1.001; t += 0.05) { const k = 0.58 + t * 0.52, b = a + bend * Math.sin(t * PI); way.push([cx + Math.cos(b) * rx * k, cz + Math.sin(b) * rz * k]); } trails.push(way); }
    const walked = [];
    const lay = way => { for (let i = 0; i + 1 < way.length; i++) {
      const [ax, az] = way[i], [bx, bz] = way[i + 1], len = Math.hypot(bx - ax, bz - az); if (len < 0.1) continue; const n = Math.max(1, Math.ceil(len / 2.5)), nx = -(bz - az) / len * 1.5, nz = (bx - ax) / len * 1.5;
      for (let k = 0; k < n; k++) {
        const p = t => [ax + (bx - ax) * t, az + (bz - az) * t], [x0, z0] = p(k / n), [x1, z1] = p((k + 1.2) / n);
        if (!(own ? inside((x0 + x1) / 2, (z0 + z1) / 2, 1.12) && W.anyRoadDist(x0, z0, 12) > 7.5 : W.anyRoadDist(x0, z0, 12) > 6.8)) continue;
        const g = new THREE.BufferGeometry(), v = [[x0 - nx, z0 - nz], [x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz]].map(([x, z]) => [x, W.terrainH(x, z) + 0.1, z]);
        g.setAttribute('position', new THREE.Float32BufferAttribute([v[0], v[1], v[2], v[0], v[2], v[3]].flat(), 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([v[0], v[1], v[2], v[0], v[2], v[3]].flatMap(q => [q[0] / 3, q[2] / 3]), 2));
        g.computeVertexNormals(); add('path', x0, z0, paint(g, '#e9dcc0')); walked.push([x0, z0, nx / 1.5, nz / 1.5]);
      }
    } };
    if (own) trails.forEach(lay);
    const offPath = (x, z, gap) => !walked.some(([a, b]) => Math.abs(a - x) < gap && Math.abs(b - z) < gap);
    // the big things: a flat, free spot for each, away from the paths
    const used = [];
    const spotFor = r => { for (let n = 0; n < 260; n++) { const x = cx + R(-rx, rx) * 0.75, z = cz + R(-rz, rz) * 0.75; if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + r + 3) || !offPath(x, z, r + 1.2)) continue;
      let lo = 1e9, hi = -1e9, ok = true; for (let a = 0; a < 6.28 && ok; a += 0.8) for (const k of [0, 1]) { const px = x + Math.cos(a) * r * k, pz = z + Math.sin(a) * r * k, h = W.terrainH(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); if (!free(px, pz, 9)) ok = false; }
      if (ok && hi - lo < 0.9) { used.push([x, z, r]); H = hi; return [x, z]; } } return null; };
    // the big pond lies in the middle of the park, well away from the streets and the backs of houses
    const heart = r => { let best = null, far = 0; for (let n = 0; n < 400; n++) { const x = cx + R(-rx, rx), z = cz + R(-rz, rz); if (!free(x, z, 9)) continue; let d = 0;
        while (d < 90) { let ok = true; for (let a = 0; a < 6.28 && ok; a += 0.5) ok = free(x + Math.cos(a) * (d + 4), z + Math.sin(a) * (d + 4), 9); if (!ok) break; d += 4; }
        if (d <= far || d < r + 6) continue; let lo = 1e9, hi = -1e9; for (let a = 0; a < 6.28; a += 0.5) { const h = W.terrainH(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (hi - lo < 0.9) { far = d; best = [x, z, hi]; } }
      if (!best) return null; used.push([best[0], best[1], r]); H = best[2]; return best; };
    for (const r of own ? [8, 6] : [22, 17, 12, 8]) { const at0 = own ? spotFor(r) : heart(r); if (!at0) continue; const [x, z] = at0, turn = R(0, 6);
      blob('solid', x, z, r * 1.12, H + 0.1, '#b9b09a', 0.14, turn); blob('water', x, z, r * 0.96, H + 0.16, '#ffffff', 0.14, turn); c.solidAdd(x, z, r * 0.9);
      for (let a = 0; a < 6.28; a += 2.6 / r) { const d = r * (1.08 + 0.14 * (Math.sin(a * 3 + turn) * 0.6 + Math.sin(a * 5 + turn * 2) * 0.4)), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (rnd() < 0.6) add('solid', x, z, paint(new THREE.IcosahedronGeometry(R(0.25, 0.6), 0).scale(1, 0.6, 1).translate(px, W.terrainH(px, pz) + 0.15, pz), pick(['#9a948a', '#aaa39a', '#807a72'])));
        else for (let k = 0; k < 5; k++) add('solid', x, z, B(0.05, R(0.5, 1), 0.05, px + R(-0.4, 0.4), W.terrainH(px, pz) + 0.4, pz + R(-0.4, 0.4), '#6a8a3a')); }
      break; }
    { const at0 = spotFor(7.5); if (at0) { const [x, z] = at0;                                  // playground on a sand pit
        blob('flat', x, z, 7.2, H + 0.12, '#e2c98f', 0.08, 1);
        for (const e of [-1.9, 1.9]) for (const k of [-0.55, 0.55]) add('solid', x, z, paint(new THREE.BoxGeometry(0.14, 3, 0.14).translate(0, 1.5, 0).rotateX(-k * 0.4).translate(x + e - 2.2, H, z - 2 + k * 1.2), '#c4362c'));
        add('solid', x, z, B(4.1, 0.14, 0.14, x - 2.2, H + 2.9, z - 2, '#c4362c')); for (const e of [-0.9, 0.9]) { add('solid', x, z, B(0.6, 0.07, 0.3, x - 2.2 + e, H + 0.7, z - 2, '#23262b')); for (const k of [-0.27, 0.27]) add('solid', x, z, B(0.03, 2.2, 0.03, x - 2.2 + e + k, H + 1.8, z - 2, '#6b6f76')); }
        add('solid', x, z, B(1.4, 0.12, 1.4, x + 2.4, H + 1.7, z + 1.4, '#2160c4')); for (const e of [-0.6, 0.6]) for (const k of [-0.6, 0.6]) add('solid', x, z, B(0.1, 2.8, 0.1, x + 2.4 + e, H + 1.4, z + 1.4 + k, '#8a9199'));
        add('solid', x, z, paint(new THREE.ConeGeometry(1.2, 0.8, 4).rotateY(PI / 4).translate(x + 2.4, H + 3.2, z + 1.4), '#e8a317')); add('solid', x, z, paint(new THREE.BoxGeometry(0.7, 0.07, 3.2).rotateX(0.52).translate(x + 2.4, H + 0.92, z - 0.75), '#e8c33a'));
        add('solid', x, z, CYL(1.5, 1.5, 0.12, 14, x - 1.6, H + 0.4, z + 2.8, '#2f8f4a')); for (let a = 0; a < 6.28; a += 1.57) add('solid', x, z, B(0.08, 0.7, 0.08, x - 1.6 + Math.cos(a) * 1.2, H + 0.8, z + 2.8 + Math.sin(a) * 1.2, '#e8c33a'));
        c.solidAdd(x + 2.4, z + 1.4, 1.1); c.solidAdd(x - 4.1, z - 2, 0.3); c.solidAdd(x - 0.3, z - 2, 0.3); c.solidAdd(x - 1.6, z + 2.8, 1.5);
        for (const e of [-1, 1]) prop(I.bench, x + e * 7.9, z, -e * PI / 2, 0.8); } }
    { const at0 = spotFor(4.5); if (at0) { const [x, z] = at0;                                  // gazebo
        add('solid', x, z, CYL(3.8, 4, 0.35, 8, x, H + 0.18, z, '#cfc8b8'));
        for (let a = 0.39; a < 6.28; a += PI / 4) { add('solid', x, z, CYL(0.12, 0.14, 3, 8, x + Math.cos(a) * 3.3, H + 1.8, z + Math.sin(a) * 3.3, '#f4f1ea')); c.solidAdd(x + Math.cos(a) * 3.3, z + Math.sin(a) * 3.3, 0.18); }
        add('solid', x, z, CYL(3.9, 3.9, 0.25, 8, x, H + 3.35, z, '#e4ded2')); add('solid', x, z, CYL(0.1, 4.3, 1.8, 8, x, H + 4.35, z, '#8f4636')); add('solid', x, z, paint(new THREE.SphereGeometry(0.22, 10, 8).translate(x, H + 5.4, z), '#c9a35b')); } }
    const ways = own ? trails : routes(inside, cx, cz, rx, rz, used);
    if (!own) ways.forEach(lay);
    // benches, lamps and bins beside the paths, facing them
    let step = 0;
    for (let i = 4; i < walked.length; i += 6) { const [x, z, nx, nz] = walked[i], s = step % 2 ? 1 : -1, bx = x + nx * s * 2.4, bz = z + nz * s * 2.4; step++;
      if (!free(bx, bz, 8.5) || !offPath(bx, bz, 1.3) || used.some(u => Math.hypot(u[0] - bx, u[1] - bz) < u[2] + 1.5)) continue; ground(bx, bz);
      if (step % 3 === 0) { add('solid', bx, bz, CYL(0.07, 0.1, 3.4, 8, bx, H + 1.7, bz, '#2b2f35')); add('neon', bx, bz, paint(new THREE.SphereGeometry(0.22, 10, 8).translate(bx, H + 3.55, bz), '#fff1c8')); c.solidAdd(bx, bz, 0.15); }
      else if (step % 3 === 1) prop(I.bench, bx, bz, Math.atan2(-nx * s, -nz * s), 0.8); else if (step % 9 === 2) prop(I.bin, bx, bz, 0, 0.3); }
    // flower beds round the middle
    for (let k = 0; k < (own ? 3 : 6); k++) { const at0 = spotFor(2.6); if (!at0) continue; const [x, z] = at0; blob('flat', x, z, 2.2, H + 0.12, '#4f7a3a', 0.2, k); const col = pick(['#e63946', '#f2c230', '#f48fb1', '#ffffff', '#8d5bb5']);
      for (let n = 0; n < 70; n++) { const a = R(0, 6.28), d = Math.sqrt(rnd()) * 2; add('solid', x, z, paint(new THREE.IcosahedronGeometry(R(0.16, 0.28), 0).translate(x + Math.cos(a) * d, H + 0.28, z + Math.sin(a) * d), n % 4 ? col : '#3f8a44')); } }
    // groves of trees: thick towards the edges, open lawns in between
    const want = Math.round(rx * rz / (own ? 60 : 130));
    for (let n = 0, got = 0; n < want * 3 && got < want; n++) { const gx = cx + R(-rx, rx), gz = cz + R(-rz, rz); if (!free(gx, gz, 10)) continue; const blossom = rnd() < 0.12;
      for (let k = 0; k < 4; k++) { const x = gx + R(-6, 6), z = gz + R(-6, 6); if (!free(x, z, 9.5) || !offPath(x, z, 2.6) || used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + 2.5)) continue; ground(x, z); tree(x, z, R(0.55, 0.85), blossom); got++; } }
    if (name && ways.length) { const way = [...ways].sort((a, b) => b.length - a.length)[0]; for (let i = way.length - 4; i > 0; i--) { const [x, z] = way[i]; if (!free(x, z, 11)) continue; ground(x, z);
      for (const e of [-3.6, 3.6]) { add('solid', x, z, B(0.35, 3.4, 0.35, x + e, H + 1.7, z, '#5a3f26')); c.solidAdd(x + e, z, 0.3); }
      for (const face of [0, PI]) bigSign(x, 3.8, z + (face ? -0.1 : 0.1), face, 8, 1.4, name, null, '#2f5a30', '#f6efd8'); break; } }
  }
  function park(x0, z0, x1, z1) { greenPark((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, { own: true }); }
  function shotengai(x0, z0, x1, z1) {                                      // shops all round + a walking street of restaurants down the middle
    const cx = (x0 + x1) / 2;
    edge(x0, z0, x1, z1, 'n', ANY, 1, 3); edge(x0, z0, x1, z1, 's', ANY, 1, 3); edge(x0, z0, x1, z1, 'w', ANY, 1, 3); edge(x0, z0, x1, z1, 'e', ANY, 1, 3);
    const in0 = z0 + 26, in1 = z1 - 26;
    flatRect('pave', cx - 7, z0 + 11, cx + 7, z1 - 11, 0.09, '#d9b9a0', 3);
    edge(cx - 17, in0 - 11, cx - 7, in1 + 11, 'e', [...FOOD, ...CAFES, 15], 0, 2); edge(cx + 7, in0 - 11, cx + 17, in1 + 11, 'w', [...FOOD, ...CAFES, 13], 0, 2);
    for (let z = in0; z <= in1; z += 16) { add('solid', cx, z, B(15, 0.05, 0.05, cx, H + 5.2, z, '#222222')); for (let x = -5; x <= 5; x += 2) I.lantern.push({ x: cx + x, y: H + 4.7, z, ry: 0 }); }
    for (const z of [z0 + 13, z1 - 13]) bigSign(cx, 7.2, z, z < (z0 + z1) / 2 ? PI : 0, 15, 2.2, 'OLD MARKET', 'SHOPPING STREET', '#b3221c', '#ffffff');
    for (const [x0b, x1b] of [[x0 + 22, cx - 34], [cx + 34, x1 - 22]]) if (x1b - x0b > 24) towers(x0b, z0 + 34, x1b, z1 - 34, 4, 8, 0.2);
  }

  // ---------------------------------------------------------------- lots: what ground is free
  const occ = new Set(), CELL4 = 4, key4 = (i, j) => i * 8192 + j;
  // points of a turned rectangle, every ~4 m
  function footprint(cx, cz, w, d, ry, fn) {
    const nx = Math.max(1, Math.ceil(w / 3.5)), nz = Math.max(1, Math.ceil(d / 3.5));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const [x, z] = at(cx, cz, ry, -w / 2 + w * i / nx, -d / 2 + d * j / nz); if (fn(x, z) === false) return false; }
    return true;
  }
  const taken = (x, z) => occ.has(key4(Math.floor(x / CELL4), Math.floor(z / CELL4)));
  // exact lots (turned rectangles), so neighbours can stand wall to wall without ever overlapping
  const rects = new Map(), RC = 40, near = (cx, cz, r, fn) => { for (let i = Math.floor((cx - r) / RC); i <= Math.floor((cx + r) / RC); i++) for (let j = Math.floor((cz - r) / RC); j <= Math.floor((cz + r) / RC); j++) if (fn(i * 8192 + j) === false) return false; return true; };
  const rect = (cx, cz, w, d, ry) => ({ cx, cz, hw: w / 2, hd: d / 2, ux: Math.cos(ry), uz: -Math.sin(ry) });
  const apart = (a, b) => [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]].some(([x, z]) => Math.abs((b.cx - a.cx) * x + (b.cz - a.cz) * z) >= a.hw * Math.abs(a.ux * x + a.uz * z) + a.hd * Math.abs(a.ux * z - a.uz * x) + b.hw * Math.abs(b.ux * x + b.uz * z) + b.hd * Math.abs(b.ux * z - b.uz * x) - 0.05);
  const vacant = a => { const r = Math.hypot(a.hw, a.hd); return near(a.cx, a.cz, r, k => { const l = rects.get(k); if (l) for (const b of l) if (!apart(a, b)) return false; }); };
  const reserve = (cx, cz, w, d, ry = 0) => {
    const a = rect(cx, cz, w, d, ry); near(cx, cz, Math.hypot(a.hw, a.hd), k => { let l = rects.get(k); if (!l) rects.set(k, l = []); l.push(a); });
    footprint(cx, cz, w, d, ry, (x, z) => { occ.add(key4(Math.floor(x / CELL4), Math.floor(z / CELL4))); });
  };
  // is the lot free? if so sets H to its ground height, marks it and returns true
  function claim(cx, cz, w, d, ry = 0, spread = 1.8, road = 9.2) {
    let lo = 1e9, hi = -1e9;
    if (!vacant(rect(cx, cz, w, d, ry))) return false;
    if (!footprint(cx, cz, w, d, ry, (x, z) => { if (W.anyRoadDist(x, z, 14) < road || W.carveNear(x, z) > 0.15 || W.pavedAt(x, z) || W.parkAt(x, z)) return false; const h = W.terrainH(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); if (hi - lo > spread) return false; })) return false;
    H = lo + (hi - lo) * 0.5; reserve(cx, cz, w, d, ry); return true;
  }
  // a small piece of garden: the same rules as a lot, with the land looked up once per 2 m square (there are very many)
  const lands = new Map();
  const land = (x, z) => { const i = Math.floor(x / 2), j = Math.floor(z / 2), k = i * 16384 + j; let ok = lands.get(k);
    if (ok === undefined) { const px = i * 2 + 1, pz = j * 2 + 1; lands.set(k, ok = W.anyRoadDist(px, pz, 14) >= 9.4 && W.carveNear(px, pz) <= 0.15 && !W.pavedAt(px, pz) && !W.parkAt(px, pz)); }
    return ok; };
  function strip(cx, cz, w, d, ry) {
    if (!vacant(rect(cx, cz, w, d, ry))) return false;
    for (const [lx, lz] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { const [x, z] = at(cx, cz, ry, lx, lz); if (!land(x, z)) return false; }
    reserve(cx, cz, w, d, ry); return true;
  }
  // nearest free axis-aligned lot to a wanted spot
  function findLot(px, pz, w, d, spread = 2.6, reach = 260) {
    for (let r = 0; r <= reach; r += 12) for (let a = 0; a < 6.28; a += r ? 12 / r : 7) { const x = Math.round(px + r * Math.cos(a)), z = Math.round(pz + r * Math.sin(a)); if (claim(x, z, w, d, 0, spread, 10.5)) return [x, z]; }
    return null;
  }
  for (const g of W.GARAGES) reserve(g.cx, g.cz, 56, 56);
  reserve(W.PROMENADE.x, W.PROMENADE.z, W.PROMENADE.hl * 2 + 6, W.PROMENADE.hw * 2 + 3);
  for (const p of W.PADS) reserve(p.x, p.z, p.r * 2 + 8, p.r * 2 + 8);
  reserve(W.PLAZA.x, W.PLAZA.z, W.PLAZA.r * 2 + 6, W.PLAZA.r * 2 + 6);
  reserve((W.AIRFIELD.x0 + W.AIRFIELD.x1) / 2, (W.AIRFIELD.z0 + W.AIRFIELD.z1) / 2, W.AIRFIELD.x1 - W.AIRFIELD.x0, W.AIRFIELD.z1 - W.AIRFIELD.z0);

  const flatAt = (x, z, w, d, y, col, mat = 'flat') => add(mat, x, z, boxFaces(w, 0.1, d, [2], 1 / 8, col).translate(x, y, z));
  // paving that follows the ground: tiles of 10 m
  function pad(x0, z0, x1, z1, mat, col) {
    const nx = Math.ceil((x1 - x0) / 10), nz = Math.ceil((z1 - z0) / 10), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + 0.5) * w, z = z0 + (j + 0.5) * d; if (W.anyRoadDist(x, z, 12) < 10 || W.carve(x, z) > 0.1) continue; flatAt(x, z, w, d, W.terrainH(x, z) + 0.02, col, mat); }
  }

  // ---------------------------------------------------------------- malls first: they need the most room
  for (const m of W.MALLS) {
    const x0 = m.x - W.MALL_W / 2, x1 = m.x + W.MALL_W / 2, z0 = m.z - W.MALL_D / 2 + 4, z1 = m.z + W.MALL_D / 2;
    let hi = -1e9, lo = 1e9; for (let x = x0; x <= x1; x += 8) for (let z = z0; z <= z1; z += 8) { const h = W.terrainH(x, z); hi = Math.max(hi, h); lo = Math.min(lo, h); }
    H = (hi + lo) / 2; reserve(m.x, (z0 + z1) / 2, x1 - x0, z1 - z0);
    mall(x0, z0, x1, z1, m.name.toUpperCase());
  }

  // ---------------------------------------------------------------- roundabout centres
  Object.entries(W.ROUNDABOUTS).forEach(([name, [x, z, r]]) => {
    H = W.terrainH(x, z); reserve(x, z, (r - 6) * 1.6, (r - 6) * 1.6);
    const add1 = (mat, g) => add(mat, x, z, g), R1 = Math.max(7, r * 0.22);
    add1('lawn', paint(new THREE.CircleGeometry(r - 8, 32).rotateX(-PI / 2).translate(x, H + 0.12, z), '#ffffff'));
    add1('solid', CYL(R1, R1 + 0.6, 1, 28, x, H + 0.5, z, '#d6cfbd')); add('water', x, z, CYL(R1 - 0.7, R1 - 0.7, 0.12, 28, x, H + 1.03, z, '#ffffff'));
    if (name === 'central' || name === 'strip') { add1('solid', CYL(1.1, 2.2, 34, 4, x, H + 17, z, '#e8e2d2')); add1('solid', CYL(0.01, 1.2, 4, 4, x, H + 36, z, '#e0b43a')); }
    else { add1('solid', CYL(0.9, 1.4, 6, 10, x, H + 3.5, z, '#cfc8b8')); add1('solid', paint(new THREE.IcosahedronGeometry(2.2, 0).translate(x, H + 8, z), name === 'port' ? '#2f6d8f' : '#c8663a')); }
    c.solidAdd(x, z, R1 + 0.7);
    for (let a = 0; a < 6.28; a += PI / 6) (name === 'resort' ? I.palm : I.sakura).push({ x: x + Math.cos(a) * (r - 14), y: H, z: z + Math.sin(a) * (r - 14), ry: a, sx: 0.6 });
  });

  // ---------------------------------------------------------------- attractions
  const spot = id => W.SPOTS.find(s => s.id === id);
  const ground = s => { H = W.terrainH(s.x, s.z); reserve(s.x, s.z, s.r * 1.5, s.r * 1.5); return [s.x, s.z, (mat, g) => add(mat, s.x, s.z, g)]; };
  { const [x, z, a1] = ground(spot('park'));                   // fun park: ferris wheel, carousel, tents
    const wheel = (g, col) => a1('solid', paint(g.translate(x, H + 30, z), col));
    wheel(new THREE.TorusGeometry(25, 0.5, 8, 48), '#ff4fa0'); wheel(new THREE.TorusGeometry(17, 0.3, 8, 40), '#ffd23f');
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; a1('solid', paint(new THREE.BoxGeometry(0.3, 25, 0.3).translate(0, 12.5, 0).rotateZ(a).translate(x, H + 30, z), '#f4f4f4'));
      a1('solid', B(3.2, 2.6, 2.6, x - Math.sin(a) * 25, H + 30 + Math.cos(a) * 25 - 1.6, z, ['#e63946', '#2a9d8f', '#f4a261', '#457b9d'][i % 4])); }
    for (const s of [-1, 1]) for (const k of [-1, 1]) { a1('solid', paint(new THREE.BoxGeometry(0.9, 33, 0.9).translate(0, 16.5, 0).rotateZ(k * 0.36).translate(x + k * 11.6, H, z + s * 2.4), '#9aa0a8')); c.solidAdd(x + k * 11.6, z + s * 2.4, 0.8); }
    for (const [dx, dz, col] of [[-45, 25, '#e63946'], [-45, -25, '#2a9d8f'], [45, 28, '#f4a261'], [45, -25, '#7b2d8b'], [0, 45, '#457b9d']]) { a1('solid', CYL(6.5, 6.5, 3, 12, x + dx, H + 1.5, z + dz, '#f4ead2')); a1('solid', CYL(0.2, 8, 5, 12, x + dx, H + 5.5, z + dz, col)); c.solidAdd(x + dx, z + dz, 6.5); }
    bigSign(x, 6, z + 62, 0, 30, 5, 'FUN PARK', 'OPEN EVERY DAY', '#7b2d8b', '#fff06a'); }
  { const [x, z, a1] = ground(spot('stadium'));                // stadium: pitch, stands, floodlights
    a1('lawn', paint(new THREE.CircleGeometry(48, 40).rotateX(-PI / 2).scale(1.4, 1, 0.9).translate(x, H + 0.1, z), '#9be07a'));
    for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2; if (i % 20 < 2) continue; const px = x + Math.cos(a) * 80, pz = z + Math.sin(a) * 56, ry = Math.atan2(-Math.cos(a) * 56, -Math.sin(a) * 80);
      for (let k = 0; k < 4; k++) { const [sx, sz] = at(px, pz, ry, 0, -k * 3); a1('solid', B(12, 2.4 + k * 2.4, 3, 0, 0, 0, k % 2 ? '#d9dde1' : '#2f6d8f').rotateY(ry).translate(sx, H + 1.2 + k * 1.2, sz)); }
      c.solidAdd(px, pz, 6); }
    for (const [dx, dz] of [[-88, -62], [88, -62], [-88, 62], [88, 62]]) { a1('solid', B(1.2, 34, 1.2, x + dx, H + 17, z + dz, '#9aa0a8')); a1('solid', B(7, 3.5, 1.2, x + dx, H + 35, z + dz, '#fff6c4')); c.solidAdd(x + dx, z + dz, 0.9); }
    bigSign(x, 14, z + 70, 0, 34, 4.5, 'CITY STADIUM', null, '#101418', '#ffffff'); }
  { const [x, z, a1] = ground(spot('turbines'));               // wind turbines
    for (const [dx, dz] of [[-70, -20], [0, 30], [70, -35], [30, -75], [-35, 70]]) { H = W.terrainH(x + dx, z + dz);
      a1('solid', CYL(0.9, 1.9, 52, 12, x + dx, H + 26, z + dz, '#f4f5f7')); a1('solid', B(2.4, 2.4, 6, x + dx, H + 52.5, z + dz, '#e9ecef'));
      for (let k = 0; k < 3; k++) a1('solid', paint(new THREE.BoxGeometry(1.7, 24, 0.25).translate(0, 12, 0).rotateZ(k * PI * 2 / 3 + dx).translate(x + dx, H + 52.5, z + dz + 3.3), '#ffffff'));
      c.solidAdd(x + dx, z + dz, 1.9); } }
  { const [x, z, a1] = ground(spot('quarry'));                 // quarry: stone piles, a crane, trucks
    for (let i = 0; i < 26; i++) { const px = x + R(-55, 55), pz = z + R(-55, 55), r = R(3, 9); if (W.anyRoadDist(px, pz, 20) < r + 9) continue; H = W.terrainH(px, pz); a1('solid', paint(new THREE.ConeGeometry(r, r * 0.8, 7).translate(px, H + r * 0.4, pz), pick(['#9a938a', '#b3a690', '#7f7a73']))); c.solidAdd(px, pz, r * 0.8); }
    H = W.terrainH(x, z); a1('solid', B(2, 28, 2, x, H + 14, z, '#e8b53a')); a1('solid', B(30, 1.4, 1.4, x + 9, H + 28, z, '#e8b53a')); a1('solid', B(0.15, 12, 0.15, x + 22, H + 22, z, '#222222')); c.solidAdd(x, z, 1.6); }
  { const [x, z, a1] = ground(spot('barns'));                  // big farm: red barns, silos, bales
    for (const [dx, dz] of [[-30, -18], [5, -22], [-18, 20]]) { a1('solid', B(20, 8, 13, x + dx, H + 4, z + dz, '#a8442f')); for (const s of [-1, 1]) a1('solid', B(21, 0.4, 8.4, 0, 0, 0, '#3d2a1c').rotateX(s * 0.62).translate(x + dx, H + 10, z + dz + s * 3.3)); a1('solid', B(5, 5, 0.2, x + dx, H + 2.5, z + dz + 6.6, '#f4f4f0')); c.solidBox(x + dx, z + dz, 10, 6.5); }
    for (const [dx, dz] of [[30, -10], [38, 4], [28, 18]]) { a1('solid', CYL(5, 5, 18, 16, x + dx, H + 9, z + dz, '#d9d4c6')); a1('solid', CYL(0.1, 5.2, 4, 16, x + dx, H + 20, z + dz, '#8a9199')); c.solidAdd(x + dx, z + dz, 5); }
    for (let i = 0; i < 18; i++) { const px = x + R(-40, 40), pz = z + R(34, 48); a1('solid', CYL(1.1, 1.1, 1.8, 12, 0, 0, 0, '#d8b455').rotateZ(PI / 2).translate(px, H + 1.1, pz)); c.solidAdd(px, pz, 1.1); } }
  { const [x, z, a1] = ground(spot('lighthouse'));
    a1('solid', CYL(3, 4.6, 30, 16, x, H + 15, z, '#f4f4f0')); for (const h of [7, 17]) a1('solid', CYL(4.3 - h * 0.053, 4.36 - h * 0.05, 4, 16, x, H + h, z, '#d2362a')); a1('solid', CYL(4, 4, 0.6, 16, x, H + 30.3, z, '#23262b')); a1('solid', CYL(2.2, 2.2, 3.4, 12, x, H + 32.2, z, '#ffe9a8')); a1('solid', CYL(0.1, 3, 3, 16, x, H + 35.4, z, '#d2362a')); c.solidAdd(x, z, 4.6); }
  { const [x, z, a1] = ground(spot('castle'));                 // castle: walls with four towers, a keep
    for (const [dx, dz, w, d] of [[0, -30, 60, 3.5], [0, 30, 60, 3.5], [-30, 0, 3.5, 60], [30, 0, 3.5, 60]]) { a1('solid', B(w, 12, d, x + dx, H + 5, z + dz, '#a59f94')); c.solidBox(x + dx, z + dz, w / 2, d / 2); for (let k = -26; k <= 26; k += 5) a1('solid', B(2.4, 1.6, 2.4, x + dx + (w > d ? k : 0), H + 11.8, z + dz + (w > d ? 0 : k), '#a59f94')); }
    for (const dx of [-30, 30]) for (const dz of [-30, 30]) { a1('solid', CYL(6, 6.6, 22, 14, x + dx, H + 10, z + dz, '#b3ada1')); a1('solid', CYL(0.2, 7.4, 10, 14, x + dx, H + 26, z + dz, '#8f4636')); c.solidAdd(x + dx, z + dz, 6.6); }
    a1('solid', B(24, 24, 20, x, H + 11, z, '#b9b3a6')); a1('solid', CYL(0.2, 17, 12, 4, 0, 0, 0, '#8f4636').rotateY(PI / 4).translate(x, H + 29, z)); a1('solid', B(7, 8, 0.4, x, H + 4, z + 31.9, '#4a3020')); c.solidBox(x, z, 12, 10); }
  { const [x, z, a1] = ground(spot('oasis'));                  // oasis: a pool ringed by palms, tents
    add('water', x, z, CYL(26, 26, 0.14, 32, x, H + 0.12, z, '#ffffff')); a1('solid', CYL(28, 29, 0.16, 32, x, H + 0.02, z, '#7fb05a'));
    for (let i = 0; i < 46; i++) { const a = R(0, 6.28), r = R(28, 50), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (W.anyRoadDist(px, pz, 14) < 10) continue; I.palm.push({ x: px, y: W.terrainH(px, pz) - 0.2, z: pz, ry: a, sx: R(0.8, 1.3) }); c.solidAdd(px, pz, 0.35); }
    for (const [dx, dz, col] of [[-48, 18, '#d6322c'], [44, 30, '#2160c4'], [30, -48, '#e8b53a']]) { a1('solid', CYL(0.2, 5, 4, 4, x + dx, H + 2, z + dz, col)); c.solidAdd(x + dx, z + dz, 3.4); } }
  { const [x, z, a1] = ground(spot('golf'));                   // golf: greens with flags, clubhouse
    pad(x - 70, z - 70, x + 70, z + 70, 'lawn', '#d6ffb0');
    for (let i = 0; i < 9; i++) { const px = x + R(-60, 60), pz = z + R(-60, 40); if (W.anyRoadDist(px, pz, 14) < 12) continue; const h = W.terrainH(px, pz); a1('solid', CYL(5, 5, 0.1, 18, px, h + 0.12, pz, '#8fd45f')); a1('solid', B(0.12, 2.6, 0.12, px, h + 1.3, pz, '#eeeeee')); a1('solid', B(1.1, 0.7, 0.05, px + 0.6, h + 2.3, pz, '#e63946')); }
    H = W.terrainH(x, z + 55); shop(x, z + 55, 0, 22, 3, 1); bigSign(x, 8, z + 61, 0, 14, 2.2, 'GOLF CLUB', null, '#1f6f50', '#ffffff'); }
  { const [x, z, a1] = ground(spot('central'));                // the middle of the city already has its roundabout monument
    void x; void z; void a1; }
  { const s = spot('pier'); let edgeX = s.x; while (W.seaward(edgeX, s.z) > -3 && edgeX < s.x + 160) edgeX += 4; while (W.seaward(edgeX, s.z) < -3 && edgeX > s.x - 160) edgeX -= 4;
    const len = 90, deckY = 2.2; H = 0;
    add('solid', edgeX, s.z, B(len + 14, 0.4, 7, edgeX - len / 2 + 7, deckY, s.z, '#c8a070')); add('solid', edgeX, s.z, B(18, 0.4, 20, edgeX - len, deckY, s.z, '#c8a070'));
    for (let k = 0; k <= len; k += 9) for (const side of [-1, 1]) add('solid', edgeX, s.z, CYL(0.28, 0.28, 9, 6, edgeX - k, deckY - 4.4, s.z + side * 3, '#6b4a2b'));
    add('solid', edgeX, s.z, B(8, 4, 8, edgeX - len, deckY + 2.2, s.z, '#ff8a65')); add('solid', edgeX, s.z, CYL(0.2, 6.5, 3, 4, edgeX - len, deckY + 5.7, s.z, '#2f3338')); }

  // ---------------------------------------------------------------- the airfield: hangars, planes, a control tower
  { H = W.ground(2000, 2295);
    flatAt((W.AIRFIELD.x0 + W.AIRFIELD.x1) / 2, (W.AIRFIELD.z0 + W.AIRFIELD.z1) / 2, W.AIRFIELD.x1 - W.AIRFIELD.x0, W.AIRFIELD.z1 - W.AIRFIELD.z0, H + 0.03, '#6a6d73');
    for (let x = W.AIRFIELD.x0 + 20; x < W.AIRFIELD.x1 - 20; x += 40) flatAt(x, 2295, 18, 0.9, H + 0.1, '#f4f4f0');
    for (let x = 1700; x <= 2300; x += 150) { if (!claim(x, 2215, 46, 30, 0, 4, 10)) continue; add('solid', x, 2215, CYL(15, 15, 44, 18, 0, 0, 0, '#c9ced4').rotateZ(PI / 2).translate(x, H, 2215)); add('solid', x, 2215, B(30, 8, 0.4, x, H + 4, 2230.3, '#4a4f57')); c.solidBox(x, 2215, 22, 15); }
    H = W.ground(2000, 2330);
    const plane = (px, pz, col) => { const a1 = (g) => add('solid', px, pz, g); a1(CYL(1.5, 1.5, 17, 10, 0, 0, 0, '#f4f5f7').rotateZ(PI / 2).translate(px, H + 2.6, pz)); a1(B(3.4, 0.3, 22, px, H + 2.4, pz, col)); a1(B(2, 4, 0.3, px - 7.6, H + 4.6, pz, col)); a1(B(2, 0.25, 8, px - 7.6, H + 3, pz, col)); a1(CYL(0.01, 1.5, 3, 10, 0, 0, 0, '#f4f5f7').rotateZ(-PI / 2).translate(px + 10, H + 2.6, pz)); c.solidBox(px, pz, 9, 1.6); c.solidBox(px, pz, 1.7, 11); };
    plane(1750, 2300, '#d6322c'); plane(2150, 2308, '#2160c4');
    if (claim(2400, 2220, 12, 12, 0, 4, 10)) { add('solid', 2400, 2220, CYL(3, 3.6, 22, 12, 2400, H + 11, 2220, '#d9dde1')); add('glass', 2400, 2220, boxFaces(10, 5, 10, [0, 1, 4, 5], 1 / 16, '#a8d4ee').translate(2400, H + 24.5, 2220)); add('solid', 2400, 2220, B(11, 0.8, 11, 2400, H + 27.4, 2220, '#8a9199')); c.solidAdd(2400, 2220, 3.6); } }

  // ---------------------------------------------------------------- one-off big places
  const mainPts = []; for (let i = 0; i < W.ROAD.N; i += 2) mainPts.push({ x: W.ROAD.X[i], z: W.ROAD.Z[i], tx: W.ROAD.TX[i], tz: W.ROAD.TZ[i], s: i * W.ROAD.ds });
  const streets = [mainPts, ...W.SIDE_ROADS.filter((_, i) => !['ring', 'track', 'local'].includes(W.SIDE_ROADS.kinds[i])), ...W.SIDE_ROADS.filter((_, i) => W.SIDE_ROADS.kinds[i] === 'ring'), ...W.SIDE_ROADS.filter((_, i) => W.SIDE_ROADS.kinds[i] === 'local')];
  // everything standing off the road gets a way in: the shortest clear run from a lot to a street, laid as asphalt
  function access(cx, cz, w, d, reach = 48) {
    let best = null;
    for (let a = 0; a < 16; a++) { const dx = Math.cos(a * PI / 8), dz = Math.sin(a * PI / 8), edge = Math.min(Math.abs(dx) > 0.01 ? w / 2 / Math.abs(dx) : 1e9, Math.abs(dz) > 0.01 ? d / 2 / Math.abs(dz) : 1e9);
      for (let t = edge; t < edge + reach && (!best || t - edge < best.len); t += 2) { const x = cx + dx * t, z = cz + dz * t;
        if (W.anyRoadDist(x, z, 14) < 6.5) { best = { len: t - edge, from: [cx + dx * (edge - 3), cz + dz * (edge - 3)], to: [x, z] }; break; }
        if ((t > edge + 2 && taken(x, z)) || W.carve(x, z) > 0.1 || W.parkAt(x, z)) break; } }
    return best;
  }
  function driveway([ax, az], [bx, bz], wide = 4.2) {
    const len = Math.hypot(bx - ax, bz - az); if (len < 1) return;
    reserve((ax + bx) / 2, (az + bz) / 2, wide, len, Math.atan2(bx - ax, bz - az)); const n = Math.ceil(len / 3), nx = -(bz - az) / len * wide / 2, nz = (bx - ax) / len * wide / 2;
    for (let k = 0; k < n; k++) { const p = t => [ax + (bx - ax) * t, az + (bz - az) * t], [x0, z0] = p(k / n), [x1, z1] = p((k + 1) / n);
      const v = [[x0 - nx, z0 - nz], [x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz]].map(([x, z]) => [x, W.terrainH(x, z) + 0.08, z]), tri = [v[0], v[1], v[2], v[0], v[2], v[3]];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(q => [q[0] / 8, q[2] / 8]), 2)); g.computeVertexNormals(); add('drive', x0, z0, paint(g, '#e8e8ea')); }
  }
  const civic = [];                                                        // public places, for the map
  // A big place always stands on a street, inside a town, with its front to the road. w = frontage, d = depth.
  // face: which way the building's builder points its front (radians); null = it can be turned any way.
  const frontages = []; for (const road of streets) for (let i = 0; i < road.length; i += 3) frontages.push(road[i]);
  function onStreet(px, pz, w, d, face) {
    const near = frontages.filter(p => (p.x - px) ** 2 + (p.z - pz) ** 2 < 420 ** 2).sort((a, b) => ((a.x - px) ** 2 + (a.z - pz) ** 2) - ((b.x - px) ** 2 + (b.z - pz) ** 2));
    for (const spread of [1.6, 3]) for (const p of near) for (const side of [-1, 1]) {
      const l = Math.hypot(p.tx, p.tz) || 1, nx = -p.tz / l * side, nz = p.tx / l * side;
      let ry = Math.atan2(-nx, -nz), x = p.x + nx * (10.8 + d / 2), z = p.z + nz * (10.8 + d / 2), cw = w, cd = d, cry = ry;
      if (face !== null) {                       // builders that only work square to the map: take streets that run that way
        const q = Math.round(ry / (PI / 2)) * (PI / 2); if (Math.abs(Math.sin(ry - q)) > 0.2 || Math.cos(q - face) < 0.9) continue;
        ry = q; cry = 0; if (Math.abs(Math.sin(face)) > 0.5) { cw = d; cd = w; }
        x = p.x - Math.sin(q) * (12.5 + d / 2); z = p.z - Math.cos(q) * (12.5 + d / 2);
      }
      const district = W.districtAt(x, z); if (!district || district.kind === 'airfield') continue;
      if (claim(x, z, cw, cd, cry, spread, 9.4)) return { x, z, ry, road: [p.x + nx * 5, p.z + nz * 5], door: [x - nx * (d / 2 - 1), z - nz * (d / 2 - 1)] };
    }
    return null;
  }
  // w is along the street and d away from it
  const once = (px, pz, w, d, face, fn, type, name, wide = 6) => { const p = onStreet(px, pz, w, d, face); if (!p) return; fn(p.x, p.z, p.ry); driveway(p.door, p.road, wide); if (type) civic.push({ type, name, x: p.x, z: p.z }); };
  for (const [x, z] of [[760, -520], [-950, -330], [620, 1330], [1950, 920]]) once(x, z, 64, 60, null, school, 'school', 'Harbour School', 8);
  for (const [x, z] of [[-330, -250], [380, -300], [-640, -420], [700, 480], [620, 1290], [1880, 880], [-2250, 380]]) once(x, z, 32, 26, null, bank, 'bank', 'Harbour Bank', 12);
  for (const [x, z] of [[500, -330], [-750, 330], [700, 1330], [2000, -1850]]) once(x, z, 70, 84, -PI / 2, (px, pz) => supermarket(px - 42, pz - 35, px + 42, pz + 35));
  for (const [x, z] of [[180, 540], [-420, -140], [1850, 950]]) once(x, z, 58, 40, PI, (px, pz) => cinema(px, pz + 2), 'fun', 'Cinema');
  for (const [x, z] of [[-90, -560], [820, -40], [-860, 640], [330, 1000], [1900, -1860], [-2300, 450], [-600, -1330], [1500, 900], [-520, 1320]]) once(x, z, 48, 44, 0, (px, pz) => gasStation(px, pz + 2), 'fuel', 'Drive Oil station', 14);
  for (const [x, z] of [[420, -120], [-520, 700], [650, -620], [-780, -880], [2000, 900], [-2300, 600], [450, 1250]]) once(x, z, 28, 36, 0, (px, pz) => konbini(px, pz - 6), null, null, 10);
  for (const [x, z] of [[860, 560], [-60, 1000]]) once(x, z, 46, 34, PI, (px, pz) => showroom(px, pz));
  for (const [x, z] of [[170, -380], [-180, -400], [440, 700], [-2200, 330], [-900, -150]]) { const p = findLot(x, z, 70, 70); if (!p) continue; park(p[0] - 35, p[1] - 35, p[0] + 35, p[1] + 35); const way = access(p[0], p[1], 70, 70, 90); if (way) driveway(way.from, way.to, 3); }

  // ---------------------------------------------------------------- homes
  const MODELS = houseModels(), homes = MODELS.map(m => m.geo), SETS = {};
  MODELS.forEach((m, i) => (SETS[m.set] ||= []).push(i));
  const LOT = 12.2, lastHomes = [];                      // every house lot is this wide, so neighbours' fences meet
  // a strip of ground laid on the slope (driveways, front paths, lawns)
  const drape = (mat, cx, cz, ry, lx, lz, w, d, col) => { const g = paint(new THREE.PlaneGeometry(w, d, 1, 3).rotateX(-PI / 2).translate(lx, 0, lz).rotateY(ry).translate(cx, 0, cz), col), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, W.terrainH(p.getX(i), p.getZ(i)) + 0.07); add(mat, cx, cz, g); };
  const homeAt = homes.map(() => []), villas = [villaGeo('#f6f1e6', '#8f4636'), villaGeo('#e9d9bd', '#3b4654'), villaGeo('#dfe6ea', '#2f3338')], villaAt = villas.map(() => []);
  const plots = [], driveCars = [];
  const HOUSE_TINTS = [0xffffff, 0xffffff, 0xf1ece2, 0xe8eef3, 0xfff0e2, 0xe9efe2, 0xf3e8e6];
  // the strip in front of a lot, as deep as the street leaves room for
  function frontStrip(mx, mz, ry, w, from, to) {
    for (const zf of [to, to - 1.2, from + 1.4]) {
      const [x, z] = at(mx, mz, ry, 0, (from + zf) / 2), a = rect(x, z, w - 0.3, zf - from, ry);
      if (vacant(a) && footprint(x, z, w - 0.3, zf - from, ry, (px, pz) => W.anyRoadDist(px, pz, 14) >= 8.4)) { reserve(x, z, w - 0.3, zf - from, ry); return zf; }
    }
    return from;
  }
  function home(cx, cz, ry, kind) {
    const set = SETS[kind === 'ski' || kind === 'desert' || kind === 'resort' ? kind : 'town'];
    let k = pick(set); for (let n = 0; n < 6 && lastHomes.includes(k); n++) k = pick(set);        // never the same house as next door
    const garage = MODELS[k].garage, off = garage ? 1.65 : 0, [mx, mz] = at(cx, cz, ry, off, 0);     // the middle of the lot
    let rear = 0;
    for (const back of [-8.5, -4.6]) { const [x, z] = at(mx, mz, ry, 0, (back + 4.6) / 2); if (claim(x, z, LOT, 4.6 - back, ry, 2.8, 8.8)) { rear = back; break; } }
    if (!rear) return false;
    lastHomes.push(k); if (lastHomes.length > 3) lastHomes.shift();
    const y = H, front = frontStrip(mx, mz, ry, LOT, 4.6, 7.6); H = y;
    homeAt[k].push({ x: cx, y: H - 0.2, z: cz, ry, c: pick(HOUSE_TINTS) }); solidRect(cx, cz, 8, 7, ry);
    const door = MODELS[k].door;
    plots.push({ mx, mz, ry, w: LOT, rear, front, side: 4.6, house: -3.5, door: door - off, drive: garage ? 5.65 - off : null, kind: W.districtAt(cx, cz, 1.12)?.kind || 'village' });
    if (garage) { const [gx, gz] = at(cx, cz, ry, 5.65, -0.3); solidRect(gx, gz, 3.3, 5.8, ry); drape('lot', cx, cz, ry, 5.65, 5.4, 2.9, 5.8, '#c9cbcf'); }
    drape('pave', cx, cz, ry, door, 5.95, 1.3, 4.7, '#e4ded2');
    { const [x, z] = at(cx, cz, ry, door - 1.4, 7.9); I.mailbox.push({ x, y: W.terrainH(x, z), z, ry }); }
    if (garage && rnd() < 0.65) { const [px, pz] = at(cx, cz, ry, 5.65, 5.6); driveCars.push({ x: px, y: W.terrainH(px, pz) + 0.09, z: pz, yaw: ry + (rnd() < 0.75 ? PI : 0) }); }
    return true;
  }
  function villa(cx, cz, ry) {
    if (!claim(cx, cz, 18, 16, ry, 2.4)) return false; const k = (rnd() * 3) | 0; villaAt[k].push({ x: cx, y: H + 0.1, z: cz, ry }); solidRect(cx, cz, 11, 11, ry);
    const y = H, front = frontStrip(cx, cz, ry, 18, 8, 9.6); H = y;
    plots.push({ mx: cx, mz: cz, ry, w: 18, rear: -8, front, side: 8, house: -8, door: 0.5, drive: 5.7, villa: true, kind: 'villas' }); return true;
  }
  function tallOne(cx, cz, w, floors, kind) { if (!claim(cx, cz, w + 4, w + 4, 0, 2.6, 10)) return false; tower(cx, cz, w, w, floors, kind); return true; }
  const NEON = ['LUCKY STAR', 'GOLDEN SANDS', 'MIRAGE', 'ROYAL FLUSH', 'NEON PALMS', 'JACKPOT', 'DIAMOND', 'OASIS CLUB', 'STARLIGHT', 'CASINO ROYAL'];
  let neon = 0;
  function casino(cx, cz, w, floors) {
    if (!tallOne(cx, cz, w, floors, rnd() < 0.7 ? 'glass' : 'apt')) return false;
    const a1 = (mat, g) => add(mat, cx, cz, g), col = pick(['#ff2bd6', '#00e5ff', '#ffd400', '#7dff3a', '#ff3b30']);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) a1('neon', B(0.5, floors * 3.6, 0.5, cx + dx * (w / 2 + 0.4), H + floors * 1.8 + 5, cz + dz * (w / 2 + 0.4), col));
    a1('neon', B(w + 3, 0.5, w + 3, cx, H + 5.3, cz, col));
    if (neon < 14) { const name = NEON[neon % NEON.length]; neon++; for (const s of [-1, 1]) bigSign(cx + s * (w / 2 + 1.6), 12, cz, s * PI / 2, w + 2, 4.4, name, null, '#160a24', col); }
    return true;
  }
  const LINES = 7;                                   // how many shipping lines' containers there are (containers.js)
  // a port warehouse: ribbed metal on a concrete base under a low pitched roof; the road side has the doors
  let stores = 0;
  function warehouse(cx, cz, ry) {
    if (!claim(cx, cz, 30, 20, ry, 2.4, 10)) return false;
    const [wall, trim, roof] = pick([['#b9bfc3', '#3f6188', '#7d858c'], ['#c9bda6', '#7d4a35', '#8a8780'], ['#9fb0b8', '#e4e6e4', '#6d767e'], ['#d6d3ca', '#4f7058', '#8c9197'], ['#a4705a', '#d9d2c2', '#75787c']]);
    const W2 = 14, D2 = 9, EAVE = 7, RISE = 1.9, slope = Math.atan(RISE / D2), run = Math.hypot(D2 + 0.45, (D2 + 0.45) * RISE / D2);
    const part = (w, h, d, x, y, z, col, mat = 'solid') => add(mat, cx, cz, place(B(w, h, d, 0, 0, 0, col), cx, cz, ry, x, y, z));
    part(W2 * 2, EAVE, D2 * 2, 0, EAVE / 2, 0, wall);
    part(W2 * 2 + 0.16, 1.1, D2 * 2 + 0.16, 0, 0.55, 0, '#8f908c');                                   // concrete base
    for (let x = -W2 + 0.7; x < W2; x += 1.4) for (const z of [-D2 - 0.04, D2 + 0.04]) part(0.12, EAVE - 1.1, 0.1, x, 1.1 + (EAVE - 1.1) / 2, z, wall, 'fine');   // the ribs of the sheeting
    for (let z = -D2 + 0.7; z < D2; z += 1.4) for (const x of [-W2 - 0.04, W2 + 0.04]) part(0.1, EAVE - 1.1, 0.12, x, 1.1 + (EAVE - 1.1) / 2, z, wall, 'fine');
    // gable ends: a flat triangle over each side wall
    for (const x of [-W2 + 0.1, W2 - 0.1]) add('solid', cx, cz, place(CYL(1, 1, 0.2, 3, 0, 0, 0, wall).rotateZ(PI / 2).rotateX(-PI / 2).scale(1, RISE / 1.5, D2 / 0.866), cx, cz, ry, x, EAVE + RISE / 3, 0));
    for (const side of [1, -1]) {
      const z = side * (D2 + 0.45) / 2, y = EAVE + RISE - Math.abs(z) * RISE / D2 + 0.09, tilt = g => place(g.rotateX(side * slope), cx, cz, ry, 0, y, z);
      add('solid', cx, cz, tilt(B(W2 * 2 + 0.9, 0.14, run, 0, 0, 0, roof)));
      for (let x = -W2; x <= W2 + 0.1; x += 2) add('fine', cx, cz, place(B(0.1, 0.09, run, 0, 0, 0, '#5d646b').rotateX(side * slope), cx, cz, ry, x, y + 0.11, z));
      for (const x of [-8, 0, 8]) add('fine', cx, cz, place(B(1.5, 0.05, run * 0.5, 0, 0, 0, '#cfdde2').rotateX(side * slope), cx, cz, ry, x + 1, y + 0.14, z));   // skylights
      part(W2 * 2 + 0.9, 0.18, 0.2, 0, EAVE + 0.02, side * (D2 + 0.45), trim);                       // gutter
      for (const x of [-W2 + 0.25, W2 - 0.25]) part(0.14, EAVE, 0.14, x, EAVE / 2, side * (D2 + 0.14), '#5d646b', 'fine');
    }
    part(W2 * 2 + 0.9, 0.16, 0.5, 0, EAVE + RISE + 0.2, 0, '#5d646b');                                 // ridge cap
    for (const x of [-6, 6]) part(1, 0.7, 1, x, EAVE + RISE + 0.5, 0, '#9aa1a7');                      // vents
    // the road side: roller doors in frames with their slats, a canopy over them, a door for people
    for (const x of [-8.4, -1.6, 5.2]) {
      part(4.6, 4.5, 0.12, x, 2.25, D2 + 0.08, '#7b848c');
      for (let y = 0.35; y < 4.4; y += 0.36) part(4.6, 0.05, 0.06, x, y, D2 + 0.16, '#4f575f', 'fine');
      for (const dx of [-2.45, 2.45]) { part(0.3, 4.8, 0.3, x + dx, 2.4, D2 + 0.12, trim); part(0.22, 1, 0.22, x + dx, 0.5, D2 + 0.55, '#d9b428', 'fine'); }
      part(5.2, 0.3, 0.3, x, 4.65, D2 + 0.12, trim);
    }
    part(20.4, 0.14, 1.5, -1.6, 5.05, D2 + 0.75, trim);
    part(1.3, 2.4, 0.14, 11, 1.2, D2 + 0.09, trim); part(1.9, 0.1, 0.8, 11, 2.7, D2 + 0.4, '#5d646b');
    for (const x of [9.6, 12.4]) part(1.2, 1, 0.1, x, 4, D2 + 0.08, '#2c4256');
    for (const x of [-W2 - 0.1, W2 + 0.1]) { for (const z of [-5, 0, 5]) { part(0.1, 0.9, 2.4, x, 5.6, z, '#2c4256'); part(0.16, 0.08, 2.5, x, 5.1, z, '#d9dcda', 'fine'); } part(0.12, 2.3, 1.2, x, 1.15, -6.5, trim); }
    for (let x = -11.5; x <= 11.5; x += 4.6) { part(2.4, 0.8, 0.1, x, 5.95, -D2 - 0.08, '#2c4256'); part(2.5, 0.08, 0.16, x, 5.5, -D2 - 0.1, '#d9dcda', 'fine'); }
    add('store' + (stores++ % STORES.length), cx, cz, place(new THREE.PlaneGeometry(11, 1.25), cx, cz, ry, -1.6, 6.05, D2 + 0.14));
    solidRect(cx, cz, 28, 18, ry); return true;
  }
  function containers(cx, cz) {
    if (!claim(cx, cz, 22, 18, 0, 2, 10)) return false;
    // five rows of two, stacked one to three high; a stack leans a hand's width and a box may be turned doors-about
    for (let k = 0; k < 4; k++) { const n = 1 + ((rnd() * 3) | 0); for (let i = 0; i < n * 2; i++) if (rnd() < 0.85 || i < 2) rnd(); }   // the town's dice are rolled as before, so the rest of it stays where it was
    let s = Math.abs(Math.round(cx * 31 + cz * 17)) % 2147483646 + 1; const roll = () => (s = (s * 16807) % 2147483647) / 2147483647; roll(); roll();
    for (let k = 0; k < 5; k++) { const z = cz + (k - 2) * 3.1, n = 1 + ((roll() * 3) | 0); for (const dx of [-5.15, 5.15]) for (let h = 0; h < n; h++) { if (h && roll() > 0.82) break; I.box.push({ x: cx + dx + (h ? (roll() - 0.5) * 0.22 : 0), y: H + 0.05 + BOX_H / 2 + h * BOX_H, z, ry: roll() < 0.5 ? 0 : PI, line: (roll() * LINES) | 0 }); } }
    solidRect(cx, cz, 21, 16, 0); return true;
  }
  function crane(cx, cz) {
    if (!claim(cx, cz, 18, 18, 0, 2, 11)) return false;
    const a1 = g => add('solid', cx, cz, g);
    for (const dx of [-7, 7]) for (const dz of [-6, 6]) { a1(B(1.2, 30, 1.2, cx + dx, H + 15, cz + dz, '#d6551f')); c.solidAdd(cx + dx, cz + dz, 0.8); }
    a1(B(16, 2, 14, cx, H + 31, cz, '#d6551f')); a1(B(4, 2, 46, cx, H + 33, cz + 12, '#d6551f')); a1(B(0.2, 14, 0.2, cx, H + 25, cz + 28, '#222222')); a1(B(6, 2.6, 2.6, cx, H + 17, cz + 28, '#2160c4')); return true;
  }

  // ---------------------------------------------------------------- buildings along every road of every district
  // one frontage lot: p on the road, side = which side. Returns the length used along the road.
  const recent = [];
  function frontage(kind, p, side) {
    const nx = -p.tz * side, nz = p.tx * side, ry = Math.atan2(-nx, -nz), spot2 = off => [p.x + nx * off, p.z + nz * off];
    const shopLot = (types, minF, maxF) => { const w = Math.round(R(8, 12) * 2) / 2; let type = pick(types); for (let n = 0; n < 4 && recent.includes(type); n++) type = pick(types); const cafe = SHOPS[type][4] === 'cafe', back = cafe ? 14 : 11.5, [x, z] = spot2(back + 5);
      if (!claim(x, z, w, 10.4, ry, 1.8)) return 0; recent.push(type); if (recent.length > 3) recent.shift(); shop(x, z, ry, w - 0.2, type, minF + ((rnd() * (maxF - minF + 1)) | 0)); return w + 0.3; };
    if (kind === 'downtown') { if (rnd() < 0.45) { const w = snap4(R(18, 26)), [x, z] = spot2(13 + w * 0.7); return tallOne(x, z, w, Math.round(R(9, 28)), rnd() < 0.65 ? 'glass' : 'apt') ? w + 5 : 0; } return shopLot(ANY, 2, 4); }
    if (kind === 'business') { const w = snap4(R(18, 28)), [x, z] = spot2(14 + w * 0.7); return tallOne(x, z, w, Math.round(R(5, 13)), 'glass') ? w + 12 : 0; }
    if (kind === 'oldtown') return shopLot(ANY, 0, 2);
    if (kind === 'food') return shopLot([...FOOD, ...CAFES, 15], 0, 1);
    if (kind === 'shopping') return shopLot(ANY, 0, 3);
    if (kind === 'casino') { if (rnd() < 0.55) { const w = snap4(R(20, 30)), [x, z] = spot2(15 + w * 0.7); return casino(x, z, w, Math.round(R(8, 22))) ? w + 8 : 0; } return shopLot([...FOOD, 13, 15], 0, 1); }
    if (kind === 'town' || kind === 'village') { if (rnd() < 0.25) return shopLot([5, 3, 4, 2, 10, 6], 0, 1); const [x, z] = spot2(17); return home(x, z, ry, kind) ? LOT + 0.05 : 0; }
    if (kind === 'resort') { if (rnd() < 0.3) return shopLot([...CAFES, ...FOOD, 8, 10], 0, 1); const [x, z] = spot2(17); return home(x, z, ry, kind) ? LOT + 0.05 : 0; }
    if (kind === 'villas') { const [x, z] = spot2(21); return villa(x, z, ry) ? 18.1 : 0; }
    if (kind === 'port') { const [x, z] = spot2(23); return (rnd() < 0.6 ? warehouse(x, z, ry) : containers(x, z)) ? 34 : 0; }
    if (kind === 'campus') { const [x, z] = spot2(22); if (rnd() < 0.5) return tallOne(x, z, 20, Math.round(R(3, 5)), 'apt') ? 30 : 0; return shopLot(CAFES, 1, 2); }
    if (kind === 'airfield') return 0;
    const [x, z] = spot2(17); return home(x, z, ry, kind) ? LOT + 0.05 : 0;       // suburb, ski, desert
  }
  for (const road of streets) for (const side of [-1, 1]) {
    let next = 0, along = 0;
    for (let i = 0; i + 1 < road.length; i++) {          // walked in 1 m steps, so shops can stand shoulder to shoulder
      const a = road[i], b = road[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      for (; next < along + len; ) {
        const f = (next - along) / len, p = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: a.tx + (b.tx - a.tx) * f, tz: a.tz + (b.tz - a.tz) * f };
        const d = W.districtAt(p.x, p.z, 1.12); if (!d) { next += 8; continue; }
        const outer = d.box && W.spread(d, p.x, p.z) > 0.78;                  // the rim of the big town is houses, lot beside lot
        next += frontage(outer ? 'suburb' : d.kind, p, side) || 1.5;
      }
      along += len;
    }
  }
  const yards = buildYards({ add, claim, strip, taken, paint, merge, canvasTex, instances, stdV, solidAdd: c.solidAdd, trees: { broad: I.tree, pine: I.pine, palm: I.palm }, cars: I.car });
  yards.lots(plots);
  // the middle of the blocks: nothing there faces a street, so it is yards, gardens and car parks (towers and port sheds may stand there)
  const BACK = { downtown: 34, business: 46, casino: 44, port: 34, campus: 40, shopping: 17, food: 17, oldtown: 16, villas: 18, resort: 13, ski: 12, village: 14, town: 13, suburb: 12, desert: 15 };
  for (const d of W.DISTRICTS) {
    const step = d.box ? 21 : BACK[d.kind]; if (!step) continue;
    const kinds = d.kind === 'desert' || d.kind === 'casino' || d.kind === 'resort' || d.kind === 'villas' ? I.palm : d.kind === 'ski' ? I.pine : I.tree;
    for (let x = d.x - d.rx; x <= d.x + d.rx; x += step) for (let z = d.z - d.rz; z <= d.z + d.rz; z += step) {
      if (W.spread(d, x, z) > 1 || (d.box && W.districtAt(x, z) !== d)) continue;
      const px = x + R(-step * 0.35, step * 0.35), pz = z + R(-step * 0.35, step * 0.35), roll = rnd(); if (taken(px, pz) || W.carve(px, pz) > 0.1) continue;
      if (W.parkAt(px, pz)) continue;     // no car parks or yards inside the big park
      if (d.kind === 'downtown' && roll < 0.6) { if (tallOne(px, pz, snap4(R(18, 24)), Math.round(R(8, 34)), rnd() < 0.7 ? 'glass' : 'apt')) continue; }
      else if (d.kind === 'business' && roll < 0.55) { if (tallOne(px, pz, snap4(R(18, 28)), Math.round(R(4, 14)), 'glass')) continue; }
      else if (d.kind === 'casino' && roll < 0.55) { if (casino(px, pz, snap4(R(18, 28)), Math.round(R(7, 18)))) continue; }
      else if (d.kind === 'campus' && roll < 0.5) { if (tallOne(px, pz, 20, Math.round(R(2, 5)), 'apt')) continue; }
      else if (d.kind === 'port') { if (roll < 0.15) crane(px, pz); else if (roll < 0.55) containers(px, pz); else if (roll < 0.9) warehouse(px, pz, 0); continue; }
      else if (['downtown', 'business', 'shopping', 'food', 'oldtown'].includes(d.kind) && roll < 0.35) { const way = access(px, pz, 19, 15, 30); if (way && claim(px, pz, 19, 15, 0, 2)) { carPark(px - 9.5, pz - 7.5, px + 9.5, pz + 7.5, 0.55); driveway(way.from, way.to, 5); continue; } }
      // a garden tree or two
      for (let k = 0; k < 2; k++) { const tx = px + R(-5, 5), tz = pz + R(-5, 5); if (d.kind === 'desert' && W.anyRoadDist(tx, tz, 34) > 30) continue;     // palms are planted by homes, not strewn across the sand
        if (!taken(tx, tz) && W.anyRoadDist(tx, tz, 12) > 10 && W.carve(tx, tz) < 0.1) kinds.push({ x: tx, y: W.terrainH(tx, tz) - 0.2, z: tz, ry: R(0, 6), sx: R(0.38, 0.7) }); }
    }
  }
  const builtHomes = homeAt.map(a => a.length);
  homes.forEach((g, i) => instances(g, stdV, homeAt[i].slice(), { receive: true, cell: 520 })); villas.forEach((g, i) => instances(g, stdV, villaAt[i], { receive: true }));

  // ---------------------------------------------------------------- street furniture inside the districts
  const wires = [], stripes = [], lights = [];
  const doors = new Map(), doorCell = (x, z) => Math.floor(x / 10) * 8192 + Math.floor(z / 10);
  for (const f of fronts) { const x = f.fx + Math.cos(f.ry) * f.door + Math.sin(f.ry) * 1.6, z = f.fz - Math.sin(f.ry) * f.door + Math.cos(f.ry) * 1.6, k = doorCell(x, z); let l = doors.get(k); if (!l) doors.set(k, l = []); l.push([x, z]); }
  const doorAt = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [dx, dz] of doors.get(doorCell(x + i * 10, z + j * 10)) || []) if (Math.hypot(dx - x, dz - z) < 3.4) return true; return false; };
  for (let k = 0; k < streets.length; k++) {
    let along = 0, prev = null, tree = 8, pole = 20, extra = 40, last = null, step = 0;
    for (const p of streets[k]) {
      if (prev) along += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p;
      const d = W.districtAt(p.x, p.z, 1.05); if (!d || d.kind === 'airfield' || W.carve(p.x, p.z) > 0.5) { last = null; continue; }
      const side = off => [p.x - p.tz * off, p.z + p.tx * off], clear = (x, z) => !taken(x, z) && W.anyRoadDist(x, z, 12) > 7.6 && !doorAt(x, z);
      const heading = Math.atan2(p.tx, p.tz);
      if (along >= tree) { tree = along + 21; for (const s of [-1, 1]) { const [x, z] = side(s * 8.8); if (clear(x, z)) { (d.kind === 'resort' || d.kind === 'casino' || d.kind === 'desert' || d.kind === 'villas' ? I.palm : d.kind === 'ski' ? I.pine : I.tree).push({ x, y: W.terrainH(x, z) - 0.15, z, ry: R(0, 6), sx: R(0.4, 0.55) }); c.solidAdd(x, z, 0.35); } } }
      if (along >= pole) { pole = along + 30; const [x, z] = side(9.6); if (clear(x, z)) { H = W.terrainH(x, z); prop(I.pole, x, z, heading, 0.18); I.pole[I.pole.length - 1].fixed = true; if (last && Math.hypot(last[0] - x, last[1] - z) < 40) wires.push([last, [x, z, H]]); last = [x, z, H]; } else last = null; }
      if (along >= extra) { extra = along + R(35, 70); const s = rnd() < 0.5 ? -1 : 1, [x, z] = side(s * 8.2); if (clear(x, z)) { H = W.terrainH(x, z); const face = heading - s * PI / 2; const kindI = step++ % 5;
        if (kindI === 0 || kindI === 1) prop(I.bench, x, z, face, 0.8); else if (kindI === 2) prop(I.post, x, z, face, 0.3); else if (kindI === 3) prop(I.vendR, x, z, face, 0.55); else prop(I.planter, x, z, heading, 0.5); } }
    }
  }
  // crosswalks and traffic lights where an arm meets a roundabout
  for (const [x, z, r] of Object.values(W.ROUNDABOUTS)) for (let i = 0; i < W.SIDE_ROADS.length; i++) {
    if (W.SIDE_ROADS.kinds[i] === 'ring') continue; const lane = W.SIDE_ROADS[i];
    for (const end of [0, lane.length - 1]) { const p = lane[end]; if (Math.abs(Math.hypot(p.x - x, p.z - z) - r) > 3) continue;
      const q = lane[end === 0 ? Math.min(4, lane.length - 1) : Math.max(0, end - 4)], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      for (let k = -4; k <= 4; k += 1.6) stripes.push({ x: p.x + ux * 10 - uz * k, y: W.terrainH(p.x + ux * 10, p.z + uz * 10) + 0.2, z: p.z + uz * 10 + ux * k, ry: Math.atan2(-uz, ux) });
      const lx = p.x + ux * 12 - uz * 7.4, lz = p.z + uz * 12 + ux * 7.4; lights.push({ x: lx, y: W.terrainH(lx, lz), z: lz, ry: Math.atan2(ux, uz) }); }
  }
  lights.length = 0;

  // ---------------------------------------------------------------- the open road: something to look at between the districts
  const ADS = [['TURBO COLA', 'ICE COLD', '#c4161c', '#ffffff'], ['SUNSET MOTEL', 'ROOMS FREE', '#161a3a', '#ffd23f'], ['PAZZ', 'NEXT EXIT', '#ffd100', '#14377d'], ['PALM ISLAND', 'COME AS YOU ARE', '#0f7f8c', '#ffffff'],
    ["McDANIEL'S", 'OPEN 24 HOURS', '#c8102e', '#ffc72c'], ['GRIP TYRES', 'HOLD THE LINE', '#101418', '#9dff4d'], ['SKI THE PEAKS', 'SNOW ALL YEAR', '#2160c4', '#ffffff'], ['CITY MALL', 'OVER 200 STORES', '#7b2d8b', '#fff06a']];
  ADS.forEach(([main, sub, bg, fg], i) => { const tex = canvasTex(512, 220, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 76px sans-serif'; g.fillText(main, w / 2, h * 0.4, w - 40); g.font = 'bold 38px sans-serif'; g.fillText(sub, w / 2, h * 0.74, w - 40); }, false);
    mats['ad' + i] = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x555555, roughness: 0.6 }); });
  const solidAt = (x, z, ...geos) => geos.forEach(g => add('solid', x, z, g));
  const box = (cx, cz, ry, w, h, d, lx, ly, lz, col) => place(B(w, h, d, 0, 0, 0, col), cx, cz, ry, lx, ly, lz);
  const ROADSIDE = {
    billboard(x, z, ry) { if (!claim(x, z, 9, 2.5, ry, 3)) return false; const i = (rnd() * ADS.length) | 0;
      solidAt(x, z, box(x, z, ry, 0.3, 6, 0.3, -3, 3, -0.2, '#5a6068'), box(x, z, ry, 0.3, 6, 0.3, 3, 3, -0.2, '#5a6068'), box(x, z, ry, 9.3, 4.1, 0.2, 0, 7, -0.15, '#2f3338'));
      add('ad' + i, x, z, place(paint(new THREE.PlaneGeometry(9, 3.85), '#ffffff'), x, z, ry, 0, 7, 0)); for (const s of [-3, 3]) c.solidAdd(...at(x, z, ry, s, -0.2), 0.3); return true; },
    barn(x, z, ry) { if (!claim(x, z, 24, 14, ry, 2.4)) return false;
      solidAt(x, z, box(x, z, ry, 14, 6, 10, -3, 3, 0, '#a8442f'), box(x, z, ry, 15, 0.8, 11, -3, 6.3, 0, '#3d2a1c'), box(x, z, ry, 9, 2, 6, -3, 7.5, 0, '#a8442f'), box(x, z, ry, 4, 4, 0.2, -3, 2, 5.05, '#f4f4f0'),
        place(CYL(3, 3, 12, 12, 0, 0, 0, '#d9d4c6'), x, z, ry, 8, 6, 0), place(CYL(0.1, 3.2, 2.6, 12, 0, 0, 0, '#8a9199'), x, z, ry, 8, 13.3, 0));
      solidRect(x, z, 23, 11, ry); return true; },
    bales(x, z, ry) { if (!claim(x, z, 16, 10, ry, 2)) return false; for (let k = 0; k < 7; k++) { const [px, pz] = at(x, z, ry, R(-6, 6), R(-3, 3)); solidAt(x, z, CYL(1.1, 1.1, 1.8, 10, 0, 0, 0, '#d8b455').rotateZ(PI / 2).translate(px, H + 1.1, pz)); c.solidAdd(px, pz, 1.1); } return true; },
    diner(x, z, ry) { if (!claim(x, z, 12, 11, ry, 1.8)) return false; shop(x, z, ry, 11.6, pick([...FOOD, ...CAFES]), (rnd() * 2) | 0); return true; },
    motel(x, z, ry) { if (!claim(x, z, 30, 11, ry, 2.2)) return false; for (const lx of [-9.8, 0, 9.8]) { const [px, pz] = at(x, z, ry, lx, 0); shop(px, pz, ry, 9.6, pick([...FOOD, ...CAFES]), 1); } return true; },
    mesa(x, z, ry) { const r = R(6, 13); if (!claim(x, z, r * 2, r * 2, ry, 7)) return false; let y = H - 4; for (let k = 0; k < 3; k++) { const h = R(4, 9), rr = r * (1 - k * 0.22); solidAt(x, z, CYL(rr * 0.82, rr, h, 7, x, y + h / 2, z, ['#a8603a', '#bd7646', '#934f31'][k])); y += h; } c.solidAdd(x, z, r * 0.9); return true; },
    tank(x, z, ry) { if (!claim(x, z, 10, 10, ry, 2)) return false; for (const dx of [-2.6, 2.6]) for (const dz of [-2.6, 2.6]) { solidAt(x, z, B(0.35, 9, 0.35, x + dx, H + 4.5, z + dz, '#6b6f76')); c.solidAdd(x + dx, z + dz, 0.3); } solidAt(x, z, CYL(4.2, 4.2, 5, 12, x, H + 11.5, z, '#c9ced4'), CYL(0.1, 4.5, 2, 12, x, H + 15, z, '#8f4636')); return true; },
    logs(x, z, ry) { if (!claim(x, z, 12, 9, ry, 2.4)) return false; for (let k = 0; k < 9; k++) solidAt(x, z, place(CYL(0.55, 0.55, 8, 8, 0, 0, 0, '#8a5a3a').rotateZ(PI / 2), x, z, ry, 0, 0.55 + (k > 4 ? 1 : 0), (k > 4 ? k - 7.5 + 0.5 : k - 2) * 1.15)); solidRect(x, z, 8, 6, ry); return true; },
    cabin(x, z, ry) { return home(x, z, ry, 'ski'); },
    house(x, z, ry) { return home(x, z, ry, 'village'); },
    picnic(x, z, ry) { if (!claim(x, z, 20, 14, ry, 1.2)) return false; flatAt(x, z, 14, 10, H + 0.03, '#b9b3a6'); for (const lx of [-5, 0, 5]) { const [px, pz] = at(x, z, ry, lx, 0); prop(I.table, px, pz, ry, 0.6); I.umbrella.push({ x: px, y: H, z: pz, ry: 0, c: pick([0xd6322c, 0x2160c4, 0xf2c230, 0x2f9e44]) }); } return true; },
    grandstand(x, z, ry) { if (!claim(x, z, 28, 13, ry, 2.4)) return false; for (let k = 0; k < 5; k++) { solidAt(x, z, box(x, z, ry, 26, 1.1 * (k + 1), 2, 0, 0.55 * (k + 1), 3 - k * 2, '#b4bac0')); solidAt(x, z, box(x, z, ry, 25, 0.5, 1, 0, 1.1 * (k + 1) + 0.25, 3 - k * 2, ['#d6322c', '#f4f4f0', '#2160c4', '#f2c230', '#2f9e44'][k])); }
      solidAt(x, z, box(x, z, ry, 27, 0.3, 11, 0, 9, -1, '#2f3338')); for (const s of [-13, 13]) solidAt(x, z, box(x, z, ry, 0.35, 9, 0.35, s, 4.5, -6, '#6b6f76')); solidRect(x, z, 26, 10, ry); return true; },
    pits(x, z, ry) { if (!claim(x, z, 30, 12, ry, 2.2)) return false; solidAt(x, z, box(x, z, ry, 28, 5, 9, 0, 2.5, 0, '#e9ecef'), box(x, z, ry, 29, 0.8, 10, 0, 5.3, 0, '#d6322c')); for (let lx = -11; lx <= 11; lx += 5.5) solidAt(x, z, box(x, z, ry, 4.4, 3.4, 0.2, lx, 1.7, 4.55, '#2f3338')); solidRect(x, z, 28, 9, ry); return true; },
    floodlight(x, z, ry) { if (!claim(x, z, 4, 4, ry, 3)) return false; solidAt(x, z, B(0.6, 22, 0.6, x, H + 11, z, '#9aa0a8'), box(x, z, ry, 5, 2.4, 0.8, 0, 22.5, 0, '#fff6c4')); c.solidAdd(x, z, 0.5); return true; },
  };
  const FRINGE = ['house', 'house', 'house', 'barn', 'house', 'picnic', 'house', 'tank'];
  const MIX = {
    desert: ['mesa', 'billboard', 'mesa', 'diner', 'tank', 'mesa', 'motel', 'billboard'],
    track: ['grandstand', 'floodlight', 'billboard', 'pits', 'grandstand', 'billboard'],
    mountain: ['cabin', 'logs', 'cabin', 'billboard', 'picnic', 'logs'],
    valley: ['barn', 'house', 'billboard', 'bales', 'diner', 'house', 'picnic', 'tank'],
    highlands: ['cabin', 'logs', 'barn', 'picnic', 'house', 'logs', 'bales'],
    island: ['house', 'picnic', 'diner', 'billboard', 'house'],
  };
  for (const road of [mainPts, ...W.SIDE_ROADS.filter((_, i) => W.SIDE_ROADS.kinds[i] !== 'ring')]) {
    let next = 30, along = 0, prev = null, side = 1;
    for (const p of road) {
      if (prev) along += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; if (along < next) continue; next = along + 8;
      const fringe = W.inCity(p.x, p.z, 1.3);
      if (W.districtAt(p.x, p.z, fringe ? 1.01 : 1.12) || W.carve(p.x, p.z) > 0.2) continue;
      const mix = fringe ? FRINGE : MIX[W.zoneAt(p.x, p.z)] || MIX.valley; side = -side;
      const name = pick(mix), off = name === 'billboard' ? 12 : name === 'floodlight' ? 11 : 22, x = p.x - p.tz * side * off, z = p.z + p.tx * side * off;
      const ry = name === 'billboard' ? Math.atan2(-p.tx, -p.tz) - side * 0.35 : Math.atan2(p.tz * side, -p.tx * side);
      if (ROADSIDE[name](x, z, ry)) { next = along + (fringe ? (name === 'house' ? 4 : R(4, 12)) : R(45, 75)); if (!['billboard', 'floodlight', 'mesa', 'bales'].includes(name)) driveway([p.x - p.tz * side * 5, p.z + p.tx * side * 5], [p.x - p.tz * side * (off - 4), p.z + p.tx * side * (off - 4)], 3.6); }
    }
  }
  W.SIDE_ROADS.forEach((road, i) => {                    // tyre walls round the race track
    if (W.SIDE_ROADS.kinds[i] !== 'track') return; let along = 0, prev = null, next = 0;
    for (const p of road) { if (prev) along += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; if (along < next) continue; next = along + 5;
      for (const s of [-1, 1]) { const x = p.x - p.tz * s * 8.4, z = p.z + p.tx * s * 8.4; if (taken(x, z) || W.anyRoadDist(x, z, 12) < 8) continue; const h = W.terrainH(x, z);
        for (let k = 0; k < 2; k++) add('solid', x, z, CYL(0.7, 0.7, 0.5, 8, x, h + 0.25 + k * 0.52, z, k ? ((along / 20 | 0) % 2 ? '#d6322c' : '#f4f4f0') : '#17181b')); c.solidAdd(x, z, 0.7); } }
  });
  // ---- what is left open in town is green on purpose: the big park between the food quarter and the shops, groves elsewhere
  const family = buildFamilyPark({ W, add, paint, B, CYL, blob, drapeGrid, tree, bigSign, R, pick, rnd, setH: h => { H = h; }, solidAdd: c.solidAdd, solidBox: c.solidBox,
    bench: (x, z, ry) => { H = W.terrainH(x, z); prop(I.bench, x, z, ry, 0.8); }, bin: (x, z) => { H = W.terrainH(x, z); prop(I.bin, x, z, 0, 0.3); } });
  family.walks.push(...buildRiverwalk({ W, add, paint, CYL, drapeGrid, blob, tree, taken, R, pick, rnd, setH: h => { H = h; }, solidAdd: c.solidAdd,
    bench: (x, z, ry) => { H = W.terrainH(x, z); prop(I.bench, x, z, ry, 0.8); }, bin: (x, z) => { H = W.terrainH(x, z); prop(I.bin, x, z, 0, 0.3); } }).walks);
  for (let x = -1520; x < 1460; x += 14) for (let z = -1070; z < 1270; z += 14) {
    const px = x + R(-5, 5), pz = z + R(-5, 5);
    if (!W.inCity(px, pz, 1.3) || W.districtAt(px, pz) || W.parkAt(px, pz) || W.fbm(px / 75, pz / 75) < (W.inCity(px, pz) ? 0.52 : 0.47)) continue;
    if (taken(px, pz) || W.anyRoadDist(px, pz, 18) < 12 || W.carve(px, pz) > 0.1 || W.terrainH(px, pz) < 1.8 || W.pavedAt(px, pz)) continue;
    H = W.terrainH(px, pz); tree(px, pz, R(0.55, 0.9)); }

  // whatever is still bare between the buildings
  { const near = new Map(), CELL = 50;
    for (const road of streets) for (const p of road) { const k = Math.floor(p.x / CELL) * 8192 + Math.floor(p.z / CELL); let l = near.get(k); if (!l) near.set(k, l = []); l.push(p); }
    yards.fill((x, z) => { let best = 1e9, a = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of near.get((Math.floor(x / CELL) + i) * 8192 + Math.floor(z / CELL) + j) || []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; a = Math.atan2(p.tx, p.tz); } } return a; });
    yards.finish(); }

  // homes added along the open road
  homes.forEach((g, i) => instances(g, houseMat, homeAt[i].splice(builtHomes[i]), { receive: true, cell: 520 }));

  // ---------------------------------------------------------------- build the merged meshes and the instances
  for (const q of quads.values()) for (const [name, list] of Object.entries(q)) { const m = new THREE.Mesh(merge(list), mats[name]); list.length = 0; m.castShadow = !!CAST[name]; m.receiveShadow = true; scene.add(m); if (name === 'fine') lod.add(m, 'trim', false); }

  const G = list => merge(list);
  for (const k of Object.values(KIT)) { instances(k.solid, stdV, k.at.slice(), { cast: false, receive: true, lod: 'near' }); instances(k.glass, mats.shopGlass, k.at, { cast: false, lod: 'near' }); }
  { const cells = new Map();
    for (const f of fronts) { const k = Math.floor(f.fx / 400) * 64 + Math.floor(f.fz / 400); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(f); }
    for (const list of cells.values()) {
      const m = new THREE.Mesh(merge(list.map(f => f.painted)), mats.shop), pos = m.geometry.attributes.position, full = pos.array.slice(); m.receiveShadow = true; scene.add(m);
      list.forEach((f, i) => { const a = i * 18; delete f.painted;               // 6 corners of 3 numbers
        f.hide = () => { for (let v = 0; v < 18; v++) pos.array[a + v] = full[a + v % 3]; pos.needsUpdate = true; };
        f.show = () => { for (let v = 0; v < 18; v++) pos.array[a + v] = full[a + v]; pos.needsUpdate = true; }; });
    } }
  instances(G([face(2.15, 0.1, 0.18, '#ded9cd').translate(0, 0.7, 0.02), face(2.15, 0.14, 0.1, '#ded9cd').translate(0, 2.68, -0.02)]), stdV, I.sill, { cast: false, lod: 'small' });
  { const geo = containerGeometry(), far = containerFarGeometry();
    containerLines().forEach((mat, k) => { const list = I.box.filter(b => b.line === k); instances(geo, mat, list, { cast: true, receive: true, lod: 'near', cell: 170 }); instances(far, mat, list, { cast: false, receive: true, lod: 'far', cell: 170 }); }); }
  const carGeo = (() => {                                                    // parked car: white paint takes the instance colour
    const cab = new THREE.BoxGeometry(1.66, 0.56, 2.45), p = cab.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * 0.62 - 0.12); p.setX(i, p.getX(i) * 0.88); }
    cab.computeVertexNormals();
    const parts = [B(1.82, 0.5, 4.3, 0, 0.62, 0, '#ffffff'), B(1.7, 0.16, 4.0, 0, 0.35, 0, '#202226'), paint(cab.translate(0, 1.14, -0.1), '#28323f'), B(1.34, 0.07, 1.4, 0, 1.44, -0.22, '#ffffff')];
    for (const x of [-0.82, 0.82]) for (const z of [-1.38, 1.38]) parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 8).rotateZ(PI / 2).translate(x, 0.34, z), '#141517'));
    for (const x of [-0.6, 0.6]) parts.push(B(0.42, 0.14, 0.05, x, 0.68, 2.16, '#fff6cf'), B(0.42, 0.14, 0.05, x, 0.7, -2.16, '#c4161c'));
    return G(parts); })();
  instances(carGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.35 }), I.car, { cast: true, lod: 'small' });
  const lanternGeo = G([paint(new THREE.SphereGeometry(0.17, 8, 6), '#ffe7ad'), CYL(0.17, 0.17, 0.1, 8, 0, 0.39, 0, '#1c1c1c'), CYL(0.17, 0.17, 0.1, 8, 0, -0.39, 0, '#1c1c1c')]);
  instances(lanternGeo, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x806020, roughness: 0.6 }), I.lantern, { cast: false, lod: 'small' });
  const small = (geo, list, cast = true, cls = 'small') => instances(geo, stdV, list, { cast, lod: cls });
  small(G([CYL(0.55, 0.55, 0.07, 14, 0, 0.74, 0, '#e8e4da'), CYL(0.05, 0.05, 0.72, 6, 0, 0.37, 0, '#6b6f76'), CYL(0.3, 0.3, 0.04, 10, 0, 0.02, 0, '#4a4e55')]), I.table);
  small(G([B(0.46, 0.07, 0.46, 0, 0.46, 0, '#8a5a3a'), B(0.46, 0.5, 0.06, 0, 0.74, -0.2, '#8a5a3a'), B(0.4, 0.44, 0.4, 0, 0.22, 0, '#3c3f45')]), I.chair, false);
  instances(G([paint(new THREE.ConeGeometry(1.25, 0.5, 10).translate(0, 2.45, 0), '#ffffff'), CYL(0.035, 0.035, 2.3, 6, 0, 1.15, 0, '#d9d9d9')]), stdV, I.umbrella, { cast: true, lod: 'mid' });
  small(G([B(1.7, 0.09, 0.5, 0, 0.45, 0, '#a8713f'), B(1.7, 0.4, 0.08, 0, 0.78, -0.24, '#a8713f'), B(0.1, 0.45, 0.45, -0.7, 0.22, 0, '#34383f'), B(0.1, 0.45, 0.45, 0.7, 0.22, 0, '#34383f')]), I.bench);
  const vend = body => { const parts = [B(1, 1.9, 0.7, 0, 0.95, 0, body), B(0.86, 1.05, 0.04, 0, 1.25, 0.36, '#dff1ff'), B(0.7, 0.18, 0.05, 0, 0.35, 0.36, '#15181c')]; for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) parts.push(B(0.09, 0.2, 0.03, -0.32 + k * 0.16, 0.95 + r * 0.32, 0.39, ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#e9c46a'][(k + r) % 5])); return G(parts); };
  small(vend('#d6322c'), I.vendR); small(vend('#2160c4'), I.vendB);
  small(G([B(3.5, 0.12, 0.95, 0, 0.06, 0.45, '#c9ced4'), ...Array.from({ length: 15 }, (_, i) => B(0.035, 0.95, 0.035, -1.72 + i * 0.246, 0.57, 0.9, '#2b3036')), ...[-1.73, 1.73].flatMap(x => [B(0.035, 0.07, 0.9, x, 1.05, 0.45, '#2b3036'), B(0.035, 0.95, 0.035, x, 0.57, 0.45, '#2b3036')]), B(3.5, 0.07, 0.07, 0, 1.05, 0.9, '#2b3036')]), I.balcony, false, 'small');
  small(G([B(4.2, 0.12, 1.7, 0, 2.6, 0, '#2f6d8f'), B(4, 1.6, 0.06, 0, 1.4, -0.75, '#a8c6da'), CYL(0.06, 0.06, 2.6, 6, -2, 1.3, 0.7, '#7a828b'), CYL(0.06, 0.06, 2.6, 6, 2, 1.3, 0.7, '#7a828b'), CYL(0.06, 0.06, 2.6, 6, -2, 1.3, -0.75, '#7a828b'), CYL(0.06, 0.06, 2.6, 6, 2, 1.3, -0.75, '#7a828b'), B(3.2, 0.1, 0.45, 0, 0.5, -0.45, '#a8713f'), CYL(0.05, 0.05, 2.7, 6, 2.5, 1.35, 0.7, '#9aa0a8'), CYL(0.32, 0.32, 0.06, 14, 2.5, 2.9, 0.7, '#f2c230')]), I.busstop, true, 'mid');
  instances(G([CYL(0.13, 0.18, 9, 8, 0, 4.5, 0, '#8d867a'), B(0.1, 0.1, 1.8, 0, 8.6, 0, '#5f5a52'), B(0.1, 0.1, 1.3, 0, 8.0, 0, '#5f5a52'), CYL(0.32, 0.32, 0.8, 10, 0.28, 6.9, 0, '#9aa1a8')]), stdV, I.pole, { cast: true, lod: 'mid' });
  small(G([B(0.55, 0.75, 0.45, 0, 0.9, 0, '#d6251f'), B(0.62, 0.1, 0.52, 0, 1.32, 0, '#a81c18'), CYL(0.08, 0.08, 0.55, 6, 0, 0.27, 0, '#5a5e66'), B(0.34, 0.05, 0.02, 0, 1.08, 0.23, '#111111')]), I.post);
  small(G([CYL(0.11, 0.13, 0.85, 8, 0, 0.42, 0, '#3c4048'), CYL(0.12, 0.12, 0.09, 8, 0, 0.78, 0, '#f2c230')]), I.bollard);
  small(G([B(1.6, 0.55, 0.7, 0, 0.28, 0, '#8d8577'), paint(new THREE.IcosahedronGeometry(0.4, 0).translate(-0.42, 0.72, 0), '#3f8a44'), paint(new THREE.IcosahedronGeometry(0.45, 0).translate(0.3, 0.75, 0), '#4f9a3e'), paint(new THREE.IcosahedronGeometry(0.14, 0).translate(0.05, 1.05, 0.2), '#e85d8a')]), I.planter);
  small(G([B(0.5, 0.95, 0.5, 0, 0.48, 0, '#4a6741'), B(0.55, 0.08, 0.55, 0, 0.99, 0, '#2f3f2a')]), I.bin);
  small(G([B(0.12, 0.02, 5, 0, 0, 0, '#e8e8e2')]), I.bay, false, 'small');
  small(G([B(0.09, 1, 0.09, 0, 0.5, 0, '#6b5138'), B(0.24, 0.24, 0.42, 0, 1.1, 0, '#2f4f7a'), B(0.03, 0.2, 0.12, 0.14, 1.2, 0.05, '#d6322c')]), I.mailbox, false);
  instances(paint(new THREE.BoxGeometry(3.2, 0.03, 0.7), '#f4f4f0'), mats.flat, stripes, { cast: false, receive: true });
  instances(G([CYL(0.1, 0.12, 6, 6, 0, 3, 0, '#4a4f57'), B(0.45, 1.3, 0.4, 0, 5.6, 0, '#22252a'), paint(new THREE.SphereGeometry(0.15, 6, 4).translate(0, 6, 0.22), '#ff3030'), paint(new THREE.SphereGeometry(0.15, 6, 4).translate(0, 5.6, 0.22), '#ffc830'), paint(new THREE.SphereGeometry(0.15, 6, 4).translate(0, 5.2, 0.22), '#38e060')]), stdV, lights);
  instances(TG.broad.geo, TG.broad.mat, I.tree); instances(TG.sakura.geo, TG.sakura.mat, I.sakura); instances(TG.palm.geo, TG.palm.mat, I.palm); instances(TG.pine.geo, TG.pine.mat, I.pine);
  // overhead wires between the utility poles
  if (wires.length) { const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0x1b1d22 }), wires.length * 3), o = new THREE.Object3D(); let n = 0;
    for (const [[ax, az, ay], [bx, bz, by]] of wires) for (const [off, y] of [[-0.7, 8.65], [0.7, 8.65], [0, 8.05]]) { const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), px = -dz / len * off, pz = dx / len * off; o.position.set((ax + bx) / 2 + px, (ay + by) / 2 + y - 0.12, (az + bz) / 2 + pz); o.rotation.set(-Math.atan2(by - ay, len), Math.atan2(dx, dz), 0, 'YXZ'); o.scale.set(1, 1, Math.hypot(len, by - ay)); o.updateMatrix(); wm.setMatrixAt(n++, o.matrix); }
    wm.computeBoundingSphere(); scene.add(wm); }

  return { lots, taken, civic, driveCars, fronts, park: family };
}
