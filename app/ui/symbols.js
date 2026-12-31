// CaveCAD's symbols and its way of putting them down (from its lib/symbol-placement.ts). Two points in feet of cave, y up:
// where the symbol sits, and the point that says which way is up and how big it is.
import { byHand } from './hand.js';
const NS = 'http://www.w3.org/2000/svg';
const S = (t, a = {}, ...c) => { const e = document.createElementNS(NS, t); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); e.append(...c); return e; };
const GROWS = {}; for (const [way, keys] of Object.entries({
  down: 'stalactite uis-stalactite soda-straw uis-soda-straw pendant uis-curtain drapery drip-seep root siphon cable-ladder rope-drop rebelay uis-inclined-joint slope-tick uis-flute natural-anchor y-hang',
  up: 'stalagmite uis-stalagmite column uis-pillar clay-tree volcano uis-cauliflower-calcite gypsum-flower helictite uis-helictite flute karren uis-karren seed-germination camp uis-section-arrow fixed-ladder steps uis-stream-flow uis-seepage uis-air-draught uis-paleoflow climb-arrow entrance uis-entrance-arrow continuation scallop uis-scallop altar uis-camp crystal uis-disk north-arrow uis-north-arrow',
  right: 'rimstone-dam uis-wall-calcite uis-moonmilk flowstone bridge handrail walkway joint-tick usgs-falls usgs-rapids flow-arrow spring air-draught section-marker traverse-line deviation',
  left: 'low-end narrow-end breakdown-choke clay-choke flowstone-choke',
})) for (const k of keys.split(' ')) GROWS['sym-' + k] = way;
// where a drawing's own ends are not the middles of its sides: the two points it is held by, in its own space (radius 1, y up)
const ENDS = {
  steps: [[-.7071, -.7071], [.7071, .7071]], 'uis-section-arrow': [[-.4961, -.8682], [-.4961, .6202]], flowstone: [[-.9397, -.342], [.9397, -.342]], 'uis-moonmilk': [[-.9864, -.1644], [.9864, -.1644]], 'uis-wall-calcite': [[-.9536, -.3011], [.9536, -.3011]],
  walkway: [[-.9285, -.1486], [.9285, -.1486]], handrail: [[-.9091, 0], [.9091, 0]], 'traverse-line': [[0, 0], [.9223, 0]], deviation: [[0, 0], [.5003, -.1885]], spring: [[0, 0], [1, 0]], helictite: [[.1645, -.7349], [0, 1]], 'natural-anchor': [[.0303, .3333], [0, -1]], 'y-hang': [[0, .6851], [0, -.6851]], 'rope-drop': [[0, -.1105], [0, -1]],
};
/** these run along a wall and do not stand out from it; the number says which side of the drawing faces the passage */
const ALONG = { flowstone: -1, 'uis-moonmilk': 1, 'uis-wall-calcite': 1, handrail: 1, walkway: 1 };
/** the parts by the base and by the tip that keep their shape when a symbol is made longer: an arrow's head, a ring, a bolt. What lies between them stretches */
const KEEPS = {
  'flow-arrow': [0, .657], 'air-draught': [.35, .223], spring: [.314, .286], 'section-marker': [0, .462], 'traverse-line': [.078, .078], 'uis-stream-flow': [0, .5], 'uis-seepage': [0, .288], 'uis-air-draught': [.3476, .6454], 'uis-paleoflow': [.95, .45], 'climb-arrow': [0, .5], entrance: [0, .5], 'north-arrow': [0, .4], 'uis-section-arrow': [0, .248],
  siphon: [.546, .364], 'gypsum-flower': [0, .8], 'clay-tree': [0, .61], 'uis-disk': [.605, .745], 'seed-germination': [.437, .4525], 'uis-pillar': [.365, .365], 'uis-curtain': [.596, 0], 'uis-cauliflower-calcite': [0, .459], 'soda-straw': [0, .075], volcano: [0, .504], 'uis-stalactite': [.5963, 0], 'uis-stalagmite': [.5963, 0], 'natural-anchor': [.893, 0], 'y-hang': [.522, 0], 'rope-drop': [.11, 0], rebelay: [1.307, 0], 'narrow-end': [.442, 0], altar: [0, .272],
};
/** these only grow as a whole: their two ends are not the ends of a length */
const WHOLE = new Set(['steps', 'deviation', 'continuation']); export const stretches = (key) => growsOf(key) !== 'center' && !WHOLE.has(key.slice(4));
/** where a point of the drawing goes when the symbol is `wide` and `long` times as wide and as long as drawn; its base stays */
function shaper(key, wide, long) {
  const { anchor: A, tip: B } = anchorAndTip(key), L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], [b, h] = KEEPS[key.slice(4)] || [0, 0], T = L * long, z = b + h ? Math.min(wide, T * .85 / (b + h)) : long, mid = b + h ? (T - (b + h) * z) / (L - b - h) : long;
  const along = (t) => t < b ? t * z : t > L - h ? T - (L - t) * z : b * z + (t - b) * mid;
  return ([x, y]) => { const d = [x - A[0], y - A[1]], t = along(d[0] * u[0] + d[1] * u[1]), c = (d[0] * -u[1] + d[1] * u[0]) * wide; return [A[0] + u[0] * t - u[1] * c, A[1] + u[1] * t + u[0] * c]; };
}
/** symbols made of a repeated part, and how many it has at its usual length: made longer they get more of it, not a longer one */
const REPEATS = { 'fixed-ladder': 5, 'cable-ladder': 2, bridge: 5, 'uis-moonmilk': 3, 'uis-wall-calcite': 3, walkway: 2, handrail: 2 };
/** a ladder's rungs, a bridge's boards, moonmilk's scallops: as many as fit, spread evenly from one end to the other */
function again(key, wide, long) {
  const { anchor: A, tip: B } = anchorAndTip(key), L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], T = L * long, put = (t, c) => [A[0] + u[0] * t - u[1] * c * wide, A[1] + u[1] * t + u[0] * c * wide], line = (...P) => ({ p: P.map(([t, c]) => put(t, c)) });
  const name = key.slice(4), n = Math.max(1, Math.round(REPEATS[name] * long)), step = T / n, each = (m, g) => Array.from({ length: m }, (_, i) => g(i));
  if (name === 'fixed-ladder') return [line([0, -.1961], [T, -.1961]), line([0, .1961], [T, .1961]), ...each(n, (i) => line([(i + .5) * step, -.1961], [(i + .5) * step, .1961]))];
  if (name === 'bridge') return [line([0, -.1961], [T, -.1961]), line([T, -.1961], [T, .1961]), line([T, .1961], [0, .1961]), line([0, .1961], [0, -.1961]), ...each(n - 1, (i) => line([(i + 1) * step, -.1961], [(i + 1) * step, .1961]))];
  if (name === 'cable-ladder') { const side = (k) => line(...each(n * 12 + 1, (i) => [i / 12 * step, k * .143 + .0495 * Math.sin(i / 12 * Math.PI * 2)])); return [side(-1), side(1), ...each(n * 2 - 1, (i) => line([(i + 1) * step / 2, -.143], [(i + 1) * step / 2, .143]))]; }
  if (name === 'uis-moonmilk') return [{ p: [...each(n, (i) => each(13, (j) => { const g = j / 12 * Math.PI; return put((i + .5 - Math.cos(g) / 2) * step, Math.sin(g) * .3288); }).slice(i ? 1 : 0)).flat()], z: true }];
  if (name === 'uis-wall-calcite') return each(n, (i) => line([(i + .02) * step, 0], [(i + .5) * step, .6022], [(i + .98) * step, 0]));
  if (name === 'walkway') return [line([0, 0], [T, 0]), line([0, .2972], [T, .2972]), line([0, .52], [T, .52]), ...each(n + 1, (i) => line([i * step, .2972], [i * step, .52]))];
  return [line([0, 0], [T, 0]), ...each(n + 1, (i) => ({ c: put(i * step, 0), r: .0909 * wide }))];
}
/** a choked passage: a longer one holds more blocks, clay or flowstone behind its bar, each the size it was; the number is how far apart two fillings lie */
const FILL = { 'breakdown-choke': 1.21, 'clay-choke': 1.094, 'flowstone-choke': 1.2766 };
function filled(key, wide, long) {
  const { anchor: A, tip: B } = anchorAndTip(key), T = Math.abs(B[0] - A[0]) * long, [bar, ...rest] = symbolDef(key).prims, over = FILL[key.slice(4)], put = (t, y) => [A[0] - t, A[1] + (y - A[1]) * wide], parts = [];
  for (const p of rest) { const P = p.p.map(([x, y]) => [A[0] - x, y]), e = parts.at(-1)?.at(-1).at(-1); if (key === 'sym-breakdown-choke' && e && Math.hypot(e[0] - P[0][0], e[1] - P[0][1]) < .001) parts.at(-1).push(P); else parts.push([P]); }
  const far = (g) => Math.max(...g.flat().map((q) => q[0])), all = []; for (let n = 0; n * over < T; n++) for (const g of parts) all.push(g.map((P) => P.map(([t, y]) => [t + n * over, y])));
  let L = all.filter((g) => far(g) <= T + .02); const tight = !L.length; if (tight) { const m = Math.min(...all.map(far)); L = all.filter((g) => far(g) < m + .02); }
  const near = Math.min(...L.flat(2).map((q) => q[0])), end = Math.max(...L.map(far)), k = (T - near * Math.min(1, long)) / (end - near), whole = tight || key === 'sym-flowstone-choke', from = near * Math.min(1, long);
  return [{ p: bar.p.map(([, y]) => put(0, y)) }, ...L.flatMap((g) => { const X = g.flat().map((q) => q[0]), a = Math.min(...X), w = Math.max(...X) - a, to = whole || end - near - w < .01 ? 0 : (a - near) * ((T - near - w) / (end - near - w) - 1); return g.map((P) => ({ p: P.map(([t, y]) => put(whole ? from + (t - near) * k : t + to, y)) })); })];
}
const remade = new Map();
function shaped(key, wide, long) {
  const { prims } = symbolDef(key); if (wide === 1 && long === 1 || !stretches(key)) return prims;
  const make = long === 1 ? null : REPEATS[key.slice(4)] ? again : FILL[key.slice(4)] ? filled : null; if (make) { const k = [key, wide, long].join(); if (remade.size > 400) remade.clear(); if (!remade.has(k)) remade.set(k, make(key, wide, long)); return remade.get(k); }
  const to = shaper(key, wide, long); return prims.map((p) => p.c ? { ...p, c: to(p.c), r: p.r * wide } : { ...p, p: p.p.map(to) });
}
/** the room a symbol takes in its own space, y up */
export const roomOf = (key, wide = 1, long = 1) => extent(shaped(key, wide, long));
export const LIST = (await (await fetch('symbols.json')).json()).map(([key, name, uis, cat, set, prims]) => ({ key, name, uis, cat, set, prims }));
const BY = new Map(LIST.map((s) => [s.key, s])); export const symbolDef = (k) => BY.get(k) || LIST[0];
export const growsOf = (k) => GROWS[k] || 'center';
const extent = (prims) => { const X = [], Y = []; for (const p of prims) if (p.c) { X.push(p.c[0] - p.r, p.c[0] + p.r); Y.push(p.c[1] - p.r, p.c[1] + p.r); } else for (const q of p.p) { X.push(q[0]); Y.push(q[1]); } return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; };
export function anchorAndTip(key) {
  const way = growsOf(key); if (way === 'center') return { anchor: [0, 0], tip: [0, 1] };
  const own = ENDS[key.slice(4)]; if (own) return { anchor: own[0], tip: own[1] };
  const e = extent(symbolDef(key).prims), mx = e.x0 <= 0 && e.x1 >= 0 ? 0 : (e.x0 + e.x1) / 2, my = e.y0 <= 0 && e.y1 >= 0 ? 0 : (e.y0 + e.y1) / 2;
  return { down: { anchor: [mx, e.y1], tip: [mx, e.y0] }, up: { anchor: [mx, e.y0], tip: [mx, e.y1] }, right: { anchor: [e.x0, my], tip: [e.x1, my] }, left: { anchor: [e.x1, my], tip: [e.x0, my] } }[way];
}
/** a click (`release` null) gives `size` and the usual way up; a drag runs from the attaching end to the other */
export function placeSymbol(key, press, release, size, long = 1) {
  const { anchor, tip } = anchorAndTip(key), dx = tip[0] - anchor[0], dy = tip[1] - anchor[1], span = Math.hypot(dx, dy); let r = size, ux = 0, uy = 1;
  if (release) { const D = [release[0] - press[0], release[1] - press[1]], turn = Math.atan2(D[1], D[0]) - Math.atan2(dy, dx); r = Math.hypot(...D) / span / long; ux = -Math.sin(turn); uy = Math.cos(turn); }
  const o = [press[0] - r * (anchor[0] * uy + anchor[1] * ux), press[1] - r * (-anchor[0] * ux + anchor[1] * uy)]; return [o, [o[0] + r * ux, o[1] + r * uy]];
}
/** what hangs or stands straight whatever the slope of its wall, where a drawing shows the cave from the side: down is -1, up is 1, 0 for the rest */
const PLUMB = new Set('stalactite uis-stalactite soda-straw uis-soda-straw uis-curtain drapery drip-seep root pendant cable-ladder rope-drop rebelay stalagmite uis-stalagmite column uis-pillar clay-tree seed-germination fixed-ladder camp uis-camp altar'.split(' ')); export const plumbOf = (key) => PLUMB.has(key.slice(4)) ? growsOf(key) === 'down' ? -1 : 1 : 0;
/** what is a note on the map and not a thing in the cave; it shows whole over the paper, and the rest lies under it */
const NOTES = new Set('ceiling-height north-arrow uis-north-arrow uis-altitude uis-section-arrow section-marker fixed-point uis-survey-point entrance uis-entrance-arrow continuation danger dig air-draught uis-air-draught'.split(' ')); export const underOf = (key) => !NOTES.has(key.slice(4));
/** a symbol sitting on a wall at `spot`, `n` pointing off the wall: grown out of it, laid along it, or stood on it by its foot */
export function seated(key, spot, n, size, turn, long = 1) {
  const { anchor, tip } = anchorAndTip(key), side = ALONG[key.slice(4)], a = turn / 57.29578, spin = ([x, y]) => [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)], [nx, ny] = spin(n), at = (from, up) => { const w = carried(from, up[0] * size, up[1] * size), p = [spot[0] - w[0], spot[1] - w[1]]; return [p, [p[0] + up[0] * size, p[1] + up[1] * size]]; };
  if (side) return at([anchor[0] + (tip[0] - anchor[0]) / 2 * long, anchor[1] + (tip[1] - anchor[1]) / 2 * long], [nx * side, ny * side]); if (growsOf(key) === 'center') return at([0, extent(symbolDef(key).prims).y0], [nx, ny]);
  const L = Math.hypot(tip[0] - anchor[0], tip[1] - anchor[1]); return placeSymbol(key, spot, [spot[0] + nx * L * size, spot[1] + ny * L * size], size);
}
/** how long and how wide a symbol of size 1 is: end to end, and across (null where it has no ends) */
export function reachOf(key) { const { anchor, tip } = anchorAndTip(key), e = extent(symbolDef(key).prims); const long = growsOf(key) === 'center' ? null : Math.hypot(tip[0] - anchor[0], tip[1] - anchor[1]), side = Math.abs(tip[0] - anchor[0]) > Math.abs(tip[1] - anchor[1]); return { long, wide: side ? e.y1 - e.y0 : e.x1 - e.x0 }; }
export const shapeOf = (p, q) => ({ size: Math.hypot(q[0] - p[0], q[1] - p[1]), turn: (Math.atan2(q[0] - p[0], q[1] - p[1]) * 57.29578 + 360) % 360 });
const carried = ([x, y], ux, uy) => [x * uy + y * ux, -x * ux + y * uy];
/** the two points a symbol is held by, the same two it was placed with: `base`, where it attaches (a stalactite's ceiling, a stalagmite's floor), and `tip`, its other end */
export function endsOf(key, p, q, long = 1) { const v = [q[0] - p[0], q[1] - p[1]], { anchor, tip } = anchorAndTip(key), at = (c) => { const w = carried(c, ...v); return [p[0] + w[0], p[1] + w[1]]; }; return { base: at(anchor), tip: at([anchor[0] + (tip[0] - anchor[0]) * long, anchor[1] + (tip[1] - anchor[1]) * long]) }; }
/** a symbol of this size and turn that attaches at `base` */
export function heldAt(key, base, size, turn) { const v = [size * Math.sin(turn / 57.29578), size * Math.cos(turn / 57.29578)], w = carried(anchorAndTip(key).anchor, ...v), p = [base[0] - w[0], base[1] - w[1]]; return [p, [p[0] + v[0], p[1] + v[1]]]; }

