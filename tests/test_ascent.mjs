// The simulated launch paths. Run: node --test tests/test_ascent.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ascentPath, boosterPath, downrange, guessAzimuth } from '../web/core/ascent.js';
const place = p => { const r = Math.hypot(...p); return { lat: Math.asin(p[1] / r) * 180 / Math.PI, lon: Math.atan2(-p[2], p[0]) * 180 / Math.PI, up: (r - 1) * 6371 }; };
const cape = { lat: 28.56, lon: -80.58, orbit: 'LEO', goal: '' }, near = (a, b, d) => assert.ok(Math.abs(a - b) < d, `${a} is not near ${b}`);

test('a point downrange lies in the right direction at the right distance', () => {
  const n = place(downrange(10, 20, 0, 1111.95)), e = place(downrange(0, 20, 90, 1111.95)); near(n.lat, 20, 0.01); near(n.lon, 20, 0.01); near(e.lon, 30, 0.01); near(e.lat, 0, 0.01);
});
test('the climb starts at the pad and ends in orbit, always going up or level', () => {
  const p = ascentPath(cape, 45), a = place(p[0].p), z = place(p.at(-1).p);
  near(a.lat, cape.lat, 0.01); near(a.lon, cape.lon, 0.01); near(z.up, 205, 15); assert.ok(z.lat > 30 && z.lon > -60);
  p.slice(1).forEach((q, i) => { assert.ok(q.t > p[i].t); assert.ok(Math.hypot(...q.p) >= Math.hypot(...p[i].p) - 1e-9); });
});
test('a booster leaves the climb where the stages part and comes down at its landing place', () => {
  const climb = ascentPath(cape, 45), sea = boosterPath(cape, 45, { sea: 1, km: 600 }), land = boosterPath(cape, 45, { sea: 0, lat: 28.49, lon: -80.54 });
  const part = climb.find(q => q.t === 150); for (const b of [sea, land]) for (let i = 0; i < 3; i++) near(b[0].p[i], part.p[i], 2e-3);
  const s = place(sea.at(-1).p), want = place(downrange(cape.lat, cape.lon, 45, 600)); near(s.lat, want.lat, 0.05); near(s.lon, want.lon, 0.05); near(s.up, 12.7, 1);
  const l = place(land.at(-1).p); near(l.lat, 28.49, 0.01); near(l.lon, -80.54, 0.01); assert.ok(Math.max(...sea.map(q => place(q.p).up)) > 100);
});
test('before the payload is catalogued a direction is given only where the orbit fixes it', () => {
  near(guessAzimuth({ ...cape, goal: 'Dragon CRS-2 SpX-34 to the International Space Station' }), 45, 1);
  near(guessAzimuth({ ...cape, lat: 34.63, orbit: 'SSO' }), 189, 1.5); near(guessAzimuth({ ...cape, orbit: 'GTO' }), 90, 0.01); assert.equal(guessAzimuth(cape), null);
});
