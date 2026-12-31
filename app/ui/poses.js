// Set poses: cavers at work, and small scenes made of them. Measured as in figure.js: y up from the feet, 8 units = 6 ft. Nothing here moves.
import { POSE } from './figure.js';
import { arm, reach, gap as long, dice } from './stance.js';
const rad = Math.PI / 180, P0 = POSE.stand, SEAT = 2.15, still = () => 0;
/** one caver's own small differences: v(x) is somewhere from -x to x, and 0 without a seed */
const ways = (seed, of = 0) => { if (seed == null) return still; const r = dice(seed * 7 + of); return (x) => (r() * 2 - 1) * x; };
/** how high a seated caver sits: as high as the caver's own rock */
const seatOf = (seed) => SEAT + ways(seed, 1)(.24);
/** ways to stand: far and near foot, the first one on the tiles */
const FEET = [[.42, -.5], [.24, -.62], [-.6, .5], [.85, -.8], [.75, -.2], [-.35, .62], [.2, -.95]];
/** standing, legs a step apart; much 0 to 1 of a full stride */
const stand = (much = 0, v = still) => {
  const V = { ...P0 }, legs = [P0.far[0], P0.near[0]], high = legs[0][4][1], A = 1.35 * much * (1 + v(.16)), own = v === still ? FEET[0] : FEET[Math.floor((v(1) * .5 + .5) * FEET.length)], feet = [A + (own[0] + v(.09)) * (1 - much), -A + (own[1] + v(.09)) * (1 - much)], up = much ? .12 : 0, lean = .045 * much + v(.022);
  const drop = Math.max(.01, ...legs.map((l, i) => l[0][1] - high - Math.sqrt(((long(l[0], l[2]) + long(l[2], l[4])) * .997) ** 2 - (feet[i] - l[0][0]) ** 2))) + .012 + v(.012), at = V.at = ([x, y, ...z]) => [x + lean * Math.max(0, y - 4), y - drop, ...z];
  const leg = (i) => reach(legs[i], 2, 4, [legs[i][0][0], legs[i][0][1] - drop], [feet[i], high + (i ? up : 0)], 1);
  V.far = [leg(0), arm(P0.far[1], at(P0.far[1][0]), (-104 + v(18)) * rad, (32 + v(26)) * rad)]; V.near = [leg(1), arm(P0.near[1], at(P0.near[1][0]), (-70 + v(16)) * rad, (48 + v(24)) * rad)]; V.boots = [[feet[0], 0, 0], [feet[1], up, 0]]; V.pack = P0.pack.map(at); const [x, y] = at(P0.head); V.head = [x, y, P0.head[2] + v(.09), P0.head[3]]; return V;
};
const last = (l) => l.length - 1, hand = (l, to) => reach(l, 2, last(l), l[0], to, -1);
const lift = (up, bend = 9, v = still) => { const V = stand(0, v), l = V.near[1]; V.near = [V.near[0], arm(l, l[0], up * rad, bend * rad)]; return V; };
const hands = (V, near, far) => { V.near = [V.near[0], hand(V.near[1], near)]; V.far = [V.far[0], hand(V.far[1], far)]; return V; };
/** seated; the hands are counted from the seat */
const sit = (seat, near, far, v = still) => {
  const down = 3.75 - seat, lean = .17 + v(.07), at = ([x, y, ...z]) => { const h = Math.max(0, y - 4); return [x + h * lean, 4 + h * Math.cos(lean) + Math.min(0, y - 4) - down, ...z]; }, high = P0.far[0][4][1], leg = (l, x) => reach(l, 2, 4, [l[0][0], l[0][1] - down + .1], [x, high], 1), put = (l, to) => reach(l, 2, last(l), at(l[0]), [to[0], seat + to[1]], -1);
  const [x, y] = at(P0.head), feet = [2.05 + v(.4), 1.45 + v(.22)]; return { ...P0, at, seat, pack: null, far: [leg(P0.far[0], feet[0]), put(P0.far[1], far)], near: [leg(P0.near[0], feet[1]), put(P0.near[1], near)], boots: feet.map((f) => [f, 0, 0]), head: [x + .05, y, v(.08), P0.head[3]] };
};
const palm = (V) => V.near[1].at(-1);
const pen = (C, ink, f) => { const c = C.getContext('2d'), p = C.width / 12; c.save(); c.setTransform(p, 0, 0, -p, 6 * p, 8.6 * p); c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = `rgb(${ink})`; f(c); c.restore(); };
const block = (c, ...a) => { c.beginPath(); c.roundRect(...a); c.fill(); };
/** a body leaning back by `back` radians about its hip. feet: far and near as [x, y, turn]; hands near and far. `tie` is the front of the harness, which hangs on the rope */
const body = ({ back = 0, feet, near, far, look = 0, down = 0 }) => {
  const C = Math.cos(back), Z = Math.sin(back), at = ([x, y, ...z]) => { const v = y - 4; return [x * C - v * Z, 4 - down + x * Z + v * C, ...z]; }, ankle = ([x, y, a = 0]) => [x - Math.sin(a) * .55, y + Math.cos(a) * .55], flat = feet.every((f) => !f[2]);
  const leg = (l, f) => reach(l, 2, 4, at(l[0]), ankle(f), 1), hold = (l, to) => reach(l, 2, last(l), at(l[0]), to, -1), [x, y] = at(P0.head);
  return { ...P0, at, far: [leg(P0.far[0], feet[0]), hold(P0.far[1], far)], near: [leg(P0.near[0], feet[1]), hold(P0.near[1], near)], boots: flat ? feet.map(([a, b]) => [a, b, 0]) : [], turned: flat ? [] : feet, pack: P0.pack.map(at), head: [x, y, look, P0.head[3]], tie: at([.62, 4.2]) }; };
