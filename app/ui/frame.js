// The window around the page. The Mac draws its own round buttons over our bar; on Windows the bar draws the usual three itself.
const T = window.__TAURI__, root = document.documentElement;
/** in a browser, `?windows` shows how it looks there */
export const WIN = T ? navigator.userAgent.includes('Windows') : new URLSearchParams(location.search).has('windows');
root.dataset[WIN ? 'windows' : 'mac'] = '';

const own = WIN && T?.window.getCurrentWindow(), NAMES = [['Minimize', () => own?.minimize(), 'M0 5.5H10'], ['Maximize', () => own?.toggleMaximize(), 'M.5 .5H9.5V9.5H.5Z'], ['Close', () => own?.close(), 'M0 0 10 10M10 0 0 10']];
/** puts them at the end of a bar */
export function buttons(bar) {
  if (!WIN) return; const w = document.createElement('div'); w.className = 'wbtns';
  for (const [n, f, d] of NAMES) { const b = document.createElement('button'); b.title = n; b.ariaLabel = n; b.onclick = f; b.tabIndex = -1; b.innerHTML = `<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" aria-hidden="true"><path d="${d}"/>${n === 'Maximize' ? '<path class="back" d="M2.5 2.5V.5H9.5V7.5H7.5M.5 2.5H7.5V9.5H.5Z"/>' : ''}</svg>`; w.append(b); }
  bar.append(w);
}
/** the menu's shortcuts, where there is no menu */
export function shortcuts(run) {
  if (!WIN) return; const KEYS = { n: 'new', o: 'open', s: 'save', 'shift+o': 'shelf', 'shift+s': 'save-as', 'shift+e': 'export', y: 'redo' };
  addEventListener('keydown', (e) => { const n = e.ctrlKey && !e.altKey && !e.metaKey && KEYS[(e.shiftKey ? 'shift+' : '') + e.key.toLowerCase()]; if (n) { e.preventDefault(); if (!e.repeat) run(n); } });
}
