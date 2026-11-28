// brands.js - the town's chains: each one nods to a shop people know (its colours and the feel of its sign) under a
// changed name, with an emblem of our own. Nothing here is copied artwork.

// [name, second line, sign colour, text colour, emblem]
export const BRAND = {
  noodles: ['WAGAMAMO', 'NOODLE BAR', '#f4f2ee', '#c1121f', 'bowl'],
  coffee: ['STARBACKS', 'COFFEE', '#0b6e4f', '#ffffff', 'badge'],
  espresso: ['AROMO', 'ESPRESSO BAR', '#b0141f', '#ffffff', 'cup'],
  bakery: ['ROLADON', 'BAKERY', '#4a2418', '#f6dfb5', 'swirl'],
  konbini: ['6-TWELVE', '24h', '#ffffff', '#12813f', 'six'],
  pharmacy: ['SUPER-FARM', 'PHARM', '#1b4f9c', '#ffffff', 'cross'],
  books: ['TZOMET SFURIM', 'BOOKS', '#c8102e', '#ffffff', 'book'],
  zura: ['ZURA', 'FASHION', '#ffffff', '#111111', null],
  hn: ['H&N', 'FASHION', '#ffffff', '#d0021b', null],
  electronics: ['KSB', 'ELECTRONICS', '#10429a', '#ffd400', 'bolt'],
  burger: ["McDANIEL'S", 'BURGERS', '#c8102e', '#ffc72c', 'burger'],
  market: ['SHUFERSOL', 'MARKET', '#ffffff', '#d6121f', 'basket'],
  pizza: ["DOMINTO'S", 'PIZZA', '#0b5394', '#ffffff', 'tile'],
  icecream: ['GOLDO', 'ICE CREAM', '#3a2a22', '#f2d7a6', 'cone'],
  toys: ['TOYS 4 US', 'TOYS & GAMES', '#1f4fb0', '#ffdd33', 'star'],
  jewelry: ['PANDORO', 'JEWELLERY', '#ffffff', '#1c1c1c', 'ring'],
  shoes: ['FOOT LOCKET', 'SNEAKERS', '#111111', '#ffffff', 'stripes'],
  sports: ['DECATHLAN', 'SPORT', '#0067b1', '#ffffff', 'peak'],
  sushi: ['JAPONIKA', 'SUSHI', '#141414', '#e63946', 'sun'],
};

