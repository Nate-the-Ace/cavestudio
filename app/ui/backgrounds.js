// What lies behind the cave on a sheet: a paper, a wash of colour, a pattern and a picture, one over the other. Everything
// but the picture is drawn by rule. Sizes go by the sheet's short side, so a sheet of another size looks the same.
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
export const cloud = (x, y, n = 4) => { let s = 0, k = .5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * k; t += k; k *= .5; x = x * 2.03 + 17; y = y * 2.03 + 31; } return s / t; };
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), dark = (h) => { const [r, g, b] = rgb(h); return r * .3 + g * .59 + b * .11 < 110; };
/** each paper: its own tint, and how much lighter or darker it is at a point. x and y run 0 to 1 along the short side; `f` is fineness */
export const PAPERS = {
  Plain: ['#fbf7ec', () => 0],
  'Fine grain': ['#faf6ea', (x, y, f) => (noise(x * 420 * f, y * 420 * f) - .5) * .13 + (noise(x * 190 * f, y * 190 * f) - .5) * .07],
  'Watercolour paper': ['#fcf9f1', (x, y, f) => { const q = (a, b) => cloud(a * 165 * f, b * 165 * f, 2); return (q(x + .0026 / f, y + .0026 / f) - q(x, y)) * .17; }],
  'Laid paper': ['#f5eedc', (x, y, f) => Math.sin(y * 640 * f) * .022 - Math.exp(-(((x * 11 * f) % 1 - .5) ** 2) * 900) * .05 + (noise(x * 200, y * 200) - .5) * .05],
  Linen: ['#f1eadb', (x, y, f) => (Math.sin(x * 760 * f) * (.4 + noise(x * 9, y * 160 * f)) + Math.sin(y * 760 * f) * (.4 + noise(x * 160 * f, y * 9))) * .032],
  Parchment: ['#ecdcb6', (x, y, f) => (cloud(x * 5, y * 5) - .5) * .3 + (noise(x * 260 * f, y * 260 * f) - .5) * .05 - smooth(.035, 0, Math.abs(cloud(x * 7 + 40, y * 7, 3) - .5)) * .035],
  'Folded map': ['#eee2c4', (x, y, f) => (cloud(x * 4, y * 4) - .5) * .17 + (noise(x * 240 * f, y * 240 * f) - .5) * .05],
  Kraft: ['#c9a677', (x, y, f) => (noise(x * 300 * f, y * 60 * f) - .5) * .12 + (noise(x * 70 * f + 9, y * 330 * f) - .5) * .11 - smooth(.8, .95, noise(x * 230 * f, y * 230 * f)) * .13],
  Blueprint: ['#1f4a78', (x, y, f) => (cloud(x * 3, y * 3) - .5) * .32 + (noise(x * 300 * f, y * 300 * f) - .5) * .1],
  Slate: ['#30363b', (x, y, f) => (cloud(x * 3 + y * 2, y * 14 - x * 5) - .5) * .5 + (noise(x * 260 * f, y * 260 * f) - .5) * .13],
  Night: ['#12171c', (x, y, f) => (cloud(x * 4, y * 4) - .5) * .5 + (noise(x * 300 * f, y * 300 * f) - .5) * .18],
};
export const WASHES = ['None', 'Fade', 'Washed sky', 'Loose wash', 'Bloom'], PATTERNS = ['None', 'Grid', 'Contours', 'Strata', 'Limestone', 'Stipple', 'Field book'];
/** whether anything here is drawn by chance, and so answers to the seed; plain paper, the grid, field book, fade and real contours do not */
export const chance = (o) => o.paper !== 'Plain' || o.age > 0 || !['None', 'Fade'].includes(o.wash) || ['Strata', 'Limestone', 'Stipple'].includes(o.pattern);
/** one seed sets every effect's own number, each different, so they never move in step */
const whole = (o) => { o = { ...START, ...o }; ['paperSeed', 'ageSeed', 'foldSeed', 'washSeed', 'patSeed'].forEach((k, i) => { o[k] = o.seed ? Math.floor(hash(o.seed * 17 + 5, i * 31 + 11) * 100) : 0; }); return o; };
const far = (n) => n * 7.31; // a seed moves an effect to another part of the same endless noise
/** these take the look's own paper colour until given one; the others bring theirs */
export const NEUTRAL = ['Plain', 'Fine grain', 'Watercolour paper', 'Laid paper', 'Linen'];
export const REACH = ['Whole sheet', 'Inside the border', 'Margin tinted'];
export const MIXES = { 'Watercolour paper': {}, 'Old survey': { paper: 'Parchment', age: .7, edge: .25 }, 'Folded topo': { paper: 'Folded map', pattern: 'Contours', patTint: '#8a5a34', patOp: .45, age: .3 }, Fieldwork: { paper: 'Fine grain', pattern: 'Grid', patTint: '#4d7f9a', patOp: .4 }, 'Painted sky': { wash: 'Washed sky', washTint: '#86aec2', washOp: .7 }, 'Loose wash': { wash: 'Loose wash', washTint: '#c9b48a', washOp: .75 }, Bedrock: { paper: 'Fine grain', tint: '#efe8d8', pattern: 'Limestone', patOp: .22 }, Blueprint: { paper: 'Blueprint', pattern: 'Grid', patOp: .28 }, 'Dark strata': { paper: 'Slate', pattern: 'Strata', patOp: .22, edge: .4 }, 'Night trip': { paper: 'Night', wash: 'Bloom', washTint: '#3f5f78', washOp: .45, edge: .5 } };
export const START = { paper: 'Watercolour paper', tint: '', grain: 1, fine: 1, age: 0, edge: 0, folds: 1, wash: 'None', washTint: '#8fb0bd', washOp: .5, pattern: 'None', patTint: '', patOp: .3, patSize: 1, picture: null, picOp: .35, calm: .5, seed: 0 };
const colourOf = (o) => o.tint || PAPERS[o.paper][0];
/** paper and wash, point by point, for a sheet `w` by `h` pixels */
function ground(o, w, h) {
  const im = new ImageData(w, h), D = im.data, C = rgb(colourOf(o)), Q = rgb(o.washTint), tone = PAPERS[o.paper][1], u = Math.min(w, h), W = w / u, H = h / u, night = dark(colourOf(o)), g = o.grain, ps = far(o.paperSeed), as = far(o.ageSeed), ws = far(o.washSeed);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) {
    const x = k / u, y = j / u; let r = C[0], G = C[1], b = C[2];
    if (o.wash !== 'None') { let a = 0; const Y = y / H, X = x / W;
      if (o.wash === 'Fade') a = 1 - Y;
      else if (o.wash === 'Washed sky') { const e = .44 + (cloud(x * 3 + ws, y * 1.4 + ws) - .5) * .5, m = smooth(e, e - .3, Y); a = m * (.55 + cloud(x * 4 + ws, y * 7 + ws) * .75) + smooth(.03, 0, Math.abs(Y - e + .02)) * .12; }
      else if (o.wash === 'Loose wash') { const d = Math.max(Math.abs(X - .5) * 2, Math.abs(Y - .5) * 2), e = .84 + (cloud(x * 5 + ws, y * 5 + ws) - .5) * .42, m = smooth(e + .006, e - .012, d); a = m * (.35 + cloud(x * 2.4 + 8 + ws, y * 2.4 + ws) * .7) + m * smooth(e - .045, e, d) * .38; }
      else { const c = cloud(x * 2.1 + 3 + ws, y * 2.1 + 5 + ws, 5), m = smooth(.46, .5, c); a = m * (.3 + (1 - c) * .5) + m * smooth(.54, .47, c) * .32; }
      a = clamp(a * o.washOp); if (night) { r = lerp(r, Q[0], a); G = lerp(G, Q[1], a); b = lerp(b, Q[2], a); } else { r *= 1 - a * (1 - Q[0] / 255); G *= 1 - a * (1 - Q[1] / 255); b *= 1 - a * (1 - Q[2] / 255); } }
    let t = 1 + tone(x + ps, y + ps, 1 / o.fine) * g; const d = Math.min(x, y, W - x, H - y);
    if (o.age) { const s = cloud(x * 3 + 60 + as, y * 3 + as), k2 = o.age * (smooth(.52, .75, s) * .3 + smooth(.16 + s * .16, 0, d) * .5 + smooth(.8, .9, noise(x * 46 + as, y * 46 + as)) * smooth(.45, .7, cloud(x * 6 + as, y * 6 + 20 + as)) * .35); r *= 1 - k2 * .45; G *= 1 - k2 * .68; b *= 1 - k2; }
    if (o.edge) t *= 1 - o.edge * .75 * smooth(.62, 1.15, Math.hypot((x / W - .5) * 1.5, (y / H - .5) * 1.5));
    D[i] = r * t; D[i + 1] = G * t; D[i + 2] = b * t; D[i + 3] = 255;
  }
  return im;
}
/** level lines through a height function, as canvas lines */
function levels(c, at, w, h, n, every) { const s = Math.min(w, h) / n, X = Math.ceil(w / s), Y = Math.ceil(h / s), V = []; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) V.push(at(i / n, j / n)); const v = (i, j) => V[j * (X + 1) + i];
  for (const major of [0, 1]) { c.beginPath(); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a, b, v(a, b)]), lo = Math.min(...q.map((p) => p[2])), hi = Math.max(...q.map((p) => p[2])); for (let L = Math.ceil(lo / every); L * every < hi; L++) { if ((L % 5 === 0) !== !!major) continue; const z = L * every, P = []; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4]; if ((a[2] < z) !== (b[2] < z)) { const t = (z - a[2]) / (b[2] - a[2]); P.push([(a[0] + (b[0] - a[0]) * t) * s, (a[1] + (b[1] - a[1]) * t) * s]); } } for (let e = 0; e + 1 < P.length; e += 2) { c.moveTo(...P[e]); c.lineTo(...P[e + 1]); } } } c.lineWidth *= major ? 2.2 : 1; c.stroke(); } }
