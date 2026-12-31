// Cross sections as they are drawn on a sheet: their shapes, names, the marks that show where they cut, and how a Sections
// sheet arranges them. Shapes are in feet, across and up from the station; everything else is in inches.
export const SHAPES = ['Drawing', 'Drawing over measured', 'Measured'], MARKS = ['Line past the walls', 'Line with arrows', 'Ends only', 'Station dot'], NAMES = ['Letters', 'Numbers', 'Station names'];
export const LANDS = ['Beside the passage', 'On the Sections sheet', 'On the pointer'], STARTS = ['Sections drawn in CaveCAD', 'Widest places', 'Every 100 feet', 'Nothing'], LAYS = ['Even grid', 'Rows by size', 'Round the plan'], SCALES = ['One scale', 'Each fills its space'];
/** what every section in a project shares */
export const newCuts = () => ({ shape: SHAPES[0], mark: MARKS[1], name: NAMES[0], land: LANDS[0], sizes: false, height: false });
/** how one Sections sheet is laid out */
export const newGrid = (start = STARTS[0]) => ({ lay: LAYS[0], cols: 0, scale: SCALES[0], ratio: 0, start, seen: [] });
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const letters = (n) => ABC[n % 24] + (n > 23 ? Math.floor(n / 24) + 1 : '');
export const isDrawn = (s) => s.wall.length > 2 || s.lines.length > 0;
export const span = (P) => { const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
/** the wall to draw. `rough` when its points were measured and still need a curve through them */
export function shapeOf(s, how, flip) {
  const turn = (P) => flip ? P.map(([x, y]) => [-x, y]) : P, wall = how !== SHAPES[2] && s.wall.length > 2; let P = wall ? s.wall : s.measured;
  if (P.length < 3) { const [a, b, c, d] = span(s.wall.length > 2 ? s.wall : s.lines.flatMap((l) => l.points)); P = [[a, b], [c, b], [c, d], [a, d]]; }
  return { P: turn(P), rough: !wall, plain: how === SHAPES[2], over: how !== SHAPES[0] && s.measured.length > 2 ? turn(s.measured) : null, lines: how === SHAPES[2] ? [] : s.lines.map((l) => ({ ...l, points: turn(l.points) })) };
}
/** the floor under x and the height above it, or nothing where x is in rock */
export function roomAt(P, x) {
  const Y = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) Y.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }); Y.sort((a, b) => a - b);
  let best = null; for (let i = 0; i + 1 < Y.length; i += 2) if (!best || Y[i + 1] - Y[i] > best.tall) best = { floor: Y[i], tall: Y[i + 1] - Y[i] }; return best;
}
/** where a cut shows on the plan. `a` and `b` are its ends, `s0` and `s1` how far along it the walls are; the arrows point the way the section looks */
export function cutMark(how, a, b, s0, s1, z) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = [d[1], -d[0]], at = (s, f = 0) => [a[0] + d[0] * s + w[0] * f, a[1] + d[1] * s + w[1] * f], mid = (s0 + s1) / 2, h = (s1 - s0) / 2, out = [];
  const tip = (s) => `M${at(s - z * .24, z * .75)}L${at(s, z * 1.35)}L${at(s + z * .24, z * .75)}Z`;
  if (how === MARKS[0]) out.push({ d: `M${at(0)}L${at(s0 + h * .45)}M${at(L)}L${at(s1 - h * .45)}`, w: .13 });
  if (how === MARKS[1]) out.push({ d: `M${at(0, z * .8)}L${at(0)}L${at(L)}L${at(L, z * .8)}`, w: .1 }, { d: tip(0) + tip(L), solid: true });
  if (how === MARKS[2]) out.push({ d: `M${at(0)}L${at(Math.max(z * .4, s0))}M${at(L)}L${at(Math.min(L - z * .4, s1))}`, w: .17 });
  if (how === MARKS[3]) out.push({ dot: at(mid), r: z * .3 });
  return { out, ends: [at(-z * .75), at(L + z * .75)], mid: at(mid) };
}
/** Arranges sections in a box. Each comes as { w, h }, its size in feet; `fit` lists scales, largest drawing first; `pad` is the
    room its name and scale need: [beside, below]. Gives each one's middle, its floor and its scale. */
