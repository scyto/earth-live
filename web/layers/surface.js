// The globe meshes (surface, clouds, atmosphere) and the sharper map tiles that stream in when zoomed in.
import * as THREE from 'three';
import { D2R } from '../core/math.js';
import { DPR, LIGHT, U, eyeCam, renderer, root, spin } from '../core/stage.js';
import { aniso, tex } from '../core/loading.js';
import { layerOn } from '../core/state.js';
import { speed } from '../core/clock.js';
import { setFine } from './cloudfine.js';
import { CLOUD_GLSL, T, earthMat, quakeU, cloudFrom, cloudMapped, cloudFine, frameU } from './earth.js';

// The shipped day map is about 10 km per pixel. Once the view is closer than that can show, the page fetches only the
// 16 NASA Blue Marble tiles (512 px each, up to about 500 m per pixel) that cover what is on screen, paints them into
// one 2048 px texture and blends it over the base map. Nothing is fetched at the normal view or while time runs fast.
export const DET = { key: '', want: '', wantAt: 0, loading: '', gen: 0, fade: 0, target: 0, off: 0, last: 0, warned: false, at: null, cache: new Map() };
export const DET_W = renderer.capabilities.maxTextureSize >= 8192 ? 10 : 8, DET_H = 6;   // the patch is at most 10 by 6 tiles: wide, like the screen
export const detMake = () => { const c = document.createElement('canvas'); c.width = c.height = 512; const t = new THREE.CanvasTexture(c);   // resized to fit each patch, so only what is used is sent to the GPU
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return { cv: c, ctx: c.getContext('2d'), tex: t }; };   // mipmapped, so a patch sharper than the screen does not shimmer
export const detDay = detMake(), detNight = detMake();
Object.assign(earthMat.uniforms, { det: { value: detDay.tex }, detN: { value: detNight.tex }, detRect: { value: new THREE.Vector4(0, 0, 1, 1) }, detOn: { value: 0 }, detK: { value: new THREE.Vector2(1, 1) }, detSets: { value: new THREE.Vector2(0, 0) } });
export const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';
export const detUrl = (night, z, r, c) => GIBS + (night ? `VIIRS_Black_Marble/default/2016-01-01/500m/${z}/${r}/${c}.png` : `BlueMarble_NextGeneration/default/500m/${z}/${r}/${c}.jpeg`);
// Day tiles are cacheable for three days by the browser. NASA marks the night tiles "do not cache", and they are much
// larger, so those are kept in the browser's Cache Storage instead (a static 2016 map never changes).
export let tileStore;
export async function nightTile(url) {
  if (tileStore === undefined) tileStore = await caches.open('earth-live-tiles-v1').catch(() => null);
  let r = tileStore && await tileStore.match(url);
  if (!r) {
    r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    if (tileStore) { tileStore.put(url, r.clone()).catch(() => {});
      if (Math.random() < 0.02) tileStore.keys().then(k => { if (k.length > 600) k.slice(0, 200).forEach(x => tileStore.delete(x)); }); }   // keep the store bounded
  }
  return createImageBitmap(await r.blob());
}
export function detTile(url, night) {
  let p = DET.cache.get(url);
  if (p) { DET.cache.delete(url); DET.cache.set(url, p); return p; }   // most recently used last
  p = night ? nightTile(url) : new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => no(new Error('tile not reachable')); im.src = url; });
  p.catch(() => DET.cache.delete(url));
  DET.cache.set(url, p);
  if (DET.cache.size > 160) DET.cache.delete(DET.cache.keys().next().value);
  return p;
}
export const _dv = new THREE.Vector3();
// The ground on screen when the camera does not look straight down, as beside a space station: rays through a grid of points on
// the screen are followed to the globe. Returns the middle and size of that area in degrees, the degrees of ground per screen
// pixel, and how high the Sun stands over it; null when the camera does look down, or hardly any ground is in view.
const _ray = new THREE.Vector3(), _eye = new THREE.Vector3(), _hit = new THREE.Vector3(), NX = 13, NY = 9;
const share = (a, k) => a[Math.round(k * (a.length - 1))];
export function tiltedView(cam) {
  const p = spin.worldToLocal(_eye.copy(cam.position)), d = p.length();
  const dir = (x, y) => spin.worldToLocal(_ray.set(x, y, 0.5).unproject(cam)).sub(p).normalize();
  if (dir(0, 0).dot(p) < -0.985 * d) return null;
  const lats = [], lons = [], px = [], suns = [], pixel = 2 * Math.tan(cam.fov * D2R / 2) / (innerHeight * DPR); let lon0 = null;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const v = dir(i / (NX - 1) * 2 - 1, j / (NY - 1) * 2 - 1), b = v.dot(p), q = b * b - d * d + 1; if (b > 0 || q < 0) continue;
    const far = -b - Math.sqrt(q); _hit.copy(p).addScaledVector(v, far); if (-_hit.dot(v) < 0.2) continue;   // near the horizon the ground is too slanted for detail to show
    const lon = Math.atan2(-_hit.z, _hit.x) / D2R; if (lon0 === null) lon0 = lon;
    lats.push(Math.asin(Math.max(-1, Math.min(1, _hit.y))) / D2R); lons.push(lon0 + ((lon - lon0 + 540) % 360) - 180); px.push(far * pixel / D2R);
    suns.push(_hit.transformDirection(spin.matrixWorld).dot(U.sun.value));
  }
  if (px.length < 12) return null;
  for (const a of [lats, lons, px, suns]) a.sort((m, n) => m - n);
  // the outermost few points are left out, so that one far corner does not cost the whole view a level of sharpness
  const [s, n, w, e] = [share(lats, .04), share(lats, .96), share(lons, .04), share(lons, .96)];
  return { lat: (s + n) / 2, lon: (w + e) / 2, tall: n - s, wide: e - w, degPx: share(px, .5), low: suns[0], high: suns[suns.length - 1] };
}
export function updateDetail(now) {
  DET.fade += (DET.target - DET.fade) * 0.08; earthMat.uniforms.detOn.value = DET.fade < 0.004 ? 0 : DET.fade;
  if (now - DET.last < 250) return; DET.last = now;
  const cam = eyeCam(), p = spin.worldToLocal(_dv.copy(cam.position)), d = p.length(), half = Math.tan(cam.fov * D2R / 2);
  const tilt = tiltedView(cam);
  const degPx = tilt ? tilt.degPx : (d - 1) * 2 * half / (innerHeight * DPR) / D2R;                      // degrees of ground per real screen pixel, straight down
  setFine(degPx * 111.2);
  if (layerOn.detail === false || speed > 60 || now < DET.off || LIGHT) { DET.target = 0; return; }
  const lat = tilt ? tilt.lat : Math.asin(p.y / d) / D2R, lon = tilt ? tilt.lon : Math.atan2(-p.z, p.x) / D2R;
  // How far up and sideways the ground on screen reaches, as an angle at the Earth's centre: the ray through the edge of the
  // window is followed to where it meets the globe. Ground more than 40 degrees away is seen too slanted for extra detail to show.
  const reach = t => { const th = Math.atan(t), s = d * Math.sin(th); return Math.min(0.7, s >= 1 ? Math.acos(1 / d) : Math.asin(s) - th); };
  const vV = reach(half), vH = reach(half * cam.aspect);
  // 10% extra so the soft edge of the patch stays off screen; meridians close in away from the equator, so the far edge of the view sets the width
  const needLat = tilt ? tilt.tall : 2.2 * vV / D2R, needLon = tilt ? tilt.wide : 2.2 * vH / D2R / Math.max(0.25, Math.cos(Math.min(1.4, Math.abs(lat) * D2R + vV * 0.6)));
  // Take the sharpest level the screen can show (allowing a little extra) for which a patch of at most 10 by 6 tiles covers the view.
  // One tile more than the bare width, because tiles sit on a fixed grid and the view is rarely centred on it.
  const z0 = Math.min(7, Math.floor(Math.log2(0.5625 * 1.7 / degPx)));
  let z = z0, nc = 0, nr = 0, span = 0;
  for (; z >= 4; z--) { span = 288 / 2 ** z; nc = Math.max(2, Math.ceil(needLon / span) + 1); nr = Math.max(2, Math.ceil(needLat / span) + 1);
    if (tilt && needLon / span < DET_W * 1.1 && needLat / span < DET_H * 1.1) { nc = Math.min(nc, DET_W); nr = Math.min(nr, DET_H); }   // the soft edge may fall on the far, slanted ground
    if (nc <= DET_W && nr <= DET_H) break; }
  if (z < 4 && z0 >= 4) { z = 4; span = 18; nc = Math.min(nc, DET_W); nr = Math.min(nr, DET_H); }   // near the poles no patch is wide enough: sharpen the middle of the view and let it fade out
  if (z < 4) { DET.target = 0; return; }   // levels 0 to 3 are no sharper than the base map
  const mu = p.normalize().transformDirection(spin.matrixWorld).dot(U.sun.value);   // > 0: the centre of the view is in daylight
  const day = (tilt ? tilt.high : mu) > -0.25, night = (tilt ? tilt.low : mu) < 0.25;                                          // fetch only the map that can be seen; both near the day/night line
  // Beside a station the view turns and moves along all the time: keep the patch for as long as it still covers the view.
  if (tilt && DET.at && DET.at.z === z && (DET.at.day || !day) && (DET.at.night || !night) && Math.abs(lat - DET.at.lat) + needLat / 2 < DET.at.tall / 2
    && Math.abs(((lon - DET.at.lon + 540) % 360 + 360) % 360 - 180) + needLon / 2 < DET.at.wide / 2) { DET.want = ''; DET.target = 1; return; }
  const cols = 360 / span, rows = 180 / span;
  const c0 = ((Math.round((lon + 180) / span - nc / 2) % cols) + cols) % cols, r0 = Math.min(rows - nr, Math.max(0, Math.round((90 - lat) / span - nr / 2)));
  const key = z + '/' + nc + 'x' + nr + '/' + r0 + '/' + c0 + (day ? 'd' : '') + (night ? 'n' : '');
  if (key === DET.key) { DET.target = 1; return; }
  if (key !== DET.want) { DET.want = key; DET.wantAt = now; return; }   // wait until the view has settled on this patch
  if (now - DET.wantAt < 350 || DET.loading === key) return;
  const gen = ++DET.gen; DET.loading = key;
  const set = nightSet => { const jobs = []; for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) jobs.push(detTile(detUrl(nightSet, z, r0 + j, (c0 + i) % cols), nightSet)); return Promise.all(jobs); };
  Promise.all([day ? set(false) : null, night ? set(true) : null]).then(([D, N]) => {
    if (gen !== DET.gen) return;   // the view moved on while these loaded
    for (const [ims, t] of [[D, detDay], [N, detNight]]) if (ims) {
      if (t.cv.width !== nc * 512 || t.cv.height !== nr * 512) { t.tex.dispose(); t.cv.width = nc * 512; t.cv.height = nr * 512; }   // a new size needs a new GPU texture
      ims.forEach((im, k) => t.ctx.drawImage(im, (k % nc) * 512, Math.floor(k / nc) * 512, 512, 512)); t.tex.needsUpdate = true; }
    earthMat.uniforms.detRect.value.set(c0 * span / 360, 1 - (r0 + nr) * span / 180, nc * span / 360, nr * span / 180);
    earthMat.uniforms.detSets.value.set(D ? 1 : 0, N ? 1 : 0);
    DET.at = { z, day, night, lat: 90 - (r0 + nr / 2) * span, lon: (c0 + nc / 2) * span - 180, tall: nr * span, wide: nc * span };   // the patch now on the globe
    DET.key = key; DET.target = 1;
  }).catch(err => {
    DET.off = performance.now() + 60000;   // try again in a minute
    if (!DET.warned) { DET.warned = true; console.warn('[earth-live] sharper map tiles not reachable, keeping the base map: ' + err.message); }
  }).finally(() => { if (DET.loading === key) DET.loading = ''; });
}
export const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), earthMat);
spin.add(earth);

