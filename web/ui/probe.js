// The readout that follows the pointer: latitude, longitude, local time and what is there.
import * as THREE from 'three';
import { $, ago, esc } from '../core/dom.js';
import { R2D, RE, wrap } from '../core/math.js';
import { U, camera, eyeCam, renderer } from '../core/stage.js';
import { A, sim } from '../core/clock.js';
import { earth } from '../layers/surface.js';
import { satNames, satPts } from '../layers/satellites.js';
import { quakePts, quakes } from '../layers/quakes.js';
import { EVN, evPts, events } from '../layers/aurora.js';
import { flight } from './tour.js';
import { skyText } from './skyhover.js';

export const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), probe = $('probe');
export let px = -1, py = -1, probeMoved = false, probeAt = 0, probeTxt = '';
renderer.domElement.addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; probeMoved = true; }, { passive: true });
// Where the pointer's ray meets the globe, worked out as a line meeting a sphere. (Testing the globe's 36,000 triangles one by one,
// several times per frame, was what made the picture stutter under a moving mouse.)
export const _pm = new THREE.Matrix4(), _pr = new THREE.Ray();
export function hitEarth() {
  _pr.copy(ray.ray).applyMatrix4(_pm.copy(earth.matrixWorld).invert());
  const b = _pr.origin.dot(_pr.direction), c = _pr.origin.lengthSq() - 1, disc = b * b - c;
  if (disc < 0 || -b - Math.sqrt(disc) < 0) return null;
  const point = _pr.at(-b - Math.sqrt(disc), new THREE.Vector3()).applyMatrix4(earth.matrixWorld);
  return { point, distance: point.distanceTo(ray.ray.origin) };
}
renderer.domElement.addEventListener('pointerleave', () => { px = -1; probe.style.display = 'none'; });
export function updateProbe(now) {
  if (px < 0 || flight) { probe.style.display = 'none'; return; }
  if (now - probeAt < (probeMoved ? 33 : 150)) return;   // 30 times a second while the pointer moves, a few times a second while it rests
  probeAt = now; probeMoved = false;
  mouse.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(mouse, eyeCam());
  const camD = camera.position.length();
  let txt = '';
  const he = hitEarth();
  if (satPts && satPts.visible) {
    ray.params.Points.threshold = 0.004 * camD;
    const h = ray.intersectObject(satPts)[0];
    if (h && (!he || h.distance < he.distance)) {
      const p = h.point.length();
      txt = `${esc(satNames[h.index])} · ${Math.round((p - 1) * RE).toLocaleString()} km up`;
    }
  }
  if (!txt && quakePts && quakePts.visible) {
    ray.params.Points.threshold = 0.006 * camD;
    const h = ray.intersectObject(quakePts)[0];
    if (h && quakes[h.index].t <= sim && (!he || h.distance < he.distance + 0.02)) { const q = quakes[h.index]; txt = `M${q.mag} · ${esc(q.place)} · ${ago(sim - q.t)} · ${q.depth} km deep`; }
  }
  if (!txt && evPts && evPts.visible) {
    ray.params.Points.threshold = 0.006 * camD;
    const h = ray.intersectObject(evPts)[0];
    if (h && (!he || h.distance < he.distance + 0.02)) { const e = events[h.index]; txt = `${esc(e.name)} · ${esc(EVN[e.type] || e.type)} · GDACS ${esc(e.alert)}`; }
  }
  if (!txt) {
    const h = he;
    if (h) {
      const p = earth.worldToLocal(h.point.clone()).normalize();
      const lat = Math.asin(p.y) * R2D, lon = Math.atan2(-p.z, p.x) * R2D, mu = h.point.clone().normalize().dot(U.sun.value);
      let sh = 12 + wrap(lon - A.subLon) / 15; sh = ((sh % 24) + 24) % 24;
      const ph = mu > 0.05 ? 'Day' : mu > -0.1 ? 'Twilight' : 'Night';
      txt = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'} · ${ph} · sun time ${String(Math.floor(sh)).padStart(2, '0')}:${String(Math.floor(sh % 1 * 60)).padStart(2, '0')}`;
    }
  }
  if (!txt && !he) txt = esc(skyText(ray.ray.direction));   // off the globe: the star or constellation there
  if (!txt) { probe.style.display = 'none'; return; }
  if (txt !== probeTxt) probe.innerHTML = probeTxt = txt;
  probe.style.display = 'block'; probe.style.transform = `translate3d(${px + 14}px,${py + 14}px,0)`;   // moved by the compositor: no page layout
}
