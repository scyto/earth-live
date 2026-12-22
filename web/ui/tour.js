// Camera flights to a place and the automatic tour of what is happening now.
import * as THREE from 'three';
import { $, reduce } from '../core/dom.js';
import { llv } from '../core/geo.js';
import { U, controls, renderer, root, spin, vcam } from '../core/stage.js';
import { A, sim } from '../core/clock.js';
import { strongest } from '../layers/quakes.js';
import { aurora, events } from '../layers/aurora.js';
import { lit } from '../layers/cities.js';
import { stationPos, sunPlace } from './overhead.js';

export let flight = null, flights = 0, tourOn = false, tourIdx = -1, tourUntil = 0, follow = null;
export function flyTo(getDir, dist = 2.4, dur = 3.2, onDone) {
  const from = vcam.position.clone(); flights++;   // counted, so that others can tell a new one started even if it is over within a frame
  flight = { getDir, from, dist, t0: performance.now(), dur: reduce ? 0.01 : dur, onDone };
  controls.enabled = false;
}
export function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / 1000 / flight.dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const to = toInertial(flight.getDir()).normalize();
  const a = flight.from.clone().normalize(), r0 = flight.from.length();
  const dir = new THREE.Vector3().copy(a).lerp(to, e).normalize();
  if (a.dot(to) < -0.99) dir.copy(a).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * e);
  const r = r0 + (flight.dist - r0) * e + Math.sin(Math.PI * e) * 0.6 * (a.angleTo(to) / Math.PI);
  vcam.position.copy(dir.multiplyScalar(r)); vcam.lookAt(0, 0, 0);
  if (k >= 1) { const f = flight; flight = null; controls.enabled = true; f.onDone && f.onDone(); }
}
export const worldOf = v => v.clone().applyMatrix4(spin.matrixWorld);
export const toInertial = v => root.worldToLocal(v.clone());   // world direction -> the frame the virtual camera orbits in
export function tourStops() {
  const s = [];
  const recent = strongest();
  if (recent) s.push({ t: `Strongest earthquake today: magnitude ${recent.mag}`, sub: recent.place, dir: () => worldOf(recent.v) });
  s.push({ t: 'The International Space Station', sub: 'Following it along its orbit, 16 times a day', dir: () => stationPos(0) || new THREE.Vector3(1, 0, 0), follow: true, dist: 1.5 });
  if (stationPos(1)) s.push({ t: 'The Tiangong space station', sub: 'China\'s station, following it along its orbit', dir: () => stationPos(1) || new THREE.Vector3(1, 0, 0), follow: true, dist: 1.5 });
  s.push({ t: 'Where the Sun is overhead', sub: () => sunPlace(), dir: () => U.sun.value.clone() });
  if (aurora) { const north = (A.subLat < 0); s.push({ t: `Aurora over the ${north ? 'Arctic' : 'Antarctic'}`, sub: 'NOAA OVATION forecast for the next hour', dir: () => worldOf(llv(north ? 72 : -72, north ? -100 : 120)), dist: 2.6 }); }
  s.push({ t: 'Sunset line', sub: 'Following the terminator, where day turns to night', dir: () => { const n = new THREE.Vector3(0, 1, 0).cross(U.sun.value).normalize(); return n.lerp(new THREE.Vector3(0, .35, 0), .3); }, dist: 2.3 });
  events.filter(e => e.alert === 'Red' || e.alert === 'Orange').slice(0, 2).forEach(e => s.push({ t: e.name, sub: `GDACS ${e.alert.toLowerCase()} alert`, dir: () => worldOf(e.v) }));
  lit.slice(-1).forEach(c => s.push({ t: `Your light over ${c.n}`, sub: 'Added with the Locate button', dir: () => worldOf(llv(c.lat, c.lon)) }));
  return s;
}
export function nextStop() {
  const stops = tourStops(); tourIdx = (tourIdx + 1) % stops.length; const st = stops[tourIdx];
  $('tour').style.display = 'block'; $('tourP').textContent = st.t; $('tourS').textContent = typeof st.sub === 'function' ? st.sub() : st.sub;
  follow = null;
  flyTo(st.dir, st.dist || 2.3, 4, () => { tourUntil = performance.now() + 14000; if (st.follow) follow = st; });
}
export function setTour(on) {
  tourOn = on; $('tourB').setAttribute('aria-pressed', on); follow = null;
  if (on) { tourIdx = -1; nextStop(); } else { $('tour').style.display = 'none'; flight = null; controls.enabled = true; }
}
$('tourB').addEventListener('click', () => setTour(!tourOn));
renderer.domElement.addEventListener('pointerdown', () => { if (tourOn) setTour(false); if (flight) { flight = null; controls.enabled = true; } });
renderer.domElement.addEventListener('wheel', () => { if (tourOn) setTour(false); }, { passive: true });
export let lastTouch = -1e9;
['pointerdown', 'pointermove', 'wheel'].forEach(ev => renderer.domElement.addEventListener(ev, e => { if (ev !== 'pointermove' || e.buttons) lastTouch = performance.now(); }, { passive: true }));
