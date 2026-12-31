// Borders for sheets, drawn by rule from one line weight `w`, inside the box a b c d (left, top, right, bottom), in
// sheet inches. Each gives SVG in one ink; `paper` fills what has to cover a line.
import { scaleBorder } from './scaleborder.js';
const f = (v) => +v.toFixed(3), rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const path = (d, ink, w, more = '') => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(w)}" ${more}/>`, solid = (d, ink) => `<path d="${d}" fill="${ink}"/>`;
const rect = (a, b, c, d) => `M${f(a)} ${f(b)}H${f(c)}V${f(d)}H${f(a)}Z`, inset = ([a, b, c, d], o) => [a + o, b + o, c - o, d - o];
const box = (B, ink, w, o = 0, more = '') => path(rect(...inset(B, o)), ink, w, more);
/** walks round the box clockwise: calls back with a point, the way along and the way in, `n` steps to a side */
function round([a, b, c, d], long, each) {
  for (const [x, y, ux, uy, l] of [[a, b, 1, 0, c - a], [c, b, 0, 1, d - b], [c, d, -1, 0, c - a], [a, d, 0, -1, d - b]]) { const n = Math.max(1, Math.round(l / long)), s = l / n; for (let i = 0; i < n; i++) each([x + ux * s * i, y + uy * s * i], [ux, uy], [-uy, ux], s, i, n); }
}
const to = (p, u, v, s, t) => `${f(p[0] + u[0] * s + v[0] * t)} ${f(p[1] + u[1] * s + v[1] * t)}`;
/** corners cut to a shape: `cut(n)` is the piece from one side to the next */
const cornered = ([a, b, c, d], n, arc) => `M${f(a + n)} ${f(b)}H${f(c - n)}${arc(n, n)}V${f(d - n)}${arc(-n, n)}H${f(a + n)}${arc(-n, -n)}V${f(b + n)}${arc(n, -n)}Z`;
const wobbly = (B, ink, w, seed, by) => { const r = rnd(seed); let d = ''; round(B, w * 22, (p, u, v, s, i) => { d += `${d ? 'L' : 'M'}${to(p, u, v, i ? (r() - .5) * s * .3 : 0, (r() - .5) * by)}`; }); return path(d + 'Z', ink, w, 'stroke-linejoin="round"'); };

