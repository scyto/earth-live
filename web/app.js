import * as THREE from 'three';
import { FEEDS as DIRECT } from './feeds.js';

import { $, reduce, esc } from './core/dom.js';
import { D2R, R2D, RE, wrap, gcDist } from './core/math.js';
import { llv, radec } from './core/geo.js';
import { astro, phaseName } from './core/astro.js';
import { CLOCKS, CITIES } from './data/places.js';
import { renderer, DPR, scene, camera, HOLO, QS, qnum, DISPLAY, LIGHT, root, vcam, HOLO_DIST, controls, composer, bloom, spin, U, mirror, mirrorCam, holoAim, eyeCam, setMirror, setMirrorCam, setHoloAim } from './core/stage.js';
import { prog, showProg, getFile, mgr, tl, aniso, tex } from './core/loading.js';
import { layerOn } from './core/state.js';
import { sim, speed, A, setSim, setRate, setAstro, isLive } from './core/clock.js';
// The order of these imports is the order things are created in, and layers that share the globe's centre are drawn in that order.
import { T, texReady, WMAX, CLOUD_GLSL, MAXW, quakeU, QUAKE_GLSL, earthMat } from './layers/earth.js';
import { DET, updateDetail, earth, clouds } from './layers/surface.js';
import { glowTex, sunSprite, moonLight, moon, starU, buildStars, MW_GAIN, mwU, milky, setMwWant, constel } from './layers/sky.js';
import { satU, satPts, satNames, issIdx, issInfo, issRing, worker, requestSats } from './layers/satellites.js';
import { quakes, quakePts, waves, shakeGroup, _qv, wantShake, buildQuakes } from './layers/quakes.js';
import { aurora, curtains, events, evPts, setAuroraKp, buildAurora, EVN, buildEvents } from './layers/aurora.js';
import { labels, addLabel, tmp, drawLabels } from './ui/labels.js';

// ---------------------------------------------------------------- city lights ("here")
let wxKey = '', weather = {};   // which cloud photo and wind map are loaded, and what data/weather.json says about them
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

// ---------------------------------------------------------------- time
// Time only ever runs live or replays the past: the speed buttons set how fast the last 24 hours are replayed,
// and a replay that catches up with the present goes back to live. Nothing is shown ahead of now, because
// earthquakes, weather and events cannot be predicted.
let replaySpeed = 3600;
function setSpeed(s, b) {
  if (s === 1) setSim(Date.now());                                  // Live
  else if (s > 1) { replaySpeed = s; if (sim > Date.now() - 5000) setSim(Date.now() - 864e5); }   // a speed pressed while live starts the replay
  setRate(s); showSpeed();
}
function showSpeed() {
  const rep = !isLive();
  document.querySelectorAll('[data-s]').forEach(x => { const v = +x.dataset.s; x.setAttribute('aria-pressed', v === 1 ? !rep : v === 0 ? speed === 0 : rep && v === replaySpeed); });
  $('replay').setAttribute('aria-pressed', rep);
}
document.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => setSpeed(+b.dataset.s, b)));
$('replay').addEventListener('click', () => { setSim(Date.now() - 864e5); setSpeed(replaySpeed); });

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
  ['milky', 'Milky Way', '#b9a98f', v => { setMwWant(+v); if (milky) milky.visible = v; }],
  ['labels', 'Labels', '#e9eef5', v => $('labels').style.display = v ? '' : 'none']
];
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
    aim(); setHoloAim(aim);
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
          setMirror(new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
          mirror.setPixelRatio(DPR); mirror.toneMapping = renderer.toneMapping;
          mirror.domElement.id = 'mirror'; renderer.domElement.after(mirror.domElement);
          setMirrorCam(new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 6000));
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
  setSim(m.sim); setRate(m.speed);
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
  setAstro(astro(sim));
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
  setAuroraKp(L.kp[L.kp.length - 1][1]);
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
// ---------------------------------------------------------------- live data: one converter, several places to get a feed from
// Every feed is converted here and nowhere else. A feed's raw body comes from the first of these that has it:
//   1. the local data server (/feeds/<name>), when the page is served by it: it fetches on a timer and keeps the last good copy
//   2. the public source itself; every one of them allows requests from a web page
//   3. the copy this browser saved last time (Cache Storage), so a reload or a source being down still shows the newest data seen
//   4. the snapshot that ships with the page (data/live.json)
// window.earthFeeds shows the state of every feed.
const feedState = {}; window.earthFeeds = feedState;
const srv = { on: false, down: false, due: 0, feeds: {} };   // the local data server, when this page is served by one
const feedStore = { c: null,
  async open() { try { this.c = this.c || await caches.open('earth-live-feeds-v1'); } catch (e) { this.c = null; } return this.c; },
  async get(n) { const c = await this.open(); if (!c) return null; const r = await c.match('/__feed/' + n); if (!r) return null;
    return { at: +r.headers.get('x-at'), body: DIRECT[n].text ? await r.text() : await r.json() }; },
  async put(n, raw, at) { const c = await this.open(); if (c) await c.put('/__feed/' + n, new Response(raw, { headers: { 'x-at': String(at) } })); } };
