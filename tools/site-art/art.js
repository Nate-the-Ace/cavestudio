// Makes the website's moving cavers from the app's own drawing: the sheet without its cavers, where each one stands, and the frames of its movement. Runs inside the app page; see make.sh.
import { POSE, SEAT, book, cup, draws, hang, hold, idle, land, lock, unclip, lift1, palm, rest, sit, walk, clip, frog, aim, STROKE, REACH, DOWN, INK, N, ROOM, NAME, snap } from './poses.js';
/** rows of frames in one picture, W px wide each, with where every head sits */
const strip = (rows, W, ink) => {
  const H = W * .75, n = rows[0].frames.length, C = Object.assign(document.createElement('canvas'), { width: W * n, height: H * rows.length }), c = C.getContext('2d'); c.imageSmoothingQuality = 'high';
  const heads = rows.map((r, j) => r.frames.map((P, i) => { const f = snap(ROOM[r.pose], ink, r.kind, P, 'body'); r.more?.(f, P); c.drawImage(f, i * W, j * H, W, H); return [...P.head, ...palm(P).slice(0, 2), ...(P.tie || [])].map((v) => +v.toFixed(3)); })); return { url: C.toDataURL('image/png'), heads };
};
const st = studio, wait = (ms) => new Promise((r) => setTimeout(r, ms)), jpg = (c) => c.toDataURL('image/jpeg', .95);
[...document.querySelectorAll('dialog button')].find((b) => /Toolbox/.test(b.textContent))?.click(); await st.sheetReady();
const part = (w, h, x, y, ppi) => st.composed(w, h, null, { ...st.paintBack(true, 6000), x, y, ppi, kept: new Map(), room: 0 });
const lift = async () => { const L = st.doc.layers.flatMap((l) => l.items).filter((o) => o.t === 'caver').map((o) => ({ ...o })); for (const o of L) if (o.sec) { const p = document.querySelector(`#s${o.sec} path`), m = p.transform.baseVal.consolidate()?.matrix; o.room = [...p.getAttribute('d').matchAll(/(-?[\d.e-]+)[, ](-?[\d.e-]+)/g)].map(([, x, y]) => { const q = new DOMPoint(+x, +y); return m ? q.matrixTransform(m) : q; }); } for (const l of st.doc.layers) l.items = l.items.filter((o) => o.t !== 'caver'); st.draw(); await st.sheetReady(); await wait(500); return L; };
const frames = (f) => Array.from({ length: N }, (_, i) => f(i / N)), heads = (kinds) => Object.fromEntries(kinds.map((k) => { const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(snap(9, INK, k, POSE.stand, 'head'), 0, 0, 96, 96); return [k, c.toDataURL('image/png')]; }));

/** Three cavers who come down the rope, survey on from the big room and rest: man, woman, heavy man. Eleven rows each: three of walking, a lifted hand, hanging, landing, sitting down, resting, holding a station on the rope or sketching, tying off on the descender, and taking the rope off it. With the survey's own stations in and just above the picture. */
export async function shaft() {
  const { Side } = await import('/app/ui/profile.js'), [o] = await lift(), pro = st.doc.layers.flatMap((l) => l.items).find((q) => q.id === o.pro), side = new Side(st.cave, pro), ppi = 900, box = { x: o.x - 1.15, y: o.y - .98, w: 3, h: 1.35 }, C = await part(box.w * ppi, box.h * ppi, box.x, box.y, ppi), f = ppi * o.k, spot = [(o.x - box.x) * ppi, (o.y - box.y) * ppi];
  const stations = {}; for (const [n, x, y, z] of st.scene.stations) { const [s, off] = side.across(x, y, z), at = [spot[0] + (s - o.p[0]) * f, spot[1] - (z - o.p[1]) * f].map(Math.round); if (off < .5 && at[0] > 0 && at[0] < C.width && at[1] > -900 && at[1] < C.height) stations[n] = at; }
  const once = (g) => Array.from({ length: N }, (_, i) => g(i / (N - 1))), team = (kind, last) => [...[.33, .67, 1].map((m) => frames((t) => walk(t, m))), once((v) => lift1(v, 55, 8)), frames(hang), once(land), once(sit), frames(rest), last, once(lock), once(unclip)].map((fr, i) => ({ pose: 'Stand', kind, frames: fr, more: i === 7 ? cup : i === 8 && kind === 1 ? book : null }));
  const s = strip([...team(0, once(hold)), ...team(1, frames(draws)), ...team(2, once(hold))], 176, INK), { rocksOf } = await import('/app/ui/poses.js');
  // the same three with cameras instead, on their way out: three rows of walking, a lifted hand, getting on the rope, one stroke up it, the camera to the eye
  const out = strip([0, 1, 2].flatMap((kind) => [...[.33, .67, 1].map((m) => frames((t) => walk(t, m))), once((v) => lift1(v, 55, 8)), once(clip), frames(frog), once(aim)].map((fr) => ({ pose: 'Stand', kind, frames: fr }))), 176, INK);
  const rocks = [40, 3, 11, 26].map((seed) => { const L = rocksOf(seed).map(({ d, x }) => ({ x, q: [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, a, b]) => [+a, -b]) })), top = Math.max(...L.filter((r) => r.x == null).flatMap((r) => r.q.map((p) => p[1]))); return L.map(({ x, q }) => ({ x, q: q.map(([a, b]) => [a, +(b * SEAT / top).toFixed(2)]) })); });
  return { sheet: jpg(C), strip: s.url, climb: { strip: out.url, data: { stroke: STROKE, heads: out.heads } }, head: heads([0, 1, 2]), data: { w: C.width, h: C.height, foot: f, step: REACH * 2 / DOWN, spot, stations, rocks, heads: s.heads } };
}
/** everyone on the Cross sections sheet, first two rows */
export async function sections() {
  st.go(st.sheets.find((s) => s.n === 'Cross sections').id); Object.assign(st.doc.map, { look: 'Ink and wash', s: [1, .75, .8, 1] }); st.doc.back = { paper: 'Plain' }; st.all(); await st.sheetReady(); await wait(600); const ppi = 105, X = 2, Y = 5, H = 1150, L = (await lift()).filter((o) => (o.y - Y) * ppi < H), C = await part(3400, H, X, Y, ppi), at = (q) => [+((q.x - X) * ppi).toFixed(1), +((q.y - Y) * ppi).toFixed(1)];
  const s = strip(L.map((o) => ({ pose: o.pose, kind: o.kind, frames: frames((t) => idle(o.pose, o.seed, t)) })), 200, INK);
  return { sheet: jpg(C), strip: s.url, head: heads([0, 1, 2]), data: { w: 3400, h: H, foot: ppi * L[0].k, cavers: L.map((o) => { const [x, y] = at(o); return { x, y, kind: o.kind, pose: NAME[o.pose], dir: o.dir, beam: o.beam, room: o.room.map(at) }; }), heads: s.heads } };
}
