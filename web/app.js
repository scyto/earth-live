import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = 6371;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- places
// name|lat|lon|IANA zone (zone only for the clock list)
const CLOCKS = 'Honolulu|21.31|-157.86|Pacific/Honolulu;Los Angeles|34.05|-118.24|America/Los_Angeles;Mexico City|19.43|-99.13|America/Mexico_City;New York|40.71|-74.01|America/New_York;São Paulo|-23.55|-46.63|America/Sao_Paulo;London|51.51|-0.13|Europe/London;Lagos|6.52|3.38|Africa/Lagos;Cairo|30.04|31.24|Africa/Cairo;Dubai|25.2|55.27|Asia/Dubai;Mumbai|19.08|72.88|Asia/Kolkata;Bangkok|13.76|100.5|Asia/Bangkok;Beijing|39.9|116.4|Asia/Shanghai;Tokyo|35.68|139.69|Asia/Tokyo;Sydney|-33.87|151.21|Australia/Sydney;Auckland|-36.85|174.76|Pacific/Auckland'
  .split(';').map(s => { const [n, a, o, z] = s.split('|'); return { n, lat: +a, lon: +o, z }; });
const CITIES = ('Amsterdam|52.37|4.9;Anchorage|61.22|-149.9;Athens|37.98|23.73;Atlanta|33.75|-84.39;Austin|30.27|-97.74;Baghdad|33.31|44.37;Bangalore|12.97|77.59;Barcelona|41.39|2.17;Berlin|52.52|13.4;Bogotá|4.71|-74.07;Boston|42.36|-71.06;Brisbane|-27.47|153.03;Brussels|50.85|4.35;Bucharest|44.43|26.1;Budapest|47.5|19.04;Buenos Aires|-34.6|-58.38;Calgary|51.05|-114.07;Cape Town|-33.92|18.42;Caracas|10.48|-66.9;Casablanca|33.57|-7.59;Chennai|13.08|80.27;Chicago|41.88|-87.63;Copenhagen|55.68|12.57;Dallas|32.78|-96.8;Delhi|28.61|77.21;Denver|39.74|-104.99;Dhaka|23.81|90.41;Dublin|53.35|-6.26;Edinburgh|55.95|-3.19;Glasgow|55.86|-4.25;Hanoi|21.03|105.85;Havana|23.11|-82.37;Helsinki|60.17|24.94;Ho Chi Minh City|10.82|106.63;Hong Kong|22.32|114.17;Houston|29.76|-95.37;Istanbul|41.01|28.98;Jakarta|-6.21|106.85;Johannesburg|-26.2|28.05;Karachi|24.86|67.01;Kathmandu|27.72|85.32;Kyiv|50.45|30.52;Kuala Lumpur|3.14|101.69;Lima|-12.05|-77.04;Lisbon|38.72|-9.14;Madrid|40.42|-3.7;Manchester|53.48|-2.24;Manila|14.6|120.98;Melbourne|-37.81|144.96;Miami|25.76|-80.19;Milan|45.46|9.19;Minneapolis|44.98|-93.27;Montreal|45.5|-73.57;Moscow|55.76|37.62;Munich|48.14|11.58;Nairobi|-1.29|36.82;Oslo|59.91|10.75;Ottawa|45.42|-75.7;Paris|48.86|2.35;Perth|-31.95|115.86;Philadelphia|39.95|-75.17;Phoenix|33.45|-112.07;Portland|45.52|-122.68;Prague|50.08|14.44;Reykjavik|64.15|-21.94;Rio de Janeiro|-22.91|-43.17;Riyadh|24.71|46.68;Rome|41.9|12.5;San Diego|32.72|-117.16;San Francisco|37.77|-122.42;Santiago|-33.45|-70.67;Seattle|47.61|-122.33;Seoul|37.57|126.98;Shanghai|31.23|121.47;Singapore|1.35|103.82;Stockholm|59.33|18.07;Taipei|25.03|121.57;Tehran|35.69|51.39;Tel Aviv|32.09|34.78;Toronto|43.65|-79.38;Vancouver|49.28|-123.12;Vienna|48.21|16.37;Warsaw|52.23|21.01;Washington|38.91|-77.04;Wellington|-41.29|174.78;Zurich|47.38|8.54;Addis Ababa|9.03|38.74;Kinshasa|-4.44|15.27;Accra|5.6|-0.19;Dakar|14.72|-17.47;Antananarivo|-18.88|47.51;Toliara|-23.35|43.67;Nouméa|-22.27|166.46;Suva|-18.14|178.44;Papeete|-17.53|-149.57;Ulaanbaatar|47.89|106.91;Almaty|43.24|76.89;Tashkent|41.3|69.24;Novosibirsk|55.01|82.93;Yakutsk|62.03|129.73;Vladivostok|43.12|131.89;Lhasa|29.65|91.17;Darwin|-12.46|130.84;Hobart|-42.88|147.33;Ushuaia|-54.8|-68.3;Nuuk|64.18|-51.72;Longyearbyen|78.22|15.65;Manaus|-3.12|-60.02;Quito|-0.18|-78.47;La Paz|-16.5|-68.15;Guatemala City|14.63|-90.51;Port Moresby|-9.44|147.18;Colombo|6.93|79.86;Muscat|23.59|58.41;Khartoum|15.5|32.56;Luanda|-8.84|13.23;Windhoek|-22.56|17.08;Maputo|-25.97|32.57;Tunis|36.81|10.18;Algiers|36.75|3.06;Mecca|21.39|39.86;Osaka|34.69|135.5;Sapporo|43.06|141.35;Chengdu|30.57|104.07;Guangzhou|23.13|113.26;Kolkata|22.57|88.36;Lahore|31.55|74.34;Kabul|34.56|69.21;Yangon|16.87|96.2;Phnom Penh|11.56|104.92;Denpasar|-8.65|115.22;Adelaide|-34.93|138.6;Christchurch|-43.53|172.64;Salt Lake City|40.76|-111.89;Las Vegas|36.17|-115.14;Nashville|36.16|-86.78;New Orleans|29.95|-90.07;Detroit|42.33|-83.05;Halifax|44.65|-63.58;Winnipeg|49.9|-97.14;Edmonton|53.55|-113.49;Monterrey|25.69|-100.32;Panama City|8.98|-79.52;San Juan|18.47|-66.11;Kingston|17.97|-76.79;Montevideo|-34.9|-56.16;Asunción|-25.26|-57.58;Brasília|-15.79|-47.88;Recife|-8.05|-34.88')
  .split(';').map(s => { const [n, a, o] = s.split('|'); return { n, lat: +a, lon: +o }; });
CLOCKS.forEach(c => { if (!CITIES.find(x => x.n === c.n)) CITIES.push({ n: c.n, lat: c.lat, lon: c.lon }); });

// Earth-fixed lat/lon -> direction in the earth mesh's local frame
const llv = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R) * r, Math.sin(lat * D2R) * r, -Math.cos(lat * D2R) * Math.sin(lon * D2R) * r);
// equatorial (RA/Dec) -> world (world = Earth-centred inertial frame, y = celestial north)
const radec = (ra, dec, r = 1) => new THREE.Vector3(Math.cos(dec) * Math.cos(ra) * r, Math.sin(dec) * r, -Math.cos(dec) * Math.sin(ra) * r);
function gcDist(a1, o1, a2, o2) { const p = D2R; return Math.acos(Math.min(1, Math.sin(a1 * p) * Math.sin(a2 * p) + Math.cos(a1 * p) * Math.cos(a2 * p) * Math.cos((o1 - o2) * p))) * RE; }

