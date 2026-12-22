// The close-up view of a space station: the camera flies along beside it, a drag turns around it and the wheel moves nearer or away.
// Zooming out far enough, Escape, the button, or a flight to anywhere else ends it.
import * as THREE from 'three';
import { $, reduce } from '../core/dom.js';
import { HOLO, controls, renderer, root, vcam } from '../core/stage.js';
import { stationIdx } from '../layers/satellites.js';
import { closeUp, enlarged, newPose, pose, setCloseUp } from '../layers/craft.js';
import { STATIONS } from '../orbits.js';
import { stationPos } from './overhead.js';
import { flight, flyTo, setTour, tourOn } from './tour.js';

const CLOSEST = .036, FURTHEST = .3, at = newPose(), box = $('visit');
let view = null, back = null;   // view: { az, el, dist, t0, p0, q0 } while visiting; back: { q, t0 } while the camera turns to the globe again
const smooth = k => k * k * (3 - 2 * k);
const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export const visiting = () => !!view;
export function visit(k) {
  if (HOLO || !stationPos(k)) return;
  if (tourOn) setTour(false); if (view) leave(false);
  flyTo(() => stationPos(k) || new THREE.Vector3(1, 0, 0), 1.32, 3, () => {
    controls.enabled = false; setCloseUp({ k, mix: 0 });
    view = { az: 2.5, el: .42, dist: k ? .052 : .068, t0: performance.now(), p0: vcam.position.clone(), q0: vcam.quaternion.clone(), touched: 0 };
    $('visitP').textContent = STATIONS[k].name === 'ISS' ? 'The International Space Station' : STATIONS[k].name; $('visitS').textContent = ''; box.style.display = 'block';
  });
}
export function leave(fly = true) {
  if (!view) return;
  const k = closeUp.k; view = null; setCloseUp(null); box.style.display = 'none'; back = { q: vcam.quaternion.clone(), t0: performance.now() };
  if (fly) flyTo(() => stationPos(k) || new THREE.Vector3(1, 0, 0), 2.2, 2.4); else if (!flight) controls.enabled = true;
}
// Every frame, after the camera flights.
export function stepVisit(now, dt) {
  if (view && flight) leave(false);   // sent somewhere else
  if (back) { const e = smooth(Math.min(1, (now - back.t0) / (reduce ? 1 : 1400))); _q.copy(vcam.quaternion); vcam.quaternion.slerpQuaternions(back.q, _q, e); if (e >= 1) back = null; }
  if (!view || !pose(stationIdx[closeUp.k], at)) return;
  if (!reduce && now - view.touched > 6000) view.az += dt * .05;   // a slow turn while nobody is steering
  const e = smooth(Math.min(1, (now - view.t0) / (reduce ? 1 : 2200))); closeUp.mix = e;
  _t.set(Math.cos(view.el) * Math.cos(view.az), Math.sin(view.el), Math.cos(view.el) * Math.sin(view.az)).multiplyScalar(view.dist).applyQuaternion(at.q).add(at.p); if (_t.length() < 1.02) _t.setLength(1.02);
  _u.copy(at.p).normalize(); _q.setFromRotationMatrix(_m.lookAt(_t, at.p, _u));
  vcam.position.lerpVectors(view.p0, _t, e); vcam.quaternion.slerpQuaternions(view.q0, _q, e); vcam.updateMatrixWorld();
  const says = `Drawn about ${enlarged(closeUp.k).toLocaleString()} times its real size. Position, height and direction are real; which port a ship is at is assumed.`; if (e >= 1 && $('visitS').textContent !== says) $('visitS').textContent = says;
}
const zoom = f => { view.dist = Math.max(CLOSEST, view.dist * f); view.touched = performance.now(); if (view.dist > FURTHEST) leave(); };
const held = new Map(), el = renderer.domElement; let pinch = 0;
el.addEventListener('pointerdown', e => { if (view) held.set(e.pointerId, [e.clientX, e.clientY]); });
el.addEventListener('pointermove', e => {
  const p = held.get(e.pointerId); if (!p) return; if (!view) { held.clear(); return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; held.set(e.pointerId, [e.clientX, e.clientY]);
  if (held.size === 1) { view.az += dx * .006; view.el = Math.max(-.15, Math.min(1.45, view.el + dy * .006)); view.touched = performance.now(); return; }
  const [a, b] = [...held.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0 && gap > 0) zoom(pinch / gap); pinch = gap;
});
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => { held.delete(e.pointerId); pinch = 0; }));
el.addEventListener('wheel', e => { if (view) { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003)); } }, { passive: false });
addEventListener('keydown', e => { if (view && e.key === 'Escape') leave(); });
$('visitB').addEventListener('click', () => leave());
STATIONS.forEach((s, k) => { const b = $('station' + k).querySelector('.close'); if (HOLO) b.remove(); else b.addEventListener('click', () => visit(k)); });
