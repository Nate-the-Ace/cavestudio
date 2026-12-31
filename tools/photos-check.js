// Tries in the browser, at ?sample=project, adding photos and folders of one's own. Run it as tools/history-check.js is
// run. Every line should say yes.
const S = window.studio, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], out = [], say = (n, ok) => out.push(`${ok ? 'yes' : 'NO'} ${n}`), nap = (t) => new Promise((r) => setTimeout(r, t));
const until = async (n, f) => { for (let i = 0; i < 60; i++) { if (f()) return say(n, true); await nap(100); } say(n, false); };
const picture = async (name, tone) => { const c = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), g = c.getContext('2d'); g.fillStyle = `hsl(${tone} 50% 45%)`; g.fillRect(0, 0, 800, 600); g.fillStyle = '#fff'; g.font = '90px sans-serif'; g.fillText(name, 60, 320); return new File([await new Promise((r) => c.toBlob(r, 'image/jpeg'))], name + '.jpg', { type: 'image/jpeg' }); };
const mine = () => S.album.flatMap((f) => f.photos), placed = () => S.doc.layers.flatMap((l) => l.items).filter((o) => o.t === 'photo'), heads = () => $$('.shots h6').map((h) => h.textContent), menu = async (e) => { e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await nap(50); return $('#tabmenu:popover-open button'); };
S.go(S.sheets.find((s) => !s.common).id); const before = placed().length;
const files = []; for (let i = 0; i < 40; i++) files.push(await picture('IMG_' + (100 + i), i * 9));
await S.addShots(files, 'Summer trip'); say('a folder of 40 under its own heading', heads().includes('Summer trip (40)')); await until('their pictures come', () => $$('.shots .shot img').length >= 40);
await S.addShots(files.slice(0, 3), 'Summer trip'); say('the same folder again adds nothing', mine().length === 40);
const drop = new DataTransfer(); drop.items.add(await picture('Big wall', 200)); const r = $('#sheet').getBoundingClientRect();
$('#sheet').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: drop, clientX: r.left + r.width * .2, clientY: r.top + r.height * .7 }));
await until('one dropped on the sheet lies there', () => placed().length === before + 1); say('and in the panel, with its name', heads()[0] === 'Added (1)' && mine()[0].caption === 'Big wall');
$$('.shots h6').find((h) => /Summer/.test(h.textContent)).click(); await nap(50); say('a folder folds', !$$('.shot').some((b) => /IMG_1/.test(b.title)) && heads().includes('Summer trip (40)')); $$('.shots h6').find((h) => /Summer/.test(h.textContent)).click();
await nap(100); $$('.shot').find((b) => /IMG_105/.test(b.title)).click(); await nap(50); const pick = $('.at select'); pick.value = S.scene.stations[12][0]; pick.dispatchEvent(new Event('change')); say('a station from the list', mine().find((p) => p.name === 'IMG_105').station === S.scene.stations[12][0]);
$$('.shot').find((b) => /Big wall/.test(b.title)).click(); await nap(50); $('.at .b').click(); await nap(50); const s = S.cave && S.scene.stations[30], q = S.toIn(s.slice(1)), R = $('#sheet').getBoundingClientRect(), z = R.width / S.doc.W, at = { bubbles: true, cancelable: true, clientX: R.left + q[0] * z, clientY: R.top + q[1] * z, pointerId: 1 };
$('#sheet').dispatchEvent(new PointerEvent('pointerdown', at)); await nap(80); say('a station clicked on the plan, on the sheet too', mine()[0].station === s[0] && placed().at(-1).station === s[0]);
const del = await menu($$('.shot').find((b) => /Big wall/.test(b.title))); say('Delete is all its menu has', del?.textContent === 'Delete' && $$('#tabmenu button').length === 1); del?.click(); await nap(80); say('deleted from the panel, still on the sheet', !mine().some((p) => p.name === 'Big wall') && placed().length === before + 1);
S.undo(); await nap(80); say('undo brings it back', mine().some((p) => p.name === 'Big wall'));
(await menu($$('.shots h6').find((h) => /Summer/.test(h.textContent))))?.click(); await nap(80); say('a whole folder deleted', S.album.length === 1);
S.undo(); const text = S.whole(); await S.restore(text, null); say('all there after opening again', mine().length === 41 && placed().length >= 1);
out
