// The feed converters (web/feeds.js): the one place where raw feeds become what the page draws.   node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEEDS } from '../web/feeds.js';

test('earthquakes: rounding, order, missing magnitudes, ShakeMap flag', () => {
  const raw = { metadata: { generated: 1700000000000 }, features: [
    { id: 'us1', properties: { mag: 4.25, time: 2, place: 'A', alert: null, tsunami: 0, types: ',origin,shakemap,' }, geometry: { coordinates: [10.12345, -20.5, 33.33] } },
    { id: 'us2', properties: { mag: null, time: 3, place: 'no magnitude', types: '' }, geometry: { coordinates: [0, 0, 0] } },
    { id: 'us3', properties: { mag: 6.85, time: 5, place: null, alert: 'red', tsunami: 1, types: ',origin,' }, geometry: { coordinates: [1, 2, null] } }] };
  assert.deepEqual(FEEDS.quakes.conv(raw), { quakesFetched: 1700000000000,
    quakes: [[1, 2, 0, 6.9, 5, '', 'red', 1, 'us3', 0], [10.123, -20.5, 33.3, 4.3, 2, 'A', '', 0, 'us1', 1]] });
});

test('Kp index: both shapes the feed has had', () => {
  const want = { kp: [['t1', 2.33], ['t2', 3]] };
  assert.deepEqual(FEEDS.kp.conv([['time_tag', 'Kp', 'x'], ['t1', '2.33', ''], ['t2', '3.00', '']]), want);
  assert.deepEqual(FEEDS.kp.conv([{ time_tag: 't1', Kp: 2.33 }, { time_tag: 't2', Kp: 3 }]), want);
  assert.throws(() => FEEDS.kp.conv([]));
});

test('solar wind: both shapes, rounded half up', () => {
  assert.deepEqual(FEEDS.wind.conv([{ proton_speed: '298.5', time_tag: 't' }]), { wind: { proton_speed: 299, time_tag: 't' } });
  assert.deepEqual(FEEDS.wind.conv({ WindSpeed: '412', TimeStamp: 't' }), { wind: { proton_speed: 412, time_tag: 't' } });
  assert.throws(() => FEEDS.wind.conv({ nothing: 1 }));
});

test('natural events: earthquakes and area shapes are left out', () => {
  const g = { features: [
    { properties: { eventtype: 'TC', name: 'Storm', alertlevel: 'Orange', fromdate: 'a', todate: 'b' }, geometry: { type: 'Point', coordinates: [1.23456, 2] } },
    { properties: { eventtype: 'EQ', name: 'quake' }, geometry: { type: 'Point', coordinates: [0, 0] } },
    { properties: { eventtype: 'FL', name: 'area' }, geometry: { type: 'Polygon', coordinates: [] } }] };
  assert.deepEqual(FEEDS.gdacs.conv(g), { events: [['TC', 'Storm', 'Orange', 1.235, 2, 'a', 'b']] });
});

test('aurora: one value per degree, out-of-range points ignored', () => {
  const { aurora } = FEEDS.aurora.conv({ 'Observation Time': 'o', 'Forecast Time': 'f', coordinates: [[0, -90, 5], [359, 90, 7], [360, 0, 9]] });
  assert.equal(aurora.grid.length, 360 * 181);
  assert.deepEqual([aurora.grid[0], aurora.grid[180 * 360 + 359], aurora.grid.reduce((a, b) => a + b, 0), aurora.obs, aurora.fc], [5, 7, 12, 'o', 'f']);
});

test('orbits: the shipped file passes, a short or wrong reply is refused', () => {
  const text = readFileSync(new URL('../web/data/active.txt', import.meta.url), 'utf8');
  assert.equal(FEEDS.tle.conv(text).tleText, text);
  assert.throws(() => FEEDS.tle.conv('<html>rate limited</html>'));
});

test('launches: the pad, the moment, the result and each booster that tried to land', () => {
  const l = { id: 'a', name: 'Falcon 9 Block 5 | Starlink Group 1-1', net: '2026-12-21T10:00:00Z', net_precision: { abbrev: 'SEC' }, status: { abbrev: 'Success' }, launch_designator: '2026-300',
    launch_service_provider: { name: 'SpaceX' }, mission: { name: 'Starlink Group 1-1', orbit: { abbrev: 'LEO' } }, pad: { name: 'SLC-40', latitude: '28.56194122', longitude: -80.577, location: { name: 'Cape Canaveral SFS, FL, USA' } },
    rocket: { configuration: { name: 'Falcon 9' }, launcher_stage: [{ launcher: { serial_number: 'B1093' }, landing: { attempt: true, success: true, downrange_distance: 574, type: { abbrev: 'ASDS' }, landing_location: { abbrev: 'OCISLY', latitude: null, longitude: null } } }] } };
  const { launches } = FEEDS.launches.conv({ results: [l, { ...l, pad: null }, { ...l, rocket: null, mission: null, net_precision: { abbrev: 'M' }, name: 'Kinetica 1 | Unknown' }] });
  assert.equal(launches.length, 2); const [a, b] = launches;
  assert.deepEqual([a.name, a.goal, a.site, a.lat, a.lon, a.orbit, a.cospar, a.rough, a.t], ['Falcon 9', 'Starlink Group 1-1', 'Cape Canaveral SFS', 28.562, -80.577, 'LEO', '2026-300', 0, Date.UTC(2026, 11, 21, 10)]);
  assert.deepEqual(a.stages, [{ serial: 'B1093', tried: 1, ok: true, sea: 1, at: 'OCISLY', lat: null, lon: null, km: 574 }]);
  assert.deepEqual([b.name, b.goal, b.rough, b.stages.length], ['Kinetica 1', 'Unknown', 1, 0]);
  assert.throws(() => FEEDS.launches.conv({ detail: 'Request was throttled.' }));
  assert.match(FEEDS.launches.url, /net__gte=\d{4}-\d\d-\d\dT\d\d:00:00Z&net__lte=/);
});

test('every feed says where it lives and how often to ask', () => {
  for (const [name, f] of Object.entries(FEEDS)) { assert.match(f.url, /^https:\/\//, name); assert.ok(f.every >= 60, name); assert.equal(typeof f.conv, 'function', name); }
});
