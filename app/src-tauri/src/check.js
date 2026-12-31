(async () => {
  const which = 'WHICH', app = (line = '') => window.__TAURI__.core.invoke('checked', { line }), nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const say = (what, ok) => app(`${which}: ${what}: ${ok ? 'yes' : 'NO'}`), until = async (what, f) => { let ok; for (let i = 0; i < 150 && !(ok = await f()); i++) await nap(100); return say(what, ok); };
  const $ = (s) => document.querySelector(s), S = window.studio, items = () => S.doc.layers.flatMap((l) => l.items), photos = () => items().filter((o) => o.t === 'photo');
  const tray = () => document.querySelectorAll('.shot img').length, drawn = () => document.querySelectorAll('#marks image:not(.edge), #under image:not(.edge)').length;
  const on = async (e) => { await nap(300); e.click(); await nap(200); };
  const onSheet = (x, y) => { const r = $('#sheet').getBoundingClientRect(); return [r.x + r.width * x, r.y + r.height * y]; };
  const row = (k) => document.querySelector(`#shelf .cave[data-key^="${k}"]`), make = async () => { await on($('#shelf .add')); await on($('#fresh [value=yes]')); };
  addEventListener('error', (e) => app(`${which}: no mistake in the page (${e.message}): NO`)); addEventListener('unhandledrejection', (e) => app(`${which}: no mistake in the page (${e.reason}): NO`));
  try {
    if (!S) throw Error('the interface did not start');
    if ($('#hello').open) S.setSpace('bar'), $('#hello').close();
    if (which === 'sheet') {
      await say('drawn by the graphics card', S.gpu);
      const free = $('#called').getBoundingClientRect(); await app(`drag ${free.x + 20} ${free.y + 9} ${free.x + 40} ${free.y + 19}`); await say('the bar takes a drag for the window', !items().some((o) => o.t === 'rect') && $('#top').offsetHeight === 38);
      S.setTool('rect'); const n = items().length; await app(`drag ${onSheet(.2, .5).join(' ')} ${onSheet(.3, .6).join(' ')}`); await until('drawn with the mouse', () => items().length === n + 1);
      await app('key z'); await until('one step undone from the keyboard', () => items().length === n); await nap(500); await say('and only one', items().length === n);
      await app('key Z'); await until('and redone', () => items().length === n + 1);
      S.freeHere(S.sheets[0].doc.layers[0].items.find((o) => o.t === 'north').id); const north = items().find((o) => o.t === 'north'), at = () => S.toIn(S.cave.hi), was = at(); north.m = [0, 1, -1, 0, north.x + north.y, north.y - north.x]; S.setTool('select'); await say('the plan turns with its north arrow', Math.abs(S.doc.map.rot - Math.PI / 2) < 1e-6 && Math.abs(at()[0] - S.doc.map.x + was[1] - S.doc.map.y) < 1e-6);
      S.doc.guides.x.push(2); await say('a guide shows on the sheet', S.setTool('select') || !!document.querySelector('#marks path[d^="M2 "]')); S.doc.guides.x.pop();
      const text = S.whole(), kept = JSON.stringify(S.sheets); S.reset('Letter', 'Blank'); S.restore(text, null); await say('a project comes back the same', JSON.stringify(S.sheets) === kept);
      let e = ''; try { S.restore('{"sheets":[{"id":1,"doc":{}}]}'); } catch (x) { e = x.message; } await say('a damaged one is refused and the work stays', e && JSON.stringify(S.sheets) === kept);
      await on($('[title=Shelf]')); await until('shelf shown, asking for a name', () => $('#shelf').open && $('#typed')); $('#typed').value = 'Pat Reed'; await on($('#shelf .names .go'));
      await until('cave from the folder, with its length', () => /ft/.test(row('f:')?.textContent)); await on(row('f:')); await make();
      await until('drawn on a new sheet', () => !$('#shelf').open && S.scene.source.folder && S.scene.legs.length === 108); await until('kept in the sheets folder', () => S.file?.at === 'Home Cave.cavestudio');
      S.setTool('rect'); const m = items().length; await app(`drag ${onSheet(.2, .5).join(' ')} ${onSheet(.3, .6).join(' ')}`); await until('changed', () => items().length === m + 1); await on($('[title=Shelf]'));
      await until('its picture is on the shelf', () => $('#shelf .card img')?.naturalWidth > 300); await on($('#shelf .card')); await on($('#shelf footer .go')); await until('opened again with the change', () => !$('#shelf').open && items().length === m + 1);
      { await on($('#history')); await until('History lists the steps', () => S.steps.length > 2 && $('.steps button')); const now = JSON.stringify(S.sheets), n = S.steps.length, first = S.steps.find((x) => x.sheet != null); await S.lookAt(first); await until('an earlier step is on the page, beside now', () => S.bygone?.to === first.to && $('#cut') && JSON.stringify(S.sheets) !== now); S.leave(); await nap(500); await say('and now is as it was', JSON.stringify(S.sheets) === now && S.steps.length === n); await S.lookAt(first); await on($('#bring')); await until('restoring is one more step', () => !S.bygone && S.steps.length === n + 1); S.undo(); await nap(500); await say('and Undo takes it back', JSON.stringify(S.sheets) === now); await on($('#history')); await S.store(); }
      const sorted = (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x), had = S.sheets, all = sorted(had); await app('ruin'); await on($('[title=Shelf]')); await until('a ruined file is still on the shelf', () => $('#shelf .card img')?.naturalWidth > 300); await on($('#shelf .card')); await on($('#shelf footer .go')); await until('and opens with everything in it', () => !$('#shelf').open && S.sheets !== had && sorted(S.sheets) === all);
      { const kept = sorted(S.sheets); await S.store(); await on($('[title=Shelf]')); await until('on the shelf again', () => $('#shelf').open && $('#shelf .card img')); await app('wreck'); await S.shelf.load(); await until('a file that cannot be read has a line, with its picture and its cave marked', () => /could not be read/.test($('#shelf .note')?.textContent) && $('#shelf .note img') && $('#shelf .cave .bad') && !$('#shelf .card img')); await app('heal'); dispatchEvent(new Event('focus')); await until('a file that comes back loses its line by itself', () => !$('#shelf .note') && $('#shelf .card img')); await app('wreck'); await S.shelf.load(); await on($('#shelf .note button')); await until('Roll back opens it whole, with its history', () => !$('#shelf').open && S.steps.length > 1 && $('.steps button') && sorted(S.sheets) === kept); await on($('#history')); await on($('[title=Shelf]')); await until('and it is sound on the shelf', () => $('#shelf').open && $('#shelf .card img') && !$('#shelf .note')); await on($('#shelf .card')); await on($('#shelf footer .go')); await until('and opens as ever', () => !$('#shelf').open); }
      { const strip = () => !!$('#news .go')?.offsetParent, was = JSON.stringify(S.scene.legs), now = () => JSON.stringify(S.scene.legs); await nap(1500); await say('nothing new, no strip', !strip()); await app('cave half'); await nap(8000); await say('half a file is not offered', !strip() && now() === was); await app('cave new'); await until('a cave saved in CaveCAD is offered while it is open', strip); await say('with counts, and the sheet waits', /stations? (added|removed|moved)/.test($('#news').textContent) && now() === was); await on($('#news .go')); await until('and taken when asked', () => !strip() && now() !== was);
        S.setTool('select'); await nap(300); await on([...document.querySelectorAll('.checks button')][0]); await until('Check now says it is up to date', () => /^Up to date/.test($('.checks').textContent)); await S.store(); await on($('[title=Shelf]')); await until('the shelf', () => $('#shelf').open && $('#shelf .card img')); await say('no mark when nothing changed', !$('#shelf .top .go')); await app('cave old'); await S.shelf.load(); await on(row('f:')); await until('the shelf says what changed', () => /stations?/.test($('#shelf .news')?.textContent) && $('#shelf .top .go')); await on($('#shelf .top .go')); await until('and updates its sheets', () => !$('#shelf .top .go') && $('#shelf').open && $('#shelf .card')); await say('with the survey as it was at first', now() === was); }
    }
    if (which === 'server') {
      await say('signed out at first', !(await app()).signed_in);
      await on($('[title=Shelf]')); await until('asked to sign in', () => $('#sign')?.offsetParent); await on($('#sign'));
      await until('signed in', async () => (await app()).listed && row('s:'));
      await on(row('s:')); await make(); await until('cave drawn', () => S.scene.source.server && S.scene.legs.length === 108 && !$('#shelf').open); await until('the user button is on the sheet, connected', () => $('#top .user .ring') && S.user.state === 'Up to date' && S.user.account.me.email === 'owner@example.test');
      S.setTool('photo'); await until('photos shown, one not sent yet', () => tray() === 2 && document.querySelectorAll('.shot').length === 3);
      await on([...document.querySelectorAll('.shot')].find((b) => /HEIC/.test(b.title))); await app(`click ${onSheet(.15, .5).join(' ')}`);
      await until('photo placed on the sheet at print size', () => drawn() === 1 && photos()[0]?.at && photos()[0].face != null && S.width(photos()[0]) === 1024);
      const before = JSON.stringify(S.scene.legs); await app('server: ready for an edit');
      await until('change waiting', () => S.waiting && $('#news .go')?.offsetParent); await say('sheet left alone', JSON.stringify(S.scene.legs) === before);
      await nap(2000); await on($('#news .go')); await until('sheet updated on request, photo still there', () => JSON.stringify(S.scene.legs) !== before && $('#update').hidden && drawn() === 1);
      await until('two photos kept, each whole and small', async () => (await app()).kept >= 3 && tray() === 2);
      await app('server: ready for a removal'); await until('removed photo gone from the tray and this computer', async () => tray() === 1 && (await app()).kept === 2);
      await app('server: ready for its return'); await until('photo back', () => tray() === 2); await nap(600);
      await app('server: ready to lose the placed one'); await until('a placed photo stays when it leaves the cave', () => tray() === 1 && !S.photos.some((p) => /HEIC/.test(p.caption)) && drawn() === 1 && S.width(photos()[0]) === 1024);
      await S.store(); await on($('[title=Shelf]')); await until('on the shelf', () => $('#shelf .card img')); await app('forget pictures'); await on($('#shelf .card')); await on($('#shelf footer .go')); await until('and its file brings it along', () => !$('#shelf').open && drawn() === 1); await nap(600);
    }
    if (which === 'photos') {
      await on($('[title=Shelf]')); await until('the shelf', () => $('#shelf').open && $('#typed')); $('#typed').value = 'Pat Reed'; await on($('#shelf .names .go')); await until('both caves', () => document.querySelectorAll('#shelf .cave[data-key^="f:"]').length === 2);
      await on([...document.querySelectorAll('#shelf .cave[data-key^="f:"]')].find((r) => /Photo/.test(r.textContent))); await make(); await until('its sheet', () => !$('#shelf').open); S.setTool('photo'); await until('a photo CaveCAD keeps beside its cave', () => S.photos.length === 1 && tray() === 1);
      // noise is the largest a photo can be
      const c = Object.assign(document.createElement('canvas'), { width: 2400, height: 1600 }), g = c.getContext('2d'), d = g.createImageData(2400, 1600), made = []; for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = v; d.data[i + 1] = (v * 7) % 255; d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
      const shoot = async (n) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 300); g.fillStyle = '#000'; g.font = '200px sans-serif'; g.fillText(n, 20, 220); return new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', .8))], n + '.jpg', { type: 'image/jpeg' }); };
      for (let i = 0; i < 60; i++) made.push(await shoot('IMG_' + (100 + i))); let t = performance.now(); const time = (n) => app(`photos: ${n}: ${((performance.now() - t) / 1000).toFixed(1)} s, ${(made.reduce((a, f) => a + f.size, 0) / 1e6).toFixed(0)} MB`);
      await S.addShots(made, 'Summer trip'); await time('60 taken in'); await until('a folder of 60', () => tray() === 61); await time('and all shown');
      const drop = new DataTransfer(); drop.items.add(await shoot('Big wall')); const [x, y] = onSheet(.2, .7); $('#sheet').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: drop, clientX: x, clientY: y })); await until('one dropped on the sheet', () => drawn() === 1 && photos().length === 1);
      t = performance.now(); await S.store(); await time('stored'); await on($('[title=Shelf]')); await until('on the shelf', () => $('#shelf .card img')); await time('and on the shelf'); await app('forget pictures'); S.forget(); t = performance.now(); await on($('#shelf .card')); await on($('#shelf footer .go'));
      await until('all of them come back from the file', () => !$('#shelf').open && drawn() === 1 && tray() === 62 && S.album.length === 2); await time('opened');
      const broken = () => document.querySelectorAll('.shot .none svg').length, heal = made.concat(await shoot('Big wall 2')); await on($('[title=Shelf]')); await until('back on the shelf', () => $('#shelf .card img')); await app('spoil photos'); S.forget(); await on($('#shelf .card')); await on($('#shelf footer .go'));
      await until('broken photos show as broken, the sheets open', () => !$('#shelf').open && broken() > 20 && S.album.flatMap((f) => f.photos).length === 61); await until('and the rest are whole', () => broken() + tray() === 62 && tray() > 1); await app(`photos: ${broken()} broken, ${tray()} whole`); await S.store(); await say('it still saves', S.album.flatMap((f) => f.photos).length === 61);
      await S.addShots(heal.slice(0, 60), 'Summer trip'); await until('adding them again mends them', () => broken() <= 1 && tray() >= 61);
    }
    if (which === 'server-offline') {
      await until('sheet and its photo back without the server', () => S.scene.legs.length === 108 && S.scene.source.server && photos().length === 1 && drawn() === 1 && S.width(photos()[0]) === 1024);
      S.setTool('photo'); await until('kept photos shown', () => tray() === 1); await until('the user button says offline, and still who', () => /, Offline$/.test($('#top .user').title) && S.user.account.me.email === 'owner@example.test');
    }
    if (which === 'paint') {
      for (const l of await (async () => { /* PAINT */ })()) await app(l.startsWith('yes ') ? `${which}: ${l.slice(4)}: yes` : `${which}: ${l.slice(3)}: NO`);
      let v; for (let i = 0; i < 10 && !(Math.abs(v?.[0] - .75) < .01 && v[1] > .49 && v[2] < -.24); i++) { await app('pen 0.75 0.5 0.25'); await nap(150); v = S.penOf({ pointerType: 'mouse' }); } await say('a tablet pen reaches the page', Math.abs(v[0] - .75) < .01 && v[1] > .49 && v[2] < -.24);
    }
    if (which === 'scans') {
      const T = () => $('#trace').children, s = S.scene, [x, y] = s.stations[0].slice(1), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 900; c.height = 700; g.fillStyle = '#d8cfb6'; g.fillRect(0, 0, 900, 700); g.lineWidth = 6; g.strokeRect(200, 200, 400, 300);
      s.scans = ['here', 'lost'].map((n) => ({ id: 'map|' + n, page: `scans/${n}.png`, view: 'map', station: '', m: [.1, 0, 0, -.1, x - 40, y + 35], warp: null, trim: [[100, 100], [800, 100], [800, 600], [100, 600]], pins: [], clean: true, strength: .5, opacity: .5 }));
      S.doc.hand = true; S.all(); await until('a page that is not there says so', () => [...document.querySelectorAll('.scans small')].filter((e) => e.textContent === 'Not found').length === 2);
      const f = new File([await new Promise((ok) => c.toBlob(ok))], 'here.png'); await S.findPages([f]); await until('a page is cleaned, trimmed and laid down', () => T().length === 1 && T()[0].width > 100);
      const p = T()[0], at = (u, v) => [...p.getContext('2d').getImageData(Math.round(p.width * u), Math.round(p.height * v), 1, 1).data]; await say('paper goes clear, pencil stays', at(.5, .5)[3] < 20 && at(.143, .5)[3] > 100); await say('its copy is in the file', /^[0-9a-f]{64}$/.test(S.doc.pages['scans/here.png']?.sha));
      const b = p.getBoundingClientRect(), q = await S.composed(300, 200), r = q.getContext('2d').getImageData(0, 0, 300, 200).data; S.doc.trace = { on: false }; S.all(); const e = (await S.composed(300, 200)).getContext('2d').getImageData(0, 0, 300, 200).data; await say('it never prints', b.width > 20 && r.every((v, i) => Math.abs(v - e[i]) < 4));
    }
    if (which === 'bought') { // only in a build with the Debug menu
      const X = S.out, mark = () => !!$('#free'), clean = async (k) => { X.set('kind', k); X.set('dpi', 100); const H = X.host, was = H.outMarkup, shapes = H.outShapes; let own = 0; H.outMarkup = (t) => { own++; return was(t); }; H.outShapes = (t) => { own++; return shapes(t); }; await X.run(); H.outMarkup = was; H.outShapes = shapes; return X.ended?.show ? own > 0 : null; };
      await S.sheetReady(); await say('not bought at first: the sheet is marked', mark());
      await app('bought yes'); await until('bought: the mark goes at once', () => !mark()); X.open(); await until('the export screen is ready', () => X.ready); for (const k of ['PDF', 'SVG']) await say(`bought ${k}: words and lines of its own`, await clean(k) === true);
      await app('bought no'); for (const k of ['PDF', 'SVG']) await say(`not bought ${k}: one marked picture`, await clean(k) === false); X.close(); await until('not bought again: the mark is back', mark);
    }
    if (which === 'export') {
      S.reset('Tabloid', 'Stacked profile sheet'); await S.sheetReady(); const pro = items().find((o) => o.t === 'profile'), press = async (x, y) => app(`click ${onSheet(x / S.doc.W, y / S.doc.H).join(' ')}`), ropes = () => items().filter((o) => o.t === 'rope'), men = () => items().filter((o) => o.t === 'caver');
      let r; for (let i = -4; i <= 4 && !r; i++) { S.setTool('rope'); S.all(); await press(pro.x + i * .8, pro.y); await nap(120); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await nap(120); r = ropes().find((o) => o.pro); }
      await say('a rope hangs in the profile', !!r && document.querySelectorAll(`#sheet [data-id="${r?.id}"] .cord path`).length > 1); if (r) S.sel = [r.id]; S.all();
      S.setTool('caver'); S.all(); const tiles = [...document.querySelectorAll('.pose')].map((b) => b.title); await say('the poses are there', tiles.length > 15);
      for (const t of tiles) { S.setTool('caver'); S.all(); const b = [...document.querySelectorAll('.pose')].find((v) => v.title === t), n = men().length; if (!b.classList.contains('on')) b.click(); await press(pro.x, pro.y); await until(`pose: ${t}`, () => men().length > n && men().every((m) => document.querySelector(`#sheet [data-id="${m.id}"] :is(path, image)`))); S.undo(); }
      const X = S.out; X.open(); await until('the export screen is ready', () => X.ready);
      for (const k of ['PDF', 'PNG', 'JPEG', 'TIFF', 'SVG']) { X.set('kind', k); X.set('dpi', 150); const t = performance.now(); await X.run(); await say(`${k} written in ${Math.round(performance.now() - t)} ms`, X.ended?.show || !(await app(`export: ${X.ended?.t}`))); }
      X.close();
    }
    if (which === 'server-again') {
      await on($('[title=Shelf]')); await until('still signed in', async () => (await app()).signed_in && $('#shelf .user')); await on($('#shelf .user')); await say('and can sign out', $('#usermenu .sign')?.textContent === 'Sign out'); await on($('#usermenu .sign'));
      await until('signed out, copies gone', async () => { const f = await app(); return !f.signed_in && !f.copies; }); await say('the artwork stays', photos().length === 1);
    }
  } catch (e) { await app(`${which}: ran to the end (${e.stack || e}): NO`); }
  await app('done');
})();
