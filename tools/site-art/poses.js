// How the website's cavers hold themselves, drawn by the app's own figure.js. Nothing here needs the app to be open.
const text = async (u) => (await fetch(u, { cache: 'no-store' })).text(), mod = (s) => import(URL.createObjectURL(new Blob([s], { type: 'text/javascript' })));
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw Error('figure.js has changed: ' + a); return s.replace(a, b); };
const F = await (async () => {
  let s = await text('/app/ui/figure.js'); const st = await text('/app/ui/stance.js');
  s = swap(s, "import { vary } from './stance.js';", st.replace('export { arm, reach, gap, dice };', '').replace(/const gap = /, 'const gapOf = ').replaceAll('gap(', 'gapOf(').replace(/const rgb/g, 'const rgb')); s = swap(s, 'P=stance(P0,seed),at=', 'P=globalThis.POSED||stance(P0,seed),at=');
  return mod(s + '\nexport { arm, reach, gapOf, rad };\nexport const snap = (room, ink, kind, P, part) => { globalThis.POSED = P; L = { ink, out: "" }; person(0, 0, room, 9, 40, kind, part, 0); return drawn; };');
})();
export const { POSE, arm, reach, gapOf, rad, vary, snap } = F, TAU = Math.PI * 2, ROOM = { Stand: 9, Stoop: 5, 'Hands and knees': 3.6, Belly: 1.6 }, NAME = { Stand: 'stand', Stoop: 'stoop', 'Hands and knees': 'crawl', Belly: 'belly' };
const turn = (l, up, bend) => { const e = l.length - 1, a = Math.atan2(l[2][1] - l[0][1], l[2][0] - l[0][0]), b = Math.atan2(l[e][1] - l[2][1], l[e][0] - l[2][0]); return arm(l, l[0], a + up * rad, Math.atan2(Math.sin(b - a), Math.cos(b - a)) + bend * rad); };
/** a caver in place, t 0 to 1 around: arms ease about, crawlers shuffle */
export const idle = (pose, seed, t) => {
  const n = NAME[pose], V = { ...vary(POSE[n], n, seed) }, c = Math.cos(t * TAU), s = Math.sin(t * TAU), up = (1 - c) / 2, k = 1 + (seed % 5) * .15;
  if (n === 'stand' || n === 'stoop') { V.far = [V.far[0], turn(V.far[1], 9 * k * up, 24 * up)]; V.near = [V.near[0], turn(V.near[1], -8 * k * up, 16 * up)]; const at = V.at || ((q) => q); V.at = (q) => { const r = at(q); return [r[0], r[1] + .05 * up * Math.max(0, Math.min(1, (q[1] - 4) / 2)), ...r.slice(2)]; }; }
  else { const go = ([thigh, shin, a, ...r], d, lift) => a ? [thigh.map((p, i) => [p[0] + d * i / 2, p[1], p[2]]), shin.map((p) => [p[0] + d, p[1], p[2]]), reach(a, 2, 4, a[0], [a[4][0] - d * .8, a[4][1] + lift], -1), ...r] : [thigh, shin]; if (n === 'crawl') { V.far = go(V.far, .16 * c, Math.max(0, -s) * .22); V.near = go(V.near, -.16 * c, Math.max(0, s) * .22); } }
  return V;
};
export const REACH = 1.35, DOWN = .6;
/** a caver walking, t 0 to 1 through two steps, how much of a full stride 0 to 1 */
export const walk = (t, much) => {
  const P = POSE.stand, V = { ...P }, legs = [P.far[0], P.near[0]], rest = [.2, -.3], A = REACH * much, high = legs[0][4][1];
  const foot = (i) => { const u = (t + i * .5) % 1, v = (u - DOWN) / (1 - DOWN), x = u < DOWN ? A - 2 * A * u / DOWN : -A + 2 * A * (v * v * (3 - 2 * v)); return [x + rest[i] * (1 - much), u < DOWN ? 0 : Math.sin(v * Math.PI) * .5 * much]; }, feet = [foot(0), foot(1)];
  // the hips ride at one height, low enough for the longest reach, and dip a little as each foot lands
  const long = (l) => (gapOf(l[0], l[2]) + gapOf(l[2], l[4])) * .992, need = Math.max(...legs.map((l) => l[0][1] - high - Math.sqrt(long(l) ** 2 - (A + .1 + Math.abs(l[0][0])) ** 2))), drop = Math.max(.03, need) + .05 * much * (1 + Math.cos(t * TAU * 2 - .5)) / 2;
  const at = V.at = ([x, y, ...z]) => [x + .045 * much * Math.max(0, y - 4), y - drop, ...z], leg = (i) => reach(legs[i], 2, 4, [legs[i][0][0], legs[i][0][1] - drop], [feet[i][0], high + feet[i][1]], 1), sw = Math.cos(t * TAU) * much;
  V.far = [leg(0), arm(P.far[1], at(P.far[1][0]), (-84 - 24 * sw) * rad, (34 - 12 * sw) * rad)]; V.near = [leg(1), arm(P.near[1], at(P.near[1][0]), (-92 + 24 * sw) * rad, (34 + 12 * sw) * rad)];
  V.boots = feet.map(([x, y]) => [x, y, 0]); V.pack = P.pack.map(at); const [x, y] = at(P.head); V.head = [x, y, P.head[2], P.head[3]]; return V;
};
/** standing with the near hand lifted, v 0 to 1, to that angle */
export const lift1 = (v, up, bend) => { const V = walk(0, 0), l = V.near[1], mix = (a, b) => a + (b - a) * v; V.near = [V.near[0], arm(l, l[0], mix(-68, up) * rad, mix(46, bend) * rad)]; return V; };
export const palm = (V) => V.near[1]?.at(-1) || [0, 0], RAISE = [-4, 9], INK = [58, 44, 40], N = 24;
/** the angle that puts a smaller caver's hand at the height of the heavy one's */
export const level = (() => { const want = palm(lift1(1, ...RAISE))[1]; let a = -30, b = 60; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (palm(lift1(1, m, RAISE[1]))[1] * .917 < want) a = m; else b = m; } return a; })();
/** seated on a block SEAT high, drawing in a book on the knee */
export const SEAT = 2.15, sketch = (t) => {
  const P = POSE.stand, down = 3.75 - SEAT, at = ([x, y, ...z]) => { const v = Math.max(0, y - 4), a = -.17; return [x + v * .17, 4 + v * Math.cos(a) + Math.min(0, y - 4) - down, ...z]; }, V = { ...P, at, pack: null }, high = P.far[0][4][1], hip = (l) => [l[0][0], l[0][1] - down + .1];
  V.far = [reach(P.far[0], 2, 4, hip(P.far[0]), [1.95, high], 1), reach(P.far[1], 2, P.far[1].length - 1, at(P.far[1][0]), [2.0, SEAT + 1.42], -1)];
  const w = Math.sin(t * TAU * 3) * .13 + Math.sin(t * TAU) * .16, l = P.near[1]; V.near = [reach(P.near[0], 2, 4, hip(P.near[0]), [1.45, high], 1), reach(l, 2, l.length - 1, at(l[0]), [1.42 + w, SEAT + 1.3 + w * .45 + .05 * Math.abs(Math.sin(t * TAU * 6))], -1)];
  V.boots = [[1.95, 0, 0], [1.45, 0, 0]]; const [x, y] = at(P.head); V.head = [x + .05, y, -.2, P.head[3]]; return V;
};
export const book = (C, V) => { const c = C.getContext('2d'), p = C.width / 12; c.save(); c.setTransform(p, 0, 0, -p, 6 * p, 8.6 * p); c.lineCap = c.lineJoin = 'round'; const a = [1.02, SEAT + .98], b = [2.2, SEAT + 1.5]; for (const [w, k] of [[.3, `rgb(${INK})`], [.15, '#fbf7ec']]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); } const [x, y] = palm(V); c.lineWidth = .09; c.strokeStyle = '#b5541d'; c.beginPath(); c.moveTo(x + .02, y - .12); c.lineTo(x - .1, y + .42); c.stroke(); c.restore(); };
/** the breakdown symbol's three blocks, each set down on the floor, the flat one under the sketcher. In figure units, y up. */
export const rocks = async () => {
  const Y = await import('/app/ui/symbols.js'), g = Y.symbolBody('sym-breakdown-c', true, '#000', null, .05, 1, 1, 7, .5), v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.append(g); document.body.append(v);
  const P = [...g.querySelectorAll('path')].map((e) => { const n = e.getTotalLength(), b = e.getBBox(); return { b, q: Array.from({ length: 60 }, (_, i) => { const a = e.getPointAtLength(n * i / 60); return [a.x, a.y]; }) }; }).sort((a, b) => b.b.width * b.b.height - a.b.width * a.b.height); v.remove();
  const k = SEAT / P[0].b.height, to = [-.15, -2.1, -3.35]; return P.slice(0, 3).map(({ b, q }, i) => q.map(([x, y]) => [+((x - b.x - b.width / 2) * k * (i ? .8 : 1) + to[i]).toFixed(2), +((b.y + b.height - y) * k * (i ? .8 : 1)).toFixed(2)]));
};

