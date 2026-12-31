// The cave, drawn by the app's own ink.wgsl.
export const PIECES = 8; const CELL = 20, REACH = 20, MOST = 1e6; // squares are 20 ft, or larger when a cave is so spread out that it would take too many
export const LOOKS = {
  'Ink and wash': [[250,248,242],[24,26,29],[138,154,168],[190,196,198],[234,226,208],1,.75,.8],
  Watercolour: [[252,248,239],[58,44,40],[56,112,142],[160,174,130],[232,166,96],.7,.95,.75],
  Expedition: [[233,216,180],[60,38,22],[164,128,86],[196,164,118],[226,202,154],.95,.9,.8],
  Lamplight: [[15,18,21],[242,218,176],[104,58,34],[186,120,66],[252,202,122],.6,1,.9],
};
const len = (v) => Math.hypot(...v), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < .01);
function bend(legs) {
  const out = [], ends = new Map(), key = (p) => p.map((v) => Math.round(v * 100)).join(); for (const l of legs) for (const p of [l.a, l.b]) { const k = key(p); if (!ends.has(k)) ends.set(k, new Set()); ends.get(k).add(l); }
  legs.forEach((l) => {
    const run = l.b.map((v, k) => v - l.a[k]), long = len(run);
    const beyond = (p) => { const f = [...ends.get(key(p))].filter((m) => m !== l); return f.length === 1 ? (near(f[0].a, p) ? f[0].b : f[0].a) : null; };
    const lean = (o, from, sign) => { if (!o) return run; const n = o.map((v, k) => (v - from[k]) * sign), nl = Math.max(len(n), 1e-3), s = run.map((v, k) => v / Math.max(long, 1e-3) + n[k] / nl), sl = len(s); return sl < .5 ? run : s.map((v) => v / sl * long); };
    const s = lean(beyond(l.a), l.a, -1), e = lean(beyond(l.b), l.b, 1);
    const at = (n) => { const t = n / PIECES, t2 = t * t, t3 = t2 * t; return { p: l.a.map((v, k) => v * (2 * t3 - 3 * t2 + 1) + s[k] * (t3 - 2 * t2 + t) + l.b[k] * (3 * t2 - 2 * t3) + e[k] * (t3 - t2)), r: l.ra + (l.rb - l.ra) * t2 * (3 - 2 * t) }; };
    for (let n = 0; n < PIECES; n++) { const a = at(n), b = at(n + 1); out.push({ a: a.p, ra: a.r, b: b.p, rb: b.r }); }
  });
  return out;
}
export class Cave {
  constructor(rows) {
    let last = [0, 0, 0, 1]; rows = rows.map((r) => { const ok = r.length > 7 && r.every(Number.isFinite); if (!ok) return [...last, ...last]; last = r.slice(4, 8); return r; }); // a leg without real numbers takes no room but keeps its place in the count
    this.base = bend(rows.map((r) => ({ a: r.slice(0, 3), ra: r[3], b: r.slice(4, 7), rb: r[7] })));
    const far = (f, from) => [0, 1, 2].map((k) => this.base.reduce((m, l) => f(m, l.a[k], l.b[k]), from));
    this.lo = far(Math.min, Infinity); this.hi = far(Math.max, -Infinity);
    this.mid = [0, 1].map((k) => (this.lo[k] + this.hi[k]) / 2);
    this.shape([]);
  }
  /** walls: [{p:[x,y,z], by, reach}] each widens or narrows the passage around a point */
  shape(walls) {
    const r = (p, r0) => Math.max(.7, r0 + walls.reduce((s, w) => s + w.by * Math.exp(-((len(p.map((v, k) => v - w.p[k])) / Math.max(w.reach, Math.abs(w.by) * 1.5)) ** 2)), 0));
    this.legs = this.base.map((l) => ({ ...l, ra: r(l.a, l.ra), rb: r(l.b, l.rb) }));
    const far = REACH + this.legs.reduce((m, l) => Math.max(m, l.ra, l.rb), 0);
    this.origin = [this.lo[0] - far, this.lo[1] - far]; { const [w, h] = [0, 1].map((k) => this.hi[k] + far - this.origin[k]); this.cell = Math.max(CELL, Math.sqrt(w * h / MOST), w / MOST, h / MOST); } const C = this.cell; this.dims = [0, 1].map((k) => Math.max(1, Math.ceil((this.hi[k] + far - this.origin[k]) / C)));
    const [w, h] = this.dims, cells = Array.from({ length: w * h }, () => []);
    this.legs.forEach((l, i) => { // each passage goes into the squares around it
      const near = Math.max(l.ra, l.rb) + REACH + C * .708, [[x0, x1], [y0, y1]] = [0, 1].map((k) => [Math.max(0, Math.floor((Math.min(l.a[k], l.b[k]) - near - this.origin[k]) / C)), Math.min(this.dims[k] - 1, Math.floor((Math.max(l.a[k], l.b[k]) + near - this.origin[k]) / C))]);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.on(l, [this.origin[0] + (x + .5) * C, this.origin[1] + (y + .5) * C]).dist < near) cells[y * w + x].push(i);
    });
    this.starts = [0]; this.items = []; for (const c of cells) { for (const i of c) this.items.push(i); this.starts.push(this.items.length); }
    this.fresh = true;
  }
  on(l, p) { const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * dx + (p[1] - l.a[1]) * dy) / Math.max(dx * dx + dy * dy, 1e-6))); return { t, dist: Math.hypot(p[0] - l.a[0] - dx * t, p[1] - l.a[1] - dy * t) }; }
  /** nearest passage: d below zero is inside. The highest passage wins where several lie under the point. */
  at(p) {
    const x = Math.floor((p[0] - this.origin[0]) / this.cell), y = Math.floor((p[1] - this.origin[1]) / this.cell);
    if (x < 0 || y < 0 || x >= this.dims[0] || y >= this.dims[1]) return null;
    let best = null; const k = y * this.dims[0] + x;
    for (let i = this.starts[k]; i < this.starts[k + 1]; i++) {
      const l = this.legs[this.items[i]], { t, dist } = this.on(l, p), r = l.ra + (l.rb - l.ra) * t, q = { d: dist - r, r, p: l.a.map((v, j) => v + (l.b[j] - v) * t) };
      if (!best || (q.d < 0 && (best.d >= 0 || q.p[2] > best.p[2] + 6 || (Math.abs(q.p[2] - best.p[2]) <= 6 && q.d < best.d))) || (best.d >= 0 && q.d < best.d)) best = q;
    }
    return best;
  }
  /** the passage's middle line for `reach` feet either side of the spot nearest p: [x, y, half-width] */
  follow(p, reach) {
    let i = 0, t = 0, best = 1e9; this.legs.forEach((l, n) => { const q = this.on(l, p); if (q.dist < best) { best = q.dist; i = n; t = q.t; } });
    const mix = (l, t) => [0, 1].map((k) => l.a[k] + (l.b[k] - l.a[k]) * t).concat(l.ra + (l.rb - l.ra) * t), mid = mix(this.legs[i], t);
    const walk = (dir) => { const out = []; let left = reach, last = mid, n = i; for (;;) { const l = this.legs[n]; if (!l) break; const e = dir > 0 ? [...l.b.slice(0, 2), l.rb] : [...l.a.slice(0, 2), l.ra], d = Math.hypot(e[0] - last[0], e[1] - last[1]); if (d >= left) { const f = left / (d || 1); out.push(last.map((v, k) => v + (e[k] - v) * f)); break; } out.push(e); left -= d; last = e; const m = this.legs[n + dir]; if (!m || !near(dir > 0 ? m.a : m.b, dir > 0 ? l.b : l.a)) break; n += dir; } return out; };
    const back = walk(-1).reverse(); return { at: back.length, line: [...back, mid, ...walk(1)] };
  }
  /** every passage a line cuts: distance along it, height, half-width */
  cut(a, b) {
    const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d) || 1, out = [];
    for (const l of this.legs) {
      const e = [l.b[0] - l.a[0], l.b[1] - l.a[1]], x = d[0] * e[1] - d[1] * e[0]; if (Math.abs(x) < 1e-6) continue;
      const f = [l.a[0] - a[0], l.a[1] - a[1]], s = (f[0] * e[1] - f[1] * e[0]) / x, t = (f[0] * d[1] - f[1] * d[0]) / x;
      if (s < 0 || s > 1 || t < 0 || t >= 1) continue;
      const r = l.ra + (l.rb - l.ra) * t, sin = Math.abs(x) / (L * Math.hypot(...e));
      out.push({ s: s * L, z: l.a[2] + (l.b[2] - l.a[2]) * t, half: Math.min(r / Math.max(sin, .01), r * 2.5), r });
    }
    return out.sort((p, q) => q.z - p.z);
  }
}
export class Painter {
  static async make(canvas, code) {
    const swap = (s, a, b) => { if (!s.includes(a)) throw Error('ink.wgsl changed: ' + a); return s.replace(a, b); };
    // on the page, bare paper is see-through so drawings can lie under the cave; detail windows can be round
    code = swap(code, 'return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);', `
      c = clamp(c, vec3f(0.0), vec3f(1.0));
      let off = abs(c - paper(p / ft_in));
      var a = clamp(max(off.x, max(off.y, off.z)) * 6.0, 0.0, 1.0);
      if (h.d < 0.0 || view.pad0 != 0.0) { a = 1.0; }
      if (view.frame.z > 0.0) { // a window turned on the page keeps its own straight edges
        let v = at.xy - view.frame.xy; let bt = bitcast<f32>(view.look.pad2);
        let e = abs(vec2f(v.x * cos(bt) + v.y * sin(bt), v.y * cos(bt) - v.x * sin(bt))) - view.frame.zw;
        a *= clamp(0.5 - max(e.x, e.y), 0.0, 1.0);
      }
      if (view.pad2 > 0.0) { a *= clamp(view.pad2 - distance(at.xy, vec2f(view.pad0, view.pad1)) + 0.5, 0.0, 1.0); }
      if (view.edge.x > 0.0) { // a border says how much of the window shows
        let v = at.xy - view.edge.yz; let bt = view.edge.w;
        a *= textureSampleLevel(edge_mask, edge_way, vec2f(v.x * cos(bt) + v.y * sin(bt), v.y * cos(bt) - v.x * sin(bt)) / view.edge.x + 0.5, 0.0).a;
      }
      return vec4f(c * a, a);`);
    code = swap(code, '  look: Look,\n}', '  look: Look,\n  edge: vec4f,\n}');
    code = swap(code, '@group(0) @binding(0) var<uniform> view: View;', '@group(0) @binding(0) var<uniform> view: View;\n@group(0) @binding(5) var edge_mask: texture_2d<f32>;\n@group(0) @binding(6) var edge_way: sampler;');
    code = swap(code, 'if (view.frame.z > 0.0) {\n    let q', 'if (false) {\n    let q');
    // a turned view: the page's right and down run at an angle across the cave, and the light still comes from the page's upper left
    const turn = 'let tc = bitcast<f32>(view.look.pad0); let ts = bitcast<f32>(view.look.pad1);';
    code = swap(code, 'let p = view.origin_ft + vec2f(px.x, -px.y) * view.ft_per_px;', turn + ' let p = view.origin_ft + vec2f(px.x * tc + px.y * ts, px.x * ts - px.y * tc) * view.ft_per_px;');
    code = swap(code, 'let s = dot(-g, vec2f(-0.66, 0.75))', turn + ' let s = dot(-g, vec2f(-0.66 * tc - 0.75 * ts, -0.66 * ts + 0.75 * tc))');
    // from the side, depth colour follows elevation; what lies nearer still hides what lies behind
    code = swap(code, '(h.z - view.z_range.x)', '(select(h.z, p.y, view.pad2 < 0.0) - view.z_range.x)');
    const P = new Painter(), ad = await navigator.gpu.requestAdapter(), d = P.d = await ad.requestDevice();
    P.canvas = canvas; P.ctx = canvas.getContext('webgpu'); const format = navigator.gpu.getPreferredCanvasFormat();
    const module = d.createShaderModule({ code }), blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    P.pipe = await d.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format, blend }] } });
    P.ctx.configure({ device: d, format, alphaMode: 'premultiplied' }); // only now, so a mistake in the code leaves the last good picture
    P.views = []; return P;
  }
  load(cave) {
    const d = this.d, buf = (data, usage) => { const b = d.createBuffer({ size: Math.max(16, data.byteLength), usage: usage | 8 }); d.queue.writeBuffer(b, 0, data); return b; };
    this.sets ||= new Map(); this.sets.get(cave)?.old.forEach((b) => b.destroy());
    const g = new ArrayBuffer(32); new Float32Array(g).set([...cave.origin, cave.cell, 0]); new Uint32Array(g).set(cave.dims, 4);
    const old = [buf(g, 64), buf(new Float32Array(cave.legs.flatMap((l) => [...l.a, l.ra, ...l.b, l.rb])), 128), buf(new Uint32Array(cave.starts), 128), buf(new Uint32Array(cave.items.length ? cave.items : [0]), 128)];
    this.sets.set(cave, { old, binds: [] }); cave.fresh = false;
  }
  /** what picture number `i` of a frame needs, made the first time there are that many */
  bind(cave, i, mask = null) { const d = this.d, set = this.sets.get(cave); this.views[i] ||= d.createBuffer({ size: 208, usage: 64 | 8 }); const was = set.binds[i]; if (was?.mask === mask) return was.group; const group = d.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [this.views[i], ...set.old].map((buffer, binding) => ({ binding, resource: { buffer } })).concat([{ binding: 5, resource: this.veil(mask).createView() }, { binding: 6, resource: this.way ||= d.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }]) }); set.binds[i] = { mask, group }; return group; }
  /** a border's mask as the shader reads it */
  veil(mask) { const d = this.d; this.veils ||= new Map(); let t = this.veils.get(mask); if (!t) { const w = mask?.width || 1, h = mask?.height || 1; t = d.createTexture({ size: [w, h], format: 'rgba8unorm', usage: 2 | 4 | 16 }); if (mask) d.queue.copyExternalImageToTexture({ source: mask }, { texture: t }, [w, h]); if (this.veils.size > 40) this.veils.clear(); this.veils.set(mask, t); } return t; }
  drop(cave) { this.sets?.get(cave)?.old.forEach((b) => b.destroy()); this.sets?.delete(cave); }
  /** views: [{cave, origin, ftpx, ppi, turn?, box?, tilt?, round?}] in canvas pixels; `turn` is the cave's on the page and `tilt` the box's, clockwise in radians; `z` is the range the depth colours cover */
  /* `look`: its name, and the paper and ink in use */ draw(views, look, sliders, lamp, z) {
    const { d, canvas: { width: W, height: H } } = this, L = [look.paper, look.ink, ...LOOKS[look.name].slice(2)], edge = Object.keys(LOOKS).indexOf(look.name), enc = d.createCommandEncoder();
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
    pass.setPipeline(this.pipe);
    views.forEach((v, i) => {
      const f = new Float32Array(52), b = v.box; let sc = [0, 0, W, H];
      const hw = b && b[2] / 2, hh = b && (b[3] ?? b[2]) / 2, tc = Math.abs(Math.cos(v.tilt || 0)), ts = Math.abs(Math.sin(v.tilt || 0)); if (b) { const cx = b[0] + hw, cy = b[1] + hh, rw = hw * tc + hh * ts, rh = hw * ts + hh * tc, x = Math.max(0, Math.floor(cx - rw)), y = Math.max(0, Math.floor(cy - rh)), r = Math.min(W, Math.ceil(cx + rw)), e = Math.min(H, Math.ceil(cy + rh)); if (r <= x || e <= y) return; sc = [x, y, r - x, e - y]; }
      f.set([...v.origin, v.ftpx, v.ppi, lamp.p[0], lamp.p[1], lamp.dir, lamp.on && !v.cave.side ? 1 : 0, b ? -b[0] : 0, b ? -b[1] : 0, ...z, 0, 0, 0, 0, 0]);
      if (v.cave.side) f[19] = -1; else if (b) f.set(v.round ? [b[0] + b[2] / 2 || .01, b[1] + b[2] / 2, b[2] / 2] : [-1, 0, 0], 17);
      L.slice(0, 5).forEach((c, n) => f.set([...c.map((q) => q / 255), 1], 20 + n * 4)); f.set(sliders, 40); f.set([Math.cos(v.turn || 0), Math.sin(v.turn || 0)], 45); if (b && v.tilt && !v.round) { f.set([b[0] + hw, b[1] + hh, hw, hh], 12); f[47] = v.tilt; } new Uint32Array(f.buffer)[44] = edge; if (b && v.mask) f.set([b[2] * v.mask.mask.width / v.mask.w, b[0] + hw, b[1] + hh, v.tilt || 0], 48);
      const bind = this.bind(v.cave, i, v.mask?.mask); d.queue.writeBuffer(this.views[i], 0, f); pass.setBindGroup(0, bind); pass.setScissorRect(...sc); pass.draw(3);
    });
    pass.end(); d.queue.submit([enc.finish()]);
  }
}
