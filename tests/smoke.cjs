// Loads the real page in headless Chromium in its three modes and fails on any script or shader error.
// Outside sources are blocked, so the page runs on its shipped snapshot and the result does not depend on the network.
//   npm install --no-save playwright && npx playwright install chromium && node tests/smoke.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.dirname(__dirname), PORT = 8000 + Math.floor(Math.random() * 1000);
const MODES = [['normal', ''], ['second-screen display', '?display'], ['hologram preview', '?holo']];

(async () => {
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const server = spawn(py, [path.join(ROOT, 'server', 'earth_server.py'), '--offline', '--port', String(PORT), '--cache', path.join(ROOT, 'tests', '.cache-test')], { stdio: 'ignore' });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let failed = 0;
  try {
    for (const [name, query] of MODES) {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
      await ctx.route(u => !u.href.startsWith(`http://127.0.0.1:${PORT}/`), r => r.abort());
      const page = await ctx.newPage(), problems = [];
      page.on('pageerror', e => problems.push('script error: ' + e.message));
      page.on('console', m => { const t = m.text(); if (m.type() === 'error' && /THREE|WebGL|shader|program|Uncaught/i.test(t) && !/Failed to load resource/.test(t)) problems.push('console: ' + t.slice(0, 300)); });
      page.on('response', r => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} for ${r.url()}`); });
      for (let i = 0; i < 50; i++) { try { await page.goto(`http://127.0.0.1:${PORT}/${query}`, { waitUntil: 'load' }); break; } catch (e) { if (i === 49) throw e; await new Promise(r => setTimeout(r, 200)); } }
      try { await page.waitForSelector('#load.done', { state: 'attached', timeout: 120000 }); }
      catch (e) { problems.push('the loading screen never went away: ' + await page.textContent('#lt').catch(() => '?')); }
      await page.waitForTimeout(3000);   // let it draw some frames
      const info = await page.evaluate(() => { const c = document.querySelector('canvas'); return { canvas: !!c && c.width > 0, footer: document.querySelector('#snap')?.textContent || '' }; });
      if (!info.canvas) problems.push('no canvas');
      if (!info.footer) problems.push('the footer has no data line');
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name}${problems.length ? '\n     ' + problems.join('\n     ') : ''}`);
      failed += problems.length ? 1 : 0;
      await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
