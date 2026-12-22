// Reading the orbit file, old format and new. Run: node --test tests/test_orbits.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { STATIONS, craftName, parseOrbits } from '../web/orbits.js';
const satellite = createRequire(import.meta.url)('../web/lib/satellite.min.js');

const HEAD = 'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT';
const old = parseOrbits(readFileSync(new URL('../web/data/active.txt', import.meta.url), 'utf8'));
const exp = s => Number(`${s[0] === '-' ? '-' : ''}.${s.slice(1, 6)}e${s.slice(6)}`);   // " 12345-3"
function csvOf({ name, l1, l2 }, id) {   // the same orbit as CelesTrak writes it in CSV
  const days = +l1.slice(20, 32), t = Date.UTC(2000 + +l1.slice(18, 20), 0, 0) * 1000 + Math.round(days * 864e8);   // microseconds
  const iso = new Date(Math.floor(t / 1000)).toISOString().slice(0, 23) + String(t % 1000).padStart(3, '0');
  return [name, `20${l1.slice(9, 11)}-${l1.slice(11, 17).trim()}`, iso, +l2.slice(52, 63), '.' + l2.slice(26, 33), +l2.slice(8, 16), +l2.slice(17, 25), +l2.slice(34, 42), +l2.slice(43, 51), 0, 'U', id ?? +l1.slice(2, 7), 999, 1, exp(l1.slice(53, 61)), +l1.slice(33, 43).replace(' ', ''), exp(l1.slice(44, 52))].join(',');
}
test('an orbit read from CSV puts the satellite where the old format did', () => {
  const some = old.filter((o, i) => i % 150 === 0 || o.id === STATIONS[0].id || o.id === STATIONS[1].id);
  const back = parseOrbits([HEAD, ...some.map(o => csvOf(o))].join('\r\n') + '\r\n'); assert.equal(back.length, some.length);
  let compared = 0;
  some.forEach((o, i) => {
    assert.equal(back[i].id, o.id); assert.equal(back[i].l1.length, 69); assert.equal(back[i].l2.length, 69);
    const a = satellite.twoline2satrec(o.l1, o.l2), b = satellite.twoline2satrec(back[i].l1, back[i].l2);
    for (const min of [0, 1440]) {
      const p = satellite.sgp4(a, min).position, q = satellite.sgp4(b, min).position; if (!p) continue;
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 0.5, `${o.name}: ${Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)} km apart after ${min} minutes`); compared++;
    }
  });
  assert.ok(compared > 100);
});
test('catalogue numbers above 99999 are read, and bad rows are left out', () => {
  const iss = old.find(o => o.id === '25544');
  const r = parseOrbits([HEAD, csvOf({ ...iss, name: 'CREW DRAGON 13' }, 101234), 'BROKEN,2026-001A,never,,,,,,,,,1,,,,,', csvOf({ ...iss, name: '"NAME, WITH COMMA"' }, 101235)].join('\n'));
  assert.deepEqual(r.map(o => [o.name, o.id]), [['CREW DRAGON 13', '101234'], ['NAME, WITH COMMA', '101235']]);
  assert.equal(satellite.twoline2satrec(r[0].l1, r[0].l2).error, 0);
});
test('ships are told from their debris and rocket stages', () => {
  assert.deepEqual(['PROGRESS-MS 34', 'SOYUZ-MS 29', 'TIANZHOU-10', 'SZ-22 MODULE', 'SHENZHOU-24 (SZ-24)', 'CREW DRAGON 13', 'CYGNUS NG-25', 'SOYUZ-MS 29 R/B', 'ISS OBJECT YM', 'STARLINK-1234', 'HTV-X2'].map(craftName),
    ['Progress MS-34', 'Soyuz MS-29', 'Tianzhou-10', '', 'Shenzhou-24', 'Crew Dragon 13', 'Cygnus NG-25', '', '', '', 'HTV-X2']);
});