export const BORDERS = {
  None: () => '',
  'Single line': (B, w, ink) => box(B, ink, w),
  'Two fine lines': (B, w, ink) => box(B, ink, w) + box(B, ink, w * .6, w * 5),
  'Three lines': (B, w, ink) => box(B, ink, w * .6) + box(B, ink, w * 1.8, w * 4) + box(B, ink, w * .6, w * 8),
  'Thick and thin': (B, w, ink) => box(B, ink, w * 3, w * 1.5) + box(B, ink, w * .7, w * 6),
  'Dashed inside': (B, w, ink) => box(B, ink, w * 1.4) + box(B, ink, w * .8, w * 6, `stroke-dasharray="${f(w * 9)} ${f(w * 5)}"`),
  'Round corners': (B, w, ink) => [[0, 1, 26], [w * 5, .6, 21]].map(([o, k, n]) => path(cornered(inset(B, o), w * n, (x, y) => `a${f(w * n)} ${f(w * n)} 0 0 1 ${f(x)} ${f(y)}`), ink, w * k)).join(''),
  'Hollow corners': (B, w, ink) => [[0, 1, 24], [w * 5, .6, 24]].map(([o, k, n]) => path(cornered(inset(B, o), w * n, (x, y) => `a${f(w * n)} ${f(w * n)} 0 0 0 ${f(x)} ${f(y)}`), ink, w * k)).join(''),
  'Stepped corners': (B, w, ink) => [[0, 1], [w * 5, .6]].map(([o, k]) => { const [a, b, c, d] = inset(B, o), n = w * 14; return path(`M${f(a + n)} ${f(b)}H${f(c - n)}v${f(n)}h${f(n)}V${f(d - n)}h${f(-n)}v${f(n)}H${f(a + n)}v${f(-n)}h${f(-n)}V${f(b + n)}h${f(n)}Z`, ink, w * k); }).join(''),
  'Corner marks': ([a, b, c, d], w, ink) => { const n = w * 45; return path(`M${a} ${b + n}V${b}H${a + n}M${c - n} ${b}H${c}V${b + n}M${c} ${d - n}V${d}H${c - n}M${a + n} ${d}H${a}V${d - n}`, ink, w * 1.6); },
  'True scale': (B, w, ink, paper, at = { ratio: 12, step: 1 }) => scaleBorder({ ...at, w, ink }, B),
  Key: (B, w, ink) => { const k = w * 3, q = inset(B, w * 4); let g = ''; round(q, k * 6, (p, u, v, s, i, n) => { if (!i || i === n - 1) { g += `M${to(p, u, v, 0, 0)}L${to(p, u, v, s, 0)}`; return; } const e = s / 6; g += `M${to(p, u, v, 0, 0)}L${to(p, u, v, 0, e * 4)}L${to(p, u, v, e * 4, e * 4)}L${to(p, u, v, e * 4, e * 1.6)}L${to(p, u, v, e * 2, e * 1.6)}M${to(p, u, v, 0, 0)}L${to(p, u, v, e * 5, 0)}L${to(p, u, v, s, 0)}`; }); return box(B, ink, w) + path(g, ink, w * .9); },
  Rope: (B, w, ink, paper) => { const t = w * 6; let g = ''; round(B, t * 1.1, (p, u, v, s) => { g += `M${to(p, u, v, 0, t)}C${to(p, u, v, s * .5, t)} ${to(p, u, v, s * .6, 0)} ${to(p, u, v, s * 1.1, 0)}`; }); return box(B, ink, w * .8) + box(B, ink, w * .8, t) + path(g, ink, w * .8); },
  'Survey line': (B, w, ink, paper) => { let g = ''; round(B, 3, (p) => { const r = w * 6; g += `<path d="M${f(p[0])} ${f(p[1] - r)}l${f(r * .9)} ${f(r * 1.55)}h${f(-r * 1.8)}Z" fill="${paper}" stroke="${ink}" stroke-width="${f(w * .9)}" stroke-linejoin="round"/><circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(w * .9)}" fill="${ink}"/>`; }); return box(B, ink, w, 0, `stroke-dasharray="${f(w * 14)} ${f(w * 5)} ${f(w * 2)} ${f(w * 5)}"`) + g; },
  'Hand drawn': (B, w, ink) => wobbly(B, ink, w * 1.5, 11, w * 2.4) + wobbly(inset(B, w * 6), ink, w * .7, 23, w * 2),
  'Cave wall': (B, w, ink) => { const r = rnd(7); let g = '', d = ''; round(B, w * 9, (p, u, v, s, i) => { const t = i ? r() * w * 5 : w * 2; d += `${d ? 'L' : 'M'}${to(p, u, v, 0, t)}`; g += `M${to(p, u, v, s * .5, t + w * 1.5)}L${to(p, u, v, s * .5 + w * 2, t + w * (4 + r() * 5))}`; }); return path(d + 'Z', ink, w * 2.2, 'stroke-linejoin="round"') + path(g, ink, w * .5, 'stroke-linecap="round"'); },
  Dripstone: (B, w, ink, paper) => { const [a, b, c, d] = B, r = rnd(5); let g = ''; for (const [y, k] of [[b, 1], [d, -1]]) for (let x = a + w * 4; x < c - w * 10;) { const s = w * (4 + r() * 7), t = w * (5 + r() * r() * 30) * (k > 0 ? 1 : .6); g += `M${f(x)} ${f(y)}Q${f(x + s * .42)} ${f(y + k * t * .25)} ${f(x + s * .5)} ${f(y + k * t)}Q${f(x + s * .58)} ${f(y + k * t * .25)} ${f(x + s)} ${f(y)}Z`; x += s * (1 + r() * .9); } return `<path d="${g}" fill="${paper}" stroke="${ink}" stroke-width="${f(w * .7)}" stroke-linejoin="round"/>` + box(B, ink, w * 1.6); },
  Breakdown: (B, w, ink, paper) => { const r = rnd(9), t = w * 9; let g = ''; round(B, w * 11, (p, u, v, s) => { const m = 5 + Math.floor(r() * 2), R = t * (.32 + r() * .16), P = Array.from({ length: m }, (_, i) => { const q = i / m * 6.283 + r() * .7; return to(p, u, v, s * .5 + Math.cos(q) * R * 1.15, t / 2 + Math.sin(q) * R); }); g += `M${P.join('L')}Z`; }); return `<path d="${g}" fill="none" stroke="${ink}" stroke-width="${f(w * .7)}" stroke-linejoin="round"/>` + box(B, ink, w * 1.2) + box(B, ink, w * .7, t); },
};
export const border = (kind, B, w, ink, paper, at) => (BORDERS[kind] || BORDERS.None)(B, w, ink, paper, at);
