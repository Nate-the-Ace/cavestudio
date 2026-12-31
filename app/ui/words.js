// Words from CaveCAD as they are drawn on a sheet: leaders, their ends and frames, and credits made from the team.
// Everything is in inches, in the words' own space.
export const ARROWS = [['', 'Open arrow'], ['filled', 'Filled arrow'], ['closed', 'Closed arrow'], ['stealth', 'Stealth'], ['diamond', 'Diamond'], ['open-diamond', 'Open diamond'], ['square', 'Square'], ['dot', 'Dot'], ['tick', 'Tick'], ['bar', 'Bar'], ['double', 'Double arrow'], ['none', 'No head']];
export const SHAPES = [['', 'Elbow'], ['straight', 'Straight'], ['curved', 'Curved']];
export const FRAMES = [['', 'No frame'], ['box', 'Box'], ['rounded', 'Rounded box'], ['hexagon', 'Hexagon'], ['octagon', 'Octagon'], ['diamond', 'Diamond'], ['ellipse', 'Ellipse'], ['banner', 'Banner'], ['underline', 'Underline']];
export const MARKS = ['Numbered list', 'Beside the station', 'With a leader'];
const FACE = { '': 'Helvetica Neue', sans: 'Helvetica Neue', serif: 'Georgia', mono: 'Menlo', cond: 'Arial Narrow' }, n4 = (v) => +v.toFixed(4), at = (p) => `${n4(p[0])} ${n4(p[1])}`;

