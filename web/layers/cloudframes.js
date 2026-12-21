// Real hourly cloud pictures for the last day (NOAA GMGSI infrared, made by tools/build_cloud_frames.py), when the publish
// workflow could build them. The globe shows the pictures either side of the shown time, blended, and the wind carries the
// clouds only for the minutes between them (and from the newest picture up to now). Live, only the newest is fetched
// (about 1.5 MB); the other two dozen (about 0.5 MB each) follow when a replay or an earlier time asks for them.
// Beyond about 65 degrees north and south, which these satellites do not see, the daily photo stays (see earth.js).
import * as THREE from 'three';
import { renderer } from '../core/stage.js';
import { frameU } from './earth.js';

const H = 36e5, AT_ONCE = 3;
let list = [], loading = 0;      // { t: ms, file, tex: texture | null, state: '' | 'busy' | 'ok' | 'bad' }, oldest first
export const shownFrames = { a: 0, b: 0, loaded: 0, total: 0 };   // times of the pictures on the globe (b = 0: only one is needed)

export function setFrames(frames) {
  list = (frames || []).map(f => ({ t: Date.parse(f.t), file: f.file, tex: null, state: '' })).filter(f => f.t && /^\d{10}\.jpg$/.test(f.file)).sort((p, q) => p.t - q.t);
  shownFrames.total = list.length;
}
async function load(f) {
  f.state = 'busy'; loading++;
  try {
    const r = await fetch('tex/cloudframes/' + f.file); if (!r.ok) throw new Error('HTTP ' + r.status);
    const img = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });   // unpacked off the main thread
    const t = new THREE.Texture(img); t.flipY = false; t.format = THREE.RedFormat; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    t.unpackAlignment = 1; t.needsUpdate = true; renderer.initTexture(t);   // handed to the graphics card now, not in the middle of the replay
    f.tex = t; f.state = 'ok'; shownFrames.loaded++;
  } catch (err) { f.state = 'bad'; console.warn(`[earth-live] cloud picture ${f.file} did not load (${err.message}); carrying on without it`); }
  loading--;
}
// Call once a frame. sim: the shown time (ms). ahead: true while time is running fast, so the pictures still to come are fetched too.
export function updateFrames(sim, ahead) {
  if (!list.length) return;
  let k = -1; while (k + 1 < list.length && list[k + 1].t <= sim) k++;          // the picture at or before the shown time
  if (loading < AT_ONCE) {
    const want = [list[k], list[k + 1], ...(ahead ? list.slice(k + 2) : [])].find(f => f && !f.state); if (want) load(want);
  }
  // the nearest pictures that have arrived, either side: a missing or late one is bridged by its neighbours
  let a = k, b = k + 1; while (a >= 0 && !list[a].tex) a--; while (b < list.length && !list[b].tex) b++;
  let A = list[a], B = list[b]; if (!A && !B) return;
  if (!A) { A = B; B = null; }
  const since = (sim - A.t) / H, until = B ? (B.t - sim) / H : 0;
  frameU.frOn.value = 1; frameU.frA.value = A.tex; frameU.frB.value = B ? B.tex : A.tex;
  frameU.frT.value.set(since, until, B ? since / (since + until) : 0);
  shownFrames.a = A.t; shownFrames.b = B ? B.t : 0;
}