const sitting = (near, far) => { const V = sketch(0), P = POSE.stand; V.near = [V.near[0], reach(P.near[1], 2, P.near[1].length - 1, V.at(P.near[1][0]), near, -1)]; V.far = [V.far[0], reach(P.far[1], 2, P.far[1].length - 1, V.at(P.far[1][0]), far, -1)]; V.head = [...V.head.slice(0, 2), .05, V.head[3]]; return V; };
const hands = (V, near, far) => { const n = V.near[1], f = V.far[1]; V.near = [V.near[0], reach(n, 2, n.length - 1, n[0], near, -1)]; V.far = [V.far[0], reach(f, 2, f.length - 1, f[0], far, -1)]; return V; };
const pen = (C, f) => { const c = C.getContext('2d'), p = C.width / 12; c.save(); c.setTransform(p, 0, 0, -p, 6 * p, 8.6 * p); c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = `rgb(${INK})`; f(c); c.restore(); };
/** set poses: the stance, what is held, how the head sits. side: drawn on the sheet around the caver, in figure units, y up */
export const SET = {
  Walking: { P: () => walk(.06, 1), tilt: .05 },
  Laser: { P: () => lift1(1, ...RAISE), tilt: 0, held: (C, V) => pen(C, (c) => { const [x, y] = palm(V); c.beginPath(); c.roundRect(x - .35, y - .18, 1.15, .52, .12); c.fill(); c.fillStyle = '#f2c14e'; c.fillRect(x - .1, y + .04, .5, .2); }) },
  Station: { P: () => lift1(1, level, RAISE[1]), tilt: .05 },
  Sketching: { P: () => sketch(0), tilt: -.5, held: book, seat: 1, beam: 7 },
  Resting: { P: () => sitting([1.75, SEAT + 1.15], [1.25, SEAT + 1.2]), tilt: .12, seat: 1, held: (C, V) => pen(C, (c) => { const [x, y] = palm(V); c.fillRect(x - .12, y - .05, .34, .62); c.fillStyle = '#7fa3b5'; c.fillRect(x - .05, y + .05, .2, .34); }) },
  Photographer: { P: () => hands(walk(0, 0), [1.05, 7.0], [1.2, 6.9]), tilt: .02, held: (C, V) => pen(C, (c) => { const [x, y] = palm(V); c.beginPath(); c.roundRect(x - .1, y - .05, .62, .6, .1); c.fill(); c.fillRect(x + .4, y + .08, .42, .34); }) },
  Pointing: { P: () => lift1(1, 38, 8), tilt: .5 },
  'On rope': { P: () => { const V = walk(0, 0), P = POSE.stand; V.far = [reach(P.far[0], 2, 4, [P.far[0][0][0], P.far[0][0][1]], [1.55, 1.7], 1), V.far[1]]; V.near = [reach(P.near[0], 2, 4, [P.near[0][0][0], P.near[0][0][1]], [1.15, 1.15], 1), V.near[1]]; V.boots = [[1.55, 1.15, 0], [1.15, .6, 0]]; return hands(V, [.86, 7.5], [.86, 4.2]); }, tilt: .35, rope: 1 },
};

