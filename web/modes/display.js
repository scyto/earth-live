// Display mode for a second screen, and the link that makes it follow the main window.
import { $ } from '../core/dom.js';
import { D2R } from '../core/math.js';
import { DISPLAY, HOLO_DIST, LIGHT, QS, camera, qnum, vcam } from '../core/stage.js';
import { layerOn, live } from '../core/state.js';
import { setRate, setSim, sim, speed } from '../core/clock.js';
import { earth } from '../layers/surface.js';
import { closeUp } from '../layers/craft.js';
import { addCity, lit } from '../layers/cities.js';
import { LAYERS } from '../ui/layers.js';

export function frameDisplay() {
  if (!DISPLAY) return;
  const aspect = innerWidth / innerHeight, fill = qnum('fill', 0.72);          // share of the short side the globe covers at the home distance
  const globeTan = Math.tan(Math.asin(1 / HOLO_DIST)), halfV = Math.tan(16 * D2R);
  camera.zoom = qnum('zoom', Math.min(aspect, 1) * halfV * fill / globeTan);
  if (LIGHT) { const f = $('floor'); f.style.top = (qnum('floor', 0.9) * 100) + '%'; if (QS.get('shadow') === '0') f.style.display = 'none'; }   // soft shadow on the box floor
  const y = qnum('y', 0);                                                       // move the globe up (+) or down (-), as a share of the height
  if (y) camera.setViewOffset(innerWidth, innerHeight, 0, y * innerHeight, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
if (DISPLAY) addEventListener('dblclick', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); });
export const link = 'BroadcastChannel' in self ? new BroadcastChannel('earth-live') : null;
export let linkAt = -1e9, peerAt = -1e9;
if (link && DISPLAY) { const hi = () => link.postMessage({ hi: 1 }); hi(); setInterval(hi, 2000); }   // tells the console page a display is listening
if (link && !DISPLAY) link.onmessage = e => { if (e.data && e.data.hi) peerAt = performance.now(); };
if (link && DISPLAY) link.onmessage = e => {
  const m = e.data; if (!m || !m.p) return;
  linkAt = performance.now();
  vcam.position.fromArray(m.p); vcam.lookAt(0, 0, 0);
  setSim(m.sim); setRate(m.speed);
  for (const [k, , , fn] of LAYERS) if (k in m.layers && layerOn[k] !== m.layers[k]) { layerOn[k] = m.layers[k]; if (k !== 'stars' || QS.has('stars')) fn(m.layers[k]); }
  for (const c of m.lit) if (!lit.some(x => x.n === c.n)) { lit.push(c); addCity(c, false); }
};
let least = 0, leastAt = 0;   // while the console is up close to a station, the display stays this far out, over the same place: it shows the whole globe
export function sendLink() {
  const now = performance.now(); least += ((closeUp ? 1.9 : 0) - least) * (1 - Math.exp((leastAt - now) / 270)); leastAt = now;   // by the clock, so it takes a second or so at any frame rate
  if (!link || DISPLAY || performance.now() - peerAt > 6000) return;   // nothing is sent unless a display window has said hello lately
  const layers = {}; for (const [k] of LAYERS) layers[k] = layerOn[k] !== false;
  link.postMessage({ p: vcam.position.clone().setLength(Math.max(vcam.position.length(), least)).toArray(), sim, speed, layers, lit });
}
