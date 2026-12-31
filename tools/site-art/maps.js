// Makes the website's maps from the app's own drawing: one made-up cave, each map its own sheet, look and paper. Runs inside the app page at ?sample=<from>; see maps.sh.
const st = studio, wait = (ms) => new Promise((r) => setTimeout(r, ms)), turn = Math.PI / 180;
const LOOK = { 'Ink and wash': [1, .75, .8, 1], Watercolour: [.7, .95, .75, 1], Expedition: [.95, .9, .8, 1], Lamplight: [.6, 1, .9, 1] };
/** rooms where the made-up survey has only tubes: station, how many feet wider, over what length */
const ROOMS = [[61, 26, 40], [17, 12, 30], [34, 14, 26], [80, 16, 40], [45, 9, 30], [96, 14, 34], [26, 10, 26], [9, 7, 20]];
const each = (f) => st.doc.layers.forEach((l) => { l.items = l.items.filter(f); }), all = (d = st.doc) => d.layers.flatMap((l) => l.items), shared = () => st.sheets.find((s) => s.common).doc, layer = (n) => st.doc.layers.find((l) => l.n === n).items;
const at = (i) => st.scene.stations[i].slice(1); let id = 9000;
const widen = () => { st.doc.walls = ROOMS.map(([i, by, reach]) => ({ p: at(i), by, reach })); st.cave.shape(st.doc.walls); st.cave.fresh = true; };
const dress = (look, back, map = {}) => { const M = st.doc.map; M.look = look; M.s = [...LOOK[look]]; Object.assign(M, map); st.doc.back = back; };
/** only these words of the survey stay; no list of notes and no pointers over the cave */
const words = (...keep) => { st.doc.cad.auto = false; each((o) => o.t !== 'cad' || keep.includes(o.ref)); };
const north = (x, y, look, size) => { for (const o of all(shared())) if (o.t === 'north') Object.assign(o, { x, y, look, mag: false }, size ? { size } : {}); };
const floor = (i, r, kind, density = 1) => { const [x, y] = at(i); layer('Cave map').push({ id: id++, t: 'floor', kind, p: [[x, y]], r, density, seed: i * 7919 }); };
const start = async (size, tpl) => { [...document.querySelectorAll('dialog button')].find((b) => /Toolbox/.test(b.textContent))?.click(); st.scene.lines = []; if (tpl) st.reset(size, tpl); await st.sheetReady(); widen(); };
const done = async (w) => { st.all(); st.fit(); await st.sheetReady(); await wait(900); st.draw(); const { W, H } = st.doc; return (await st.composed(w, Math.round(w * H / W))).toDataURL('image/jpeg', .95); };
/** the sheet stood upright, as the Page panel does it */
const upright = async () => { const b = [...document.querySelectorAll('button')].find((v) => v.textContent === 'Portrait'); if (!b) throw Error('No Portrait button'); b.click(); await st.sheetReady(); };
const plain = () => { for (const o of all(shared())) if (o.key === 'sheet' || o.key === 'number') o.st.op = 0; };
const lens = (i, half, size, x, y) => layer('Cave map').push({ id: id++, t: 'detail', round: true, c: at(i).slice(0, 2), half, size, x, y });
const debris = () => { floor(61, 25, 'Breakdown'); floor(80, 13, 'Breakdown', .7); floor(17, 11, 'Sand'); floor(96, 13, 'Sand'); };
export const MAPS = {
  ink: async (w) => { await start('Arch D', 'Salon'); dress('Ink and wash', { paper: 'Plain' }, { rot: 90 * turn, ratio: 250, y: 11.2 }); words('w4'); debris(); lens(61, 34, 68 * 12 / 125, 14.4, 15.4); north(31, 19.6, 'Fine'); plain(); return done(w); },
  water: async (w) => { await start(); await upright(); dress('Watercolour', { paper: 'Watercolour paper' }, { x: 8.7, y: 19.6, ratio: 300 }); words(); debris(); for (let i = st.sheets.length; i--;) if (st.sheets[i].n === 'Photos') st.sheets.splice(i, 1); for (const o of all()) if (o.t === 'bar') Object.assign(o, { x: 13, y: 32.8 }); const P = all().filter((o) => o.t === 'photo'); [[17.2, 9.2, 4.6], [16, 17.2, 5.8], [16, 23.4, 5.8]].forEach(([x, y, k], i) => { const o = P[i], tall = i ? k * .75 : k * 4 / 3; if (o) Object.assign(o, { x, y, h: tall, w: k, tie: 'None', round: false }); }); north(32.2, 4.4, 'Rose', 3.4); plain(); return done(w); },
  expedition: async (w) => { await start('Arch D', 'Salon'); dress('Expedition', { paper: 'Folded map', age: .35, folds: 1 }, { rot: 74 * turn, ratio: 300, x: 19.2, y: 11.2, topo: { on: true, op: .55, every: 10, colour: '#8a5a34', whole: true } }); words(); debris(); north(31.8, 17.6, 'Star'); plain(); return done(w); },
  night: async (w) => { await start('Arch D', 'Salon with profile'); dress('Lamplight', { paper: 'Night', edge: .4 }, { rot: 90 * turn, ratio: 400, x: 20, y: 8.2 }); words(); debris(); north(4.2, 10.4, 'Needle'); plain(); return done(w); },
  blueprint: async (w) => { await start('Arch D', 'Salon'); await upright(); dress('Ink and wash', { paper: 'Blueprint', pattern: 'Grid', patOp: .28 }, { x: 11, y: 18.9, ratio: 300 }); words(); debris(); for (const o of all()) if (o.t === 'bar') Object.assign(o, { x: 13, y: 32.8 }); north(32.6, 4.2, 'Plain', 3); plain(); return done(w); },
  /** the whole sheet the big room is a close-up of, and where on it that is, in parts of its width and height; its rooms are not widened, as in art.js */
  rows: async (w) => { [...document.querySelectorAll('dialog button')].find((b) => /Toolbox/.test(b.textContent))?.click(); await st.sheetReady(); const o = all().find((v) => v.t === 'caver'), pro = all().find((v) => v.t === 'profile'); st.sel = []; pro.y -= .95; st.all(); await st.sheetReady(); const { W, H } = st.doc, box = [(o.x - 1.15) / W, (o.y - .98) / H, 3 / W, 1.35 / H]; each((v) => v !== o); words(); plain(); return box.map((v) => v.toFixed(5)).join() + ' ' + await done(w); },
  /** the long profile on a strip of its own, 36 × 6 in at 1:1000 */
  profile: async (w) => { await start('Arch D', 'Salon with profile'); dress('Expedition', { paper: 'Plain' }, { off: true }); words(); each((v) => v.t !== 'bar'); const o = all().find((v) => v.t === 'profile'); o.ratio = 1000; o.scale.on = false; shared().frame.border.kind = 'None'; o.x = 18; o.y = 12; for (const v of all(shared())) if (v.t === 'north') v.st.op = 0; st.all(); await st.sheetReady(); await wait(900); st.draw(); const ppi = w / 36; return (await st.composed(w, w / 6, null, { ...st.paintBack(true, 6000), x: 0, y: 10.75, ppi, kept: new Map(), room: 0 })).toDataURL('image/jpeg', .95); },
};
