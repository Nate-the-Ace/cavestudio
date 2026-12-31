// What changed in a cave since its sheets last took it: how much of each thing, and a small map of where.
const near = (a, b, by) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < by), many = (n, one, more) => (n === 1 ? one : more || one + 's');
/** things by a name of their own: how many are new, different and gone */
const sorted = (A, B, name, same) => { const was = new Map(A.map((v) => [name(v), v])), out = { added: [], altered: [], gone: [] }; for (const v of B) { const k = name(v), w = was.get(k); if (!w) out.added.push(v); else if (!same(w, v)) out.altered.push(v); was.delete(k); } out.gone.push(...was.values()); return out; };
const json = (a, b) => JSON.stringify(a) === JSON.stringify(b), legOf = (l) => l.map((v) => v.toFixed(1)), ends = (l) => { const v = legOf(l), a = v.slice(0, 3).join(), b = v.slice(4, 7).join(); return a < b ? `${a} ${b}` : `${b} ${a}`; };
/** what of the survey and its lines must be asked about: the sheets are drawn from it */
export const drawnFrom = (s) => JSON.stringify([s.legs, s.stations, s.lines || []]);

/** [[how many, of what and how]]: the survey first */
export function changes(a, b) {
  const L = [], put = (d, one, more, how = 'changed') => { for (const [k, w] of [['added', 'added'], ['altered', how], ['gone', 'removed']]) if (d[k].length) L.push([d[k].length, `${many(d[k].length, one, more)} ${w}`]); }, list = (k) => [a[k] || [], b[k] || []], wall = (v) => /^(wall|presumed)/.test(v.kind);
  put(sorted(a.stations, b.stations, (s) => s[0], (v, w) => near(v.slice(1), w.slice(1), .05)), 'station', null, 'moved');
  if (!L.length) { const was = new Set(a.legs.map(ends)), now = new Set(b.legs.map(ends)), n = b.legs.filter((l) => !was.has(ends(l))).length, g = a.legs.filter((l) => !now.has(ends(l))).length; if (n) L.push([n, many(n, 'shot') + ' added']); if (g) L.push([g, many(g, 'shot') + ' removed']); if (!n && !g && !json(a.legs, b.legs)) { const w = b.legs.filter((l) => !a.legs.some((m) => near(l, m, .05))).length || 1; L.push([w, many(w, 'width') + ' changed']); } }
  const [la, lb] = list('lines'); put(sorted(la.filter(wall), lb.filter(wall), (v) => v.id, json), 'wall', null, 'redrawn'); put(sorted(la.filter((v) => !wall(v)), lb.filter((v) => !wall(v)), (v) => v.id, json), 'drawn line', null, 'redrawn');
  put(sorted(...list('sections'), (v) => v.id, json), 'section', null, 'redrawn'); put(sorted(...list('notes'), (v) => v.id, json), 'note'); put(sorted(...list('photos'), (v) => v.sha || v.path, () => true), 'photo'); return L;
}

/** both plans on one small map, north up: what is new in the accent color, what is gone dashed */
export function smallMap(a, b, el) {
  const was = new Set(a.legs.map(ends)), now = new Set(b.legs.map(ends)), fresh = b.legs.filter((l) => !was.has(ends(l))), gone = a.legs.filter((l) => !now.has(ends(l))), old = b.legs.filter((l) => was.has(ends(l))), lines = sorted((a.lines || []).filter((l) => l.view === 'map'), (b.lines || []).filter((l) => l.view === 'map'), (v) => v.id, json), drawn = [...lines.added, ...lines.altered];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const l of [...b.legs, ...gone]) for (const i of [0, 4]) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, -l[i + 1]); y1 = Math.max(y1, -l[i + 1]); } if (x1 < x0) return null;
  const W = 300, H = 170, s = Math.max((x1 - x0) / (W - 24), (y1 - y0) / (H - 24), .001), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = (v) => ((v - cx) / s + W / 2).toFixed(1), Y = (v) => ((-v - cy) / s + H / 2).toFixed(1), d = (L) => L.map((l) => `M${X(l[0])} ${Y(l[1])}L${X(l[4])} ${Y(l[5])}`).join(''), path = (L, c) => L.length ? `<path class="${c}" d="${d(L)}"/>` : '';
  /* a short new shot would be lost on a long cave */ const mark = fresh.length && fresh.length < 40 ? fresh.map((l) => `<circle class="spot" cx="${X((l[0] + l[4]) / 2)}" cy="${Y((l[1] + l[5]) / 2)}" r="4"/>`).join('') : '';
  const e = el('span', { className: 'small' }); e.innerHTML = `<svg viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Where it changed">${path(old, 'old')}${path(gone, 'gone')}${drawn.length ? `<path class="line" d="${drawn.map((l) => l.points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join('')).join('')}"/>` : ''}${path(fresh, 'new')}${mark}</svg>`; return e;
}
