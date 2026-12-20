// City lights: the places the viewer has looked up, lit on the globe.
import * as THREE from 'three';
import { esc } from '../core/dom.js';
import { llv } from '../core/geo.js';
import { spin } from '../core/stage.js';
import { earth } from './surface.js';
import { glowTex } from './sky.js';
import { addLabel } from '../ui/labels.js';

export const cityGroup = new THREE.Group(); spin.add(cityGroup);
export const cityTex = glowTex([[0, '#fff'], [0.12, '#d8ffe9'], [0.35, 'rgba(90,255,160,.35)'], [1, 'rgba(60,255,140,0)']]);
export let lit = [];
try { lit = JSON.parse(localStorage.getItem('earth-lit') || '[]'); } catch (e) { lit = []; }
export function addCity(c, save = true) {
  if (lit.some(x => x.n === c.n) && save) return;
  // sizeAttenuation off: the pin keeps the same size on screen however far you zoom in
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cityTex, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, color: new THREE.Color(2, 2, 2) }));
  s.position.copy(llv(c.lat, c.lon, 1.006)); s.scale.setScalar(0.011); s.userData = c; cityGroup.add(s);
  if (save) { lit.push(c); try { localStorage.setItem('earth-lit', JSON.stringify(lit.slice(-40))); } catch (e) {} }
  addLabel('city', () => s.getWorldPosition(new THREE.Vector3()), () => `<b>${esc(c.n)}</b>`, true);
}
