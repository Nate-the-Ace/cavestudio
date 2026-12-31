// Small differences between cavers in the same pose. Limbs turn at their joints and keep their length; elbows and knees bend one way only; what rests on the floor stays on it.
const dice = (n) => { let a = Math.imul(n + 1, 0x9e3779b1) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), rad = Math.PI / 180;
/** carries p along with a bone that moves from a–b to A–B */
const ride = (p, a, b, A, B) => { const x = b[0] - a[0], y = b[1] - a[1], X = B[0] - A[0], Y = B[1] - A[1], d = x * x + y * y, c = (x * X + y * Y) / d, s = (x * Y - y * X) / d, u = p[0] - a[0], v = p[1] - a[1]; return [A[0] + u * c - v * s, A[1] + u * s + v * c, p[2]]; };
/** a limb with its root, joint (point j) and end (point e) put in new places; anything past the end goes with it */
const place = (l, j, e, A, J, E) => l.map((p, i) => i <= j ? ride(p, l[0], l[j], A, J) : i <= e ? ride(p, l[j], l[e], J, E) : [p[0] + E[0] - l[e][0], p[1] + E[1] - l[e][1], p[2]]);
/** the joint between a root and an end that must be reached; side 1 bends forward (knees), -1 back (elbows) */
const joint = (A, E, p, q, side) => { const D = gap(A, E), d = Math.max(Math.abs(p - q) + .01, Math.min(D, p + q - .005)), x = (E[0] - A[0]) / D, y = (E[1] - A[1]) / D, a = (p * p - q * q + d * d) / (2 * d), h = Math.sqrt(Math.max(0, p * p - a * a)) * side; return [A[0] + x * a - y * h, A[1] + y * a + x * h]; };
const reach = (l, j, e, A, E, side) => place(l, j, e, A, joint(A, E, gap(l[0], l[j]), gap(l[j], l[e]), side), E);
/** an arm by angle: the upper arm from level, and how far the elbow is bent */
const arm = (l, A, up, bend) => { const e = l.length - 1, p = gap(l[0], l[2]), q = gap(l[2], l[e]), J = [A[0] + Math.cos(up) * p, A[1] + Math.sin(up) * p], t = up + Math.max(.05, bend); return place(l, 2, e, A, J, [J[0] + Math.cos(t) * q, J[1] + Math.sin(t) * q]); };

export { arm, reach, gap, dice };

// feet: far and near ankle. arms: upper arm and elbow bend in degrees; -90 hangs straight down, 0 points ahead
const WAYS = {
  stand: { hip: 4, feet: [[.24, -.58], [.1, -.3], [-.7, .5], [.8, -.85], [.7, -.2]], far: [[-51, 108], [-34, 30], [8, 34], [-110, 18], [-66, 118]], near: [[-98, 69], [-96, 13], [-124, 92], [-104, 122], [-72, 40]], lean: [-.07, .1] },
  stoop: { hip: 3, feet: [[.02, -1.17], [-.25, -.8], [.28, -1.3], [-1.02, -.1], [-.1, -1.45]], far: [[-60, 61], [-86, 20], [-32, 42], [-70, 30]], near: [[-91, 45], [-102, 12], [-116, 80], [-76, 40]], lean: [0, .1] },
};
/** one caver's own version of a pose. Never taller than the pose it starts from. */
export function vary(P, name, seed) {
  const r = dice(seed), pick = (a) => a[Math.floor(r() * a.length)], span = (a, b) => a + (b - a) * r(), V = { ...P };
  const W = WAYS[name];
  if (W) {
    const [far, near] = pick(W.feet), feet = [far + span(-.09, .09), near + span(-.09, .09)], legs = [P.far[0], P.near[0]], high = legs[0][4][1], lean = span(...W.lean);
    const long = (l) => (gap(l[0], l[2]) + gap(l[2], l[4])) * .995, drop = Math.max(0, ...legs.map((l, i) => l[0][1] - high - Math.sqrt(long(l) ** 2 - (feet[i] - l[0][0]) ** 2))) + span(0, .07);
    const at = V.at = ([x, y, ...z]) => { const w = Math.max(0, Math.min(1, (y - W.hip + .3) / .8)), c = Math.cos(lean * w), s = Math.sin(lean * w), o = legs[0][0][0], v = y - W.hip; return [o + (x - o) * c + v * s, W.hip + v * c - (x - o) * s - drop, ...z]; };
    const leg = (i) => reach(legs[i], 2, 4, [legs[i][0][0], legs[i][0][1] - drop], [feet[i], high], 1), limb = (l, way) => arm(l, at(l[0]), (way[0] + span(-7, 7)) * rad - lean, (way[1] + span(-9, 9)) * rad);
    V.far = [leg(0), limb(P.far[1], pick(W.far))]; V.near = [leg(1), limb(P.near[1], pick(W.near))]; V.boots = feet.map((x) => [x, 0, 0]); if (P.pack) V.pack = P.pack.map(at);
    const [x, y] = at(P.head); V.head = [x, y, P.head[2] - lean + span(-.12, .08), P.head[3]];
  } else if (name === 'crawl') { // each knee and hand somewhere along its own step
    const step = ([thigh, shin, a], knee, hand) => [thigh.map((p, i) => [p[0] + knee * i / 2, p[1], p[2]]), shin.map((p) => [p[0] + knee, p[1], p[2]]), reach(a, 2, 4, a[0], [a[4][0] + hand, a[4][1]], -1)];
    V.far = step(P.far, span(-.55, .25), span(-.75, .12)); V.near = step(P.near, span(-.5, .55), span(-.5, .65)); V.head = [P.head[0], P.head[1], P.head[2] + span(-.15, .12), P.head[3]];
  } else if (name === 'belly') {
    const slide = (l, d, rise = 1) => l.map((p, i) => { const t = i / (l.length - 1), flat = l[0][1] + (l.at(-1)[1] - l[0][1]) * t; return [p[0] + d * t, Math.max(p[2] * .8, flat + (p[1] - flat) * rise), p[2]]; });
    const [leg, ahead] = P.far; V.far = [slide(leg, span(-.45, .5), span(.1, 1.35)), reach(ahead, 2, 4, ahead[0], [ahead[4][0] + span(-.4, .06), ahead[4][1]], 1)]; V.near = [slide(P.near[0], span(-.15, .6), span(.5, 1.6)), slide(P.near[1], span(-.3, .5))]; V.head = [P.head[0], P.head[1], P.head[2] + span(-.08, .1), P.head[3]];
  }
  return V;
}
