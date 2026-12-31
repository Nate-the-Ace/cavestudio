// Trees whose whole build changes with the seed, for the tree shapes page. Feet at 0,0; the top is always at -h, so the height in feet stays true.
const NS = 'http://www.w3.org/2000/svg', f = (v) => +v.toFixed(4);
const S = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
/** neighboring seeds give unrelated numbers */
const rnd = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** k: how far from the usual tree, 0 to 1 */
export function tree(kind, h, seed, ink, dark, k) {
  const r = rnd(seed), g = S('g', { stroke: ink, 'stroke-width': Math.max(.006, h * .012), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), C = dark ? ['#5d6b45', '#46552f', '#6b7450', '#6b5442'] : ['#6f8a5c', '#7f9458', '#62806a', '#8a6f55'];
  const near = (mid, lo, hi) => { const u = r() * 2 - 1; return mid + (u < 0 ? (mid - lo) : (hi - mid)) * u * k; }, count = (...a) => Math.round(near(...a)), put = (d, a) => g.append(S('path', { d, ...a }));
  const P = (x, y) => `${f(x * h)} ${f(-y * h)}`; // shares of the height, y up
  if (kind === 'Pine') {
    const n = count(8, 6, 12), wide = near(.21, .13, .34), foot = near(.13, .05, .36), full = near(1, .65, 1.35), droop = near(.0, -.03, .06), lean = near(0, -.09, .09), rough = .15 + .3 * k, bare = r() < .55 * k ? (r() < .5 ? -1 : 1) : 0, gap = foot + (1 - foot) * r() * .6;
    const cx = (y) => lean * y * y, side = (s) => { const a = []; for (let i = 0; i < n; i++) { const y = foot + (1 - foot) * .94 * i / n, step = (1 - foot) / n; let w = wide * Math.pow(1 - i / n, full) * (1 - rough + r() * rough * 2); if (bare === s && Math.abs(y - gap) < .16) w *= .35; w = Math.max(w, .018); a.push([cx(y) + s * w, y - droop * (1 - i / n)], [cx(y + step * .6) + s * w * .42, y + step * .6]); } return a; };
    const R = side(1), L = side(-1); put(`M${P(0, 0)}Q${P(0, foot * .6)} ${P(cx(foot + .12), foot + .12)}`, { fill: 'none', 'stroke-width': h * near(.045, .03, .065) });
    put(`M${P(cx(foot), foot + .015)}L${[...R, [cx(1), 1], ...L.toReversed()].map((p) => P(...p)).join('L')}Z`, { fill: C[0] });
    let t = ''; for (let i = 0; i < n * 3; i++) { const j = (1 + i % (n - 1)) * 2, s = Math.floor(i / n) % 2 ? -1 : 1, q = (s > 0 ? R : L)[j], y = q[1] + (1 - foot) / n * (.2 + r() * .3), c = cx(y), w = Math.abs(q[0] - c) * .42, l = Math.min(.03, w * .45); if (w > .018) t += `M${P(c + s * w * (.05 + r() * .55), y)}l${f(s * h * l)} ${f(h * l * .6)}`; } put(t, { fill: 'none' }); return g;
  }
  const oak = kind === 'Oak', n = oak ? count(6, 3, 10) : count(4, 2, 8), half = oak ? near(.42, .24, .62) : near(.32, .17, .52), low = oak ? near(.34, .16, .48) : near(.16, .07, .28), lean = near(0, -.2, .2) * (oak ? 1 : 1.3), sag = near(0, -.09, .09), flat = near(1, .65, 1.25);
  const mid = (1 + low) / 2, tall = (1 - low) / 2, B = [], turn = r() * 6.283;
  for (let i = 0; i < n; i++) { const a = turn + i * 6.283 / n + (r() - .5) * .9 * k, out = .44 + r() * .16, z = near(.56, .44, .7) * Math.min(1, 2.35 / Math.sqrt(n)); B.push([lean + Math.cos(a) * half * out, mid + Math.sin(a) * tall * out + Math.cos(a) * sag, half * z, tall * z * flat]); }
  B.sort((a, b) => b[1] - a[1]); B.push([lean + near(0, -.1, .1), mid - tall * .1, half * near(.62, .54, .74), tall * near(.62, .54, .74)]);
  const top = Math.max(...B.map((b) => b[1] + b[3])) * 1.0, base = Math.min(...B.map((b) => b[1] - b[3])), lift = (y) => low + (y - base) * (1 - low) / (top - base); for (const b of B) { const y = b[1]; b[1] = (lift(y + b[3]) + lift(y - b[3])) / 2; b[3] *= (1 - low) / (top - base); }
  // trunk, forked now and then, with limbs that show under the crown
  const stems = oak ? (r() < .35 * k ? 2 : 1) : count(2, 1, 4), thick = oak ? near(.05, .03, .08) : .024, reach = low + (1 - low) * .35, bend = near(0, -.07, .07);
  for (let i = 0; i < stems; i++) { const s = stems > 1 ? (i / (stems - 1) - .5) * 2 : 0, x = lean * .8 + s * half * .45, w = thick / (stems > 1 ? 1.35 : 1), b = s * thick * .5, c = x * .35 + bend; put(`M${P(b - w, 0)}Q${P(c - w * .4, reach * .45)} ${P(x - w * .55, reach)}L${P(x + w * .55, reach)}Q${P(c + w * .5, reach * .45)} ${P(b + w, 0)}Z`, { fill: C[3] }); }
  const blob = ([x, y, w, z]) => { let d = ''; const m = Math.max(8, Math.round((w + z) * 26)), a0 = r() * 6.283, q = []; for (let i = 0; i < m; i++) { const a = a0 + (i + (r() - .5) * .4) / m * 6.283; q.push([(x + Math.cos(a) * w * .94) * h, -(y + Math.sin(a) * z * .94) * h]); } for (let i = 0; i <= m; i++) { const p = q[i % m], o = q[(i + m - 1) % m], c = Math.hypot(p[0] - o[0], p[1] - o[1]) * .56; d += i ? `A${f(c)} ${f(c)} 0 0 0 ${f(p[0])} ${f(p[1])}` : `M${f(p[0])} ${f(p[1])}`; } put(d + 'Z', { fill: C[oak ? 1 : 2] }); };
  // leaf marks spread over each clump, a turn of 2.4 apart so they never bunch up; the next clump covers its share
  for (const b of B) { blob(b); let t = ''; const m = Math.round(4 + b[2] * b[3] * 170), a0 = r() * 6.283; for (let i = 0; i < m; i++) { const a = a0 + i * 2.4 + (r() - .5) * .5, q = .8 * Math.sqrt((i + .2 + r() * .6) / m); t += `M${P(b[0] + Math.cos(a) * b[2] * q - .015, b[1] + Math.sin(a) * b[3] * q)}q${f(h * .016)} ${f(h * .02)} ${f(h * .032)} 0`; } put(t, { fill: 'none' }); }
  return g;
}
