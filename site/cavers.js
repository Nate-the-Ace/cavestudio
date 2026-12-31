// Moves the cavers over a picture that was made without them. Still for visitors who ask for less movement; asleep while out of sight.
const still = matchMedia('(prefers-reduced-motion: reduce)'), load = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `img/${n}.webp`; });
const data = fetch('cavers.json').then((r) => r.json()), kept = {}, art = (n) => kept[n] ??= load(n), N = 24, TAU = Math.PI * 2;
const LOOK = { stand: [-.9, 1.1], stoop: [-.9, 1.1], crawl: [-.9, 1.1], belly: [-.35, .8] };
/** slow, never quite repeating, -1 to 1 */
const drift = (t, k) => (Math.sin(t * .53 + k * 2.1) + Math.sin(t * .31 + k * 4.7) * .8 + Math.sin(t * .83 + k) * .35) / 2.15;
const ease = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, mix = (a, b, v) => a + (b - a) * v;
const outline = (pts) => { const p = new Path2D(); for (const [x, y] of pts) p.lineTo(x, y); p.closePath(); return p; };

/** cavers, each { x, y feet, kind, beam in feet, room to stay inside } with { turn 1 to -1 facing, tilt of the head, row and frame of the strip }: all the light first, then what is between, then everyone */
const draw = (c, S, all, between) => {
  const parts = all.map(([o, h]) => { const w = 9 * S.foot * (o.kind === 1 ? .917 : 1), U = w / 12, [hx, hy, , z] = S.heads[h.row][h.f]; return { ...o, ...h, w, U, hx, hy, nx: hx - .05 * z, ny: hy - .42 * z, lx: .71 * z, ly: .84 * z }; });
  const FW = S.strip.width / N, FH = S.strip.height / S.heads.length, body = (row, f, w) => c.drawImage(S.strip, f * FW, row * FH, FW, FH, -w / 2, -w * .75 * 6.45 / 6.75, w, w * .75);
  for (const { x, y, beam, room, turn, tilt, U, nx, ny, lx, ly, lamp = 1 } of parts) {
    // the light of somebody just outside the picture comes and goes softly
    const near = S.rooms ? ease((S.w + 5 * S.foot - x) / S.foot / 5) * ease((y + 1.5 * S.foot) / S.foot / 4) : 1; if (lamp * near < .01) continue; c.save(); c.globalAlpha *= lamp * near; if (room) c.clip(room); c.translate(x, y); c.scale(turn, 1); const cs = Math.cos(tilt), sn = Math.sin(tilt), X = (nx + lx * cs - ly * sn) * U, Y = -(ny + lx * sn + ly * cs) * U, r = beam * S.foot, g = c.createRadialGradient(X, Y, 0, X, Y, r);
    g.addColorStop(0, 'rgba(255,224,138,.95)'); g.addColorStop(1, 'rgba(255,208,112,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(X, Y); c.arc(X, Y, r, -tilt - .42, -tilt + .42); c.fill(); c.restore();
  }
  between?.();
  for (const { x, y, kind, turn, tilt, row, f, w, U, hx, hy, nx, ny, lx, ly, lamp = 1, was } of parts) {
    if (was) { c.save(); c.globalAlpha *= was.a; c.translate(x + was.dx, y + was.dy); c.scale(turn, 1); body(was.row, was.f, w); c.restore(); } c.save(); c.translate(x, y); c.scale(turn, 1); body(row, f, w);
    c.translate(nx * U, -ny * U); c.rotate(-tilt); c.drawImage(S.head[kind], (hx - nx - 1.5) * U, -(hy - ny + 1.5) * U, 3 * U, 3 * U); if (lamp < .99) { c.globalAlpha *= 1 - lamp; c.fillStyle = INK; c.beginPath(); c.arc(lx * U, -ly * U, .16 * U, 0, TAU); c.fill(); } c.restore();
  }
};

/** everyone in place, looking about */
const stay = (S, t) => S.cavers.map((o, i) => { const [lo, hi] = LOOK[o.pose], v = drift(t, i * 1.7 + 1); return [o, { turn: o.dir, tilt: Math.max(lo + .1, Math.min(hi - .1, .3 + v * .62)), row: i, f: Math.floor(t * N / (o.pose === 'crawl' ? 3.4 : 5.2) + i * 5) % N }]; });

const FAST = 3.3, DROP = 4.2, SPEED_UP = 1.1, AIM = 2.7, HOLD = 1.4, CALL = 1.9, SHOUT = .7, STAY = 1.05, SLIP = 1.7, CLEAR = 14, LOWER = 6.5, PILE = 2.2, LOOPS = 2, INK = '#3a2c28', LINE = '#a3271c', ROPE = '#b5541d', LIFT = 3, HANG = 4, LAND = 5, SIT = 6, REST = 7, OWN = 8, LOCK = 9, FREE = 10, CLIP = 4, FROG = 5, SHOOT = 6, AHEAD = 1.7;
/** what every scene in the big room shares: its floor, its rope, the cavers and what they can do, their calls */
const stage = (S) => {
  const ft = S.foot, R = S.rooms, X0 = R[0][0], room = S.room, col = (x) => R[Math.max(0, Math.min(R.length - 1, Math.round((x - X0) / 12)))], inside = (x, y) => y < 0 || x > X0 && x < R.at(-1)[0] && y > col(x)[1] && y < col(x)[2];
  const flat = R.map(([X]) => { let s = 0, n = 0; for (const [Q, , low] of R) { const w = Math.exp(-(((Q - X) / ft / 1.6) ** 2)); s += low * w; n += w; } return s / n - ft * .12; }), floor = (x) => { const i = Math.max(0, Math.min(R.length - 1.001, (x - X0) / (R[1][0] - X0))), k = Math.floor(i); return mix(flat[k], flat[k + 1], i - k); };
  const { A7 } = S.stations, U0 = ft * .75, held = S.own, says = [], line = A7[0] - (held[4] - held[6]) * U0, foot = floor(line);
  /** one caver's day, step after step. A step gives { x, y, row, f, turn } for a time within it; the head turns to the step's own tilt */
  const caver = (kind) => {
    const base = kind * S.heads.length / 3, U = U0 * (kind === 1 ? .917 : 1), steps = [], last = N - 1, H = (row, f) => S.heads[base + row][f], want = (s, time) => s.gaze ? s.gaze(time) : s.tilt; let t = 0, x = line, turn = 1, up = 0;
    const add = (took, tilt, at, more = {}) => { steps.push({ from: t, to: t += took, tilt, prev: steps.at(-1), dim: steps.at(-1)?.beam || 26, at, ...more }); return me; }, loop = (time, of) => Math.floor(time / of * N) % N;
    const onRope = (y, row, f) => ({ low: row === OWN ? 0 : row === LOCK ? 1 - ease((f / last - .8) / .2) : 1, lock: row === OWN ? 1 : row === LOCK ? f / last : 0, x: line - H(row, f)[6] * U, y, row, f, turn: 1, rope: [H(row, f)[6], H(row, f)[7]] });
    const me = { kind, U, get t() { return t; }, get x() { return x; },
      away: (until) => add(until - t, -.3, () => null), wait: (until, tilt = .05) => { const was = steps.at(-1); return add(Math.max(0, until - t), tilt, () => was.at(1, was.to), { arm: was.arm, ...(tilt.call ? { gaze: tilt } : {}) }); },
      put: (to, dir) => { x = to; turn = dir; return me; },
      /** onto the rope with both ascenders, from where the rope is just in front */
      clip: () => { const y = floor(x); return add(2.1, .1, (v) => { const f = Math.round(v * last), h = H(CLIP, f); return { x: line - h[6] * U, y, row: CLIP, f, turn: 1, stow: ease(v / .2), ...(v > .4 ? { rope: h.slice(6, 8), low: 0, frog: ease((v - .4) / .2) } : {}) }; }); }, get beside() { return line - H(CLIP, 0)[6] * U; },
      /** so many strokes up the rope, sit then stand; and hanging there for a while */
      climb: (strokes, took, tilt = .45) => { const y = up.y ?? floor(x), high = S.stroke * U; up = { y: y - strokes * high }; return add(strokes * took, tilt, (v) => { const s = Math.min(strokes - 1e-6, v * strokes), k = Math.floor(s), u = s - k, f = Math.min(last, Math.floor(u * N)), g = v >= 1 ? 0 : f, h = H(FROG, g); return { x: line - h[6] * U, y: y - (v >= 1 ? strokes : k + ease(u * 2 - 1)) * high, row: FROG, f: g, turn: 1, stow: 1, rope: h.slice(6, 8), low: 0, frog: 1 }; }); },
      strokes: (to) => Math.max(1, Math.round(((up.y ?? floor(x)) - to) / S.stroke / U)),
      /** the camera up to the eye, or the flash held up high, and down again */
      aim: (yes) => { const X = x, way = turn; return add(.8, .05, (v) => ({ x: X, y: floor(X), row: SHOOT, f: Math.round((yes ? v : 1 - v) * last), turn: way })); }, raise: (f) => { up = { f, off: 0 }; return me.lift(true); }, 
      down: (a, b) => add(Math.abs(b - a) / ft / DROP + .5, -.5, (v) => onRope(a + (b - a) * (v < .1 ? v * v / .18 : v > .9 ? 1 - (1 - v) ** 2 / .18 : (v - .05) / .9), HANG, loop(v * Math.abs(b - a) / ft, 7))),
      /** down too fast, caught on the stretch of the rope just off the floor, up and down until it settles, and the rest very slowly */
      rush: (a, b) => {
        const v0 = DROP * 2.5, spring = 3.7, P = b - 4.4 * ft, t1 = (P - a) / ft / v0, t2 = 4, t3 = 4.2, whole = t1 + t2 + t3, place = (s) => s < t1 ? a + s * v0 * ft : P + v0 / spring * ft * Math.exp(-.55 * (s - t1)) * Math.sin(spring * (s - t1)) * (1 - ease((s - t1 - t2 * .55) / (t2 * .45))) + (b - P) * ease((s - t1 - t2) / t3);
        return add(whole, -.5, (v) => { const s = v * whole; return onRope(place(s), HANG, loop(Math.min(s, t1) * v0 + ease((s - t1 - t2) / t3) * 4, 7)); }); },
      /** ties the rope off on the descender before letting go of it, and unties it again before going on */
      lock: (y, yes) => add(yes ? 2.3 : 1.7, .1, (v) => onRope(y, LOCK, Math.round((yes ? v : 1 - v) * last))),
      hold: (y, out) => add(.9, .15, (v) => { const f = Math.round((out ? v : 1 - v) * last); return onRope(y, OWN, f); }, { arm: true }),
      land: () => { const w = H(LAND, 0)[6] * U; x = line - w; const X = x; return add(1, -.2, (v) => ({ x: X, y: mix(foot, floor(X), ease(v)), row: LAND, f: Math.round(v * last), turn: 1, rope: H(LAND, Math.round(v * last)).slice(6, 8), low: 1 })); },
      /** off the rope, out of the drop zone, and only then calling it. The next one answers, calls to get on, and comes only once the one below has answered that */
      off: (told) => { const X = x; add(1.6, -.35, (v) => { const f = Math.round(v * last); return { x: X, y: floor(X), row: FREE, f, turn: 1, rope: v < .72 ? H(FREE, f).slice(6, 8) : null, low: 1 - ease((v - .1) / .3) }; }); if (told) { me.walk(X + CLEAR * ft).turn(-1); const X1 = x; says.push({ who: me, text: 'OFF ROPE!', from: t + .25, to: t + 1.75 }, { text: 'OKAY!', from: t + 1.85, to: t + 3.05 }, { text: 'ON ROPE!', from: t + 3.4, to: t + 4.8 }, { who: me, text: 'OK!', from: t + 4.9, to: t + 5.95 }); add(3.2, .8, () => ({ x: X1, y: floor(X1), row: LIFT, f: 0, turn: -1 })); me.clear = t + 3.3; } return me; },
      walk: (to) => { const from = x, d = Math.abs(to - from) / ft / FAST, whole = d + SPEED_UP, pace = d * FAST / Math.max(1, Math.round(d * FAST / (S.step * .75))), dir = Math.sign(to - from) || 1; if (dir !== turn) me.turn(dir); x = to; return add(whole, .03, (v) => { const s = v * whole, a = (u) => { u = Math.max(0, Math.min(1, u)); return SPEED_UP * (u ** 3 - u ** 4 / 2); }, gone = s < SPEED_UP ? a(s / SPEED_UP) : s < d ? SPEED_UP / 2 + s - SPEED_UP : d - a((whole - s) / SPEED_UP), much = ease(s / SPEED_UP) * ease((whole - s) / SPEED_UP), X = from + dir * gone * FAST * ft, cycle = gone * FAST / pace % 1; return { x: X, y: floor(X), turn: dir, ...(much < .17 ? { row: LIFT, f: 0 } : { row: Math.max(0, Math.round(much * 3) - 1), f: Math.floor(cycle * N) % N }) }; }); },
      turn: (to) => { const from = turn, X = x; turn = to; if (from === to) return me; return add(.5, .03, (v) => { const w = mix(from, to, ease(v)); return { x: X, y: floor(X), row: LIFT, f: 0, turn: Math.abs(w) < .12 ? .12 * (w < 0 ? -1 : 1) : w }; }); },
      /** where to stand, facing dir, for the lifted hand to be at a station */
      reach: ([X, Y], dir) => { let best; for (let f = 6; f < N; f++) { const [, , , , hx, hy] = H(LIFT, f), at = X - dir * hx * U, off = floor(at) - hy * U - Y; if (!best || Math.abs(off) < Math.abs(best.off)) best = { f, off, x: at }; } up = best; return best.x; },
      lift: (yes) => { const X = x, { f, off } = up, way = turn; return add(.8, .1, (v) => { const w = ease(yes ? v : 1 - v); return { x: X, y: floor(X) - off * w, row: LIFT, f: Math.round(w * f), turn: way }; }, { arm: true }); },
      sit: (yes, seat) => { const way = turn; if (!yes) x = seat + way * AHEAD * U; const X = x; return add(1.1, yes ? -.1 : .1, (v) => ({ x: seat, y: mix(floor(seat + way * AHEAD * U), floor(seat), ease(yes ? v : 1 - v)), row: SIT, f: Math.round((yes ? v : 1 - v) * last), turn: way, ...(!yes && v >= 1 ? { x: X, y: floor(X), row: LIFT, f: 0 } : {}) })); },
      rest: (until, seat, row, of, tilt, beam) => { const way = turn, long = Math.max(.1, until - t), turns = Math.max(1, Math.round(long / of)); return add(long, tilt, (v) => ({ x: seat, y: floor(seat), row, f: loop(v * turns, 1), turn: way }), { beam }); },
      /** only where the feet are */
      see0: (time) => { const s = steps.findLast((q) => time >= q.from) || steps[0], h = s.at(s.to > s.from ? Math.min(1, (time - s.from) / (s.to - s.from)) : 1, time); return h && [h.x, h.y]; },
      /** at time t: null while out of the picture */
      see: (time) => { let s = steps.findLast((q) => time >= q.from) || steps[0]; const v = s.to > s.from ? Math.min(1, (time - s.from) / (s.to - s.from)) : 1, h = s.at(v, time); return h && [{ x: h.x, y: h.y, kind, beam: mix(s.dim, s.beam || 26, ease((time - s.from) / .9)), room }, { turn: h.turn, tilt: mix(s.prev ? want(s.prev, s.prev.to) : want(s, time), want(s, time), ease((time - s.from) / .7)) + drift(time, kind * 3 + 2) * .07, row: base + h.row, f: h.f, rope: h.rope, low: h.low, lock: h.lock || 0, arm: s.arm, last: h.row, stow: h.stow || 0, frog: h.frog }]; } };
    return me; };
  const FADE = .13, blend = (o, t) => { const v = o.see(t); if (!v) return v; for (let b = 1 / 60; b < FADE; b += 1 / 60) { const w = t > b && o.see(t - b); if (!w) break; if (w[1].row === v[1].row) continue; const walks = w[1].last <= LIFT && v[1].last <= LIFT; v[1].was = { row: w[1].row, f: w[1].f, dx: walks ? 0 : w[0].x - v[0].x, dy: walks ? 0 : w[0].y - v[0].y, a: 1 - b / FADE }; break; } return v; };
  // the rope: taut above whoever hangs on it, through the lower hand, loose to the floor
  /** paid 0 to 1: how far it is let down; pile 0 to LOOPS: how much of its slack lies on the floor; alpha: how much of it shows */
  const rope = (c, t, px, { paid, pile, alpha }, hooked) => {
    const down = paid + Math.sin(paid * TAU * 7) * .011 * (1 - paid), knot = Math.max(.42 * ft, 5 * px), end = mix(-20 - knot * 2.7, foot - knot * 2.7, down), swing = Math.sin(t * 2.3) * .5 * ft * Math.sin(Math.min(1, paid) * Math.PI) ** .5;
    // a figure 8 in the rope's end: two crossed loops and a short tail, drawn from where the rope comes in, `turn` 0 hanging down
    const eight = (x, y, turn) => { const h = knot, q = h * .62, path = () => { c.beginPath(); c.moveTo(0, -h * .3); c.lineTo(0, 0); c.bezierCurveTo(q, h * .1, q, h * .75, 0, h); c.bezierCurveTo(-q, h * 1.25, -q, h * 1.9, 0, h * 1.95); c.bezierCurveTo(q, h * 1.9, q, h * 1.25, 0, h); c.bezierCurveTo(-q, h * .75, -q, h * .1, 0, h * .12); c.moveTo(0, h * 1.95); c.lineTo(h * .12, h * 2.7); };
      c.save(); c.translate(x, y); c.rotate(turn); c.lineCap = c.lineJoin = 'round'; for (const [w, k] of [[Math.max(4, 1.5 * px), INK], [Math.max(2.4, .9 * px), ROPE]]) { c.lineWidth = w; c.strokeStyle = k; path(); c.stroke(); } c.restore(); };
    const go1 = (w, k) => { if (paid < 1) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(line, -20 - knot * 3); c.quadraticCurveTo(line, mix(-20, end, .6), line + swing, end); c.stroke(); return; } c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(line, -20); if (hooked) { const [o, [q, h]] = hooked, X = q.x + h.rope[0] * o.U, Y = q.y - h.rope[1] * o.U, [, , , , hx, hy] = S.heads[h.row][h.f], w = h.low, s = [mix(X, q.x + hx * o.U, w), mix(Y, q.y - hy * o.U, w)]; if (h.lock) { s[0] += .3 * o.U * (1 - w); s[1] += .1 * o.U * (1 - w); } c.lineTo(X, Y); if (w > .01) c.quadraticCurveTo(mix(X, q.x - .2 * o.U, w), mix(Y, Y + .4 * o.U, w), ...s); if (foot - s[1] > 4) c.bezierCurveTo(s[0], s[1] + (foot - s[1]) * .3, line, s[1] + (foot - s[1]) * .45, line, foot); } else c.lineTo(line, foot); c.stroke(); }; c.save(); c.globalAlpha = alpha; c.lineCap = c.lineJoin = 'round'; for (const [w, k] of [[Math.max(5, 1.9 * px), INK], [Math.max(3, 1.1 * px), ROPE]]) { go1(w, k); }
      // the knot leads the way down, then lies clear of the pile where it can be seen
      if (paid < 1) eight(line + swing, end, -swing / foot * 2); else { const v = ease(pile / .6), X = line + ft * 1.35 * v, Y = mix(foot - knot * 2.7, foot - ft * .12, v); for (const [w, k] of [[Math.max(5, 1.9 * px), INK], [Math.max(3, 1.1 * px), ROPE]]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(line, foot); c.quadraticCurveTo(mix(line, X, .5), mix(Y, foot + ft * .12, v), X, Y); c.stroke(); } eight(X, Y, -Math.PI / 2 * v); }
      // about 10 ft to spare, in two loops
      if (paid >= 1) for (let i = 0; i < LOOPS; i++) { const v = Math.max(0, Math.min(1, (pile - .4) * LOOPS / (LOOPS - .4) - i)); if (!v) break; const n = Math.sin(i * 2.4), wide = ft * (.82 - i * .08); for (const [w, k] of [[Math.max(5, 1.9 * px), INK], [Math.max(3, 1.1 * px), ROPE]]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.ellipse(line + ft * (.12 - i * .2), foot - ft * (.05 + i * .1), wide, ft * .22, n * .05, -Math.PI / 2, -Math.PI / 2 + TAU * v * (i % 2 ? -1 : 1), !!(i % 2)); c.stroke(); } }
      c.restore();
  };
  // calls: beside whoever makes them, or from up the shaft, out of sight
  const say = (c, t, px, seen, { who, text, from, to }) => { const v = (t - from) / (to - from), pop = Math.min(ease((t - from) / .16), ease((to - t) / .16)), man1 = who && seen.find(([o]) => o === who); if (v <= 0 || v >= 1 || (who && !man1)) return;
      const up = !who, size = Math.max(40, 12.5 * px), [q, h] = up ? [] : man1[1], [hx, hy] = up ? [] : S.heads[h.row][h.f], back = !up && h.turn < 0, X = up ? line + size * .5 : q.x + h.turn * (hx + .85) * U0, Y = up ? size * .15 : q.y - (hy - .3) * U0, mid = up ? size * 1.75 : Y - size * 2.2;
      c.save(); c.translate(X, Y); c.scale(pop, pop); c.translate(-X, -Y); c.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`; c.textBaseline = 'middle'; const w = c.measureText(text).width + size * 1.1, x = back ? X - size * .9 - w : X + size * (up ? .7 : .9), y = mid - size * .85, high = size * 1.7, r = size * .5, a = back ? x + w - r - size * .6 : x + r, b = a + size * .6, end = y + high, right = x + w;
      c.beginPath(); c.moveTo(a, y); if (up) { c.lineTo(X, Y); c.lineTo(b, y); } c.arcTo(right, y, right, end, r); c.arcTo(right, end, x, end, r); if (!up) { c.lineTo(b, end); c.lineTo(X, Y); c.lineTo(a, end); } c.arcTo(x, end, x, y, r); c.arcTo(x, y, right, y, r); c.closePath(); c.lineJoin = 'round'; c.fillStyle = '#fbf7ec'; c.strokeStyle = INK; c.lineWidth = Math.max(3, px * 1.1); c.fill(); c.stroke(); c.fillStyle = INK; c.fillText(text, x + size * .55, mid + size * .06); c.restore(); };
  return { ft, line, foot, floor, inside, room, U0, held, says, caver, blend, rope, say, top: -ft * 1.5 }; };

/** Three cavers come down the rope into the big room and survey on, from one of the cave's own stations to the next: A6 above the picture, A7 on the rope, A12, A13. One holds the station, one finds it with the laser, one sketches. Then they rest at the far side, and go on. */
const survey = (S) => {
  const { ft, line, foot, floor, inside, U0, held, says, caver, blend, rope, say, top } = stage(S), { A6, A7, A12, A13 } = S.stations;
  const man = caver(0), woman = caver(1), heavy = caver(2), pause = A7[1] + held[5] * U0, shots = [], shoot = (at, a, b, { told, dark, slips } = {}) => {
      // on the level the lamp of the one at the station drowns the dot, so it goes out: the first time because whoever has the laser calls for it, after that without asking. The dot slips off once before some shots are in
      const touch = at + AIM + (told ? CALL : 0), hit = slips ? touch + STAY + SLIP : touch, s = { at, a, b, dark: told ? at + CALL : dark ? at - .45 : at, lamp: !!(told || dark), touch, slip: slips ? touch + STAY : 1e9, hit, end: hit + HOLD }, call = (text, from, long, who = man) => says.push({ text, who, from, to: from + long }); shots.push(s);
      if (told) call('Light!', at + SHOUT, CALL + .35 - SHOUT, heavy); if (slips) { call('ON!', touch + .05, .95); call('OFF!', s.slip + .3, 1.05); } call('ON!', hit + .05, 1.15); return s.end; },
    lampOf = (t) => shots.reduce((v, s) => s.lamp ? Math.min(v, Math.max(1 - (t - s.dark) / .1, (t - s.end - .25) / .1)) : v, 1);
  // the first one down holds A7 while the laser comes from A6, out of sight above
  says.push({ text: 'ON ROPE!', from: LOWER + PILE + .3, to: LOWER + PILE + 1.7 }, { text: 'OK!', from: LOWER + PILE + 1.8, to: LOWER + PILE + 2.85 }); man.away(LOWER + PILE + 2.5); man.down(top, pause).lock(pause, true).hold(pause, true); let done = shoot(man.t + .3, A6, A7, { slips: true }); man.wait(done, .7).hold(pause, false).lock(pause, false).down(pause, foot).land().off(true); heavy.away(man.clear);
  man.walk(man.reach(A12, -1)).turn(-1).lift(true); heavy.down(top, pause).lock(pause, true).hold(pause, true); done = shoot(Math.max(man.t, heavy.t) + .3, A7, A12, { told: true, slips: true }); man.wait(done); heavy.wait(done);
  man.lift(false).walk(man.reach(A13, -1)).turn(-1).lift(true); heavy.hold(pause, false).lock(pause, false).down(pause, foot).land().off(true); woman.away(heavy.clear); heavy.walk(heavy.reach(A12, 1)).lift(true);
  const seats = [A13[0] + 330, A13[0] + 65, A13[0] + 200], desk = line + ft * 11, front = (o, seat, dir) => seat + dir * AHEAD * o.U; woman.rush(top, foot).land().off().walk(front(woman, desk, 1)).sit(true, desk);
  done = shoot(Math.max(man.t, heavy.t) + .8, A12, A13, { dark: true }); man.wait(done); heavy.wait(done); woman.rest(Math.max(woman.t, done) + 4, desk, OWN, 4.4, -.5, 7).sit(false, desk);
  man.lift(false).turn(1).walk(front(man, seats[0], -1)).turn(-1).sit(true, seats[0]); heavy.lift(false).walk(front(heavy, seats[2], 1)).sit(true, seats[2]); woman.walk(front(woman, seats[1], 1)).sit(true, seats[1]);
  const go = Math.max(man.t, heavy.t, woman.t) + 9, out = S.w + ft * 5; man.rest(go, seats[0], REST, 5, .1, 13).sit(false, seats[0]).turn(1).walk(out); heavy.rest(go + 1.2, seats[2], REST, 8, .05, 13).sit(false, seats[2]).walk(out); woman.rest(go + 2.4, seats[1], REST, 14, .12, 13).sit(false, seats[1]).walk(out);
  const team = [woman, heavy, man], all = Math.max(...team.map((o) => o.t)) + .8, blocks = [desk, ...seats].map((x, i) => [x, i === 1 ? -1 : 1, S.rocks[i]]);
  const act = (c, t, px) => {
    t %= all; const thin = Math.max(3.2, 1.2 * px), shot = shots.find((s) => t > s.at && t < s.end), seen = team.map((o) => [o, blend(o, t)]).filter(([, v]) => v), hooked = seen.find(([, [, h]]) => h.rope), laser = seen.find(([o]) => o === heavy), ahead = seen.find(([o]) => o === man); if (ahead) ahead[1][1].lamp = Math.max(0, Math.min(1, lampOf(t)));
    for (const [x, dir, L] of blocks) for (const { x: q, q: P } of L) { c.save(); c.translate(x, q == null ? floor(x) : floor(x + dir * q * U0)); c.scale(dir * U0, -U0); c.beginPath(); for (const p of P) c.lineTo(...p); c.closePath(); c.restore(); c.lineJoin = 'round'; c.lineWidth = Math.max(2.6, px * .8); c.strokeStyle = INK; c.fillStyle = '#dccfa6'; c.fill(); c.stroke(); }
    // the laser hunts a little, then settles
    let ray = null; if (shot) { const into = t - shot.at, k = shots.indexOf(shot), off = Math.max(0, Math.min(1, (t - shot.slip) / SLIP)), hit = t > shot.touch && !(off > .1 && off < 1), calm = Math.max(0, t - Math.max(shot.at, shot.dark)) / (shot.touch - Math.max(shot.at, shot.dark)), left = shot.end - t, w = (Math.sin(into * 4.3 + k) * .16 + Math.sin(into * 7.9 + 1 + k) * .07) * (1 - ease(calm)) ** .8 + .085 * Math.sin(ease(off) * Math.PI) * (k ? -1 : 1), a = Math.atan2(shot.b[1] - shot.a[1], shot.b[0] - shot.a[0]) + w, whole = Math.hypot(shot.b[0] - shot.a[0], shot.b[1] - shot.a[1]); let d = U0; if (hit) d = whole; else for (; d < 2600; d += 4) { const x = shot.a[0] + Math.cos(a) * d, y = shot.a[1] + Math.sin(a) * d; if (y > -40 && !inside(x, y)) break; } ray = { a, d, hit, into, left, since: t - (t > shot.hit ? shot.hit : shot.touch), from: shot.a }; if (laser && shot.a !== A6) laser[1][1].tilt = mix(laser[1][1].tilt, -a, .85 * ease(into / .5) * ease(left / .5)); }
    // let down hand over hand before anyone gets on it; at the end it goes with the survey
    draw(c, S, seen.map(([, v]) => v), () => rope(c, t, px, { paid: Math.min(1, t / LOWER), pile: Math.max(0, Math.min(1, (t - LOWER) / PILE)) * LOOPS, alpha: ease((all - t) / 2) }, hooked));
    if (hooked) { // the descender, and the rope tied off round it
      const [o, [q, h]] = hooked, U = o.U; c.save(); c.translate(q.x + h.rope[0] * U, q.y - h.rope[1] * U); c.scale(U, -U); c.lineCap = c.lineJoin = 'round'; const path = (P, w, k) => { c.beginPath(); for (const p of P) c.lineTo(...p); c.lineWidth = w; c.strokeStyle = k; c.stroke(); };
      for (const [w, k] of [[.26, INK], [.12, '#d9b04c']]) { path([[-.15, .72], [-.15, -.2], [0, -.34], [.15, -.2], [.15, .72]], w, k); for (const y of [.05, .33, .6]) path([[-.24, y], [.24, y]], w, k); }
      const much = Math.max(0, Math.min(1, (h.lock - .2) / .6)); if (much > 0) { const all = Array.from({ length: 61 }, (_, i) => { const a = (-90 + 450 * i / 60) * Math.PI / 180; return [.05 + (.36 + i * .001) * Math.cos(a), .4 + (.52 - i * .0025) * Math.sin(a)]; }), P = all.slice(0, 2 + Math.floor(much * 59)); path(P, Math.max(.26, 1.9 * px / U), INK); path(P, Math.max(.15, 1.1 * px / U), ROPE); if (h.lock > .8) { const g = ease((h.lock - .8) / .2) * .3; for (const [w, k] of [[.24, INK], [.14, ROPE]]) { c.beginPath(); c.ellipse(.3, .02, .14 + g * .3, g, -.5, 0, TAU); c.lineWidth = w; c.strokeStyle = k; c.stroke(); } } }
      c.restore(); }
    // survey line and stations, as they are earned
    const fade = ease((all - t) / 2), dot = ([x, y], v) => { if (v <= 0) return; c.beginPath(); c.arc(x, y, Math.max(6, 2.6 * px) * v, 0, TAU); c.fillStyle = '#fbf7ec'; c.fill(); c.lineWidth = thin; c.strokeStyle = LINE; c.stroke(); }; c.save(); c.globalAlpha = fade; c.lineWidth = thin; c.strokeStyle = LINE; for (const s of shots) if (t > s.end - .2) { c.beginPath(); c.moveTo(...s.a); c.lineTo(...s.b); c.stroke(); } for (const s of shots) dot(s.b, ease((t - s.at + .5) / .4)); c.restore();
    if (laser?.[1][1].arm) { const [o, [q, h]] = laser, [, , , , hx, hy] = S.heads[h.row][h.f], U = o.U, a = ray && ray.from !== A6 ? mix(-.05, ray.a, ease(ray.into / .4) * ease(ray.left / .4)) : -.05; c.save(); c.translate(q.x + h.turn * hx * U, q.y - hy * U); c.scale(h.turn, 1); c.rotate(a); c.fillStyle = INK; c.beginPath(); c.roundRect(-.35 * U, -.34 * U, 1.15 * U, .52 * U, .12 * U); c.fill(); c.fillStyle = '#f2c14e'; c.fillRect(-.1 * U, -.24 * U, .5 * U, .2 * U); c.restore(); }
    if (ray) { const dx = Math.cos(ray.a), dy = Math.sin(ray.a), X = ray.from[0] + dx * ray.d, Y = ray.from[1] + dy * ray.d, spot = Math.max(8, 3 * px) * (ray.hit ? 1.5 : 1), g = c.createRadialGradient(X, Y, 0, X, Y, spot * 2.4); c.save(); c.lineCap = 'round'; c.globalAlpha = ray.hit ? .75 + .25 * Math.cos(ray.since * TAU * 3) : .8; for (const [w, k] of [[thin * 3.2, 'rgba(255,40,24,.22)'], [thin, '#ff2a18']]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(ray.from[0] + dx * .8 * U0, ray.from[1] + dy * .8 * U0); c.lineTo(X, Y); c.stroke(); }
    g.addColorStop(0, '#fff1e6'); g.addColorStop(.25, '#ff3a22'); g.addColorStop(1, 'rgba(255,40,24,0)'); c.fillStyle = g; c.beginPath(); c.arc(X, Y, spot * 2.4, 0, TAU); c.fill(); c.restore(); }
    for (const s of says) say(c, t, px, seen, s);
  };
  act.still = shots[1].hit + .34; act.first = .2; act.all = all; act.shots = shots.map((s) => s.at); act.marks = shots; act.says = says; act.team = team; act.heads = S.heads; return act; };

/** The way out, after a day of taking photos: the rope hangs ready, three cavers walk in from the right, one with a camera, one holding the flash and one to look at. They stop for a picture, lit by the photographer's lamp with the other two out, then frog up the rope one at a time while the rest wait clear of the drop zone. The last one up hauls the rope after them. */
const climb = (S) => {
  const { ft, line, foot, room, U0, says, caver, blend, rope, say, top } = stage(S), man = caver(0), woman = caver(1), heavy = caver(2), out = S.w + ft * 5, flashes = [], call = (who, text, from, long) => says.push({ who, text, from, to: from + long }), flash = (at, ...by) => flashes.push({ at, by });
  /** a waiting caver's head follows whoever climbs */
  const watch = (me, o) => (t) => { const a = me.see0(t), b = o.see0(t); return a && b ? Math.max(-.2, Math.min(.95, Math.atan2(a[1] - b[1], Math.abs(a[0] - b[0])))) : .95; };
  // in from the right: the flash goes behind, somebody stands in front of it, the camera stays back
  heavy.away(1.2).put(out, -1).walk(1745).turn(1).raise(N - 1); woman.away(2.4).put(out, -1).walk(1925).raise(15); man.away(4).put(out, -1).walk(2235).aim(true);
  const T = Math.max(man.t, woman.t, heavy.t) + .4, DARK = [T + .95, T + 6.1]; call(man, 'Lights out!', T, 1.5); flash(T + 2.5, man, heavy); call(man, 'One more!', T + 3.1, 1.3); flash(T + 5.3, man, heavy); call(man, 'Got it!', DARK[1] + .1, 1.2);
  for (const o of [man, woman, heavy]) o.wait(DARK[1] + .5);
  woman.lift(false); heavy.lift(false).wait(heavy.t + 1.5).walk(line + 15 * ft).raise(N - 1); man.aim(false).walk(line + 21.5 * ft).aim(true);
  /** walks to the rope, calling on stepping into the fall zone and answered before reaching the rope; gets on and goes up; stops on the way for a picture. Off the rope is called from above, once out of sight and clear of the edge */
  const upRope = (o, by, took, middle, shoot) => { let at = o.t; o.walk(o.beside); while (at < o.t && o.see0(at)[0] > line + CLEAR * ft) at += .02; call(o, 'ON ROPE!', at, 1.4); call(by, 'OK!', at + 1.5, 1.05); o.turn(1).clip().wait(o.t + .4, .3); o.climb(o.strokes(middle), took); const stop = o.t; let shot = 0; if (shoot) { shot = shoot(stop); o.wait(shot + 1.2, -.15); } o.climb(o.strokes(top) + 1, took); const off = o.t + 2; o.away(o.t + .1); call(null, 'OFF ROPE!', off, 1.5); return { stop, shot, off }; };
  let u = upRope(woman, heavy, 1.2, 500, (s) => { call(man, 'Hold it!', s - 1.1, 1.3); flash(s + 1.5, man, heavy); call(man, 'Got it!', s + 2, 1.2); return s + 1.5; });
  heavy.wait(u.shot + .7, watch(heavy, woman)).lift(false).wait(u.off + 1.4, watch(heavy, woman)); call(heavy, 'OKAY!', u.off + 1.6, 1.2); heavy.wait(u.off + 2.9, .4); man.wait(u.shot + .7, watch(man, woman)).aim(false).wait(u.off + 1.4, watch(man, woman));
  // the second one stops for breath, and gets a picture too
  u = upRope(heavy, man, 1.4, 420, (s) => { flash(s + 1.9, man); call(man, 'Nice!', s + 2.4, 1.1); return s + 1.9; });
  man.wait(u.stop - 2.4, watch(man, heavy)).aim(true).wait(u.shot + .7, watch(man, heavy)).aim(false).wait(u.off + 1.4, watch(man, heavy)); call(man, 'OKAY!', u.off + 1.6, 1.2); man.wait(u.off + 2.9, .4);
  u = upRope(man, null, 1.15, 300); call(null, 'OKAY!', u.off + 1.6, 1.2);
  const haul = u.off + 3.4, team = [woman, heavy, man], all = haul + 1.4 + 5.5 + .6, lamps = (t) => Math.min(1, Math.max(1 - (t - DARK[0]) / .12, (t - DARK[1]) / .12));
  const act = (c, t, px) => {
    t %= all; const seen = team.map((o) => [o, blend(o, t)]).filter(([, v]) => v), hooked = seen.find(([, [, h]]) => h.rope), at = (q, h, o, x, y) => [q.x + h.turn * x * o.U, q.y - y * o.U];
    // the photographer's own lamp stays on: it lights the picture
    seen.forEach(([o, [, h]]) => { h.lamp = o === man ? 1 : Math.max(0, lamps(t - o.kind * .12)); });
    const lit = flashes.map((f) => ({ ...f, v: t < f.at ? 0 : Math.min(1, (t - f.at) / .03) * Math.exp(-Math.max(0, t - f.at - .05) / .16) })).find((f) => f.v > .01), sources = lit ? lit.by.map((who) => { const s = seen.find(([o]) => o === who); if (!s) return; const [o, [q, h]] = s, H = S.heads[h.row][h.f]; return at(q, h, o, H[4] + (o === man ? .15 : .1), H[5] + (o === man ? .75 : .75)); }).filter(Boolean) : [];
    draw(c, S, seen.map(([, v]) => v), () => {
      if (lit) { c.save(); c.clip(room); c.fillStyle = `rgba(255,252,240,${.3 * lit.v})`; c.fillRect(0, 0, S.w, S.h); for (const [x, y] of sources) { const g = c.createRadialGradient(x, y, 0, x, y, 26 * ft); g.addColorStop(0, `rgba(255,253,244,${.95 * lit.v})`); g.addColorStop(.35, `rgba(255,251,232,${.5 * lit.v})`); g.addColorStop(1, 'rgba(255,250,228,0)'); c.fillStyle = g; c.fillRect(0, 0, S.w, S.h); } c.restore(); }
      const gone = (t - haul) / 1.4; rope(c, t, px, { paid: 1 - Math.max(0, Math.min(1, (t - haul - 1.4) / 5.5)), pile: LOOPS * Math.max(0, Math.min(1, 1 - gone)), alpha: ease(t / 1.4) }, hooked); });
    if (hooked) { // the ascender on the chest, the one in the hands, and its loop down to the feet
      const [o, [q, h]] = hooked, U = o.U, H = S.heads[h.row][h.f]; c.save(); c.globalAlpha = h.frog; c.translate(q.x, q.y); c.scale(U, -U); c.lineCap = c.lineJoin = 'round'; const X = H[6], path = (P, w, k) => { c.beginPath(); for (const p of P) c.lineTo(...p); c.lineWidth = w; c.strokeStyle = k; c.stroke(); };
      for (const [w, k] of [[Math.max(.17, 1.3 * px / U), INK], [Math.max(.08, .65 * px / U), '#e8dcc0']]) { c.lineWidth = w; c.strokeStyle = k; c.beginPath(); c.moveTo(X + .06, H[5] - .3); c.quadraticCurveTo(mix(X, H[8], .35), mix(H[5], H[9], .65), H[8], H[9]); c.stroke(); }
      for (const [w, k] of [[.34, INK], [.16, '#d9b04c']]) path([[X, H[7] - .22], [X, H[7] + .22]], w, k); for (const [w, k] of [[.32, INK], [.14, '#c8452e']]) path([[X, H[5] + .62], [X + .02, H[5] + .3], [X + .26, H[5] + .12], [X + .26, H[5] - .32], [X, H[5] - .4]], w, k); c.restore(); }
    // the camera and the flash, in the hand until they are packed away for the rope
    for (const [o, [q, h]] of seen) { if (o === woman || h.stow >= 1) continue; const [, , , , hx, hy] = S.heads[h.row][h.f], U = o.U; c.save(); c.globalAlpha = 1 - h.stow; c.translate(...at(q, h, o, hx, hy)); c.scale(h.turn * U, -U); c.fillStyle = INK; c.beginPath();
      if (o === man) { c.roundRect(-.12, -.08, .66, .64, .1); c.fill(); c.fillRect(.45, .06, .46, .36); c.fillRect(.02, .5, .3, .2); c.fillStyle = '#9fc0cc'; c.fillRect(.84, .1, .1, .28); }
      else { c.fillRect(-.09, -.3, .2, .8); c.roundRect(-.3, .42, .72, .56, .1); c.fill(); c.fillStyle = '#fbf3d6'; c.fillRect(.27, .5, .15, .4); } c.restore(); }
    if (lit) for (const [x, y] of sources) { const r = U0 * 2.6 * (.5 + .5 * lit.v), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${lit.v})`); g.addColorStop(.3, `rgba(255,253,240,${.75 * lit.v})`); g.addColorStop(1, 'rgba(255,250,225,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    for (const s of says) say(c, t, px, seen, s);
  };
  act.still = flashes[2].at - .6; act.first = 0; act.all = all; act.marks = flashes; act.says = says; act.team = team; act.heads = S.heads; return act; };

