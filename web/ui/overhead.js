// Naming what is under a point: nearest city or ocean, for the Sun and the space station.
import * as THREE from 'three';
import { RE, gcDist } from '../core/math.js';
import { CITIES } from '../data/places.js';
import { U, root, spin } from '../core/stage.js';
import { A } from '../core/clock.js';
import { T } from '../layers/earth.js';
import { satPts, satU, stationIdx } from '../layers/satellites.js';

export let waterCtx = null;
T.spec.onUpdate = null;
export function isWater(lat, lon) {
  if (!waterCtx) { const img = T.spec.image; if (!img || !img.width) return false; const c = document.createElement('canvas'); c.width = 512; c.height = 256; waterCtx = c.getContext('2d', { willReadFrequently: true }); waterCtx.drawImage(img, 0, 0, 512, 256); }
  const x = Math.floor((lon + 180) / 360 * 511), y = Math.floor((90 - lat) / 180 * 255);
  return waterCtx.getImageData(x, y, 1, 1).data[0] > 128;
}
export function ocean(lat, lon) {
  if (lat < -60) return 'Southern Ocean'; if (lat > 66) return 'Arctic Ocean';
  if (lon > 20 && lon < 120 && lat < 30) return 'Indian Ocean';
  if (lon > -70 && lon <= 20 && !(lat < 10 && lon < -80)) return 'Atlantic Ocean';
  if (lon > -100 && lon <= -70 && lat > 8) return 'Atlantic Ocean';
  return 'Pacific Ocean';
}
export function placeName(lat, lon) {
  let best = null, bd = 1e9; for (const c of CITIES) { const d = gcDist(lat, lon, c.lat, c.lon); if (d < bd) { bd = d; best = c; } }
  if (isWater(lat, lon) && bd > 300) return ocean(lat, lon);
  return bd < 900 ? 'Near ' + best.n : (isWater(lat, lon) ? ocean(lat, lon) : `${Math.abs(lat).toFixed(0)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(0)}°${lon >= 0 ? 'E' : 'W'}`);
}
export const sunPlace = () => placeName(A.subLat, A.subLon);
const _at = new THREE.Vector3();   // its own: labels ask for positions while they are being placed
// Where one object of the orbit file is drawn right now, in the world; null while its orbit is not known.
export function satPos(k) {
  if (!satPts || !(k >= 0)) return null;
  const a = satPts.geometry.attributes.position.array, b = satPts.geometry.attributes.posB.array, i = k * 3, f = satU.f.value;
  _at.set(a[i] + (b[i] - a[i]) * f, a[i + 1] + (b[i + 1] - a[i + 1]) * f, a[i + 2] + (b[i + 2] - a[i + 2]) * f);
  return _at.lengthSq() < .5 ? null : _at.clone().applyMatrix4(spin.matrixWorld);
}
// Whether a place in the world is in the Earth's shadow: behind the Earth as seen from the Sun, and no further out than its edge.
export function shaded(p) { const d = p.dot(U.sun.value); return d < 0 && p.lengthSq() - d * d < root.scale.x * root.scale.x; }
export const satText = p => `${Math.round((p.length() / root.scale.x - 1) * RE).toLocaleString()} km up`;
export const stationPos = s => satPos(stationIdx[s]);   // 0 = ISS, 1 = Tiangong
