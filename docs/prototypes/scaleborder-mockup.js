// A border that measures: every bar is a round number of cave feet at the sheet's own scale. Opposite sides are divided
// alike, across from the left and up from the bottom, as on a map sheet. All lengths are sheet inches unless they say feet.
const f = (v) => +v.toFixed(4), EPS = 1e-6;
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000];
/** feet in one bar when nobody has said: the first round number at least a sixteenth of the sheet's short side long */
export const stepFor = (ratio, short) => STEPS.find((v) => v * 12 / ratio >= short / 16 - EPS) || STEPS.at(-1);
/** the bar lengths worth offering at this scale */
export const stepsAt = (ratio, short) => STEPS.filter((v) => { const l = v * 12 / ratio; return l >= short / 60 && l <= short / 3; });
/** where the divisions fall along a side `long` inches: [from, to, number] with whole bars numbered from 0 */
export function divide(long, bar, start) {
  const n = Math.floor(long / bar + EPS), rest = long - n * bar, off = start === 'Middle' ? rest / 2 : 0, out = [];
  if (off > EPS) out.push([0, off, -1]); for (let i = 0; i < n; i++) out.push([off + i * bar, off + (i + 1) * bar, i]); if (rest - off > EPS) out.push([off + n * bar, long, n]); return out;
}
/** the frame itself: 'Whole bars' draws it in, evenly, until each side is a whole number of bars */
export const frameFor = ([a, b, c, d], bar, start) => { if (start !== 'Whole bars') return [a, b, c, d]; const cut = (l) => l < bar ? 0 : (l - Math.floor(l / bar + EPS) * bar) / 2, x = cut(c - a), y = cut(d - b); return [a + x, b + y, c - x, d - y]; };
export const LOOKS = ['Bars', 'Double bars', 'Thick and thin', 'Bars and ticks', 'Ticks'];
/** `ratio` as in 1:ratio, `step` feet to a bar, `start` Corner, Middle or Whole bars, `numbers` None, Corners or Every bar */
export function scaleBorder({ look = 'Bars', ratio, step, start = 'Corner', numbers = 'None', w, ink, paper }, box) {
  const bar = step * 12 / ratio, [a, b, c, d] = frameFor(box, bar, start), t = w * 5, X = divide(c - a, bar, start), Y = divide(d - b, bar, start); let fill = '', line = '', text = '';
  const rect = (x0, y0, x1, y1) => `M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`, box2 = (o, k = .7) => `<path d="${rect(a + o, b + o, c - o, d - o)}" fill="none" stroke="${ink}" stroke-width="${f(w * k)}"/>`;
  // a piece of the band between `in0` and `in1` from the edge, along one division, on both opposite sides
  const across = ([p, q], i0, i1) => { fill += rect(a + p, b + i0, a + q, b + i1) + rect(a + p, d - i1, a + q, d - i0); }, up = ([p, q], i0, i1) => { fill += rect(a + i0, d - q, a + i1, d - p) + rect(c - i1, d - q, c - i0, d - p); };
  const dark = (i) => ((i % 2) + 2) % 2 === 0, each = (go) => { for (const v of X) go(across, v); for (const v of Y) go(up, v); };
  const ticks = (from, dir) => { const five = [1, 2, 10, 20, 100, 200, 1000, 2000].includes(step) ? 10 : 5; for (const [long, D, put] of [[c - a, X, (p, l) => { line += `M${f(a + p)} ${f(b + from)}v${f(dir * l)}M${f(a + p)} ${f(d - from)}v${f(-dir * l)}`; }], [d - b, Y, (p, l) => { line += `M${f(a + from)} ${f(d - p)}h${f(dir * l)}M${f(c - from)} ${f(d - p)}h${f(-dir * l)}`; }]]) { const zero = D[0][2] < 0 ? D[0][1] : 0, k0 = -Math.floor(zero / bar * five + EPS); for (let k = k0; zero + k * bar / five <= long + EPS; k++) put(zero + k * bar / five, w * (k % five === 0 ? 7 : five === 10 && k % 5 === 0 ? 4.6 : 2.8)); } };
  let out = '';
  if (look === 'Bars' || look === 'Bars and ticks') { each((go, v) => { if (dark(v[2])) go(v, 0, t); }); out = box2(0) + box2(t); if (look === 'Bars and ticks') ticks(t, 1); }
  if (look === 'Double bars') { each((go, v) => dark(v[2]) ? go(v, 0, t * .7) : go(v, t * .7, t * 1.4)); out = box2(0) + box2(t * .7, .5) + box2(t * 1.4); }
  if (look === 'Thick and thin') { each((go, v) => { if (dark(v[2])) go(v, 0, t * .55); }); out = box2(t * .275, .8) + box2(t * 1.3, .5); }
  if (look === 'Ticks') { ticks(0, 1); out = box2(0, 1.2); }
  if (numbers !== 'None') { // outside the frame, in the margin; feet from the first whole bar
    const z = w * 8, gap = w * 4, put = (x, y, s, turn, hold = 'middle') => { text += `<text transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${turn})` : ''}" font-size="${f(z)}" font-family="Georgia" fill="${ink}" text-anchor="${hold}">${s}</text>`; };
    const marks = (D) => { const W = D.filter((v) => v[2] >= 0), all = W.map((v) => [v[0], v[2]]), last = W.at(-1); if (last && last[1] - last[0] > bar - EPS) all.push([last[1], last[2] + 1]); if (all.length > 2 && bar < z * 4) all.splice(-2, 1); return numbers === 'Every bar' ? all : [all[0], all.at(-1)]; };
    const say = (M, i) => (M[i][1] * step).toLocaleString('en-US') + (i === M.length - 1 ? ' ft' : ''), MX = marks(X), MY = marks(Y);
    const late = (p, l, i, M) => i === M.length - 1 && l - p < z * 2; // the last one stops at the corner, clear of its neighbour round it
    MX.forEach(([p], i) => { const h = late(p, c - a, i, MX) ? 'end' : 'middle'; put(a + p, b - gap, say(MX, i), 0, h); put(a + p, d + gap + z * .72, say(MX, i), 0, h); }); MY.forEach(([p], i) => { const far = late(p, d - b, i, MY); put(a - gap, d - p, say(MY, i), -90, far ? 'end' : 'middle'); put(c + gap, d - p, say(MY, i), 90, far ? 'start' : 'middle'); });
  }
  return `<path d="${fill}" fill="${ink}"/><path d="${line}" fill="none" stroke="${ink}" stroke-width="${f(w * .6)}"/>${out}${text}`;
}