/** the look a word was given in CaveCAD; `size` counts CaveCAD's 3 mm letters */
export function given(w) {
  const [, , , arrow = '', shape = '', frame = '', size, , flags = '', , font = '', colour = ''] = (w.style || '').split(';'), own = (w.look || '').split(';')[0], z = +size;
  const known = (L, v) => L.some(([k]) => k === v) ? v : '';
  return { arrow: known(ARROWS, arrow), shape: known(SHAPES, shape), frame: known(FRAMES, frame), size: z > 0 ? z : 1, bold: flags.includes('b'), italic: flags.includes('i') || w.kind === 'name', font: FACE[font] || FACE[''], colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour : /^#[0-9a-f]{6}$/i.test(own) ? own : '' };
}

const pen = document.createElement('canvas').getContext('2d');
export const wide = (t, z, s) => { pen.font = `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} 100px ${s.font}`; return pen.measureText(t).width / 100 * z; };

/** the outline round words in box [x, y, x1, y1], and how far it reaches past them */
export function outline(kind, [x, y, x1, y1], z) {
  if (!kind) return null; const p = z * .3, w = x1 - x, h = y1 - y, cx = (x + x1) / 2, cy = (y + y1) / 2, poly = (P) => `M${P.map(at).join('L')}Z`, a = [x - p, y - p * .6, x1 + p, y1 + p * .6], [l, t, r, b] = a, H = b - t;
  switch (kind) {
    case 'underline': return { d: `M${at([l, b])}H${n4(r)}`, box: a, open: true };
    case 'rounded': { const q = H * .28; return { d: `M${at([l + q, t])}H${n4(r - q)}Q${at([r, t])} ${at([r, t + q])}V${n4(b - q)}Q${at([r, b])} ${at([r - q, b])}H${n4(l + q)}Q${at([l, b])} ${at([l, b - q])}V${n4(t + q)}Q${at([l, t])} ${at([l + q, t])}Z`, box: a }; }
    case 'hexagon': return { d: poly([[l, t], [r, t], [r + H / 2, cy], [r, b], [l, b], [l - H / 2, cy]]), box: [l - H / 2, t, r + H / 2, b] };
    case 'octagon': { const q = H * .3; return { d: poly([[l + q, t], [r - q, t], [r, t + q], [r, b - q], [r - q, b], [l + q, b], [l, b - q], [l, t + q]]), box: a }; }
    case 'diamond': { const W = w / 2 + h, V = h / 2 + w / 4 + p * .4; return { d: poly([[cx - W, cy], [cx, cy - V], [cx + W, cy], [cx, cy + V]]), box: [cx - W, cy - V, cx + W, cy + V] }; }
    case 'ellipse': { const W = w * .62 + p, V = h * .8 + p * .3; return { d: `M${at([cx - W, cy])}A${n4(W)} ${n4(V)} 0 1 1 ${at([cx + W, cy])}A${n4(W)} ${n4(V)} 0 1 1 ${at([cx - W, cy])}Z`, box: [cx - W, cy - V, cx + W, cy + V] }; }
    case 'banner': return { d: poly([[l - H * .4, t], [r + H * .4, t], [r + H * .1, cy], [r + H * .4, b], [l - H * .4, b], [l - H * .1, cy]]), box: [l - H * .1, t, r + H * .1, b] };
    default: return { d: poly([[l, t], [r, t], [r, b], [l, b]]), box: a };
  }
}

/** an end at point `p` of a line that arrives heading `a`: what to draw, whether it is solid, and how far short the line stops */
function end(kind, p, a, z) {
  const q = z * .62, c = Math.cos(a), s = Math.sin(a), P = (x, y) => [p[0] + x * c - y * s, p[1] + x * s + y * c], poly = (L, shut = true) => `M${L.map((v) => at(P(...v))).join('L')}${shut ? 'Z' : ''}`, r = q * .3, V = (x) => [[x - q, -q * .34], [x, 0], [x - q, q * .34]];
  switch (kind) {
    case 'none': return null;
    case 'filled': return { d: poly(V(0)), solid: true, back: q * .8 };
    case 'closed': return { d: poly(V(0)), back: q };
    case 'stealth': return { d: poly([[0, 0], [-q * 1.1, -q * .4], [-q * .72, 0], [-q * 1.1, q * .4]]), solid: true, back: q * .7 };
    case 'diamond': case 'open-diamond': return { d: poly([[0, 0], [-q * .55, -q * .32], [-q * 1.1, 0], [-q * .55, q * .32]]), solid: kind === 'diamond', back: q * 1.1 };
    case 'square': return { d: poly([[r, -r], [r, r], [-r, r], [-r, -r]]), solid: true, back: r };
    case 'dot': return { d: `M${at(P(-r, 0))}A${n4(r)} ${n4(r)} 0 1 1 ${at(P(r, 0))}A${n4(r)} ${n4(r)} 0 1 1 ${at(P(-r, 0))}Z`, solid: true, back: r };
    case 'tick': return { d: poly([[-r * 1.2, r * 1.2], [r * 1.2, -r * 1.2]], false), back: 0 };
    case 'bar': return { d: poly([[0, -r * 1.5], [0, r * 1.5]], false), back: 0 };
    case 'double': return { d: poly(V(0), false) + poly(V(-q * .6), false), back: 0 };
    default: return { d: poly(V(0), false), back: 0 };
  }
}

/** lines from the side of a box that faces the tips, one to each: [{ d, solid }] */
export function leader([x, y, x1, y1], tips, { arrow, shape, frame }, z, bare = false) {
  if (!tips.length) return []; const mean = tips.reduce((a, p) => a + p[0], 0) / tips.length, left = mean < (x + x1) / 2, side = left ? -1 : 1, gap = frame && frame !== 'underline' || bare ? 0 : z * .28, from = [(left ? x : x1) + side * gap, frame === 'underline' ? y1 : (y + y1) / 2], out = [];
  for (const p of tips) {
    const elbow = [from[0] + side * z * .8, from[1]], start = shape === 'straight' || bare ? from : elbow, mid = [(start[0] + p[0]) / 2 + (p[1] - start[1]) * .18 * -side, (start[1] + p[1]) / 2 + (p[0] - start[0]) * .18 * side], last = shape === 'curved' ? mid : start, a = Math.atan2(p[1] - last[1], p[0] - last[0]), e = end(arrow, p, a, z), stop = e ? [p[0] - Math.cos(a) * e.back, p[1] - Math.sin(a) * e.back] : p;
    out.push({ d: `M${at(from)}${start === elbow ? `L${at(elbow)}` : ''}${shape === 'curved' ? `Q${at(mid)} ${at(stop)}` : `L${at(stop)}`}` }); if (e) out.push(e);
  }
  return out;
}

/** a numbered list in columns no taller than `rows`, long notes wrapped: [{ n, x, y, lines }] and its size; the bottom of the first column is at 0 */
export function listed(notes, z, s, rows) {
  const L = notes.map(({ n, text }) => { const lines = ['']; for (const w of text.split(/\s+/)) { const t = lines.at(-1) ? `${lines.at(-1)} ${w}` : w; if (lines.at(-1) && wide(t, z, s) > z * 18) lines.push(w); else lines[lines.length - 1] = t; } return { n, lines }; });
  const cols = [[]]; let tall = 0; for (const l of L) { if (tall && tall + l.lines.length > rows) { cols.push([]); tall = 0; } cols.at(-1).push(l); tall += l.lines.length; }
  const step = z * 1.7, sum = (C) => C.reduce((a, l) => a + l.lines.length, 0), most = Math.max(...cols.map(sum)), out = []; let x = 0;
  for (const C of cols) { let i = 0; for (const l of C) { out.push({ ...l, x, y: (i - most + 1) * step }); i += l.lines.length; } x += Math.max(...C.flatMap((l) => l.lines.map((t) => wide(t, z, s)))) + z * 3.4; }
  return { rows: out, step, top: -most * step, wide: x - z * 1.4 };
}

/* ---------- credits from the team ---------- */
export const CREDITS = ['Names', 'By job', 'By trip', 'Names and trips'], ORDERS = ['Most trips', 'A to Z', 'First trip'];
const JOBS = { instruments: 'Instruments', book: 'Book', sketch: 'Sketch', point: 'Point', photographer: 'Photographs' }, day = (d) => { const v = new Date(d + 'T12:00'); return isNaN(v) ? d : v.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); };
/** everyone credited, in order; people who only took photos come last */
export const crew = (people, order) => { const P = [...(people || [])]; return order === 'A to Z' ? P.sort((a, b) => a.name.localeCompare(b.name)) : order === 'First trip' ? P.sort((a, b) => (a.first || '9').localeCompare(b.first || '9')) : P.sort((a, b) => b.trips - a.trips); };
/** the lines of credit; `T.leave` holds the names left out */
export function credited({ people, trips }, { layout = 'Names', order = 'Most trips', leave = [] } = {}) {
  const P = crew(people, order).filter((p) => !leave.includes(p.name)), many = (n) => `${n} ${n === 1 ? 'trip' : 'trips'}`; if (!P.length) return [];
  if (layout === 'By trip') { const L = (trips || []).map((t) => { const who = t.team.map((m) => m.name).filter((n) => !leave.includes(n)).join(', '); return who && `${t.date ? day(t.date) : t.name}: ${who}`; }).filter(Boolean); if (L.length) return L; }
  if (layout === 'By job') { const jobs = [...new Set(P.flatMap((p) => p.roles))].sort((a, b) => (Object.keys(JOBS).indexOf(a) + 1 || 99) - (Object.keys(JOBS).indexOf(b) + 1 || 99)), L = jobs.map((j) => `${JOBS[j] || j[0].toUpperCase() + j.slice(1)}: ${P.filter((p) => p.roles.includes(j)).map((p) => p.name).join(', ')}`), rest = P.filter((p) => !p.roles.length).map((p) => p.name).join(', '); return [...L, rest && `Surveyed by ${rest}`].filter(Boolean); }
  if (layout === 'Names and trips') return P.map((p) => p.trips ? `${p.name}, ${many(p.trips)}` : p.name);
  return [`Surveyed by ${P.map((p) => p.name).join(', ')}`];
}
