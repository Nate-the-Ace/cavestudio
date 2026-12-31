// The steps of the sheets in a few words, from what the log says each one did to what.
const THINGS = { text: 'Text', name: 'Passage name', north: 'North arrow', bar: 'Scale bar', path: 'Drawing', brush: 'Brush stroke', rect: 'Rectangle', ellipse: 'Ellipse', photo: 'Photo', tree: 'Tree', symbol: 'Symbol', rope: 'Rope', legend: 'Legend', section: 'Section', profile: 'Profile', detail: 'Detail view', caver: 'Caver', floor: 'Floor', hill: 'Hillside', logo: 'Logo', cad: 'CaveCAD words', grid: 'Sections' };
const LINES = { name: 'Title', sheet: 'Sheet name', credits: 'Credits', number: 'Page number' };
/** what an item is called */
export const called = (o) => (o.wall && 'Wall') || LINES[o.key] || (o.t === 'path' && o.ledge) || (o.t === 'dab' && o.kind) || (o.t === 'brush' && o.kind) || THINGS[o.t] || 'Item';
/** what the fields of a sheet are about, the first that fits */
const ABOUT = [[/^n$/, 'Sheet renamed'], [/^doc\.(W|H|name)$/, 'Page size'], [/^doc\.title/, 'Title'], [/^doc\.album/, 'Photos'], [/^doc\.walls/, 'Walls shaped'], [/^doc\.back/, 'Background'], [/^doc\.open/, 'Passages'], [/^doc\.frame\.border/, 'Border'], [/^doc\.frame/, 'Margins'], [/^doc\.guides/, 'Guides'], [/^doc\.cuts/, 'Section marks'], [/^doc\.cad/, 'CaveCAD words'], [/^doc\.symbols/, 'Symbol style'], [/^doc\.map\.(ratio)$/, 'Plan scale'], [/^doc\.map\.rot/, 'Plan turned'], [/^doc\.map\.(x|y)$/, 'Plan moved'], [/^doc\.map\.(look|s)/, 'Plan colors'], [/^doc\.map\.lamp/, 'Headlamp'], [/^doc\.map\.touch/, 'Ground line'], [/^doc\.map\.topo/, 'Topo'], [/^doc\.map/, 'Plan'], [/^@$/, 'Sheets reordered'], [/^group$/, 'Group'], [/^star$/, 'Favorite'], [/^doc/, 'Sheet'], [/^at$/, 'Saved']];
const MOVES = new Set(['x', 'y', 'move', 'c', 'lab', '@']), SIZES = new Set(['w', 'h', 'size', 'symSize', 'wide', 'long', 'tall', 'ratio']), LOOKS = new Set(['st', 'look', 'form', 'seed', 'rough', 'kind', 'pose', 'rock']);
function change(d) {
  const F = d.fields, any = (S) => F.some((f) => S.has(f.split('.')[0]));
  if (F.includes('s')) return 'edited'; if (F.includes('turn') || F.some((f) => ['turn', 'a', 'view', 'face'].includes(f))) return 'turned';
  if (any(SIZES)) return 'size'; if (F.every((f) => f === '@')) return 'order'; if (F.every((f) => MOVES.has(f)) || (d.t === 'symbol' && F.every((f) => f === 'p' || f === 'q'))) return 'moved'; if (any(LOOKS)) return 'style'; return F.some((f) => f === 'p') ? 'shaped' : 'changed';
}
/** one thing a step did: how much it matters, what, and which way */
function say(d) {
  const [sheet, own] = d.what.split('/');
  if (d.what === 'file') return null; if (d.what === 'scene') return [4, 'Survey updated'];
  if (own == null) { if (d.how === 'add') return [9, 'New sheet']; if (d.how === 'drop') return [8, 'Sheet removed']; const hit = ABOUT.find(([r]) => d.fields.some((f) => r.test(f))); return [hit ? { Saved: 0, Sheet: 1, 'Sheets reordered': 1 }[hit[1]] ?? 3 : 1, hit?.[1] || 'Sheet']; }
  if (own[0] === 'L') return d.how === 'put' ? [2, d.fields?.some((f) => /^edge/.test(f)) ? 'Paper edge' : 'Layer'] : null;
  const n = called(d); if (d.t === 'cad' && d.how === 'put') return [2.5, n, change(d)]; /* they follow the plan by themselves */ return d.how === 'add' ? [7, n, 'added'] : d.how === 'drop' ? [6, n, 'removed'] : [5, n, change(d)];
}
/** a step: {to, time, words, sheet} */
export function tell(step) {
  const all = step.deeds.map((d) => [say(d), d.what.split('/')[0]]).filter(([s]) => s).sort((a, b) => b[0][0] - a[0][0]), top = all[0]; if (!top) return { to: step.to, time: step.time, words: 'Sheet', sheet: null };
  const [[rank, thing, way], sheet] = top, same = way ? all.filter(([s]) => s[0] === rank && s[2] === way) : [top], n = same.length + (same.length > 1 && same.length === all.length ? step.more : 0);
  return { to: step.to, time: step.time, sheet: /^\d+$/.test(sheet) ? +sheet : null, words: n > 1 ? (same.every(([s]) => s[1] === thing) ? `${thing} ${way}, ${n}` : `${n} things ${way}`) : [thing, way].filter(Boolean).join(' ') };
}
/** the day a step was made, as a heading */
export const dayOf = (time, now = new Date()) => { if (time == null) return 'Earlier'; const t = new Date(time), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : t.toLocaleDateString([], { month: 'long', day: 'numeric', ...(t.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }); };
export const clockOf = (time) => time == null ? '' : new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
