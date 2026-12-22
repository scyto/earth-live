// The snapshot builder. Run: node --test tests/test_snapshot.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot, LIVE_FEEDS } from '../tools/build_snapshot.mjs';

const oval = []; for (let lon = 0; lon < 360; lon++) for (let lat = -90; lat <= 90; lat++) oval.push([lon, lat, lat === 67 ? 40 : 0]);
const tle = Array.from({ length: 1200 }, (_, i) => `SAT ${i}\n1 ${i}\n2 ${i}`).join('\n');
const RAW = {
  quakes: { metadata: { generated: 1 }, features: [{ id: 'a1', properties: { mag: 5.04, time: 1000, place: 'Somewhere', types: ',shakemap,' }, geometry: { coordinates: [10, 20, 30] } }] },
  aurora: { 'Observation Time': 'o', 'Forecast Time': '2026-01-01T00:00:00Z', coordinates: oval },
  kp: [['time_tag', 'Kp'], ['2026-01-01 00:00:00', '3.33']],
  wind: [{ proton_speed: '455', time_tag: 't' }],
  gdacs: { features: [{ geometry: { type: 'Point', coordinates: [1, 2] }, properties: { eventtype: 'FL', name: 'Flood', alertlevel: 'Green' } }] },
  launches: { results: [{ id: 'x', name: 'Rocket | Payload', net: '2026-05-31T10:00:00Z', status: { abbrev: 'Success' }, pad: { name: 'P', latitude: 28.5, longitude: -80.5, location: { name: 'Cape, USA' } } }] },
  tle,
};
const old = { fetched: '2020-01-01T00:00:00Z', quakes: [[0, 0, 0, 1, 1, 'old', '', 0]], wind_gfs: 'kept', storms: [] };
const now = new Date('2026-06-01T12:00:00.123Z');

test('every feed answers: a complete new snapshot, other keys kept', async () => {
  const { live, fresh, tle: t, report } = await buildSnapshot(old, async n => RAW[n], now);
  assert.ok(fresh); assert.equal(live.fetched, '2026-06-01T12:00:00Z'); assert.equal(live.tleFetched, '2026-06-01T12:00:00Z');
  assert.deepEqual(live.quakes[0], [10, 20, 30, 5, 1000, 'Somewhere', '', 0, 'a1', 1]);   // the page's 10-field row
  assert.equal(live.wind.proton_speed, 455); assert.equal(live.kp[0][1], 3.33); assert.equal(live.events.length, 1);
  assert.equal(live.aurora.grid.length, 360 * 181); assert.equal(live.wind_gfs, 'kept');
  assert.equal(live.launches.length, 1); assert.equal(t, tle); assert.ok(Object.values(report).every(r => r === 'ok'));
});
for (const down of LIVE_FEEDS) test(`${down} does not answer: the data and its time stay, only the orbit time moves`, async () => {
  const { live, fresh, tle: t, report } = await buildSnapshot(old, async n => { if (n === down) throw new Error('HTTP 503'); return RAW[n]; }, now);
  assert.equal(fresh, false); assert.equal(t, tle); assert.match(report[down], /HTTP 503/);
  assert.equal(live.fetched, old.fetched); assert.deepEqual(live.quakes, old.quakes); assert.equal(live.tleFetched, '2026-06-01T12:00:00Z');
});
test('a reply that is not the feed counts as no answer', async () => {
  const { fresh } = await buildSnapshot(old, async n => n === 'wind' ? { error: 'unavailable' } : RAW[n], now);
  assert.equal(fresh, false);
});
test('orbits fail on their own: the data is new, the orbit file and its time are not', async () => {
  const { live, fresh, tle: t } = await buildSnapshot(old, async n => n === 'tle' ? 'not orbits' : RAW[n], now);
  assert.ok(fresh); assert.equal(t, null); assert.equal(live.fetched, '2026-06-01T12:00:00Z');
  assert.equal(live.tleFetched, old.fetched);   // so orbits a browser saved after the old file was made still win over it
});
test('nothing answers: nothing to write', async () => {
  const { live, fresh, tle: t } = await buildSnapshot(old, async () => { throw new Error('offline'); }, now);
  assert.equal(live, null); assert.equal(fresh, false); assert.equal(t, null);
});
