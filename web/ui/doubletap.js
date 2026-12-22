// A double tap or double click zooms into what is under it: a station's close-up view, an icon, a ship, a satellite (which the camera
// then follows), a city pin, or else the ground there, which comes nearer with every double tap.
import * as THREE from 'three';
import { esc } from '../core/dom.js';
import { RE } from '../core/math.js';
import { DISPLAY, HOLO, controls, eyeCam, renderer, root, spin, vcam } from '../core/stage.js';
import { layerOn } from '../core/state.js';
import { cityGroup } from '../layers/cities.js';
import { enlarged, stations } from '../layers/craft.js';
import { strongest } from '../layers/quakes.js';
import { craft, satN, satNames, satPts, stationIdx } from '../layers/satellites.js';
import { addLabel, occluded } from './labels.js';
import { markerAt } from './markers.js';
import { satPos, satText, stationPos } from './overhead.js';
import { hitEarth, mouse, ray } from './probe.js';
import { flight, flights, flyTo, setTour, toInertial, tourOn, worldOf } from './tour.js';
import { visit, visiting } from './visit.js';

const QUICK = 350, STILL = 10, SAME = 30;   // milliseconds between the taps; pixels a tap may slide and the second may be off
const HALF = [54, 28];                      // metres from the middle of each station to its furthest solar panel
const ABOVE = .3, ALONE = 16;               // how far above a satellite the camera stays, in Earth radii; pixels around one that must hold no other
let chase = null;                           // the satellite being followed: { i, r: its distance from the Earth's centre, n: which flight leads to it, there: arrived }
let named = null;                           // { pos, html, item } of what was zoomed into, named until the camera moves away
const _s = new THREE.Vector3();

// Pixels between a place in the world and the tap; Infinity when the globe hides it or it is behind the camera.
function away(p, x, y) {
  if (!p || occluded(p)) return Infinity;
  _s.copy(p).project(eyeCam()); return _s.z > 1 ? Infinity : Math.hypot((_s.x + 1) / 2 * innerWidth - x, (1 - _s.y) / 2 * innerHeight - y);
}
const nearer = () => Math.max(controls.minDistance, 1 + (vcam.position.length() - 1) * .45);
function go(dir, dist, dur, label = null, done) { if (tourOn) setTour(false); chase = null; named = label; flyTo(dir, dist, dur, done); }
function followSat(i, label) {
  const r = toInertial(satPos(i)).length();   // in the frame the camera moves in: the hologram draws the whole globe at another size
  if (r + ABOVE > controls.maxDistance) return;
  let last = satPos(i);   // its orbit can be unknown for a moment after a jump in time
  go(() => last = satPos(i) || last, r + ABOVE, 2.4, label, () => { if (chase) chase.there = true; }); chase = { i, r, n: flights };
}

export function zoomInto(x, y, finger) {
  if (visiting()) return;
  const reach = finger ? 26 : 14;
  if (layerOn.iss !== false) {
    const px = innerHeight / 2 / Math.tan(eyeCam().fov * Math.PI / 360);   // pixels that something as wide as it is far away takes up
    let best = -1, near = 1;
    stationIdx.forEach((i, k) => {
      const p = stationPos(k); if (!p) return;
      const size = stations[k].visible ? HALF[k] * enlarged(k) * root.scale.x / (RE * 1000) / p.distanceTo(eyeCam().position) * px : 0;
      const d = away(p, x, y) / Math.max(reach, size); if (d < near) { near = d; best = k; }
    });
    if (best >= 0) { if (HOLO) followSat(stationIdx[best], null); else { chase = named = null; visit(best); } return; }
  }
  const m = markerAt(x, y, finger ? 16 : 6);
  if (m) {
    const [head, ...rest] = m.text(m.item).split(' · ');
    go(() => worldOf(m.item.v), Math.min(1.45, nearer()), 2.4, { pos: () => worldOf(m.item.v), html: `<b>${head}</b><em>${rest.join(' · ')}</em>`, item: m.item }); return;
  }
  if (layerOn.iss !== false) {
    let best = null, near = reach; for (const c of craft) { const d = away(satPos(c.i), x, y); if (d < near) { near = d; best = c; } }
    if (best) { followSat(best.i, null); return; }   // ships carry a label of their own
  }
  { let best = null, near = reach; for (const s of cityGroup.children) { const d = away(worldOf(s.position), x, y); if (d < near) { near = d; best = s; } }
    if (cityGroup.visible && best) { go(() => worldOf(best.position), Math.min(1.25, nearer()), 2.4); return; } }
  if (satPts && satPts.visible && !HOLO) {   // from far out thousands of satellites cover the globe and the ground is meant; one standing alone was aimed at
    let best = -1, near = Infinity, close = 0;
    for (let i = 0; i < satN; i++) { const d = away(satPos(i), x, y); if (d < ALONE) close++; if (d < near) { near = d; best = i; } }
    if (close === 1 && near < 12) {
      followSat(best, { pos: () => satPos(best), html: () => { const p = satPos(best); return `<b>${esc(satNames[best])}</b><em>${p ? satText(p) : ''}</em>`; } }); return;
    }
  }
  mouse.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(mouse, eyeCam());
  const h = hitEarth(); if (!h) return;
  const v = spin.worldToLocal(h.point.clone()).normalize(); go(() => worldOf(v), nearer(), 1.4);
}

// Every frame, after the camera controls: stay above the satellite being followed. The wheel still changes the distance.
export function stepChase() {
  if (named && vcam.position.length() > 2.6 && !flight && chase === null) named = null;
  if (chase === null) return;
  if (tourOn || visiting() || flights !== chase.n || (!flight && !chase.there)) { chase = null; return; }   // sent elsewhere, or stopped on the way by a tap
  const w = flight ? null : satPos(chase.i); if (!w) return;
  const p = toInertial(w), r = p.length(), d = vcam.position.length() + r - chase.r; chase.r = r;   // some orbits are long ellipses: rise and sink with it
  vcam.position.copy(p.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, d)))); vcam.lookAt(0, 0, 0);
}
export const chased = () => chase === null ? null : satNames[chase.i];
addLabel('ship', () => named && !visiting() && !(named.item && named.item === strongest()) ? named.pos() : null, () => !named ? '' : typeof named.html === 'function' ? named.html() : named.html);   // the strongest earthquake has its own label

// Timed by when the finger or button moved (timeStamp), so a slow frame does not split a double tap. Taps are told apart here and not by the browser's dblclick, which phones do not send dependably where the page handles touches itself.
const el = renderer.domElement; let down = null, last = null;
if (!DISPLAY) {   // on a second screen a double click means full screen
  el.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { down = last = null; return; }   // two fingers: a pinch
    down = e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  });
  el.addEventListener('pointermove', e => {
    if (down && e.isPrimary && Math.hypot(e.clientX - down.x, e.clientY - down.y) > STILL) { down = last = null; chase = null; }   // a drag, which also ends the following
  });
  el.addEventListener('pointercancel', () => { down = last = null; });
  el.addEventListener('pointerup', e => {
    if (!e.isPrimary || !down) return;
    const t = down; down = null;
    if (e.timeStamp - t.t > QUICK) { last = null; return; }
    if (last && t.t - last.t < QUICK && Math.hypot(t.x - last.x, t.y - last.y) < SAME) { last = null; zoomInto(t.x, t.y, e.pointerType !== 'mouse'); }
    else last = { x: t.x, y: t.y, t: e.timeStamp };
  });
}
