// The selection window, by AutoCAD's rules. Dragged to the right it is a window: only what lies wholly inside is
// taken. Dragged to the left it is a crossing: whatever it touches is taken too.
// A shape is {P: points, closed, solid, pad}: `solid` is also touched from within, `pad` is how far it reaches past its points.

export const crossing = (from, to) => to[0] < from[0];
export const span = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
const holds = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
/** whether the line from a to b passes through the box */
function cuts(R, a, b) {
  let t0 = 0, t1 = 1;
  for (const i of [0, 1]) {
    const d = b[i] - a[i]; if (!d) { if (a[i] < R[i] || a[i] > R[i + 2]) return false; continue; }
    const p = (R[i] - a[i]) / d, q = (R[i + 2] - a[i]) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return false;
  }
  return true;
}
const around = (P, [x, y]) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; };
const grow = (R, by) => [R[0] - by, R[1] - by, R[2] + by, R[3] + by];

export function takes(from, to, { P, closed = true, solid = true, pad = 0 }) {
  if (!P?.length) return false; const R = span(from, to);
  if (!crossing(from, to)) { const G = grow(R, -pad); return P.every((p) => holds(G, p)); }
  const G = grow(R, pad); if (P.some((p) => holds(G, p))) return true;
  for (let i = closed ? 0 : 1; i < P.length; i++) if (cuts(G, P.at(i - 1), P[i])) return true;
  return closed && solid && around(P, [R[0], R[1]]);
}
/** how the window looks: blue with a solid edge, or green with a dashed one */
export const look = (from, to, unit) => crossing(from, to) ? { fill: '#3fa34d', 'fill-opacity': .22, stroke: '#2c8a3b', 'stroke-width': 1.2 * unit, 'stroke-dasharray': `${6 * unit} ${4 * unit}` } : { fill: '#3178c6', 'fill-opacity': .22, stroke: '#2566b0', 'stroke-width': 1.2 * unit };
