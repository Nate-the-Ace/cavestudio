// Turns a drawing on the page into shapes for a PDF: words and lines stay words and lines. What a PDF cannot say the same way
// (pictures, masks, filters, gradients, blending) is handed back as a node to paint instead.
const HOLD = 'defs,clipPath,mask,filter,pattern,linearGradient,radialGradient,symbol,style,title,desc,metadata,marker';
const abs = (m) => [m.a, m.b, m.c, m.d, m.e, m.f], times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
/** an arc of an ellipse, as curves */
function arc(p, rx, ry, turn, large, sweep, q) {
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry || (p[0] === q[0] && p[1] === q[1])) return [['L', q[0], q[1]]];
  const t = turn * Math.PI / 180, C = Math.cos(t), N = Math.sin(t), dx = (p[0] - q[0]) / 2, dy = (p[1] - q[1]) / 2, x = C * dx + N * dy, y = -N * dx + C * dy, big = (x / rx) ** 2 + (y / ry) ** 2; if (big > 1) { rx *= Math.sqrt(big); ry *= Math.sqrt(big); }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))), cx = k * rx * y / ry, cy = -k * ry * x / rx, X = C * cx - N * cy + (p[0] + q[0]) / 2, Y = N * cx + C * cy + (p[1] + q[1]) / 2;
  const a = Math.atan2((y - cy) / ry, (x - cx) / rx); let b = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - a; if (sweep && b < 0) b += 2 * Math.PI; if (!sweep && b > 0) b -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(b) / (Math.PI / 2) - 1e-9)), s = b / n, h = 4 / 3 * Math.tan(s / 4), at = (u, v) => [X + C * rx * u - N * ry * v, Y + N * rx * u + C * ry * v]; return Array.from({ length: n }, (_, i) => { const u = a + i * s, v = u + s; return ['C', ...at(Math.cos(u) - h * Math.sin(u), Math.sin(u) + h * Math.cos(u)), ...at(Math.cos(v) + h * Math.sin(v), Math.sin(v) - h * Math.cos(v)), ...at(Math.cos(v), Math.sin(v))]; });
}
/** any path, in M, L, C and Z only, all absolute */
export function plainPath(d) {
  const out = []; let i = 0, c = '', p = [0, 0], from = [0, 0], was = null, kind = ''; const num = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy, flag = /[\s,]*([01])/y, word = /[\s,]*([a-z])/iy, read = (r) => { r.lastIndex = i; const m = r.exec(d); if (!m) return null; i = r.lastIndex; return m[1]; }, N = () => +read(num), more = () => { num.lastIndex = i; return num.test(d); };
  for (;;) {
    const w = read(word); if (w) c = w; else if (!more()) break; else if (c === 'M') c = 'L'; else if (c === 'm') c = 'l'; if (!c) break; const U = c.toUpperCase(), rel = c !== U, o = rel ? p : [0, 0], P = () => { const x = N(), y = N(); return [x + o[0], y + o[1]]; }; let q;
    if (U === 'Z') { out.push(['Z']); p = [...from]; kind = U; if (!w) break; continue; }
    if (U === 'M') { q = P(); out.push(['M', ...q]); from = q; } else if (U === 'L') { q = P(); out.push(['L', ...q]); } else if (U === 'H') { q = [N() + o[0], p[1]]; out.push(['L', ...q]); } else if (U === 'V') { q = [p[0], N() + o[1]]; out.push(['L', ...q]); }
    else if (U === 'C' || U === 'S') { const a = U === 'C' ? P() : 'CS'.includes(kind) && was ? [2 * p[0] - was[0], 2 * p[1] - was[1]] : p, b = P(); q = P(); out.push(['C', ...a, ...b, ...q]); was = b; }
    else if (U === 'Q' || U === 'T') { const a = U === 'Q' ? P() : 'QT'.includes(kind) && was ? [2 * p[0] - was[0], 2 * p[1] - was[1]] : p; q = P(); const f = (e, g) => e + (g - e) * 2 / 3; out.push(['C', f(p[0], a[0]), f(p[1], a[1]), f(q[0], a[0]), f(q[1], a[1]), ...q]); was = a; }
    else if (U === 'A') { const rx = N(), ry = N(), t = N(), l = +read(flag), s = +read(flag); q = P(); out.push(...arc(p, rx, ry, t, l, s, q)); } else break;
    if (!q.every(Number.isFinite)) { out.pop(); break; } p = q; kind = U;
  }
  return out.map(([k, ...v]) => k + v.map((n) => +n.toFixed(5)).join(' ')).join('');
}
const get = (e, n) => e[n].baseVal.value;
/** the line of any plain shape */
function lineOf(e) {
  const t = e.localName; if (t === 'path') return plainPath(e.getAttribute('d') || ''); if (t === 'line') return `M${get(e, 'x1')} ${get(e, 'y1')}L${get(e, 'x2')} ${get(e, 'y2')}`; if (t === 'polyline' || t === 'polygon') { const P = [...e.points]; return P.length ? 'M' + P.map((p) => `${p.x} ${p.y}`).join('L') + (t === 'polygon' ? 'Z' : '') : ''; }
  if (t === 'circle' || t === 'ellipse') { const x = get(e, 'cx'), y = get(e, 'cy'), rx = get(e, t === 'circle' ? 'r' : 'rx'), ry = get(e, t === 'circle' ? 'r' : 'ry'); return rx > 0 && ry > 0 ? plainPath(`M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}Z`) : ''; }
  if (t === 'rect') { const x = get(e, 'x'), y = get(e, 'y'), w = get(e, 'width'), h = get(e, 'height'); if (!(w > 0 && h > 0)) return ''; let rx = e.hasAttribute('rx') ? get(e, 'rx') : 0, ry = e.hasAttribute('ry') ? get(e, 'ry') : rx; if (!e.hasAttribute('rx')) rx = ry; rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2); return rx > 0 ? plainPath(`M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`) : `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`; }
  return null;
}
/** a color as numbers from 0 to 1; undefined where it is no plain color */
const colorOf = (v, op) => { if (!v || v === 'none') return null; const n = v.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); if (!n) { const s = v.match(/^color\(srgb ([^)]+)\)$/)?.[1].split(/[\s/]+/).filter(Boolean).map(Number); return s ? [s[0], s[1], s[2], (s[3] ?? 1) * op] : undefined; } const a = (n[3] ?? 1) * op; return a > 0 ? [n[0] / 255, n[1] / 255, n[2] / 255, a] : null; };
/** the clip a thing is under, as lines; false where it cannot be told */
function clipOf(e, st, rel) {
  const v = st.clipPath; if (!v || v === 'none') return []; const id = v.match(/^url\(["']?#([^"')]+)["']?\)$/)?.[1], c = id && e.ownerSVGElement.querySelector(`#${CSS.escape(id)}`); if (!c || c.getAttribute('clipPathUnits') === 'objectBoundingBox' || c.hasAttribute('clip-path')) return false;
  let m = null, d = '', even = false; for (const k of c.children) { if (HOLD.includes(k.localName)) continue; const l = lineOf(k); if (l == null || k.hasAttribute('clip-path')) return false; const b = k.transform.baseVal.consolidate(), t = b ? abs(b.matrix) : [1, 0, 0, 1, 0, 0]; if (m && m.join() !== t.join()) return false; m = t; d += l; even ||= (k.getAttribute('clip-rule') || k.style.clipRule) === 'evenodd'; } return [{ m: times(rel, m || [1, 0, 0, 1, 0, 0]), d: d || 'M0 0L0 0Z', even }];
}
/** letters where the page put them; null when they cannot be told apart */
function lettersOf(e, st) {
  const n = e.getNumberOfChars(), raw = e.textContent, tidy = raw.replace(/\s+/g, ' ').trim(), t = raw.length === n ? raw : tidy.length === n ? tidy : null; if (t == null) return null; const L = [];
  for (let i = 0; i < n; i++) { const code = t.codePointAt(i), c = String.fromCodePoint(code), two = c.length > 1; if (/\S/.test(c)) try { const p = e.getStartPositionOfChar(i), b = e.getExtentOfChar(i); if (b.width || b.height) L.push([c, p.x, p.y, e.getRotationOfChar(i)]); } catch { return null; } if (two) i++; }
  return { font: { family: st.fontFamily, weight: +st.fontWeight || 400, italic: st.fontStyle !== 'normal' }, size: parseFloat(st.fontSize), letters: L };
}
/** `root`: a live drawing in inches; `page`: how its inches lie on the paper. Gives runs of shapes, and nodes to paint, lowest first. */
export function shapesOf(root, page) {
  const back = root.getScreenCTM().inverse(), out = [], add = (s) => { const l = out.at(-1); if (l?.shapes) l.shapes.push(s); else out.push({ shapes: [s] }); }, KEEP = Symbol();
  const own = (e) => { const c = back.multiply(e.getScreenCTM()); return times(page, abs(c)); };
  /** the shapes of `e`, or KEEP when it has to be painted */
  const take = (e, clips, into) => {
    if (e.id === 'over' || HOLD.split(',').includes(e.localName)) return; const st = getComputedStyle(e); if (st.display === 'none') return; const op = +st.opacity; if (!op) return; if (['image', 'use', 'foreignObject', 'svg'].includes(e.localName) || st.filter !== 'none' || (st.mixBlendMode && st.mixBlendMode !== 'normal') || e.hasAttribute('mask') || (st.maskImage && st.maskImage !== 'none')) return KEEP;
    const m = own(e), c = clipOf(e, st, m); if (c === false) return KEEP; const all = [...clips, ...c];
    if (e.localName === 'g' || e.localName === 'a') { if (op < 1) { const kids = []; for (const k of e.children) if (take(k, all, (s) => kids.push(s)) === KEEP) return KEEP; if (kids.length) into({ kids, fade: op }); return; } if (into !== add) { for (const k of e.children) if (take(k, all, into) === KEEP) return KEEP; } else for (const k of e.children) if (take(k, all, add) === KEEP) out.push({ node: k, clips: all }); return; }
    if (e.localName === 'text' || e.localName === 'tspan' || e.localName === 'textPath') { const kids = [...e.children].filter((k) => !HOLD.split(',').includes(k.localName)), bare = [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim()); if (kids.length) { if (bare || op < 1) return KEEP; const mine = []; for (const k of kids) if (take(k, all, (s) => mine.push(s)) === KEEP) return KEEP; mine.forEach(into); return; } if (!bare || st.visibility === 'hidden') return; }
    if (st.visibility === 'hidden') return; const words = e.getNumberOfChars ? lettersOf(e, st) : null, d = words ? '' : lineOf(e); if (e.getNumberOfChars && !words) return KEEP; if (d == null) return KEEP; if (!words && !d) return;
    const fill = colorOf(st.fill, +st.fillOpacity), stroke = colorOf(st.stroke, +st.strokeOpacity), width = parseFloat(st.strokeWidth) || 0; if (fill === undefined || stroke === undefined) return KEEP; const line = stroke && width > 0 ? stroke : null; if (!fill && !line) return;
    const s = { m, d, even: st.fillRule === 'evenodd', fill, stroke: line, width, cap: { butt: 0, round: 1, square: 2 }[st.strokeLinecap] || 0, join: { miter: 0, round: 1, bevel: 2 }[st.strokeLinejoin] || 0, miter: +st.strokeMiterlimit || 4, dash: st.strokeDasharray === 'none' ? [] : st.strokeDasharray.split(/[\s,]+/).map(parseFloat), shift: parseFloat(st.strokeDashoffset) || 0, under: /^stroke/.test(st.paintOrder || ''), clips: all }; if (s.dash.length % 2) s.dash.push(...s.dash); if (s.dash.every((v) => !v)) s.dash = []; if (words) s.words = words; if (op < 1) into({ kids: [s], fade: op }); else into(s);
  };
  for (const e of root.children) if (take(e, [], add) === KEEP) out.push({ node: e, clips: [] }); return out;
}
/** a drawing with only `node` left on it, and all it may refer to */
export function alone(root, node) {
  node.setAttribute('data-lone', ''); const n = root.cloneNode(true); node.removeAttribute('data-lone'); const one = n.querySelector('[data-lone]'), held = [...n.querySelectorAll('defs,clipPath,mask,filter,pattern,linearGradient,radialGradient,symbol,style')].filter((d) => !one.contains(d) && !d.parentElement.closest('defs,clipPath,mask,pattern,symbol'));
  for (let e = one; e !== n; e = e.parentElement) for (const s of [...e.parentElement.children]) if (s !== e && !held.includes(s)) s.remove(); n.prepend(...held); return n;
}
