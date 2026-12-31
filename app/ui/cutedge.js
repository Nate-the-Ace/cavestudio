// The paper's cut edge round the passages. Everything is worked out from one picture of the hole: how far each spot in it is
// from the paper. Sizes are in the sheet's inches, so an edge looks the same at any fineness.
import { noise } from './edges.js';
export const EDGES = ['Clean cut', 'Soft shadow', 'Thick cut paper', 'Layered paper', 'Picture mat', 'Torn paper', 'Burnt edge', 'Raised edge', 'Glow'];
/** what each can be changed by, besides its width */
export const lit = (k) => ['Soft shadow', 'Thick cut paper', 'Layered paper', 'Picture mat', 'Raised edge'].includes(k), rough = (k) => ['Layered paper', 'Torn paper', 'Burnt edge'].includes(k);
export const START = { kind: 'Clean cut', w: 35, s: 60, dir: 135, seed: 7, color: '#ffd98a' };
/** in place: the distance to the nearest 0 along every row, then every column (Felzenszwalb and Huttenlocher) */
function far(A, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (at, step, len) => { for (let q = 0; q < len; q++) f[q] = A[at + q * step]; let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; A[at + q * step] = (q - r) ** 2 + f[r]; } };
  for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); for (let i = 0; i < A.length; i++) A[i] = Math.sqrt(A[i]); return A;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), step = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, INK = [30, 21, 12];
/** `hole` is a canvas, solid where the paper is cut away; `z` its dots to the inch. Gives a canvas to lay over the hole */
export function cutEdge(hole, z, o, paper) {
  const w = hole.width, h = hole.height, M = hole.getContext('2d').getImageData(0, 0, w, h).data, D = new Float32Array(w * h); for (let i = 0; i < D.length; i++) D[i] = M[i * 4 + 3] > 127 ? 1e9 : 0; far(D, w, h);
  const out = new ImageData(w, h), A = out.data, P = rgb(paper), K = o.kind, W = (.02 + o.w / 100 * .2) * ({ 'Layered paper': .55, 'Picture mat': .5, 'Torn paper': .5 }[K] || 1), S = o.s / 100, sx = Math.sin(o.dir / 57.29578), sy = -Math.cos(o.dir / 57.29578), seed = 1 + o.seed * 7, most = (W * (K === 'Soft shadow' ? 1.6 : 2.2) + .02) * z;
  // how far a spot is from the paper, in inches, when the paper is moved away from the light by `t`
  const at = (x, y, t) => { const a = Math.round(x - sx * t * z), b = Math.round(y - sy * t * z); return a < 0 || b < 0 || a >= w || b >= h ? 9 : D[b * w + a] / z; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), n = (x, y, f, s) => noise(x / z * f, y / z * f, seed + s), glow = rgb(o.color || START.color);
  const paint = { 'Soft shadow': (x, y) => [INK, S * (1 - step(0, W, at(x, y, W * .45)))],
    'Thick cut paper': (x, y) => { const t = W * .4; for (let k = 1; k <= 4; k++) if (at(x, y, t * k / 4) === 0) return [mix(P, INK, .12 + .09 * k), 1]; return [INK, S * (1 - step(0, W * .8, at(x, y, t * 1.5)))]; },
    'Layered paper': (x, y, d) => { let cut = 0; for (let k = 0; k < 4; k++) { const was = cut; cut = W * (k + 1) / 4 * (.65 + .7 * n(x, y, 1.6, k * 13)); cut = Math.max(cut, was + W * .06); if (d < cut) { const c = mix(P, INK, .07 + k * .1); return [k ? mix(c, INK, S * .55 * (1 - step(0, W * .14, at(x, y, W * .04) - was))) : c, 1]; } } return [INK, S * .8 * (1 - step(0, W * .4, at(x, y, W * .08) - cut))]; },
    'Picture mat': (x, y, d) => { if (d < W * .6) return [mix(P, [255, 255, 255], .55), 1]; if (d < W * .72) { const v = at(x, y, W * .08) - at(x, y, -W * .08); return [mix(P, v < 0 ? INK : [255, 255, 255], v < 0 ? .5 : .9), 1]; } return [INK, S * .7 * (1 - step(0, W * .5, at(x, y, W * .15) - W * .72))]; },
    'Torn paper': (x, y, d) => { const r = W * (.12 + .5 * n(x, y, 5, 1) + .3 * n(x, y, 19, 2) + .14 * n(x, y, 60, 3)); return d < r ? [mix([255, 253, 247], P, .25 + .5 * n(x, y, 45, 4)), 1] : [INK, S * .75 * (1 - step(0, W * .5, d - r))]; },
    'Burnt edge': (x, y, d) => { const r = W * (.35 + .9 * n(x, y, 4, 1) + .35 * n(x, y, 17, 2)), t = d / r; return t < .3 ? [mix([18, 12, 8], [58, 33, 17], t / .3), .55 + .45 * S] : [mix([70, 38, 16], [176, 118, 58], step(.3, 1, t)), (1 - step(.3, 1, t)) * (.4 + .6 * S)]; },
    'Raised edge': (x, y, d) => { const v = at(x, y, W * .25) - at(x, y, -W * .25), a = Math.min(1, Math.abs(v) / (W * .3)) * (1 - step(0, W, d)); return [v < 0 ? INK : [255, 255, 255], a * S]; },
    Glow: (x, y, d) => [glow, S * (1 - step(0, W * 1.4, d)) ** 1.4] }[K];
  if (paint) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const d = D[i]; if (d > most) continue; const [c, a] = paint(x, y, d / z); A[i * 4] = c[0]; A[i * 4 + 1] = c[1]; A[i * 4 + 2] = c[2]; A[i * 4 + 3] = a * 255; }
  const e = document.createElement('canvas'); e.width = w; e.height = h; e.getContext('2d').putImageData(out, 0, 0); return e;
}
