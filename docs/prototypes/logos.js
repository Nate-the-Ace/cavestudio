// CaveStudio logo options. All share CaveCAD's survey line, the C with an orange last station, in its own 110 x 122 space.
const C = [[92, 24], [50, 16], [20, 44], [18, 78], [48, 106], [92, 96]];
export const GROUNDS = { Paper: ['#f7f6f2', '#e4e2da', '#1c2733'], Parchment: ['#f1e6cd', '#ddcfae', '#2a2320'], Night: ['#1c2733', '#2b3947', '#f3ead8'], Teal: ['#1f5f66', '#2f727a', '#f6efdd'] };
const n = (v) => +v.toFixed(2), P = (L, z = 'Z') => 'M' + L.map((p) => `${n(p[0])} ${n(p[1])}`).join('L') + z;
/** a soft curve through points: [x, y, how far along, 0 to 1] */
export function curve(L, m = 14) {
  const out = []; for (let i = 0; i < L.length - 1; i++) { const [a, b, c, d] = [L[i - 1] || L[i], L[i], L[i + 1], L[i + 2] || L[i + 1]]; for (let j = i ? 1 : 0; j <= m; j++) { const t = j / m, q = (k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); out.push([q(0), q(1), (i + t) / (L.length - 1)]); } } return out;
}
/** both walls of a passage along a curve; `wide(t)` is half its width */
function walls(Q, wide) { const L = [], R = []; Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wide(p[2]), x = -(b[1] - a[1]) / d, y = (b[0] - a[0]) / d; L.push([p[0] + x * w * (1 + .1 * Math.sin(i * .47)), p[1] + y * w * (1 + .1 * Math.sin(i * .47))]); R.push([p[0] - x * w * (1 + .1 * Math.sin(i * .39 + 2)), p[1] - y * w * (1 + .1 * Math.sin(i * .39 + 2))]); }); return [L, R]; }
const cavern = (t) => 7.5 + 4.5 * Math.sin(t * 9.5 + .4) ** 2 + 2 * Math.sin(t * 21), LAMP = '#e8590c';
const line = (L, c, w) => `<path d="${P(L, '')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const station = (p, c, bg, r = 8, fill = bg) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="5"/>`;
const last = (c, bg) => station(C[5], c, bg, 11, LAMP);
let id = 0;
/** a finished passage: colour that runs with depth, darker at the walls, inked outline */
function passage(Q, ink, wide, cols, w = 4.2) {
  const k = 'lg' + id++, [L, R] = walls(Q, wide), shape = P([...L, ...R.reverse()]), ys = Q.map((p) => p[1]);
  return `<defs><linearGradient id="${k}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${Math.min(...ys)}" y2="${Math.max(...ys)}">${cols.map((c, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient><clipPath id="${k}c"><path d="${shape}"/></clipPath></defs><path d="${shape}" fill="url(#${k})"/><g clip-path="url(#${k}c)"><path d="${shape}" fill="none" stroke="#10303c" stroke-opacity=".3" stroke-width="12"/></g><path d="${shape}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round"/>`;
}
const WATER = ['#a9bd84', '#6fa39a', '#2f6f95'], cut = (Q, a, b) => Q.filter((p) => p[2] >= a - 1e-9 && p[2] <= b + 1e-9);
export const LOGOS = {
  'Survey to art': (bg, grid, ink) => { const Q = curve(C), R = cut(Q, .4, .93), w = (t) => cavern(t) * Math.min(1, .6 + (t - .4) * 5); return line(C.slice(0, 3), ink, 7) + passage(R, ink, w, WATER) + C.slice(0, 3).map((p) => station(p, ink, bg)).join('') + last(ink, bg); },
  'Finished passage': (bg, grid, ink) => passage(curve(C), ink, cavern, WATER) + station(C[5], ink, bg, 9, LAMP),
  'Two levels': (bg, grid, ink) => { const low = curve(C.map(([x, y]) => [x + 15, y * .8 + 13])); return passage(low, ink, (t) => 7 + 1.5 * Math.sin(t * 8), ['#7fb0c4', '#2f6f95'], 3.6) + passage(curve(C), bg, (t) => cavern(t) + 3.4, [bg, bg], .1) + passage(curve(C), ink, cavern, ['#cfc48d', '#a9bd84', '#83a274']) + station(C[5], ink, bg, 9, LAMP); },
  'Brush stroke': (bg, grid, ink) => { const Q = curve(C), [L, R] = walls(Q, (t) => 3 + 11 * Math.sin(Math.min(1, t * 1.15 + .12) * Math.PI * .86) ** .8), dry = [-.45, .1, .5].map((s, i) => line(cut(Q, .03 + i * .03, .2 + i * .05).map((p) => [p[0], p[1] + s * 9]), bg, 1.3)).join(''); return `<path d="${P([...L, ...R.reverse()])}" fill="${ink}"/>` + dry + station(C[5], bg, bg, 13, LAMP).replace('stroke-width="5"', 'stroke-width="6"'); },
  'Headlamp': (bg, grid, ink) => { const k = 'lg' + id++, Q = curve(C), [L, R] = walls(Q, (t) => cavern(t) + 1), shape = P([...L, ...R.reverse()]); return `<defs><radialGradient id="${k}" gradientUnits="userSpaceOnUse" cx="92" cy="96" r="112"><stop offset="0" stop-color="#ffe9ae"/><stop offset=".3" stop-color="#f3b04a"/><stop offset=".62" stop-color="#b2622a"/><stop offset="1" stop-color="#4a3a38"/></radialGradient></defs><path d="${shape}" fill="url(#${k})" stroke="${ink}" stroke-width="4.2" stroke-linejoin="round"/>` + station(C[5], ink, bg, 9, LAMP); },
  'S for Studio': (bg, grid, ink) => { const S = [[90, 26], [54, 14], [24, 34], [54, 60], [88, 84], [58, 108], [20, 96]], Q = curve(S); return passage(Q, ink, (t) => 7 + 4 * Math.sin(t * 9) ** 2, WATER) + station(S[0], ink, bg, 9, LAMP); },
  'Headlamp S': (bg, grid, ink, small) => { const k = 'lg' + id++, S = [[91, 27], [62, 13], [32, 21], [29, 46], [56, 60], [84, 74], [83, 100], [52, 110], [20, 97]], [L, R] = walls(curve(S), (t) => 9 + 2.5 * Math.sin(t * 9) ** 2), shape = P([...L, ...R.reverse()]); return `<defs><radialGradient id="${k}" gradientUnits="userSpaceOnUse" cx="91" cy="27" r="112"><stop offset="0" stop-color="#ffe9ae"/><stop offset=".3" stop-color="#f3b04a"/><stop offset=".62" stop-color="#b2622a"/><stop offset="1" stop-color="#4a3a38"/></radialGradient></defs><path d="${shape}" fill="url(#${k})" stroke="${ink}" stroke-width="${small ? 3 : 4.2}" stroke-linejoin="round"/>` + (small ? `<circle cx="91" cy="27" r="16" fill="${LAMP}"/>` : station(S[0], ink, bg, 9, LAMP)); },
};
const CAD = (bg, grid, ink) => line(C, ink, 7) + C.slice(0, 5).map((p) => station(p, ink, bg)).join('') + last(ink, bg);
/** the whole icon as SVG text */
export function logo(name, ground = 'Paper', size = 256, grid = true) {
  const [bg, rule, ink] = GROUNDS[ground], g = grid ? `<path d="M32 292H992M32 732H992M292 32V992M732 32V992" stroke="${rule}" stroke-width="6"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024" role="img" aria-label="${name}"><rect x="32" y="32" width="960" height="960" rx="214" fill="${bg}"/>${g}<g transform="translate(182,178) scale(5.5)">${(LOGOS[name] || CAD)(bg, rule, ink, !grid)}</g></svg>`;
}
