// Station photos. The list comes with the cave: {id, sha, station, caption, by, heading, at}, `at` in feet like the cave.
import { host } from './host.js';

const kept = new Map(), failed = new Set(); let news = 0;
/** could not be had when last asked for */
export const missing = (p) => !!p && (failed.has('s' + p.sha) || failed.has('l' + p.sha));
/** the cave's photos may have changed, or just become reachable: whatever could not be had is asked for again now */
export const retry = (list) => { news++; failed.clear(); for (const k of kept.keys()) if (!list.some((p) => p.sha === k.slice(1))) kept.delete(k); /* one put back later is fetched, and kept on this computer, again */ for (const it of [...kept.values()]) it.late?.(); };
/** the picture, once it has come: {url, w, h}; `small` is enough for the tray. `then` runs when it arrives. One that is not on the server yet, or cannot be reached, is asked for again every half minute. */
export function picture(p, then, small) {
  if (!p) return null; const key = (small ? 's' : 'l') + p.sha, was = kept.get(key); if (was) { if (!was.url) was.wait.add(then); return was.url ? was : null; }
  const began = news, it = { wait: new Set([then]) }, tell = () => { it.wait.forEach((f) => f?.()); it.wait.clear(); }; kept.set(key, it);
  (async () => { const url = URL.createObjectURL(await host.picture(p, small)), i = new Image(); i.src = url; await i.decode(); Object.assign(it, { url, w: i.naturalWidth, h: i.naturalHeight }); failed.delete(key); tell(); })().catch(() => { failed.add(key); tell(); /* so that it can show */ const again = () => { clearTimeout(t); it.late = null; kept.delete(key); tell(); }, t = setTimeout(again, began === news ? 30000 : 0); it.late = again; }); return null;
}
/** where the whole picture lies so that it always covers its frame. zoom 1 is as small as it goes; cx, cy choose the part, 0 to 1. */
export const cover = (o, wide) => { const h = Math.max(o.h, o.w / wide) * o.zoom, w = h * wide; return { x: o.x - (w - o.w) * o.cx, y: o.y - (h - o.h) * o.cy, w, h }; };
/** slides the picture inside its frame */
export const slide = (o, wide, dx, dy) => { const c = cover(o, wide), go = (v, d, room) => room < 1e-4 ? v : Math.max(0, Math.min(1, v - d / room)); o.cx = go(o.cx, dx, c.w - o.w); o.cy = go(o.cy, dy, c.h - o.h); };
/** picture dots per printed inch */
export const sharp = (o, pic) => Math.round(pic.w / cover(o, pic.w / pic.h).w);
/** the point on a frame nearest a spot */
export const edgeOf = (o, q) => { const c = [o.x + o.w / 2, o.y + o.h / 2]; if (!o.round) return [Math.max(o.x, Math.min(o.x + o.w, q[0])), Math.max(o.y, Math.min(o.y + o.h, q[1]))]; const a = Math.atan2((q[1] - c[1]) / o.h, (q[0] - c[0]) / o.w); return [c[0] + Math.cos(a) * o.w / 2, c[1] + Math.sin(a) * o.h / 2]; };
