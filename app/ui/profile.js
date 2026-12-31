// The cave from the side. Two ways, as cavers draw them: projected (seen from one direction) and
// extended (a route pulled out straight, so nothing hides behind anything else). Side coordinates
// are [distance to the right, elevation, nearness to the viewer], in feet.
import { Cave } from './cave.js';
import { land, DATUM } from './topo.js';
const NS = 'http://www.w3.org/2000/svg';
const S = (t, a = {}, ...c) => { const e = document.createElementNS(NS, t); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); e.append(...c); return e; };
const PIECES = 8, f = (v) => +v.toFixed(3), key = (p) => p.map((v) => v.toFixed(1)).join();
export const COMPASS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
export const compass = (b) => COMPASS[Math.round(b / 22.5) % 16];
const right = (b) => [Math.cos(b / 57.29578), -Math.sin(b / 57.29578)];

/** the direction that shows the cave's longest side, with the entrance to the left */
export function bestFace(cave) {
  let best = [0, 0]; for (let b = 0; b < 360; b += 5) { const d = right(b), x = (l) => l.a[0] * d[0] + l.a[1] * d[1], [lo, hi] = cave.legs.reduce(([a, b], l) => [Math.min(a, x(l)), Math.max(b, x(l))], [Infinity, -Infinity]), w = hi - lo; if (x(cave.legs[0]) - lo < w / 2 && w > best[0] * 1.02) best = [w, b]; } return best[1];
}
const known = new WeakMap(), letters = (n) => (n > 25 ? letters(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);
/** what an extended profile can unroll: the main route from the entrance, then each run */
export function routes(cave) {
  if (known.has(cave)) return known.get(cave);
  const rows = cave.base.length / PIECES, at = (i) => cave.base[i], ends = Array.from({ length: rows }, (_, i) => [key(at(i * PIECES).a), key(at(i * PIECES + PIECES - 1).b)]), size = (i) => { let n = 0; for (let k = 0; k < PIECES; k++) { const l = at(i * PIECES + k); n += Math.hypot(...l.b.map((v, j) => v - l.a[j])); } return n; };
  const next = new Map(); ends.forEach(([a, b], i) => { const n = size(i); for (const [p, q, d] of [[a, b, 1], [b, a, 0]]) next.set(p, [...(next.get(p) || []), [q, i, d, n]]); });
  const far = new Map([[ends[0][0], 0]]), from = new Map(), left = new Set(next.keys());
  while (left.size) { let p = null; for (const q of left) if (far.has(q) && (p == null || far.get(q) < far.get(p))) p = q; if (p == null) break; left.delete(p); for (const [q, i, d, n] of next.get(p)) if (!far.has(q) || far.get(q) > far.get(p) + n) { far.set(q, far.get(p) + n); from.set(q, [p, i, d]); } }
  let end = [...far].sort((a, b) => b[1] - a[1])[0][0]; const main = []; while (from.has(end)) { const [p, i, d] = from.get(end); main.unshift([i, d]); end = p; }
  const out = [['Main route', main]]; let run = []; for (let i = 0; i < rows; i++) { if (run.length && ends[i][0] !== ends[i - 1][1]) { out.push(['Run ' + letters(out.length - 1), run]); run = []; } run.push([i, 1]); } out.push(['Run ' + letters(out.length - 1), run]); known.set(cave, out); return out;
}
export class Side extends Cave {
  constructor(cave, o) {
    super([[0, 0, 0, 1, 1, 0, 0, 1]]); const h = .95; this.base = [];
    if (o.kind === 'Extended') { let s = 0; const all = routes(cave), R = (all.find((r) => r[0] === o.route) || all[0])[1]; this.trail = [];
      for (const [i, on] of R) for (let j = 0; j < PIECES; j++) { const n = i * PIECES + (on ? j : PIECES - 1 - j), l = cave.legs[n], [a, ra, b, rb] = on ? [l.a, l.ra, l.b, l.rb] : [l.b, l.rb, l.a, l.ra], s1 = s + Math.hypot(b[0] - a[0], b[1] - a[1]); this.trail.push([s, a[0], a[1], a[2]], [s1, b[0], b[1], b[2]]); this.base.push({ a: [s, a[2], 0], ra: ra * h, b: [s1, b[2], 0], rb: rb * h, n, back: !on }); s = s1; } }
    else { const d = right(o.face), t = [-Math.sin(o.face / 57.29578), -Math.cos(o.face / 57.29578)], q = (p) => [p[0] * d[0] + p[1] * d[1], p[2], p[0] * t[0] + p[1] * t[1]]; this.dir = d; this.to = t; this.base = cave.legs.map((l, n) => ({ a: q(l.a), ra: l.ra * h, b: q(l.b), rb: l.rb * h, n })); }
    const c = this.base.flatMap((l) => [[...l.a, l.ra], [...l.b, l.rb]]); this.lo = [0, 1, 2].map((k) => c.reduce((m, p) => Math.min(m, p[k] - (k < 2 ? p[3] : 0)), Infinity)); this.hi = [0, 1, 2].map((k) => c.reduce((m, p) => Math.max(m, p[k] + (k < 2 ? p[3] : 0)), -Infinity)); this.mid = [(this.lo[0] + this.hi[0]) / 2, 0]; this.side = true; this.shape([]);
    const by = new Map(); for (const l of this.legs) { const r = Math.max(.5, Math.round((l.ra + l.rb) * 2) / 4); by.set(r, (by.get(r) || '') + `M${f(l.a[0])} ${f(-l.a[1])}L${f(l.b[0])} ${f(-l.b[1])}`); } this.lines = [...by];
  }
  /** remembers a spot by the passage it belongs to, so it stays there when the view turns */
  pin(p) { let best = null; for (const l of this.legs) { const { t, dist } = this.on(l, p), d = Math.max(0, dist - (l.ra + (l.rb - l.ra) * t)), z = l.a[2] + (l.b[2] - l.a[2]) * t; if (!best || d < best.d - 1e-6 || (d <= best.d + 1e-6 && z > best.z + .5)) best = { d, z, l, t }; } const { l, t } = best; return [l.n, l.back ? 1 - t : t, ...[0, 1].map((k) => p[k] - l.a[k] - (l.b[k] - l.a[k]) * t)]; }
  spot([n, t, x, y]) { const l = this.legs.find((l) => l.n === n); if (!l) return null; if (l.back) t = 1 - t; return [l.a[0] + (l.b[0] - l.a[0]) * t + x, l.a[1] + (l.b[1] - l.a[1]) * t + y]; }
  /** the floor under a spot, and the height of the ceiling above it */
  floor(p) { let q = [...p], h = this.at(q); if (!h || h.d >= 0) { const [n, t] = this.pin(p); q = this.spot([n, t, 0, 0]); } const go = (s) => { let y = q[1]; for (let i = 0; i < 1200; i++) { const h = this.at([q[0], y + s * .25]); if (!h || h.d >= 0) break; y += s * .25; } return y; }; const lo = go(-1); return { p: [q[0], lo], high: go(1) - lo }; }
  /** where on the map a spot along the ground line lies, and back: [distance across, how far off the line] */
  place(s) { if (!this.trail) return [this.dir[0] * s, this.dir[1] * s]; const T = this.trail; let i = T.findIndex((p) => p[0] >= s); if (i < 0) i = T.length - 1; const a = T[Math.max(0, i - 1)], b = T[i], w = b[0] - a[0], t = w > 1e-6 ? Math.max(0, Math.min(1, (s - a[0]) / w)) : 0; return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /** z tells spots that lie over one another in a shaft apart */
  across(x, y, z) { if (!this.trail) return [x * this.dir[0] + y * this.dir[1], Math.abs(x * this.to[0] + y * this.to[1])]; let best = [0, 1e9], least = 1e9; for (const [s, a, b, c] of this.trail) { const d = Math.hypot(a - x, b - y), far = z == null ? d : Math.hypot(d, c - z); if (far < least) { least = far; best = [s, d]; } } return best; }
  /** the passages' highest and lowest points between two distances */
  span(a, b) { let hi = -1e9, lo = 1e9; for (const l of this.legs) { if (Math.max(l.a[0], l.b[0]) < a || Math.min(l.a[0], l.b[0]) > b) continue; hi = Math.max(hi, l.a[1] + l.ra, l.b[1] + l.rb); lo = Math.min(lo, l.a[1] - l.ra, l.b[1] - l.rb); } return hi < lo ? [this.hi[1], this.lo[1]] : [hi, lo]; }
  /** ground elevation at a distance across the view, from the entrance: near it, and the tallest hill behind */
  ground(s) {
    if (this.trail) { const T = this.trail; let i = T.findIndex((p) => p[0] >= s); if (i < 0) i = T.length - 1; const a = T[Math.max(0, i - 1)], b = T[i], w = b[0] - a[0], t = w > 1e-6 ? Math.max(0, Math.min(1, (s - a[0]) / w)) : 0, over = s < T[0][0] ? s - T[0][0] : s > T.at(-1)[0] ? s - T.at(-1)[0] : 0, z = land(a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t) - DATUM + (over < 0 ? over * .22 : -over * .12); return [z, z]; }
    const at = (u) => land(this.dir[0] * s + this.to[0] * u, this.dir[1] * s + this.to[1] * u) - DATUM; let far = -1e9; for (let u = -40; u > -700; u -= 45) far = Math.max(far, at(u)); return [at(0), far];
  }
}

/* ---------- the hillside ---------- */
const hash = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 8) / 16777216; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
export const ROCKS = ['Limestone', 'Sandstone', 'Shale', 'Plain'];
/** near, far: ground lines in sheet inches; bot: where the rock is cut off. Marks are sized for paper, not for the cave. */
export function hillArt(id, near, far, bot, g, { ink, paper, rock, dark }) {
  const x0 = near[0][0], x1 = near.at(-1)[0], line = (P) => 'M' + P.map((p) => `${f(p[0])} ${f(p[1])}`).join('L'), edge = []; for (let x = x1; x > x0; x -= .06) edge.push([x, bot + (noise(x * 2.5, 8) + noise(x * 9, 3) * .35 - .67) * .4]); edge.push([x0, bot]);
  const body = line([...near, ...edge]) + 'Z', top = Math.min(...near.map((p) => p[1])), out = S('g'), clip = 'hc' + id, slope = Math.tan(g.dip / 57.29578), mid = (x0 + x1) / 2, reach = Math.abs(slope) * (x1 - x0) / 2, bend = (x, b) => b + (x - mid) * slope + (noise(x / 1.6, b * 1.4) - .5) * .2;
  const yAt = (x) => { const i = Math.max(1, near.findIndex((p) => p[0] >= x)), a = near[i - 1], b = near[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / ((b[0] - a[0]) || 1))); };
  const cutAt = (x) => near[Math.max(0, Math.min(near.length - 1, Math.round((x - x0) / ((x1 - x0) / (near.length - 1)))))][2], turf = near.reduce((d, p, i) => p[2] ? d : d + `${!i || near[i - 1][2] ? 'M' : 'L'}${f(p[0])} ${f(p[1])}`, '');
  if (g.behind && !near.some((p) => p[2])) { const grad = 'hf' + id, t2 = Math.min(...far.map((p) => p[1])); out.append(S('linearGradient', { id: grad, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: t2, y2: t2 + 3.2 }, S('stop', { offset: 0, 'stop-color': rock, 'stop-opacity': dark ? .55 : .75 }), S('stop', { offset: 1, 'stop-color': rock, 'stop-opacity': .2 })), S('path', { d: line([...far, [x1, bot], [x0, bot]]) + 'Z', fill: `url(#${grad})` }), S('path', { d: line(far), fill: 'none', stroke: ink, 'stroke-width': .009, opacity: .45 })); }
  out.append(S('clipPath', { id: clip }, S('path', { d: body })), S('path', { d: body, fill: paper }), S('path', { d: body, fill: rock }));
  let beds = '', joints = '', tint = '', dots = ''; const K = g.rock, size = g.bed * (K === 'Shale' ? .38 : 1);
  if (K !== 'Plain') for (let b = top - reach - .3, n = 0; b < bot + reach + .3; n++) {
    const th = size * [.68, 1.2, .48, .96][n % 4] * (.8 + .5 * hash(n, 5));
    if (n % 4 === 2) { const P = [], R = []; for (let x = x0; x < x1 + .12; x += .12) { P.push([x, bend(x, b)]); R.unshift([x, bend(x, b + th)]); } tint += line([...P, ...R]) + 'Z'; }
    for (let x = x0 - hash(n, 1) * .5; x < x1; ) { const l = (K === 'Shale' ? .12 : .26) + hash(n, x * 97) * (K === 'Shale' ? .5 : 1), P = []; for (let i = 0; i <= 5; i++) { const w = x + l * i / 5; P.push([w, bend(w, b)]); } beds += line(P); x += l + .03 + hash(x * 89, n) * (K === 'Sandstone' ? .3 : .09); }
    if (K === 'Limestone') for (let x = x0 + hash(n, 3) * .3; x < x1; x += .16 + hash(x * 91, n + 50) * (n % 4 ? .34 : .15) * (1 + size)) { const y = bend(x, b), h = (bend(x, b + th) - y) * (.6 + .4 * hash(x * 83, 9)); joints += `M${f(x)} ${f(y)}l${f((.05 - .1 * hash(x * 79, 3)) * h)} ${f(h)}`; }
    if (K === 'Sandstone') { for (let x = x0; x < x1; x += .035 + hash(x * 71, n) * .06) dots += `M${f(x)} ${f(bend(x, b + th * hash(n, x * 61)))}h.004`; if (n % 3 === 1) for (let x = x0 + hash(n, 6); x < x1; x += .09) joints += `M${f(x)} ${f(bend(x, b))}q${f(-th * .3)} ${f(th * .7)} ${f(-th * .9)} ${f(th)}`; }
    b += th; }
  let soil = ''; for (let i = 0, n = (x1 - x0) * 90; i < n; i++) { const x = x0 + (x1 - x0) * hash(i, 81); if (cutAt(x)) continue; const q = hash(i, 82) ** 2 * .34; soil += `M${f(x)} ${f(yAt(x) + .02 + q)}h.004`; }
  const pen = { fill: 'none', stroke: ink, 'stroke-linecap': 'round' };
  out.append(S('g', { 'clip-path': `url(#${clip})` }, S('g', { opacity: g.marks }, S('path', { d: tint, fill: ink, opacity: .09 }), S('path', { ...pen, d: beds, 'stroke-width': .0085, opacity: .55 }), S('path', { ...pen, d: joints, 'stroke-width': .0075, opacity: .6 }), S('path', { ...pen, d: dots, 'stroke-width': .012, opacity: .6 })), S('path', { ...pen, d: soil, 'stroke-width': .013, opacity: .5 })));
  let grass = ''; for (let i = 0, n = (x1 - x0) * 42; i < n; i++) { const x = x0 + (x1 - x0) * hash(i, 91); if (noise(x * 3, 4) < .36 || cutAt(x)) continue; grass += `M${f(x)} ${f(yAt(x))}l${f((hash(i, 92) - .5) * .035)} ${f(-.03 - hash(i, 93) * .055)}`; }
  out.append(S('path', { ...pen, d: turf, 'stroke-width': .034, 'stroke-linejoin': 'round' }), S('path', { ...pen, d: grass, 'stroke-width': .009 })); return out;
}
/** the tall scale: black and white steps, numbers, and faint level lines across the view */
export function tallScale(o, box, rows, z, { ink, paper, strip, unit = true }) {
  const w = z * .75, x = o.at === 'Right' ? box[2] + z * 1.2 : box[0] - z * 1.2 - w, out = S('g'), n = rows.length - 1, s = o.at === 'Right' ? 1 : -1, tx = o.at === 'Right' ? x + w + z * .5 : x - z * .5, a = o.at === 'Right' ? 'start' : 'end';
  for (let i = 0; i < n; i++) out.append(S('rect', { x, y: rows[i][1], width: w, height: rows[i + 1][1] - rows[i][1], fill: i % 2 ? paper : ink })); out.append(S('rect', { x, y: rows[0][1], width: w, height: rows[n][1] - rows[0][1], fill: 'none', stroke: ink, 'stroke-width': z * .07 }));
  const text = (t, y, i) => S('text', { x: tx, y, 'font-size': z, 'text-anchor': a, 'font-family': 'Georgia', 'font-style': i, fill: ink, stroke: paper, 'stroke-width': z * .2, 'paint-order': 'stroke' }, t); rows.forEach(([v, y], i) => { if (i % 2 === 0) out.append(text((v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US'), y + z * .34)); }); if (unit) out.append(text('ft', rows[0][1] - z * .9, 'italic'));
  if (strip) for (const [y, h, c] of strip) out.append(S('rect', { x: o.at === 'Right' ? x - z * .45 : x + w + z * .1, y, width: z * .35, height: h, fill: c })); return out;
}