const CHEST = [.55, 5];
/** any stance from a few numbers, so one can turn into another: back is the lean, down how far the hips sink, x how far they stand ahead; feet far and near, hands near and far */
const body = ({ back, down, x, feet, near, far, look = 0, chest }) => {
  const P = POSE.stand, C = Math.cos(back), Z = Math.sin(back), at = ([a, y, ...z]) => { const v = y - 4; return [x + a * C - v * Z, 4 - down + a * Z + v * C, ...z]; }, high = P.far[0][4][1], arm1 = (l, to) => reach(l, 2, l.length - 1, at(l[0]), to, -1), leg = (l, f) => reach(l, 2, 4, at(l[0]), [f[0], f[1] + high], 1), [hx, hy] = at(P.head);
  return { ...P, at, far: [leg(P.far[0], feet[0]), arm1(P.far[1], far)], near: [leg(P.near[0], feet[1]), arm1(P.near[1], near)], boots: feet.map(([a, b]) => [a, b, 0]), pack: P.pack.map(at), head: [hx, hy, look, P.head[3]], tie: chest ? [...at(CHEST), feet[0][0] + .3, (feet[0][1] + feet[1][1]) / 2 + .22] : at([.62, 4.2]) };
};
const blend = (a, b, v) => typeof a === 'number' ? a + (b - a) * v : Array.isArray(a) ? a.map((q, i) => blend(q, b[i], v)) : Object.fromEntries(Object.keys(a).map((k) => [k, blend(a[k], b[k], v)])), soft = (v) => v * v * (3 - 2 * v), tie = (back) => [.62 * Math.cos(back) - .2 * Math.sin(back), 4 + .62 * Math.sin(back) + .2 * Math.cos(back)];
const S0 = lift1(0, ...RAISE), STANDS = { back: 0, down: .06, x: 0, feet: [[.2, 0], [-.3, 0]], near: palm(S0).slice(0, 2), far: S0.far[1].at(-1).slice(0, 2) }, AHEAD = 1.7, FRONT = { ...STANDS, x: AHEAD, feet: [[1.95, 0], [1.45, 0]], near: [STANDS.near[0] + AHEAD, STANDS.near[1]], far: [STANDS.far[0] + AHEAD, STANDS.far[1]] };
const HANGS = { back: .3, down: 0, x: 0, feet: [[2, 1.65], [1.6, 1.15]], near: [-.4, 3.3], far: [tie(.3)[0], 6.1] }, HOLDS = { back: .1, down: 0, x: 0, feet: [[1.85, 1.5], [1.4, 1.0]], near: [1.8, 6.05], far: [1.3, 4.5] }, SITS = { back: -.13, down: 3.85 - SEAT, x: 0, feet: [[1.95, 0], [1.45, 0]], near: [1.75, SEAT + 1.15], far: [1.25, SEAT + 1.2] };
/** tied off on the descender, both hands free */
const LOCKED = { ...HANGS, back: .22, feet: [[1.95, 1.6], [1.5, 1.1]], near: [1.05, 4.45], far: [1.35, 4.55] }, UPRIGHT = { ...STANDS, near: [-.2, 3.45], far: [tie(0)[0], 5.7] }, WORKS = { ...STANDS, back: -.05, near: [.95, 4.15], far: [1.05, 4.5] };
/** v 0 to 1, tying off to go hands free: the lower hand brings its rope up in front, round over the top of the descender and round again, and lets go; the upper hand leaves the rope only then */
export const lock = (v) => {
  const go = (a, b, u) => blend(a, b, soft(Math.max(0, Math.min(1, u)))), B = go(HANGS, LOCKED, (v - .1) / .8), [x, y] = tie(B.back), ring = (u) => { const a = (-60 + 450 * u) * rad; return [x + .1 + .5 * Math.cos(a), y + .5 + .62 * Math.sin(a)]; };
  B.near = v < .2 ? go(HANGS.near, ring(0), v / .2) : v < .8 ? ring((v - .2) / .6) : go(ring(1), LOCKED.near, (v - .8) / .2); B.far = go(HANGS.far, LOCKED.far, (v - .78) / .22); return body(B); };