// the emblem, centred on (x, y) inside a square of about 2r
export function drawMark(g, kind, x, y, r, bg, fg) {
  if (!kind) return;
  const disc = (cx, cy, rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill(); };
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(x + a * r, y + b * r) : g.moveTo(x + a * r, y + b * r))); g.closePath(); g.fill(); };
  const box = (a, b, w, h, col) => { g.fillStyle = col; g.fillRect(x + a * r, y + b * r, w * r, h * r); };
  const line = (w, col) => { g.strokeStyle = col; g.lineWidth = w * r; g.lineCap = 'round'; };
  g.save();
  if (kind === 'badge') { disc(x, y, r, fg); disc(x, y, r * 0.78, bg); disc(x, y, r * 0.58, fg); poly([[0, -0.4], [0.12, -0.1], [0.42, -0.1], [0.18, 0.1], [0.27, 0.4], [0, 0.22], [-0.27, 0.4], [-0.18, 0.1], [-0.42, -0.1], [-0.12, -0.1]], bg); }
  else if (kind === 'cup') { disc(x, y, r, fg); poly([[-0.45, -0.25], [0.35, -0.25], [0.25, 0.5], [-0.35, 0.5]], bg); line(0.13, bg); g.beginPath(); g.arc(x + 0.38 * r, y + 0.03 * r, 0.22 * r, -1.4, 1.4); g.stroke(); for (const a of [-0.25, 0.1]) { g.beginPath(); g.moveTo(x + a * r, y - 0.4 * r); g.quadraticCurveTo(x + (a + 0.18) * r, y - 0.55 * r, x + a * r, y - 0.7 * r); g.stroke(); } }
  else if (kind === 'swirl') { line(0.16, fg); g.beginPath(); for (let t = 0; t < 15; t += 0.2) { const k = t / 15 * 0.9 * r, px = x + Math.cos(t) * k, py = y + Math.sin(t) * k; if (t) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); }
  else if (kind === 'six') { box(-0.95, -0.95, 1.9, 0.38, '#ee7b22'); box(-0.95, 0.57, 1.9, 0.38, '#d6251f'); box(-0.95, -0.57, 1.9, 1.14, '#12813f'); g.fillStyle = '#ffffff'; g.font = `bold ${r * 1.15}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('6', x, y + r * 0.03); }
  else if (kind === 'cross') { disc(x, y, r, '#ffffff'); box(-0.18, -0.65, 0.36, 1.3, '#d6121f'); box(-0.65, -0.18, 1.3, 0.36, '#d6121f'); }
  else if (kind === 'book') { poly([[-0.9, -0.55], [-0.05, -0.35], [-0.05, 0.65], [-0.9, 0.45]], fg); poly([[0.9, -0.55], [0.05, -0.35], [0.05, 0.65], [0.9, 0.45]], fg); }
  else if (kind === 'bolt') poly([[0.15, -1], [-0.55, 0.15], [-0.05, 0.15], [-0.2, 1], [0.55, -0.2], [0.05, -0.2]], fg);
  else if (kind === 'burger') { g.fillStyle = fg; g.beginPath(); g.arc(x, y - 0.1 * r, 0.9 * r, Math.PI, Math.PI * 2); g.fill(); box(-0.95, 0.02, 1.9, 0.18, '#5fae3b'); box(-0.9, 0.24, 1.8, 0.28, '#6b3a20'); box(-0.9, 0.56, 1.8, 0.32, fg); }
  else if (kind === 'basket') { poly([[-0.85, -0.1], [0.85, -0.1], [0.6, 0.75], [-0.6, 0.75]], fg); line(0.16, fg); g.beginPath(); g.arc(x, y - 0.1 * r, 0.5 * r, Math.PI, Math.PI * 2); g.stroke(); }
  else if (kind === 'tile') { g.translate(x, y); g.rotate(-0.35); g.fillStyle = '#d6121f'; g.fillRect(-0.9 * r, -0.5 * r, 0.9 * r, r); g.fillStyle = '#ffffff'; g.fillRect(0, -0.5 * r, 0.9 * r, r); disc(-0.45 * r, 0, 0.16 * r, '#ffffff'); disc(0.28 * r, -0.2 * r, 0.13 * r, '#0b5394'); disc(0.62 * r, 0.2 * r, 0.13 * r, '#0b5394'); }
  else if (kind === 'cone') { poly([[-0.45, 0.05], [0.45, 0.05], [0, 1]], '#d9a35b'); disc(x, y - 0.35 * r, 0.52 * r, fg); }
  else if (kind === 'star') { disc(x, y, r, '#d6121f'); poly([[0, -0.75], [0.2, -0.22], [0.75, -0.22], [0.3, 0.14], [0.47, 0.68], [0, 0.36], [-0.47, 0.68], [-0.3, 0.14], [-0.75, -0.22], [-0.2, -0.22]], fg); }
  else if (kind === 'ring') { line(0.17, fg); g.beginPath(); g.arc(x, y + 0.2 * r, 0.62 * r, 0, Math.PI * 2); g.stroke(); poly([[-0.26, -0.55], [0, -0.95], [0.26, -0.55], [0, -0.3]], fg); }
  else if (kind === 'stripes') { for (let k = 0; k < 5; k++) box(-0.95 + k * 0.4, -0.8, 0.2, 1.6, fg); }
  else if (kind === 'peak') poly([[-1, 0.65], [-0.2, -0.75], [0.2, -0.05], [0.45, -0.4], [1, 0.65]], fg);
  else if (kind === 'sun') disc(x, y, 0.8 * r, fg);
  else if (kind === 'bowl') { g.fillStyle = fg; g.beginPath(); g.arc(x, y + 0.05 * r, 0.85 * r, 0, Math.PI); g.fill(); line(0.12, fg); g.beginPath(); g.moveTo(x - 0.5 * r, y - 0.15 * r); g.lineTo(x + 0.75 * r, y - 0.8 * r); g.moveTo(x - 0.15 * r, y - 0.1 * r); g.lineTo(x + 0.9 * r, y - 0.55 * r); g.stroke(); }
  g.restore();
}
