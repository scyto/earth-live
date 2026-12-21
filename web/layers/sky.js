// The sky: Sun, Moon, stars, constellations and the Milky Way.
import * as THREE from 'three';
import { D2R, RE } from '../core/math.js';
import { radec } from '../core/geo.js';
import { DISPLAY, DPR, HOLO, LIGHT, QS, qnum, renderer, root } from '../core/stage.js';
import { lateTex } from '../core/loading.js';
import { earth } from './surface.js';
import { layerOn } from '../core/state.js';

export function glowTex(stops) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([o, s]) => g.addColorStop(o, s)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, '#fff'], [0.05, '#fff8e8'], [0.16, 'rgba(255,205,140,.4)'], [1, 'rgba(255,150,70,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(3, 3, 3) }));
sunSprite.scale.setScalar(HOLO ? 0.55 : 60); root.add(sunSprite);
if (LIGHT) sunSprite.visible = false;   // added light can't show on white
export const moonLight = new THREE.DirectionalLight(0xffffff, 2.2); root.add(moonLight);
export const moon = new THREE.Mesh(new THREE.SphereGeometry(1737 / RE, 48, 24), new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 1 }));
root.add(moon);

export const starGroup = new THREE.Group(); root.add(starGroup);
if (DISPLAY && !QS.has('stars')) starGroup.visible = false;   // these displays want a solid background
// In the hologram the stars are a flat backdrop: each one is projected along its direction onto a plane behind the globe,
// so the whole sky sits at one depth (stars are effectively at infinity) instead of wrapping around the globe as a shell.
export const starU = { px: { value: DPR }, plane: { value: HOLO ? 1.5 : 0 }, skyK: { value: 6 } };
export const STAR_PROJ = `uniform float plane, skyK; varying float vK;
  vec4 starPos(vec3 p){
    vK = 1.;
    // Stars are at infinity: only the direction counts, never where the viewer stands. Leaving the viewer's position out keeps
    // every star, pattern line and Milky Way pixel on its true bearing (a shell centred on the globe was up to 0.9 degrees off).
    if (plane <= 0.) return projectionMatrix*vec4(mat3(viewMatrix)*(mat3(modelMatrix)*p), 1.);
    mat3 R = mat3(viewMatrix);                        // viewer's orientation; shared by every view of the light field
    vec3 d = R*normalize(mat3(modelMatrix)*p);        // star direction as the viewer sees it
    if (d.z > -0.08) { vK = 0.; d.z = -0.08; }        // behind the viewer: dropped
    vec3 q = vec3(d.xy*(skyK/-d.z), -plane);          // skyK sets how wide a patch of sky fills the frame
    return projectionMatrix*viewMatrix*vec4(q*R, 1.); // q*R = transpose(R)*q: the backdrop always faces the viewer, like a skybox
  }`;