// ---------------------------------------------------------------- astronomy
function astro(ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * D2R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  const e = (23.439 - 0.00000036 * d) * D2R;
  const sRa = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), sDec = Math.asin(Math.sin(e) * Math.sin(L));
  const sAU = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const gmst = ((280.46061837 + 360.98564736629 * d) % 360) * D2R;
  // moon, low precision (Astronomical Almanac)
  const T = d / 36525;
  const mL = (218.32 + 481267.881 * T + 6.29 * Math.sin((135.0 + 477198.87 * T) * D2R) - 1.27 * Math.sin((259.3 - 413335.36 * T) * D2R) + 0.66 * Math.sin((235.7 + 890534.22 * T) * D2R) + 0.21 * Math.sin((269.9 + 954397.74 * T) * D2R) - 0.19 * Math.sin((357.5 + 35999.05 * T) * D2R) - 0.11 * Math.sin((186.5 + 966404.03 * T) * D2R)) * D2R;
  const mB = (5.13 * Math.sin((93.3 + 483202.02 * T) * D2R) + 0.28 * Math.sin((228.2 + 960400.89 * T) * D2R) - 0.28 * Math.sin((318.3 + 6003.15 * T) * D2R) - 0.17 * Math.sin((217.6 - 407332.21 * T) * D2R)) * D2R;
  const hp = (0.9508 + 0.0518 * Math.cos((135.0 + 477198.87 * T) * D2R) + 0.0095 * Math.cos((259.3 - 413335.36 * T) * D2R) + 0.0078 * Math.cos((235.7 + 890534.22 * T) * D2R) + 0.0028 * Math.cos((269.9 + 954397.74 * T) * D2R)) * D2R;
  const mDist = RE / Math.sin(hp);
  const lx = Math.cos(mB) * Math.cos(mL), ly = Math.cos(mB) * Math.sin(mL), lz = Math.sin(mB);
  const mx = lx, my = Math.cos(e) * ly - Math.sin(e) * lz, mz = Math.sin(e) * ly + Math.cos(e) * lz;
  const mRa = Math.atan2(my, mx), mDec = Math.asin(mz);
  const elong = Math.acos(Math.cos(mB) * Math.cos(mL - L));
  const waxing = ((mL - L) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) < Math.PI;
  return { d, sRa, sDec, sAU, gmst, mRa, mDec, mDist, illum: (1 - Math.cos(elong)) / 2, waxing,
    subLat: sDec * R2D, subLon: wrap((sRa - gmst) * R2D), moonLat: mDec * R2D, moonLon: wrap((mRa - gmst) * R2D) };
}
const wrap = x => ((x + 540) % 360) - 180;
function phaseName(f, wax) {
  if (f < 0.03) return 'New moon'; if (f > 0.97) return 'Full moon';
  if (Math.abs(f - 0.5) < 0.06) return wax ? 'First quarter' : 'Last quarter';
  return (wax ? 'Waxing ' : 'Waning ') + (f < 0.5 ? 'crescent' : 'gibbous');
}

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, 1.75);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.01, 2000);
// Hologram mode (?holo): the Looking Glass library owns the real camera, so drag, zoom, tour and
// fly-to drive a virtual camera instead, and the whole scene (root) is turned and scaled to match.
const HOLO = new URLSearchParams(location.search).has('holo');
const QS = new URLSearchParams(location.search), qnum = (k, d) => QS.has(k) ? +QS.get(k) : d;
// Display mode (?display): the picture for a Hololuminescent Display or any second screen. Globe only on a
// solid black background, no panels. It follows a normal page open in another window, which acts as the console.
const DISPLAY = QS.has('display');
// A Hololuminescent Display blends the picture over its lit box like a multiply layer: white is invisible and
// lets the box show, dark pixels block it. So display mode draws on white by default (?bg=black for other screens).
const LIGHT = DISPLAY && QS.get('bg') !== 'black';
if (DISPLAY) document.body.classList.add('display');
if (LIGHT) { document.body.classList.add('light'); renderer.setClearColor(QS.get('bg') ? '#' + QS.get('bg').replace(/[^0-9a-f]/gi, '') : 0xffffff, 1); }
const root = new THREE.Group(); scene.add(root);
// While a hologram is showing, the browser window gets its own ordinary picture of the scene from a second renderer,
// because the Looking Glass library takes over the main canvas for the light field image.
let mirror = null, mirrorCam = null, holoAim = null;
const eyeCam = () => (mirror && renderer.xr.isPresenting) ? mirrorCam : camera;   // the camera the browser picture, labels and clicks go by
const vcam = HOLO ? new THREE.PerspectiveCamera() : camera;
const HOLO_DIST = 4.6;                       // virtual-camera distance at which the globe is at its base size
const controls = new OrbitControls(vcam, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, minDistance: 1.18, maxDistance: 14, enablePan: false, rotateSpeed: 0.45, zoomSpeed: 0.7 });

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.35, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- loading
const prog = { tex: 0, files: {} };
function showProg() {
  const f = Object.values(prog.files), got = f.reduce((a, b) => a + b.got, 0), tot = f.reduce((a, b) => a + (b.tot || 1), 0);
  const p = (prog.tex / 7) * 0.4 + (tot ? got / tot : 0) * 0.6;
  $('bar').firstElementChild.style.width = (p * 100).toFixed(0) + '%';
  if (!prog.failed) $('lt').textContent = `Fetching the planet… ${(got / 1048576).toFixed(1)} MB`;
}
async function getFile(url, type) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const tot = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = [];
  prog.files[url] = { got: 0, tot }; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; prog.files[url].got = got; if (!tot) prog.files[url].tot = got; showProg(); }
  const txt = new TextDecoder().decode(await new Blob(parts).arrayBuffer());
  return type === 'json' ? JSON.parse(txt) : txt;
}
const mgr = new THREE.LoadingManager();
mgr.onProgress = (u, l) => { prog.tex = l; showProg(); };
const tl = new THREE.TextureLoader(mgr), aniso = renderer.capabilities.getMaxAnisotropy();
const tex = (f, srgb) => { const t = tl.load('tex/' + f); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const T = { day: tex('earth_day_4096.jpg', 1), night: tex('earth_lights_2048.jpg', 1), nrm: tex('earth_normal_2048.jpg'), spec: tex('earth_specular_2048.jpg'), cloud: tex('clouds_live.jpg') };
const texReady = new Promise(r => { mgr.onLoad = r; });

// ---------------------------------------------------------------- earth
const spin = new THREE.Group(); root.add(spin); // Earth-fixed frame, rotated by sidereal time
const U = { sun: { value: new THREE.Vector3(1, 0, 0) }, cOn: { value: 1 }, time: { value: 0 }, wT: { value: 0 }, wOn: { value: 1 }, hasWind: { value: 0 }, wind: { value: null } };
// Simulated cloud motion: a flow map built from the average wind belts (easterly trades,
// mid-latitude westerlies, polar easterlies) plus slow eddies, applied to the real cloud photo.
const WMAX = 6;   // hours: the furthest the clouds are moved from where the photo shows them
const CLOUD_GLSL = `
  const float WMAX = ${WMAX}.;
  uniform float wT, wOn, hasWind; uniform sampler2D wind;
  vec2 flowAt(vec2 uv){
    float lat = (uv.y - 0.5)*3.14159;
    if (hasWind > 0.5) {                                                // real GFS winds, m/s
      vec2 w = (texture2D(wind, vec2(fract(uv.x - 0.5), uv.y)).rg*255. - 128.)/2.;
      return vec2(w.x*3.6/(111.32*max(cos(lat), 0.15))/360., w.y*3.6/111.32/180.);
    }
    float a = abs(lat)*57.3;
    float u = -6.0*smoothstep(32., 18., a) + 13.0*smoothstep(28., 45., a)*smoothstep(68., 50., a) - 4.0*smoothstep(65., 78., a);
    float dLon = u*3.6/(111.32*max(cos(lat), 0.15));                  // degrees of longitude per hour
    vec2 eddy = vec2(sin(uv.y*55. + sin(uv.x*23.)*2.), cos(uv.x*41. + sin(uv.y*31.)*2.))*0.6;
    return vec2(dLon/360., 0.) + eddy*vec2(1./360., 1./180.);           // uv per hour
  }
  float cloudAt(sampler2D t, vec2 uv){
    if (wOn < 0.5) return texture2D(t, uv).r;
    // Trace each point back along the wind for the time elapsed since the photo, and read the photo once there.
    // One sample keeps the clouds as sharp as the photo (the old method blended two shifted copies, which blurred them).
    // The trace is capped: beyond a few hours a single wind field stops being a fair guide.
    float h = clamp(wT, -WMAX, WMAX)/4.;
    vec2 p = uv;
    for (int i = 0; i < 4; i++) { p -= flowAt(p)*h; p.y = clamp(p.y, 0.002, 0.998); }
    return texture2D(t, p).r;   // the cloud map repeats in longitude, so no seam at the date line
  }
  float cloudK(float c){ c = smoothstep(0.06, 0.78, c); return c*(0.35 + 0.65*c)*1.25 > 1. ? 1. : c*(0.35 + 0.65*c)*1.25; }   // contrast curve: thin haze drops out, thick cloud goes solid`;
T.cloud.wrapS = THREE.RepeatWrapping;
// recent earthquakes, shared by the wave rings and the surface ripple: xyz = epicentre direction, w = magnitude; qa = age in seconds (-1 = unused)
const MAXW = 24;
// qr = (how far the waves are drawn in degrees, their drawn speed in degrees per second)
const quakeU = { qp: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, qa: { value: new Float32Array(MAXW).fill(-1) }, qr: { value: Array.from({ length: MAXW }, () => new THREE.Vector2(2, 0.034)) } };
// Rings and ripples reach roughly as far as the quake could be felt, and last as long as the waves take to get there:
// about 200 km and a minute at M5, 600 km and 3 minutes at M6, 2,000 km and 9 minutes at M7, the whole globe near M9.
// Where USGS has published a ShakeMap for the quake, the reach is the real extent of that map instead of the estimate.
const QUAKE_GLSL = `
  float quakeAng(vec3 n, vec3 q){ return degrees(2.*asin(min(1., length(n - q)*0.5))); }`;
const earthMat = new THREE.ShaderMaterial({
  uniforms: { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun, cOn: U.cOn, wT: U.wT, wOn: U.wOn, hasWind: U.hasWind, wind: U.wind, day: { value: T.day }, night: { value: T.night }, nrm: { value: T.nrm }, spec: { value: T.spec }, cloud: { value: T.cloud } },
  vertexShader: `
    varying vec2 vUv; varying vec3 vN, vT, vB, vP, vO;
    void main(){
      vUv = uv; vO = position;
      vec3 n = normalize(normal);
      vec3 t = normalize(cross(vec3(0.,1.,0.), n) + vec3(1e-5,0.,0.));
      mat3 m = mat3(modelMatrix);
      vN = normalize(m*n); vT = normalize(m*t); vB = normalize(m*cross(n,t));
      vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz;
      gl_Position = projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: `
    uniform sampler2D day, night, nrm, spec, cloud; uniform vec3 sun; uniform float cOn;
    ${CLOUD_GLSL}
    ${QUAKE_GLSL}
    uniform vec4 qp[${MAXW}]; uniform float qa[${MAXW}]; uniform vec2 qr[${MAXW}];
    uniform sampler2D det, detN; uniform vec4 detRect; uniform float detOn; uniform vec2 detSets, detK;
    varying vec2 vUv; varying vec3 vN, vT, vB, vP, vO;
    vec2 sphUv(vec3 d){ return vec2(atan(d.z, -d.x)/6.2831853, 1. - acos(clamp(d.y, -1., 1.))/3.14159265); }
    // Simulated ground ripple: while a quake's waves cross its felt area, the surface map (not the clouds) is nudged
    // back and forth along the direction of travel. Greatly exaggerated so it can be seen from space.
    vec2 quakeRipple(vec3 n){
      vec3 d = vec3(0.);
      for (int i = 0; i < ${MAXW}; i++){
        float age = qa[i]; if (age < 0.) continue;
        float m = qp[i].w, reach = qr[i].x, far = age*qr[i].y;
        if (far > reach) continue;
        vec3 q = qp[i].xyz; float ang = quakeAng(n, q);
        if (ang > far + 1.) continue;
        float bw = clamp(reach*0.12, 0.35, 2.5), s = ang - far;
        float band = exp(-s*s/(bw*bw*(s < 0. ? 6. : 0.5)));                   // a wave train trailing behind the front
        float rip = sin(s*6.2831853/(bw*0.7))*band*(1. - smoothstep(reach*0.6, reach, far));
        vec3 t = n - q*dot(n, q); float tl = length(t);
        if (tl > 1e-4) d += t/tl*rip*0.002*clamp(m - 4., 0.4, 3.);
      }
      if (dot(d, d) == 0.) return vec2(0.);
      vec2 du = sphUv(normalize(n + d)) - sphUv(n); du.x = fract(du.x + 0.5) - 0.5;
      return du;
    }
    void main(){
      vec3 Ng = normalize(vN);
      vec2 cUv = vUv;                       // clouds stay where they are
      vec2 gUv = vUv + quakeRipple(normalize(vO));   // the ground moves
      vec3 tn = texture2D(nrm, gUv).xyz*2. - 1.;
      vec3 N = normalize(vT*tn.x*0.8 + vB*tn.y*0.8 + Ng*tn.z);
      vec3 V = normalize(cameraPosition - vP), L = normalize(sun);
      float mu = dot(Ng, L);
      float dayMix = smoothstep(-0.10, 0.12, mu);
      vec3 albedo = texture2D(day, gUv).rgb;
      // sharper land streamed in for the area on screen when zoomed in (one extra lookup; detRect = u0, v0, width, height of the patch)
      vec2 dq = vec2(fract(gUv.x - detRect.x), gUv.y - detRect.y)/detRect.zw;
      vec2 dt = clamp(dq, 0., 1.); dt = vec2(dt.x*detK.x, 1. - (1. - dt.y)*detK.y);   // the patch fills the top-left part of the texture
      vec3 dcol = texture2D(det, dt).rgb;
      float dMix = 0.;
      if (detOn > 0. && dq.x > 0. && dq.x < 1. && dq.y > 0. && dq.y < 1.) { vec2 de = min(dq, 1. - dq); dMix = smoothstep(0., 0.07, min(de.x, de.y))*detOn; }
      albedo = mix(albedo, dcol, dMix*detSets.x);
      float water = texture2D(spec, gUv).r;
      float lum = dot(albedo, vec3(.3,.59,.11));
      albedo = max(mix(vec3(lum), albedo, 1.3), 0.);                          // a little more colour
      albedo = mix(albedo, albedo*vec3(0.55,0.85,1.5) + vec3(0.,0.004,0.02), water*0.55);   // deeper, bluer oceans
      float c = cloudK(cloudAt(cloud, cUv))*cOn;
      float cs = cloudK(cloudAt(cloud, cUv + 0.0018*vec2(-L.z, L.y)))*cOn;   // offset sample = cloud shadow
      vec3 sunCol = mix(vec3(1.0,0.5,0.25), vec3(1.0,0.97,0.93), smoothstep(-0.04, 0.14, mu));
      float ndl = max(dot(N, L), 0.);
      vec3 col = albedo*sunCol*ndl*1.35*(1. - 0.55*cs) + albedo*vec3(0.010,0.016,0.034) + vec3(0.0006,0.0012,0.003);   // night side keeps a faint blue surface
      vec3 H = normalize(L + V);
      float fr = 0.03 + 0.97*pow(clamp(1. - dot(Ng, V), 0., 1.), 5.);   // clamped: a base a hair below zero makes pow() return NaN, which the glow pass spreads into a black square
      float sp = pow(max(dot(mix(N, Ng, .8), H), 0.), 600.)*water*(1. - c);
      float sh = pow(max(dot(Ng, H), 0.), 40.)*water*(1. - c)*0.08;
      col += sunCol*(sp*(0.3 + fr*2.) + sh*0.35)*smoothstep(0., 0.08, mu);
      col += vec3(0.02,0.05,0.1)*water*fr*dayMix;
      vec3 nl = texture2D(night, gUv).rgb;
      // Sharper city lights (NASA Black Marble tiles). Those tiles show faint blue-grey ground under the lights, while the
      // base map is lights on black, so keep only what is warm and bright: lights are yellow-white, the ground is bluish.
      vec3 dn = texture2D(detN, dt).rgb;
      float dl = max(dn.r, dn.g);
      nl = mix(nl, dn*0.75*clamp((dl - 0.62*dn.b)/0.38, 0., 1.)*smoothstep(0.03, 0.12, dl), dMix*detSets.y);   // the brightness gate drops moonlit desert and mountains, which are warm but dim
      vec3 lights = pow(nl, vec3(1.35))*vec3(1.0,0.8,0.52)*4.2;
      col += lights*(1. - dayMix)*(1. - 0.8*c);
      float rim = pow(clamp(1. - dot(Ng, V), 0., 1.), 2.4);
      vec3 sky = mix(vec3(1.0,0.42,0.16), vec3(0.36,0.62,1.0), smoothstep(-0.12, 0.06, mu));   // orange only along the day/night line
      col = mix(col, sky*1.15, rim*smoothstep(-0.2, 0.2, mu)*0.65);
      col = max(col, vec3(0.));
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
// ---------------------------------------------------------------- sharper land when zoomed in
// The shipped day map is about 10 km per pixel. Once the view is closer than that can show, the page fetches only the
// 16 NASA Blue Marble tiles (512 px each, up to about 500 m per pixel) that cover what is on screen, paints them into
// one 2048 px texture and blends it over the base map. Nothing is fetched at the normal view or while time runs fast.
const DET = { key: '', want: '', wantAt: 0, loading: '', gen: 0, fade: 0, target: 0, off: 0, last: 0, warned: false, cache: new Map() };
const DET_W = renderer.capabilities.maxTextureSize >= 8192 ? 10 : 8, DET_H = 6;   // the patch is at most 10 by 6 tiles: wide, like the screen
const detMake = () => { const c = document.createElement('canvas'); c.width = c.height = 512; const t = new THREE.CanvasTexture(c);   // resized to fit each patch, so only what is used is sent to the GPU
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return { cv: c, ctx: c.getContext('2d'), tex: t }; };   // mipmapped, so a patch sharper than the screen does not shimmer
const detDay = detMake(), detNight = detMake();
Object.assign(earthMat.uniforms, { det: { value: detDay.tex }, detN: { value: detNight.tex }, detRect: { value: new THREE.Vector4(0, 0, 1, 1) }, detOn: { value: 0 }, detK: { value: new THREE.Vector2(1, 1) }, detSets: { value: new THREE.Vector2(0, 0) } });
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';
const detUrl = (night, z, r, c) => GIBS + (night ? `VIIRS_Black_Marble/default/2016-01-01/500m/${z}/${r}/${c}.png` : `BlueMarble_NextGeneration/default/500m/${z}/${r}/${c}.jpeg`);
// Day tiles are cacheable for three days by the browser. NASA marks the night tiles "do not cache", and they are much
// larger, so those are kept in the browser's Cache Storage instead (a static 2016 map never changes).
let tileStore;
async function nightTile(url) {
  if (tileStore === undefined) tileStore = await caches.open('earth-live-tiles-v1').catch(() => null);
  let r = tileStore && await tileStore.match(url);
  if (!r) {
    r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    if (tileStore) { tileStore.put(url, r.clone()).catch(() => {});
      if (Math.random() < 0.02) tileStore.keys().then(k => { if (k.length > 600) k.slice(0, 200).forEach(x => tileStore.delete(x)); }); }   // keep the store bounded
  }
  return createImageBitmap(await r.blob());
}
function detTile(url, night) {
  let p = DET.cache.get(url);
  if (p) { DET.cache.delete(url); DET.cache.set(url, p); return p; }   // most recently used last
  p = night ? nightTile(url) : new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => no(new Error('tile not reachable')); im.src = url; });
  p.catch(() => DET.cache.delete(url));
  DET.cache.set(url, p);
  if (DET.cache.size > 160) DET.cache.delete(DET.cache.keys().next().value);
  return p;
}
const _dv = new THREE.Vector3();
function updateDetail(now) {
  DET.fade += (DET.target - DET.fade) * 0.08; earthMat.uniforms.detOn.value = DET.fade < 0.004 ? 0 : DET.fade;
  if (now - DET.last < 250) return; DET.last = now;
  if (layerOn.detail === false || speed > 60 || now < DET.off || LIGHT) { DET.target = 0; return; }
  const cam = eyeCam(), p = spin.worldToLocal(_dv.copy(cam.position)), d = p.length(), half = Math.tan(cam.fov * D2R / 2);
  const degPx = (d - 1) * 2 * half / (innerHeight * DPR) / D2R;                      // degrees of ground per real screen pixel, straight down
  const lat = Math.asin(p.y / d) / D2R, lon = Math.atan2(-p.z, p.x) / D2R;
  // How far up and sideways the ground on screen reaches, as an angle at the Earth's centre: the ray through the edge of the
  // window is followed to where it meets the globe. Ground more than 40 degrees away is seen too slanted for extra detail to show.
  const reach = t => { const th = Math.atan(t), s = d * Math.sin(th); return Math.min(0.7, s >= 1 ? Math.acos(1 / d) : Math.asin(s) - th); };
  const vV = reach(half), vH = reach(half * cam.aspect);
  // 10% extra so the soft edge of the patch stays off screen; meridians close in away from the equator, so the far edge of the view sets the width
  const needLat = 2.2 * vV / D2R, needLon = 2.2 * vH / D2R / Math.max(0.25, Math.cos(Math.min(1.4, Math.abs(lat) * D2R + vV * 0.6)));
  // Take the sharpest level the screen can show (allowing a little extra) for which a patch of at most 10 by 6 tiles covers the view.
  // One tile more than the bare width, because tiles sit on a fixed grid and the view is rarely centred on it.
  const z0 = Math.min(7, Math.floor(Math.log2(0.5625 * 1.7 / degPx)));
  let z = z0, nc = 0, nr = 0, span = 0;
  for (; z >= 4; z--) { span = 288 / 2 ** z; nc = Math.max(2, Math.ceil(needLon / span) + 1); nr = Math.max(2, Math.ceil(needLat / span) + 1); if (nc <= DET_W && nr <= DET_H) break; }
  if (z < 4 && z0 >= 4) { z = 4; span = 18; nc = Math.min(nc, DET_W); nr = Math.min(nr, DET_H); }   // near the poles no patch is wide enough: sharpen the middle of the view and let it fade out
  if (z < 4) { DET.target = 0; return; }   // levels 0 to 3 are no sharper than the base map
  const mu = p.normalize().transformDirection(spin.matrixWorld).dot(U.sun.value);   // > 0: the centre of the view is in daylight
  const day = mu > -0.25, night = mu < 0.25;                                          // fetch only the map that can be seen; both near the day/night line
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
    DET.key = key; DET.target = 1;
  }).catch(err => {
    DET.off = performance.now() + 60000;   // try again in a minute
    if (!DET.warned) { DET.warned = true; console.warn('[earth-live] sharper map tiles not reachable, keeping the base map: ' + err.message); }
  }).finally(() => { if (DET.loading === key) DET.loading = ''; });
}
const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), earthMat);
spin.add(earth);

