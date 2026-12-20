// Cloud motion, worked out once instead of for every pixel.
// Moving the clouds means tracing each point back along the wind: five texture lookups per sample, and the globe takes
// two samples per pixel (cloud and its shadow) and the cloud shell a third, every frame. The answer for a place only
// changes when the clock moves, so the moved clouds are drawn once into a texture the size of the photo, and the globe
// and the shell then read that texture with a single lookup each. It is redrawn when the shown time has moved enough
// to shift a cloud (a few times a minute live, up to 15 times a second in a fast replay), or when a new photo or wind
// map arrives. ?bake=0 switches this off and every pixel traces the wind as before.
import * as THREE from 'three';
import { QS, U } from '../core/stage.js';
import { CLOUD_GLSL, T, WMAX, cloudU, bakedU } from './earth.js';

const MODE = QS.get('bake');
export const BAKE_IN_HOLOGRAM = MODE === '1';   // not yet tried on a Looking Glass, so the hologram's own views use it only when asked to
const STEP_H = 0.005, MIN_GAP_MS = 66;          // redraw after 18 seconds of shown time, and at most 15 times a second
const mat = new THREE.ShaderMaterial({
  uniforms: { cloud: { value: T.cloud }, wT: U.wT, wOn: { value: 1 }, hasWind: U.hasWind, wind: U.wind, baked: { value: 0 } }, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `uniform sampler2D cloud; varying vec2 vUv;
    ${CLOUD_GLSL}
    void main(){ gl_FragColor = vec4(cloudAt(cloud, vUv), 0., 0., 1.); }`
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam0 = new THREE.Camera(); quad.frustumCulled = false;
const made = new Map();   // one baked texture per renderer: the browser's mirror of a hologram is a renderer of its own
const _c = new THREE.Vector3(), _e = new THREE.Vector3(), _s = new THREE.Vector3();

// How many screen pixels one pixel of the cloud photo covers where the globe is nearest the camera.
function pixelsPerTexel(renderer, cam, globe, width) {
  globe.getWorldPosition(_c); globe.getWorldScale(_s); cam.getWorldPosition(_e);
  const r = _s.x, gap = Math.max(_e.distanceTo(_c) - r, 1e-3);
  return r * (2 * Math.PI / width) * renderer.domElement.height * cam.zoom / (2 * Math.tan(cam.fov * Math.PI / 360) * gap);
}

// Call before a renderer draws the scene. Points the globe and the cloud shell at the baked clouds for that renderer,
// redrawing them first if they are out of date, or at the photo itself when baking is off.
// The baked copy is one extra resampling of the photo, which softens it by up to one photo pixel. From far away that
// cannot be seen. Zoomed in, where one photo pixel covers several screen pixels, it would blur the clouds, so there
// every pixel traces the wind itself as before and stays as sharp as the photo. cam: the camera about to draw (leave
// out to bake at any distance); globe: the globe's mesh.
export function bakeClouds(renderer, now, cam, globe) {
  const img = T.cloud.image;
  let b = made.get(renderer);
  // The one-channel texture needs WebGL 2. On the rare browser that only has WebGL 1 the clouds are traced per pixel as before.
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && renderer.getContext() instanceof WebGL2RenderingContext;
  let use = MODE !== '0' && gl2 && U.wOn.value > 0.5 && !!img;
  if (use && cam) { const ppt = pixelsPerTexel(renderer, cam, globe, img.width); use = ppt < 2 || (ppt < 2.4 && !!b && b.used); }   // a little slack so it does not flip back and forth at the boundary
  if (b) b.used = use;
  if (!use) { cloudU.value = T.cloud; bakedU.value = 0; return; }
  if (!b) {   // made on first use, so a page with cloud motion switched off never reserves the memory
    const rt = new THREE.WebGLRenderTarget(img.width, img.height, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    rt.texture.anisotropy = T.cloud.anisotropy;
    made.set(renderer, b = { rt, h: NaN, key: '', at: -1e9, used: true });
  }
  const h = Math.max(-WMAX, Math.min(WMAX, U.wT.value));
  const key = T.cloud.version + '|' + (U.hasWind.value > 0.5 && U.wind.value ? U.wind.value.uuid : 'wind belts');
  if (key !== b.key || (!(Math.abs(h - b.h) < STEP_H) && now - b.at > MIN_GAP_MS)) {
    const target = renderer.getRenderTarget(), xr = renderer.xr.enabled;
    renderer.xr.enabled = false;   // a plain flat draw, also in the middle of a hologram frame
    renderer.setRenderTarget(b.rt); renderer.render(quad, cam0); renderer.setRenderTarget(target);
    renderer.xr.enabled = xr;
    Object.assign(b, { h, key, at: now });
  }
  cloudU.value = b.rt.texture; bakedU.value = 1;
}
