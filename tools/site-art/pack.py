"""Turns what art.js made into the site's pictures and site/cavers.json. python3 pack.py <folder with shaft.txt and sections.txt> <site folder>"""
import base64, collections, json, subprocess, sys, tempfile, os
src, site = sys.argv[1:]; out = {}; tmp = tempfile.mkdtemp()
def raw(u, name): p = f'{tmp}/{name}'; open(p, 'wb').write(base64.b64decode(u.split(',')[1])); return p
def webp(p, name, *a): subprocess.run(['cwebp', '-quiet', *a, p, '-o', f'{site}/img/{name}.webp'], check=True)
def rooms(p, w, h, seed):
    """the passage around a spot: for every column its roof and floor, found by filling up to the dark line"""
    g = subprocess.run(['magick', p, '-colorspace', 'Gray', '-depth', '8', 'gray:-'], capture_output=True, check=True).stdout
    seen = bytearray(w * h); q = collections.deque([seed[1] * w + seed[0]]); top, low = {}, {}
    while q:
        i = q.pop()
        if seen[i] or g[i] < 72: continue
        seen[i] = 1; x, y = i % w, i // w; top[x] = min(y, top.get(x, y)); low[x] = max(y, low.get(x, y))
        if x: q.append(i - 1)
        if x < w - 1: q.append(i + 1)
        if y: q.append(i - w)
        if y < h - 1: q.append(i + w)
    assert len(top) < w * .95 and len(top) > w * .3, 'the filling leaked or found nothing'
    xs = sorted(top)[::12]; return [[x, top[x], low[x]] for x in xs]
for n, wide, frame in (('shaft', 2400, 0), ('sections', 2400, 0)):
    t = open(f'{src}/{n}.txt').read(); d = json.JSONDecoder().raw_decode(t[t.index('{'):])[0]; k = d['data']; sheet = raw(d['sheet'], n + '.jpg')
    if n == 'shaft': x, y = k.pop('spot'); k['rooms'] = rooms(sheet, k['w'], k['h'], (round(x), round(y - k['foot'] * 3)))
    webp(sheet, n, '-q', '82', '-resize', str(wide), '0'); webp(raw(d['strip'], n + '.png'), n + '-cavers', '-q', '80', '-alpha_q', '90')
    for i, u in d['head'].items(): webp(raw(u, f'head{i}.png'), f'head-{i}', '-q', '85')
    out[n] = k
    if 'climb' in d: webp(raw(d['climb']['strip'], 'climb.png'), 'climb-cavers', '-q', '80', '-alpha_q', '90'); out['climb'] = d['climb']['data']
json.dump(out, open(f'{site}/cavers.json', 'w'), separators=(',', ':'))
