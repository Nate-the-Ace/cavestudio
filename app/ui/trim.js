// The passage as a hole in the paper: what is put in it lies under the sheet, and shows only as far as the wall.
const hash = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0; n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0; return ((n ^ (n >>> 16)) >>> 8) / 16777216; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1 + 7) * .28 + noise(x * 4.3 + 3, y * 4.3 + 3) * .17;
/** how far the drawn wall strays from the measured one at a spot in feet. The same sum as `surface` in ink.wgsl; tools/symbols-check.js says so when that one changes */
export const stray = ([x, y]) => (fbm(x / 6, y / 6) - .5) * 2.6 + (noise(x / 1.1, y / 1.1) - .5) * .35;
/** half the width of the wall's line at a spot, in feet, as ink.wgsl draws it: `line` is the look's line weight, `ftIn` the feet in an inch */
export const lineAt = ([x, y], line, ftIn) => .011 * line * ftIn * (.8 + .5 * noise(x / 5, y / 5));
/** the outline of where `deep(x, y)` is below 0 within a box, as a path, looked at in `n` steps across and `m` down: {d, share}. `d` is null where all of it is; `share` is how much of the box is */
export function outline(deep, [x0, y0, x1, y1], n, m = n) {
  const W = n + 3, H = m + 3, sx = (x1 - x0) / n, sy = (y1 - y0) / m, V = new Float64Array(W * H), px = (i) => x0 + (i - 1) * sx, py = (j) => y0 + (j - 1) * sy; let some = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const rim = !i || !j || i === W - 1 || j === H - 1, d = rim ? 1e-3 : deep(px(i), py(j)); V[j * W + i] = d; if (!rim) some += d < 0; }
  const share = some / (n + 1) / (m + 1); if (share === 1 || !share) return { d: share ? null : '', share };
  const next = new Map(), spot = new Map(), cross = (i, j, down) => { const k = (j * W + i) * 2 + down; if (!spot.has(k)) { const a = V[j * W + i], b = down ? V[(j + 1) * W + i] : V[j * W + i + 1], t = a / (a - b); spot.set(k, [px(i + (down ? 0 : t)), py(j + (down ? t : 0))]); } return k; };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { // each cell's corners in turn; a line runs from where the way round goes out to where it comes in again
    const c = [V[j * W + i] < 0, V[j * W + i + 1] < 0, V[(j + 1) * W + i + 1] < 0, V[(j + 1) * W + i] < 0], e = [() => cross(i, j, 0), () => cross(i + 1, j, 1), () => cross(i, j + 1, 0), () => cross(i, j, 1)];
    for (let k = 0; k < 4; k++) if (c[k] && !c[(k + 1) % 4]) { let o = k; do o = (o + 3) % 4; while (c[o]); next.set(e[k](), e[o]()); } }
  let d = ''; while (next.size) { const start = next.keys().next().value; let k = start, P = []; while (next.has(k)) { P.push(spot.get(k)); const to = next.get(k); next.delete(k); k = to; } if (P.length > 2) d += 'M' + P.map((p) => p.map((v) => +v.toFixed(4))).join('L') + 'Z'; } return { d, share };
}
/** the same outline for a whole cave: only looked at near its walls, a lot at a time (it stops after each). `rough(x, y)` is a quick distance, `slack` how far that can be off */
export function* outlineAll(deep, rough, slack, [x0, y0, x1, y1], step) {
  const B = 8, s = B * step, nx = Math.ceil((x1 - x0) / s), ny = Math.ceil((y1 - y0) / s), W = nx * B + 1, next = new Map(), spot = new Map(), V = new Float64Array(81), near = s * .7072 + slack; let looked = 0;
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    if (!(Math.abs(rough(x0 + (a + .5) * s, y0 + (b + .5) * s)) < near)) { if (!(++looked % 400)) yield; continue; } for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) V[j * 9 + i] = deep(x0 + (a * B + i) * step, y0 + (b * B + j) * step); looked += 40; if (looked % 400 < 40) yield;
    const cross = (i, j, down) => { const k = ((b * B + j) * W + a * B + i) * 2 + down; if (!spot.has(k)) { const p = V[j * 9 + i], q = down ? V[j * 9 + 9 + i] : V[j * 9 + i + 1], t = p / (p - q); spot.set(k, `${+(x0 + (a * B + i + (down ? 0 : t)) * step).toFixed(3)} ${+(y0 + (b * B + j + (down ? t : 0)) * step).toFixed(3)}`); } return k; };
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const c = [V[j * 9 + i] < 0, V[j * 9 + i + 1] < 0, V[j * 9 + i + 10] < 0, V[j * 9 + i + 9] < 0]; if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue; const e = [() => cross(i, j, 0), () => cross(i + 1, j, 1), () => cross(i, j + 1, 0), () => cross(i, j, 1)]; for (let k = 0; k < 4; k++) if (c[k] && !c[(k + 1) % 4]) { let o = k; do o = (o + 3) % 4; while (c[o]); next.set(e[k](), e[o]()); } } }
  const d = []; while (next.size) { const first = next.keys().next().value; let k = first; const P = []; while (next.has(k)) { P.push(spot.get(k)); const to = next.get(k); next.delete(k); k = to; } if (P.length > 2) d.push('M' + P.join('L') + 'Z'); } return d.join('');
}
