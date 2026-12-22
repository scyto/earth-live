import * as THREE from 'three';
import { FEEDS as DIRECT } from './feeds.js';

import { $, reduce, esc, ago } from './core/dom.js';
import { D2R, RE } from './core/math.js';
import { llv, radec } from './core/geo.js';
import { astro } from './core/astro.js';
import './data/places.js';
import { renderer, DPR, scene, camera, HOLO, QS, DISPLAY, LIGHT, root, vcam, HOLO_DIST, controls, paceControls, composer, spin, U, mirror, mirrorCam, holoAim } from './core/stage.js';
import { prog, getFile, afterFirst, firstIn } from './core/loading.js';
import { live, setLive, layerOn } from './core/state.js';
import { sim, speed, A, setSim, setAstro } from './core/clock.js';
// The order of these imports is the order things are created in, and layers that share the globe's centre are drawn in that order.
import { T, texReady, WMAX, MAXW, quakeU, cloudMapped } from './layers/earth.js';
import { updateDetail, earth, clouds } from './layers/surface.js';
import { mapClouds } from './layers/cloudflow.js';
import { setFrames, updateFrames, shownFrames } from './layers/cloudframes.js';
import { sunSprite, moonLight, moon, starU, buildStars, MW_GAIN, MW_SIZE, mwU, milky, constel } from './layers/sky.js';
import { satU, worker, requestSats, satPts, craft, ships } from './layers/satellites.js';
import { STATIONS } from './orbits.js';
import { closeUp, craftShown, drawCraft, stations as stationModels } from './layers/craft.js';
import { along, buildLaunches, drawLaunches, launches } from './layers/launches.js';
import { quakes, quakePts, waves, _qv, wantShake, buildQuakes } from './layers/quakes.js';
import { aurora, events, setAuroraKp, buildAurora, buildEvents } from './layers/aurora.js';
import { lit, addCity } from './layers/cities.js';
import { addLabel, drawLabels } from './ui/labels.js';
import { setSpeed } from './ui/time.js';
import './ui/layers.js';
import { tickers } from './ui/cards.js';
import { satPos, stationPos } from './ui/overhead.js';
import { flight, tourOn, tourUntil, follow, stepFlight, worldOf, toInertial, nextStop, lastTouch } from './ui/tour.js';
import { stepVisit, visiting } from './ui/visit.js';
import { updateProbe } from './ui/probe.js';
import { drawMarker } from './ui/markers.js';
import { skyNames } from './ui/skyhover.js';
import { setLastQKey, hud } from './ui/hud.js';
import './ui/here.js';
import './modes/holo.js';
import { frameDisplay, linkAt, sendLink } from './modes/display.js';
import { KIOSK, VERSION_CHECK_S, kioskIdle } from './modes/kiosk.js';

// ---------------------------------------------------------------- resize
addEventListener('resize', () => { if (mirror) { mirror.setSize(innerWidth, innerHeight); mirrorCam.aspect = innerWidth / innerHeight; mirrorCam.updateProjectionMatrix(); } camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frameDisplay(); if (!renderer.xr.isPresenting) { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); } });

