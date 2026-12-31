// Makes the website's maps from the app's own drawing: the made-up cave `deep` of caves.py, each map its own sheet, look and paper. Runs inside the app page at ?sample=<from>&cave=deep; see maps.sh.
const st = studio, wait = (ms) => new Promise((r) => setTimeout(r, ms)), turn = Math.PI / 180;
const LOOK = { 'Ink and wash': [1, .75, .8, 1], Watercolour: [.7, .95, .75, 1], Expedition: [.95, .9, .8, 1], Lamplight: [.6, 1, .9, 1] };
const each = (f) => st.doc.layers.forEach((l) => { l.items = l.items.filter(f); }), all = (d = st.doc) => d.layers.flatMap((l) => l.items), shared = () => st.sheets.find((s) => s.common).doc, layer = (n) => st.doc.layers.find((l) => l.n === n).items;
const at = (i) => st.scene.stations[i].slice(1); let id = 9000;
const dress = (look, back, map = {}) => { const M = st.doc.map; M.look = look; M.s = [...LOOK[look]]; Object.assign(M, map); st.doc.back = back; };
/** only these words of the survey stay; no list of notes and no pointers over the cave */
const words = (...keep) => { st.doc.cad.auto = false; each((o) => o.t !== 'cad' || keep.includes(o.ref)); };
const north = (x, y, look, size) => { for (const o of all(shared())) if (o.t === 'north') Object.assign(o, { x, y, look, mag: false }, size ? { size } : {}); };
const floor = (i, r, kind, density = 1) => { const [x, y] = at(i); layer('Cave map').push({ id: id++, t: 'floor', kind, p: [[x, y]], r, density, seed: i * 7919 }); };
const start = async (size, tpl) => { [...document.querySelectorAll('dialog button')].find((b) => /Toolbox/.test(b.textContent))?.click(); st.scene.lines = []; if (tpl) st.reset(size, tpl); await st.sheetReady(); };
const done = async (w) => { st.all(); st.fit(); await st.sheetReady(); await wait(900); st.draw(); const { W, H } = st.doc; return (await st.composed(w, Math.round(w * H / W))).toDataURL('image/jpeg', .95); };
/** the sheet stood upright, as the Page panel does it */
const upright = async () => { const b = [...document.querySelectorAll('button')].find((v) => v.textContent === 'Portrait'); if (!b) throw Error('No Portrait button'); b.click(); await st.sheetReady(); };
const plain = () => { for (const o of all(shared())) if (o.key === 'sheet' || o.key === 'number') o.st.op = 0; };
const lens = (i, half, size, x, y) => layer('Cave map').push({ id: id++, t: 'detail', round: true, c: at(i).slice(0, 2), half, size, x, y });
/** the big rooms: the widest places, as numbers of stations */
const halls = () => { const L = new Map(); for (const l of st.cave.legs) for (const [p, r] of [[l.a, l.ra], [l.b, l.rb]]) if (r > 12.5) { const i = st.scene.stations.findIndex((v) => Math.hypot(v[1] - p[0], v[2] - p[1], v[3] - p[2]) < .1); if (i > 8) L.set(i, r); } return [...L].sort((a, b) => b[1] - a[1]); };
const debris = () => halls().slice(0, 6).forEach(([i, r], n) => floor(i, r * .85, n % 3 === 2 ? 'Sand' : 'Breakdown', n ? .8 : 1));
/** the profile's middle at x, y */
const middle = async (o, x, y) => { for (let n = 0; n < 2; n++) { st.all(); await st.sheetReady(); st.draw(); const b = document.querySelector(`[data-id="${o.id}"]`).getBBox(); o.x += x - b.x - b.width / 2; o.y += y - b.y - b.height / 2; } };
const noNorth = () => { for (const v of all(shared())) if (v.t === 'north') v.st.op = 0; };
export const MAPS = {
  ink: async (w) => { await start('Arch D', 'Salon'); dress('Ink and wash', { paper: 'Plain' }, { ratio: 300, x: 18.2, y: 12.8 }); words(); debris(); lens(halls().filter(([, r]) => r > 20).sort((a, b) => at(a[0])[2] - at(b[0])[2])[0][0], 34, 68 * 12 / 125, 27.6, 1.9); north(3.8, 17.6, 'Fine'); plain(); return done(w); },
  water: async (w) => { await start(); await upright(); dress('Watercolour', { paper: 'Watercolour paper' }, { rot: 90 * turn, x: 8.6, y: 18.6, ratio: 400 }); words(); debris(); for (let i = st.sheets.length; i--;) if (st.sheets[i].n === 'Photos') st.sheets.splice(i, 1); for (const o of all()) if (o.t === 'bar') Object.assign(o, { x: 13, y: 32.8 }); const P = all().filter((o) => o.t === 'photo'); [[17.6, 9.4, 4.4], [16.4, 16.6, 5.6], [16.4, 22.8, 5.6]].forEach(([x, y, k], i) => { const o = P[i], tall = i ? k * .75 : k * 4 / 3; if (o) Object.assign(o, { x, y, h: tall, w: k, tie: 'None', round: false }); }); north(32.2, 4.4, 'Rose', 3.4); plain(); return done(w); },
  expedition: async (w) => { await start('Arch D', 'Salon'); dress('Expedition', { paper: 'Folded map', age: .35, folds: 1 }, { rot: -8 * turn, ratio: 300, x: 18.2, y: 12.4, topo: { on: true, op: .55, every: 10, colour: '#8a5a34', whole: true } }); words(); debris(); north(4, 16.8, 'Star'); plain(); return done(w); },
  night: async (w) => { await start('Arch D', 'Salon with profile'); dress('Lamplight', { paper: 'Night', edge: .4 }, { ratio: 600, x: 24.6, y: 5.6 }); words(); debris(); const o = all().find((v) => v.t === 'profile'); o.ratio = 600; o.scale.step = 50; await middle(o, 17, 15.6); north(4.2, 6.6, 'Needle', 3); plain(); return done(w); },
  blueprint: async (w) => { await start('Arch D', 'Salon'); await upright(); dress('Ink and wash', { paper: 'Blueprint', pattern: 'Grid', patOp: .28 }, { rot: 90 * turn, x: 12, y: 18.4, ratio: 360 }); words(); debris(); for (const o of all()) if (o.t === 'bar') Object.assign(o, { x: 13, y: 32.8 }); north(32.6, 4.2, 'Plain', 3); plain(); return done(w); },
  /** the whole sheet the big room is a close-up of, and where on it that is, in parts of its width and height */
  rows: async (w) => { [...document.querySelectorAll('dialog button')].find((b) => /Toolbox/.test(b.textContent))?.click(); await st.sheetReady(); const o = all().find((v) => v.t === 'caver'), pro = all().find((v) => v.t === 'profile'); st.sel = []; pro.y -= .95; st.all(); await st.sheetReady(); const { W, H } = st.doc, box = [(o.x - 1.15) / W, (o.y - .98) / H, 3 / W, 1.35 / H]; each((v) => v !== o); words(); plain(); return box.map((v) => v.toFixed(5)).join() + ' ' + await done(w); },
  /** the profile on a smaller sheet, 24 × 18 in */
  profile: async (w) => { await start('Arch C', 'Salon with profile'); dress('Expedition', { paper: 'Parchment', age: .3 }, { off: true }); words(); const o = all().find((v) => v.t === 'profile'); o.ratio = 720; o.scale.step = 50; await middle(o, 11.8, 9.4); noNorth(); plain(); return done(w); },
};
