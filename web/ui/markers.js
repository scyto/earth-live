// The earthquake and event icons under the pointer. They sit on the ground beneath thousands of satellites, so the pointer
// takes an icon before any satellite, a ring shows which icon is being read, and the satellites around it fade while it is.
import * as THREE from 'three';
import { $, ago, esc } from '../core/dom.js';
import { HOLO, camera, eyeCam, spin } from '../core/stage.js';
import { sim } from '../core/clock.js';
import { quakePts, quakes, quakeSize } from '../layers/quakes.js';
import { EVN, EVENT_SIZE, evPts, events } from '../layers/aurora.js';
import { satU } from '../layers/satellites.js';
import { occluded } from './labels.js';

const SLACK = 6, SMALLEST = 9, CLEAR = 60;     // screen pixels: reach around an icon's edge, least reach from its middle, and the clearing in the satellites
const ring = $('probeRing'), _w = new THREE.Vector3(), _p = new THREE.Vector3();
let on = null;                                  // { v: direction on the globe, size: pixels across } of the icon being read

// Where an icon is on the screen: _p.x, _p.y in pixels. False when the globe hides it.
function place(v) {
  spin.localToWorld(_w.copy(v)); if (occluded(_w)) return false;
  _p.copy(_w).project(eyeCam()); if (_p.z > 1) return false;
  _p.x = (_p.x + 1) / 2 * innerWidth; _p.y = (1 - _p.y) / 2 * innerHeight; return true;
}
const quakeText = q => `M${q.mag} · ${esc(q.place)} · ${ago(sim - q.t)} · ${q.depth} km deep`;
const eventText = e => `${esc(e.name)} · ${esc(EVN[e.type] || e.type)} · GDACS ${esc(e.alert)}`;

// What the icon nearest the pointer says, or '' when none is in reach. Remembers it for the ring.
export function markerText(x, y) {
  let best = null, near = Infinity, more = 0;
  const look = (item, size, text) => {
    if (!place(item.v)) return;
    const d = Math.hypot(_p.x - x, _p.y - y); if (d > Math.max(size / 2 + SLACK, SMALLEST)) return;
    more++; if (d < near) { near = d; best = { v: item.v, size, item, text }; }
  };
  if (quakePts && quakePts.visible) for (const q of quakes) { const age = sim - q.t; if (age >= 0 && age <= 7 * 864e5) look(q, quakeSize(q.mag), quakeText); }
  if (evPts && evPts.visible) for (const e of events) look(e, EVENT_SIZE, eventText);
  on = best;
  return best ? best.text(best.item) + (more > 1 ? ` · ${more - 1} more here` : '') : '';
}
export const clearMarker = () => { on = null; };

// Every frame: the ring stays on its icon while the globe turns, and the satellites around it fade out and back.
export function drawMarker(dt) {
  const seen = on && place(on.v), h = satU.hush.value;
  ring.style.display = seen ? 'block' : 'none';
  if (seen) {
    const s = Math.max(on.size + 10, 20); ring.style.width = ring.style.height = s + 'px';
    ring.style.transform = `translate3d(${_p.x - s / 2}px,${_p.y - s / 2}px,0)`;
    h.x = _p.x / innerWidth * 2 - 1; h.y = 1 - _p.y / innerHeight * 2;
  }
  h.z = HOLO ? 0 : Math.max(0, Math.min(1, h.z + (seen ? dt : -dt) * 6));   // the hologram draws many views, where one place on the screen means nothing
  satU.hushK.value.set(camera.aspect, 2 * CLEAR / innerHeight);
}