// ---------------------------------------------------------------- boot
let wxKey = '', weather = {};   // which cloud photo and wind map are loaded, and what data/weather.json says about them
const _cp = new THREE.Vector3();
function placeScene() {
  setAstro(astro(sim));
  spin.rotation.y = A.gmst;
  spin.updateMatrixWorld(true);
  const s = radec(A.sRa, A.sDec); U.sun.value.copy(s).applyQuaternion(root.quaternion);   // shaders light in world space
  sunSprite.position.copy(s).multiplyScalar(HOLO ? 2.0 : 700);
  if (!HOLO) sunSprite.position.add(root.worldToLocal(_cp.copy(camera.position)));   // like the stars, the Sun keeps its direction wherever the viewer stands
  moon.position.copy(radec(A.mRa, A.mDec, HOLO ? 1.75 : A.mDist / RE));
  sunSprite.userData.dir = s.clone(); moon.userData.dir = moon.position.clone();
  moonLight.position.copy(moon.position).add(s.clone().multiplyScalar(10)); moonLight.target = moon;
}
const sunL = addLabel('sun', () => sunSprite.getWorldPosition(new THREE.Vector3()), () => `<b>Sun</b><em>${(A.sAU * 149.598).toFixed(1)} million km</em>`);
const moonTag = addLabel('moon', () => moon.getWorldPosition(new THREE.Vector3()), () => `<b>Moon</b><em>${Math.round(A.illum * 100)}% lit · ${Math.round(A.mDist / 1000)},000 km</em>`);
addLabel('iss', () => layerOn.iss === false || closeUp ? null : stationPos(0), () => '<b>ISS</b>' + (stationModels[0].visible ? '<em>not to scale</em>' : ''));
addLabel('css', () => layerOn.iss === false || closeUp ? null : stationPos(1), () => '<b>Tiangong</b>' + (stationModels[1].visible ? '<em>not to scale</em>' : ''));
// Ships flying free: on their way to or from a station, or on an orbit of their own. One that is at a station is on the station's card instead.
for (let n = 0; n < 6; n++) {
  const free = () => { let k = -1; for (let i = 0; i < craft.length; i++) if (ships[i] && !(ships[i].at >= 0 && !ships[i].km) && ++k === n) return i; return -1; };
  addLabel('ship', () => { const i = layerOn.iss === false ? -1 : free(); return i < 0 ? null : satPos(craft[i].i); },
    () => { const i = free(); if (i < 0) return ''; const s = ships[i]; return `<b>${esc(craft[i].name)}</b>${s.at >= 0 ? `<em>${s.km.toLocaleString()} km from ${STATIONS[s.at].name}</em>` : ''}`; });
}
// The latest rocket under way or just flown, and each of its boosters. Their paths are simulated, and the labels say so.
const flown = () => layerOn.launches === false ? null : launches.filter(l => l.path && l.path.visible).sort((a, b) => b.t - a.t)[0], clockT = s => `T+${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
addLabel('launch', () => { const L = flown(); return L ? worldOf(along(L.track, (sim - L.t) / 1000, new THREE.Vector3())) : null; },
  () => { const L = flown(), s = L ? (sim - L.t) / 1000 : 0; return L ? `<b>${esc(L.name)}</b><em>${s < 5400 ? clockT(s) : ago(s * 1000)} · simulated path</em>` : ''; });
for (let n = 0; n < 3; n++) addLabel('boost', () => { const L = flown(), b = L && L.back[n], s = L ? (sim - L.t) / 1000 : 0; return b && s > 150 ? worldOf(along(b.track, s, new THREE.Vector3())) : null; },
  () => { const L = flown(), b = L && L.back[n]; if (!b) return ''; const s = (sim - L.t) / 1000; return `<b>${esc(b.serial || 'Booster')}</b><em>${s < b.down ? 'coming back' : b.ok === true ? 'landed' : b.ok === false ? 'landing failed' : 'landing: no result yet'}${b.at ? ' · ' + esc(b.at) : ''}</em>`; });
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

// Puts a live.json on the globe and in the panels. Called once at start and again whenever the local data server has newer data.
function applyLive(L) {
  const first = !live, was = live || {};
  setLive(L);
  // A layer is refilled only when its data changed. The layer keeps its objects, shaders and whether it is shown.
  const changed = key => first || JSON.stringify(was[key]) !== JSON.stringify(L[key]);
  setAuroraKp(L.kp[L.kp.length - 1][1]);
  if (changed('quakes')) buildQuakes(L.quakes);
  if (changed('aurora')) buildAurora(L.aurora);
  if (changed('events')) buildEvents(L.events);
  if (changed('launches')) buildLaunches(L.launches);
  $('wind').textContent = `${L.wind.proton_speed} km/s`;
  const kp = L.kp[L.kp.length - 1]; $('kp').textContent = `${kp[1].toFixed(1)} ${kp[1] >= 5 ? '(storm)' : kp[1] >= 4 ? '(active)' : '(quiet)'}`;
  $('aurT').textContent = 'for ' + new Date(L.aurora.fc).toISOString().slice(11, 16) + ' UTC';
  setLastQKey('');   // redraw the earthquake list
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
// For the console and the tests: whether the layers that arrive after the page opens exist yet (null if not) and are being drawn.
// cloudsMapped: how far the wind has carried the clouds is read from a small map made once, not traced for every pixel.
window.earthDrawn = () => ({ satellites: satPts && satPts.visible, starPatterns: constel && constel.visible, cloudsMapped: cloudMapped.value === 1, cloudFrames: { ...shownFrames }, cloudHours: Math.max(-WMAX, Math.min(WMAX, U.wT.value)), milkyWay: milky ? MW_SIZE : 0, skyNames, craft: craftShown() });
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
  if (part && Object.keys(part).some(k => k !== 'tleText')) applyLive(L); else { setLive(L); stampLive(); }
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
// Start-up. The loading screen waits only for what the first picture needs: the four surface maps and the data snapshot (about 1.7 MB).
// The cloud photo, the stars and the orbits (about 5.5 MB more) keep arriving behind the open page and appear as each one lands.
(async () => {
  try {
    const small = async (url, then) => { try { const r = await fetch(url, { cache: 'no-store' }); if (r.ok) then(await r.json()); } catch (e) {} };
    const isSrv = small('version.json', v => { srv.on = !!v.server; });   // the data server marks itself here
    const wx = small('data/weather.json', w => { weather = w; });         // when the cloud picture and winds were built (the publish workflow rebuilds them every few hours); optional
    const sky = afterFirst.then(() => Promise.all([getFile('data/stars.json', 'json', true).catch(optional('stars')), getFile('data/constellations.json', 'json', true).catch(optional('constellation lines'))]))
      .then(([stars, lines]) => { if (stars) buildStars(stars, lines || []); });
    const orbits = afterFirst.then(() => getFile('data/active.txt', 'text', true)); orbits.catch(() => {});
    const [L] = await Promise.all([getFile('data/live.json', 'json'), texReady, isSrv]);
    firstIn();
    applyLive(L);
    let saved = null;
    if (!srv.on) {   // no data server: use the orbits this browser saved last time, if they are newer than the shipped ones
      try { const c = await feedStore.get('tle'); if (c && c.at > Date.parse(L.tleFetched || L.fetched)) { saved = c.body; tleAt = c.at; } } catch (e) {}   // tleFetched: the shipped orbit file's own time
    }
    // The stars are built before the satellites, as they always were: layers centred on the globe are drawn in the order they were made.
    sky.catch(err => console.warn('[earth-live] the stars could not be drawn: ' + err.message)).then(() => saved || orbits).then(tle => worker.postMessage({ tle }))
      .catch(err => { console.warn(`[earth-live] satellite orbits did not load (${err.message}); carrying on without`); $('satN').innerHTML = '--<small>orbits did not load</small>'; });
    await startDirect();   // feeds from the data server when there is one, otherwise straight from the sources
    await wx;
    setFrames(weather.frames);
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
let lastFrame = performance.now(), frame = 0, idleT = 0, hudAt = 0;
// ?perf: an overlay with frame rate, script time, graphics card time and draw counts (see perf.js)
let perf = null;
if (QS.has('perf')) import('./perf.js').then(m => { perf = m.startPerf(renderer); }).catch(err => console.warn('[earth-live] perf overlay did not load: ' + err.message));
// Which version is running: the publish workflow writes version.json; a plain copy of the files has none and shows nothing.
// A page left open checks every 10 minutes and says when a newer version has been published. In kiosk mode (?kiosk) it reloads
// by itself instead, also when only the data was rebuilt (same commit, newer date), and waits until nobody is using it.
(async () => {
  const get = async () => { const r = await fetch('version.json', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  try {
    const v = await get(), el = $('ver'); if (!v.sha) return;
    const a = document.createElement('a'); a.href = `https://github.com/scyto/earth-live/commit/${encodeURIComponent(v.sha)}`; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = v.sha.slice(0, 7); a.title = v.date ? 'Published ' + v.date : '';
    el.append(' · Version ', a);
    setInterval(async () => {
      try {
        const n = await get(); if (!n.sha) return;
        if (KIOSK) { if ((n.sha !== v.sha || n.date !== v.date) && kioskIdle() && !renderer.xr.isPresenting) location.reload(); }   // a hologram needs a click to start again, so it is never interrupted
        else if (n.sha !== v.sha && !el.dataset.newer) { el.dataset.newer = 1; el.append(' (a newer version is published: reload to get it)'); }
      } catch (e) {}   // not reachable just now: keep showing what we have and ask again later
    }, VERSION_CHECK_S * 1000);
  } catch (e) {}
})();
renderer.setAnimationLoop(() => {
  if (perf) perf.begin();
  const now = performance.now(), dt = Math.min((now - lastFrame) / 1000, 0.1); lastFrame = now;
  if (milky && mwU.gain.value < MW_GAIN) mwU.gain.value = Math.min(MW_GAIN, mwU.gain.value + dt*0.5);   // fades in once its picture has arrived
  const linked = DISPLAY && now - linkAt < 3000;   // a console page is driving this display
  setSim(sim + dt * 1000 * speed);
  if (!linked && speed > 1 && sim >= Date.now()) setSpeed(1);   // the replay caught up with the present: back to live
  if (!linked && (speed === 1 || sim > Date.now())) setSim(Date.now());   // live is always the real clock, even if frames are slow
  U.time.value += dt;
  if (T.cloud.image) U.cOn.value += Math.max(-dt * 1.5, Math.min(dt * 1.5, U.cOn.target - U.cOn.value));   // clouds fade in when their photo arrives, and with their switch
  if (live) {
    U.wT.value = (sim - Date.parse(weather.clouds_time || live.clouds_time || live.fetched)) / 36e5;
    const mv = Math.max(-WMAX, Math.min(WMAX, U.wT.value)), key = mv.toFixed(1) + (Math.abs(U.wT.value) > WMAX) + shownFrames.a + shownFrames.b;
    if (key !== wxKey && (weather.wind_gfs || live.wind_gfs)) {   // say how far the clouds have been moved, and when the photo is too old to move honestly
      wxKey = key;
      const cd = weather.clouds_days, days = cd && cd.length ? ` The photos were taken on the ${cd.length > 1 ? cd[0].slice(5) + ' to ' : ''}${cd[cd.length - 1].slice(5)} (UTC) satellite passes.` : '';
      const hrs = Math.abs(mv) < 0.05 ? 'not moved yet' : `moved ${Math.abs(mv).toFixed(1)} h ${mv > 0 ? 'forward' : 'back'}`;
      const old = Math.abs(U.wT.value) > WMAX ? ` The photos are ${Math.round(Math.abs(U.wT.value))} h from the shown time, so motion stops at ${WMAX} h.` : '';
      const wind = weather.wind_gfs || live.wind_gfs, at = t => new Date(t).toISOString().slice(11, 16);
      if (shownFrames.a) $('wxFlag').textContent = shownFrames.b
        ? `Clouds: real infrared satellite pictures from ${at(shownFrames.a)} and ${at(shownFrames.b)} UTC (NOAA GMGSI). Simulated: their motion between the two, along NOAA GFS winds. Near the poles: daily photos moved by the wind.`
        : `Clouds: a real infrared satellite picture from ${at(shownFrames.a)} UTC (NOAA GMGSI). Simulated: moved ${Math.max(0, (sim - shownFrames.a) / 36e5).toFixed(1)} h since then along NOAA GFS winds (${wind}). Near the poles: daily photos, moved the same way.`;
      else $('wxFlag').textContent = `Simulated weather: the clouds are real satellite photos, ${hrs} along real NOAA GFS winds (${weather.wind_gfs || live.wind_gfs}).${days}${old}`;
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
  drawLaunches();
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
    waves.visible = act.length > 0 && layerOn.quakes !== false;   // nothing travelling: skip the shell instead of drawing it empty over every pixel of the globe
  }
  if (tourOn && !flight) {
    if (follow) { const p = follow.dir(); if (p) vcam.position.lerp(toInertial(p).normalize().multiplyScalar(follow.dist || 1.9), 0.04); vcam.lookAt(0, 0, 0); }
    if (now > tourUntil) nextStop();
  }
  stepFlight(now);
  // one calm turn every ~6 minutes when idle, at any refresh rate; not while zoomed in on a place, where it would carry the place out of view
  controls.autoRotate = !reduce && !tourOn && now - lastTouch > 20000 && vcam.position.length() > 2.6; controls.autoRotateSpeed = 0.17;
  paceControls();
  if (!flight && !(tourOn && follow) && !linked && !visiting()) controls.update(dt);
  stepVisit(now, dt); drawCraft();
  sendLink();
  frame++; if (now - hudAt >= 150) { hudAt = now; hud(); }   // panels a few times a second, whatever the screen's refresh rate
  drawLabels(); for (const t of tickers) t();
  updateProbe(now); drawMarker(dt);
  updateFrames(sim, speed > 1);
  mapClouds(renderer);
  if (renderer.xr.isPresenting || LIGHT) renderer.render(scene, camera); else composer.render();
  if (mirror && renderer.xr.isPresenting) {   // the browser's own picture: true satellite heights and full brightness, same sky backdrop
    const sq = satU.squash.value, sd = satU.sdim.value;
    satU.squash.value = 0; satU.sdim.value = 1; satU.px.value = DPR;
    // same eye point as the hologram's centre view (same field of view and distance), enlarged so the globe fills the window
    const lc = window.lookingGlassConfig, fd = 0.5 * lc.targetDiam / Math.tan(0.5 * lc.fovy);
    if (mirror.domElement.width !== Math.floor(innerWidth * DPR) || mirror.domElement.height !== Math.floor(innerHeight * DPR)) mirror.setSize(innerWidth, innerHeight);
    mirrorCam.aspect = innerWidth / innerHeight; mirrorCam.fov = lc.fovy / D2R; mirrorCam.zoom = 1.7; mirrorCam.far = fd + 50; mirrorCam.near = Math.max(0.05, fd - 20);
    mirrorCam.position.set(0, 0, fd); mirrorCam.lookAt(0, 0, 0); mirrorCam.updateProjectionMatrix(); mirrorCam.updateMatrixWorld(true);
    mapClouds(mirror);
    mirror.toneMappingExposure = 1; mirror.render(scene, mirrorCam);
    satU.squash.value = sq; satU.sdim.value = sd;
  }   // post-processing can't run inside an XR session
  if (perf) perf.end();
});
