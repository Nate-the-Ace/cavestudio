// Stress tests for the interface. In a browser, on /app/ui/index.html?sample=line:
//   const K = await import('/tools/soak.js'); await K.ramp(1000)
// Everything is made up and stays on the page. Each test returns plain numbers: milliseconds, counts, or what went wrong.
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
/** a cave of `n` legs: long passages that branch, `spread` stretches it */
export function cave(n, spread = 1, seed = 7) {
  const r = rnd(seed), st = [['A0', 0, 0, 0]], legs = [], half = [6]; let at = 0, dir = 0;
  for (let i = 1; i <= n; i++) {
    if (r() < .03) { at = Math.floor(r() * st.length); dir = r() * 6.283; } dir += (r() - .5) * .9; const [, x, y, z] = st[at], l = (10 + r() * 40) * spread;
    const p = [x + Math.cos(dir) * l, y + Math.sin(dir) * l, z - r() * 3 + 1.2], h = 2 + r() * 14; st.push(['A' + i, ...p]); half.push(h); legs.push([x, y, z, half[at], ...p, h]); at = st.length - 1;
  }
  return { legs, stations: st };
}
const base = studio.whole();
/** opens the sample's sheets on another cave */
export function open(c, more = {}) { const p = JSON.parse(base); p.scene = { ...p.scene, words: [], sections: [], notes: [], photos: [], name: 'Soak', ...c, ...more }; const t = performance.now(); studio.restore(JSON.stringify(p), null); return Math.round(performance.now() - t); }
const timed = async (f) => { const t = performance.now(); try { await f(); } catch (e) { return String(e).slice(0, 160); } return Math.round(performance.now() - t); };
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
export async function ramp(n, spread = 1, more) {
  const c = cave(n, spread), o = { legs: n }; o.open = await timed(() => open(c, more)); if (typeof o.open === 'string') return o;
  o.cells = studio.cave.starts.length - 1; o.items = studio.cave.items.length; await frame();
  o.zoom = await timed(async () => { studio.setZoom(1); await frame(); }); studio.fit(); await frame();
  studio.setTool('text'); o.undo = await timed(() => { for (const k of [1, 2, 3]) { studio.setTool('select'); studio.undo(); } }); o.save = await timed(() => studio.whole()); o.size = Math.round(studio.whole().length / 1e4) / 100; o.nodes = document.querySelectorAll('#sheet *').length; return o;
}
/** the sample's sheets with `n` more things on them, or `n` more detail windows; `spoil` breaks some of them */
export async function crowd(n, { kinds, spoil } = {}) {
  const p = JSON.parse(base), d = p.sheets[0].doc, all = d.layers.flatMap((l) => l.items.map((o) => [l, o])).filter(([, o]) => kinds ? kinds.includes(o.t) : !['profile', 'detail'].includes(o.t)), ids = new Set(); if (!all.length) return 'nothing like that on the sheet';
  for (let i = 0; i < n; i++) { const [l, o] = all[i % all.length], c = structuredClone(o); c.id = 100000 + i; for (const k of ['x', 'y']) if (typeof c[k] === 'number') c[k] += (i % 37) * .3 - 5; if (spoil && i % spoil === 0) for (const k of Object.keys(c)) if (!['id', 't'].includes(k) && Math.random() < .3) c[k] = [null, undefined, 'x', -1e9, {}][i % 5]; l.items.push(c); ids.add(o.t); }
  p.seq = 200000; const r = { more: n, kinds: [...ids].join() }; r.open = await timed(() => studio.restore(JSON.stringify(p), null)); if (typeof r.open === 'string') return r; await frame();
  r.zoom = await timed(async () => { studio.setZoom(1); await frame(); }); studio.fit(); await frame(); r.redraw = await timed(() => studio.setTool('text')); studio.setTool('select'); r.nodes = document.querySelectorAll('#sheet *').length; return r;
}
export { nap, timed, frame, base };
