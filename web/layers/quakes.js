// Earthquakes: markers, felt-area rings, ShakeMap contours and the ground ripple.
import * as THREE from 'three';
import { llv } from '../core/geo.js';
import { DPR, U, spin } from '../core/stage.js';
import { sim } from '../core/clock.js';
import { MAXW, QUAKE_GLSL, quakeU } from './earth.js';

export let quakes = [], quakePts = null;
export const strongest = () => quakes.filter(q => q.t <= sim && sim - q.t < 864e5).sort((a, b) => b.mag - a.mag)[0];   // of the last 24 hours
export const waveU = { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun };
export const waves = new THREE.Mesh(new THREE.SphereGeometry(1.002, 160, 80), new THREE.ShaderMaterial({
  uniforms: waveU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec3 vL; void main(){ vL = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `${QUAKE_GLSL}
    uniform vec4 qp[${MAXW}]; uniform float qa[${MAXW}]; uniform vec2 qr[${MAXW}]; varying vec3 vL;
    void main(){
      vec3 col = vec3(0.), n = normalize(vL);   // re-normalised per pixel: the interpolated value is not unit length, which made small rings polygons
      for (int i = 0; i < ${MAXW}; i++){
        float age = qa[i]; if (age < 0.) continue;
        float ang = quakeAng(n, qp[i].xyz);   // exact angle from the epicentre, also for tiny rings
        float m = qp[i].w, amp = max((m - 3.5)*0.35, 0.2);
        float reach = qr[i].x, vs = qr[i].y, vp = vs*4.4, felt = reach/vs;   // surface waves about 3.8 km/s, P waves about 4.4 times faster
        float p = ang - age*vp, s = ang - age*vs;
        float fp = 1. - smoothstep(reach*0.6, reach, age*vp), fs = 1. - smoothstep(reach*0.6, reach, age*vs);
        float wp = min(0.15, reach*0.01), ws = min(0.2, reach*0.012);
        col += vec3(.55,.8,1.)*exp(-p*p/wp)*amp*0.35*fp;
        col += vec3(1.,.42,.25)*exp(-s*s/ws)*amp*0.7*fs;
        float pulse = fract(age*vs/1.02); float rr = ang - pulse*min(2.5*m*0.4, reach);     // epicentre marker pulse, every 30 s at real speed
        col += vec3(1.,.35,.25)*exp(-rr*rr/0.04)*(1. - pulse)*0.7*(1. - smoothstep(felt, felt*1.1 + 20., age));   // the epicentre pulses only while it was being felt
      }
      gl_FragColor = vec4(col, 1.);
    }`
}));
waves.visible = false;   // a see-through shell over the whole globe: the frame loop shows it only while some earthquake's waves are travelling
spin.add(waves);

// Real shaking maps: for a recent quake that has a USGS ShakeMap, load its intensity contours (the lines of equal shaking,
// from MMI 3.5 "weak, felt by some" upward) and draw them in USGS's own colours while the waves cross the area.
export const shakes = {}, shakeGroup = new THREE.Group(), _qv = new THREE.Vector3(); spin.add(shakeGroup);
export let shakeBusy = 0, shakeHold = 0;
export function wantShake(q) {
  if (!q.sm || !q.id || shakes[q.id] || shakeBusy >= 2) return;
  const ids = Object.keys(shakes);
  if (ids.length > 60) {
    // Full: make room only by dropping a map whose earthquake is no longer in its six-hour window. Maps still in the window
    // stay (also failed ones, so they are not asked for again), otherwise each drop would be re-requested on the next frame.
    if (performance.now() < shakeHold) return;
    const inWindow = new Set(quakes.filter(x => x.id && sim >= x.t && sim - x.t < 6 * 3600e3).map(x => x.id));
    const old = ids.find(id => !inWindow.has(id) && (shakes[id].obj || shakes[id].done));
    if (!old) { shakeHold = performance.now() + 5000; return; }   // nothing can go yet: look again in a few seconds
    const o = shakes[old].obj; if (o) { shakeGroup.remove(o); o.geometry.dispose(); o.material.dispose(); for (const x of quakes) if (x.shake === o) { x.shake = null; x.reachSM = 0; } }
    delete shakes[old];
  }
  const k = shakes[q.id] = { obj: null, reach: 0 }; shakeBusy++;
  (async () => {
    const d = await (await fetch(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail/${encodeURIComponent(q.id)}.geojson`)).json();
    const c = d.properties.products.shakemap[0].contents['download/cont_mmi.json'];
    const g = await (await fetch(c.url)).json();
    const pos = [], col = [], cc = new THREE.Color(), e = q.v.clone().normalize(); let far = 0;
    for (const f of g.features) {
      if (!(f.properties.value >= 3.5) || f.geometry.type !== 'MultiLineString') continue;
      cc.set(f.properties.color || '#ffd080');
      for (const line of f.geometry.coordinates) for (let i = 0; i < line.length; i++) {
        const v = llv(line[i][1], line[i][0], 1.0035); far = Math.max(far, v.clone().normalize().angleTo(e));
        if (i > 0) { const u = llv(line[i - 1][1], line[i - 1][0], 1.0035); pos.push(u.x, u.y, u.z, v.x, v.y, v.z); col.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b); }
      }
    }
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    k.obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
    k.reach = Math.max(1, THREE.MathUtils.radToDeg(far)); shakeGroup.add(k.obj);
    for (const x of quakes) if (x.id === q.id) { x.shake = k.obj; x.reachSM = k.reach; }
  })().catch(err => console.warn(`[earth-live] no ShakeMap contours for ${q.id}: ${err.message}`)).finally(() => { shakeBusy--; k.done = true; });
}
export const quakeSize = mag => 2 + Math.pow(Math.max(mag - 2, 0), 1.5) * 2.2;   // screen pixels across, as the shader below draws it
export function buildQuakes(list) {
  quakes = list.map(q => ({ lon: q[0], lat: q[1], depth: q[2], mag: q[3], t: q[4], place: q[5], alert: q[6], tsunami: q[7], id: q[8], sm: q[9], v: llv(q[1], q[0], 1.003) }));
  for (const q of quakes) { const k = shakes[q.id]; if (k && k.obj) { q.shake = k.obj; q.reachSM = k.reach; } }   // keep maps already loaded
  const n = quakes.length, pos = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n);
  quakes.forEach((q, i) => { q.v.toArray(pos, i * 3); sz[i] = q.mag; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('mag', new THREE.BufferAttribute(sz, 1)); g.setAttribute('age', new THREE.BufferAttribute(al, 1));
  if (quakePts) { quakePts.geometry.dispose(); quakePts.geometry = g; return; }   // a newer list: same markers object and shader, new points
  quakePts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { px: { value: DPR } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float mag; attribute float age; uniform float px; varying float vA; varying vec3 vC;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.);
        vec3 n = normalize(mat3(modelViewMatrix)*position);
        float facing = step(0., dot(n, normalize(-mv.xyz)) + 0.05);
        if (age < 0. || facing < .5) { gl_Position = vec4(2.,2.,2.,1.); return; }
        gl_Position = projectionMatrix*mv;
        gl_PointSize = (2. + pow(max(mag - 2., 0.), 1.5)*2.2)*px;   // as quakeSize()
        float h = age/3600.;
        vC = h < 1. ? vec3(1.,.25,.15) : h < 24. ? vec3(1.,.45,.25) : h < 72. ? vec3(1.,.65,.3) : vec3(.9,.75,.45);
        vA = h < 24. ? 1.4 : h < 72. ? .7 : .35;
      }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d)*2.; if (r > 1.) discard;
      float ring = smoothstep(.62,.75,r)*(1. - smoothstep(.85,1.,r)); float core = 1. - smoothstep(0.,.4,r);
      gl_FragColor = vec4(vC*vA*(ring + core*.9), 1.); }`
  }));
  spin.add(quakePts);
}
