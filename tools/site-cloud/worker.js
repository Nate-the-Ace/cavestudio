// cavestudio.app on Cloudflare. The pages in site/ are served as they are; only /tell-me comes here. It keeps the addresses of people who want one email when CaveStudio is out, in a private database.
const THANKS = 'Thank you! You will hear from us when it is out.', LATER = 'That did not go through. Please try again later.', MOST = 500; // new addresses a day: more is a flood, not cavers
const safe = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" };

const tellMe = async (request, env) => {
  const url = new URL(request.url), json = (request.headers.get('Accept') || '').includes('application/json');
  const say = (ok, text, status = 200) => json ? Response.json({ ok, say: text }, { status, headers: safe })
    : new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>CaveStudio</title><p style="font:18px sans-serif;margin:3em">${text} <a href="/">CaveStudio</a></p>`, { status, headers: { ...safe, 'Content-Type': 'text/html; charset=utf-8' } });
  if (request.method !== 'POST') return new Response(null, { status: 302, headers: { ...safe, Location: '/' } });
  const from = request.headers.get('Origin'); if (from && from !== url.origin) return say(false, 'That did not go through. Please try again.', 403);
  if (+(request.headers.get('Content-Length') || 0) > 4000) return say(false, LATER, 413);
  let form; try { form = await request.formData(); } catch { return say(false, LATER, 400); }
  if (form.get('website')) return say(true, THANKS); // only machines fill that in
  const given = form.get('email'), mail = typeof given === 'string' ? given.trim().toLowerCase() : '';
  // a first letter that a spreadsheet would take for a formula is refused
  if (mail.length > 200 || !/^[a-z0-9_][a-z0-9._%+'-]*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(mail) || mail.includes('..')) return say(false, 'That does not look like an email address.', 422);
  try {
    const now = new Date().toISOString(), done = await env.LIST.prepare("INSERT INTO addresses (email, at) SELECT ?1, ?2 WHERE (SELECT count(*) FROM addresses WHERE at >= ?3) < ?4 ON CONFLICT (email) DO NOTHING").bind(mail, now, now.slice(0, 10), MOST).run();
    if (!done.meta.changes && !await env.LIST.prepare('SELECT 1 AS here FROM addresses WHERE email = ?1').bind(mail).first()) return say(false, 'Too many today. Please try again tomorrow.', 429);
  } catch (e) { console.error('tell-me', e.message); return say(false, LATER, 500); }
  return say(true, THANKS); // the same whether known or not: nobody can ask who is on the list
};

export default { fetch: (request, env) => new URL(request.url).pathname === '/tell-me' ? tellMe(request, env) : env.ASSETS.fetch(request) };