// one of them each time the page loads; ?scene=survey or ?scene=climb asks for one
const SCENES = { survey, climb }, asked = new URLSearchParams(location.search).get('scene'), playing = SCENES[asked] ? asked : Math.random() < .5 ? 'survey' : 'climb';

const scenes = new Set(); let on = 0; const began = performance.now();
const tick = (now) => { on = 0; let any = false; for (const s of scenes) if (s.seen && s.paint) { s.paint((now - began) / 1000); any = true; } if (any && !still.matches && !document.hidden) on = requestAnimationFrame(tick); };
const wake = () => { on ||= requestAnimationFrame(tick); }; document.addEventListener('visibilitychange', wake); still.addEventListener('change', wake);

/** puts the moving cavers over an img; answers a way to take them off again */
export const live = (img) => {
  const name = img.dataset.cavers, box = document.createElement('span'), C = document.createElement('canvas'), s = { seen: false }; box.className = 'live'; C.setAttribute('aria-hidden', 'true'); img.replaceWith(box); box.append(img, C); scenes.add(s); live.scenes = scenes;
  const eye = new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; if (s.seen) { ready(); wake(); } }, { rootMargin: '80px' }), size = new ResizeObserver(() => { C.width = Math.round(box.clientWidth * Math.min(2, devicePixelRatio || 1)); C.height = Math.round(box.clientHeight * Math.min(2, devicePixelRatio || 1)); wake(); }); eye.observe(box); size.observe(box);
  let begun; const ready = () => begun ??= (async () => {
    const D = await data, big = !!D[name].rooms, d = { ...D[name], ...(big ? { own: D[name].heads[OWN][N - 1] } : {}), ...(big && playing === 'climb' ? D.climb : {}) }, kinds = [0, 1, 2], [strip, ...heads] = await Promise.all([art((big && playing === 'climb' ? 'climb' : name) + '-cavers'), ...kinds.map((k) => art('head-' + k))]), S = { ...d, strip, head: Object.fromEntries(kinds.map((k, i) => [k, heads[i]])) };
    const all = d.rooms && outline([...d.rooms.map(([x, a]) => [x, a]), ...d.rooms.toReversed().map(([x, , b]) => [x, b])]); S.room = all; S.cavers = d.cavers?.map((o) => ({ ...o, room: o.room ? outline(o.room) : all })); const act = big ? SCENES[playing](S) : (c, t) => draw(c, S, stay(S, t)), c = C.getContext('2d');
    s.act = act; s.paint = (t) => { if (!C.width) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, C.width, C.height); c.scale(C.width / S.w, C.height / S.h); act(c, still.matches ? act.still ?? 2.2 : live.at ?? t - (s.from ??= t) + (act.first || 0), S.w / C.width * Math.min(2, devicePixelRatio || 1)); }; wake();
  })().catch(() => {}); // without them the picture stands on its own
  return () => { eye.disconnect(); size.disconnect(); scenes.delete(s); };
};
for (const i of document.querySelectorAll('img[data-cavers]')) live(i);
