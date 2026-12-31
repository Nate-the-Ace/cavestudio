// Borders for photos, detail views and sections. A border is worked out dot by dot from how far in from the edge a dot is,
// so any size and shape works, and the same seed always gives the same edge. It comes as two pictures: a mask, which says
// where the thing shows, and what is painted over it.
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const rnd = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v; };
const cloud = (x, y, s) => (noise(x, y, s) * 8 + noise(x * 2.1, y * 2.1, s + 1) * 4 + noise(x * 4.3, y * 4.3, s + 2) * 2 + noise(x * 8.7, y * 8.7, s + 3)) / 15, step = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
export const GROUPS = [['Lines', ['Thin line', 'Double line', 'Thick and thin', 'Scale bars', 'Rope', 'Topo lines', 'Hand-drawn']], ['Paper and torn edges', ['White print', 'Polaroid', 'Old print', 'Torn paper', 'Torn strip', 'Burnt', 'Stamp', 'Rock edge', 'Taped', 'Photo corners']], ['Blending edges', ['Fade', 'Mist', 'Watercolor', 'Dry brush', 'Stipple', 'Hatching', 'Ink spatter', 'Charcoal']]];
const ALL = GROUPS.flatMap((g) => g[1]), CASTS = GROUPS[1][1], SQUARE = ['Polaroid', 'Photo corners', 'Torn strip', 'Dry brush'], SMOOTH = ['Thin line', 'Double line', 'Thick and thin', 'Scale bars', 'Rope', 'White print', 'Polaroid', 'Stamp', 'Photo corners', 'Fade'];
export const isEdge = (k) => ALL.includes(k), rounds = (k) => !SQUARE.includes(k), roughs = (k) => !SMOOTH.includes(k), casts = (k) => CASTS.includes(k);
export const newEdge = (kind) => ({ width: kind === 'Thin line' ? 10 : 40, rough: 50, seed: 7, shadow: casts(kind) });
/** how much room is left around the thing, as a share of its short side: for shadows and tape */
export const PAD = .11;
/** the window a Polaroid leaves for its picture, as shares of the short side: sides and top, then bottom */
export const POLAROID = (width) => { const a = .035 + width / 100 * .07; return [a, a * 3.4]; };

