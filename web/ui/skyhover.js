// What the pointer is over in the sky: the nearest drawn star (name, designation, brightness) and the constellation there.
import * as THREE from 'three';
import { R2D } from '../core/math.js';
import { HOLO, camera } from '../core/stage.js';
import { afterFirst, getFile } from '../core/loading.js';
import { starDir, starGroup, starMag } from '../layers/sky.js';

// data/skynames.json (made by tools/skynames.py): names for the drawn stars that have one, the 88 constellations, and a
// half-degree map of which constellation each bit of sky belongs to. Without it stars are still read out, just unnamed.
let con = null, grid = null, step = 0.5, cols = 720; const named = new Map();
export let skyNames = false;
afterFirst.then(() => getFile('data/skynames.json', 'json', true)).then(d => {
  step = d.step; cols = Math.round(360 / step); con = d.con;
  grid = new Uint8Array(cols * d.grid.length);
  d.grid.forEach((row, r) => { let c = r * cols; for (let i = 0; i < row.length; i += 2) { grid.fill(row[i], c, c + row[i + 1]); c += row[i + 1]; } });
  for (const [i, name, desig] of d.stars) named.set(i, [name, desig]);
  skyNames = true;
}).catch(() => console.warn('[earth-live] data/skynames.json did not load; stars and constellations stay unnamed'));

const _q = new THREE.Quaternion(), _d = new THREE.Vector3();
const conAt = (x, y, z) => {   // direction in the sky frame, the one radec() in core/geo.js builds
  if (!grid) return '';
  const dec = Math.asin(Math.max(-1, Math.min(1, y))) * R2D, ra = ((Math.atan2(-z, x) * R2D) % 360 + 360) % 360;
  const r = Math.min(grid.length / cols - 1, Math.floor((90 - dec) / step)), c = Math.min(cols - 1, Math.floor(ra / step));
  return con[grid[r * cols + c]][1];
};
const magText = m => `magnitude ${m < 0 ? '−' : ''}${Math.abs(m).toFixed(1)}`;

// dir: the pointer's ray direction in world space. Returns '' where there is nothing to say.
export function skyText(dir) {
  if (HOLO || !starGroup.visible || !starDir) return '';
  _d.copy(dir).applyQuaternion(starGroup.getWorldQuaternion(_q).invert()).normalize();
  // A star counts as under the pointer within 9 screen pixels; among those, the brightest wins
  const reach = 9 * 2 * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / innerHeight, min = Math.cos(reach);
  let best = -1;
  for (let i = 0, n = starMag.length; i < n; i++) {
    const k = i * 3;
    if (starDir[k] * _d.x + starDir[k + 1] * _d.y + starDir[k + 2] * _d.z > min && (best < 0 || starMag[i] < starMag[best])) best = i;
  }
  if (best < 0) { const c = conAt(_d.x, _d.y, _d.z); return c ? `${c} · constellation` : ''; }
  const k = best * 3, c = conAt(starDir[k], starDir[k + 1], starDir[k + 2]), [name, desig] = named.get(best) || ['', ''];
  return [name || desig || 'Star', name && desig, magText(starMag[best]), c && `in ${c}`].filter(Boolean).join(' · ');
}
