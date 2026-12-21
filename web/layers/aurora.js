// Aurora (oval from NOAA, curtains simulated from it) and natural-hazard event markers.
import * as THREE from 'three';
import { llv } from '../core/geo.js';
import { DPR, U, spin } from '../core/stage.js';

export let aurora = null, curtains = null, auroraKp = 1, events = [], evPts = null;
export const setAuroraKp = v => { auroraKp = v; };
// Called at start and again whenever a newer forecast arrives. The meshes, materials and compiled shaders are made once;
// a newer forecast only refills the oval's texture and the curtains' vertex data.
export function buildAurora(a) {
  const data = new Uint8Array(360 * 181); a.grid.forEach((v, i) => data[i] = Math.min(255, v * 2.55));
  if (aurora) { const t = aurora.material.uniforms.g.value; t.image.data.set(data); t.needsUpdate = true; }
  else makeOval(data);
  // curtains: one folded ribbon per hemisphere along the peak of the forecast oval
  const kp = auroraKp, hgt = 1 + 0.16 * kp;
  const pos = [], att = [], idx = [];
  for (const hemi of [1, -1]) {
    const peaks = [];
    for (let lon = 0; lon < 360; lon++) {
      let best = 0, bl = 65 * hemi;
      for (let la = 45; la <= 88; la++) { const v = a.grid[(hemi * la + 90) * 360 + lon]; if (v > best) { best = v; bl = hemi * la; } }
      peaks.push([bl, best]);
    }
    const base = pos.length / 3;
    for (let i = 0; i <= 360; i++) {
      let sl = 0, sv = 0, w = 0; for (let k = -4; k <= 4; k++) { const p2 = peaks[(i + k + 360) % 360]; const wk = 1 - Math.abs(k) / 5; sl += p2[0] * wk; sv += p2[1] * wk; w += wk; }
      const lon = i, lat = sl / w, val = sv / w;
      for (const v of [0, 1]) { pos.push(0, 0, 0); att.push(lon, lat, val, v); }
      if (i < 360) { const b = base + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  if (curtains) {
    const at = curtains.geometry.attributes.a; at.array.set(att); at.needsUpdate = true;
    curtains.material.uniforms.hgt.value = hgt; curtains.material.uniforms.kp.value = kp;
  } else makeCurtains(pos, att, idx, hgt, kp);
}
function makeOval(data) {
  const t = new THREE.DataTexture(data, 360, 181, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  aurora = new THREE.Mesh(new THREE.SphereGeometry(1.012, 180, 90), new THREE.ShaderMaterial({
    uniforms: { g: { value: t }, sun: U.sun, time: U.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D g; uniform vec3 sun; uniform float time; varying vec2 vUv; varying vec3 vN, vP;
      void main(){
        float v = texture2D(g, vec2(fract(vUv.x - .5), vUv.y)).r;
        float mu = dot(normalize(vN), normalize(sun));
        float night = smoothstep(0.15, -0.15, mu);
        float shimmer = 0.8 + 0.2*sin(vUv.x*160. + time*0.9 + sin(vUv.x*37. - time*.4)*3.);
        float i = smoothstep(0.04, 0.5, v)*shimmer;
        vec3 col = mix(vec3(.15,1.,.45), vec3(.9,.25,.6), smoothstep(.5,.95,v));
        vec3 V = normalize(cameraPosition - vP); float limb = 1. + 2.*pow(clamp(1. - dot(normalize(vN), V), 0., 1.), 2.);
        gl_FragColor = vec4(col*i*night*0.9*limb, 1.);
      }`
  }));
  spin.add(aurora);
}
function makeCurtains(pos, att, idx, hgt, kp) {
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cg.setAttribute('a', new THREE.Float32BufferAttribute(att, 4));
  cg.setIndex(idx);
  cg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
  curtains = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    uniforms: { sun: U.sun, time: U.time, hgt: { value: hgt }, kp: { value: kp } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 a; uniform float time, hgt; varying float vV, vVal, vLon, vNight, vLimb;
      uniform vec3 sun;
      void main(){
        float lon = radians(a.x), v = a.w;
        float fold = 0.9*sin(a.x*0.35 + time*0.13) + 0.5*sin(a.x*1.1 - time*0.21) + 0.25*sin(a.x*3.7 + time*0.5);
        float lat = radians(a.y + fold*sign(a.y)*0.6);
        float r = 1.0 + (95.0 + v*(hgt - 1.0)*6371.0*0.35)/6371.0;
        vec3 p = vec3(cos(lat)*cos(lon), sin(lat), -cos(lat)*sin(lon))*r;
        vec4 w = modelMatrix*vec4(p,1.);
        vNight = smoothstep(0.12, -0.18, dot(normalize(w.xyz), normalize(sun)));
        vec3 V = normalize(cameraPosition - w.xyz);
        vLimb = 1. - abs(dot(normalize(w.xyz), V));
        vV = v; vVal = a.z; vLon = a.x;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `uniform float time, kp; varying float vV, vVal, vLon, vNight, vLimb;
      float h(float x){ return fract(sin(x*127.1)*43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i+1.), f*f*(3.-2.*f)); }
      void main(){
        float x = vLon*6.0;
        float rays = 0.35 + 0.65*pow(max(n1(x + time*0.8)*n1(x*2.3 - time*1.3 + 7.), 0.), 0.7);
        float pulse = 0.75 + 0.25*sin(time*0.7 + vLon*0.05);
        float strength = smoothstep(3., 40., vVal);
        float prof = smoothstep(0., 0.08, vV)*pow(clamp(1. - vV, 0., 1.), 1.6);
        vec3 green = vec3(0.2, 1.0, 0.45), red = vec3(0.95, 0.2, 0.35);
        vec3 col = mix(green, red, smoothstep(0.35, 0.95, vV)*(0.4 + 0.12*kp));
        col += vec3(0.6, 0.3, 1.0)*smoothstep(0.06, 0.0, vV)*0.5;
        float a = strength*prof*rays*pulse*vNight*(0.5 + 1.2*vLimb);
        gl_FragColor = vec4(col*a*1.4, 1.);
      }`
  }));
  spin.add(curtains);
}
export const EVN = { FL: 'Flood', WF: 'Wildfire', TC: 'Tropical cyclone', VO: 'Volcano', DR: 'Drought' };
export const EVENT_SIZE = 7;   // screen pixels across
export function buildEvents(list) {
  events = list.map(e => ({ type: e[0], name: e[1], alert: e[2], lon: e[3], lat: e[4], v: llv(e[4], e[3], 1.004) }));
  const pos = new Float32Array(events.length * 3), c = new Float32Array(events.length * 3);
  events.forEach((e, i) => { e.v.toArray(pos, i * 3); c.set(e.alert === 'Red' ? [1, .3, .2] : e.alert === 'Orange' ? [1, .6, .2] : [1, .8, .45], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (evPts) { evPts.geometry.dispose(); evPts.geometry = g; return; }   // a newer list: same markers object and shader, new points
  evPts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { px: { value: DPR } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 color; uniform float px; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vec3 n = normalize(mat3(modelViewMatrix)*position);
      if (dot(n, normalize(-mv.xyz)) < 0.) { gl_Position = vec4(2.,2.,2.,1.); return; } vC = color; gl_Position = projectionMatrix*mv; gl_PointSize = ${EVENT_SIZE}.*px; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d = abs(gl_PointCoord - .5); float r = d.x + d.y; if (r > .5) discard; gl_FragColor = vec4(vC*(r > .36 ? 1.1 : .45), r > .36 ? 1. : .6); }`
  }));
  spin.add(evPts);
}