export let starDir = null, starMag = null;   // each drawn star's direction (unit vector, sky frame) and magnitude, for the pointer readout
export function buildStars(arr, lines) {
  const n = arr.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ra = ((arr[i * 4] % 360) + 360) % 360 * D2R, dec = arr[i * 4 + 1] * D2R, m = arr[i * 4 + 2], bv = arr[i * 4 + 3];
    radec(ra, dec, 900).toArray(pos, i * 3); mag[i] = m;
    const t = Math.max(-0.4, Math.min(2, bv)); // B-V to rough RGB
    const c = t < 0.4 ? [0.75 + t * 0.5, 0.85 + t * 0.3, 1] : t < 1.2 ? [1, 1 - (t - 0.4) * 0.25, 1 - (t - 0.4) * 0.6] : [1, 0.8 - (t - 1.2) * 0.2, 0.52 - (t - 1.2) * 0.2];
    col.set(c, i * 3);
  }
  starDir = pos.map(v => v / 900); starMag = mag;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
  starGroup.add(new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float mag; attribute vec3 color; uniform float px; varying vec3 vC; varying float vA;
      ${STAR_PROJ}
      void main(){ gl_Position = starPos(position);
        float b = pow(10., -0.4*(mag - 1.0)); gl_PointSize = clamp(1.5 + 2.6*sqrt(b), 1.5, 6.0)*px;
        vA = clamp(b*1.6 + 0.3, 0.3, 2.4); vC = color; }`,
    fragmentShader: `varying vec3 vC; varying float vA, vK;
      void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; if (r > 1. || vK < .999) discard; gl_FragColor = vec4(vC*vA*exp(-r*3.), 1.); }`
  })));
  const lp = [];
  lines.forEach(seg => { for (let i = 0; i < seg.length - 1; i++) { const a = seg[i], b = seg[i + 1]; lp.push(...radec(a[0] * D2R, a[1] * D2R, 880).toArray(), ...radec(b[0] * D2R, b[1] * D2R, 880).toArray()); } });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  constel = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false,
    vertexShader: `${STAR_PROJ}
      void main(){ gl_Position = starPos(position); }`,
    fragmentShader: `varying float vK; void main(){ if (vK < .999) discard; gl_FragColor = vec4(0.365, 0.498, 0.659, 0.09);
      #include <colorspace_fragment>
    }`
  }));
  constel.frustumCulled = false; constel.visible = layerOn.stars !== false;   // it may arrive after its switch was turned off
  starGroup.add(constel);
  return n;
}
// The Milky Way: NASA's all-sky map of 1.7 billion Gaia stars (the bright ones are left out; ours are drawn as points on top).
// It is a plain right ascension / declination map, so each pixel's own sky direction picks its place in the picture.
// Kept dim on purpose: next to a sunlit Earth the real Milky Way would be far too faint to see at all.
export const MW_GAIN = qnum('mw', 0.22);
export const mwU = { ...starU, map: { value: null }, map2: { value: null }, gain: { value: 0 } };
export let milky = null, mwWant = 1;
export const setMwWant = v => { mwWant = v; };
// Three sizes of the same picture. On the graphics card the 8192 one takes 128 MB and the 16384 one 512 MB, so each device gets
// the largest that suits it: phones and tablets 4096, desktops 8192, and desktops with a tall screen and enough memory 16384
// (sent as two 8192-wide halves, the widest picture every desktop card accepts). ?mwmap=4096, 8192 or 16384 picks by hand.
const MW_ASK = qnum('mwmap', 0), MW_PHONE = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
const MW_BIG = screen.height*devicePixelRatio >= 1200 && !(navigator.deviceMemory < 8);   // below that height the 8192 map already has a pixel per screen pixel
export const MW_SIZE = renderer.capabilities.maxTextureSize < 8192 ? 4096 : [4096, 8192, 16384].includes(MW_ASK) ? MW_ASK : MW_PHONE ? 4096 : MW_BIG ? 16384 : 8192;
const mwFiles = MW_SIZE === 16384 ? ['milkyway_16384_0.jpg', 'milkyway_16384_1.jpg'] : [`milkyway_${MW_SIZE}.jpg`];
const mwIn = [];
mwFiles.forEach((f, i) => lateTex(f, true, t => {
  // Smaller copies are kept so a window showing less than a screen pixel per map pixel gets a smooth picture, not sparkle
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 1;   // seen face-on, so the costly slanted-view filtering buys nothing
  if (mwFiles.length === 1) t.wrapS = THREE.RepeatWrapping;
  mwIn[i] = t; if (mwIn.filter(Boolean).length < mwFiles.length) return;
  mwU.map.value = mwIn[0]; mwU.map2.value = mwIn[1] || mwIn[0];
  milky = new THREE.Mesh(new THREE.SphereGeometry(940, 96, 48), new THREE.ShaderMaterial({
    uniforms: mwU, side: THREE.BackSide, depthWrite: false, depthTest: false, defines: mwFiles.length > 1 ? { MW_HALVES: 1 } : {},
    vertexShader: `varying vec3 vD;
      ${STAR_PROJ}
      void main(){ gl_Position = starPos(position); vD = position;
        if (plane > 0.) {   // flat backdrop: carry the sky direction in a form that stays exact across each flat triangle
          mat3 RM = mat3(viewMatrix)*mat3(modelMatrix); vec3 d = RM*normalize(position);
          vD = vec3(d.xy/-min(d.z, -0.08), -1.)*RM; } }`,
    fragmentShader: `uniform sampler2D map, map2; uniform float gain; varying vec3 vD; varying float vK;
      void main(){ if (vK < .999) discard; vec3 d = normalize(vD);
        vec2 uv = vec2(0.5 - atan(-d.z, d.x)/6.2831853, 0.5 + asin(clamp(d.y, -1., 1.))/3.14159265);   // picture centre is 0 h, right ascension grows to the left
        // How fast the picture position changes across a screen pixel, with the jump where the map wraps around taken out;
        // without that the wrap would show as a thin smeared line
        vec2 gx = dFdx(uv), gy = dFdy(uv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
        #ifdef MW_HALVES
          float u = fract(uv.x)*2.; gx.x *= 2.; gy.x *= 2.;   // left half of the sky picture in map, right half in map2
          vec3 c = u < 1. ? textureGrad(map, vec2(u, uv.y), gx, gy).rgb : textureGrad(map2, vec2(u - 1., uv.y), gx, gy).rgb;
        #else
          vec3 c = textureGrad(map, uv, gx, gy).rgb;
        #endif
        gl_FragColor = vec4(c*gain, 1.);
        #include <colorspace_fragment>
      }`
  }));
  milky.renderOrder = -10; milky.frustumCulled = false; milky.visible = !!mwWant;
  starGroup.add(milky);
}));
export let constel = null;
