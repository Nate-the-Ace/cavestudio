// Caving rope: how it hangs, its looks, and what it hangs from and ends in. All in inches of the sheet, y down. Nothing here knows the sheet; each part comes back as the attributes of a path.
export const LOOKS = ['Twisted', 'Plain', 'Flecked', 'Outlined', "CaveCAD's loops"], MARKS = ['Bolt', 'Two-bolt Y-hang', 'Natural anchor', 'No mark'], ENDS = ['Coil on the floor', 'Straight to the floor', 'Stops short with a knot', 'Into a rope bag', 'At the last anchor'];
export const COLOR = '#b5541d', start = () => ({ look: LOOKS[0], color: COLOR, width: null, slack: .06, top: MARKS[0], mid: MARKS[0], end: ENDS[0], free: false, len: true });
const f = (v) => +v.toFixed(4), D = Math.hypot;
export const long = (P) => P.reduce((s, p, i) => i ? s + D(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
/** the spot a part t (0 to 1) of the way along, with its direction */
export const at = (P, t) => { let d = long(P) * t; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], s = D(b[0] - a[0], b[1] - a[1]); if (d <= s || i === P.length - 1) { const k = s ? Math.min(1, d / s) : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; } d -= s; } return [...P[0], 0]; };
/** where along P the spot q is nearest: [distance, part of the way] */
export const near = (P, q) => { const L = long(P) || 1; let best = [1e9, 0], s = 0; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], x = b[0] - a[0], y = b[1] - a[1], n = D(x, y), t = n ? Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / n / n)) : 0, d = D(a[0] + x * t - q[0], a[1] + y * t - q[1]); if (d < best[0]) best = [d, (s + n * t) / L]; s += n; } return best; };
/** a rope between two points it is held at, longer than the straight way by `slack` */
export const sag = (a, b, slack, n = 20) => { const d = D(b[0] - a[0], b[1] - a[1]) || 1e-6, h = Math.sqrt(.375 * d * d * slack) * Math.min(1, Math.abs(b[0] - a[0]) / d * 1.6 + .02); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 4 * h * t * (1 - t)]; }); };
/** the same seen from above, where it lies to one side */
export const bow = (a, b, slack, way, n = 16) => { const x = b[0] - a[0], y = b[1] - a[1], h = Math.sqrt(.375 * slack) * .5 * way; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 4 * h * t * (1 - t); return [a[0] + x * t - y * s, a[1] + y * t + x * s]; }); };
/** rounds the corners between the ends */
export const soft = (P) => { if (P.length < 3) return P; const o = [P[0]], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (let i = 1; i < P.length - 1; i++) { const a = i === 1 ? P[0] : mid(P[i - 1], P[i]), b = i === P.length - 2 ? P[i + 1] : mid(P[i], P[i + 1]); for (let j = 1; j <= 10; j++) { const t = j / 10, u = 1 - t; o.push([0, 1].map((k) => u * u * a[k] + 2 * t * u * P[i][k] + t * t * b[k])); } } return o; };
/** a freehand stroke's own curve from point i to the next */
export const span = (P, i, n = 8) => { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; return Array.from({ length: n + 1 }, (_, j) => { const t = j / n; return [0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)); }); };
/** fewer points for a freehand stroke, none further off than e */
export const thin = (P, e) => { if (P.length < 3) return P; const [a, b] = [P[0], P.at(-1)], x = b[0] - a[0], y = b[1] - a[1], n = D(x, y); let w = 0, k = 0; P.forEach((p, i) => { const d = n ? Math.abs((p[0] - a[0]) * y - (p[1] - a[1]) * x) / n : D(p[0] - a[0], p[1] - a[1]); if (d > w) { w = d; k = i; } }); return w > e ? [...thin(P.slice(0, k + 1), e).slice(0, -1), ...thin(P.slice(k), e)] : [a, b]; };
export const line = (P) => 'M' + P.map((p) => `${f(p[0])} ${f(p[1])}`).join('L');
const oval = (x, y, a, b, t = 0) => { const c = Math.cos(t) * a, s = Math.sin(t) * a, r = `A${f(a)} ${f(b)} ${f(t * 57.2958)} 1 1 `; return `M${f(x - c)} ${f(y - s)}${r}${f(x + c)} ${f(y + s)}${r}${f(x - c)} ${f(y - s)}`; };
/** a rope through P, w wide */
export const strokes = (P, look, w, color) => {
  const L = long(P); if (P.length < 2 || !L) return []; const d = line(P), pen = (stroke, k, d1 = d) => ({ d: d1, stroke, 'stroke-width': f(w * k), fill: 'none' }), spots = (from, step) => { const o = []; let i = 1, s = 0, n = 0; for (let d = from; d < L; d += step) { while (i < P.length && s + (n = D(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])) < d) { s += n; i++; } if (i >= P.length) break; const t = (d - s) / (n || 1); o.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0])]); } return o; }, far = Math.max(w, L / 4000), bar = (x, y, a, r) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return `M${f(x - c)} ${f(y - s)}L${f(x + c)} ${f(y + s)}`; };
  if (look === 'Twisted') return [pen('#3a2018', 1.7), pen(color, 1.25), { ...pen('#ffe8c4', .3, spots(w, far * 1.35).map(([x, y, a]) => bar(x, y, a + .9, w * .55)).join('') || d), 'stroke-opacity': .85 }];
  if (look === 'Flecked') return [pen(color, 1.6), { ...pen('#ffe9c4', .7, spots(w, far * 3.8).map(([x, y, a]) => bar(x, y, a, w * .6)).join('') || d), 'stroke-linecap': 'butt' }];
  if (look === 'Outlined') return [pen('#2f221d', 2), pen('#fff3dc', 1.05)];
  if (look === LOOKS[4]) return [pen(color, .75, spots(w * 2, far * 3.7).map(([x, y, a]) => oval(x, y, w * 2, w * .95, a)).join('') || d)];
  return [pen(color, 1)];
};
const wave = (n) => Math.sin(n * 2.3) * .5 + Math.sin(n * 5.1 + 1) * .3, INK = '#2f221d';
/** how far along from its spot an anchor of two parts gathers into the rope */
export const gather = (kind, w) => kind === MARKS[1] || kind === MARKS[2] ? 10 * w : 0;
export const bolt = ([x, y], w) => { const r = w * 2.2; return [{ d: oval(x, y, r, r), fill: '#fff6e4', stroke: INK, 'stroke-width': f(r * .32) }, { d: [-1, 1].map((s) => `M${f(x - r * .55)} ${f(y - s * r * .55)}L${f(x + r * .55)} ${f(y + s * r * .55)}`).join(''), fill: 'none', stroke: INK, 'stroke-width': f(r * .32) }]; };
export const knot = ([x, y], w, color) => [{ d: oval(x, y, w * 1.7, w * 2.3), fill: color, stroke: '#3a2018', 'stroke-width': f(w * .4) }];
/** an anchor at p, the rope leaving it along dir: what lies under the rope, and what lies over it */
export const anchor = (kind, p, dir, w, look, color) => {
  const [c, s] = dir, to = (a, b) => [p[0] - s * a * w + c * b * w, p[1] + c * a * w + s * b * w], K = to(0, 10);
  if (kind === MARKS[0]) return [[], bolt(p, w)];
  if (kind === MARKS[1]) return [[...strokes([to(-8, 0), K], look, w, color), ...strokes([to(8, 0), K], look, w, color)], [...knot(K, w, color), ...bolt(to(-8, 0), w), ...bolt(to(8, 0), w)]];
  if (kind === MARKS[2]) return [[{ d: line([to(-6, -4), to(-4.6, 3), to(-1, 5.6), to(3.4, 3.4), to(5.4, -4)]) + 'Z', fill: '#e9dec7', stroke: INK, 'stroke-width': f(w * .6) }, { d: `M${to(-5.2, 0)}Q${to(0, 4)} ${to(4.6, 0)}M${to(-5.2, 0)}L${K}L${to(4.6, 0)}`, fill: 'none', stroke: '#40566a', 'stroke-width': f(w) }], knot(K, w, color)];
  return [[], []]; };