function directMerge(part) {   // fold one converted feed into what is shown
  const feeds = {}; for (const n in feedState) { const f = feedState[n]; feeds[n] = { at: f.at, ok: f.ok, kind: f.kind, http: f.http, error: f.error, tried: f.tried, fails: f.fails }; }
  const times = Object.values(feedState).map(f => f.at).filter(Boolean).sort();
  const L = { ...live, ...(part || {}), server: { direct: !(srv.on && !srv.down), feeds } };
  delete L.tleText;
  if (times.length) L.fetched = times[times.length - 1];
  if (part && Object.keys(part).some(k => k !== 'tleText')) applyLive(L); else { live = L; stampLive(); }
}
// Fetch one feed and show it. via: the data server's status entry for this feed when its copy is being used, else the source is asked.
async function directFetch(n, via) {
  const F = DIRECT[n], st = feedState[n], t0 = performance.now();
  let http = null, stage = 'connect', raw = '';
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 60000);
    const r = await fetch(via ? 'feeds/' + n : F.url, { signal: ctl.signal, cache: via ? 'no-store' : 'default' }); http = r.status;
    if (!r.ok) { clearTimeout(to); throw Object.assign(new Error(`HTTP ${r.status} ${r.statusText}`), { kind: 'http' }); }
    stage = 'read'; raw = await r.text(); clearTimeout(to);
    stage = 'parse'; const part = F.conv(F.text ? raw : JSON.parse(raw));
    // from the server: keep its own account of the feed (when it arrived, and any trouble since) rather than ours
    if (via) Object.assign(st, { ok: via.ok, at: via.at, http: via.http, error: via.error, kind: via.kind, tried: via.tried, fails: via.fails || 0, srvAt: via.at, ms: Math.round(performance.now() - t0) });
    else Object.assign(st, { ok: true, at: new Date().toISOString(), http, error: null, kind: null, fails: 0, ms: Math.round(performance.now() - t0) });
    feedStore.put(n, raw, via ? Date.parse(via.at) : Date.now()).catch(() => {});
    directMerge(part);
  } catch (err) {
    // a browser hides why a cross-site request failed (no network, DNS, blocked by the page's rules), so those all read "network"
    const kind = err.kind || (err.name === 'AbortError' ? 'timeout' : stage === 'parse' ? 'content' : 'network');
    const error = kind === 'content' ? `unexpected content (${err.message}); starts: ${raw.slice(0, 80)}` : kind === 'timeout' ? `timed out during ${stage}` : err.message;
    Object.assign(st, { ok: false, kind, http, error, tried: new Date().toISOString(), fails: (st.fails || 0) + 1, ms: Math.round(performance.now() - t0) });
    directMerge(null);
  }
  st.due = via && st.srvAt === via.at ? 0 : Date.now() + (st.ok ? F.every : Math.min(F.every, 300)) * 1000;   // retry a failed feed sooner; a server copy is taken as soon as it changes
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
  const go = (n, via) => { const st = feedState[n]; st.busy = true; directFetch(n, via).finally(() => { st.busy = false; }); };
  const tick = async () => {
    if (srv.on && Date.now() >= srv.due) {   // ask the data server what it has
      srv.due = Date.now() + 30000;
      try {
        const r = await fetch('api/status', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        srv.feeds = (await r.json()).feeds;
        if (srv.down) { srv.down = false; console.info('[earth-live] data server is back'); }
      } catch (err) {   // stopped or asleep: the page asks the sources itself until it answers again
        if (!srv.down) { srv.down = true; console.warn('[earth-live] data server not answering, asking the sources directly: ' + err.message); }
      }
    }
    for (const n in DIRECT) {
      const st = feedState[n], s = srv.on && !srv.down && srv.feeds[n]; if (st.busy) continue;
      if (s && s.at) {   // the server has a copy: take it when it is newer than what is shown, and mirror the server's account of the feed
        if (n === 'tle') Object.assign(st, { ok: s.ok, at: s.at, http: s.http, error: s.error, kind: s.kind, tried: s.tried, fails: s.fails || 0 });   // orbits are read at start-up
        else if (s.at !== st.srvAt) { if (Date.now() >= st.due) go(n, s); }
        else if (s.ok !== st.ok || s.tried !== st.tried) { Object.assign(st, { ok: s.ok, http: s.http, error: s.error, kind: s.kind, tried: s.tried, fails: s.fails || 0 }); directMerge(null); }
      } else if (Date.now() >= st.due) go(n);   // no server, or it has no copy of this feed: ask the source
    }
  };
  tick(); setInterval(tick, 5000);
}
const optional = what => err => { console.warn(`[earth-live] ${what} did not load (${err.message}); carrying on without`); return null; };
(async () => {
  try {
    let [L, stars, lines, tle] = await Promise.all([getFile('data/live.json', 'json'), getFile('data/stars.json', 'json').catch(optional('stars')), getFile('data/constellations.json', 'json').catch(optional('constellation lines')), getFile('data/active.txt', 'text'), texReady]);
    if (stars) buildStars(stars, lines || []);
    applyLive(L);
    try { const r = await fetch('version.json', { cache: 'no-store' }); srv.on = r.ok && !!(await r.json()).server; } catch (e) {}   // the data server marks itself here
    if (!srv.on) {   // no data server: use the orbits this browser saved last time, if any
      try { const c = await feedStore.get('tle'); if (c && c.at > Date.parse(L.fetched)) { tle = c.body; tleAt = c.at; } } catch (e) {}
    }
    worker.postMessage({ tle });
    await startDirect();   // feeds from the data server when there is one, otherwise straight from the sources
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
  setSim(sim + dt * 1000 * speed);
  if (!linked && speed > 1 && sim >= Date.now()) setSpeed(1);   // the replay caught up with the present: back to live
  if (!linked && (speed === 1 || sim > Date.now())) setSim(Date.now());   // live is always the real clock, even if frames are slow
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
