struct Leg { a: vec3f, ra: f32, b: vec3f, rb: f32 }
struct Look {
  paper: vec4f, ink: vec4f, low: vec4f, mid: vec4f, high: vec4f,
  line: f32, depth: f32, shading: f32, texture: f32,
  edge: u32, pad0: u32, pad1: u32, pad2: u32,
}
struct View {
  origin_ft: vec2f, ft_per_px: f32, px_per_in: f32,
  lamp_ft: vec2f, lamp_dir: f32, lamp_on: f32,
  tile_px: vec2f, z_range: vec2f,
  frame: vec4f,
  handle_px: f32, pad0: f32, pad1: f32, pad2: f32,
  look: Look,
}
struct Grid { origin: vec2f, cell: f32, pad: f32, dims: vec2u, pad2: vec2u }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<uniform> grid: Grid;
@group(0) @binding(2) var<storage, read> legs: array<Leg>;
@group(0) @binding(3) var<storage, read> starts: array<u32>;
@group(0) @binding(4) var<storage, read> items: array<u32>;

const INK_AND_WASH = 0u;
const WATERCOLOUR = 1u;
const EXPEDITION = 2u;
const LAMPLIGHT = 3u;
const LEVEL_FT = 12.0; // further apart than this and one passage lies over the other

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
}

fn hash(x: i32, y: i32) -> f32 {
  var n = bitcast<u32>(x) * 374761393u + bitcast<u32>(y) * 668265263u;
  n = (n ^ (n >> 13u)) * 1274126177u;
  return f32((n ^ (n >> 16u)) >> 8u) / 16777216.0;
}
fn noise(p: vec2f) -> f32 {
  let i = vec2i(floor(p)); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i.x, i.y), hash(i.x + 1, i.y), u.x), mix(hash(i.x, i.y + 1), hash(i.x + 1, i.y + 1), u.x), u.y);
}
fn fbm(p: vec2f) -> f32 { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17; }