/* ---------- drawing ---------- */
const f = (v) => +v.toFixed(3);
const plain = (prims) => prims.map((p) => [p.c ? `M${f(p.c[0] + p.r)} ${f(-p.c[1])}A${p.r} ${p.r} 0 1 0 ${f(p.c[0] - p.r)} ${f(-p.c[1])}A${p.r} ${p.r} 0 1 0 ${f(p.c[0] + p.r)} ${f(-p.c[1])}` : 'M' + p.p.map((q) => `${f(q[0])} ${f(-q[1])}`).join('L') + (p.z ? 'Z' : ''), p.f]);
/** a number from 0 to 99 out of a symbol's id, for the ones that have no seed of their own */
export const seedOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 99991; return h % 100; };
const drawn = new Map();
/** a symbol around 0,0 with radius 1 and up at the top; `w` is its line width in that space, `seed` which of its many hand drawings, `much` how loose the hand is, 0 to 1 */
export function symbolBody(key, hand, ink, paper, w, wide = 1, long = 1, seed = 7, much = .5) {
  if (!stretches(key)) wide = long = 1; const own = symbolDef(key), prims = shaped(own.key, wide, long), g = S('g', { stroke: ink, fill: 'none', 'stroke-width': f(w), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  if (!hand) { for (const [d, solid] of plain(prims)) g.append(S('path', { d, fill: solid ? ink : null })); return g; }
  const { anchor: A, tip: B } = anchorAndTip(own.key), held = growsOf(own.key) === 'center' ? [A] : [A, [A[0] + (B[0] - A[0]) * long, A[1] + (B[1] - A[1]) * long]];
  const k = [own.key, seed, f(wide), f(long), much].join(); if (drawn.size > 4000) drawn.clear(); if (!drawn.has(k)) drawn.set(k, byHand(own.key.slice(4), prims, seed, { held, long, wide, much }));
  for (const s of drawn.get(k)) g.append(S('path', { d: s.d, fill: s.ink ? ink : s.body && paper ? paper : null, 'stroke-width': s.m && s.m !== 1 ? f(w * s.m) : null })); return g;
}
export const tile = (key, hand) => { const s = S('svg', { viewBox: '-1.2 -1.2 2.4 2.4' }, symbolBody(key, hand, 'currentColor', null, .08)); if (growsOf(key) !== 'center') { const [x, y] = anchorAndTip(key).anchor; s.append(S('circle', { cx: x, cy: -y, r: .17, style: 'fill:var(--gold)' })); } return s; };
const base = (s) => s.name.replace(/ \(.*\)$/, '').toLowerCase();
/** a search looks through both standards; otherwise the chosen standard's version of a shared symbol is shown */
export function visible(query, standard) { const q = query.trim().toLowerCase(); if (q) return LIST.filter((s) => [s.name, s.uis, s.cat].some((t) => t.toLowerCase().includes(q))); const own = new Set(LIST.filter((s) => s.set === standard).map(base)); return LIST.filter((s) => s.set === standard || !['nss', 'uis'].includes(s.set) || !own.has(base(s))); }
/* ---------- a stroke of symbols, and the legend ---------- */
const chance = (seed, n) => { let s = (seed * 7919 + n * 48271 + 17) % 2147483647; for (let i = 0; i < 3; i++) s = s * 16807 % 2147483647; return s / 2147483647; };
/** spots along a stroke about `gap` apart, each a little off it: [x, y, size, turn], size as a part of 1 and turn in degrees either way */
export function spill(P, gap, seed) {
  const out = []; let left = 0;
  for (let i = 0; i < P.length - 1 && out.length < 600; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (left <= L && out.length < 600) { const t = L ? left / L : 0, n = out.length * 4, r = (k) => chance(seed + 1, n + k); out.push([a[0] + (b[0] - a[0]) * t + (r(0) - .5) * gap * .45, a[1] + (b[1] - a[1]) * t + (r(1) - .5) * gap * .45, .6 + r(2) * .7, (r(3) - .5) * 50]); left += gap; }
    left -= L; }
  return out;
}
export const LEGENDS = ['Boxed list', 'Plain list', 'Row along the foot'];
/** the legend's drawing and size in inches, with its top left at 0,0. `keys` are the symbols in order, `wide(text, size, bold)` measures words, `room` is how far a row may run */
export function legendArt({ form, title, cols = 1 }, st, keys, { hand, paper, wide, room }) {
  const z = st.size / 72, r = z * .85, pad = z * .9, high = z * 2.1, g = S('g', {}), row = form === LEGENDS[2], font = { 'font-family': st.font, 'font-size': f(z), 'font-style': st.italic ? 'italic' : null, 'font-weight': st.bold ? 700 : null, fill: st.stroke };
  const cell = Math.max(...keys.map((k) => wide(symbolDef(k).name, z, st.bold))) + r * 2 + z * .7, gap = z * 1.6, head = !row && title ? z * 2 : 0, most = Math.max(1, Math.floor((room - 2 * pad + gap) / (cell + gap))), n = Math.min(keys.length, row ? most : Math.min(cols, most)), rows = Math.ceil(keys.length / n);
  const w = row ? room : Math.max(n * cell + (n - 1) * gap, title ? wide(title, z * 1.2, true) : 0) + 2 * pad, h = rows * high + head + pad, line = Math.max(.008, z * .06);
  g.append(S('rect', { width: f(w), height: f(h), fill: form === LEGENDS[0] ? paper : '#0000', stroke: form === LEGENDS[0] ? st.stroke : null, 'stroke-width': f(line) })); if (row) g.append(S('path', { d: `M0 0H${f(w)}`, stroke: st.stroke, 'stroke-width': f(line) }));
  if (head) g.append(S('text', { ...font, x: f(pad), y: f(pad * .5 + z * 1.2), 'font-size': f(z * 1.2), 'font-weight': 700 }, title));
  const step = row ? (w - 2 * pad + gap) / n : cell + gap;
  keys.forEach((k, i) => { const c = row ? i % n : Math.floor(i / rows), j = row ? Math.floor(i / n) : i % rows, x = pad + c * step, y = pad * .5 + head + (j + .5) * high; const e = extent(symbolDef(k).prims); g.append(S('g', { transform: `translate(${f(x + r - (e.x0 + e.x1) / 2 * r)} ${f(y + (e.y0 + e.y1) / 2 * r)}) scale(${f(r)})` }, symbolBody(k, hand(k), st.stroke, null, .09)), S('text', { ...font, x: f(x + r * 2 + z * .7), y: f(y + z * .34) }, symbolDef(k).name)); });
  return { g, w, h };
}
