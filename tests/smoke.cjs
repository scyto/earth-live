// Loads the real page in headless Chromium in its three modes and fails on any script or shader error.
// Outside sources are blocked, so the page runs on its shipped snapshot and the result does not depend on the network.
//   npm install --no-save playwright && npx playwright install chromium && node tests/smoke.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.dirname(__dirname), PORT = 8000 + Math.floor(Math.random() * 1000);
const MODES = [['normal', ''], ['second-screen display', '?display'], ['hologram preview, then a hologram session', '?holo']];

(async () => {
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  // Three raw feeds "left by an earlier run", byte for byte as the sources send them: the page must take them from the server
  // and convert them itself. The other feeds have no copy, so the page tries the sources, which are blocked here.
  const cache = path.join(ROOT, 'tests', '.cache-smoke');
  fs.rmSync(cache, { recursive: true, force: true }); fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(path.join(cache, 'kp.json'), JSON.stringify([['time_tag', 'Kp'], ['2026-01-01 00:00:00.000', '2.33'], ['2026-01-01 03:00:00.000', '6.67']]));
  const oval = []; for (let lon = 0; lon < 360; lon++) for (let lat = -90; lat <= 90; lat++) oval.push([lon, lat, Math.abs(Math.abs(lat) - 67) < 3 ? 60 : 0]);
  fs.writeFileSync(path.join(cache, 'aurora.json'), JSON.stringify({ 'Observation Time': '2026-01-01T00:00:00Z', 'Forecast Time': '2026-01-01T00:42:00Z', coordinates: oval }));
  fs.writeFileSync(path.join(cache, 'quakes.json'), JSON.stringify({ metadata: { generated: Date.now() }, features: [
    { id: 'smoke1', properties: { mag: 6.85, time: Date.now() - 3600e3, place: 'Smoke Test Ridge', alert: null, tsunami: 0, types: ',origin,' }, geometry: { coordinates: [10, 20, 30] } }] }));
  const server = spawn(py, [path.join(ROOT, 'server', 'earth_server.py'), '--offline', '--port', String(PORT), '--cache', cache], { stdio: 'ignore' });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let failed = 0;
  try {
    for (const [name, query] of MODES) {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
      await ctx.route(u => !u.href.startsWith(`http://127.0.0.1:${PORT}/`), r => r.abort());
      const page = await ctx.newPage(), problems = [];
      page.on('pageerror', e => problems.push('script error: ' + e.message));
      page.on('console', m => { const t = m.text(); if (m.type() === 'error' && /THREE|WebGL|shader|program|Uncaught/i.test(t) && !/Failed to load resource/.test(t)) problems.push('console: ' + t.slice(0, 300)); });
      page.on('response', r => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} for ${r.url()}`); });   // the page must not ask the server for feeds it has no copy of
      for (let i = 0; i < 50; i++) { try { await page.goto(`http://127.0.0.1:${PORT}/${query}`, { waitUntil: 'load' }); break; } catch (e) { if (i === 49) throw e; await new Promise(r => setTimeout(r, 200)); } }
      try { await page.waitForSelector('#load.done', { state: 'attached', timeout: 120000 }); }
      catch (e) { problems.push('the loading screen never went away: ' + await page.textContent('#lt').catch(() => '?')); }
      await page.waitForFunction(() => window.earthFeeds && window.earthFeeds.quakes && window.earthFeeds.quakes.srvAt && window.earthFeeds.kp.srvAt && window.earthFeeds.aurora.srvAt, null, { timeout: 60000 })
        .catch(() => problems.push('the page did not take the feeds from the data server'));
      // the orbits arrive after the loading screen has gone
      await page.waitForFunction(() => /^[\d,.\s]+tracked objects/.test(document.querySelector('#satN').textContent), null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(3000);   // let it draw some frames
      const info = await page.evaluate(() => { const c = document.querySelector('canvas'); return { canvas: !!c && c.width > 0, footer: document.querySelector('#snap')?.textContent || '', kp: document.querySelector('#kp')?.textContent || '', aur: document.querySelector('#aurT')?.textContent || '', sats: document.querySelector('#satN')?.textContent || '', html: document.body.innerText }; });
      if (!info.canvas) problems.push('no canvas');
      if (!/from the local server/.test(info.footer)) problems.push('the footer does not say the data came from the local server: ' + info.footer);
      if (!/^6\.7 \(storm\)/.test(info.kp)) problems.push('Kp from the server copy was not converted and shown: ' + info.kp);
      if (!/00:42 UTC/.test(info.aur)) problems.push('the aurora forecast from the server copy was not applied over the shipped one: ' + info.aur);
      if (!/^[\d,.\s]+tracked objects/.test(info.sats)) problems.push('the satellites were not loaded and counted: ' + info.sats);
      if (query === '' && !/Smoke Test Ridge/.test(info.html)) problems.push('the earthquake from the server copy is not in the panels');
      if (query === '?holo') {
        // Start a hologram session and end it again. There is no Looking Glass here, so the library runs on its defaults and
        // cannot place its display window ("Permission denied", expected). What this catches is three.js and the library
        // no longer agreeing on how a session is drawn, which shows as "Could not start the hologram".
        let refused = ''; page.on('console', m => { if (/Could not start the hologram/.test(m.text())) refused = m.text().slice(0, 300); });
        const n = problems.length;
        await page.click('#holoBtn', { timeout: 30000 }).catch(e => problems.push('could not press Show on Looking Glass: ' + e.message.split('\n')[0]));
        await page.waitForFunction(() => document.querySelector('#holoBtn').textContent === 'Stop hologram', null, { timeout: 60000 })
          .catch(() => problems.push('the hologram session did not start' + (refused ? ': ' + refused : '')));
        await page.waitForTimeout(4000);   // some hologram frames
        // Pressed from inside the page: without a graphics card a hologram frame (dozens of views) can take many seconds, and
        // a pointer click waits for the button to hold still across frames, which then timed out before it was ever pressed
        await page.evaluate(() => document.querySelector('#holoBtn').click());
        await page.waitForFunction(() => document.querySelector('#holoBtn').textContent === 'Show on Looking Glass', null, { timeout: 180000 })
          .catch(() => problems.push('the hologram session did not end'));
        await page.waitForTimeout(1500);
        for (let i = problems.length - 1; i >= n; i--) if (/^script error: (Failed to execute 'getScreenDetails' on 'Window': )?Permission denied\.$/.test(problems[i])) problems.splice(i, 1);   // the display window cannot be placed without a screen; browser versions word it differently
      }
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name}${problems.length ? '\n     ' + problems.join('\n     ') : ''}`);
      failed += problems.length ? 1 : 0;
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
