// The globe: day and night surface, clouds moved by real winds, atmosphere, and the earthquake ground ripple.
import * as THREE from 'three';
import { U } from '../core/stage.js';
import { mgr, tex, lateTex } from '../core/loading.js';

export const T = { day: tex('earth_day_4096.jpg', 1), night: tex('earth_lights_2048.jpg', 1), nrm: tex('earth_normal_2048.jpg'), spec: tex('earth_specular_2048.jpg'), cloud: lateTex('clouds_live.jpg') };
// The loading screen waits for the four small surface maps only. The cloud photo is the largest file and fades in when it arrives.
export const texReady = new Promise(r => { mgr.onLoad = r; });
// Simulated cloud motion: a flow map built from the average wind belts (easterly trades,
// mid-latitude westerlies, polar easterlies) plus slow eddies, applied to the real cloud photo.
// Hours: the furthest the clouds are moved from where the photo shows them. The photos are 12 to 30 hours old when shown, so
// this has to cover that age for the clouds to keep moving through the whole 24-hour replay, right up to now.
export const WMAX = 36;
const EDGE = [60, 68];   // latitudes between which the hourly pictures give way to the daily photo, as in tools/build_cloud_frames.py
export const CLOUD_GLSL = `
  const float WMAX = ${WMAX}.;
  uniform float wT, wOn, hasWind, mapped; uniform sampler2D wind, cloudFrom;
  uniform float frOn; uniform sampler2D frA, frB; uniform vec3 frT;   // hourly pictures: hours since frA, hours until frB, share of frB
  uniform float fine; uniform sampler2D fineTex;                       // simulated detail up close (cloudfine.js), 0 = none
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
  // Where the cloud now over uv was "hours" ago: traced back along the wind.
  vec2 cloudOrigin(vec2 uv, float hours){
    // It goes in steps of two hours with a shorter last one, so it stays smooth as the clock runs. One wind field for the whole
    // way would pull the clouds into streaks, so tools/build_weather.py smooths it first. The page says the motion is simulated.
    float left = min(abs(hours), WMAX), dir = hours < 0. ? -1. : 1.;
    vec2 p = uv;
    for (int i = 0; i < ${Math.ceil(WMAX / 2)}; i++) {
      if (left <= 0.) break;
      p -= flowAt(p)*dir*min(left, 2.); p.y = clamp(p.y, 0.002, 0.998); left -= 2.;
    }
    return p;
  }
  float frHours(float h){ return abs(h) < 1. ? 1. : h; }   // between two pictures an hour apart: the wind of that hour, whatever the minute
  // A cloud picture at uv. Up close, noise that belongs to the picture (so it travels with the cloud) frays the edges of the
  // cloud and mottles its top; where there is no cloud there is nothing to shape, and clear sky stays clear.
  float fineAt(sampler2D t, vec2 uv){
    if (fine <= 0.) return texture2D(t, uv).r;
    // two sizes that do not line up, so the repeat does not show; roughly round at 40 degrees, a little wide at the equator
    vec3 n = (texture2D(fineTex, uv*vec2(60., 40.)).rgb*0.6 + texture2D(fineTex, uv*vec2(19., 13.) + 0.37).gbr*0.6 - 0.6)*fine;
    float c = texture2D(t, uv + n.xy*vec2(0.0005, 0.001)).r;
    return max(c + n.z*0.55*smoothstep(0.03, 0.25, c)*(1. - 0.5*smoothstep(0.5, 1., c)), 0.);
  }
  // One sample keeps the clouds as sharp as the photo (the old method blended two shifted copies, which blurred them).
  float cloudAt(sampler2D t, vec2 uv){
    // Two journeys: since the daily photo was taken, and per hour since the last hourly picture. mapped: they have been worked
    // out already (see cloudflow.js). The cloud maps repeat in longitude, so there is no seam at the date line.
    vec4 go = vec4(0.);
    if (wOn > 0.5) go = mapped > 0.5 ? texture2D(cloudFrom, uv) : vec4(cloudOrigin(uv, wT) - uv, frOn > 0.5 ? (cloudOrigin(uv, frHours(frT.x)) - uv)/frHours(frT.x) : vec2(0.));
    float c = fineAt(t, uv + go.xy);
    if (frOn < 0.5) return c;
    float hour = fineAt(frA, uv + go.zw*frT.x);
    if (frT.z > 0.) hour = mix(hour, fineAt(frB, uv - go.zw*frT.y), frT.z);   // live there is only the newest picture
    return mix(hour, c, smoothstep(${EDGE[0]}., ${EDGE[1]}., abs(uv.y - 0.5)*180.));   // the daily photo towards the poles, where these satellites do not see
  }
  float cloudK(float c){ c = smoothstep(0.06, 0.78, c); return c*(0.35 + 0.65*c)*1.25 > 1. ? 1. : c*(0.35 + 0.65*c)*1.25; }   // contrast curve: thin haze drops out, thick cloud goes solid`;
T.cloud.wrapS = THREE.RepeatWrapping;
// How far each place's cloud has come along the wind, worked out once per change of time (cloudflow.js), and whether to use it.
export const cloudFrom = { value: null }, cloudMapped = { value: 0 };
// Simulated fine detail up close: how much of it, and its noise picture (cloudfine.js). Only the cloud shell is given these; on the
// ground beneath (shadows, dimmed lights) the difference does not show, and leaving it out there halves the cost.
export const cloudFine = { fine: { value: 0 }, fineTex: { value: null } };
// The hourly cloud pictures on show (cloudframes.js sets them; without any, the daily photo covers the whole globe).
export const frameU = { frOn: { value: 0 }, frA: { value: null }, frB: { value: null }, frT: { value: new THREE.Vector3() } };
// recent earthquakes, shared by the wave rings and the surface ripple: xyz = epicentre direction, w = magnitude; qa = age in seconds (-1 = unused)
export const MAXW = 24;
// qr = (how far the waves are drawn in degrees, their drawn speed in degrees per second)
export const quakeU = { qp: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, qa: { value: new Float32Array(MAXW).fill(-1) }, qr: { value: Array.from({ length: MAXW }, () => new THREE.Vector2(2, 0.034)) } };
// Rings and ripples reach roughly as far as the quake could be felt, and last as long as the waves take to get there:
// about 200 km and a minute at M5, 600 km and 3 minutes at M6, 2,000 km and 9 minutes at M7, the whole globe near M9.
// Where USGS has published a ShakeMap for the quake, the reach is the real extent of that map instead of the estimate.
export const QUAKE_GLSL = `
  float quakeAng(vec3 n, vec3 q){ return degrees(2.*asin(min(1., length(n - q)*0.5))); }`;
export const earthMat = new THREE.ShaderMaterial({
  uniforms: { qp: quakeU.qp, qa: quakeU.qa, qr: quakeU.qr, sun: U.sun, cOn: U.cOn, wT: U.wT, wOn: U.wOn, hasWind: U.hasWind, wind: U.wind, day: { value: T.day }, night: { value: T.night }, nrm: { value: T.nrm }, spec: { value: T.spec }, cloud: { value: T.cloud }, mapped: cloudMapped, cloudFrom, ...frameU },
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
