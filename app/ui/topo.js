// Contour lines around the cave, and the ground above it.
let base = () => 0;
export let DATUM = 0; // the entrance's elevation
/** real ground elevations; without them the ground starts level with the entrance, for the cartographer to shape */
export const groundFrom = (f) => { base = f; DATUM = f(0, 0); };
/* Touch-ups: points where the cartographer set the ground right. The ground passes through every one of them, and fades back to the data around it. */
let pts = [], pull = [], sign = '[]';
const near = (p, x, y) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2) / (p[3] * p[3]));
export function touchUp(list) {
  const s = JSON.stringify(list); if (s === sign) return; sign = s; pts = list; const n = pts.length, A = pts.map((p, i) => [...pts.map((q, j) => near(q, p[0], p[1]) + (i === j ? 1e-3 : 0)), p[2]]);
  for (let c = 0; c < n; c++) { let b = c; for (let r = c; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[b][c])) b = r; [A[c], A[b]] = [A[b], A[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } } pull = A.map((r, i) => r[n] / r[i]);
}
export const touched = () => sign, data = (x, y) => base(x, y);
export const land = (x, y) => base(x, y) + pts.reduce((s, p, i) => s + pull[i] * near(p, x, y), 0);
const f = (v) => +v.toFixed(3), kept = new Map();
const smooth = (P) => { let d = `M${f(P[0][0])} ${f(P[0][1])}`; const g = (i) => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i < P.length - 1; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; } return d; };
/** lines as paths in sheet inches from the map's centre; `half` is how far they reach, in feet */
export function contours(cave, k, W, H, every) {
  const key = [k, W, H, every, sign].join(); if (kept.has(key)) return kept.get(key);
  const half = [W / k, H / k], n = 150, sx = 2 * half[0] / n, sy = 2 * half[1] / n, at = (i, j) => [cave.mid[0] - half[0] + i * sx, cave.mid[1] - half[1] + j * sy], Z = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) Z.push(land(...at(i, j)));
  const z = (i, j) => Z[j * (n + 1) + i], levels = new Map();
  const cross = (L, i, j, i2, j2) => { const t = (L - z(i, j)) / (z(i2, j2) - z(i, j)), a = at(i, j), b = at(i2, j2); return [(a[0] + (b[0] - a[0]) * t - cave.mid[0]) * k, -(a[1] + (b[1] - a[1]) * t - cave.mid[1]) * k]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map((p) => z(...p)), id = [`h${i},${j}`, `v${i + 1},${j}`, `h${i},${j + 1}`, `v${i},${j}`];
    for (let L = Math.ceil(Math.min(...v) / every) * every; L <= Math.max(...v); L += every) { const hit = []; for (let e = 0; e < 4; e++) if ((v[e] < L) !== (v[(e + 1) % 4] < L)) hit.push(e); if (!levels.has(L)) levels.set(L, { pts: new Map(), next: new Map() }); const l = levels.get(L); for (const e of hit) if (!l.pts.has(id[e])) l.pts.set(id[e], cross(L, ...c[e], ...c[(e + 1) % 4])); for (let h = 0; h + 1 < hit.length; h += 2) { const a = id[hit[h]], b = id[hit[h + 1]]; for (const [p, q] of [[a, b], [b, a]]) l.next.set(p, [...(l.next.get(p) || []), q]); } }
  }
  const out = { minor: '', index: '', labels: [] };
  for (const [L, { pts, next }] of levels) { const seen = new Set(), big = Math.round(L / every) % 5 === 0;
    for (const start of [...next.keys()].sort((a, b) => next.get(a).length - next.get(b).length)) { if (seen.has(start)) continue; const run = []; let p = start; while (p != null) { seen.add(p); run.push(pts.get(p)); p = next.get(p).find((q) => !seen.has(q)); } if (next.get(start).length > 1) run.push(run[0]); if (run.length < 4) continue;
      out[big ? 'index' : 'minor'] += smooth(run); if (!big) continue;
      let best = null; for (let i = 3; i < run.length - 3; i += 2) { const q = run[i]; if (Math.abs(q[0]) > W * .38 || Math.abs(q[1]) > H * .36) continue; const near = cave.at([cave.mid[0] + q[0] / k, cave.mid[1] - q[1] / k]); if (near && near.d < 45) continue; const far = Math.abs(i / run.length - .5); if (!best || far < best.far) { let a = Math.atan2(run[i + 2][1] - run[i - 2][1], run[i + 2][0] - run[i - 2][0]) * 57.3; if (Math.abs(a) > 90) a -= Math.sign(a) * 180; best = { x: f(q[0]), y: f(q[1]), a: f(a), s: String(L), far }; } } if (best) out.labels.push(best); } }
  if (kept.size > 12) kept.clear(); kept.set(key, out); return out;
}
