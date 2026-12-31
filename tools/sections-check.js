// Tries in the browser, at ?sample=project, that a new Cross sections sheet fills itself, also in a cave of four short
// shots. Run it as tools/history-check.js is run. Every line should say yes.
const S = window.studio, $ = (s) => document.querySelector(s), out = [], say = (n, ok) => out.push(`${ok ? 'yes' : 'NO'} ${n}`);
const count = () => S.doc.layers.flatMap((l) => l.items).filter((o) => o.t === 'section').length;
const make = async (start) => { $('#ft').value = 'Cross sections'; $('#fc').value = start; $('#fs').value = 'Arch D'; $('#fresh').returnValue = 'yes'; $('#fresh').dispatchEvent(new Event('close')); await new Promise((f) => setTimeout(f, 400)); return count(); };
say('widest places in a long cave', await make('Widest places') === 6);
const p = JSON.parse(S.whole()), at = [[0, 0, 0, 3], [-9, 26, 0, 11], [-9, 37, -2, 10], [-26, 54, -2, 5], [-28, 68, -9, 2]];
p.scene.legs = at.slice(1).map((b, i) => [...at[i], ...b]); p.scene.sections = []; p.sheets = p.sheets.filter((s) => s.common || !s.doc.grid); p.on = p.sheets.find((s) => !s.common).id;
await S.restore(JSON.stringify(p), null);
say('four short shots, nothing drawn in CaveCAD', await make('Sections drawn in CaveCAD') >= 2);
say('again when another sheet has those places', await make('Widest places') >= 2);
say('nothing when nothing is asked for', await make('Nothing') === 0);
out
