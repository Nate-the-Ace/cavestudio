// Tries the email form without Cloudflare: node tools/site-cloud/test.mjs
import { DatabaseSync } from 'node:sqlite'; import fs from 'node:fs'; import assert from 'node:assert/strict'; import worker from './worker.js';
const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(new URL('schema.sql', import.meta.url), 'utf8')); let broken = false;
const LIST = { prepare: (sql) => ({ bind: (...v) => { const s = db.prepare(sql); return { run: async () => { if (broken) throw new Error('down'); return { meta: { changes: Number(s.run(...v).changes) } }; }, first: async () => s.get(...v) ?? null }; } }) }, env = { LIST, ASSETS: { fetch: async () => new Response('page') } };
const post = async (fields, { origin = 'https://cavestudio.app', accept = 'application/json', path = '/tell-me' } = {}) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.append(k, v); const r = await worker.fetch(new Request('https://cavestudio.app' + path, { method: 'POST', body: f, headers: { Accept: accept, ...(origin ? { Origin: origin } : {}) } }), env); return { code: r.status, text: await r.text(), type: r.headers.get('Content-Type') }; }, count = () => db.prepare('SELECT count(*) AS n FROM addresses').get().n;
assert.equal((await post({ email: ' Caver@Example.com ', website: '' })).code, 200); assert.equal(db.prepare('SELECT email FROM addresses').get().email, 'caver@example.com');
const first = await post({ email: 'new@example.com' }), again = await post({ email: 'new@example.com' }); assert.deepEqual(first, again); assert.equal(count(), 2);
for (const bad of ['', 'x', 'a@b', '=cmd@example.com', '+a@example.com', '-a@example.com', '@example.com', 'a b@example.com', 'a@-x.com', 'a..b@example.com', '<b>@example.com', 'a'.repeat(200) + '@example.com', 'a@example.com\nb@example.com']) assert.equal((await post({ email: bad })).code, 422, bad);
for (const good of ["o'neil@example.co.uk", 'a.b+cave@mail.example.org', '1x@example.app']) assert.equal((await post({ email: good })).code, 200, good);
let n = count(); assert.equal((await post({ email: 'bot@example.com', website: 'x' })).code, 200); assert.equal(count(), n);
assert.equal((await post({ email: 'far@example.com' }, { origin: 'https://evil.example' })).code, 403); assert.equal(count(), n);
const page = await post({ email: 'plain@example.com' }, { accept: 'text/html', origin: '' }); assert.match(page.type, /html/); assert.match(page.text, /Thank you/);
assert.equal((await worker.fetch(new Request('https://cavestudio.app/tell-me'), env)).status, 302); assert.equal(await (await worker.fetch(new Request('https://cavestudio.app/'), env)).text(), 'page');
const put = db.prepare('INSERT INTO addresses VALUES (?, ?)'); for (let i = count(); i < 500; i++) put.run(`f${i}@example.com`, new Date().toISOString());
assert.equal((await post({ email: 'late@example.com' })).code, 429); assert.equal((await post({ email: 'new@example.com' })).code, 200); assert.equal(count(), 500);
broken = true; const down = await post({ email: 'z@example.com' }); assert.equal(down.code, 500); assert.ok(!/down/.test(down.text)); console.log('email form: all good');