/** `cell` is the pixels in one step of the sheet's scale, so a grid's squares are round cave feet, counted like the border's bars from the corner `from`; `land` the ground above the cave */
function pattern(c, o, w, h, { cell, land, lines, from }) {
  const u = Math.min(w, h), z = o.patSize, night = dark(colourOf(o)); const at = far(o.patSeed), n0 = o.patSeed * 101; c.save(); c.globalAlpha = o.patOp; c.strokeStyle = c.fillStyle = o.patTint || (night ? '#dfe9ee' : '#5b5348'); const line = Math.max(.8, u * .0011); c.lineWidth = line; c.lineCap = c.lineJoin = 'round';
  const wavy = (y0, amp, f, seed) => { c.beginPath(); for (let x = 0; x <= w + 8; x += 8) { const y = y0 + (cloud(x / u * f + seed + at, seed + at, 3) - .5) * amp * u; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); };
  if (o.pattern === 'Grid') { const s = cell || u / 16, m = c.lineWidth; for (const [n, t] of [[5, .6], [1, 1.5]]) { c.lineWidth = m * t; c.beginPath(); const [x0, y0] = from || [0, h], q = s / n; for (let i = Math.ceil(-x0 / q); x0 + i * q <= w; i++) if (n === 1 || i % 5) { c.moveTo(x0 + i * q, 0); c.lineTo(x0 + i * q, h); } for (let i = Math.ceil(-y0 / q); y0 + i * q <= h; i++) if (n === 1 || i % 5) { c.moveTo(0, y0 + i * q); c.lineTo(w, y0 + i * q); } c.globalAlpha = o.patOp * (n === 5 ? .5 : 1); c.stroke(); } }
  if (o.pattern === 'Contours' && lines) lines(c, c.lineWidth); else if (o.pattern === 'Contours') levels(c, land || ((x, y) => cloud(x * 2.2 + 4, y * 2.2 + 9, 4) * 100), w, h, 110, 2.6 * z);
  if (o.pattern === 'Strata') for (let y = -.1 * u, i = 0; y < h + .1 * u; i++) { c.lineWidth = line * (i % 4 ? 1 : 2.2); wavy(y, .11, 1.1, i * .045); if (i % 4 === 2) { c.setLineDash([u * .02, u * .014]); wavy(y + u * .012 * z, .11, 1.1, i * .045); c.setLineDash([]); } y += u * z * (.02 + hash(i + n0, 3) * .035); }
  if (o.pattern === 'Limestone') { const B = u * .05 * z; for (let j = 0; j * B < h + B; j++) { wavy(j * B, .012, 5, j * 7.3); for (let i = -1; i * B * 2 < w; i++) { const x = (i + (j % 2) / 2 + (hash(i + n0, j) - .5) * .3) * B * 2; c.beginPath(); c.moveTo(x, j * B + (cloud(x / u * 5 + j * 7.3 + at, j * 7.3 + at, 3) - .5) * .012 * u); c.lineTo(x + (hash(i + n0, j + 9) - .5) * B * .2, (j + 1) * B + (cloud(x / u * 5 + (j + 1) * 7.3 + at, (j + 1) * 7.3 + at, 3) - .5) * .012 * u); c.stroke(); } } }
  if (o.pattern === 'Stipple') { const s = u * .0125 * z; c.beginPath(); for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w; i++) { const x = (i + hash(i + n0, j)) * s, y = (j + hash(j + 7, i + n0)) * s, d = smooth(.3, .7, cloud(x / u * 3 + at, y / u * 3 + at, 3)); if (hash(i + 3 + n0, j + 5) < d) { const r = line * (.8 + hash(i + n0, j + 1)); c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } } c.fill(); }
  if (o.pattern === 'Field book') { const s = u * .034 * z; c.beginPath(); for (let y = s * 2; y < h; y += s) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); c.strokeStyle = o.patTint || (night ? '#f0a9a0' : '#b5483c'); c.lineWidth *= 1.5; c.beginPath(); for (const d of [0, .006]) { c.moveTo(u * (.13 + d), 0); c.lineTo(u * (.13 + d), h); } c.stroke(); }
  c.restore();
}
const made = new Map();
/** draws the background `o` over a whole canvas context; `more`: cell, land, and calm(ctx), which strokes what should stay clear */
export function background(c, o, w, h, more = {}) {
  o = whole(o); const key = [w, h, o.paper, o.tint, o.grain, o.fine, o.age, o.edge, o.wash, o.washTint, o.washOp, o.paperSeed, o.ageSeed, o.washSeed].join('|'); let g = made.get(key); if (!g) { g = document.createElement('canvas'); g.width = w; g.height = h; g.getContext('2d').putImageData(ground(o, w, h), 0, 0); if (made.size > 7) made.delete(made.keys().next().value); made.set(key, g); }
  c.drawImage(g, 0, 0); if (o.picture || o.pattern !== 'None') { const top = document.createElement('canvas'); top.width = w; top.height = h; const t = top.getContext('2d');
    if (o.picture) { const p = o.picture, pw = p.naturalWidth || p.width, ph = p.naturalHeight || p.height, k = Math.max(w / pw, h / ph); t.globalAlpha = o.picOp; t.drawImage(p, (w - pw * k) / 2, (h - ph * k) / 2, pw * k, ph * k); t.globalAlpha = 1; }
    if (o.pattern !== 'None') pattern(t, o, w, h, more); if (o.calm && more.calm) { t.globalCompositeOperation = 'destination-out'; more.calm(t, o.calm); } c.drawImage(top, 0, 0); }
}
/** a folded map's creases, drawn last, over the cave, the words and the border: each panel catches the light its own way, every fold has
 * a lit and a shaded side, and the ink has worn off along the folds, most where they cross. Age rubs them wider and patchier, works
 * grime into them and in the end wears holes through the crossings */
