// Refreshes the data snapshot the page starts from: web/data/live.json and web/data/active.txt.
// It fetches the same sources the page does and runs them through the page's own converter (web/feeds.js),
// so the snapshot can never disagree with what the page would have made itself.
//
//   node tools/build_snapshot.mjs [web folder]
//
// live.json is only replaced when every one of its feeds answered, so it never mixes new and old data under one time.
// The orbit file is replaced on its own when its source answers. If nothing answers, nothing is changed.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEEDS } from '../web/feeds.js';

const UA = 'snapshot-build/1.0';   // names no person or project on purpose
export const LIVE_FEEDS = ['quakes', 'aurora', 'kp', 'wind', 'gdacs'];

// get(name, feed) returns the raw body (parsed JSON, or text for the orbit file) or throws.
// Returns { live, tle, report }: live is null unless every live feed converted; tle is null unless the orbits did.
export async function buildSnapshot(old, get, now = new Date()) {
  const report = {}, parts = {};
  await Promise.all(Object.keys(FEEDS).map(async n => {
    try { parts[n] = FEEDS[n].conv(await get(n, FEEDS[n])); report[n] = 'ok'; }
    catch (e) { report[n] = 'failed: ' + e.message; }
  }));
  let live = null;
  if (LIVE_FEEDS.every(n => parts[n])) {
    live = { ...old };
    for (const n of LIVE_FEEDS) Object.assign(live, parts[n]);
    live.fetched = now.toISOString().replace(/\.\d+Z$/, 'Z');
  }
  return { live, tle: parts.tle ? parts.tle.tleText : null, report };
}

async function fetchRaw(n, feed) {
  const r = await fetch(feed.url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return feed.text ? r.text() : r.json();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const web = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web'));
  const file = path.join(web, 'data', 'live.json');
  const old = JSON.parse(await readFile(file, 'utf8'));
  const { live, tle, report } = await buildSnapshot(old, fetchRaw);
  for (const [n, r] of Object.entries(report)) console.log(n.padEnd(7), r);
  if (live) { await writeFile(file, JSON.stringify(live)); console.log(`live.json written: ${live.quakes.length} earthquakes, ${live.events.length} events, at ${live.fetched}`); }
  else console.log('live.json left as it was (from ' + old.fetched + '): not every feed answered');
  if (tle) { await writeFile(path.join(web, 'data', 'active.txt'), tle); console.log('active.txt written'); }
  else console.log('active.txt left as it was');
  process.exit(live && tle ? 0 : 1);
}