const kept = new Map();
/** the border of a thing `w` by `h`, in dots. o: {kind, width, rough, seed, shadow, fillet, round, ink, turned} */
export function edgeOf(o, w, h) {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); const key = [w, h, o.kind, o.width, o.rough, o.seed, o.shadow, o.fillet, o.round, o.ink].join('|'); let e = kept.get(key); if (!e) { if (kept.size > 60) kept.delete(kept.keys().next().value); kept.set(key, e = make(o, w, h)); } return e;
}
function make(o, w, h) {
  const m = Math.min(w, h), pad = Math.round(m * PAD), cw = w + 2 * pad, ch = h + 2 * pad, K = o.kind, W = .02 + o.width / 100 * .3, R = o.rough / 100, s = o.seed * 101 + 7, ink = o.ink || [32, 26, 18], q = 1 / m, rad = rounds(K) ? (o.fillet || 0) / 100 * m / 2 : 0;
  const page = () => Object.assign(document.createElement('canvas'), { width: cw, height: ch }), M = new ImageData(cw, ch), O = new ImageData(cw, ch), A = M.data, B = O.data;
  // how far in from the edge, as a share of the short side; less than 0 outside
  const inside = o.round ? (x, y) => { const a = (x - cw / 2) / (w / 2), b = (y - ch / 2) / (h / 2), l = Math.hypot(a, b); return l > .001 ? (1 - l) * Math.hypot(a * w, b * h) / 2 / l * q : .5; } : (x, y) => { const a = Math.abs(x - cw / 2) - w / 2 + rad, b = Math.abs(y - ch / 2) - h / 2 + rad; return (rad - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0)) * q; };
  // how far along the edge, clockwise, for marks that follow it
  const along = (x, y) => { if (o.round) return Math.atan2((y - ch / 2) / h, (x - cw / 2) / w) * (w + h) / 4 * q; const X = x - cw / 2, Y = y - ch / 2, a = w / 2 - rad, b = h / 2 - rad, c = rad * Math.PI / 2, dx = Math.abs(X) - a, dy = Math.abs(Y) - b, bend = rad > 1 && dx > 0 && dy > 0, t = Math.atan2(dy, dx) * rad; if (bend) return (X > 0 ? Y < 0 ? 2 * a + c - t : 2 * a + c + 2 * b + t : Y > 0 ? 4 * a + 3 * c + 2 * b - t : 4 * a + 3 * c + 4 * b + t) * q; return (dy > dx ? Y < 0 ? X + a : 3 * a + 2 * c + 2 * b - X : X > 0 ? 2 * a + c + Y + b : 4 * a + 3 * c + 3 * b - Y) * q; };
  const near = 1.5 * q, t = W * .22, [ps, pb] = POLAROID(o.width);
  // each gives [red, green, blue, how strongly it covers, how much of the thing shows]
  const at = (x, y) => {
    const d = inside(x, y); if (d < -.12) return null; const N = (f, n = 0) => cloud(x * q * f, y * q * f, s + n), on = (e) => step(-near / 2, near / 2, e), band = (a, b) => Math.min(on(d - a), 1 - on(d - b)), bare = (a) => [0, 0, 0, 0, a], line = (a, m = on(d)) => [...ink, a, m];
    const sheet = () => { const v = 242 + cloud(x * q * 70, y * q * 70, s) * 9; return [v, v - 3, v - 12]; }, white = (e, a = on(d)) => [...sheet(), 1 - e, a], card = (inner, a) => { if (d > inner + near) return bare(1); const p = sheet(), c = 1 - on(d - inner); return [...p.map((v, i) => mix(v, ink[i], a)), c, on(d)]; };
    switch (K) {
      case 'Thin line': return line(band(0, t * .3));
      case 'Double line': return card(t * 1.6, Math.max(band(0, t * .3), on(d - t * 1.1)));
      case 'Thick and thin': return card(t * 2.2, Math.max(band(0, t), on(d - t * 1.8)));
      case 'Scale bars': { const c = Math.floor(along(x, y) / (t * 5)) & 1; return card(t * 1.5, Math.max(band(0, t * .16), on(d - t * 1.34), c ? band(0, t * .75) : on(d - t * .75))); }
      case 'Rope': { const z = d / t - .9; if (Math.abs(z) > .9) return bare(z < 0 ? 0 : 1); const r = Math.sqrt(1 - z * z / .81), f = ((along(x, y) / t * .8 + z * .75) % 1 + 1) % 1, v = r * (.45 + .55 * Math.sin(f * Math.PI)); return [mix(70, 226, v), mix(48, 196, v), mix(24, 148, v), 1, z > 0 ? 1 : step(0, .3, r)]; }
      case 'Topo lines': { const e = d / W + (N(5) - .5) * (.4 + R * 1.6); if (e > 1) return bare(1); const a = 1 - step(.03, .16, .5 - Math.abs(((e * 6) % 1 + 1) % 1 - .5)); return [150, 94, 46, a, d < 0 ? 0 : Math.max(a * .9, step(.86, 1, e))]; }
      case 'Hand-drawn': { let a = 0; const u = along(x, y); for (let n = 0; n < 3; n++) { const c = t * (.6 + n * .5) + (noise(u * 5, n * 9, s + n) - .5) * t * (.7 + R * 3); a = Math.max(a, (1 - step(t * .1, t * .22, Math.abs(d - c))) * (.65 + .35 * noise(u * 60, n, s))); } return line(a, Math.max(a, step(t * .6, t * .9, d))); }
      case 'White print': return white(on(d - t * 1.7));
      case 'Polaroid': { const X = Math.min(x - pad, cw - pad - x) * q - ps, e = Math.min(X, (y - pad) * q - ps, (ch - pad - y) * q - pb), c = white(on(e)), lip = 1 - step(0, .006, Math.abs(e)); return e > near ? [0, 0, 0, .35 * (1 - step(0, .02, e)), 1] : [c[0] * (1 - lip * .1), c[1] * (1 - lip * .1), c[2] * (1 - lip * .1), c[3], c[4]]; }
      case 'Old print': { const u = along(x, y), e = d - t * .5 * (.5 + .5 * Math.sin(u / t * 5 + noise(u * 9, 1, s) * 6 * R)) * (.6 + R), c = white(on(d - t * 2.2), on(e)); return c[3] > .01 ? [c[0] * .97, c[1] * .93, c[2] * .8, c[3], c[4]] : [120, 82, 26, .12, 1]; }
      case 'Torn paper': case 'Torn strip': { const g = K === 'Torn strip' ? Math.min(y - pad, ch - pad - y) * q : d, a = g - W * .55 * (.3 + R) * N(7) - .1 * W * noise(x * q * 90, y * q * 90, s), b = a - W * (.1 + .5 * N(11, 9)), v = white(on(b), Math.min(on(a), on(d))), f = 1 - .03 * noise(x * .7, y * .7, s); return [v[0] * f, v[1] * f, v[2] * f, v[3], v[4]]; }
      case 'Burnt': { const a = d - W * .7 * (.25 + R) * N(6), c = step(0, W * .16, a), b = step(W * .05, W * .75, a + (N(14, 4) - .5) * W * .3); return [mix(24, 52, c), mix(15, 24, c), mix(10, 6, c), mix(1, .5 * (1 - b), c), on(a)]; }
      case 'Stamp': { const g = t * 1.25, f = ((along(x, y) / g) % 1 + 1) % 1 - .5; return white(on(d - t * 2), Math.min(on(d), on(Math.hypot(f * g, d) - g * .31))); }
      case 'Rock edge': { const c = W * .5, u = Math.floor(x * q / c + noise(x * q * 9, y * q * 9, s)), v = Math.floor(y * q / c + noise(x * q * 9, y * q * 9, s + 5)), a = d - W * (.15 + .85 * N(4)) * (.4 + R) - c * .45 * hash(u, v, s); return line(Math.max(1 - step(0, .006 + W * .03, Math.abs(a)), (1 - step(0, W * .5, a)) * .55), on(a + .004)); }
      case 'Taped': return white(on(d - t));
      case 'Photo corners': return white(on(d - t * .8));
      case 'Fade': return bare(step(0, W * 1.15, d));
      case 'Mist': return bare(d < 0 ? 0 : step(.15, 1, d / W + (N(4) - .5) * (.6 + R * 2.4)) * step(0, W * .3, d));
      case 'Watercolor': { const a = d - W * .8 * (.2 + R) * N(5) - .12 * W * N(24, 3), rim = 1 - step(0, W * .14, Math.abs(a - W * .05)); return [16, 24, 48, rim * .32, step(-W * .02, W * .05, a) * mix(.72, 1, step(0, W, a + (N(10, 7) - .5) * W))]; }
      case 'Dry brush': { const e = Math.min(x - pad, cw - pad - x) * q, f = Math.min(y - pad, ch - pad - y) * q, hair = noise(x * q * 3, y * q * 95, s) * .7 + noise(x * q * 9, y * q * 190, s + 1) * .3; return bare(o.round ? on(d - W * (.2 + R) * hair) : Math.min(step(0, .02, e - W * (.2 + R) * (hair * 1.3 - .1)), on(f - W * .45 * (.2 + R) * noise(x * q * 3, 1 + (y > ch / 2), s + 3)), hair < .3 * (1 - step(0, W * 1.6, e)) ? 0 : 1, on(d))); }
      case 'Stipple': case 'Ink spatter': { const big = K === 'Ink spatter', c = big ? .012 + W * .1 : .007 + W * .018; if (d / W > 1.05) return bare(1); if (d < -c) return null; let a = 0; const I0 = Math.floor(x * q / c), J0 = Math.floor(y * q / c); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const I = I0 + i, J = J0 + j, cx = (I + .5 + (hash(I, J, s) - .5) * (.4 + R * .6)) * c, cy = (J + .5 + (hash(I, J, s + 1) - .5) * (.4 + R * .6)) * c, dd = inside(cx * m, cy * m) / W, r = big ? (hash(I, J, s + 2) < dd * 1.25 ? c * (.25 + hash(I, J, s + 3) * .75 + dd * .5) : 0) : c * .82 * Math.sqrt(Math.max(0, dd)); if (r) a = Math.max(a, on(r - Math.hypot(x * q - cx, y * q - cy))); } return bare(a); }
      case 'Hatching': { const c = .014 + W * .03, v = (x + y) * q * .7071 / c + (noise(x * q * 6, y * q * 6, s) - .5) * R * 1.6, f = Math.abs(((v % 1) + 1) % 1 - .5) * 2, k = step(0, W, d); return bare(d < 0 ? 0 : k > .98 ? 1 : 1 - step(k - .06, k + .1, f)); }
      case 'Charcoal': { const f = 700 * q, g = noise(x * .9 * f, y * .9 * f, s) * .6 + noise(x * .33 * f, y * .33 * f, s + 1) * .4; return bare(d < 0 ? 0 : step(g - .1, g + .12, step(0, W, d + (N(5) - .5) * W * R) * 1.15)); }
    } return bare(on(d));
  };
  for (let y = 0, i = 0; y < ch; y++) for (let x = 0; x < cw; x++, i += 4) { const v = at(x + .5, y + .5); if (!v) continue; const a = Math.max(0, Math.min(1, v[4])); A[i] = A[i + 1] = A[i + 2] = 255; A[i + 3] = a * 255; B[i] = v[0]; B[i + 1] = v[1]; B[i + 2] = v[2]; B[i + 3] = v[3] * a * 255; }
  const mask = page(), over = page(), g = over.getContext('2d'); mask.getContext('2d').putImageData(M, 0, 0); g.putImageData(O, 0, 0);
  if (o.shadow) { const c = page(), f = c.getContext('2d'); f.shadowColor = '#0008'; f.shadowBlur = m * .035; f.shadowOffsetX = m * .01; f.shadowOffsetY = m * .016; f.drawImage(mask, 0, 0); f.shadowColor = '#0000'; f.globalCompositeOperation = 'destination-out'; f.drawImage(mask, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-over'; }
  const r = rnd(s), corner = (fn) => { for (const [x, y, a] of [[pad, pad, 0], [cw - pad, pad, 1], [cw - pad, ch - pad, 2], [pad, ch - pad, 3]]) { g.save(); g.translate(x, y); g.rotate(a * Math.PI / 2); if (rad) g.translate(rad * .29, rad * .29); fn(); g.restore(); } };
  if (K === 'Taped') corner(() => { g.rotate(-Math.PI / 4 + (r() - .5) * R * .7); const l = pad * (.75 + o.width / 200), z = l * .3, Z = (d, sg) => { for (let i = 0; i <= 8; i++) { const v = d > 0 ? i : 8 - i; g.lineTo(sg * l + (i % 2 ? -1 : 1) * z * .14, -z + v / 8 * 2 * z); } }; g.translate(0, l * .12); g.shadowColor = '#0004'; g.shadowBlur = m * .008; g.fillStyle = '#e9dcaec8'; g.beginPath(); Z(1, 1); Z(-1, -1); g.closePath(); g.fill(); });
  if (K === 'Photo corners') corner(() => { const l = m * (.1 + o.width / 100 * .21), a = -m * .012; g.shadowColor = '#0006'; g.shadowBlur = m * .01; g.fillStyle = '#2b2620'; g.beginPath(); g.moveTo(a, a); g.lineTo(l, a); g.lineTo(a, l); g.fill(); });
  return { mask, over, pad, w, h, get maskUrl() { return this.mu ||= mask.toDataURL(); }, get overUrl() { return this.ou ||= over.toDataURL(); } };
}
