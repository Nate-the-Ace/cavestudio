// Scanned notebook pages under a sheet, for drawing the cave by hand over them. Pages, trims, places, "Clean paper", its
// strength and the opacity are CaveCAD's; the cleaning is the same recipe, so a page looks the same in both.
// A page is split into the grey of pencil and black ink, which is kept, and the colour of the printed grid, which goes.
/** How much to clean: 0 keeps the faintest pencil (and some grid), 1 removes the most (and some faint pencil). */
export const CLEAN_DEFAULT = 0.5;

/** The grey darkening a mark needs, on open paper and next to a grid line, for a strength. */
function thresholds(strength) {
  const s = Math.min(1, Math.max(0, strength));
  const open = 20 + 50 * s; // 45 at the default
  return { open, nearGrid: open + 45 };
}

/** The median of one channel over the image (sampled): most of a page is paper, so this is the paper's colour. */
function median(p, ch) {
  const h = new Uint32Array(256);
  let t = 0;
  for (let i = ch; i < p.length; i += 16) { h[p[i]]++; t++; }
  let a = 0;
  for (let v = 0; v < 256; v++) { a += h[v]; if (a > t / 2) return v; }
  return 255;
}

/**
 * Cleans RGBA pixels in place: every pixel becomes `ink` with an alpha for how much pencil or black ink is there.
 * Returns what it measured (paper colour, the grid's colour direction) for checks.
 */
export function cleanPixels(p, w, h, strength, ink) {
  const n = w * h;
  const paper = [median(p, 0), median(p, 1), median(p, 2)];
  // the grid's colour: how clearly coloured pixels darken from paper, averaged
  let gr = 0, gg = 0, gb = 0, count = 0;
  const line = new Uint8Array(n);
  for (let k = 0, i = 0; k < n; k++, i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), chroma = mx - mn;
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    if ((chroma > 35 && lum < 225) || (chroma > 18 && lum < 215)) line[k] = 1; // printed grid, not a light fringe
    if (chroma > 45) { gr += paper[0] - r; gg += paper[1] - g; gb += paper[2] - b; count++; }
  }
  let grid = count ? [gr / count, gg / count, gb / count] : [1, 0, 0];
  const len = Math.hypot(grid[0], grid[1], grid[2]) || 1;
  grid = grid.map((v) => v / len);
  // within 2 pixels of a grid pixel
  const near = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!line[y * w + x]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < w) near[yy * w + xx] = 1;
        }
      }
    }
  }
  // D = s*(1,1,1)/sqrt(3) + t*grid, solved for the grey part s
  const n3 = 1 / Math.sqrt(3);
  const ng = (grid[0] + grid[1] + grid[2]) * n3;
  const det = 1 - ng * ng || 1;
  const { open, nearGrid } = thresholds(strength);
  const span = 140;
  for (let k = 0, i = 0; k < n; k++, i += 4) {
    const d0 = paper[0] - p[i], d1 = paper[1] - p[i + 1], d2 = paper[2] - p[i + 2];
    const dn = (d0 + d1 + d2) * n3, dg = d0 * grid[0] + d1 * grid[1] + d2 * grid[2];
    const t = (dg - ng * dn) / det; // how much grid colour
    // a colour leaning away from the grid's (a warm sharpening fringe) is not made greyer by removing grid:
    // then only the darkening every channel shares counts as grey
    const s = t >= 0 ? (dn - ng * dg) / det : Math.min(d0, d1, d2) / n3;
    const v = Math.min(1, Math.max(0, (s - (near[k] ? nearGrid : open)) / span));
    p[i] = ink[0];
    p[i + 1] = ink[1];
    p[i + 2] = ink[2];
    p[i + 3] = Math.round(Math.pow(v, 0.75) * 255);
  }
  return { paper, grid };
}

/** the ink a cleaned page is drawn in, from `#rrggbb` */
const inkOf = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0);

const light1 = ([r, g, b]) => [r, g, b].reduce((a, v, i) => a + [.2126, .7152, .0722][i] * ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), .05), stands = (ink, paper, a) => Math.abs(Math.log(light1(paper.map((v, i) => v + (ink[i] - v) * a)) / light1(paper)));
/** What to draw a cleaned page at, so that its pencil stands out from this sheet as it does in CaveCAD at `opacity`. The marks are the same in both, but CaveCAD draws them light on dark (its own colours unless changed, below), where faint ones show far more than dark on light. Runs from 0 to 1 as `opacity` does. */
export function asInCaveCad(opacity, ink, paper) {
  const [i, p] = [inkOf(ink), inkOf(paper)], all = (I, P, a) => [.1, .2, .35, .6, 1].reduce((n, v) => n + stands(I, P, v * a), 0), want = all(inkOf('#ecf5fe'), inkOf('#213040'), .5); let lo = 0, hi = .95; for (let n = 0; n < 20; n++) { const m = (lo + hi) / 2; if (all(i, p, m) < want) lo = m; else hi = m; }
  return 1 - (1 - Math.min(1, Math.max(0, opacity))) ** (Math.log(1 - lo) / Math.log(.5));
}

/** where a pixel of a page bent to fit lies, in feet. The same sum as CaveCAD's: a flat sheet, and a bump at every match. */
export function bent(w, px, py) {
  const u = (px - w.origin[0]) / w.scale, v = (py - w.origin[1]) / w.scale; let x = w.ax[0] + w.ax[1] * u + w.ax[2] * v, y = w.ay[0] + w.ay[1] * u + w.ay[2] * v;
  w.centers.forEach(([a, b], i) => { const r = (u - a) ** 2 + (v - b) ** 2, k = r > 1e-18 ? .5 * r * Math.log(r) : 0; x += w.wx[i] * k; y += w.wy[i] * k; }); return [x, y];
}