const cloudMat = new THREE.ShaderMaterial({
  uniforms: { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun, cOn: U.cOn, wT: U.wT, wOn: U.wOn, hasWind: U.hasWind, wind: U.wind, cloud: { value: T.cloud } }, transparent: true, depthWrite: false,
  vertexShader: `varying vec2 vUv; varying vec3 vN, vP;
    void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform sampler2D cloud; uniform vec3 sun; uniform float cOn; varying vec2 vUv; varying vec3 vN, vP;
    ${CLOUD_GLSL}
    void main(){
      float a = cloudK(cloudAt(cloud, vUv));
      vec3 N = normalize(vN); float mu = dot(N, normalize(sun));
      float lit = smoothstep(-0.12, 0.3, mu);
      vec3 sunCol = mix(vec3(1.0,0.5,0.28), vec3(1.0), smoothstep(-0.02, 0.16, mu));
      vec3 V = normalize(cameraPosition - vP);
      float edge = smoothstep(0.0, 0.3, dot(N, V));
      gl_FragColor = vec4(sunCol*lit*(0.66 + 0.24*a) + vec3(0.006,0.010,0.020), a*cOn*mix(0.4, 0.97, edge));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, 160, 80), cloudMat);
spin.add(clouds);

// The visible glow of the real atmosphere is a thin line, about 100 km or 1.5 % of the radius. This shell is 2.5 %:
// a little generous so it still reads from far away, but no thick white halo.
const ATMO_R = 1.025, ATMO_EDGE = Math.sqrt(1 - 1 / (ATMO_R * ATMO_R));   // value of f where the line of sight grazes the surface
const atmo = new THREE.Mesh(new THREE.SphereGeometry(ATMO_R, 128, 64), new THREE.ShaderMaterial({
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

// ---------------------------------------------------------------- sky: sun, moon, stars
function glowTex(stops) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([o, s]) => g.addColorStop(o, s)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, '#fff'], [0.05, '#fff8e8'], [0.16, 'rgba(255,205,140,.4)'], [1, 'rgba(255,150,70,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(3, 3, 3) }));
sunSprite.scale.setScalar(HOLO ? 0.55 : 60); root.add(sunSprite);
if (LIGHT) sunSprite.visible = false;   // added light can't show on white
const moonLight = new THREE.DirectionalLight(0xffffff, 2.2); root.add(moonLight);
const moon = new THREE.Mesh(new THREE.SphereGeometry(1737 / RE, 48, 24), new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 1 }));
root.add(moon);

const starGroup = new THREE.Group(); root.add(starGroup);
if (DISPLAY && !QS.has('stars')) starGroup.visible = false;   // these displays want a solid background
// In the hologram the stars are a flat backdrop: each one is projected along its direction onto a plane behind the globe,
// so the whole sky sits at one depth (stars are effectively at infinity) instead of wrapping around the globe as a shell.
const starU = { px: { value: DPR }, plane: { value: HOLO ? 1.5 : 0 }, skyK: { value: 6 } };
const STAR_PROJ = `uniform float plane, skyK; varying float vK;
  vec4 starPos(vec3 p){
    vK = 1.;
    if (plane <= 0.) return projectionMatrix*modelViewMatrix*vec4(p,1.);
    mat3 R = mat3(viewMatrix);                        // viewer's orientation; shared by every view of the light field
    vec3 d = R*normalize(mat3(modelMatrix)*p);        // star direction as the viewer sees it
    if (d.z > -0.08) { vK = 0.; d.z = -0.08; }        // behind the viewer: dropped
    vec3 q = vec3(d.xy*(skyK/-d.z), -plane);          // skyK sets how wide a patch of sky fills the frame
    return projectionMatrix*viewMatrix*vec4(q*R, 1.); // q*R = transpose(R)*q: the backdrop always faces the viewer, like a skybox
  }`;
function buildStars(arr, lines) {
  const n = arr.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ra = ((arr[i * 4] % 360) + 360) % 360 * D2R, dec = arr[i * 4 + 1] * D2R, m = arr[i * 4 + 2], bv = arr[i * 4 + 3];
    radec(ra, dec, 900).toArray(pos, i * 3); mag[i] = m;
    const t = Math.max(-0.4, Math.min(2, bv)); // B-V to rough RGB
    const c = t < 0.4 ? [0.75 + t * 0.5, 0.85 + t * 0.3, 1] : t < 1.2 ? [1, 1 - (t - 0.4) * 0.25, 1 - (t - 0.4) * 0.6] : [1, 0.8 - (t - 1.2) * 0.2, 0.52 - (t - 1.2) * 0.2];
    col.set(c, i * 3);
  }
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
  constel.frustumCulled = false;
  starGroup.add(constel);
  return n;
}
// The Milky Way: NASA's all-sky map of 1.7 billion Gaia stars (the bright ones are left out; ours are drawn as points on top).
// It is a plain right ascension / declination map, so each pixel's own sky direction picks its place in the picture.
// Kept dim on purpose: next to a sunlit Earth the real Milky Way would be far too faint to see at all.
const MW_GAIN = qnum('mw', 0.3);
const mwU = { ...starU, map: { value: null }, gain: { value: 0 } };
let milky = null, mwWant = 1;
new THREE.TextureLoader().load('tex/milkyway_4096.jpg', t => {
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping;
  mwU.map.value = t;
  milky = new THREE.Mesh(new THREE.SphereGeometry(940, 96, 48), new THREE.ShaderMaterial({
    uniforms: mwU, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vD;
      ${STAR_PROJ}
      void main(){ gl_Position = starPos(position); vD = position;
        if (plane > 0.) {   // flat backdrop: carry the sky direction in a form that stays exact across each flat triangle
          mat3 RM = mat3(viewMatrix)*mat3(modelMatrix); vec3 d = RM*normalize(position);
          vD = vec3(d.xy/-min(d.z, -0.08), -1.)*RM; } }`,
    fragmentShader: `uniform sampler2D map; uniform float gain; varying vec3 vD; varying float vK;
      void main(){ if (vK < .999) discard; vec3 d = normalize(vD);
        vec2 uv = vec2(0.5 - atan(-d.z, d.x)/6.2831853, 0.5 + asin(clamp(d.y, -1., 1.))/3.14159265);   // picture centre is 0 h, right ascension grows to the left
        gl_FragColor = vec4(texture2D(map, uv).rgb*gain, 1.);
        #include <colorspace_fragment>
      }`
  }));
  milky.renderOrder = -10; milky.frustumCulled = false; milky.visible = !!mwWant;
  starGroup.add(milky);
}, undefined, () => console.warn('[earth-live] Milky Way picture tex/milkyway_4096.jpg did not load; the sky stays black behind the stars'));
let constel = null, wxKey = '', weather = {};

