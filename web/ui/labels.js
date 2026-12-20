// Text labels pinned to places on the globe.
import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { eyeCam, root } from '../core/stage.js';

export const labels = [];
export function addLabel(cls, pos, html, surface) {
  const el = document.createElement('div'); el.className = 'tag ' + cls; $('labels').appendChild(el);
  const L = { el, pos, html, surface, on: true, last: '' }; labels.push(L); return L;
}
export const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
export function occluded(p) { // is world point p hidden by the Earth from the camera?
  const c = eyeCam().position, d = tmp2.subVectors(p, c), len = d.length(); d.divideScalar(len);
  const b = c.dot(d), cc = c.lengthSq() - 0.998 * root.scale.x * root.scale.x; const disc = b * b - cc; if (disc < 0) return false;
  const t = -b - Math.sqrt(disc); return t > 0 && t < len - 1e-3;
}
export function drawLabels() {
  for (const L of labels) {
    if (!L.on) { L.el.style.opacity = 0; continue; }
    const p = L.pos(); if (!p) { L.el.style.opacity = 0; continue; }
    const hid = occluded(p); tmp.copy(p).project(eyeCam());
    if (hid || tmp.z > 1) { L.el.style.opacity = 0; continue; }
    const h = L.html(); if (h !== L.last) { L.el.innerHTML = h; L.last = h; }
    L.el.style.opacity = 1;
    L.el.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-140%)`;
  }
}
