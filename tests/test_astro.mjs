// Sun and Moon positions against known moments. Run: node --test tests/test_astro.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { astro, phaseName } from '../web/core/astro.js';
import { gcDist, wrap } from '../web/core/math.js';

test('the Sun is over the equator at the March 2024 equinox', () => {
  const a = astro(Date.UTC(2024, 2, 20, 3, 6));
  assert.ok(Math.abs(a.subLat) < 0.05, 'sub-solar latitude ' + a.subLat);
});
test('the Sun is over the Tropic of Cancer at the June 2024 solstice', () => {
  const a = astro(Date.UTC(2024, 5, 20, 20, 51));
  assert.ok(Math.abs(a.subLat - 23.44) < 0.05, 'sub-solar latitude ' + a.subLat);
});
test('the Sun is near the Greenwich meridian at 12:00 UTC', () => {
  const a = astro(Date.UTC(2024, 3, 15, 12, 0));       // equation of time is about zero in mid April
  assert.ok(Math.abs(a.subLon) < 0.5, 'sub-solar longitude ' + a.subLon);
});
test('the Moon is full on 2024-04-23 and new on 2024-04-08', () => {
  assert.ok(astro(Date.UTC(2024, 3, 23, 23, 49)).illum > 0.99);
  assert.ok(astro(Date.UTC(2024, 3, 8, 18, 21)).illum < 0.01);
  assert.equal(phaseName(1, true), 'Full moon');
  assert.equal(phaseName(0.5, true), 'First quarter');
  assert.equal(phaseName(0.3, false), 'Waning crescent');
});
test('the Moon is 356,000 to 407,000 km away', () => {
  for (let i = 0; i < 60; i++) { const d = astro(Date.UTC(2024, 0, 1) + i * 864e5).mDist; assert.ok(d > 355000 && d < 408000, String(d)); }
});
test('distance and longitude wrapping', () => {
  assert.ok(Math.abs(gcDist(51.51, -0.13, 40.71, -74.01) - 5570) < 30);    // London to New York
  assert.equal(wrap(190), -170); assert.equal(wrap(-190), 170);
});