// ---------------------------------------------------------------- satellites
const satU = { f: { value: 0 }, sun: U.sun, px: { value: DPR }, squash: { value: HOLO ? 1 : 0 }, rs: { value: 1 }, sdim: { value: HOLO ? 0.45 : 1 }, pull: { value: 4 } };
let satPts = null, satNames = [], satKinds = [], issIdx = -1, issInfo = null, satBusy = false, satN = 0;
const issRing = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: LIGHT ? 0xc76a00 : 0xffd479, transparent: true, opacity: LIGHT ? 0.7 : 0.45 }));
issRing.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(97 * 3), 3));
root.add(issRing);
const worker = new Worker('sat-worker.js');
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
let satTA = 0, satTB = 0, satHave = false, satSent = 0, satRT = 80;
const satF = () => satTB > satTA ? (sim - satTA) / (satTB - satTA) : 0;
let satLast = 0;
function requestSats() {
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

// ---------------------------------------------------------------- earthquakes
let quakes = [], quakePts = null;
const waveU = { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun };
const waves = new THREE.Mesh(new THREE.SphereGeometry(1.002, 160, 80), new THREE.ShaderMaterial({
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
spin.add(waves);

// Real shaking maps: for a recent quake that has a USGS ShakeMap, load its intensity contours (the lines of equal shaking,
// from MMI 3.5 "weak, felt by some" upward) and draw them in USGS's own colours while the waves cross the area.
const shakes = {}, shakeGroup = new THREE.Group(), _qv = new THREE.Vector3(); spin.add(shakeGroup);
let shakeBusy = 0, shakeHold = 0;
function wantShake(q) {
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
function buildQuakes(list) {
  quakes = list.map(q => ({ lon: q[0], lat: q[1], depth: q[2], mag: q[3], t: q[4], place: q[5], alert: q[6], tsunami: q[7], id: q[8], sm: q[9], v: llv(q[1], q[0], 1.003) }));
  for (const q of quakes) { const k = shakes[q.id]; if (k && k.obj) { q.shake = k.obj; q.reachSM = k.reach; } }   // keep maps already loaded
  const n = quakes.length, pos = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n);
  quakes.forEach((q, i) => { q.v.toArray(pos, i * 3); sz[i] = q.mag; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('mag', new THREE.BufferAttribute(sz, 1)); g.setAttribute('age', new THREE.BufferAttribute(al, 1));
  quakePts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { px: { value: DPR } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float mag; attribute float age; uniform float px; varying float vA; varying vec3 vC;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.);
        vec3 n = normalize(mat3(modelViewMatrix)*position);
        float facing = step(0., dot(n, normalize(-mv.xyz)) + 0.05);
        if (age < 0. || facing < .5) { gl_Position = vec4(2.,2.,2.,1.); return; }
        gl_Position = projectionMatrix*mv;
        gl_PointSize = (2. + pow(max(mag - 2., 0.), 1.5)*2.2)*px;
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

// ---------------------------------------------------------------- aurora + events
let aurora = null, curtains = null, auroraKp = 1, events = [], evPts = null;
function buildAurora(a) {
  const data = new Uint8Array(360 * 181); a.grid.forEach((v, i) => data[i] = Math.min(255, v * 2.55));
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
const EVN = { FL: 'Flood', WF: 'Wildfire', TC: 'Tropical cyclone', VO: 'Volcano', DR: 'Drought' };
function buildEvents(list) {
  events = list.map(e => ({ type: e[0], name: e[1], alert: e[2], lon: e[3], lat: e[4], v: llv(e[4], e[3], 1.004) }));
  const pos = new Float32Array(events.length * 3), c = new Float32Array(events.length * 3);
  events.forEach((e, i) => { e.v.toArray(pos, i * 3); c.set(e.alert === 'Red' ? [1, .3, .2] : e.alert === 'Orange' ? [1, .6, .2] : [1, .8, .45], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  evPts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { px: { value: DPR } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 color; uniform float px; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vec3 n = normalize(mat3(modelViewMatrix)*position);
      if (dot(n, normalize(-mv.xyz)) < 0.) { gl_Position = vec4(2.,2.,2.,1.); return; } vC = color; gl_Position = projectionMatrix*mv; gl_PointSize = 7.*px; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 d = abs(gl_PointCoord - .5); float r = d.x + d.y; if (r > .5) discard; gl_FragColor = vec4(vC*(r > .36 ? 1.1 : .45), r > .36 ? 1. : .6); }`
  }));
  spin.add(evPts);
}

// ---------------------------------------------------------------- city lights ("here")
const cityGroup = new THREE.Group(); spin.add(cityGroup);
const cityTex = glowTex([[0, '#fff'], [0.12, '#d8ffe9'], [0.35, 'rgba(90,255,160,.35)'], [1, 'rgba(60,255,140,0)']]);
let lit = [];
try { lit = JSON.parse(localStorage.getItem('earth-lit') || '[]'); } catch (e) { lit = []; }
function addCity(c, save = true) {
  if (lit.some(x => x.n === c.n) && save) return;
  // sizeAttenuation off: the pin keeps the same size on screen however far you zoom in
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cityTex, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, color: new THREE.Color(2, 2, 2) }));
  s.position.copy(llv(c.lat, c.lon, 1.006)); s.scale.setScalar(0.011); s.userData = c; cityGroup.add(s);
  if (save) { lit.push(c); try { localStorage.setItem('earth-lit', JSON.stringify(lit.slice(-40))); } catch (e) {} }
  addLabel('city', () => s.getWorldPosition(new THREE.Vector3()), () => `<b>${esc(c.n)}</b>`, true);
}

// ---------------------------------------------------------------- labels
const labels = [];
function addLabel(cls, pos, html, surface) {
  const el = document.createElement('div'); el.className = 'tag ' + cls; $('labels').appendChild(el);
  const L = { el, pos, html, surface, on: true, last: '' }; labels.push(L); return L;
}
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function occluded(p) { // is world point p hidden by the Earth from the camera?
  const c = eyeCam().position, d = tmp2.subVectors(p, c), len = d.length(); d.divideScalar(len);
  const b = c.dot(d), cc = c.lengthSq() - 0.998 * root.scale.x * root.scale.x; const disc = b * b - cc; if (disc < 0) return false;
  const t = -b - Math.sqrt(disc); return t > 0 && t < len - 1e-3;
}
function drawLabels() {
  for (const L of labels) {
    if (!L.on) { L.el.style.opacity = 0; continue; }
    const p = L.pos(); if (!p) { L.el.style.opacity = 0; continue; }
    const hid = occluded(p); tmp.copy(p).project(eyeCam());
    if (hid || tmp.z > 1) { L.el.style.opacity = 0; continue; }
    const h = L.html(); if (h !== L.last) { L.el.innerHTML = h; L.last = h; }
    L.el.style.opacity = 1;
    L.el.style.transform = `translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-140%)`;
  }
}

// ---------------------------------------------------------------- time
let sim = Date.now(), speed = 1, A = astro(sim);
const isLive = () => speed === 1 && Math.abs(sim - Date.now()) < 5000;
// Time only ever runs live or replays the past: the speed buttons set how fast the last 24 hours are replayed,
// and a replay that catches up with the present goes back to live. Nothing is shown ahead of now, because
// earthquakes, weather and events cannot be predicted.
let replaySpeed = 3600;
function setSpeed(s, b) {
  if (s === 1) sim = Date.now();                                   // Live
  else if (s > 1) { replaySpeed = s; if (sim > Date.now() - 5000) sim = Date.now() - 864e5; }   // a speed pressed while live starts the replay
  speed = s; showSpeed();
}
function showSpeed() {
  const rep = !isLive();
  document.querySelectorAll('[data-s]').forEach(x => { const v = +x.dataset.s; x.setAttribute('aria-pressed', v === 1 ? !rep : v === 0 ? speed === 0 : rep && v === replaySpeed); });
  $('replay').setAttribute('aria-pressed', rep);
}
document.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => setSpeed(+b.dataset.s, b)));
$('replay').addEventListener('click', () => { sim = Date.now() - 864e5; setSpeed(replaySpeed); });

// ---------------------------------------------------------------- layers
const LAYERS = [
  ['clouds', 'Clouds (real, last 24 h)', '#ffffff', v => U.cOn.value = +v],
  ['detail', 'Sharper land and city lights when zoomed in', '#8fd0a0', v => { if (!v) DET.target = 0; }],
  ['wind', 'Cloud motion (simulated)', '#c9b8ff', v => { U.wOn.value = +v; $('wxFlag').style.display = v ? '' : 'none'; }],
  ['sats', 'Satellites', '#9db6ff', v => satPts && (satPts.visible = v)],
  ['iss', 'Space station', '#ffd479', v => issRing.visible = v],
  ['quakes', 'Earthquakes', '#ff6a4d', v => { quakePts && (quakePts.visible = v); waves.visible = v; shakeGroup.visible = v; }],
  ['aurora', 'Aurora', '#5dffa8', v => { aurora && (aurora.visible = v); curtains && (curtains.visible = v); }],
  ['events', 'Natural events', '#ffb38a', v => evPts && (evPts.visible = v)],
  ['stars', 'Star patterns', '#5d7fa8', v => constel && (constel.visible = v)],
  ['milky', 'Milky Way', '#b9a98f', v => { mwWant = +v; if (milky) milky.visible = v; }],
  ['labels', 'Labels', '#e9eef5', v => $('labels').style.display = v ? '' : 'none']
];
const layerOn = {};
$('layers').innerHTML = '<span class="lbl">Show</span>' + LAYERS.map(([k, n, c]) => `<button data-l="${k}" aria-pressed="true"><i class="dot" style="background:${c}"></i>${n}</button>`).join('');
$('layers').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
  layerOn[b.dataset.l] = on; LAYERS.find(l => l[0] === b.dataset.l)[3](on);
});
// ---------------------------------------------------------------- rotating cards
// Each side shows one card at a time and moves on every few seconds. Hovering pauses it, a pip jumps to a card, "All" shows everything.
const tickers = [];
function rotate(host, cards, secs) {
  host.classList.add('rot');
  const pips = document.createElement('div'); pips.className = 'pips'; host.appendChild(pips);
  let i = 0, hold = false, next = performance.now() + secs * 1000;
  const btns = cards.map((c, k) => { const b = document.createElement('button'); b.appendChild(document.createElement('i')); b.title = c.querySelector('h2')?.firstChild?.textContent?.trim() || 'Card ' + (k + 1); b.setAttribute('aria-label', b.title); b.addEventListener('click', () => show(k)); pips.appendChild(b); return b; });
  const all = document.createElement('button'); all.className = 'all'; all.textContent = 'All'; all.title = 'Show every card at once'; all.setAttribute('aria-pressed', false); pips.appendChild(all);
  all.addEventListener('click', () => all.setAttribute('aria-pressed', host.classList.toggle('all')));
  function show(k) { i = (k + cards.length) % cards.length; cards.forEach((c, j) => c.classList.toggle('on', j === i)); btns.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); next = performance.now() + secs * 1000; }
  host.addEventListener('pointerenter', () => hold = true); host.addEventListener('pointerleave', () => { hold = false; next = performance.now() + secs * 1000; });
  tickers.push(() => { if (!hold && !host.classList.contains('all') && performance.now() > next) show(i + 1); });   // checked once a frame
  show(0);
}
rotate($('tr'), [...$('tr').querySelectorAll(':scope > .card')], 14);
rotate($('tl'), [$('sunCard'), $('clocksCard')], 20);
// switches this page in and out of hologram mode (the ?holo address), keeping any other settings in the address
$('lkgB').setAttribute('aria-pressed', QS.has('holo'));
$('lkgB').addEventListener('click', () => {
  const q = new URLSearchParams(location.search); q.delete('display'); q.delete('v');
  if (q.has('holo')) q.delete('holo'); else q.set('holo', '1');
  const t = q.toString(); location.href = location.pathname + (t ? '?' + t : '') + location.hash;
});
$('layB').addEventListener('click', () => $('layB').setAttribute('aria-pressed', $('bot').classList.toggle('lay')));
$('more').addEventListener('click', () => { const o = $('tr').classList.toggle('open'); $('more').setAttribute('aria-pressed', o); });

// ---------------------------------------------------------------- camera flights + tour
let flight = null, tourOn = false, tourIdx = -1, tourUntil = 0, follow = null;
function flyTo(getDir, dist = 2.4, dur = 3.2, onDone) {
  const from = vcam.position.clone();
  flight = { getDir, from, dist, t0: performance.now(), dur: reduce ? 0.01 : dur, onDone };
  controls.enabled = false;
}
function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / 1000 / flight.dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const to = toInertial(flight.getDir()).normalize();
  const a = flight.from.clone().normalize(), r0 = flight.from.length();
  const dir = new THREE.Vector3().copy(a).lerp(to, e).normalize();
  if (a.dot(to) < -0.99) dir.copy(a).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * e);
  const r = r0 + (flight.dist - r0) * e + Math.sin(Math.PI * e) * 0.6 * (a.angleTo(to) / Math.PI);
  vcam.position.copy(dir.multiplyScalar(r)); vcam.lookAt(0, 0, 0);
  if (k >= 1) { const f = flight; flight = null; controls.enabled = true; f.onDone && f.onDone(); }
}
const worldOf = v => v.clone().applyMatrix4(spin.matrixWorld);
const toInertial = v => root.worldToLocal(v.clone());   // world direction -> the frame the virtual camera orbits in
function tourStops() {
  const s = [];
  const recent = quakes.filter(q => q.t <= sim && sim - q.t < 864e5).sort((a, b) => b.mag - a.mag)[0];
  if (recent) s.push({ t: `Strongest earthquake today: magnitude ${recent.mag}`, sub: recent.place, dir: () => worldOf(recent.v) });
  s.push({ t: 'The International Space Station', sub: 'Following it along its orbit, 16 times a day', dir: () => issPos() || new THREE.Vector3(1, 0, 0), follow: true, dist: 1.9 });
  s.push({ t: 'Where the Sun is overhead', sub: () => sunPlace(), dir: () => U.sun.value.clone() });
  if (aurora) { const north = (A.subLat < 0); s.push({ t: `Aurora over the ${north ? 'Arctic' : 'Antarctic'}`, sub: 'NOAA OVATION forecast for the next hour', dir: () => worldOf(llv(north ? 72 : -72, north ? -100 : 120)), dist: 2.6 }); }
  s.push({ t: 'Sunset line', sub: 'Following the terminator, where day turns to night', dir: () => { const n = new THREE.Vector3(0, 1, 0).cross(U.sun.value).normalize(); return n.lerp(new THREE.Vector3(0, .35, 0), .3); }, dist: 2.3 });
  events.filter(e => e.alert === 'Red' || e.alert === 'Orange').slice(0, 2).forEach(e => s.push({ t: e.name, sub: `GDACS ${e.alert.toLowerCase()} alert`, dir: () => worldOf(e.v) }));
  lit.slice(-1).forEach(c => s.push({ t: `Your light over ${c.n}`, sub: 'Added with the Here button', dir: () => worldOf(llv(c.lat, c.lon)) }));
  return s;
}
function nextStop() {
  const stops = tourStops(); tourIdx = (tourIdx + 1) % stops.length; const st = stops[tourIdx];
  $('tour').style.display = 'block'; $('tourP').textContent = st.t; $('tourS').textContent = typeof st.sub === 'function' ? st.sub() : st.sub;
  follow = null;
  flyTo(st.dir, st.dist || 2.3, 4, () => { tourUntil = performance.now() + 14000; if (st.follow) follow = st; });
}
function setTour(on) {
  tourOn = on; $('tourB').setAttribute('aria-pressed', on); follow = null;
  if (on) { tourIdx = -1; nextStop(); } else { $('tour').style.display = 'none'; flight = null; controls.enabled = true; }
}
$('tourB').addEventListener('click', () => setTour(!tourOn));
renderer.domElement.addEventListener('pointerdown', () => { if (tourOn) setTour(false); if (flight) { flight = null; controls.enabled = true; } });
renderer.domElement.addEventListener('wheel', () => { if (tourOn) setTour(false); }, { passive: true });
let lastTouch = -1e9;
['pointerdown', 'pointermove', 'wheel'].forEach(ev => renderer.domElement.addEventListener(ev, e => { if (ev !== 'pointermove' || e.buttons) lastTouch = performance.now(); }, { passive: true }));

// ---------------------------------------------------------------- probe
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), probe = $('probe');
let px = -1, py = -1, probeMoved = false, probeAt = 0, probeTxt = '';
renderer.domElement.addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; probeMoved = true; }, { passive: true });
// Where the pointer's ray meets the globe, worked out as a line meeting a sphere. (Testing the globe's 36,000 triangles one by one,
// several times per frame, was what made the picture stutter under a moving mouse.)
const _pm = new THREE.Matrix4(), _pr = new THREE.Ray();
function hitEarth() {
  _pr.copy(ray.ray).applyMatrix4(_pm.copy(earth.matrixWorld).invert());
  const b = _pr.origin.dot(_pr.direction), c = _pr.origin.lengthSq() - 1, disc = b * b - c;
  if (disc < 0 || -b - Math.sqrt(disc) < 0) return null;
  const point = _pr.at(-b - Math.sqrt(disc), new THREE.Vector3()).applyMatrix4(earth.matrixWorld);
  return { point, distance: point.distanceTo(ray.ray.origin) };
}
renderer.domElement.addEventListener('pointerleave', () => { px = -1; probe.style.display = 'none'; });
function updateProbe(now) {
  if (px < 0 || flight) { probe.style.display = 'none'; return; }
  if (now - probeAt < (probeMoved ? 33 : 150)) return;   // 30 times a second while the pointer moves, a few times a second while it rests
  probeAt = now; probeMoved = false;
  mouse.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(mouse, eyeCam());
  const camD = camera.position.length();
  let txt = '';
  const he = hitEarth();
  if (satPts && satPts.visible) {
    ray.params.Points.threshold = 0.004 * camD;
    const h = ray.intersectObject(satPts)[0];
    if (h && (!he || h.distance < he.distance)) {
      const p = h.point.length();
      txt = `${esc(satNames[h.index])} · ${Math.round((p - 1) * RE).toLocaleString()} km up`;
    }
  }
  if (!txt && quakePts && quakePts.visible) {
    ray.params.Points.threshold = 0.006 * camD;
    const h = ray.intersectObject(quakePts)[0];
    if (h && quakes[h.index].t <= sim && (!he || h.distance < he.distance + 0.02)) { const q = quakes[h.index]; txt = `M${q.mag} · ${esc(q.place)} · ${ago(sim - q.t)} · ${q.depth} km deep`; }
  }
  if (!txt && evPts && evPts.visible) {
    ray.params.Points.threshold = 0.006 * camD;
    const h = ray.intersectObject(evPts)[0];
    if (h && (!he || h.distance < he.distance + 0.02)) { const e = events[h.index]; txt = `${esc(e.name)} · ${esc(EVN[e.type] || e.type)} · GDACS ${esc(e.alert)}`; }
  }
  if (!txt) {
    const h = he;
    if (h) {
      const p = earth.worldToLocal(h.point.clone()).normalize();
      const lat = Math.asin(p.y) * R2D, lon = Math.atan2(-p.z, p.x) * R2D, mu = h.point.clone().normalize().dot(U.sun.value);
      let sh = 12 + wrap(lon - A.subLon) / 15; sh = ((sh % 24) + 24) % 24;
      const ph = mu > 0.05 ? 'Day' : mu > -0.1 ? 'Twilight' : 'Night';
      txt = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'} · ${ph} · sun time ${String(Math.floor(sh)).padStart(2, '0')}:${String(Math.floor(sh % 1 * 60)).padStart(2, '0')}`;
    }
  }
  if (!txt) { probe.style.display = 'none'; return; }
  if (txt !== probeTxt) probe.innerHTML = probeTxt = txt;
  probe.style.display = 'block'; probe.style.transform = `translate3d(${px + 14}px,${py + 14}px,0)`;   // moved by the compositor: no page layout
}

// ---------------------------------------------------------------- places / water mask for "overhead"
let waterCtx = null;
T.spec.onUpdate = null;
function isWater(lat, lon) {
  if (!waterCtx) { const img = T.spec.image; if (!img || !img.width) return false; const c = document.createElement('canvas'); c.width = 512; c.height = 256; waterCtx = c.getContext('2d', { willReadFrequently: true }); waterCtx.drawImage(img, 0, 0, 512, 256); }
  const x = Math.floor((lon + 180) / 360 * 511), y = Math.floor((90 - lat) / 180 * 255);
  return waterCtx.getImageData(x, y, 1, 1).data[0] > 128;
}
function ocean(lat, lon) {
  if (lat < -60) return 'Southern Ocean'; if (lat > 66) return 'Arctic Ocean';
  if (lon > 20 && lon < 120 && lat < 30) return 'Indian Ocean';
  if (lon > -70 && lon <= 20 && !(lat < 10 && lon < -80)) return 'Atlantic Ocean';
  if (lon > -100 && lon <= -70 && lat > 8) return 'Atlantic Ocean';
  return 'Pacific Ocean';
}
function placeName(lat, lon) {
  let best = null, bd = 1e9; for (const c of CITIES) { const d = gcDist(lat, lon, c.lat, c.lon); if (d < bd) { bd = d; best = c; } }
  if (isWater(lat, lon) && bd > 300) return ocean(lat, lon);
  return bd < 900 ? 'Near ' + best.n : (isWater(lat, lon) ? ocean(lat, lon) : `${Math.abs(lat).toFixed(0)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(0)}°${lon >= 0 ? 'E' : 'W'}`);
}
const sunPlace = () => placeName(A.subLat, A.subLon);
function issPos() { if (!satPts || issIdx < 0) return null; const a = satPts.geometry.attributes.position.array, b = satPts.geometry.attributes.posB.array, i = issIdx * 3, f = satU.f.value; tmp.set(a[i] + (b[i] - a[i]) * f, a[i + 1] + (b[i + 1] - a[i + 1]) * f, a[i + 2] + (b[i + 2] - a[i + 2]) * f); if (tmp.lengthSq() < .5) return null; return tmp.clone().applyMatrix4(spin.matrixWorld); }

// ---------------------------------------------------------------- HUD
const ago = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const magCol = m => m >= 6 ? '#ff4a3a' : m >= 5 ? '#ff7a4d' : m >= 4 ? '#ffa05c' : '#ffc98a';
const fUTC = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fHMS = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const clockFmts = CLOCKS.map(c => new Intl.DateTimeFormat('en-GB', { timeZone: c.z, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
let lastQKey = '';
function hud() {
  const [h, m, s] = fHMS.format(sim).split(':');
  $('clk').innerHTML = `${h}:${m}<span>:${s}</span><small>UTC</small>`;
  const live = isLive();
  $('live').className = 'live' + (live ? '' : ' sim');
  const off = (sim - Date.now()) / 36e5;
  $('liveT').textContent = live ? 'Live' : (speed === 0 ? 'Paused' : 'Replay') + (off < -0.02 ? ` (${-off >= 1 ? (-off).toFixed(1) + ' h' : Math.round(-off * 60) + ' min'} ago)` : '');
  $('date').textContent = fUTC.format(sim) + ' · your time ' + new Date(sim).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('clocks').innerHTML = CLOCKS.map((c, i) => { const mu = llv(c.lat, c.lon).applyMatrix4(spin.matrixWorld).dot(U.sun.value); return `<div><i class="dot" style="background:${mu > 0 ? '#ffc266' : mu > -0.1 ? '#c27a5a' : '#3a4a66'}"></i>${c.n}</div><span>${clockFmts[i].format(sim)}</span>`; }).join('');
  $('sunOver').textContent = sunPlace();
  $('moonPh').textContent = `${phaseName(A.illum, A.waxing)}, ${Math.round(A.illum * 100)}% lit`;
  $('moonD').textContent = Math.round(A.mDist).toLocaleString() + ' km';
  $('sunD').textContent = (A.sAU * 149.598).toFixed(2) + ' million km';
  // quakes
  const day = quakes.filter(q => q.t <= sim && sim - q.t < 864e5);
  const key = day.length + ':' + Math.floor(sim / 60000);
  if (key !== lastQKey) {
    lastQKey = key;
    $('qN').textContent = day.length;
    $('qList').innerHTML = day.slice(0, 7).map(q => `<div class="q" data-i="${quakes.indexOf(q)}"><span class="mag" style="background:${magCol(q.mag)}">${q.mag.toFixed(1)}</span><span class="pl">${esc(q.place)}</span><span class="ago">${ago(sim - q.t)}</span></div>`).join('') || '<div class="src">None in the 24 hours before the shown time</div>';
    const st = day.slice().sort((a, b) => b.mag - a.mag)[0];
    $('qStrong').innerHTML = st ? `Strongest: magnitude ${st.mag.toFixed(1)}, ${esc(st.place)}${st.alert ? ` · USGS damage alert ${esc(st.alert)}` : ''}${st.tsunami ? ' · tsunami flag' : ''}` : '';
  }
  if (issInfo) {
    $('issV').innerHTML = `${Math.round(issInfo.kmh).toLocaleString()}<small>km/h</small>`;
    $('issOver').textContent = `${placeName(issInfo.lat, issInfo.lon)} (${Math.abs(issInfo.lat).toFixed(0)}°${issInfo.lat >= 0 ? 'N' : 'S'} ${Math.abs(issInfo.lon).toFixed(0)}°${issInfo.lon >= 0 ? 'E' : 'W'})`;
    $('issAlt').textContent = Math.round(issInfo.alt) + ' km';
    const p = issPos(); if (p) { const d = p.dot(U.sun.value), perp = p.clone().sub(U.sun.value.clone().multiplyScalar(d)).length(); $('issShadow').textContent = d < 0 && perp < 1 ? "In Earth's shadow" : 'In sunlight'; }
  }
}
$('qList').addEventListener('click', e => { const r = e.target.closest('.q'); if (!r) return; const q = quakes[+r.dataset.i]; if (tourOn) setTour(false); flyTo(() => worldOf(q.v), 2.0); });

// ---------------------------------------------------------------- "here"
$('cityList').innerHTML = CITIES.map(c => `<option value="${esc(c.n)}">`).join('');
// Places outside the built-in list are looked up by name with a public geocoder (OpenStreetMap Nominatim, then
// Open-Meteo as a fallback). Only the text typed in the box is sent, and only when the form is submitted.
let geoCache = {};
try { geoCache = JSON.parse(localStorage.getItem('earth-geo') || '{}'); } catch (e) { geoCache = {}; }
const GEO = [
  { name: 'nominatim', url: q => 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en&q=' + encodeURIComponent(q),
    pick: d => { const r = Array.isArray(d) && d[0]; if (!r) return null; const a = r.address || {};
      const n = r.name || a.city || a.town || a.village || a.hamlet || String(r.display_name || '').split(',')[0];
      const region = a.country_code === 'us' || a.country_code === 'ca' || a.country_code === 'au' ? (a.state || a.country) : (a.country || a.state);
      return { n: [n, region].filter((x, i, arr) => x && arr.indexOf(x) === i).join(', '), lat: +r.lat, lon: +r.lon }; } },
  { name: 'open-meteo', url: q => 'https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=' + encodeURIComponent(q.split(',')[0].trim()),
    pick: (d, q) => { const rs = (d && d.results) || []; if (!rs.length) return null;
      // this service searches by name only, so use the rest of what was typed ("WA USA") to choose among same-named places
      const rest = q.split(',').slice(1).join(' ').toLowerCase().split(/[\s,]+/).filter(Boolean);
      const score = r => rest.reduce((t, w) => { const hay = [r.admin1, r.admin2, r.country, r.country_code].filter(Boolean).map(x => x.toLowerCase());
        const ini = (r.admin1 || '').split(/\s+/).map(x => x[0]).join('').toLowerCase();
        return t + (hay.some(h => h === w || (w.length > 2 && h.startsWith(w))) || (w === 'usa' && r.country_code === 'US') || (w === 'uk' && r.country_code === 'GB') || (w.length === 2 && (ini === w || (r.admin1 || '').toLowerCase().startsWith(w[0]) && (r.admin1 || '').toLowerCase().includes(w[1]) && r.country_code === 'US')) ? 1 : 0); }, 0);
      const r = rs.map((r, i) => [score(r) - i * 0.01, r]).sort((x, y) => y[0] - x[0])[0][1];
      return { n: [r.name, r.country_code === 'US' ? r.admin1 : r.country].filter(Boolean).join(', '), lat: +r.latitude, lon: +r.longitude }; } },
];
async function geocode(q) {
  const key = q.toLowerCase().replace(/\s+/g, ' ');
  if (geoCache[key]) return geoCache[key];
  let found = null, failed = 0;
  for (const g of GEO) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(g.url(q), { signal: ctl.signal }); clearTimeout(to);
      if (!r.ok) { failed++; console.warn(`[earth-live] place lookup (${g.name}) failed: HTTP ${r.status}`); continue; }
      const c = g.pick(await r.json(), q);
      if (c && isFinite(c.lat) && isFinite(c.lon)) { found = c; break; }
    } catch (err) { failed++; console.warn(`[earth-live] place lookup (${g.name}) failed: ${err.name}: ${err.message}`); }
  }
  if (found) { geoCache[key] = found; try { localStorage.setItem('earth-geo', JSON.stringify(geoCache)); } catch (e) {} }
  return found || (failed === GEO.length ? 'offline' : null);
}
function goCity(c) {
  addCity(c); $('city').value = ''; $('city').placeholder = 'Light up a city';
  if (tourOn) setTour(false);
  flyTo(() => worldOf(llv(c.lat, c.lon)), 2.2);
}
$('here').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('city').value.trim(); if (!v) return;
  const low = v.toLowerCase();
  let c = CITIES.find(x => x.n.toLowerCase() === low);
  const m = v.match(/^(-?\d+(\.\d+)?)\s*,\s*(-?\d+(\.\d+)?)$/);
  if (!c && m) c = { n: `${(+m[1]).toFixed(2)}, ${(+m[3]).toFixed(2)}`, lat: +m[1], lon: +m[3] };
  if (c) return goCity(c);
  $('city').disabled = true; $('city').value = ''; $('city').placeholder = 'Looking up…';
  const r = await geocode(v);
  $('city').disabled = false;
  if (r && r !== 'offline') return goCity(r);
  c = CITIES.find(x => x.n.toLowerCase().startsWith(low));   // lookup failed: fall back to the closest built-in name
  if (c) return goCity(c);
  $('city').placeholder = r === 'offline' ? 'Lookup unavailable, try lat, lon' : 'Place not found';
});

// ---------------------------------------------------------------- Looking Glass
if (HOLO) {
  document.body.classList.add('holo');
  camera.position.set(0, 0, HOLO_DIST); camera.lookAt(0, 0, 0);   // flat preview until the hologram starts
  import('./lib/lookingglass/webxr.js').then(lg => {
    const cfg = lg.LookingGlassConfig, q = new URLSearchParams(location.search), num = (k, d) => q.has(k) ? +q.get(k) : d;
    // The focal plane sits near the front face of the globe, so the side facing the viewer is the sharpest.
    // The focus point is pushed from the globe's centre straight towards the viewer, wherever the display's own drag-to-orbit has put them.
    let focus = num('focus', 0.55), fKey = '';
    let diam = num('diam', 4.4), skyFov = num('sky', 45); const sph = new THREE.Spherical();
    const setSky = () => { starU.skyK.value = 0.5 * diam / Math.tan(0.5 * skyFov * D2R); };   // frame half-height over tan(half the sky angle)
    setSky();
    cfg.targetDiam = diam;
    const aim = () => {
      // Dragging or scrolling on the display's own window used to move a second, separate camera, so the hologram and the
      // browser drifted apart. Those gestures are now handed to the one shared orbit, and the library's camera stays put.
      if (cfg.trackballX || cfg.trackballY) {
        sph.setFromVector3(vcam.position);
        sph.theta += cfg.trackballX; sph.phi = Math.min(Math.PI - 0.05, Math.max(0.05, sph.phi - cfg.trackballY));
        vcam.position.setFromSpherical(sph); vcam.lookAt(0, 0, 0);
        cfg.trackballX = 0; cfg.trackballY = 0;
      }
      if (Math.abs(cfg.targetDiam - diam) > 1e-6) {
        const d = Math.min(controls.maxDistance, Math.max(controls.minDistance, vcam.position.length() * cfg.targetDiam / diam));
        vcam.position.setLength(d); cfg.targetDiam = diam;
      }
      const tx = cfg.trackballX, ty = cfg.trackballY, key = focus + '|' + tx + '|' + ty;
      if (key === fKey) return; fKey = key;
      cfg.targetX = focus * Math.cos(ty) * Math.sin(tx); cfg.targetY = focus * Math.sin(ty); cfg.targetZ = focus * Math.cos(ty) * Math.cos(tx);
    };
    aim(); holoAim = aim;
    cfg.targetDiam = diam;                // frame height at the focal plane; the globe is 2 units across
    cfg.fovy = num('fov', 14) * D2R;
    cfg.depthiness = num('depth', 0.7);                // gentle depth keeps the whole globe inside the display's sharp range
    renderer.toneMappingExposure = num('exp', 0.85);
    // live tuning panel: every slider applies straight away, and the link below it reproduces the current look
    const tune = [
      ['focus', 'Focus plane', -1, 1.5, 0.01, focus, v => { focus = v; aim(); }, 'Where the sharpest slice sits. 0 is the globe centre, 1 its front face.'],
      ['depth', 'Depth', 0.1, 2, 0.01, cfg.depthiness, v => cfg.depthiness = v, 'How strongly the scene is stretched front to back.'],
      ['diam', 'Frame size', 2, 8, 0.05, cfg.targetDiam, v => { diam = v; cfg.targetDiam = v; setSky(); }, 'Smaller makes the globe bigger.'],
      ['fov', 'Field of view', 5, 40, 0.5, cfg.fovy / D2R, v => cfg.fovy = v * D2R, 'Degrees. Wider gives more perspective.'],
      ['exp', 'Exposure', 0.3, 1.5, 0.01, renderer.toneMappingExposure, v => renderer.toneMappingExposure = v, 'Overall brightness.'],
      ['sat', 'Satellite brightness', 0, 1, 0.01, num('sat', satU.sdim.value), v => satU.sdim.value = v, '0 hides the satellites.'],
      ['pull', 'Satellite pull-in', 0, 12, 0.1, num('pull', satU.pull.value), v => satU.pull.value = v, 'Higher keeps high orbits closer to the globe. 0 is true scale.'],
      ['sky', 'Sky field of view', 15, 120, 1, num('sky', 45), v => { skyFov = v; setSky(); }, 'Degrees of sky across the height of the frame. The normal browser view shows about 32. Wider packs in more stars but distorts the edges.'],
      ['stars', 'Star backdrop depth', 1.1, 6, 0.05, num('stars', 1.5), v => starU.plane.value = v, 'The stars are a flat backdrop. This is how far behind the globe centre it sits.']
    ];
    const panel = document.createElement('div'); panel.id = 'tune';
    const head = document.createElement('div'); head.className = 'th'; head.textContent = 'Hologram tuning'; head.title = 'Click to fold away'; panel.appendChild(head);
    head.addEventListener('click', () => document.body.classList.toggle('tuning'));
    document.body.classList.add('tuning');
    const link = document.createElement('input'); link.readOnly = true; link.className = 'tl';
    const vals = {}, defs = {};
    const refresh = () => { link.value = location.origin + location.pathname + '?holo&' + tune.map(t => t[0] + '=' + vals[t[0]]).join('&'); };
    const rows = tune.map(([k, label, min, max, step, v0, apply, tip]) => {
      const row = document.createElement('label'); row.title = tip;
      const name = document.createElement('span'); name.textContent = label;
      const out = document.createElement('b');
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step;
      const set = v => { v = Math.round(v / step) * step; vals[k] = +v.toFixed(2); r.value = v; out.textContent = vals[k]; apply(v); refresh(); };
      r.addEventListener('input', () => set(+r.value));
      row.append(name, r, out); panel.appendChild(row);
      defs[k] = v0; set(v0);
      return set;
    });
    const foot = document.createElement('div'); foot.className = 'tf';
    const reset = document.createElement('button'); reset.textContent = 'Reset';
    reset.addEventListener('click', () => tune.forEach((t, i) => rows[i](defs[t[0]])));
    const copy = document.createElement('button'); copy.textContent = 'Copy link';
    copy.addEventListener('click', () => { link.select(); navigator.clipboard?.writeText(link.value).then(() => { copy.textContent = 'Copied'; setTimeout(() => copy.textContent = 'Copy link', 1200); }).catch(() => {}); });
    foot.append(reset, copy); panel.append(link, foot);
    document.body.appendChild(panel);
    // view count and quilt size are left to the library, which picks them from the connected display's serial
    new lg.LookingGlassWebXRPolyfill();
    window.lookingGlassConfig = cfg;                  // for tuning from the console
    renderer.xr.enabled = true;
    const b = document.createElement('button'); b.id = 'holoBtn'; b.textContent = 'Show on Looking Glass';
    const start = async () => {
      try {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
        await renderer.xr.setSession(session);
        b.textContent = 'Stop hologram';
        // if the browser didn't open the display window fullscreen by itself, one click on it does (the library wants a double click)
        setTimeout(() => { const c = cfg.lkgCanvas; if (c && !c._one) { c._one = true; c.addEventListener('click', () => { if (!c.ownerDocument.fullscreenElement) c.requestFullscreen().catch(() => {}); }); } }, 300);
        if (!mirror && !q.has('nomirror')) {
          mirror = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
          mirror.setPixelRatio(DPR); mirror.toneMapping = renderer.toneMapping;
          mirror.domElement.id = 'mirror'; renderer.domElement.after(mirror.domElement);
          mirrorCam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 6000);
          mirrorCam.position.set(0, 0, HOLO_DIST); mirrorCam.lookAt(0, 0, 0); mirrorCam.updateMatrixWorld(true);
        }
        if (mirror) { mirror.setSize(innerWidth, innerHeight); mirror.domElement.style.display = 'block'; }
        session.addEventListener('end', () => {
          b.textContent = 'Show on Looking Glass';
          if (mirror) mirror.domElement.style.display = 'none';
          // The library leaves the main canvas at the display's portrait size, and it and three.js both restore their own
          // state after this event, so the flat picture is put back now and again once they have finished.
          const flat = () => {
            if (renderer.xr.isPresenting) return;
            renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
            camera.position.set(0, 0, HOLO_DIST); camera.lookAt(0, 0, 0); camera.fov = 32; camera.zoom = 1; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
          };
          flat(); requestAnimationFrame(flat); setTimeout(flat, 150); setTimeout(flat, 600);
        });
      } catch (err) { console.error('Could not start the hologram', err); b.textContent = 'Looking Glass not found. Is Bridge running?'; }
    };
    b.addEventListener('click', () => { const s = renderer.xr.getSession(); if (s) s.end(); else start(); });
    document.body.appendChild(b);
    if (q.has('auto')) start();
  }).catch(err => { console.error('Looking Glass library failed to load', err); });
}

// ---------------------------------------------------------------- display mode framing + console link
function frameDisplay() {
  if (!DISPLAY) return;
  const aspect = innerWidth / innerHeight, fill = qnum('fill', 0.72);          // share of the short side the globe covers at the home distance
  const globeTan = Math.tan(Math.asin(1 / HOLO_DIST)), halfV = Math.tan(16 * D2R);
  camera.zoom = qnum('zoom', Math.min(aspect, 1) * halfV * fill / globeTan);
  if (LIGHT) { const f = $('floor'); f.style.top = (qnum('floor', 0.9) * 100) + '%'; if (QS.get('shadow') === '0') f.style.display = 'none'; }   // soft shadow on the box floor
  const y = qnum('y', 0);                                                       // move the globe up (+) or down (-), as a share of the height
  if (y) camera.setViewOffset(innerWidth, innerHeight, 0, y * innerHeight, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
if (DISPLAY) addEventListener('dblclick', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); });
const link = 'BroadcastChannel' in self ? new BroadcastChannel('earth-live') : null;
let linkAt = -1e9, peerAt = -1e9;
if (link && DISPLAY) { const hi = () => link.postMessage({ hi: 1 }); hi(); setInterval(hi, 2000); }   // tells the console page a display is listening
if (link && !DISPLAY) link.onmessage = e => { if (e.data && e.data.hi) peerAt = performance.now(); };
if (link && DISPLAY) link.onmessage = e => {
  const m = e.data; if (!m || !m.p) return;
  linkAt = performance.now();
  vcam.position.fromArray(m.p); vcam.lookAt(0, 0, 0);
  sim = m.sim; speed = m.speed;
  for (const [k, , , fn] of LAYERS) if (k in m.layers && layerOn[k] !== m.layers[k]) { layerOn[k] = m.layers[k]; if (k !== 'stars' || QS.has('stars')) fn(m.layers[k]); }
  for (const c of m.lit) if (!lit.some(x => x.n === c.n)) { lit.push(c); addCity(c, false); }
};
function sendLink() {
  if (!link || DISPLAY || performance.now() - peerAt > 6000) return;   // nothing is sent unless a display window has said hello lately
  const layers = {}; for (const [k] of LAYERS) layers[k] = layerOn[k] !== false;
  link.postMessage({ p: vcam.position.toArray(), sim, speed, layers, lit });
}

// ---------------------------------------------------------------- resize
addEventListener('resize', () => { if (mirror) { mirror.setSize(innerWidth, innerHeight); mirrorCam.aspect = innerWidth / innerHeight; mirrorCam.updateProjectionMatrix(); } camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frameDisplay(); if (!renderer.xr.isPresenting) { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); } });

// ---------------------------------------------------------------- boot
function placeScene() {
  A = astro(sim);
  spin.rotation.y = A.gmst;
  spin.updateMatrixWorld(true);
  const s = radec(A.sRa, A.sDec); U.sun.value.copy(s).applyQuaternion(root.quaternion);   // shaders light in world space
  sunSprite.position.copy(s).multiplyScalar(HOLO ? 2.0 : 700);
  moon.position.copy(radec(A.mRa, A.mDec, HOLO ? 1.75 : A.mDist / RE));
  sunSprite.userData.dir = s.clone(); moon.userData.dir = moon.position.clone();
  moonLight.position.copy(moon.position).add(s.clone().multiplyScalar(10)); moonLight.target = moon;
}
const sunL = addLabel('sun', () => sunSprite.getWorldPosition(new THREE.Vector3()), () => `<b>Sun</b><em>${(A.sAU * 149.598).toFixed(1)} million km</em>`);
const moonTag = addLabel('moon', () => moon.getWorldPosition(new THREE.Vector3()), () => `<b>Moon</b><em>${Math.round(A.illum * 100)}% lit · ${Math.round(A.mDist / 1000)},000 km</em>`);
addLabel('iss', () => issPos(), () => `<b>ISS</b>`);
addLabel('q', () => { const st = quakes.filter(q => q.t <= sim && sim - q.t < 864e5).sort((a, b) => b.mag - a.mag)[0]; return st ? worldOf(st.v) : null; },
  () => { const st = quakes.filter(q => q.t <= sim && sim - q.t < 864e5).sort((a, b) => b.mag - a.mag)[0]; return st ? `<b>M${st.mag.toFixed(1)}</b><em>${esc(st.place.replace(/^.* of /, ''))}</em>` : ''; }, true);

const _bp = new THREE.Vector3(), _vs = new THREE.Vector3(), _vq = new THREE.Quaternion(), _vqi = new THREE.Quaternion();
placeScene();
frameDisplay();
{ // opening shot: two thirds on the night side, the lit crescent toward the sun
  const s = U.sun.value.clone(), side = new THREE.Vector3(0, 1, 0).cross(s).normalize();
  const ang = location.hash === '#sunside' ? 25 : DISPLAY ? 40 : 118;   // displays open on the sunlit side
  const dir = s.clone().multiplyScalar(Math.cos(ang * D2R)).add(side.multiplyScalar(Math.sin(ang * D2R))).normalize();
  dir.y += 0.28; vcam.position.copy(dir.normalize().multiplyScalar(4.6)); vcam.lookAt(0, 0, 0);
  if (location.hash === '#aurora') { vcam.position.copy(llv(55, 60).applyMatrix4(spin.matrixWorld).multiplyScalar(3.4)); vcam.lookAt(0, 0, 0); }
}

let live = null;
// Puts a live.json on the globe and in the panels. Called once at start and again whenever the local data server has newer data.
function applyLive(L) {
  const first = !live, was = live || {};
  live = L;
  const swap = (key, olds, build) => {            // rebuild one layer only when its data changed, keeping whether it was shown
    if (!first && JSON.stringify(was[key]) === JSON.stringify(L[key])) return;
    const vis = olds().map(o => o ? o.visible : true);
    olds().forEach(o => { if (o) { o.parent?.remove(o); o.geometry?.dispose(); o.material?.uniforms?.g?.value?.dispose?.(); o.material?.dispose(); } });   // .g is the layer's own data texture
    build();
    olds().forEach((o, i) => { if (o) o.visible = vis[i]; });
  };
  auroraKp = L.kp[L.kp.length - 1][1];
  swap('quakes', () => [quakePts], () => buildQuakes(L.quakes));
  swap('aurora', () => [aurora, curtains], () => buildAurora(L.aurora));
  swap('events', () => [evPts], () => buildEvents(L.events));
  $('wind').textContent = `${L.wind.proton_speed} km/s`;
  const kp = L.kp[L.kp.length - 1]; $('kp').textContent = `${kp[1].toFixed(1)} ${kp[1] >= 5 ? '(storm)' : kp[1] >= 4 ? '(active)' : '(quiet)'}`;
  $('aurT').textContent = 'for ' + new Date(L.aurora.fc).toISOString().slice(11, 16) + ' UTC';
  lastQKey = '';   // redraw the earthquake list
  stampLive();
}
let badKey = '', tleAt = 0;
function stampLive() {
  if (!live) return;
  const snap = new Date(live.fetched), hm = d => d.toISOString().slice(11, 16);
  const f0 = live.server && live.server.feeds || {};
  if (live.server && !(live.server.direct && !Object.values(f0).some(x => x.at))) {
    const f = live.server.feeds || {}, bad = Object.keys(f).filter(k => f[k].ok === false);
    const why = k => f[k].http ? 'HTTP ' + f[k].http : (f[k].kind || 'error');
    const stale = Date.now() - snap > 6 * 3600e3;   // say plainly when the newest data is hours old (server offline or asleep)
    $('snap').textContent = `${stale ? 'Data' : 'Live data'} ${live.server.direct ? 'fetched by this page' : 'from the local server'}, last update ${stale ? snap.toISOString().slice(0, 10) + ' ' : ''}${hm(snap)} UTC` + (bad.length ? ` (not reachable: ${bad.map(k => `${k} [${why(k)}]`).join(', ')})` : '');
    $('snap').title = bad.map(k => `${k}: ${f[k].error} · tried ${f[k].tried}, ${f[k].fails} in a row · showing data from ${f[k].at || 'the shipped snapshot'}`).join('\n');
    const key = bad.map(k => k + f[k].tried).join();
    if (key !== badKey) { badKey = key; bad.forEach(k => console.warn(`[earth-live] feed "${k}" not reachable: ${f[k].error} (tried ${f[k].tried}, ${f[k].fails} in a row). Details: ${live.server.direct ? 'window.earthFeeds in this console' : '/api/status'}`)); }
    const q = live.quakesFetched ? new Date(live.quakesFetched) : snap;
    $('qSrc').textContent = `USGS, magnitude 2.5 and up · updated ${ago(Date.now() - q)}`;
  } else {
    const blocked = live.server && Object.values(f0).some(x => x.ok === false);
    $('snap').textContent = `Data snapshot ${snap.toISOString().slice(0, 16).replace('T', ' ')} UTC` + (blocked ? ' (live sources not reachable from this page)' : '');
    $('qSrc').textContent = `USGS, magnitude 2.5 and up · snapshot ${ago(Date.now() - snap)}`;
  }
}
let down = false;
async function pollLive() {
  try {
    const r = await fetch('data/live.json', { cache: 'no-store' }); if (!r.ok) return;
    const L = await r.json();
    if (L.fetched !== live.fetched) applyLive(L); else { live.server = L.server; stampLive(); }
    if (down) { down = false; console.info('[earth-live] data server is back'); }
  } catch (err) {   // server stopped or asleep: keep what we have, say so once
    if (!down) { down = true; console.warn('[earth-live] data server not answering, keeping the last data:', err.message); $('snap').textContent = 'Data server not answering, showing the last data received'; }
  }
}
// ---------------------------------------------------------------- live data fetched by the page itself
// Without the local data server (any static host, or a plain file server) the page fetches the public feeds
// directly; every one of them allows requests from a web page. The last good copy of each feed is kept in the
// browser's own storage (Cache Storage), so a reload or a source being down still shows the newest data seen.
// window.earthFeeds shows the state of every feed.
const r3 = x => Math.round(x * 1000) / 1000;
const DIRECT = {
  quakes: { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', every: 60,
    conv: d => ({ quakes: d.features.filter(f => f.properties.mag != null).map(f => { const p = f.properties, [lon, lat, dep] = f.geometry.coordinates;
      return [r3(lon), r3(lat), Math.round((dep || 0) * 10) / 10, Math.round(p.mag * 10) / 10, p.time, p.place || '', p.alert || '', p.tsunami || 0, f.id, (p.types || '').includes(',shakemap,') ? 1 : 0]; }).sort((a, b) => b[4] - a[4]),
      quakesFetched: d.metadata && d.metadata.generated }) },
  aurora: { url: 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', every: 300,
    conv: d => { const grid = new Array(360 * 181).fill(0);
      for (const [lon, lat, v] of d.coordinates) if (lon >= 0 && lon < 360 && lat >= -90 && lat <= 90) grid[(lat + 90) * 360 + lon] = v;
      return { aurora: { obs: d['Observation Time'], fc: d['Forecast Time'], grid } }; } },
  kp: { url: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', every: 600,
    conv: d => { let rows;
      if (Array.isArray(d[0])) { const ti = d[0].indexOf('time_tag'), ki = d[0].indexOf('Kp'); rows = d.slice(1).map(r => [r[ti], +r[ki]]); }
      else rows = d.map(k => [k.time_tag, +k.Kp]);
      if (!rows.length || rows.some(r => !isFinite(r[1]))) throw new Error('no Kp values');
      return { kp: rows.slice(-16) }; } },
  wind: { url: 'https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json', every: 120,
    conv: d => { const w = Array.isArray(d) ? d[0] : d, v = +(w.proton_speed ?? w.WindSpeed); if (!isFinite(v)) throw new Error('no wind speed');
      return { wind: { proton_speed: Math.round(v), time_tag: w.time_tag || w.TimeStamp || '' } }; } },
  gdacs: { url: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP', every: 900,
    conv: d => ({ events: d.features.filter(f => f.geometry.type === 'Point' && f.properties.eventtype !== 'EQ').map(f => { const p = f.properties, [lon, lat] = f.geometry.coordinates;
      return [p.eventtype, p.name || '', p.alertlevel || '', r3(lon), r3(lat), p.fromdate || '', p.todate || '']; }) }) },
  // CelesTrak asks for no more than one fetch of a group every two hours; new orbits are used from the next reload
  tle: { url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle', every: 4 * 3600, text: true,
    conv: t => { const l = t.split(/\r?\n/); let n = 0; for (let i = 1; i < l.length - 1; i++) if (l[i].startsWith('1 ') && l[i + 1].startsWith('2 ')) n++;
      if (n < 1000) throw new Error(`only ${n} satellites in the reply`); return { tleText: t }; } },
};
const feedState = {}; window.earthFeeds = feedState;
const feedStore = { c: null,
  async open() { try { this.c = this.c || await caches.open('earth-live-feeds-v1'); } catch (e) { this.c = null; } return this.c; },
  async get(n) { const c = await this.open(); if (!c) return null; const r = await c.match('/__feed/' + n); if (!r) return null;
    return { at: +r.headers.get('x-at'), body: DIRECT[n].text ? await r.text() : await r.json() }; },
  async put(n, raw, at) { const c = await this.open(); if (c) await c.put('/__feed/' + n, new Response(raw, { headers: { 'x-at': String(at) } })); } };
function directMerge(part) {   // fold one converted feed into what is shown
  const feeds = {}; for (const n in feedState) { const f = feedState[n]; feeds[n] = { at: f.at, ok: f.ok, kind: f.kind, http: f.http, error: f.error, tried: f.tried, fails: f.fails }; }
  const times = Object.values(feedState).map(f => f.at).filter(Boolean).sort();
  const L = { ...live, ...(part || {}), server: { direct: true, feeds } };
  delete L.tleText;
  if (times.length) L.fetched = times[times.length - 1];
  if (part && Object.keys(part).some(k => k !== 'tleText')) applyLive(L); else { live = L; stampLive(); }
}
async function directFetch(n) {
  const F = DIRECT[n], st = feedState[n], t0 = performance.now();
  let http = null, stage = 'connect', raw = '';
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 60000);
    const r = await fetch(F.url, { signal: ctl.signal }); http = r.status;
    if (!r.ok) { clearTimeout(to); throw Object.assign(new Error(`HTTP ${r.status} ${r.statusText}`), { kind: 'http' }); }
    stage = 'read'; raw = await r.text(); clearTimeout(to);
    stage = 'parse'; const part = F.conv(F.text ? raw : JSON.parse(raw));
    Object.assign(st, { ok: true, at: new Date().toISOString(), http, error: null, kind: null, fails: 0, ms: Math.round(performance.now() - t0) });
    feedStore.put(n, raw, Date.now()).catch(() => {});
    directMerge(part);
  } catch (err) {
    // a browser hides why a cross-site request failed (no network, DNS, blocked by the page's rules), so those all read "network"
    const kind = err.kind || (err.name === 'AbortError' ? 'timeout' : stage === 'parse' ? 'content' : 'network');
    const error = kind === 'content' ? `unexpected content (${err.message}); starts: ${raw.slice(0, 80)}` : kind === 'timeout' ? `timed out during ${stage}` : err.message;
    Object.assign(st, { ok: false, kind, http, error, tried: new Date().toISOString(), fails: (st.fails || 0) + 1, ms: Math.round(performance.now() - t0) });
    directMerge(null);
  }
  st.due = Date.now() + (st.ok ? F.every : Math.min(F.every, 300)) * 1000;   // retry a failed feed sooner
}
async function startDirect() {
  if (!live.clouds_time) live.clouds_time = live.fetched;   // the cloud photo keeps its own time once "fetched" starts moving
  for (const n in DIRECT) feedState[n] = { ok: null, at: null, error: null, every_s: DIRECT[n].every, url: DIRECT[n].url, due: 0 };
  const shipped = Date.parse(live.fetched);
  for (const n in DIRECT) {   // start from what this browser saved last time, if it is newer than the shipped snapshot
    if (n === 'tle') continue;   // handled at boot, before the satellites are built
    try { const c = await feedStore.get(n); if (c && c.at > shipped) { feedState[n].at = new Date(c.at).toISOString(); feedState[n].ok = true; feedState[n].due = c.at + DIRECT[n].every * 1000; directMerge(DIRECT[n].conv(c.body)); } } catch (e) {}
  }
  if (tleAt) Object.assign(feedState.tle, { at: new Date(tleAt).toISOString(), ok: true, due: tleAt + DIRECT.tle.every * 1000 });
  const tick = () => { for (const n in DIRECT) { const st = feedState[n]; if (!st.busy && Date.now() >= st.due) { st.busy = true; directFetch(n).finally(() => { st.busy = false; }); } } };
  tick(); setInterval(tick, 5000);
}
const optional = what => err => { console.warn(`[earth-live] ${what} did not load (${err.message}); carrying on without`); return null; };
(async () => {
  try {
    let [L, stars, lines, tle] = await Promise.all([getFile('data/live.json', 'json'), getFile('data/stars.json', 'json').catch(optional('stars')), getFile('data/constellations.json', 'json').catch(optional('constellation lines')), getFile('data/active.txt', 'text'), texReady]);
    if (stars) buildStars(stars, lines || []);
    applyLive(L);
    if (!L.server) {   // no data server: use the orbits this browser saved last time, if any
      try { const c = await feedStore.get('tle'); if (c && c.at > Date.parse(L.fetched)) { tle = c.body; tleAt = c.at; } } catch (e) {}
    }
    worker.postMessage({ tle });
    if (L.server) setInterval(pollLive, 60000);   // the local data server keeps live.json fresh
    else await startDirect();   // no data server: the page fetches the feeds itself
    // when the cloud picture and winds were built (the publish workflow rebuilds them every few hours); optional
    try { const r = await fetch('data/weather.json', { cache: 'no-store' }); if (r.ok) weather = await r.json(); } catch (e) {}
    if (weather.wind_gfs || L.wind_gfs) {
      new THREE.TextureLoader().load('tex/wind.png', t => { t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; U.wind.value = t; U.hasWind.value = 1; });
      wxKey = '';
    }
    lit.forEach(c => addCity(c, false));
    $('load').classList.add('done');
  } catch (err) {
    prog.failed = true; $('lt').textContent = 'Something did not load: ' + err.message + '. Reload to try again.';
  }
})();

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock(); let frame = 0, idleT = 0, hudAt = 0;
// ?perf: an overlay with frame rate, script time, graphics card time and draw counts (see perf.js)
let perf = null;
if (QS.has('perf')) import('./perf.js').then(m => { perf = m.startPerf(renderer); }).catch(err => console.warn('[earth-live] perf overlay did not load: ' + err.message));
// Which version is running: the publish workflow writes version.json; a plain copy of the files has none and shows nothing.
// A page left open (a kiosk, a wall screen) checks every 10 minutes and says when a newer version has been published.
(async () => {
  const get = async () => { const r = await fetch('version.json', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  try {
    const v = await get(), el = $('ver'); if (!v.sha) return;
    const a = document.createElement('a'); a.href = `https://github.com/scyto/earth-live/commit/${encodeURIComponent(v.sha)}`; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = v.sha.slice(0, 7); a.title = v.date ? 'Published ' + v.date : '';
    el.append(' · Version ', a);
    setInterval(async () => { try { const n = await get(); if (n.sha && n.sha !== v.sha && !el.dataset.newer) { el.dataset.newer = 1; el.append(' (a newer version is published: reload to get it)'); } } catch (e) {} }, 600000);
  } catch (e) {}
})();
renderer.setAnimationLoop(() => {
  if (perf) perf.begin();
  const dt = Math.min(clock.getDelta(), 0.1), now = performance.now();
  if (milky && mwU.gain.value < MW_GAIN) mwU.gain.value = Math.min(MW_GAIN, mwU.gain.value + dt*0.5);   // fades in once its picture has arrived
  const linked = DISPLAY && now - linkAt < 3000;   // a console page is driving this display
  sim += dt * 1000 * speed;
  if (!linked && speed > 1 && sim >= Date.now()) setSpeed(1);   // the replay caught up with the present: back to live
  if (!linked && (speed === 1 || sim > Date.now())) sim = Date.now();   // live is always the real clock, even if frames are slow
  U.time.value += dt;
  if (live) {
    U.wT.value = (sim - Date.parse(weather.clouds_time || live.clouds_time || live.fetched)) / 36e5;
    const mv = Math.max(-WMAX, Math.min(WMAX, U.wT.value)), key = mv.toFixed(1) + (Math.abs(U.wT.value) > WMAX);
    if (key !== wxKey && (weather.wind_gfs || live.wind_gfs)) {   // say how far the clouds have been moved, and when the photo is too old to move honestly
      wxKey = key;
      const cd = weather.clouds_days, days = cd && cd.length ? ` The photos were taken on the ${cd.length > 1 ? cd[0].slice(5) + ' to ' : ''}${cd[cd.length - 1].slice(5)} (UTC) satellite passes.` : '';
      const hrs = Math.abs(mv) < 0.05 ? 'not moved yet' : `moved ${Math.abs(mv).toFixed(1)} h ${mv > 0 ? 'forward' : 'back'}`;
      const old = Math.abs(U.wT.value) > WMAX ? ` The photos are ${Math.round(Math.abs(U.wT.value))} h from the shown time, so motion stops at ${WMAX} h.` : '';
      $('wxFlag').textContent = `Simulated weather: the clouds are real satellite photos, ${hrs} along real NOAA GFS winds (${weather.wind_gfs || live.wind_gfs}).${days}${old}`;
    }
  }
  if (HOLO) {
    if (holoAim) holoAim();
    root.quaternion.copy(vcam.quaternion).invert();
    root.scale.setScalar(HOLO_DIST / vcam.position.length());
    root.updateMatrixWorld(true);
    satU.rs.value = root.scale.x;
    // Sun and Moon share the stars' flat backdrop: far enough away to count as infinity next to the globe
    const back = (obj, dir, size) => {
      if (!dir) return;
      const d = _bp.copy(dir).normalize().applyQuaternion(root.quaternion).applyQuaternion(_vqi);
      obj.visible = d.z < -0.08 && !(obj === sunSprite && LIGHT);
      if (!obj.visible) return;
      const k = starU.plane.value;
      const sk = starU.skyK.value; obj.position.set(d.x * sk / -d.z, d.y * sk / -d.z, -k).applyQuaternion(_vq); root.worldToLocal(obj.position);
      obj.scale.setScalar(size / root.scale.x);
    };
    const vc = renderer.xr.isPresenting ? (renderer.xr.getCamera().cameras[0] || camera) : camera;   // the viewer's orientation, including the display's own drag-to-orbit
    vc.matrixWorld.decompose(_bp, _vq, _vs); _vqi.copy(_vq).invert();
    back(sunSprite, sunSprite.userData.dir, 0.55); back(moon, moon.userData.dir, 0.3); moonTag.on = moon.visible;
  }
  placeScene();
  requestSats();
  updateDetail(now);
  // quake ages + seismic waves
  if (quakePts) {
    const ag = quakePts.geometry.attributes.age;
    quakes.forEach((q, i) => { const a = (sim - q.t) / 1000; ag.array[i] = a < 0 || a > 7 * 86400 ? -1 : a; });
    ag.needsUpdate = true;
    // Waves are drawn only while the quake was being felt. In a replay they are slowed so each one stays on screen for a few seconds.
    const minLife = speed > 1 ? 4 * speed : 0;
    const act = [];
    for (const q of quakes) {
      const age = (sim - q.t) / 1000; if (age < 0 || age > 864e2) continue;
      const reach = q.reachSM || Math.min(180, Math.max(2, Math.pow(10, 0.5 * q.mag - 0.2) / 111));   // degrees: the ShakeMap's extent, or an estimate from magnitude
      const life = Math.max(reach / 0.034, minLife);
      if (age < 6 * 3600) wantShake(q);
      if (q.shake) q.shake.material.opacity = 0.85 * (1 - THREE.MathUtils.smoothstep(age, life * 1.5 + 300, life * 2 + 600));
      if (age > life * 1.1 + 30 || act.length >= MAXW) continue;
      act.push([q, age, reach, reach / life]);
    }
    for (let i = 0; i < MAXW; i++) {
      const a = act[i];
      if (a) { const v = _qv.copy(a[0].v).normalize(); quakeU.qp.value[i].set(v.x, v.y, v.z, a[0].mag); quakeU.qa.value[i] = a[1]; quakeU.qr.value[i].set(a[2], a[3]); } else quakeU.qa.value[i] = -1;
    }
  }
  if (tourOn && !flight) {
    if (follow) { const p = follow.dir(); if (p) vcam.position.lerp(toInertial(p).normalize().multiplyScalar(follow.dist || 1.9), 0.04); vcam.lookAt(0, 0, 0); }
    if (now > tourUntil) nextStop();
  }
  stepFlight(now);
  // one calm turn every ~6 minutes when idle, at any refresh rate; not while zoomed in on a place, where it would carry the place out of view
  controls.autoRotate = !reduce && !tourOn && now - lastTouch > 20000 && vcam.position.length() > 2.6; controls.autoRotateSpeed = 0.17;
  if (!flight && !(tourOn && follow) && !linked) controls.update(dt);
  sendLink();
  frame++; if (now - hudAt >= 150) { hudAt = now; hud(); }   // panels a few times a second, whatever the screen's refresh rate
  drawLabels(); for (const t of tickers) t();
  updateProbe(now);
  if (renderer.xr.isPresenting || LIGHT) renderer.render(scene, camera); else composer.render();
  if (mirror && renderer.xr.isPresenting) {   // the browser's own picture: true satellite heights and full brightness, same sky backdrop
    const sq = satU.squash.value, sd = satU.sdim.value;
    satU.squash.value = 0; satU.sdim.value = 1; satU.px.value = DPR;
    // same eye point as the hologram's centre view (same field of view and distance), enlarged so the globe fills the window
    const lc = window.lookingGlassConfig, fd = 0.5 * lc.targetDiam / Math.tan(0.5 * lc.fovy);
    if (mirror.domElement.width !== Math.floor(innerWidth * DPR) || mirror.domElement.height !== Math.floor(innerHeight * DPR)) mirror.setSize(innerWidth, innerHeight);
    mirrorCam.aspect = innerWidth / innerHeight; mirrorCam.fov = lc.fovy / D2R; mirrorCam.zoom = 1.7; mirrorCam.far = fd + 50; mirrorCam.near = Math.max(0.05, fd - 20);
    mirrorCam.position.set(0, 0, fd); mirrorCam.lookAt(0, 0, 0); mirrorCam.updateProjectionMatrix(); mirrorCam.updateMatrixWorld(true);
    mirror.toneMappingExposure = 1; mirror.render(scene, mirrorCam);
    satU.squash.value = sq; satU.sdim.value = sd;
  }   // post-processing can't run inside an XR session
  if (perf) perf.end();
});
