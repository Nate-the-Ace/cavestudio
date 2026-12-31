// The round button at the end of the bar, on the shelf and on a sheet: who the person is, the app's settings, and how the
// connection to CaveCAD is, as a ring with CaveCAD's colors.
import { host } from './host.js';
import { prefs, keep, COLORS, FIRST, PEN, RUBBER, FEELS } from './prefs.js';

const RING = { 'Up to date': '#2fb86a', Updating: '#3b82f6', Offline: '#8b95a5', 'Sign in again': '#e5484d', 'Invite only': '#e5484d' };
const when = (t) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return (days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

/** `does`: changed(), follow(), layout(), setLayout(v), unit(), setUnit(v), folder(), chooseFolder() */
export function user({ el, icon, choose }, does) {
  let account = null, busy = false, cut = false, turn = 0, asked = 0, pending = null, tab = 'You', was = false;
  const P = el('div', { id: 'usermenu', popover: 'auto' }), member = () => !!account?.signed_in, open = () => P.matches(':popover-open');
  /** null where CaveCAD's server is not spoken of at all */
  const state = () => !account ? '' : busy ? 'Updating' : !member() ? (prefs.member ? 'Sign in again' : 'Not signed in') : account.state === 'refused' ? 'Invite only' : cut || account.state === 'offline' ? 'Offline' : 'Up to date';
  const known = () => (member() && account.me) || null, me = () => ({ name: known()?.name || prefs.me?.name || 'You', color: known()?.colour || prefs.me?.color || COLORS[0], picture: known()?.avatar || null });
  /** the person's picture, or initials on their color */
  const face = (z, { name, color, picture } = me(), ring) => { const f = el('span', { className: 'face', style: `width:${z}px;height:${z}px;font-size:${Math.round(z * .4)}px;background:${color}` }, picture?.startsWith('data:image/') ? el('img', { src: picture, alt: '', draggable: false }) : name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()); if (ring && RING[state()]) { f.classList.add('ring'); f.style.setProperty('--s', RING[state()]); } return f; };

  const dress = (b) => { const s = state(), n = [me().name, s].filter(Boolean).join(', '); b.title = n; b.ariaLabel = 'You: ' + n; b.classList.toggle('busy', s === 'Updating'); b.setAttribute('aria-expanded', open()); b.replaceChildren(face(24, me(), true)); return b; };
  const button = () => dress(el('button', { className: 'user', onpointerdown: () => { was = open(); }, onclick: (e) => { const shut = was || open(); was = false; shut ? P.hidePopover() : show(e.currentTarget); } }));
  const paint = () => { for (const b of document.querySelectorAll('.user')) dress(b); if (open() && !P.contains(document.activeElement?.closest('input,select'))) draw(); };

  /** asks CaveCAD who this is and which caves there are. `loud` shows that it is asking; `anew`, one already under way will not do. */
  const check = (loud, anew) => { if (pending && !anew) { if (loud && !busy) { busy = true; paint(); } return pending; } if (loud) { busy = true; paint(); } return pending = ask(++turn); };
  async function ask(mine) {
    let a = account; asked = Date.now(); try { a = await host.caves(); } catch (e) { console.error(e); } if (mine !== turn) return pending || account;
    pending = null; busy = false; account = a; if (member()) { prefs.member = true; if (!a.state) prefs.heard = Date.now(); if (a.me) prefs.me = { name: a.me.name, color: a.me.colour }; keep(); } paint(); return a;
  }
  /** now and then by itself, and when the person comes back to the window */
  const look = async (after) => { if (document.hidden || !member() || Date.now() - asked < after) return; const had = JSON.stringify(account?.caves); await check(); if (JSON.stringify(account?.caves) !== had) does.changed(); };
  setInterval(() => look(55e3), 60e3); addEventListener('focus', () => look(20e3)); addEventListener('online', () => look(0));

  const go = (f) => () => { f(); draw(); }, sign = () => el('button', { className: 'sign', textContent: member() ? 'Sign out' : 'Sign in…', onclick: member() ? out : () => { P.hidePopover(); host.signIn(); } });
  async function out() { P.hidePopover(); try { await host.signOut(); } catch (e) { host.tell('Could not sign out', String(e?.message || e)); } prefs.member = false; cut = false; keep(); await check(false, true); does.changed(); }
  const again = async () => { await check(true, true); if (cut) does.follow(); does.changed(); };
  const line = (n, ...k) => el('label', {}, n, ...k), row = (n, ...k) => el('div', { className: 'r' }, n, ...k), small = (t) => el('small', { textContent: t }), set = (o) => { prefs.me = { name: me().name, color: me().color, ...o }; keep(); paint(); };
  const sync = () => { const s = el('span', { className: 'sync', role: 'status' }, el('i'), state()); s.style.setProperty('--s', RING[state()] || 'var(--line)'); return s; };
  const PARTS = {
    You: () => [known() ? row('Name', el('b', { textContent: me().name })) : line('Name', el('input', { value: prefs.me?.name || '', maxLength: 40, onchange: (e) => { if (e.target.value.trim()) set({ name: e.target.value.trim() }); } })), known() ? null : row('Color', el('span', { className: 'dots' }, ...COLORS.map((c, i) => { const b = el('button', { ariaLabel: 'Color ' + (i + 1), style: 'background:' + c, onclick: go(() => set({ color: c })) }); b.setAttribute('aria-checked', c === me().color); return b; }))), account ? row(small(known()?.email || 'CaveCAD'), sign()) : null],
    App: () => { const f = el('button', { className: 'fold', onclick: async () => { P.hidePopover(); await does.chooseFolder(); } }, icon('folder'), el('span', { textContent: 'Choose…' })); does.folder().then((n) => { if (n) f.lastChild.textContent = n; }, () => {}); return [line('Layout', choose([['toolbox', 'Toolbox'], ['bar', 'Options bar'], ['clean', 'Clean']], does.layout(), does.setLayout, 'Layout')), line('Open on', choose(FIRST, prefs.first, (v) => { prefs.first = v; keep(); }, 'Open on')), line('Rulers', choose([['in', 'Inches'], ['cm', 'Centimeters']], does.unit(), does.setUnit, 'Rulers')), row('CaveCAD folder', f)]; },
    Toolbar: () => { const c = el('input', { type: 'checkbox' }); return [line('Icon size', el('input', { type: 'range', min: 24, max: 56, step: 2, value: prefs.icons || 32, ariaLabel: 'Toolbar icon size', title: 'Double-click for the usual size', oninput: (e) => { prefs.icons = +e.target.value; does.icons(); }, onchange: keep, ondblclick: (e) => { e.target.value = prefs.icons = 32; does.icons(); keep(); } })), line('Clear Favorites too', c), row('Icon order', el('button', { textContent: 'Reset icons', onclick: () => { does.resetTools(c.checked); c.checked = false; } }))]; },
    Pen: () => [['Lower button', 'lower', PEN], ['Upper button', 'upper', PEN], ['Eraser end', 'eraser', RUBBER], ['Pressure', 'feel', FEELS]].map(([n, k, L]) => line(n, choose(L, prefs.pen[k], (v) => { prefs.pen[k] = v; keep(); }, n))),
    Connection: () => [row(sync(), member() ? el('button', { textContent: state() === 'Offline' ? 'Try now' : 'Update now', disabled: busy, onclick: again }) : sign()), ...(member() ? [prefs.heard ? row('Last update', small(when(prefs.heard))) : null, row('Shared caves', small(account.caves.length))] : [])],
  };
  function draw() {
    const at = document.activeElement, had = P.contains(at) ? [...P.querySelectorAll('button,input,select')].indexOf(at) : -1, tabs = ['You', 'App', 'Toolbar', 'Pen', ...(account ? ['Connection'] : [])]; if (!tabs.includes(tab)) tab = 'You'; P.role = 'dialog'; P.ariaLabel = 'Settings';
    const to = (t) => go(() => { tab = t; });
    const head = el('div', { className: 'head' }, face(38, me(), true), el('b', { textContent: me().name }), account ? sync() : null);
    P.replaceChildren(head, el('div', { className: 'two' }, el('nav', { role: 'tablist', ariaOrientation: 'vertical' }, ...tabs.map((t) => { const b = el('button', { role: 'tab', textContent: t, onclick: to(t) }); b.setAttribute('aria-selected', t === tab); return b; })), el('div', { className: 'pane' }, ...PARTS[tab]().filter(Boolean))));
    if (had >= 0) (P.querySelectorAll('button,input,select')[had] || P.querySelector('button'))?.focus();
  }
  function show(b) { tab = 'You'; (b.closest('dialog') || document.body).append(P); /* a dialog leaves nothing outside it to click */ draw(); const r = b.getBoundingClientRect(); P.style.right = Math.max(8, innerWidth - r.right) + 'px'; P.style.top = r.bottom + 7 + 'px'; P.showPopover(); P.querySelector('button')?.focus(); }
  P.addEventListener('toggle', () => { for (const b of document.querySelectorAll('.user')) b.setAttribute('aria-expanded', open()); });
  P.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; e.stopPropagation(); if (!/^Arrow(Up|Down)$/.test(e.key) || e.target.matches('input,select')) return; e.preventDefault(); const L = [...P.querySelectorAll('nav button')], i = L.indexOf(e.target); if (i < 0) return; const n = (i + (e.key === 'ArrowUp' ? L.length - 1 : 1)) % L.length; L[n].click(); P.querySelectorAll('nav button')[n].focus(); });
  addEventListener('resize', () => { if (open()) P.hidePopover(); });
  return { button, face, me, member, check, panel: P, get state() { return state(); }, get account() { return account; }, /** whether the open cave's own line to the server is down */ cut: (v) => { if (cut !== v) { cut = v; paint(); } if (!v && member() && account.state === 'offline') check(); } };
}
