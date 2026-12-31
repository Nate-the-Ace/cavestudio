// Pages are cleaned here, away from the page, so that drawing never waits for them.
import { prepare } from './scans.js';
onmessage = async ({ data: { n, blob, ...how } }) => { try { const r = await prepare(blob, how); postMessage({ n, ...r }, r.sizes); } catch (e) { postMessage({ n, error: String(e) }); } };