const cord = (V, c) => { V.cord = c; return V; };
/** what a rope pose adds over the body: boots turned to a wall or a slope, the harness, the ascender with its foot loop, the drill */
const gear = (C, V, ink) => pen(C, ink, (c) => {
  for (const [x, y, a = 0] of V.turned || []) { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-.3, 0); c.lineTo(-.28, .74); c.lineTo(.24, .74); c.quadraticCurveTo(.3, .42, .62, .32); c.quadraticCurveTo(.9, .2, .88, 0); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = .12; c.stroke(); c.globalCompositeOperation = 'source-over'; c.fill(); c.beginPath(); c.moveTo(-.4, .13); c.lineTo(.95, .13); c.globalCompositeOperation = 'destination-out'; c.lineWidth = .045; c.stroke(); c.restore(); }
  const G = V.cord, box = ([x, y], w, h, k) => { c.fillStyle = k; block(c, x - w / 2, y - h / 2, w, h, .08); };
  if (G?.top) { if (!G.coil) { c.strokeStyle = '#c9a24a'; c.lineWidth = .1; c.beginPath(); c.moveTo(...V.at([-.55, 4.15])); c.lineTo(...V.at([.5, 4.15])); c.stroke(); box(V.tie, .34, .46, '#c9a24a'); } if (G.grip) { c.strokeStyle = '#40566a'; c.lineWidth = .1; c.beginPath(); c.moveTo(...G.grip); c.lineTo(G.loop[0] + .12, G.loop[1] + .1); c.stroke(); box(G.grip, .3, .62, '#c9a24a'); } }
  if (V.drill) { const [x, y] = V.drill; box([x + .45, y + .18], 1.1, .42, '#8a3a26'); box([x + .1, y - .2], .3, .6, '#8a3a26'); box([x + 1.3, y + .2], .75, .1, '#55504a'); } });
