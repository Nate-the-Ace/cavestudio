// The title block: cave name and credits, written once for the whole project and shown on any sheet.
export const START = { name: '', survey: '', draft: '', date: '' };
const pen = document.createElement('canvas').getContext('2d');
const wide = (s, st) => { pen.font = `${st.italic ? 'italic ' : ''}${st.bold ? 700 : 400} 100px ${st.font}`; return pen.measureText(s).width / 100 * st.size / 72; };
const wrap = (s, st, room) => { const out = ['']; for (const w of s.split(/\s+/).filter(Boolean)) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (out.at(-1) && wide(t, st) > room) out.push(w); else out[out.length - 1] = t; } return out; };
/** where the name and credits sit on a page, and how large */
export const seat = (key, W, H) => { const u = Math.min(W, H), x = u * .07; return key === 'name' ? { x, y: x * 2, size: u * 4.4, italic: false } : { x, y: H - x, size: u * 1.1, italic: true }; };
/** the lines and type size of a linked text; a long name shrinks and long credits wrap, so a change made on one sheet fits the others */
export const linked = (o, T, W, team = []) => {
  if (o.key === 'name') { const w = wide(T.name, o.st), room = W * .72; return { lines: [T.name], size: o.st.size * Math.min(1, room / (w || 1)) }; }
  const L = [team.length ? team.join('\n') : T.survey.trim() || !(T.draft.trim() || T.date.trim()) ? `Surveyed by ${T.survey}` : '', T.draft.trim() && `Drawn by ${T.draft}`, T.date].filter((s) => s && s.trim());
  return { lines: L.flatMap((s) => s.split('\n')).flatMap((s) => wrap(s, o.st, W * .28)), size: o.st.size };
};
/** projects from before the shared title block: link the words the template placed, keep any that were made different */
export const adopt = (sheets, cave) => {
  if (sheets.every((s) => s.doc.title)) return;
  const near = (a, b) => Math.abs(a - b) < 1e-6, T = { ...START, name: cave }, found = [];
  for (const { doc } of sheets) { const all = doc.layers.flatMap((l) => l.items).filter((o) => o.t === 'text' && !o.key), name = all.find((o) => near(o.y, o.x * 2)), foot = name && all.find((o) => near(o.x, name.x) && o.y > o.x * 2.7); found.push([name, foot]); }
  const by = (o) => o?.s.match(/^Surveyed by\s*(.*)$/)?.[1];
  T.name = found.map(([n]) => n?.s).find((s) => s && s !== cave) || cave; T.survey = found.map(([, f]) => by(f)).find(Boolean) || '';
  for (const [n, f] of found) { if (n && [T.name, cave].includes(n.s)) n.key = 'name'; if (f && ['', T.survey].includes(by(f))) f.key = 'credits'; }
  for (const s of sheets) s.doc.title = T;
};