export const coil = ([x, y], w, look, color) => Array.from({ length: 4 }, (_, i) => strokes(Array.from({ length: 33 }, (_, j) => { const a = j / 32 * 6.2832; return [x + Math.cos(a) * w * (7 - i * .7) + wave(i) * w * 1.6, y - w * 1.2 - i * w * 1.2 + Math.sin(a) * w * 2]; }), look, w * .85, color)).flat();
export const BAG = 12, bag = ([x, y], w) => [{ d: `M${f(x - w * 3.4)} ${f(y)}Q${f(x - w * 4)} ${f(y)} ${f(x - w * 4)} ${f(y - w)}V${f(y - w * 11)}Q${f(x)} ${f(y - w * 12.6)} ${f(x + w * 4)} ${f(y - w * 11)}V${f(y - w)}Q${f(x + w * 4)} ${f(y)} ${f(x + w * 3.4)} ${f(y)}Z`, fill: '#4e6a78', stroke: INK, 'stroke-width': f(w * .5) }, { d: `M${f(x - w * 4)} ${f(y - w * 9.3)}H${f(x + w * 4)}`, fill: 'none', stroke: INK, 'stroke-width': f(w * .5) }];
/** the descender on a harness at `tie`, and with `off` the rope tied off round it, so both hands are free. In the figure's own units */
export const rack = ([x, y], off, color) => {
  const L = (P) => line(P.map(([a, b]) => [x + a, y - b])), frame = L([[-.15, .72], [-.15, -.2], [0, -.34], [.15, -.2], [.15, .72]]), bars = [.05, .33, .6].map((b) => L([[-.24, b], [.24, b]])).join(''), o = [{ d: frame + bars, fill: 'none', stroke: '#3a2c28', 'stroke-width': .26 }, { d: frame + bars, fill: 'none', stroke: '#d9b04c', 'stroke-width': .12 }]; if (!off) return o;
  const turn = L(Array.from({ length: 61 }, (_, i) => { const a = (-90 + 450 * i / 60) * Math.PI / 180; return [.05 + (.36 + i * .001) * Math.cos(a), .4 + (.52 - i * .0025) * Math.sin(a)]; })), end = oval(x + .3, y - .02, .23, .3, -.5);
  return [...o, { d: turn + end, fill: 'none', stroke: '#3a2018', 'stroke-width': .24 }, { d: turn + end, fill: 'none', stroke: color, 'stroke-width': .14 }]; };
/** the hank in the hands of someone coiling a rope; to(q) puts a point of the figure on the sheet */
export const hank = ([x, y], to, look, w, color) => Array.from({ length: 4 }, (_, i) => strokes(Array.from({ length: 33 }, (_, j) => { const a = j / 32 * 6.2832; return to([x + Math.cos(a) * (.42 + i * .05) + i * .05, y - 1.1 + Math.sin(a) * (1.15 + i * .06)]); }), look, w, color)).flat();
/** the rope a caver brings along. C: the pose's own rope points; over and under: how far it runs up and down from the feet */
export const ownRope = (C, to, over, under, look, w, color) => {
  if (C.own) return strokes(soft([...C.own.map(to)]), look, w, color); const [x] = to(C.top[0]), P = [[x, -over], ...C.top.map(to)], end = to([C.end ?? 0, 0])[0];
  if (C.bolt) { const b = to(C.bolt); return [...strokes([...P, ...soft(C.low.map(to)).slice(1)], look, w, color), ...strokes([b, [b[0], under]], look, w, color), ...bolt(b, w)]; }
  return [...strokes([...P, ...soft([...C.low.map(to), [end, under]]).slice(1)], look, w, color), ...(C.coil ? coil([end, under], w, look, color) : [])]; };
