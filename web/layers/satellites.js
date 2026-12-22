// Satellites: every tracked object as a point, computed in a worker a few times a second and glided between
// those positions on the graphics card, plus the stations' orbit lines.
import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { DPR, HOLO, LIGHT, root, spin, U } from '../core/stage.js';
import { sim, speed } from '../core/clock.js';
import { layerOn } from '../core/state.js';
import { RING_POINTS } from '../orbits.js';

export const satU = { f: { value: 0 }, sun: U.sun, px: { value: DPR }, squash: { value: HOLO ? 1 : 0 }, rs: { value: 1 }, sdim: { value: HOLO ? 0.45 : 1 }, pull: { value: 4 },
  hush: { value: new THREE.Vector3() }, hushK: { value: new THREE.Vector2(1, 0.15) } };   // satellites fade around the icon being pointed at (ui/markers.js): its place on the screen and how much; the screen's shape and the radius
const SHADE = HOLO ? 0.25 : 0.42;   // how bright a satellite in the Earth's shadow is drawn, against 1 in sunlight. In truth it is all but invisible, which left what looked like a hole over the night side
export let satPts = null, satNames = [], satKinds = [], stationIdx = [-1, -1], stationInfo = [null, null], craft = [], ships = [], flying = new Map(), satBusy = false, satN = 0;
// The stations' orbits, in the order of STATIONS in orbits.js: the ISS gold, Tiangong coral.
export const stationRings = [LIGHT ? 0xc76a00 : 0xffd479, LIGHT ? 0xb8321a : 0xff8f70].map(color => {
  const r = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color, transparent: true, opacity: LIGHT ? 0.7 : 0.45 }));
  r.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RING_POINTS * 3), 3)); r.frustumCulled = false; root.add(r); return r;
});
export const worker = new Worker('sat-worker.js', { type: 'module' });
worker.onmessage = e => {
  const m = e.data; if (m.planes) return;   // for the launches layer
  if (m.init) {
    satNames = m.names; satKinds = m.kinds; stationIdx = m.stations; craft = m.craft; satN = m.n;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.n * 3), 3));   // keyframe A
    g.setAttribute('posB', new THREE.BufferAttribute(new Float32Array(m.n * 3), 3));       // keyframe B
    g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(m.kinds), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    satPts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: satU, transparent: true, depthWrite: false, blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: `attribute float kind; attribute vec3 posB; uniform vec3 sun; uniform float px, squash, rs, sdim, pull, f; uniform vec3 hush; uniform vec2 hushK; varying vec3 vC; varying float vA;
        void main(){
          float la = length(position), lb = length(posB);
          if (la < 0.7 || lb < 0.7) { gl_Position = vec4(2.,2.,2.,1.); return; }
          // glide along the arc between two computed positions, so motion is smooth at any refresh rate
          vec3 p = mix(position, posB, f); p *= mix(la, lb, f)/max(length(p), 1e-4);
          if (squash > 0.5) { float r = length(p), h = r - 1.; p *= (1. + h/(1. + h*pull))/r; }   // high orbits pulled in to fit the display's depth
          vec4 w = modelMatrix*vec4(p,1.);
          float d = dot(w.xyz, sun); float perp = length(w.xyz - d*sun);
          bool day = d > 0. || perp > rs; float lit = day ? 1. : ${SHADE.toFixed(2)};
          vC = kind < .5 ? vec3(.95,.97,1.) : kind < 1.5 ? vec3(.55,.7,1.) : kind < 2.5 ? vec3(.8,.6,1.) : kind < 3.5 ? vec3(1.,.84,.45) : kind < 4.5 ? vec3(.5,1.,.85) : vec3(1.,.72,.55);
          if (!day) vC = mix(vC, vec3(.42,.55,1.), .55);   // and bluer, so that it reads as shade
          vA = lit*(kind > 2.5 && kind < 3.5 ? 2.5 : kind > 4.5 ? 1.6 : 0.45)*sdim;   // dimmer in the hologram, where thousands of out-of-focus dots turn into haze
          gl_Position = projectionMatrix*viewMatrix*w;
          if (hush.z > 0. && (kind < 2.5 || (kind > 3.5 && kind < 4.5))) vA *= 1. - hush.z*(1. - smoothstep(hushK.y*0.6, hushK.y, length((gl_Position.xy/gl_Position.w - hush.xy)*vec2(hushK.x, 1.))));
          gl_PointSize = (kind > 2.5 && kind < 3.5 ? 7. : kind > 4.5 ? 5. : 1.4)*px;
        }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; if (r > 1.) discard; gl_FragColor = ${LIGHT ? 'vec4(mix(vec3(.12,.3,.75), vC*.6, .35), clamp(vA*1.6, 0., .9)*(1. - r))' : 'vec4(vC*vA*(1. - r), 1.)'}; }`
    }));
    satPts.visible = layerOn.sats !== false;   // the orbits may arrive after the Satellites switch was turned off
    spin.add(satPts);
    const counts = [0, 0, 0, 0, 0, 0]; satKinds.forEach(k => counts[k]++);
    $('satN').innerHTML = `${m.n.toLocaleString()}<small>tracked objects</small>`;
    $('satBreak').innerHTML = [['Starlink', counts[1]], ['OneWeb', counts[2]], ['Navigation (GPS, Galileo…)', counts[4]], ['Everything else', counts[0] + counts[3] + counts[5]]].map(([a, b]) => `<b>${a}</b><span>${b.toLocaleString()}</span>`).join('');
    requestSats();
    return;
  }
  // New keyframe. The worker computes orbits a few times a second at most; between keyframes the graphics card glides
  // every satellite from A to B each frame. A new keyframe C waits until the glide reaches B, then B becomes A and C
  // becomes B. Nothing is recomputed here: B is already on the graphics card and C's array is used as it arrived.
  const at = satPts.geometry.attributes;
  satRT += (performance.now() - satSent - satRT) * 0.3;
  if (!satHave || m.t <= sim || satF() < 0 || satF() > 3) {   // first data, a late answer or a time jump: just show it
    at.position.array.set(m.pos); at.posB.array = m.pos; at.position.needsUpdate = at.posB.needsUpdate = true;
    satTA = satTB = m.t; satNext = null;
  } else if (m.t < satTB) rebase(m);   // nearer than the current target: the replay was slowed down, so aim at this one now
  else { satNext = m; takeNext(); }
  satHave = true; satU.f.value = Math.max(0, Math.min(satF(), 1.5));
  stationInfo = m.stations; ships = m.ships; flying = new Map(m.flying.map(([i, ...v]) => [i, v]));
  stationInfo.forEach((s, i) => { if (s && s.ring) { const p = stationRings[i].geometry.attributes.position; p.array.set(s.ring); p.needsUpdate = true; } });
  satBusy = false;
};
export let satTA = 0, satTB = 0, satHave = false, satSent = 0, satRT = 80;
export const satF = () => satTB > satTA ? (sim - satTA) / (satTB - satTA) : 0;
// The one case that still needs every satellite worked out in script: the replay speed dropped, so the current target is far
// ahead and a nearer one has arrived. Where each satellite is drawn right now becomes the start, and the new keyframe the target.
function rebase(m) {
  const at = satPts.geometry.attributes, A = at.position.array, B = at.posB.array, f = Math.min(satF(), 1.5);
  for (let i = 0; i < A.length; i += 3) {
    const ax = A[i], ay = A[i + 1], az = A[i + 2], bx = B[i], by = B[i + 1], bz = B[i + 2];
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
    if (la < 0.7 || lb < 0.7) { A[i] = bx; A[i + 1] = by; A[i + 2] = bz; continue; }
    const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f, k = (la + (lb - la) * f) / (Math.hypot(x, y, z) || 1);
    A[i] = x * k; A[i + 1] = y * k; A[i + 2] = z * k;
  }
  at.posB.array = m.pos; at.position.needsUpdate = at.posB.needsUpdate = true;
  satTA = sim; satTB = m.t; satNext = null;
}
export let satNext = null;   // a keyframe that has arrived and is waiting for the glide to reach B
function takeNext() {
  if (!satNext || (satTB > satTA && sim < satTB)) return;
  if (satNext.t <= satTB) { satNext = null; return; }      // older than what is shown: drop it
  const g = satPts.geometry, a = g.attributes.position, b = g.attributes.posB;
  g.setAttribute('position', b);                           // B becomes A: same data, already uploaded
  a.array = satNext.pos; a.needsUpdate = true; g.setAttribute('posB', a);   // the old A's buffer is refilled with C
  satTA = satTB; satTB = satNext.t; satNext = null;
}
export let satLast = 0;
export function requestSats() {
  if (!satPts) return;
  takeNext();
  const f = satF(); satU.f.value = Math.max(0, Math.min(f, 1.5));
  if (satBusy) return;
  const n = performance.now(), jumped = satHave && (f < 0 || f > 3 || (satTB === satTA && Math.abs(sim - satTB) > 1500 * Math.max(speed, 1)));
  // live: one keyframe a second is plenty. Replay: back to back, which the glide turns into smooth motion.
  const gap = speed <= 1 ? 1000 : 50;
  if (!jumped && satHave && n - satLast < gap) return;
  if (speed === 0 && satHave && satTB === sim) return;
  const lead = jumped || !satHave ? 0 : (gap + Math.max(250, satRT * 2.2)) * speed;   // aim far enough ahead that the answer arrives before it is needed
  satLast = satSent = n; satBusy = true; worker.postMessage({ t: sim + lead });
}