/** v 0 to 1, on the floor: both hands take the rope off the descender, then drop */
export const unclip = (v) => { const B = v < .28 ? blend(UPRIGHT, WORKS, soft(v / .28)) : v < .72 ? { ...WORKS } : blend(WORKS, STANDS, soft((v - .72) / .28)), w = v > .28 && v < .72 ? Math.sin((v - .28) / .44 * TAU * 2) : 0; return body({ ...B, near: [B.near[0] + .1 * w, B.near[1] + .14 * w], far: [B.far[0] - .08 * w, B.far[1]] }); };
/** down a rope: the upper hand slides, the lower one lets rope through, the legs swing a little */
export const hang = (t) => { const s = Math.sin(t * TAU), c = Math.cos(t * TAU); return body({ ...HANGS, back: .3 + .035 * s, feet: [[2 + .12 * s, 1.65 + .08 * c], [1.6 + .16 * c, 1.15 + .06 * s]], near: [-.4 + .06 * c, 3.3 + .12 * s], far: [tie(.3 + .035 * s)[0], 6.05 + .22 * c] }); };
/** v 0 to 1: from hanging to standing; from hanging to holding a station; from standing before the rock to sitting on it */
export const land = (v) => body(blend(HANGS, UPRIGHT, soft(v))), hold = (v) => body(blend(LOCKED, HOLDS, soft(v))), sit = (v) => { const V = blend(FRONT, SITS, soft(v)); V.back -= .3 * Math.sin(v * Math.PI); return body(V); };
/** seated: a drink now and then, or a sketch */
export const rest = (t) => { const v = soft(Math.max(0, Math.min(1, 1.6 - Math.abs(t - .5) * 5))), up = body(SITS).head; return body({ ...SITS, near: blend(SITS.near, [up[0] + .55, up[1] - .55], v), look: 0 }); };
export const draws = (t) => { const w = Math.sin(t * TAU * 3) * .13 + Math.sin(t * TAU) * .16; return body({ ...SITS, back: -.17, near: [1.42 + w, SEAT + 1.3 + w * .45 + .05 * Math.abs(Math.sin(t * TAU * 6))], far: [2, SEAT + 1.42] }); };
export const cup = SET.Resting.held;