export const cloudMat = new THREE.ShaderMaterial({
  uniforms: { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun, cOn: U.cOn, wT: U.wT, wOn: U.wOn, hasWind: U.hasWind, wind: U.wind, cloud: { value: T.cloud }, night: { value: T.night }, mapped: cloudMapped, cloudFrom, ...cloudFine, ...frameU }, transparent: true, depthWrite: false,
  vertexShader: `varying vec2 vUv; varying vec3 vN, vP;
    void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform sampler2D cloud, night; uniform vec3 sun; uniform float cOn; varying vec2 vUv; varying vec3 vN, vP;
    ${CLOUD_GLSL}
    void main(){
      float thick = cloudAt(cloud, vUv), a = cloudK(thick);
      vec3 N = normalize(vN); float mu = dot(N, normalize(sun));
      float lit = smoothstep(-0.12, 0.3, mu);
      vec3 sunCol = mix(vec3(1.0,0.5,0.28), vec3(1.0), smoothstep(-0.02, 0.16, mu));
      vec3 V = normalize(cameraPosition - vP);
      float edge = smoothstep(0.0, 0.3, dot(N, V));
      if (fine > 0.) {   // up close the tops get relief: brighter where the cloud rises towards the sun, darker behind a higher part
        vec3 L = normalize(sun), E = normalize(vec3(N.z, 0., -N.x) + vec3(1e-5, 0., 0.));
        float cl = max(length(N.xz), 0.1);
        lit *= clamp(1. + fine*3.*(thick - cloudAt(cloud, vUv + vec2(dot(L, E)/cl*0.00015, dot(L, cross(N, E))*0.0003))), 0.4, 1.2);
      }
      // At night: a faint grey-blue, as under a full moon whatever the Moon does, so that cloud does not look like a hole in the city
      // lights; and the glow of the cities beneath, spread out by the cloud (a blurred reading of the lights).
      vec3 dark = vec3(0.045,0.053,0.071)*(0.35 + 0.65*thick) + pow(texture2D(night, vUv, 4.).rgb, vec3(1.35))*vec3(1.0,0.8,0.52)*0.8;
      gl_FragColor = vec4(sunCol*lit*(0.58 + 0.16*a + 0.20*thick) + mix(dark, vec3(0.006,0.010,0.020), lit), a*cOn*mix(0.4, 0.97, edge));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
export const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, 160, 80), cloudMat);
spin.add(clouds);

// The visible glow of the real atmosphere is a thin line, about 100 km or 1.5 % of the radius. This shell is 2.5 %:
// a little generous so it still reads from far away, but no thick white halo.
export const ATMO_R = 1.025, ATMO_EDGE = Math.sqrt(1 - 1 / (ATMO_R * ATMO_R));   // value of f where the line of sight grazes the surface
export const atmo = new THREE.Mesh(new THREE.SphereGeometry(ATMO_R, 128, 64), new THREE.ShaderMaterial({
  uniforms: { sun: U.sun, light: { value: 0 } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec3 vN, vP; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 sun; uniform float light; varying vec3 vN, vP;
    void main(){
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      float f = clamp(-dot(N, V), 0., 1.);
      float h = clamp(f/${ATMO_EDGE.toFixed(4)}, 0., 1.);                      // 0 at the top of the atmosphere, 1 at the ground
      float g = pow(h, 4.)*(1. - smoothstep(${ATMO_EDGE.toFixed(4)}, ${(ATMO_EDGE * 1.5).toFixed(4)}, f));   // air thins quickly with height
      float mu = dot(N, normalize(sun));
      // blue by day; a thin, dim orange band only right at the day/night line, then nothing on the night side
      vec3 col = mix(vec3(1.0,0.45,0.18)*0.55, vec3(0.40,0.66,1.0), smoothstep(-0.10, 0.10, mu));
      float a = g*smoothstep(-0.16, 0.22, mu);
      gl_FragColor = light > 0.5 ? vec4(col*0.9, clamp(a*1.1, 0., 1.)) : vec4(col*a*1.25, 1.);   // on white: a blue tint, not added light
    }`
}));
root.add(atmo);
if (LIGHT) { atmo.material.blending = THREE.NormalBlending; atmo.material.uniforms.light.value = 1; }
