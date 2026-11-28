// menu.js - the pause screen (Esc): one place with tabs - game, teleport, map, settings, keys and online.
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, run, cls) => { const b = el('button', cls, text); b.type = 'button'; b.onmousedown = e => e.preventDefault(); b.onclick = run; return b; };   // never takes focus, so Space stays the handbrake
const TABS = [['game', 'Game'], ['travel', 'Teleport'], ['map', 'Map'], ['settings', 'Settings'], ['keys', 'Keys'], ['online', 'Online']];

// items: [{ page: 'game'|'online', group?, label: () => string, run, stay?: keep the menu open, show?: () => boolean, main? }]
// spots: [{ name, run }], pages: { settings(box), keys(box) }, onMap(), onOpen(), onClose()
export function initMenu({ items, spots, pages, onMap, onOpen, onClose }) {
  const box = $('menu'), tabs = $('pmtabs'), body = $('pmbody'), account = $('pmaccount'), money = $('pmmoney'); let open = false, tab = 'game';
  const grid = (parent, list) => { const g = el('div', 'pmgrid'); for (const it of list) g.appendChild(button(it.label(), () => { if (!it.stay) close(); it.run(); if (it.stay) render(); }, it.main ? 'main' : '')); parent.appendChild(g); };
  const listed = (parent, page) => {
    const shown = items.filter(it => it.page === page && (!it.show || it.show())), groups = [...new Set(shown.map(it => it.group || ''))];
    for (const name of groups) { if (name) parent.appendChild(el('div', 'pmh', name)); grid(parent, shown.filter(it => (it.group || '') === name)); }
  };
  function render() {
    if (!box || !tabs || !body) return;
    tabs.textContent = ''; for (const [id, title] of TABS) { const b = button(title, () => { if (id === 'map') { close(); onMap(); } else show(id); }, id === tab ? 'on' : ''); b.dataset.tab = id; tabs.appendChild(b); }
    if (money) money.textContent = $('money')?.textContent || '';
    const keep = body.scrollTop, same = body.dataset.tab === tab; body.textContent = ''; body.dataset.tab = tab;
    if (tab === 'settings' || tab === 'keys') pages[tab](body);
    else if (tab === 'travel') { body.appendChild(el('div', 'pmh', 'Jump to a place')); const g = el('div', 'pmgrid'); for (const s of spots) g.appendChild(button(s.name, () => { close(); s.run(); })); body.appendChild(g); }
    else listed(body, tab);
    if (account) { account.style.display = tab === 'online' ? 'flex' : 'none'; if (tab === 'online') { body.appendChild(el('div', 'pmh', 'Account')); body.appendChild(account); } }
    body.scrollTop = same ? keep : 0;
  }
  function show(id = 'game') { tab = id; const was = open; open = true; if (box) box.style.display = 'flex'; render(); if (!was) onOpen(); }
  function close() { if (!open) return; open = false; if (box) box.style.display = 'none'; onClose?.(); }
  if (box) box.addEventListener('mousedown', e => { if (e.target === box) close(); });          // click outside the panel
  return { toggle: () => (open ? close() : show()), show, close, isOpen: () => open, refresh: () => { if (open) render(); } };
}