// make(v, seat, up): v gives the caver's own differences. rope: how it holds one: hanging, at a bolt, by hand, or from the floor. wall: how far ahead the rock is. flip: how far over the head is turned. tilt: how the head sits when first placed. beam: how far the lamp reaches then, ft
const SET = {
  Walking: { make: (v) => stand(1, v), tilt: .05 },
  Laser: { make: (v, seat, up) => lift(up, 9, v), tilt: 0, held: (C, V, ink, up) => pen(C, ink, (c) => { c.translate(...palm(V)); c.rotate((up + 4) * rad); block(c, -.35, -.18, 1.15, .52, .12); c.fillStyle = '#f2c14e'; c.fillRect(-.1, .04, .5, .2); }) },
  Station: { make: (v) => lift(12 + v(13), 14 + v(12), v), tilt: .05 },
  Sketching: { make: (v, seat) => { const x = v(.12), y = v(.14), V = sit(seat, [1.42 + x + v(.14), 1.3 + y + v(.06)], [2 + x, 1.42 + y], v); V.book = [x, seat + y]; return V; }, tilt: -.5, beam: 7, held: (C, V, ink) => pen(C, ink, (c) => { const [bx, by] = V.book; for (const [w, k] of [[.3, `rgb(${ink})`], [.15, '#fbf7ec']]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(1.02 + bx, by + .98); c.lineTo(2.2 + bx, by + 1.5); c.stroke(); } const [x, y] = palm(V); c.lineWidth = .09; c.strokeStyle = '#b5541d'; c.beginPath(); c.moveTo(x + .02, y - .12); c.lineTo(x - .1, y + .42); c.stroke(); }) },
  Resting: { make: (v, seat) => sit(seat, [1.65 + v(.25), 1.35 + v(.4)], [1.3 + v(.3), 1.1 + v(.15)], v), tilt: .12, held: (C, V, ink) => pen(C, ink, (c) => { const [x, y] = palm(V); c.fillRect(x - .12, y - .05, .34, .62); c.fillStyle = '#7fa3b5'; c.fillRect(x - .05, y + .05, .2, .34); }) },
  Photographer: { make: (v) => { const V = stand(0, v), y = V.head[1] - P0.head[1] + v(.08), x = V.head[0] - P0.head[0]; return hands(V, [1.05 + x + v(.08), 7.03 + y], [1.2 + x + v(.08), 6.93 + y]); }, tilt: .02, held: (C, V, ink) => pen(C, ink, (c) => { const [x, y] = palm(V); block(c, x - .1, y - .05, .62, .6, .1); c.fillRect(x + .4, y + .08, .42, .34); }) },
  Pointing: { make: (v) => lift(38 + v(13), 10 + v(8), v), tilt: .5 },
  Rappelling: { rope: 'hang', tilt: -.45, make: (v) => { const up = v(.18), n = [-.35 + v(.12), 3.25 + v(.18)], V = body({ back: .34 + v(.06), feet: [[2.15 + v(.15), 2.1 + up, .3], [1.75 + v(.15), 1.6 + up + v(.12), .3]], near: n, far: [.75, 6.1 + v(.25)] }); return cord(V, { top: [V.tie], low: [V.tie, n], end: n[0] - .1, rack: 1 }); } },
  'Feet on the wall': { rope: 'hang', wall: 3.05, tilt: -.3, make: (v) => { const up = v(.2), n = [-.75 + v(.1), 3.2 + v(.15)], V = body({ back: .72 + v(.05), feet: [[3, 3.9 + up, 1.45], [3, 2.9 + up + v(.15), 1.45]], near: n, far: [.4, 6.2 + v(.2)] }); return cord(V, { top: [V.tie], low: [V.tie, n], end: n[0] - .05, rack: 1 }); } },
  'Climbing sitting': { rope: 'hang', tilt: .35, make: (v) => { const g = 7.35 + v(.2), f = 1.65 + v(.15), V = body({ back: .16 + v(.04), feet: [[1.05 + v(.06), f + .1], [.8 + v(.06), f]], near: [.78, g], far: [.78, 6.1 + v(.2)] }); return cord(V, { top: [[.78, g - .05], V.tie], low: [V.tie], end: .6, grip: [.78, g], loop: [.95, f + .1] }); } },
  'Climbing standing': { rope: 'hang', tilt: .4, make: (v) => { const g = 6.3 + v(.2), V = body({ back: -.04 + v(.03), feet: [[.72 + v(.06), .25], [.5 + v(.06), .1]], near: [.8, 5.7 + v(.15)], far: [.8, g + .05] }); return cord(V, { top: [[.8, g - .1], V.tie], low: [V.tie, [.95, 1.5]], end: .95, grip: [.8, g], loop: [.8, .3] }); } },
  Hanging: { rope: 'hang', tilt: .2, make: (v) => { const V = body({ back: .5 + v(.12), feet: [[1.95 + v(.2), 1.1 + v(.25), -.35 + v(.15)], [1.5 + v(.2), .75 + v(.25), -.45 + v(.15)]], near: [1.35, 4.3 + v(.12)], far: [1.5, 4.5 + v(.12)] }); return cord(V, { top: [V.tie], low: [V.tie, [V.tie[0] + .3, V.tie[1] - .2]], end: V.tie[0] + .25, rack: 'off' }); } },
  'At a rebelay': { rope: 'bolt', wall: 2.75, tilt: .25, make: (v) => { const V = body({ back: .2 + v(.04), feet: [[1.9 + v(.15), 2 + v(.2), .1], [1.3 + v(.15), 1.5 + v(.2), .1]], near: [1.95, 6.7], far: [.6, 6.3 + v(.15)] }); return cord(V, { top: [V.tie], low: [V.tie, [1.1, 3 + v(.2)], [1.9, 3.2 + v(.2)], [2.35, 6.9]], bolt: [2.35, 7] }); } },
  'Upside down': { rope: 'hang', flip: 2.6, tilt: 2.6, make: (v) => { const V = body({ back: 2.6 + v(.12), feet: [[.05 + v(.1), 7.45 + v(.2), 2.95], [-2 + v(.35), 6.55 + v(.35), 2.2 + v(.2)]], near: [-.75 + v(.35), .35 + v(.15)], far: [-3.35 + v(.25), 1.7 + v(.5)], look: 2.6 }); V.flip = 2.6; return cord(V, { top: [V.tie], low: [V.tie, [V.tie[0] + .5, 2.6 + v(.3)]], end: V.tie[0] + .2 }); } },
  'On a handline': { rope: 'hand', tilt: -.1, make: (v) => { const n = [1.25 + v(.1), 4.75 + v(.15)], V = body({ back: .14 + v(.05), feet: [[1.05 + v(.15), .42, .3], [-.6 + v(.15), -.08, .3]], near: n, far: [1.75 + v(.1), n[1] + .4] }); return cord(V, { hand: n, own: [[7, 9.3], n, [-1.2, 1.3], [-6, -1.55]] }); } },
  'Holding the bottom': { rope: 'floor', tilt: .75, make: (v) => { const n = [1.3 + v(.08), 4.5 + v(.25)], V = body({ back: .06 + v(.04), down: .05, feet: [[.42 + v(.15), 0], [-.55 + v(.15), 0]], near: n, far: [n[0], n[1] + 1 + v(.15)] }); return cord(V, { top: [n], low: [n, [n[0] + .1, 1.5]], end: 1.5, coil: true }); } },
  'Setting a bolt': { wall: 3.2, tilt: .2, make: (v) => { const y = v(.25), V = body({ down: .05 + Math.abs(v(.04)), feet: [[.6 + v(.15), 0], [-.55 + v(.15), 0]], near: [1.5, 6.35 + y], far: [1.75, 6.05 + y] }); V.drill = [1.5, 6.4 + y]; return V; } },
  'Coiling rope': { tilt: -.4, make: (v) => { const y = v(.15), V = body({ down: .05, feet: [[.3 + v(.15), 0], [-.6 + v(.15), 0]], near: [1.3 + v(.08), 4.7 + y], far: [1.35, 5.3 + y + v(.12)] }); V.hank = [1.35, 4.9 + y]; return V; } },
};
export const ACTS = Object.keys(SET), seatedAct = (a) => a === 'Sketching' || a === 'Resting', cordAct = (a) => SET[a]?.rope || '', hungAct = (a) => ['hang', 'bolt'].includes(cordAct(a)), wallAct = (a) => SET[a]?.wall || 0, flipAct = (a) => SET[a]?.flip || 0, tiltOf = (a, seed) => SET[a].tilt + ways(seed, 2)(.09), beamOf = (a) => SET[a].beam || 26;
const made = new Map();
/** a set pose ready to draw. up: the arm's angle in degrees, for the laser. seed: whose own way of holding it; none is the pose as drawn on its tile */
export const setPose = (act, up = 0, seed = null) => { const s = SET[act]; if (!s) return null; up = act === 'Laser' ? Math.max(-60, Math.min(70, Math.round(up / 2) * 2)) : 0; const key = [act, up, seed].join(); if (!made.has(key)) { if (made.size > 600) made.clear(); const P = s.make(ways(seed), seatOf(seed), up); made.set(key, { key, P, palm: palm(P), held: s.held ? (C, ink) => s.held(C, P, ink, up) : P.cord || P.drill ? (C, ink) => gear(C, P, ink) : null }); } return made.get(key); };
/** where the shoulder of a lifted arm is */
export const shoulderOf = (seed) => stand(0, ways(seed)).near[1][0];
const rocks = new Map();
/** the breakdown a seated caver sits on: a block as high as the seat, in one piece or two, and rubble next to it: {d, x}, a path with y down from the floor and, for a loose piece, where it lies */
export const rocksOf = (seed = null) => {
  if (rocks.has(seed)) return rocks.get(seed); const v = ways(seed ?? 40, 3), top = seatOf(seed) - .04, some = (n) => v(1) * .5 + .5 < n, P = [];
  const slab = (lo, hi, l, r) => { const h = hi - lo, q = [[l + v(.2), lo + (lo ? 0 : .12 + v(.12))]]; if (h > 1 || some(.4)) q.push([l - .18 + v(.2), lo + h * (.5 + v(.2))]); q.push([l + .3 + v(.2), hi + v(.04)]); if (some(.5)) q.push([(l + r) / 2 + v(.2), hi + .03]); q.push([r - .15 + v(.2), hi - .06 + v(.06)]); if (h > 1 || some(.4)) q.push([r + v(.12), lo + h * (.5 + v(.22))]); q.push([r - .4 + v(.35), lo]); return q; };
  if (some(.35)) { const m = .85 + v(.2); P.push(slab(0, m, -1.45, 1.05), slab(m, top, -1.05 + v(.15), .95)); } else P.push(slab(0, top, -1.2 + v(.2), 1));
  const lump = (x, w) => { const h = w * (.75 + v(.25)), n = some(.5) ? 5 : 4, q = []; for (let i = 0; i < n; i++) { const a = Math.PI * (1 - i / (n - 1)), out = 1 + v(.22); q.push([x + Math.cos(a) * w * .5 * out, i && i < n - 1 ? Math.sin(a) * h * out : Math.max(0, .12 + v(.12)) * h]); } q.push([x + v(.2) * w, 0]); return q; };
  let x = -1.75; for (let n = 1 + Math.floor((v(1) * .5 + .5) * 3.99); n > 0; n--) { const w = .65 + v(.35); P.push(lump(x - w / 2, w)); x -= w + .12 + v(.12); } if (some(.35)) P.push(lump(3.05 + v(.25), .5 + v(.15)));
  const d = P.map((q) => { const X = q.map((p) => p[0]), x = (Math.min(...X) + Math.max(...X)) / 2; return { d: 'M' + q.map(([a, b]) => `${a.toFixed(3)} ${(-b).toFixed(3)}`).join('L') + 'Z', x: Math.abs(x) > 1.2 ? x : null }; }); if (rocks.size > 600) rocks.clear(); rocks.set(seed, d); return d; };
/** ready scenes. at: feet along the floor from where the scene is put down; to: whom the laser finds */
export const SCENES = {
  'Survey team': [{ act: 'Laser', kind: 2, at: 0, to: 1 }, { act: 'Station', kind: 1, at: 19, dir: -1 }, { act: 'Sketching', kind: 0, at: -9 }],
  'Photo trip': [{ act: 'Photographer', kind: 0, at: 0 }, { act: 'Pointing', kind: 1, at: 14, dir: -1 }, { act: 'Resting', kind: 2, at: -6 }],
  'Rope drop': [{ act: 'Rappelling', kind: 1, at: -10 }, { act: 'Pointing', kind: 2, at: 0, dir: -1, tilt: .75 }, { act: 'Resting', kind: 0, at: 6.5, dir: -1 }],
  'Rest stop': [{ act: 'Resting', kind: 2, at: 0 }, { act: 'Resting', kind: 1, at: 9, dir: -1 }, { act: 'Walking', kind: 0, at: 18, dir: -1 }],
};
