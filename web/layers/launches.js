// Rocket launches of the last two days and the coming week: a mark on each pad and, once a rocket has left, its simulated
// climb and its booster's way back (see core/ascent.js for what is real in it). The pads, times and results are Launch Library's.
import * as THREE from 'three';
import { DPR, LIGHT, spin } from '../core/stage.js';
import { llv } from '../core/geo.js';
import { sim } from '../core/clock.js';
import { layerOn } from '../core/state.js';
import { ascentPath, boosterPath, guessAzimuth, BOOSTER_DOWN } from '../core/ascent.js';
import { worker } from './satellites.js';

export const PAD_SIZE = 11, SHOWN_H = 3;            // screen pixels across; hours a flown path stays on the globe
export let launches = [];
const group = new THREE.Group(); spin.add(group);
export const showLaunches = on => { group.visible = on; };
const FLOWN = new Set(['Success', 'Deployed', 'Failure', 'Partial Failure', 'In Flight']);
export const hasFlown = L => FLOWN.has(L.status) || (L.status === 'Go' && sim - L.t > 0 && sim - L.t < 36e5);   // a "go" whose moment has just passed is taken as under way until the feed says more
const exact = new Map();                            // launch designator -> direction from the pad, from the payload's own orbit
let pads = null;

const line = (pts, color, age) => {
  const n = pts.length - 1, pos = new Float32Array(n * 6), at = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { pos.set(pts[i].p, i * 6); pos.set(pts[i + 1].p, i * 6 + 3); at[i * 2] = pts[i].t; at[i * 2 + 1] = pts[i + 1].t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('at', new THREE.BufferAttribute(at, 1));
  // Screens draw lines one pixel thin, which is lost over bright cloud. Dots along the path give it body; the line joins them up close.
  const dots = new THREE.BufferGeometry(), many = [], when = []; for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const u = k / 6, a = pts[i], b = pts[i + 1]; many.push(...a.p.map((x, j) => x + (b.p[j] - x) * u)); when.push(a.t + (b.t - a.t) * u); }
  dots.setAttribute('position', new THREE.Float32BufferAttribute(many, 3)); dots.setAttribute('at', new THREE.Float32BufferAttribute(when, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { age, tint: { value: new THREE.Color(color) }, px: { value: DPR } },
    vertexShader: 'attribute float at; uniform float age, px; varying float vAt; void main(){ vAt = at; gl_PointSize = (2.4 + 4.*exp(min(0., at - age)/8.))*px; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float age; uniform vec3 tint; varying float vAt; void main(){ if (vAt > age) discard;
      float head = exp((vAt - age)/25.), fade = 1. - smoothstep(${SHOWN_H * 3600 - 1800}., ${SHOWN_H * 3600}., age); gl_FragColor = vec4(mix(tint, vec3(${LIGHT ? '0.' : '1.'}), head*.7), max(.8, head)*fade); }` });
  const both = new THREE.Group(); both.add(new THREE.LineSegments(g, mat), new THREE.Points(dots, mat)); return both;
};
function buildPath(L) {
  if (L.path) { L.path.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); group.remove(L.path); L.path = null; }
  const az = exact.get(L.cospar) ?? guessAzimuth(L); if (az === null) return;
  L.az = az; L.age = { value: -1 }; L.track = ascentPath(L, az); L.path = new THREE.Group(); L.path.visible = false;
  L.path.add(line(L.track, LIGHT ? 0xc24a00 : 0xffa04d, L.age));
  L.back = L.stages.filter(s => s.tried).map(s => ({ ...s, track: boosterPath(L, az, s), down: s.sea || s.lat == null ? BOOSTER_DOWN.sea : BOOSTER_DOWN.land }));
  for (const b of L.back) L.path.add(line(b.track, LIGHT ? 0x1f63b8 : 0x7fd3ff, L.age));
  group.add(L.path);
}
export function buildLaunches(list) {
  for (const L of launches) { L.path && group.remove(L.path); L.path && L.path.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); }
  launches = (list || []).map(r => ({ ...r, v: llv(r.lat, r.lon, 1.003), track: null, back: [], path: null }));
  launches.forEach(buildPath);
  const g = new THREE.BufferGeometry(), pos = new Float32Array(launches.length * 3), col = new Float32Array(launches.length * 3);
  launches.forEach((L, i) => L.v.toArray(pos, i * 3));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (pads) { pads.geometry.dispose(); pads.geometry = g; } else {
    pads = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { px: { value: DPR } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 color; uniform float px; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vec3 n = normalize(mat3(modelViewMatrix)*position);
        if (dot(n, normalize(-mv.xyz)) < 0.) { gl_Position = vec4(2.,2.,2.,1.); return; } vC = color; gl_Position = projectionMatrix*mv; gl_PointSize = ${PAD_SIZE}.*px; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 d = gl_PointCoord; float e = min(d.y*.5 - abs(d.x - .5), .95 - d.y); if (e < 0.) discard; gl_FragColor = vec4(vC*(e < .09 ? 1. : .35), e < .09 ? 1. : .65); }` }));
    pads.frustumCulled = false; group.add(pads);
  }
  group.visible = layerOn.launches !== false; askPlanes();
}
// Ask the satellite worker for the direction each flown payload's orbit has at its pad. Also called when new orbits are in.
export function askPlanes() {
  const ask = launches.filter(L => L.cospar && !exact.has(L.cospar)).map(L => ({ d: L.cospar, t: L.t, lat: L.lat, lon: L.lon }));
  if (ask.length) worker.postMessage({ planes: ask });
}
worker.addEventListener('message', e => {
  if (e.data.init) return askPlanes();
  if (!e.data.planes) return;
  for (const [d, az] of e.data.planes) { exact.set(d, az); launches.filter(L => L.cospar === d).forEach(buildPath); }
});
const TINT = { ahead: LIGHT ? [.1, .45, .75] : [.5, .83, 1], ok: LIGHT ? [.1, .5, .2] : [.55, 1, .65], bad: LIGHT ? [.75, .1, .05] : [1, .35, .25] };
export function drawLaunches() {
  if (!pads || !group.visible) return;
  const col = pads.geometry.attributes.color;
  launches.forEach((L, i) => {
    const age = (sim - L.t) / 1000, up = age >= 0 && hasFlown(L);
    col.array.set(TINT[!up ? 'ahead' : /Failure/.test(L.status) ? 'bad' : 'ok'], i * 3);
    if (L.path) { L.path.visible = up && age < SHOWN_H * 3600; L.age.value = age; }
  });
  col.needsUpdate = true;
}
// Where along a simulated path a rocket or booster is, age seconds after liftoff (globe frame); its end once it is there.
export function along(track, age, out) {
  let i = 1; while (i < track.length - 1 && track[i].t < age) i++;
  const a = track[i - 1], b = track[i], k = Math.max(0, Math.min(1, (age - a.t) / (b.t - a.t))); return out.set(a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k);
}