export function arrange(L, A, G, fit, pad) {
  const n = L.length, W = A[2] - A[0], H = A[3] - A[1], [px, py] = pad, one = G.scale === SCALES[0], best = (f) => fit.find(f) || fit.at(-1), z = (v, r) => v * 12 / r; if (!n) return [];
  if (G.lay === LAYS[1]) {
    const lay = (r) => { const rows = [[]]; let x = 0; L.forEach((o, i) => { const w = Math.max(px, z(o.w, r)) + px; if (x && x + w > W) { rows.push([]); x = 0; } rows.at(-1).push({ i, w }); x += w; }); const hs = rows.map((R) => Math.max(...R.map(({ i }) => z(L[i].h, r))) + py); return { rows, hs, tall: hs.reduce((a, b) => a + b, 0), wide: Math.max(...rows.map((R) => R.reduce((a, b) => a + b.w, 0))) }; };
    const r = +G.ratio || best((r) => { const v = lay(r); return v.tall <= H && v.wide <= W; }), v = lay(r), slack = Math.max(0, H - v.tall) / v.rows.length, out = []; let y = A[1];
    v.rows.forEach((R, j) => { const gap = (W - R.reduce((a, b) => a + b.w, 0)) / R.length; let x = A[0]; y += v.hs[j] + slack * .7; for (const { i, w } of R) { out[i] = { x: x + (w + gap) / 2, floor: y - py, ratio: r }; x += w + gap; } y += slack * .3; }); return out;
  }
  const cells = (cw, ch, at) => { const own = (o) => best((r) => z(o.w, r) + px < cw && z(o.h, r) + py < ch), all = one ? +G.ratio || Math.max(...L.map(own)) : 0; return L.map((o, i) => ({ ...at(i, all || own(o)), ratio: all || own(o) })); };
  if (G.lay === LAYS[2]) { // evenly along the edges of the sheet, turned so each is near where it cuts
    const step = 2 * (W + H) / (n + 4), cw = Math.min(W * .2, step * .95), ch = Math.min(H * .22, step * .95), w = W - cw, h = H - ch, per = 2 * (w + h), spot = (s) => { s = ((s % per) + per) % per; return s < w ? [A[0] + cw / 2 + s, A[1] + ch / 2] : s < w + h ? [A[2] - cw / 2, A[1] + ch / 2 + s - w] : s < 2 * w + h ? [A[2] - cw / 2 - (s - w - h), A[3] - ch / 2] : [A[0] + cw / 2, A[3] - ch / 2 - (s - 2 * w - h)]; };
    const C = [(A[0] + A[2]) / 2, (A[1] + A[3]) / 2], turn = (p) => Math.atan2((p[1] - C[1]) * W / H, p[0] - C[0]), by = L.map((o, i) => i).sort((i, j) => turn(L[i].at) - turn(L[j].at)), cost = (t) => by.reduce((s, i, j) => { const q = spot(per * (j + t) / n); return s + Math.hypot(q[0] - L[i].at[0], q[1] - L[i].at[1]); }, 0); let t = 0; for (let v = 0; v < n; v += .25) if (cost(v) < cost(t)) t = v;
    const place = []; by.forEach((i, j) => { place[i] = spot(per * (j + t) / n); }); return cells(cw, ch, (i, r) => ({ x: place[i][0], floor: place[i][1] + (z(L[i].h, r) - py * .6) / 2 }));
  }
  const cols = +G.cols || Math.min(n, Math.max(1, Math.round(Math.sqrt(n * W / H * .95)))), rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows;
  return cells(cw, ch, (i) => ({ x: A[0] + cw * (i % cols + .5), floor: A[1] + ch * (Math.floor(i / cols) + 1) - py }));
}