export function creases(c, o, w, h) {
  o = whole(o); if (o.paper !== 'Folded map' || !o.folds) return; const key = ['folds', w, h, o.tint, o.folds, o.age, o.foldSeed].join('|'); let g = made.get(key);
  if (!g) { const u = Math.min(w, h), W = w / u, H = h / u, across = Math.max(2, Math.round(W / .375)), down = Math.max(2, Math.round(H / .5)), im = new ImageData(w, h), D = im.data, C = rgb(colourOf(o)), a = o.folds, old = o.age, n1 = o.foldSeed, fs = far(n1), thin = Math.max(.0011, .55 / u) * (1 + old * 1.3), reach = .011 + old * .022, px = W / across, py = H / down;
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) {
      const x = k / u, y = j / u, wx = x + (noise(y * 9 + fs, 3) - .5) * .003 + (noise(y * 70 + fs, 5) - .5) * .0012, wy = y + (noise(x * 9 + fs, 13) - .5) * .003 + (noise(x * 70 + fs, 15) - .5) * .0012, col = Math.floor(clamp(wx / W) * across * .99999), row = Math.floor(clamp(wy / H) * down * .99999);
      const nx = Math.max(1, Math.min(across - 1, Math.round(wx / px))), ny = Math.max(1, Math.min(down - 1, Math.round(wy / py))), ex = wx - nx * px, ey = wy - ny * py, ax = Math.abs(ex), ay = Math.abs(ey), sx = (nx + row + n1) % 2 ? 1 : -1, sy = (ny + col + n1) % 2 ? 1 : -1;
      let light = ((col + row + n1) % 2 ? .035 : -.045) * (.6 + (wx / px - col) * .8) + Math.sign(ex) * sx * (Math.exp(-ax / .02) * .13 + Math.exp(-ax / .0035) * .16) + Math.sign(ey) * sy * (Math.exp(-ay / .02) * .11 + Math.exp(-ay / .0035) * .14);
      const rub = noise(x * 210 + fs, y * 210 + fs), long = noise((ax < ay ? y : x) * 24 + fs, 7 + (ax < ay ? nx : ny + 40) * 3), wear = (d) => smooth(thin * 1.7, thin * .5, d) * (.35 + long * .6 + old * .3) + smooth(reach, 0, d) * smooth(.66 - old * .3, .82 - old * .16, rub) * smooth(.3 - old * .25, .7 - old * .2, long) * (.75 + old * .2), cross = Math.hypot(ex, ey);
      let bare = Math.max(wear(ax), wear(ay), smooth(.02 + old * .03, .003 + old * .006, cross) * smooth(.3, .62, rub + (.02 + old * .02 - cross) * 14) * .9); bare = clamp(bare * a); light *= a;
      // paper showing through first, then light or shade over it, as one colour with one opacity
      const q = Math.abs(light), v = light > 0 ? 255 : 38, al = bare + q * (1 - bare) || 1e-6; for (let n = 0; n < 3; n++) D[i + n] = (C[n] * 1.03 * bare * (1 - q) + v * q) / (bare + q - bare * q || 1); D[i + 3] = al * 255;
      if (old) { // grime worked in beside the folds, then holes: dark, with a frayed pale rim
        const over = (r, g2, b, t) => { const A = D[i + 3] / 255, N = t + A * (1 - t); if (N < .004) return; D[i] = (r * t + D[i] * A * (1 - t)) / N; D[i + 1] = (g2 * t + D[i + 1] * A * (1 - t)) / N; D[i + 2] = (b * t + D[i + 2] * A * (1 - t)) / N; D[i + 3] = N * 255; }, near = Math.min(ax, ay);
        over(92, 62, 32, old * a * Math.min(1, smooth(.05, 0, near) * (.1 + smooth(.35, .75, cloud(x * 14 + fs, y * 14 + fs, 3)) * .32) + smooth(.09, 0, cross) * .16) * (1 - bare * .6));
        const size = (hash(nx * 7 + 3 + n1 * 101, ny * 5 + 1) * .7 + .3) * smooth(.45, 1, old) * .02 * Math.min(1, a), edge = cross + (cloud(x * 60 + fs, y * 60 + fs, 3) - .5) * .02; if (size > .002) { over(250, 243, 224, smooth(size + .006, size + .002, edge) * .8); over(24, 20, 17, smooth(size + thin, size - thin, edge) * .92); }
      }
    }
    g = document.createElement('canvas'); g.width = w; g.height = h; g.getContext('2d').putImageData(im, 0, 0); if (made.size > 7) made.delete(made.keys().next().value); made.set(key, g); }
  c.drawImage(g, 0, 0);
}
/** the whole background of a sheet, as far as it reaches: `box` is the border's, in pixels */
export function lay(c, o, w, h, box, more) {
  if (!o.reach || o.reach === REACH[0]) return background(c, o, w, h, more); const [a, b, x, y] = box;
  if (o.reach === REACH[1]) { c.fillStyle = '#fdfbf5'; c.fillRect(0, 0, w, h); } else background(c, { ...o, wash: 'None', pattern: 'None', picture: null }, w, h);
  c.save(); c.beginPath(); c.rect(a, b, x - a, y - b); c.clip(); background(c, o, w, h, more); c.restore();
}
const FACES = [[12, 12], [9, 15, 15, 9], [8, 16, 12, 12, 16, 8], [8, 8, 16, 8, 8, 16, 16, 16], [8, 8, 16, 8, 12, 12, 8, 16, 16, 16], [8, 8, 8, 12, 8, 16, 16, 8, 16, 12, 16, 16]];
/** a tumble of under half a second: the die hops and spins, its face and the number changing as it goes, then it lands */
export async function roll(die, tick) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const s = die.querySelector('svg'), box = s.firstElementChild; let was = 4;
  const face = () => { let f; do f = Math.floor(Math.random() * 6); while (f === was); was = f; s.replaceChildren(box); for (let q = 0; q < FACES[f].length; q += 2) { const d = document.createElementNS('http://www.w3.org/2000/svg', 'path'); d.setAttribute('d', `M${FACES[f][q]} ${FACES[f][q + 1]}h.01`); s.append(d); } tick(); }, t = setInterval(face, 65); face();
  await s.animate([{ transform: 'none' }, { transform: 'translateY(-5px) rotate(150deg) scale(1.15)', offset: .3 }, { transform: 'translateY(0) rotate(270deg) scale(.92)', offset: .62 }, { transform: 'translateY(-2px) rotate(330deg)', offset: .8 }, { transform: 'rotate(360deg)' }], { duration: 440, easing: 'ease-out' }).finished.catch(() => {}); clearInterval(t);
}