/** the best move, turn and size taking each `[from, to]`, as a canvas takes it; `flip` for a page that runs the other way. Gives how far off it is too. */
export function fitted(pairs, flip = false) {
  const n = pairs.length, P = pairs.map(([p]) => [p[0], flip ? -p[1] : p[1]]), Q = pairs.map(([, q]) => q), mean = (L) => [0, 1].map((k) => L.reduce((a, v) => a + v[k], 0) / n), p0 = mean(P), q0 = mean(Q); let re = 0, im = 0, sum = 0;
  P.forEach((p, i) => { const [a, b] = [p[0] - p0[0], p[1] - p0[1]], [c, d] = [Q[i][0] - q0[0], Q[i][1] - q0[1]]; re += a * c + b * d; im += a * d - b * c; sum += a * a + b * b; }); if (!(sum > 1e-9)) return null; re /= sum; im /= sum; const s = flip ? -1 : 1, m = [re, im, -im * s, re * s, q0[0] - re * p0[0] + im * p0[1], q0[1] - im * p0[0] - re * p0[1]];
  return { m, off: Math.sqrt(pairs.reduce((a, [p, q]) => a + (m[0] * p[0] + m[2] * p[1] + m[4] - q[0]) ** 2 + (m[1] * p[0] + m[3] * p[1] + m[5] - q[1]) ** 2, 0) / n) };
}

/** Cleans, trims and bends one page. `w`, `h`: its size as scanned, which the trim and the places are measured in. Gives the picture in halving sizes, and `m`: from the first one's pixels to the page's, or to feet when it was bent. */
export async function prepare(blob, { w, h, trim, warp, clean, strength, ink, most }) {
  const page = await createImageBitmap(blob), f = Math.min(1, most / Math.max(page.width, page.height)), W = Math.max(1, Math.round(page.width * f)), H = Math.max(1, Math.round(page.height * f)), make = (a, b) => { const c = new OffscreenCanvas(Math.max(1, Math.ceil(a)), Math.max(1, Math.ceil(b))); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  let [c, g] = make(W, H); g.imageSmoothingQuality = 'high'; g.drawImage(page, 0, 0, W, H); page.close(); if (clean) { const I = g.getImageData(0, 0, W, H); cleanPixels(I.data, W, H, strength, inkOf(ink)); g.putImageData(I, 0, 0); }
  const k = W / w, ky = H / h, T = trim?.length > 2 ? trim.map(([x, y]) => [x * k, y * ky]) : [[0, 0], [W, 0], [W, H], [0, H]], X = T.map((p) => p[0]), Y = T.map((p) => p[1]), x0 = Math.max(0, Math.floor(Math.min(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), x1 = Math.min(W, Math.ceil(Math.max(...X))), y1 = Math.min(H, Math.ceil(Math.max(...Y)));
  const [cut, q] = make(x1 - x0, y1 - y0); q.translate(-x0, -y0); q.beginPath(); T.forEach((p) => q.lineTo(...p)); q.closePath(); q.clip(); q.drawImage(c, 0, 0); let top = cut, m = [1 / k, 0, 0, 1 / ky, x0 / k, y0 / ky];
  if (warp) { // small triangles, each laid flat
    const n = 24, at = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const p = [cut.width * i / n, cut.height * j / n]; return [p, bent(warp, (p[0] + x0) / k, (p[1] + y0) / ky)]; })), all = at.flat().map((v) => v[1]), ax = Math.min(...all.map((v) => v[0])), ay = Math.max(...all.map((v) => v[1])), bx = Math.max(...all.map((v) => v[0])), by = Math.min(...all.map((v) => v[1])), s = Math.min(most / Math.max(bx - ax, ay - by), Math.sqrt(cut.width * cut.height / ((bx - ax) * (ay - by) || 1))), [o, d] = make((bx - ax) * s, (ay - by) * s), to = ([p, v]) => [p, [(v[0] - ax) * s, (ay - v[1]) * s]];
    const lay = (L) => { const [[a, A], [b, B], [e, E]] = L, z = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1]), t = [0, 1].map((i) => [((B[i] - A[i]) * (e[1] - a[1]) - (E[i] - A[i]) * (b[1] - a[1])) / z, ((E[i] - A[i]) * (b[0] - a[0]) - (B[i] - A[i]) * (e[0] - a[0])) / z]), mid = [0, 1].map((i) => (A[i] + B[i] + E[i]) / 3); d.save(); d.beginPath(); for (const v of [A, B, E]) { const l = Math.hypot(v[0] - mid[0], v[1] - mid[1]) || 1; d.lineTo(v[0] + (v[0] - mid[0]) / l * .7, v[1] + (v[1] - mid[1]) / l * .7); } d.clip(); d.setTransform(t[0][0], t[1][0], t[0][1], t[1][1], A[0] - t[0][0] * a[0] - t[0][1] * a[1], A[1] - t[1][0] * a[0] - t[1][1] * a[1]); d.drawImage(cut, 0, 0); d.restore(); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [a, b, e, f2] = [at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]].map(to); lay([a, b, e]); lay([a, e, f2]); } top = o; m = [1 / s, 0, 0, -1 / s, ax, ay];
  }
  const sizes = [top]; while (Math.max(sizes.at(-1).width, sizes.at(-1).height) > 300) { const a = sizes.at(-1), [b, r] = make(a.width / 2, a.height / 2); r.imageSmoothingQuality = 'high'; r.drawImage(a, 0, 0, b.width, b.height); sizes.push(b); } return { m, sizes: sizes.map((v) => v.transferToImageBitmap()) };
}
