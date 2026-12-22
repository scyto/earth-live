// Clicks through the controls and fails on any script error. Covers code the plain load does not reach.
// Run after the page's files are in place: node tests/interact.cjs   (needs playwright, like smoke.cjs)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.env.WEB_ROOT || path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); });
srv.listen(0, '127.0.0.1', async () => {
  const errors = [], steps = [];
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(4000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());      // no outside requests: the shipped snapshot is used
  const hour0 = Math.floor(Date.now() / 36e5) * 36e5, frames = [];   // hourly cloud pictures for the last day, the newest an hour old; any picture will do
  for (let h = 25; h >= 1; h--) { const t = new Date(hour0 - h * 36e5).toISOString(); frames.push({ t, file: t.replace(/\D/g, '').slice(0, 10) + '.jpg' }); }
  await page.route(/\/tex\/cloudframes\//, r => r.fulfill({ path: path.join(ROOT, 'tex', 'earth_specular_2048.jpg') }));
  const photo = Date.now() - 18 * 36e5;   // fixed, so the steps after it may take as long as they need
  await page.route(/\/data\/weather\.json/, r => r.fulfill({ json: { clouds_time: new Date(photo).toISOString(), wind_gfs: 'test run', frames } }));   // photos 18 hours old, as on the hosted site
  const click = sel => page.evaluate(q => { const el = document.querySelector(q); if (!el) throw new Error('no element ' + q); el.click(); }, sel);   // straight to the handler: frames are slow without a graphics card
  // For conditions that need an import: waitForFunction takes the promise an async function returns for a yes and does not wait at all.
  const until = async (fn, ms, arg) => { for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await page.evaluate(fn, arg)) return; throw new Error('waited ' + ms + ' ms'); };
  const step = async (name, fn) => { const n = errors.length; try { await fn(); } catch (e) { errors.push(name + ': ' + e.message.split('\n')[0]); } const line = (errors.length > n ? 'FAIL ' : 'ok   ') + name; steps.push(line); console.log(line); };
  await page.goto('http://127.0.0.1:' + srv.address().port + '/');
  await page.waitForSelector('#load.done', { state: 'attached', timeout: 120000 });
  await page.waitForTimeout(2000);
  await step('opened live, one hourly cloud picture is fetched', async () => {
    await page.waitForFunction(() => window.earthDrawn().cloudFrames.a > 0, null, { timeout: 60000 }).catch(() => { throw new Error('no hourly picture on the globe'); });
    const f = await page.evaluate(() => window.earthDrawn().cloudFrames); if (f.loaded !== 1 || f.total !== 25) throw new Error(JSON.stringify(f));
  });
  await step('pointer readout over the globe', async () => { let seen = false; for (let i = 0; i < 24 && !seen; i++) { await page.mouse.move(520 + i % 6 * 48, 280 + Math.floor(i / 6) * 60 + i % 2 * 25);   // spots all over the globe: where a satellite or an icon lies under the pointer, the readout names that instead
    seen = await page.waitForFunction(() => /°/.test(document.querySelector('#probe').textContent), null, { timeout: 2000 }).then(() => true, () => false); }   // frames can be seconds apart without a graphics card
    if (!seen) throw new Error('no latitude and longitude shown, the last readout was ' + JSON.stringify(await page.textContent('#probe'))); });
  await step('pointer readout over the sky: a star or a constellation', async () => {
    await page.waitForFunction(() => window.earthDrawn().skyNames, null, { timeout: 120000 }).catch(() => { throw new Error('the star names never arrived'); });
    let seen = '';   // beside the globe, clear of the panels; a satellite can be in the way, so several spots are tried
    for (let i = 0; i < 24 && !seen; i++) { await page.mouse.move(1190 + i % 3 * 20, 470 + i * 11); seen = await page.waitForFunction(() => { const t = document.querySelector('#probe').textContent; return /constellation$|magnitude/.test(t) && t; }, null, { timeout: 2000 }).then(h => h.jsonValue(), () => ''); }
    if (!/^[A-Z][a-z]+( [A-Z][a-z]+)? · constellation$/.test(seen) && !/magnitude .*in [A-Z]/.test(seen)) throw new Error('no star or constellation named under the pointer: ' + JSON.stringify(seen));
  });
  await step('pointer over an event icon with a satellite right in front of it: the icon is named and ringed', async () => {
    await click('[data-s="0"]');   // paused, so nothing moves under the pointer
    await page.evaluate(async () => {   // face the first event: which side of the Earth is in view depends on the time of day the test runs
      const [{ events }, { spin, vcam }] = await Promise.all([import('/layers/aurora.js'), import('/core/stage.js')]);
      vcam.position.copy(spin.localToWorld(events[0].v.clone()).normalize().multiplyScalar(vcam.position.length()));
    });
    await page.waitForTimeout(2500);
    const spot = await page.evaluate(async () => {
      const [{ events }, { satPts }, { spin, camera }, { occluded }, THREE] = await Promise.all([import('/layers/aurora.js'), import('/layers/satellites.js'), import('/core/stage.js'), import('/ui/labels.js'), import('three')]);
      for (const e of events) {
        const w = spin.localToWorld(e.v.clone()); if (occluded(w)) continue;
        const p = w.clone().project(camera), x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight;
        if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS' || Math.hypot(x - innerWidth / 2, y - innerHeight / 2) > 250) continue;
        const s = spin.worldToLocal(w.lerp(camera.getWorldPosition(new THREE.Vector3()), 0.05)); s.toArray(satPts.geometry.attributes.position.array, 0);   // on the line from the eye to the icon
        return { x, y, name: e.name };
      }
    });
    if (!spot) throw new Error('no event icon in view to point at');
    await page.mouse.move(spot.x + 3, spot.y); await page.mouse.move(spot.x + 1, spot.y);
    await page.waitForFunction(() => /GDACS|km deep/.test(document.querySelector('#probe').textContent) && document.querySelector('#probeRing').style.display === 'block', null, { timeout: 30000 })
      .catch(async () => { throw new Error(`pointing at ${spot.name} says: ${await page.textContent('#probe')}`); });
    await click('[data-s="1"]');
  });
  await step('both space stations are drawn, with the ships at each on its card', async () => {
    await page.waitForFunction(() => [0, 1].every(k => /^[\d,]+$/.test(document.querySelector(`#station${k} .kmh`).textContent)), null, { timeout: 60000 }).catch(() => { throw new Error('a station has no speed on its card'); });
    const got = await page.evaluate(() => [0, 1].map(k => ({ alt: parseInt(document.querySelector(`#station${k} .alt`).textContent), here: document.querySelector(`#station${k} .here`).textContent })));
    if (!got.every(s => s.alt > 300 && s.alt < 480)) throw new Error('altitudes ' + JSON.stringify(got));
    if (!/Progress MS-34/.test(got[0].here) || !/Tianzhou-10/.test(got[1].here)) throw new Error('ships in the shipped orbit file are not at their stations: ' + JSON.stringify(got));
  });
  await step('a place behind the Earth is in its shadow, one in sunlight is not, and heights are right', async () => {
    const got = await page.evaluate(async () => { const { U } = await import('/core/stage.js'), { satText, shaded } = await import('/ui/overhead.js'), s = U.sun.value.clone().normalize(), side = s.clone().set(-s.z, 0, s.x).normalize();
      return [s.clone().multiplyScalar(-1.1), s.clone().multiplyScalar(1.1), side.multiplyScalar(1.1).addScaledVector(s, -.2)].map(p => satText(p) + (shaded(p) ? ', shaded' : '')); });
    if (got.join('|') !== "637 km up, shaded|637 km up|752 km up") throw new Error(got.join('|'));
  });
  await step('a rocket launch: mark, simulated climb, booster landing, and the card', async () => {
    const T = await page.evaluate(async () => {
      const { buildLaunches } = await import('/layers/launches.js'), T = Date.now() - 6 * 36e5;
      const L = { id: 'a', name: 'Test Rocket', goal: 'Cargo to the ISS', by: 'Test', t: T, rough: 0, status: 'Success', pad: 'P', site: 'Cape', lat: 28.56, lon: -80.58, orbit: 'LEO', cospar: '',
        stages: [{ serial: 'B1', tried: 1, ok: true, sea: 1, at: 'SHIP', lat: null, lon: null, km: 600 }] };
      buildLaunches([L, { ...L, id: 'b', name: 'Later Rocket', t: Date.now() + 26 * 36e5, status: 'Go', stages: [] }]); document.querySelector('[data-s="0"]').click(); return T;
    });
    const at = (sec, want) => page.evaluate(async t => { const c = await import('/core/clock.js'); c.setSim(t); await new Promise(r => setTimeout(r, 1500));   // the globe turns to that time, then the camera faces the pad
      const [{ vcam, spin }, { launches }] = await Promise.all([import('/core/stage.js'), import('/layers/launches.js')]); vcam.position.copy(spin.localToWorld(launches[0].v.clone()).normalize().multiplyScalar(2.6)); }, T + sec * 1000).then(() => page.waitForFunction(w => { const s = [...document.querySelectorAll('.tag.launch, .tag.boost')].map(e => e.textContent).join(' | '); return new RegExp(w).test(s); }, want, { timeout: 30000 }))
      .catch(async () => { throw new Error(`${sec} s after liftoff the labels say ${await page.$$eval('.tag.launch, .tag.boost', t => t.map(e => e.textContent).join(' | '))}, not ${want}`); });
    await at(300, 'Test RocketT\\+5:00 · simulated path.*B1coming back · SHIP'); await at(900, 'T\\+15:00.*B1landed · SHIP');
    await click('[data-s="1"]');
    await page.waitForFunction(() => /Test Rocket.*launched 6 h ago, success.*Later Rocket.*in 2\d h/s.test(document.querySelector('#lList').textContent), null, { timeout: 30000 }).catch(async () => { throw new Error('the card says: ' + await page.textContent('#lList')); });
  });
  await step('close to the ground a drag moves the ground as far as the pointer, and the wheel takes small steps', async () => {
    await click('[data-s="0"]');
    const at = (x, y) => page.evaluate(async ([x, y]) => { const [{ hitEarth, mouse, ray }, { eyeCam, spin }] = await Promise.all([import('/ui/probe.js'), import('/core/stage.js')]);
      mouse.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(mouse, eyeCam()); const h = hitEarth(); return h && spin.worldToLocal(h.point.clone()).normalize().toArray(); }, [x, y]);
    const settle = () => page.evaluate(async () => { const { controls, vcam } = await import('/core/stage.js'); controls.autoRotate = false; for (let i = 0; i < 200; i++) controls.update(); vcam.updateMatrixWorld(); return vcam.position.length(); });   // the drag's glide, without waiting for 200 slow frames
    for (const d of [1.25, 2.5]) {
      await page.evaluate(async d => { const { vcam } = await import('/core/stage.js'); vcam.position.set(.2, .1, 1).setLength(d); }, d); await settle(); await page.waitForTimeout(1200);
      const from = await at(700, 400); await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(600, 440, { steps: 4 }); await page.mouse.up(); await settle();
      const aim = await at(600, 440), moved = await at(700, 400), gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
      if (gap(from, aim) > .2 * gap(from, moved)) throw new Error(`from ${d} the ground slipped away under the pointer: ${gap(from, aim).toFixed(4)} off after moving ${gap(from, moved).toFixed(4)}`);
    }
    await page.evaluate(async () => (await import('/core/stage.js')).vcam.position.setLength(1.25)); await settle(); await page.waitForTimeout(1200);
    const h0 = await settle() - 1; await page.mouse.wheel(0, 100); await page.waitForTimeout(800); const h1 = await settle() - 1;
    if (!(h1 > h0 * 1.01 && h1 < h0 * 1.12)) throw new Error(`one step of the wheel changed the height from ${h0.toFixed(3)} to ${h1.toFixed(3)}`);
    await page.evaluate(async () => (await import('/core/stage.js')).vcam.position.setLength(3)); await click('[data-s="1"]');
  });
  await step('a double tap zooms into the ground, an icon, a satellite, a station', async () => {
    await click('[data-s="0"]');
    const cdp = await page.context().newCDPSession(page), dbl = async ([x, y]) => { await page.mouse.move(x, y); const t = Date.now() / 1000; return Promise.all([0, .05, .15, .2].map((s, i) => cdp.send('Input.dispatchMouseEvent', { type: i % 2 ? 'mouseReleased' : 'mousePressed', x, y, button: 'left', buttons: i % 2 ? 0 : 1, clickCount: 1 + (i >> 1), timestamp: t + s }))); };
    const touch = ([x, y]) => { const t = Date.now() / 1000; return Promise.all([0, .05, .15, .2].map((s, i) => cdp.send('Input.dispatchTouchEvent', { type: i % 2 ? 'touchEnd' : 'touchStart', touchPoints: i % 2 ? [] : [{ x, y }], timestamp: t + s }))); };   // both timed as a hand would, however slow the frames
    // Looks straight down on a direction (once the glide of an earlier drag is over) on the globe from a distance, or tells where a place is on the screen.
    const face = (v, d) => page.evaluate(async ([v, d]) => { const { controls, spin, vcam } = await import('/core/stage.js'), p = vcam.position.clone().set(...v).applyMatrix4(spin.matrixWorld); controls.autoRotate = false; for (let i = 0; i < 200; i++) controls.update(); vcam.position.copy(p.setLength(d)); controls.update(); }, [v, d]);
    const off = v => page.evaluate(async v => { const { spin, vcam } = await import('/core/stage.js'), p = vcam.position.clone().set(...v).applyMatrix4(spin.matrixWorld); return { deg: p.angleTo(vcam.position) * 180 / Math.PI, d: vcam.position.length() }; }, v);
    const landed = (below = 99) => until(async d => !(await import('/ui/tour.js')).flight && (await import('/core/stage.js')).vcam.position.length() < d, 30000, below);
    const spot = (v, r = 1) => page.evaluate(async ([v, r]) => { const { spin, vcam } = await import('/core/stage.js'), p = vcam.position.clone().set(...v).setLength(r).applyMatrix4(spin.matrixWorld); vcam.updateMatrixWorld(); p.project(vcam); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }, [v, r]);
    for (const [how, tap] of [['mouse', dbl], ['finger', touch]]) {
      await page.evaluate(async () => { (await import('/core/state.js')).layerOn.launches = false; (await import('/layers/quakes.js')).quakePts.visible = false; (await import('/layers/aurora.js')).evPts.visible = false; (await import('/layers/satellites.js')).satPts.visible = false; });
      const ground = [.3, .2, .93].map(x => x / Math.hypot(.3, .2, .93)), side = [.42, .2, .88]; await face(side, 3); await page.waitForTimeout(600);
      await tap(await spot(ground)); await landed(2.9).catch(() => { throw new Error(how + ': nothing happened on the ground'); });
      const g = await off(ground); if (g.deg > 1.5 || g.d < 1.6 || g.d > 2.1) throw new Error(how + ': the ground tapped is not in the middle, or not nearer: ' + JSON.stringify(g));
    }
    const ev = await page.evaluate(async () => { const m = await import('/layers/aurora.js'); m.evPts.visible = true; return m.events[0].v.toArray(); });
    await face(ev, 3); await page.waitForTimeout(600); await touch(await spot(ev)); await landed(2.9);
    const e = await off(ev); if (e.deg > 1 || Math.abs(e.d - 1.45) > .02) throw new Error('the icon was not zoomed into: ' + JSON.stringify(e));
    await page.waitForFunction(() => [...document.querySelectorAll('.tag.ship')].some(t => +t.style.opacity && t.textContent.length > 3), null, { timeout: 8000 }).catch(() => { throw new Error('the icon is not named after the zoom'); });
    const lone = () => page.evaluate(async () => {   // a high satellite (the one with a very stretched orbit if possible), seen beside the globe with no other near it on the screen
      const S = await import('/layers/satellites.js'), { controls, spin, vcam } = await import('/core/stage.js'), { satPos } = await import('/ui/overhead.js'); S.satPts.visible = true;
      const all = [...Array(S.satN).keys()].map(satPos), up = vcam.position.clone().set(0, 1, 0), px = p => { const q = p.clone().project(vcam); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
      const odd = S.satNames.findIndex(n => /^PHASE 3B/.test(n)), order = [...all.keys()]; if (odd >= 0) order.unshift(odd);
      for (const i of order) {
        const p = all[i]; if (!p || p.length() < 3 || p.length() > 6 || Math.abs(p.y) > 2) continue;
        vcam.position.copy(p).applyAxisAngle(up, .42).setLength(13); controls.update(); vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
        const [x, y] = px(p); if (x < 370 || x > 920 || y < 20 || y > 660) continue;   // under a panel
        if (all.every((q, k) => { if (k === i || !q) return true; const [a, b] = px(q); return Math.hypot(a - x, b - y) > 20; })) return { name: S.satNames[i], v: spin.worldToLocal(p.clone()).normalize().toArray(), r: p.length() };
      }
    });
    const follow = async () => { const sat = await lone(); if (!sat) throw new Error('no satellite stands alone'); await page.waitForTimeout(600); await dbl(await spot(sat.v, sat.r));   // the globe may still be gliding
    await page.waitForFunction(n => window.earthDrawn().following === n, sat.name, { timeout: 8000 }).catch(async () => { throw new Error(`${sat.name} is not followed but ` + await page.evaluate(() => window.earthDrawn().following)); }); await landed(); };
    await follow();
    await page.evaluate(async () => { const c = await import('/core/clock.js'); c.setSim(c.sim + 18e5); }); await page.waitForTimeout(3000);   // half an hour later it is somewhere else
    const o = await page.evaluate(async () => { const S = await import('/layers/satellites.js'), { satPos } = await import('/ui/overhead.js'), { vcam } = await import('/core/stage.js'); return satPos(S.satNames.indexOf(window.earthDrawn().following)).angleTo(vcam.position); });
    if (!(o < .02)) throw new Error('the camera did not stay with the satellite: ' + o);
    const label = await page.evaluate(() => { const t = [...document.querySelectorAll('.tag.ship')].find(t => t.textContent.startsWith(window.earthDrawn().following)), b = t && t.getBoundingClientRect(); return b && +t.style.opacity ? [b.x + b.width / 2 - innerWidth / 2, b.y + b.height / 2 - innerHeight / 2] : null; });
    if (!label || Math.hypot(...label) > 60) throw new Error('the followed satellite is not named beside it: ' + label);
    const rose = await page.evaluate(async () => {   // the most stretched orbit in the file: the camera keeps its height above it over some hours
      const S = await import('/layers/satellites.js'), { satPos } = await import('/ui/overhead.js'), { vcam } = await import('/core/stage.js'), c = await import('/core/clock.js'), i = S.satNames.indexOf(window.earthDrawn().following), gap = () => vcam.position.length() - satPos(i).length();
      const a = gap(), r = satPos(i).length(); c.setSim(c.sim + 72e5); await new Promise(ok => setTimeout(ok, 3000)); return { a, b: gap(), r, r2: satPos(i).length() }; });
    if (Math.abs(rose.a - rose.b) > .02) throw new Error('the camera did not keep its height above the satellite: ' + JSON.stringify(rose));
    await page.evaluate(async () => { const T = await import('/ui/tour.js'), { vcam } = await import('/core/stage.js'); T.flyTo(() => vcam.position.clone().set(0, 0, 1), 2, .001); });   // a flight that is over within one frame, as with reduced motion
    await page.waitForFunction(() => window.earthDrawn().following === null, null, { timeout: 8000 }).catch(() => { throw new Error('a flight elsewhere did not end the following'); }); await landed();
    await follow();
    await page.mouse.move(600, 400); await page.mouse.down(); await page.mouse.move(680, 430, { steps: 3 }); await page.mouse.up(); await page.waitForFunction(() => window.earthDrawn().following === null, null, { timeout: 8000 }).catch(() => { throw new Error('a drag did not end the following'); });
    const st = await page.evaluate(async () => { const { stationPos } = await import('/ui/overhead.js'), { spin } = await import('/core/stage.js'); return spin.worldToLocal(stationPos(1)).toArray(); });
    await face(st, 2.4); await page.waitForTimeout(600); await touch(await spot(st, Math.hypot(...st)));
    await page.waitForFunction(() => window.earthDrawn().craft.closeUp === 1, null, { timeout: 40000 }).catch(() => { throw new Error('a double tap on Tiangong did not lead to its close-up'); });
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.earthDrawn().craft.closeUp === null); await landed();
    await page.evaluate(async () => { (await import('/core/state.js')).layerOn.launches = true; (await import('/layers/quakes.js')).quakePts.visible = true; }); await click('[data-s="1"]');
  });
  await step('a station up close: its model, the scale it is drawn at, turning, and back to the globe', async () => {
    const craft = () => page.evaluate(() => window.earthDrawn().craft);
    const said = page.evaluate(() => new Promise(ok => { const c = new BroadcastChannel('earth-live'); let far = 0; c.onmessage = e => { if (e.data.p) far = Math.hypot(...e.data.p); if (far && window.earthDrawn().craft.times > 2000 && far > 1.85) { c.close(); clearInterval(t); ok(far); } }; const t = setInterval(() => c.postMessage({ hi: 1 }), 500); setTimeout(() => { clearInterval(t); ok(-far); }, 90000); })).catch(() => -1);   // plays the part of a second screen
    await click('[data-s="0"]'); await page.evaluate(async () => { const c = await import('/core/clock.js'); c.setSim(c.sim - 36e5); });   // paused right after a jump: there is no motion to tell the direction from
    const tiles = /gibs\.earthdata\.nasa\.gov/; await page.route(tiles, r => r.fulfill({ path: path.join(ROOT, 'tex', 'wind.png'), headers: { 'access-control-allow-origin': '*' } }));   // any picture will do
    await page.evaluate(async () => { (await import('/layers/surface.js')).DET.off = 0; });
    for (const [k, name] of [[0, 'iss'], [1, 'tiangong']]) {
      await click(`#station${k} .close`);
      await page.waitForFunction(([i, n]) => { const c = window.earthDrawn().craft; return c.closeUp === i && c[n] && /times its real size/.test(document.querySelector('#visitS').textContent); }, [k, name], { timeout: 60000 }).catch(async () => { throw new Error(name + ' was not reached: ' + JSON.stringify(await craft())); });
      const c = await craft(), ship = k ? /^Tianzhou-/ : /^Progress MS-/; if (!c.ships.some(n => ship.test(n))) throw new Error('no cargo ship at the station: ' + c.ships);   // both are in the shipped orbit file
      if (c.times < 1500 || c.times > 4000) throw new Error('drawn ' + c.times + ' times its size');
      // The view is slanted here: the sharper map has to be fetched for the ground on screen, not for the ground beneath the camera.
      const got = () => page.evaluate(async () => { const [{ DET }, { vcam, spin }] = await Promise.all([import('/layers/surface.js'), import('/core/stage.js')]);
        const p = spin.worldToLocal(vcam.position.clone()), v = spin.worldToLocal(vcam.position.clone().set(0, -.5, .5).unproject(vcam)).sub(p).normalize(), b = v.dot(p), q = p.addScaledVector(v, -b - Math.sqrt(b * b - p.lengthSq() + 1));
        const lat = Math.asin(q.y) * 57.29578, lon = Math.atan2(-q.z, q.x) * 57.29578, a = DET.at;
        return { lat, lon, patch: a, ok: !!a && a.z >= 5 && Math.abs(lat - a.lat) < a.tall / 2 && Math.abs(((lon - a.lon + 540) % 360 + 360) % 360 - 180) < a.wide / 2 }; });
      let on; for (let i = 0; i < 30 && !(on = await got()).ok; i++) await page.waitForTimeout(1000); if (!on.ok) throw new Error('no sharper map on the ground below ' + name + ': ' + JSON.stringify(on));
    }
    const fine = () => page.evaluate(async () => (await import('/layers/earth.js')).cloudFine.fine.value); if (!(await fine() > 0)) throw new Error('the clouds have no fine detail up close');
    await page.unroute(tiles);
    const far = await said; if (far < 0) throw new Error('a second screen is sent to the close-up too, ' + -far + ' from the centre');
    await click('[data-s="1"]');
    const facing = () => page.evaluate(async () => (await import('/core/stage.js')).vcam.position.toArray().map(x => +x.toFixed(4)).join());
    const a = await facing(); await page.mouse.move(640, 420); await page.mouse.down(); await page.mouse.move(500, 380, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(1500); if (await facing() === a) throw new Error('a drag did not turn the view');
    await page.keyboard.press('Escape');
    await until(async () => window.earthDrawn().craft.closeUp === null && getComputedStyle(document.querySelector('#visit')).display === 'none' && (await import('/core/stage.js')).vcam.position.length() > 2 && (await import('/core/stage.js')).controls.enabled, 60000).catch(() => { throw new Error('Escape did not lead back to the globe'); });
    await until(async () => (await import('/layers/earth.js')).cloudFine.fine.value === 0, 60000).catch(() => { throw new Error('the simulated cloud detail stays on from far away'); });
  });
  await step('drag and zoom', async () => { await page.mouse.down(); await page.mouse.move(760, 430, { steps: 6 }); await page.mouse.up(); await page.mouse.wheel(0, -600); await page.waitForTimeout(800); });
  await step('layer switches off and on', async () => { await click('#layB'); const n = await page.$$eval('#layers button[data-l]', b => b.length); if (!n) throw new Error('no layer switches'); for (let i = 1; i <= n; i++) { await click(`#layers button[data-l]:nth-of-type(${i})`); await page.waitForTimeout(80); await click(`#layers button[data-l]:nth-of-type(${i})`); } });
  await step('replay speeds, pause, back to live', async () => { for (const s of ['60', '900', '3600', '0', '1']) { await click(`[data-s="${s}"]`); await page.waitForTimeout(400); }
    await page.waitForFunction(() => /Live/.test(document.querySelector('#liveT').textContent), null, { timeout: 30000 }).catch(() => { throw new Error('did not return to live'); }); });
  await step('replay the last 24 hours', async () => { await click('#replay'); await page.waitForFunction(() => !/Live/.test(document.querySelector('#liveT').textContent), null, { timeout: 30000 }).catch(() => { throw new Error('still live'); }); await click('[data-s="1"]'); });
  await step('clouds keep moving through the whole 24 hour replay', async () => {
    await click('[data-s="0"]');   // paused, so the hours below are the ones shown
    for (const ago of [23.9, 23, 12, 1, 0.1]) {
      await page.evaluate(async t => { const c = await import('/core/clock.js'); c.setSim(t); }, photo + (18 - ago) * 36e5);
      await page.waitForFunction(want => Math.abs(window.earthDrawn().cloudHours - want) < 0.05, 18 - ago, { timeout: 30000 })
        .catch(async () => { throw new Error(`${ago} h ago the clouds should be ${(18 - ago).toFixed(1)} h from their photo, not ${await page.evaluate(() => window.earthDrawn().cloudHours)}`); });
    }
    const flag = await page.getAttribute('#wxFlag', 'title'); if (/motion stops/.test(flag)) throw new Error('the weather note says the motion stopped: ' + flag);
    await click('[data-s="1"]');
  });
  await step('hourly clouds: only the newest is fetched live, the pair around any earlier time in the replay', async () => {
    const shown = () => page.evaluate(() => window.earthDrawn().cloudFrames);
    for (const ago of [20.5, 10.5]) {
      const t = await page.evaluate(async h => { document.querySelector('[data-s="0"]').click(); const c = await import('/core/clock.js'), t = Date.now() - h * 36e5; c.setSim(t); return t; }, ago);
      const a = Math.floor(t / 36e5) * 36e5;
      await page.waitForFunction(([a, b]) => { const f = window.earthDrawn().cloudFrames; return f.a === a && f.b === b; }, [a, a + 36e5], { timeout: 60000 }).catch(async () => { throw new Error(`${ago} h ago the globe should show the pictures of ${new Date(a).toISOString()} and an hour later, not ${JSON.stringify(await shown())}`); });
    }
    await page.waitForFunction(() => /between the two/.test(document.querySelector('#wxFlag').title), null, { timeout: 30000 }).catch(() => { throw new Error('the note does not say which part of the motion is simulated'); });
    await click('[data-s="1"]');
    await page.waitForFunction(t => { const f = window.earthDrawn().cloudFrames; return f.a === t && f.b === 0; }, hour0 - 36e5, { timeout: 60000 }).catch(async () => { throw new Error('live, the newest picture alone should be shown, not ' + JSON.stringify(await shown())); });
  });
  await step('tour on, a few seconds, tour off', async () => { await click('#tourB'); await page.waitForTimeout(5000); await click('#tourB'); });
  await step('click an earthquake in the list', async () => { if (await page.$('#qList .q')) { await click('#qList .q'); await page.waitForTimeout(1500); } });
  await step('look up a city from the built-in list', async () => { await page.fill('#city', 'Tokyo'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500); });
  await step('clouds: the wind is traced once into a small map, and gives the same clouds as tracing every pixel', async () => {
    if (!await page.evaluate(() => window.earthDrawn().cloudsMapped)) throw new Error('the clouds were traced for every pixel');
    // Both ways worked out on this graphics card for the same places, 18 hours of wind: how far apart are the places the clouds came from?
    const worst = await page.evaluate(async () => {
      const [THREE, { CLOUD_GLSL, cloudFrom, cloudMapped }, { U, renderer }] = await Promise.all([import('three'), import('/layers/earth.js'), import('/core/stage.js')]);
      const { mapClouds } = await import('/layers/cloudflow.js');
      const was = U.wT.value; U.wT.value = 18; mapClouds(renderer);
      const W = 256, H = 128, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false }), px = new Float32Array(W * H * 4);
      const mat = new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, uniforms: { wT: U.wT, wOn: U.wOn, hasWind: U.hasWind, wind: U.wind, mapped: cloudMapped, cloudFrom },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv; ${CLOUD_GLSL}\n void main(){ vec2 a = texture2D(cloudFrom, vUv).xy, b = cloudOrigin(vUv, wT) - vUv; gl_FragColor = vec4(a - b, length(b), 1.); }` });
      const scene = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
      renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
      U.wT.value = was; let off = 0, far = 0;
      for (let y = 0; y < H; y++) { const lat = (y + 0.5) / H * 180 - 90; if (Math.abs(lat) > 80) continue;   // degrees of arc; right by the poles a step in longitude means nothing
        for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; off = Math.max(off, Math.hypot(px[i] * 360 * Math.cos(lat * Math.PI / 180), px[i + 1] * 180)); far = Math.max(far, px[i + 2]); } }
      return { off, far };
    });
    if (!(worst.far > 0.01)) throw new Error('the clouds were not moved at all: ' + JSON.stringify(worst));
    if (!(worst.off < 0.1)) throw new Error('the map puts clouds elsewhere than tracing each pixel does, degrees: ' + JSON.stringify(worst));
    console.log('     largest difference ' + worst.off.toFixed(3) + ' degrees');
  });
  await step('resize the window', async () => { await page.setViewportSize({ width: 900, height: 1200 }); await page.waitForTimeout(500); });
  // Kiosk mode in a page of its own: nobody touches it, so the tour starts, the controls hide, and a newer published version reloads it.
  await page.close();   // one page at a time: two globes drawn without a graphics card starve each other
  const kiosk = await browser.newPage({ viewport: { width: 1280, height: 800 } }); let stamp = '2026-01-01T00:00Z', loads = 0;
  kiosk.on('pageerror', e => errors.push('kiosk: ' + e.message)); kiosk.on('load', () => loads++);
  await kiosk.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await kiosk.route(u => u.pathname === '/version.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: 'abcdef1234', date: stamp }) }));
  await step('kiosk: tour starts by itself and the controls hide', async () => {
    await kiosk.goto('http://127.0.0.1:' + srv.address().port + '/?kiosk&check=5', { waitUntil: 'commit', timeout: 120000 });
    await kiosk.waitForSelector('#load.done', { state: 'attached', timeout: 120000 });
    // (the browser may send the new page a pointer-move of its own here; the page must not take that for someone touching it)
    await kiosk.waitForFunction(() => document.querySelector('#tour').style.display === 'block' && document.body.classList.contains('kiosk-idle') && getComputedStyle(document.querySelector('#bot')).opacity === '0', null, { timeout: 60000 })
      .catch(async () => { throw new Error('after 60 s: ' + await kiosk.evaluate(() => JSON.stringify({ tour: document.querySelector('#tour').style.display, body: document.body.className, controls: getComputedStyle(document.querySelector('#bot')).opacity }))); });
    await kiosk.mouse.move(700, 450); await kiosk.mouse.move(720, 460, { steps: 4 });   // a real move is many events: the first only records where the pointer is, the rest bring the controls back
    await kiosk.waitForFunction(() => !document.body.classList.contains('kiosk-idle'), null, { timeout: 30000 }).catch(() => { throw new Error('moving the pointer did not bring the controls back'); });
  });
  await step('kiosk: reloads when newer data is published', async () => {
    const before = loads; stamp = '2026-01-01T03:00Z';
    for (let i = 0; i < 240 && loads === before; i++) await kiosk.waitForTimeout(500);
    if (loads === before) throw new Error('the page did not reload after version.json changed');
    await kiosk.waitForSelector('#load.done', { state: 'attached', timeout: 120000 });
  });
  await kiosk.close();
  // A layer switched off before its file has arrived must stay off when the file lands (the orbits and stars load after the page opens).
  await step('a layer switched off before its data arrives stays off', async () => {
    const late = await browser.newPage({ viewport: { width: 1280, height: 800 } }); late.on('pageerror', e => errors.push('late: ' + e.message));
    await late.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    const texAsked = []; late.on('request', r => { if (r.url().includes('/tex/')) texAsked.push(r.url()); });
    let release; const held = new Promise(r => { release = r; });
    await late.route(u => /\/data\/(active\.txt|stars\.json)$/.test(u.pathname), async r => { await held; await r.continue(); });
    await late.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'commit', timeout: 120000 });
    await late.waitForSelector('#load.done', { state: 'attached', timeout: 120000 });
    await late.evaluate(() => { for (const l of ['sats', 'stars']) document.querySelector(`#layers [data-l="${l}"]`).click(); });
    release();
    await late.waitForFunction(() => /^[\d,.\s]+tracked objects/.test(document.querySelector('#satN').textContent), null, { timeout: 120000 });
    await late.waitForTimeout(1500);
    const drawn = await late.evaluate(() => window.earthDrawn());
    if (drawn.satellites !== false || drawn.starPatterns !== false) throw new Error('expected both to exist and be hidden: ' + JSON.stringify(drawn));
    // The Milky Way arrives late too: whichever size the page chose for this graphics card is the one it must have fetched and drawn
    await late.waitForFunction(() => window.earthDrawn().milkyWay > 0, null, { timeout: 120000 }).catch(() => { throw new Error('the Milky Way picture never arrived'); });
    const mw = await late.evaluate(() => window.earthDrawn().milkyWay);
    if (![4096, 8192, 16384].includes(mw) || !texAsked.some(u => u.includes(`/tex/milkyway_${mw}`))) throw new Error(`Milky Way size ${mw}, but the page asked for ${texAsked.filter(u => u.includes('milkyway')).join(', ') || 'no such picture'}`);
    await late.close();
  });
  await browser.close(); srv.close();
  if (errors.length) { console.log('\n' + errors.join('\n')); process.exit(1); }
});
