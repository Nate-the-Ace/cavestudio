// Rope poses for the mockup: y up from the feet, 8 units = 6 ft, as in app/ui/figure.js. Hanging bodies turn about the hip and hang from the front of the harness.
import { POSE } from '/app/ui/figure.js';
import { reach } from '/app/ui/stance.js';
const P0 = POSE.stand, last = (l) => l.length - 1;
/** back: how far the body leans back, radians. feet: far and near as [x, y, turn]. hands: near and far */
const body = ({ back = 0, feet, near, far, look = 0, pack = true, down = 0 }) => {
  const C = Math.cos(back), Z = Math.sin(back), at = ([x, y, ...z]) => { const v = y - 4; return [x * C - v * Z, 4 - down + x * Z + v * C, ...z]; }, ankle = ([x, y, a = 0]) => [x - Math.sin(a) * .55, y + Math.cos(a) * .55];
  const leg = (i, f) => { const l = [P0.far[0], P0.near[0]][i]; return reach(l, 2, 4, at(l[0]), ankle(f), 1); }, arm = (l, to) => reach(l, 2, last(l), at(l[0]), to, -1), [x, y] = at(P0.head), flat = feet.every((f) => !f[2]);
  return { ...P0, at, far: [leg(0, feet[0]), arm(P0.far[1], far)], near: [leg(1, feet[1]), arm(P0.near[1], near)], boots: flat ? feet.map(([a, b]) => [a, b, 0]) : [], turned: flat ? [] : feet, pack: pack ? P0.pack.map(at) : null, head: [x, y, look, P0.head[3]], tie: at([.62, 4.2]) };
};
/** pose: the body; line(tie): the rope it holds, from the top down, as [taut part, loose part]; ground: what it is drawn against */
export const ROPES = {
  Rappelling: { P: () => body({ back: .34, feet: [[2.15, 2.1, .3], [1.75, 1.6, .3]], near: [-.35, 3.25], far: [.95, 6.1] }), tilt: -.45, line: (t) => [[[t[0], 99], t], [t, [-.35, 3.25], [-.45, -99]]] },
  'Feet on the wall': { P: () => body({ back: .72, feet: [[3, 3.9, 1.45], [3, 2.9, 1.45]], near: [-.75, 3.2], far: [.55, 6.2] }), tilt: -.3, wall: 3.05, line: (t) => [[[t[0], 99], t], [t, [-.75, 3.2], [-.8, -99]]] },
  'Climbing sitting': { P: () => body({ back: .16, feet: [[1.05, 1.75], [.8, 1.6]], near: [.78, 7.35], far: [.78, 6.1] }), tilt: .35, grip: [.78, 7.35], loop: [.95, 1.75], line: (t) => [[[.78, 99], [.78, 7.3], t], [t, [.6, -99]]] },
  'Climbing standing': { P: () => body({ back: -.04, feet: [[.72, .25], [.5, .1]], near: [.8, 5.7], far: [.8, 6.35] }), tilt: .4, grip: [.8, 6.3], loop: [.8, .3], line: (t) => [[[.8, 99], [.8, 6.2], t], [t, [.95, 1.5], [.95, -99]]] },
  Hanging: { P: () => body({ back: .5, feet: [[1.95, 1.1, -.35], [1.5, .75, -.45]], near: [1.05, 4.35], far: [1.2, 4.6] }), tilt: .2, line: (t) => [[[t[0], 99], t], [t, [t[0] - .1, -99]]] },
  'At a rebelay': { P: () => body({ back: .2, feet: [[1.9, 2, .1], [1.3, 1.5, .1]], near: [1.95, 6.7], far: [.6, 6.3] }), tilt: .25, bolt: [2.35, 7], wall: 2.55, line: (t) => [[[t[0], 99], t], [t, [1.1, 3], [1.9, 3.2], [2.3, 6.8]], [[2.3, 6.8], [2.3, -99]]] },
  'On a handline': { P: () => body({ back: .14, feet: [[1.05, .42, .3], [-.6, -.08, .3]], near: [1.25, 4.75], far: [1.75, 5.15] }), tilt: -.1, slope: .3, line: () => [[[7, 9.3], [1.25, 4.75]], [[1.25, 4.75], [-1.2, 1.3], [-6, -1.55]]] },
  'Holding the bottom': { P: () => body({ back: .06, down: .05, feet: [[.42, 0], [-.55, 0]], near: [1.3, 4.5], far: [1.3, 5.5] }), tilt: .75, floor: true, coil: 1.5, line: () => [[[1.3, 99], [1.3, 4.5]], [[1.3, 4.5], [1.4, 1.5], [1.5, .1]]] },
  'Setting a bolt': { P: () => body({ down: .05, feet: [[.6, 0], [-.55, 0]], near: [1.5, 6.35], far: [1.75, 6.05] }), tilt: .2, floor: true, wall: 3.2, drill: [1.5, 6.4], line: () => [] },
  'Coiling rope': { P: () => body({ down: .05, feet: [[.3, 0], [-.6, 0]], near: [1.3, 4.7], far: [1.35, 5.3] }), tilt: -.4, floor: true, hank: [1.35, 4.9], line: () => [] },
};
/** boots turned to a wall or a slope, drawn over the body's own picture */
export const boots = (C, V, ink) => {
  if (!V.turned?.length) return; const c = C.getContext('2d'), p = C.width / 12; c.save(); c.setTransform(p, 0, 0, -p, 6 * p, 8.6 * p); c.fillStyle = ink; c.lineJoin = 'round';
  for (const [x, y, a = 0] of V.turned) { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-.3, 0); c.lineTo(-.28, .74); c.lineTo(.24, .74); c.quadraticCurveTo(.3, .42, .62, .32); c.quadraticCurveTo(.9, .2, .88, 0); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = .12; c.stroke(); c.globalCompositeOperation = 'source-over'; c.fill(); c.beginPath(); c.moveTo(-.4, .13); c.lineTo(.95, .13); c.globalCompositeOperation = 'destination-out'; c.lineWidth = .045; c.stroke(); c.restore(); }
  c.restore();
};
/** a rope between two held points, longer than the straight way by `slack` (0 to 1): how it hangs */
export const sag = (a, b, slack, n = 24) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.sqrt(.375 * d * d * slack) * Math.min(1, Math.abs(b[0] - a[0]) / d * 1.6 + .02), P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 4 * f * t * (1 - t)]); } return P; };
export const long = (P) => P.reduce((s, p, i) => i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
export const LOOKS = ['Plain', 'Twisted', 'Flecked', 'Outlined', "CaveCAD's loops"];
/** draws a rope through P (canvas pixels), w wide */
export const rope = (c, P, look, w, color = '#b5541d') => {
  if (P.length < 2) return; const L = long(P), along = (d) => { for (let i = 1; i < P.length; i++) { const s = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (d <= s || i === P.length - 1) { const t = s ? Math.min(1, d / s) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0])]; } d -= s; } };
  const line = (W, k) => { c.lineWidth = W; c.strokeStyle = k; c.beginPath(); P.forEach((p) => c.lineTo(...p)); c.stroke(); }; c.save(); c.lineCap = c.lineJoin = 'round';
  if (look === 'Plain') line(w, color);
  if (look === 'Twisted') { line(w * 1.7, '#3a2018'); line(w * 1.25, color); c.strokeStyle = 'rgba(255,232,196,.85)'; c.lineWidth = w * .3; for (let d = w; d < L; d += w * 1.35) { const [x, y, a] = along(d); c.beginPath(); c.moveTo(x + Math.cos(a + .9) * w * .7, y + Math.sin(a + .9) * w * .7); c.lineTo(x - Math.cos(a + .9) * w * .7, y - Math.sin(a + .9) * w * .7); c.stroke(); } }
  if (look === 'Flecked') { line(w * 1.6, color); c.lineCap = 'butt'; c.setLineDash([w * 1.2, w * 2.6]); line(w * .7, '#ffe9c4'); c.setLineDash([]); }
  if (look === 'Outlined') { line(w * 2, '#2f221d'); line(w * 1.05, '#fff3dc'); }
  if (look === LOOKS[4]) { c.strokeStyle = color; c.lineWidth = w * .75; for (let d = w * 2; d < L; d += w * 3.7) { const [x, y, a] = along(d); c.beginPath(); c.ellipse(x, y, w * 2, w * .95, a, 0, 7); c.stroke(); } }
  c.restore();
};