/** Frogging up a rope: held by the ascender on the chest, with another in the hands above it and both feet in its loop. How far one stroke goes, in figure units. */
export const STROKE = 2.4;
const chestX = (back) => CHEST[0] * Math.cos(back) - (CHEST[1] - 4) * Math.sin(back), TALL = { chest: 1, back: .1, down: .02, x: 0, feet: [[.5, 0], [.12, 0]], near: [chestX(.1), 5.55], far: [chestX(.1), 5.85] }, TUCKED = { ...TALL, back: .36, feet: [[1.6, STROKE], [1.25, STROKE]], near: [chestX(.36), 5.55 + STROKE], far: [chestX(.36), 5.85 + STROKE] };
/** t 0 to 1, one stroke: sit back in the harness while the knees and the upper ascender come up, then stand up in the loop. The site moves the body up by STROKE over the second half, so the feet stay where they are */
export const frog = (t) => { const v = t < .5 ? soft(t * 2) : 1 - soft(t * 2 - 1), B = blend(TALL, TUCKED, v), x = chestX(B.back); return body({ ...B, near: [x, B.near[1]], far: [x, B.far[1]] }); };
/** v 0 to 1, on the floor: both ascenders go on the rope, the chest one first */
export const clip = (v) => { const S = { ...STANDS, chest: 1 }, W = { ...S, near: [.75, 4.75], far: [.85, 5.1] }, B = v < .25 ? blend(S, W, soft(v / .25)) : v < .6 ? W : blend(W, TALL, soft((v - .6) / .4)), w = v > .25 && v < .6 ? Math.sin((v - .25) / .35 * TAU * 2) : 0; return body({ ...B, near: [B.near[0] + .1 * w, B.near[1] + .14 * w], far: [B.far[0] - .08 * w, B.far[1]] }); };
/** v 0 to 1: the camera comes up to the eye */
export const aim = (v) => body(blend(STANDS, { ...STANDS, back: -.03, near: [1.05, 7], far: [1.2, 6.9] }, soft(v)));
