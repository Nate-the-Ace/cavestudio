// Lines drawn in CaveCAD, each type drawn here with the tool that suits it. The lines stay as they are in CaveCAD: only how
// they look on a sheet is kept here.
import { start } from './brushes.js';
const T = (name, tool, set = {}, stroke = '') => ({ name, tool, set, stroke }), BLUE = '#2f6f95';
const TYPES = {
  wall: T('Wall', 'Ink nib', { size: 3, flat: 30, rough: 25, press: 0 }), ledge: T('Ledge', 'Rock edge', { size: 12, pen: 1.5, gap: 9, long: 50 }), pit: T('Pit', 'Rock edge', { size: 12, pen: 1.8, gap: 9, long: 50 }), slope: T('Slope', 'Slope fans', { size: 10, gap: 18 }),
  presumed: T('Presumed dimensions', 'Dashed line', { of: 'Long dashes', pen: 1.6 }), narrow: T('Too narrow to pass', 'Dashed line', { pen: 1.6 }), dripline: T('Dripline', 'Rock edge', { size: 5, pen: 1.3, gap: 6, long: 66 }), underlying: T('Underlying passage', 'Dashed line', { of: 'Dots', size: 6, pen: 1.8, gap: 80 }), glyphs: T('Wall glyphs', 'Scatter', { size: 12, piece: 9, dense: 25 }), sketch: T('Sketch', 'Ink nib', { size: 1.8, flat: 40, press: 0 }),
  joint: T('Joint / fracture', 'Dashed line', { of: 'Dash and dot', size: 9 }), fault: T('Fault', 'Ink nib', { size: 2.4, flat: 0, press: 0, rough: 10 }), bedding: T('Bedding plane', 'Dashed line', {}), contour: T('Contour line', 'Ink nib', { size: 1.2, flat: 0, press: 0 }, '#96622f'), flowstone: T('Flowstone', 'Flowstone', { size: 8, vary: 0 }), rimstone: T('Rimstone', 'Flowstone', { size: 5.5, deep: 62, vary: 0 }), flowline: T('Flowline (water flow)', 'Dashed line', { of: 'Dots and arrows', size: 7 }, BLUE), stone: T('Stone', 'Ink nib', { size: 1.8, flat: 40, press: 0 }),
  'fill-blocks': T('Blocks', 'Scatter', { of: 'Blocks', piece: 15, dense: 70 }), 'fill-debris': T('Debris', 'Scatter', { of: 'Blocks', piece: 7, dense: 60 }), 'fill-pebbles': T('Pebbles', 'Scatter', { of: 'Pebbles', piece: 7, dense: 80 }), 'fill-sand': T('Sand', 'Stipple', { dense: 35, dot: .6 }), 'fill-clay': T('Clay / silt', 'Stipple', { dense: 14, dot: .7, vary: 30 }), 'fill-bedrock': T('Bedrock', 'Bedrock', {}), 'fill-water': T('Water / lake', 'Water ripples', { dense: 60, long: 24 }, BLUE), 'fill-sump': T('Sump', 'Hatching', { gap: 5, vary: 0 }, BLUE), 'fill-flowstone': T('Flowstone floor', 'Hatching', { gap: 3, pen: .6, vary: 0 }), 'fill-moonmilk': T('Moonmilk', 'Stipple', { dense: 20, dot: 1, vary: 10 }), 'fill-guano': T('Guano', 'Scatter', { of: 'Dashes', piece: 7, dense: 55 }, '#5b4020'), 'fill-ice': T('Ice / snow', 'Scatter', { of: 'Crystals', piece: 12, dense: 50 }), 'fill-bones': T('Bones', 'Scatter', { of: 'Bones', piece: 14, dense: 25, flat: 0 }), 'fill-custom': T('My fill', 'Hatching', {}),
};
export const isArea = (kind) => kind.startsWith('fill-'), AREAS = ['Scatter', 'Stipple', 'Hatching', 'Cross-hatching', 'Water ripples', 'Contours', 'Bedrock', 'Charcoal', 'Watercolor'];
/** a type this version has not heard of is still drawn, as a plain line or area, under its own name */
export const typeOf = (kind) => TYPES[kind] || T(kind.replace(/^fill-/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), isArea(kind) ? 'Hatching' : 'Ink nib', isArea(kind) ? {} : { size: 1.8, flat: 0, press: 0 });
/** how a type is drawn until someone changes it */
export const lookOf = (kind) => { const t = typeOf(kind); return { tool: t.tool, b: { ...start(t.tool), ...t.set }, stroke: t.stroke }; };
/** a curve through the points, straight where CaveCAD says so */
export function curved(P, straight, closed) {
  const n = P.length, out = []; if (n < 3) return P; for (let i = 0; i < (closed ? n : n - 1); i++) { const at = (j) => closed ? P[(j + n) % n] : P[Math.max(0, Math.min(n - 1, j))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; if (straight[i] === '1') { out.push(b); continue; } for (let k = 0; k < 6; k++) { const t = k / 6; out.push([0, 1].map((v) => .5 * (2 * b[v] + (c[v] - a[v]) * t + (2 * a[v] - 5 * b[v] + 4 * c[v] - d[v]) * t * t + (3 * b[v] - a[v] - 3 * c[v] + d[v]) * t * t * t))); } } if (!closed) out.push(P[n - 1]); return out;
}
/** the strokes that cover an area, each as [tool, points, settings]; they are cut to its outline afterwards. In points */
export function covering(tool, P, b) {
  const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), c = [(x0 + x1) / 2, (y0 + y1) / 2], far = Math.hypot(x1 - x0, y1 - y0) / 2 + 2, own = { ...b, taper: 0, half: false, follow: false, soft: 0 };
  if (tool === 'Hatching' || tool === 'Cross-hatching') return (tool === 'Hatching' ? [b.angle] : [b.angle, b.angle + b.cross]).map((a, i) => { const t = (a + 90) * Math.PI / 180; return ['Hatching', [[c[0] - Math.cos(t) * far, c[1] + Math.sin(t) * far, .5], [c[0] + Math.cos(t) * far, c[1] - Math.sin(t) * far, .5]], { ...own, angle: a, size: far * 2.2, vary: 0, bend: (b.bend || 0) / 6, seed: b.seed + i }]; });
  return [[tool, [[x0 - 4, c[1], .5], [x1 + 4, c[1], .5]], { ...own, size: Math.max(4, y1 - y0 + 8) }]];
}
