// Satellites: every tracked object as a point, computed in a worker a few times a second and glided between
// those positions on the graphics card, plus the space station's ground ring.
import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { DPR, HOLO, LIGHT, root, spin, U } from '../core/stage.js';
import { sim, speed } from '../core/clock.js';

export const satU = { f: { value: 0 }, sun: U.sun, px: { value: DPR }, squash: { value: HOLO ? 1 : 0 }, rs: { value: 1 }, sdim: { value: HOLO ? 0.45 : 1 }, pull: { value: 4 } };
export let satPts = null, satNames = [], satKinds = [], issIdx = -1, issInfo = null, satBusy = false, satN = 0;
export const issRing = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: LIGHT ? 0xc76a00 : 0xffd479, transparent: true, opacity: LIGHT ? 0.7 : 0.45 }));
issRing.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(97 * 3), 3));
root.add(issRing);
export const worker = new Worker('sat-worker.js');
worker.onmessage = e => {
  const m = e.data;
  if (m.init) {
    satNames = m.names; satKinds = m.kinds; issIdx = m.iss; satN = m.n;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.n * 3), 3));   // keyframe A
    g.setAttribute('posB', new THREE.BufferAttribute(new Float32Array(m.n * 3), 3));       // keyframe B
    g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(m.kinds), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    satPts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: satU, transparent: true, depthWrite: false, blending: LIGHT ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: `attribute float kind; attribute vec3 posB; uniform vec3 sun; uniform float px, squash, rs, sdim, pull, f; varying vec3 vC; varying float vA;
        void main(){
          float la = length(position), lb = length(posB);
          if (la < 0.7 || lb < 0.7) { gl_Position = vec4(2.,2.,2.,1.); return; }
          // glide along the arc between two computed positions, so motion is smooth at any refresh rate
          vec3 p = mix(position, posB, f); p *= mix(la, lb, f)/max(length(p), 1e-4);
          if (squash > 0.5) { float r = length(p), h = r - 1.; p *= (1. + h/(1. + h*pull))/r; }   // high orbits pulled in to fit the display's depth
          vec4 w = modelMatrix*vec4(p,1.);
          float d = dot(w.xyz, sun); float perp = length(w.xyz - d*sun);
          float lit = (d > 0. || perp > rs) ? 1. : 0.12;
          vC = kind < .5 ? vec3(.95,.97,1.) : kind < 1.5 ? vec3(.55,.7,1.) : kind < 2.5 ? vec3(.8,.6,1.) : kind < 3.5 ? vec3(1.,.84,.45) : vec3(.5,1.,.85);
          vA = lit*(kind > 2.5 && kind < 3.5 ? 2.5 : 0.45)*sdim;   // dimmer in the hologram, where thousands of out-of-focus dots turn into haze
          gl_Position = projectionMatrix*viewMatrix*w;
          gl_PointSize = (kind > 2.5 && kind < 3.5 ? 7. : 1.4)*px;
        }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; if (r > 1.) discard; gl_FragColor = ${LIGHT ? 'vec4(mix(vec3(.12,.3,.75), vC*.6, .35), clamp(vA*1.6, 0., .9)*(1. - r))' : 'vec4(vC*vA*(1. - r), 1.)'}; }`
    }));
    spin.add(satPts);
    const counts = [0, 0, 0, 0, 0]; satKinds.forEach(k => counts[k]++);
    $('satN').innerHTML = `${m.n.toLocaleString()}<small>tracked objects</small>`;
    $('satBreak').innerHTML = [['Starlink', counts[1]], ['OneWeb', counts[2]], ['Navigation (GPS, Galileo…)', counts[4]], ['Everything else', counts[0] + counts[3]]].map(([a, b]) => `<b>${a}</b><span>${b.toLocaleString()}</span>`).join('');
    requestSats();
    return;
  }
  // New keyframe. The worker computes orbits a few times a second at most; between keyframes the graphics card
  // glides every satellite from A to B each frame. A becomes "where everything is drawn right now", so nothing jumps.
  const at = satPts.geometry.attributes, A = at.position.array, B = at.posB.array;
  satRT += (performance.now() - satSent - satRT) * 0.3;
  if (!satHave || m.t <= sim || satF() < 0 || satF() > 3) { A.set(m.pos); B.set(m.pos); satTA = satTB = m.t; }   // first data, a late answer or a time jump: just show it
  else {
    const f = Math.min(satF(), 1.5);
    for (let i = 0; i < A.length; i += 3) {
      const ax = A[i], ay = A[i + 1], az = A[i + 2], bx = B[i], by = B[i + 1], bz = B[i + 2];
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
      if (la < 0.7 || lb < 0.7) { A[i] = bx; A[i + 1] = by; A[i + 2] = bz; continue; }
      const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f, k = (la + (lb - la) * f) / (Math.hypot(x, y, z) || 1);
      A[i] = x * k; A[i + 1] = y * k; A[i + 2] = z * k;
    }
    B.set(m.pos); satTA = sim; satTB = m.t;
  }
  satHave = true; at.position.needsUpdate = at.posB.needsUpdate = true; satU.f.value = Math.max(0, Math.min(satF(), 1.5));
  if (m.iss) { issInfo = m.iss; issRing.geometry.attributes.position.array.set(m.iss.ring); issRing.geometry.attributes.position.needsUpdate = true; }
  satBusy = false;
};
export let satTA = 0, satTB = 0, satHave = false, satSent = 0, satRT = 80;
export const satF = () => satTB > satTA ? (sim - satTA) / (satTB - satTA) : 0;
export let satLast = 0;
export function requestSats() {
  if (!satPts) return;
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
