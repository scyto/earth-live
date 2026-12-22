// Refreshes the data snapshot the page starts from: web/data/live.json and web/data/active.txt.
// It fetches the same sources the page does and runs them through the page's own converter (web/feeds.js),
// so the snapshot can never disagree with what the page would have made itself.
//
//   node tools/build_snapshot.mjs [web folder]
//
// The data in live.json is only replaced when every one of its feeds answered, so it never mixes new and old data under one
// time. The orbit file is replaced on its own when its source answers, and live.json records that file's own time
// (tleFetched). If nothing answers, nothing is changed.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEEDS } from '../web/feeds.js';
import { craftName, parseOrbits } from '../web/orbits.js';

const UA = 'snapshot-build/1.0';   // names no person or project on purpose
export const LIVE_FEEDS = ['quakes', 'aurora', 'kp', 'wind', 'gdacs'];

// get(name, feed) returns the raw body (parsed JSON, or text for the orbit file) or throws.
// Returns { live, fresh, tle, report }. fresh says every live feed converted, and only then does live carry new data and a new
// time. tle is null unless the orbits converted. live.tleFetched is the orbit file's own time. live is null when nothing answered.
export async function buildSnapshot(old, get, now = new Date()) {
  const report = {}, parts = {};
  await Promise.all(Object.keys(FEEDS).map(async n => {
    try { parts[n] = FEEDS[n].conv(await get(n, FEEDS[n])); report[n] = 'ok'; }
    catch (e) { report[n] = 'failed: ' + e.message; }
  }));
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z'), fresh = LIVE_FEEDS.every(n => parts[n]);
  let live = null;
  if (fresh || parts.tle || parts.launches) {
    live = { ...old };
    if (!live.tleFetched) live.tleFetched = old.fetched;       // until now the orbit file was always made together with the rest
    if (fresh) { for (const n of LIVE_FEEDS) Object.assign(live, parts[n]); live.fetched = stamp; }
    if (parts.launches) live.launches = parts.launches.launches;   // on its own, like the orbits: every row carries its own time and state
    if (parts.tle) live.tleFetched = stamp;                    // the orbit file has its own time: the page compares saved orbits against it
  }
  return { live, fresh, tle: parts.tle ? parts.tle.tleText : null, report };
}

async function fetchRaw(n, feed) {
  const r = await fetch(feed.url, { headers: { 'User-Agent': UA, Accept: '*/*', Origin: 'https://example.org' }, signal: AbortSignal.timeout(30000) });
  console.log(n.padEnd(9), 'may be read by browsers from any site:', r.headers.get('access-control-allow-origin') === '*' ? 'yes' : 'NOT SAID (' + r.headers.get('access-control-allow-origin') + ')');   // the page also asks each source itself
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return feed.text ? r.text() : r.json();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const web = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web'));
  const file = path.join(web, 'data', 'live.json');
  const old = JSON.parse(await readFile(file, 'utf8'));
  const { live, fresh, tle, report } = await buildSnapshot(old, fetchRaw);
  for (const [n, r] of Object.entries(report)) console.log(n.padEnd(7), r);
  if (live && live.launches) console.log('launches:', live.launches.map(l => `${new Date(l.t).toISOString().slice(0, 16)} ${l.name} | ${l.goal} [${l.status}] ${l.orbit} ${l.cospar} ${l.stages.map(s => `${s.serial}>${s.at}(${s.lat},${s.lon},${s.km}km)`).join('+')}`).join('\n  '));
  if (live) await writeFile(file, JSON.stringify(live));
  if (fresh) console.log(`live.json written: ${live.quakes.length} earthquakes, ${live.events.length} events, at ${live.fetched}`);
  else console.log('live.json data left as it was (from ' + old.fetched + '): not every feed answered');
  if (tle) { await writeFile(path.join(web, 'data', 'active.txt'), tle);
    const all = parseOrbits(tle); console.log(`active.txt written: ${all.length} objects; station craft: ${all.map(o => craftName(o.name) && `${o.name} (${o.id})`).filter(Boolean).join(', ') || 'none'}`); }
  else console.log('active.txt left as it was');
  process.exit(fresh && tle ? 0 : 1);
}
