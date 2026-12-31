// The arithmetic of laying things out: catching on equal gaps, and what the lines and numbers say while something
// moves. Boxes are [left, top, right, bottom] in sheet inches; axis 0 is across, 1 is down.

const NEAR = 1e-3, size = (b, k) => b[k + 2] - b[k];
const beside = (a, b, k) => a[1 - k] < b[3 - k] - NEAR && a[3 - k] > b[1 - k] + NEAR; // side by side along the axis
const round = (a, b) => [0, 1].every((i) => a[i] <= b[i] + NEAR && a[i + 2] >= b[i + 2] - NEAR); // a lies all round b: a border
const row = (b, others, k) => others.filter((o) => beside(o, b, k) && !round(o, b)).sort((p, q) => p[k] - q[k]);

/** how far box b has to move along an axis for a gap to match its neighbours' gap; null where nothing is near */
export function gapNear(b, others, k, near) {
  const R = row(b, others, k), w = size(b, k); let best = null;
  const to = (at) => { const d = at - b[k]; if (Math.abs(d) < near && (best == null || Math.abs(d) < Math.abs(best))) best = d; };
  for (let i = 0; i + 1 < R.length; i++) {
    const g = R[i + 1][k] - R[i][k + 2]; if (g <= NEAR) continue;
    if (g > w) to(R[i][k + 2] + (g - w) / 2); to(R[i + 1][k + 2] + g); to(R[i][k] - g - w);
  }
  return best;
}

/** the lines box b's edges share with other things, as [axis, where, from, to] */
export function shared(b, others) {
  const out = [], marks = (o, k) => [o[k], (o[k] + o[k + 2]) / 2, o[k + 2]];
  for (const k of [0, 1]) for (const v of marks(b, k)) {
    const on = others.filter((o) => marks(o, k).some((e) => Math.abs(e - v) < NEAR)); if (!on.length) continue;
    const j = 1 - k; out.push([k, v, Math.min(b[j], ...on.map((o) => o[j])), Math.max(b[j + 2], ...on.map((o) => o[j + 2]))]);
  }
  return out;
}

/** the gaps round box b, as {k, a, z, at, same}: matching ones always, every nearest one with `every` */
export function gaps(b, others, page, every) {
  const out = [], frames = [page, ...others.filter((o) => round(o, b))];
  for (const k of [0, 1]) {
    const j = 1 - k, R = row(b, others, k), before = R.filter((o) => o[k + 2] <= b[k] + NEAR).sort((p, q) => q[k + 2] - p[k + 2])[0], after = R.find((o) => o[k] >= b[k + 2] - NEAR);
    const middle = (p, q) => (Math.max(p[j], q[j]) + Math.min(p[j + 2], q[j + 2])) / 2, gap = (a, z, at) => ({ k, a, z, at }), long = (g) => g.z - g.a;
    const mine = [], rest = []; if (before) mine.push(gap(before[k + 2], b[k], middle(before, b))); if (after) mine.push(gap(b[k + 2], after[k], middle(after, b)));
    for (let i = 0; i + 1 < R.length; i++) if (!(R[i] === before && R[i + 1] === after)) rest.push(gap(R[i][k + 2], R[i + 1][k], middle(R[i], R[i + 1])));
    const matches = (g) => long(g) > NEAR && [...mine, ...rest].some((q) => q !== g && Math.abs(long(q) - long(g)) < NEAR) && mine.some((q) => Math.abs(long(q) - long(g)) < NEAR);
    for (const g of [...mine, ...rest]) if (matches(g)) out.push({ ...g, same: true });
    if (!every) continue;
    for (const g of mine) if (!matches(g) && long(g) > NEAR) out.push(g);
    const at = (b[j] + b[j + 2]) / 2, lo = Math.max(...frames.map((o) => o[k])), hi = Math.min(...frames.map((o) => o[k + 2]));
    if (!before && b[k] - lo > NEAR) out.push(gap(lo, b[k], at)); if (!after && hi - b[k + 2] > NEAR) out.push(gap(b[k + 2], hi, at));
  }
  return out;
}

/** how far each box moves along an axis to stand evenly spaced: the ends stay, or with `gap` the first stays */
export function spread(boxes, k, gap = null) {
  const L = boxes.map((b, i) => [b, i]).sort((p, q) => p[0][k] - q[0][k]), out = boxes.map(() => 0); if (L.length < 2) return out;
  const g = gap ?? (Math.max(...boxes.map((b) => b[k + 2])) - L[0][0][k] - L.reduce((n, [b]) => n + size(b, k), 0)) / (L.length - 1);
  let at = L[0][0][k]; for (const [b, i] of L) { out[i] = at - b[k]; at += size(b, k) + g; } return out;
}
