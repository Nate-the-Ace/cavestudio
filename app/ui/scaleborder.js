// A border that measures: every bar is a round number of cave feet at the sheet's own scale, counted from one corner.
// Opposite sides are divided alike, as on a map sheet. Lengths are sheet inches unless they say feet.
const f = (v) => +v.toFixed(4), EPS = 1e-6;
const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000];
export const LOOKS = ['Bars', 'Double bars', 'Thick and thin', 'Bars and ticks', 'Ticks'], ORIGINS = ['Bottom left', 'Bottom right', 'Top left', 'Top right'], NUMBERS = ['None', 'Corners', 'Every bar'];
/** feet in one bar when nobody has said: the first round number at least a sixteenth of the sheet's short side long */
export const stepFor = (ratio, short) => STEPS.find((v) => v * 12 / ratio >= short / 16 - EPS) || STEPS.at(-1);
/** the bar lengths worth offering at this scale */
export const stepsAt = (ratio, short) => STEPS.filter((v) => { const l = v * 12 / ratio; return l >= short / 60 && l <= short / 3; });
/** where the divisions fall along a side `long` inches: [from, to, number]; the last may be a part of a bar */
export function divide(long, bar) { const n = Math.floor(long / bar + EPS), out = Array.from({ length: n }, (_, i) => [i * bar, (i + 1) * bar, i]); if (long - n * bar > EPS) out.push([n * bar, long, n]); return out; }
/** `ratio` as in 1:ratio, `step` feet to a bar, `room` clear paper outside the box: too little and the distances go inside */
export function scaleBorder({ look = 'Bars', ratio, step, origin = 'Bottom left', numbers = 'None', unit = 'ft', room = Infinity, w, ink }, [a, b, c, d]) {
  const bar = step * 12 / ratio, t = w * 5, X = divide(c - a, bar), Y = divide(d - b, bar), right = origin.endsWith('right'), top = origin.startsWith('Top'), px = (p) => right ? c - p : a + p, py = (p) => top ? b + p : d - p; let fill = '', line = '', text = '';
  const rect = (x0, y0, x1, y1) => `M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`, box = (o, k = .7) => `<path d="${rect(a + o, b + o, c - o, d - o)}" fill="none" stroke="${ink}" stroke-width="${f(w * k)}"/>`;
  // the bars of one division, `i0` to `i1` in from the edge, on both opposite sides
  const bars = (pick) => { for (const [p, q, i] of X) { const [i0, i1] = pick(i % 2 === 0) || []; if (i1) fill += rect(px(p), b + i0, px(q), b + i1) + rect(px(p), d - i1, px(q), d - i0); } for (const [p, q, i] of Y) { const [i0, i1] = pick(i % 2 === 0) || []; if (i1) fill += rect(a + i0, py(p), a + i1, py(q)) + rect(c - i1, py(p), c - i0, py(q)); } };
  const ticks = (from) => { const n = /^[12]/.test(step) && step !== 25 ? 10 : 5, long = (k) => w * (k % n === 0 ? 7 : n === 10 && k % 5 === 0 ? 4.6 : 2.8); for (let k = 0; k * bar / n <= c - a + EPS; k++) { const x = f(px(k * bar / n)), l = long(k); line += `M${x} ${f(b + from)}v${f(l)}M${x} ${f(d - from)}v${f(-l)}`; } for (let k = 0; k * bar / n <= d - b + EPS; k++) { const y = f(py(k * bar / n)), l = long(k); line += `M${f(a + from)} ${y}h${f(l)}M${f(c - from)} ${y}h${f(-l)}`; } };
  let out = '', deep = t;
  if (look === 'Double bars') { bars((dark) => dark ? [0, t * .7] : [t * .7, t * 1.4]); deep = t * 1.4; out = box(0) + box(t * .7, .5) + box(deep); }
  else if (look === 'Thick and thin') { bars((dark) => dark && [0, t * .55]); deep = t * 1.3; out = box(t * .275, .8) + box(deep, .5); }
  else if (look === 'Ticks') { ticks(0); deep = w * 7; out = box(0, 1.2); }
  else { bars((dark) => dark && [0, t]); out = box(0) + box(t); if (look === 'Bars and ticks') { ticks(t); deep = t + w * 7; } }
  if (numbers !== 'None') {
    const z = w * 8, gap = w * 4, inside = room < gap + z, put = (x, y, s, turn, hold) => { text += `<text transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${turn})` : ''}" font-size="${f(z)}" font-family="Georgia" fill="${ink}" text-anchor="${hold}">${s}</text>`; };
    const marks = (D, long) => { const all = D.map((v) => [v[0], v[2]]), last = D.at(-1); if (last[1] - last[0] > bar - EPS) all.push([last[1], last[2] + 1]); if (all.length > 2 && bar < z * 4) all.splice(-2, 1); const M = numbers === 'Every bar' || all.length < 2 ? all : [all[0], all.at(-1)]; return M.map(([p, n], i) => [p, (n * step).toLocaleString('en-US') + (i === M.length - 1 ? ' ' + unit : ''), p < z * 2 && inside ? -1 : long - p < z * 2 ? 1 : 0]); };
    // at a corner a number stops short of its neighbour round it: `end` is -1 at the origin, 1 at the far corner
    const hold = (end, flip) => !end ? 'middle' : (end > 0) === flip ? 'start' : 'end', lean = (end) => inside && end ? -end * (deep + gap) : 0, off = inside ? deep + gap : -gap;
    for (const [p, s, end] of marks(X, c - a)) { const x = px(p + lean(end)); put(x, b + off + (inside ? z * .72 : 0), s, 0, hold(end, right)); put(x, d - off - (inside ? 0 : -z * .72), s, 0, hold(end, right)); }
    for (const [p, s, end] of marks(Y, d - b)) { if (inside && end) continue; const y = py(p); put(a + off + (inside ? z * .72 : 0), y, s, -90, hold(end, top)); put(c - off - (inside ? z * .72 : 0), y, s, 90, hold(end, !top)); }
  }
  return `<path d="${fill}" fill="${ink}"/><path d="${line}" fill="none" stroke="${ink}" stroke-width="${f(w * .6)}"/>${out}${text}`;
}
