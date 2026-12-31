// Makes a video of one of the website's big-room scenes, framed on its wall, every frame drawn in turn so none is dropped.
// node video.mjs <survey|climb> <out.mp4> [from s] [to s]   Needs the site served on 127.0.0.1:8792, Chrome and ffmpeg.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os';
const [scene, out, from = '0', to = ''] = process.argv.slice(2), FPS = 60, W = 2560, H = 1440, WIDE = 1120, PARTS = 4, nap = (n) => new Promise((r) => setTimeout(r, n)), T = fs.mkdtempSync(os.tmpdir() + '/video-');
const done = (p, name) => new Promise((ok, no) => p.on('close', (code) => code ? no(new Error(`${name} stopped with ${code}`)) : ok()));

/** Chrome with the page open and only the framed picture on the wall */
const open = async (k) => {
  const port = 9900 + k + (process.pid % 300) * 4, p = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--user-data-dir=${T}/chrome${k}`, `--remote-debugging-port=${port}`, '--no-first-run', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' }); let t;
  for (let i = 0; i < 60 && !t; i++) { await nap(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((v) => v.type === 'page'); } catch {} }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r); let n = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m); };
  const say = (method, params = {}) => new Promise((ok, no) => { wait.set(++n, (m) => m.error ? no(new Error(m.error.message)) : ok(m.result)); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (js) => { const r = await say('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await say('Page.enable'); await say('Emulation.setDeviceMetricsOverride', { width: W / 2, height: H / 2, deviceScaleFactor: 2, mobile: false }); await say('Page.navigate', { url: `http://127.0.0.1:8792/site/index.html?scene=${scene}` }); await nap(1500);
  const all = await run(`
    const box = document.querySelector('img[data-cavers=shaft]').closest('.live'), b = box.closest('button'), f = b.closest('figure'); f.querySelector('figcaption').remove(); document.body.replaceChildren(f);
    document.head.append(Object.assign(document.createElement('style'), { textContent: 'html,body{height:100%;overflow:hidden}body{display:grid;place-content:center}.hang button{padding:12px!important}.mat{padding:26px!important}.live{width:${WIDE}px}' }));
    const L = (await import('/site/cavers.js')).live; for (let i = 0; i < 100; i++) { window.S = [...L.scenes].find((s) => s.act?.team); if (window.S) break; await new Promise((r) => setTimeout(r, 100)); }
    await box.querySelector('img').decode(); await document.fonts.ready; await new Promise((r) => setTimeout(r, 400)); L.at = 0; window.L = L; box.querySelector('canvas').style.visibility = 'hidden'; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return S.act.all;`);
  const wall = (await say('Page.captureScreenshot', { format: 'png' })).data;
  await run(`const i = new Image(); i.src = 'data:image/png;base64,${wall}'; await i.decode(); const C = document.querySelector('.live canvas'), r = C.getBoundingClientRect(), O = Object.assign(document.createElement('canvas'), { width: ${W}, height: ${H} }), c = O.getContext('2d', { alpha: false }); if (i.width !== ${W} || C.width !== ${WIDE * 2}) throw new Error('wrong size ' + i.width + ' ' + C.width);
    const X = Math.round(r.x * 2), Y = Math.round(r.y * 2); window.frame = (t) => { L.at = t; S.paint(t); c.drawImage(i, 0, 0); c.drawImage(C, X, Y); return new Promise((ok) => O.toBlob(ok, 'image/jpeg', 1)); };`);
  return { run, all, close: () => { ws.close(); p.kill(); } };
};

const part = async (k) => {
  const page = await open(k);
  try {
    const first = Math.round(+from * FPS), last = Math.round((to ? +to : page.all) * FPS), a = first + Math.round((last - first) * k / PARTS), b = first + Math.round((last - first) * (k + 1) / PARTS);
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-vf', 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-threads', '2', '-preset', 'medium', '-crf', '14', '-g', FPS / 2, '-bf', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', `${T}/${k}.mp4`].map(String), { stdio: ['pipe', 'inherit', 'inherit'] }), end = done(ff, 'ffmpeg');
    const door = http.createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', '*'); q.pipe(ff.stdin, { end: false }); q.on('end', () => r.end()); }); await new Promise((r) => door.listen(0, '127.0.0.1', r));
    // the next frame is drawn while the last one is on its way
    for (let i = a; i < b; i += 300) { await page.run(`let sent; for (let i = ${i}; i < ${Math.min(b, i + 300)}; i++) { const f = await frame(i / ${FPS}); await sent; sent = fetch('http://127.0.0.1:${door.address().port}', { method: 'POST', body: new Blob([f], { type: 'text/plain' }) }).then((r) => r.text()); } await sent;`); console.log(`part ${k}: ${Math.min(b, i + 300) - a} of ${b - a}`); }
    ff.stdin.end(); await end; door.close(); door.closeAllConnections();
  } finally { page.close(); }
};
try {
  await Promise.all(Array.from({ length: PARTS }, (_, k) => part(k))); fs.writeFileSync(`${T}/list`, Array.from({ length: PARTS }, (_, k) => `file '${T}/${k}.mp4'\n`).join(''));
  await done(spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${T}/list`, '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' }), 'ffmpeg');
} finally { await nap(400); fs.rmSync(T, { recursive: true, force: true }); }
process.exit(0);