fn leg_at(p: vec2f, l: Leg) -> vec3f { // distance to the wall, height above datum, half-width
  let d = l.b.xy - l.a.xy;
  let t = clamp(dot(p - l.a.xy, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  let half = mix(l.ra, l.rb, t);
  return vec3f(distance(p, l.a.xy + d * t) - half, mix(l.a.z, l.b.z, t), half);
}

struct Hit { d: f32, z: f32, half: f32, over: f32 } // over: distance to the nearest higher passage

fn surface(p: vec2f) -> Hit {
  var h = Hit(1e3, 0.0, 1.0, 1e3);
  let c = vec2i(floor((p - grid.origin) / grid.cell));
  if (any(c < vec2i(0)) || any(c >= vec2i(grid.dims))) { return h; }
  let k = u32(c.y) * grid.dims.x + u32(c.x);
  let rough = (fbm(p / 6.0) - 0.5) * 2.6 + (noise(p / 1.1) - 0.5) * 0.35;
  var top = -1e9;
  for (var i = starts[k]; i < starts[k + 1u]; i++) {
    let q = leg_at(p, legs[items[i]]);
    if (q.x + rough < 0.0) { top = max(top, q.y); }
  }
  for (var i = starts[k]; i < starts[k + 1u]; i++) {
    let q = leg_at(p, legs[items[i]]);
    let d = q.x + rough;
    if (top > -1e8 && q.y > top + LEVEL_FT) { h.over = min(h.over, d); }
    else if ((top < -1e8 || q.y > top - LEVEL_FT) && d < h.d) { h.d = d; h.z = q.y; h.half = q.z; }
  }
  return h;
}

fn relief(p: vec2f, d: f32) -> f32 {
  let tex = view.look.texture;
  return -sqrt(clamp(-d / 4.0, 0.0, 1.0)) * 2.6 + ((fbm(p / 5.2) - 0.5) * 1.8 + (noise(p / 1.6) - 0.5) * 0.35) * tex;
}

fn paper(q: vec2f) -> vec3f { // q in inches on the sheet, fixed to the cave so it does not swim while panning
  let k = view.look;
  let lamp = k.edge == LAMPLIGHT;
  var c = k.paper.rgb * (1.0 + (noise(q * 90.0) - 0.5) * select(0.035, 0.12, lamp) * k.texture);
  if (k.edge == EXPEDITION) { // foxed and unevenly aged
    let age = smoothstep(0.42, 0.8, fbm(q * 0.55)) * 0.2 + smoothstep(0.6, 0.85, fbm(q * 2.3 + 40.0)) * 0.1;
    c = mix(c, vec3f(0.47, 0.31, 0.12), age * k.texture);
  }
  return c;
}

fn passage(p: vec2f, h: Hit) -> vec3f {
  let k = view.look;
  let water = k.edge == WATERCOLOUR; let lamp = k.edge == LAMPLIGHT;
  let run = select(0.12, 0.62, water) * k.texture; // how far neighbouring depth colours run together
  let t = clamp((h.z - view.z_range.x) / max(view.z_range.y - view.z_range.x, 1.0) + (fbm(p / 24.0) - 0.5) * run, 0.0, 1.0);
  let ramp = select(mix(k.mid.rgb, k.high.rgb, t * 2.0 - 1.0), mix(k.low.rgb, k.mid.rgb, t * 2.0), t < 0.5);
  let e = 0.4;
  let r0 = relief(p, h.d);
  let g = vec2f(relief(p + vec2f(e, 0.0), surface(p + vec2f(e, 0.0)).d) - r0, relief(p + vec2f(0.0, e), surface(p + vec2f(0.0, e)).d) - r0) / e;
  let s = dot(-g, vec2f(-0.66, 0.75)) / sqrt(1.0 + dot(g, g));
  let middle = min(1.0, -h.d / (h.half * 0.85)); // 0 at the wall, 1 along the middle
  var sh = 1.0 + (s * 0.55 - 0.24 * exp(h.d / 1.5)) * k.shading;
  if (k.edge == INK_AND_WASH) { sh += middle * 0.1; }
  if (water) { // pigment pools at the edge and dries unevenly
    sh += ((fbm(p / 19.0) - 0.5) * 0.36 + (noise(p / 5.0) - 0.5) * 0.08) * k.texture - exp(h.d / 0.5) * 0.22 + middle * 0.05;
  }
  if (lamp) { sh *= 0.22 + pow(middle, 0.8); }
  let grey = vec3f(select(0.94, 0.59, lamp));
  return mix(grey, ramp, k.depth) * sh;
}

fn rock(p: vec2f, d: f32, ft_in: f32) -> vec3f { // d: distance from the nearest wall
  let k = view.look;
  let q = p / ft_in; let near = max(d, 0.0) / ft_in; // both in inches on the sheet
  var c = paper(q);
  if (near > 0.45) { return c; }
  if (k.edge == INK_AND_WASH) { // short strokes that die away from the wall, then dots
    let cell = 0.034; let mine = vec2i(floor(q / cell));
    // marks smaller than a screen dot turn into an even tone, or they would show up as a grid
    let fine = smoothstep(1.6, 4.0, cell * view.px_per_in);
    c = mix(c, k.ink.rgb, (1.0 - fine) * 0.2 * exp(-near / 0.11) * min(k.texture, 1.0));
    for (var n = 0; n < 9 && fine > 0.0; n++) { // a mark may sit anywhere in its square, so look next door too
      let g = mine + vec2i(n % 3 - 1, n / 3 - 1);
      let j = (vec2f(g) + vec2f(hash(g.x, g.y), hash(g.y + 99, g.x))) * cell;
      let v = q - j; let r = length(v);
      if (r > 0.014) { continue; }
      // judged from the mark's own middle, so a mark is drawn whole or not at all
      let at = j * ft_in; let dj = surface(at).d / ft_in;
      if (dj < 0.0 || hash(g.x + 5, g.y + 31) > exp(-dj / 0.12) * k.texture) { continue; }
      var m = r - 0.005 * (0.6 + 0.7 * hash(g.x + 71, g.y));
      if (dj < 0.09) {
        let e = 0.5;
        let slope = vec2f(surface(at + vec2f(e, 0.0)).d, surface(at + vec2f(0.0, e)).d) - dj * ft_in;
        let dir = slope / max(length(slope), 1e-4);
        m = distance(v, dir * clamp(dot(v, dir), -0.0095, 0.0095)) - 0.003;
      }
      c = mix(c, k.ink.rgb, 0.8 * fine * clamp(-m * view.px_per_in + 0.5, 0.0, 1.0));
    }
  } else if (k.edge == WATERCOLOUR) {
    let tan = vec3f(0.67, 0.55, 0.41);
    c = mix(c, tan, clamp(1.0 - near / 0.3, 0.0, 1.0) * 0.3 * noise(p / 11.0) * k.texture);
    c = mix(c, k.ink.rgb, 0.27 * exp(-near / 0.035) * fbm(p / 2.0) * k.texture);
  } else if (k.edge == EXPEDITION) { // engraved lines echo the wall, fainter each time
    let at = array<f32, 5>(0.04, 0.085, 0.14, 0.205, 0.28);
    let dark = array<f32, 5>(0.7, 0.52, 0.37, 0.24, 0.13);
    for (var i = 0; i < 5; i++) {
      let off = abs(near - at[i] - (noise(p / 9.0 + f32(i) * 13.0) - 0.5) * 0.014 * k.texture);
      c = mix(c, k.ink.rgb, dark[i] * clamp((0.0042 - off) * view.px_per_in + 0.5, 0.0, 1.0));
    }
  } else { // light spills a little way into the rock
    c += k.high.rgb * (0.3 * exp(-near / 0.03) + 0.09 * exp(-near / 0.12)) * k.shading;
  }
  return c;
}

@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let k = view.look;
  let px = view.tile_px + at.xy;
  let p = view.origin_ft + vec2f(px.x, -px.y) * view.ft_per_px;
  let ft_in = view.ft_per_px * view.px_per_in; // feet of cave per inch of paper
  let h = surface(p);
  var c: vec3f;
  if (h.d < 0.0) {
    c = passage(p, h);
    if (h.over < 11.0) { // the passage above throws a shadow, and the wall below breaks before it
      c *= 1.0 - select(0.62, 0.88, k.edge == LAMPLIGHT) * exp(-max(h.over, 0.0) / 4.2) * min(k.shading, 1.0);
    }
  } else {
    c = rock(p, h.d, ft_in);
  }
  if (view.lamp_on > 0.0) {
    let v = p - view.lamp_ft; let r = length(v);
    let off = abs(atan2(sin(atan2(v.y, v.x) - view.lamp_dir), cos(atan2(v.y, v.x) - view.lamp_dir)));
    let beam = (1.0 - smoothstep(0.25, 0.5, off)) * exp(-r / 55.0);
    let lit = c * mix(0.34, 1.0, clamp(beam * 1.5 + 0.5 * exp(-r / 7.0), 0.0, 1.0)) + vec3f(0.16, 0.11, 0.03) * beam;
    c = mix(c, lit, view.lamp_on * select(0.0, 1.0, h.d < 0.0));
  }
  let w = 0.011 * k.line * ft_in * (0.8 + 0.5 * noise(p / 5.0));
  let line = max(clamp((w - abs(h.d)) / view.ft_per_px + 0.5, 0.0, 1.0), clamp((w - abs(h.over)) / view.ft_per_px + 0.5, 0.0, 1.0));
  c = mix(c, k.ink.rgb, line);
  let red = vec3f(0.65, 0.2, 0.14);
  if (view.frame.z > 0.0) {
    let q = abs(p - view.frame.xy) - view.frame.zw;
    let edge = abs(max(q.x, q.y)) / ft_in;
    c = mix(c, red, clamp((0.014 - edge) * view.px_per_in + 0.5, 0.0, 1.0));
  }
  if (view.handle_px > 0.0 && view.lamp_on > 0.0) {
    let ring = abs(distance(p, view.lamp_ft) / view.ft_per_px - 9.0 * view.handle_px);
    c = mix(c, red, clamp(view.handle_px - ring + 0.5, 0.0, 1.0));
  }
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}
