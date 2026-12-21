// The star names and the constellation map in web/data/skynames.json, checked against well-known stars.
//   node --test tests/test_skynames.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const d = JSON.parse(fs.readFileSync(new URL('../web/data/skynames.json', import.meta.url)));
const stars = JSON.parse(fs.readFileSync(new URL('../web/data/stars.json', import.meta.url)));
const cols = Math.round(360 / d.step);
const cell = (ra, dec) => {   // the same look-up web/ui/skyhover.js does
  const row = d.grid[Math.min(d.grid.length - 1, Math.floor((90 - dec) / d.step))]; let c = Math.min(cols - 1, Math.floor(((ra % 360) + 360) % 360 / d.step));
  for (let i = 0; i < row.length; i += 2) { if (c < row[i + 1]) return d.con[row[i]][1]; c -= row[i + 1]; }
};

test('every row of the map covers the whole circle and names a real constellation', () => {
  assert.equal(d.con.length, 88);
  assert.equal(d.grid.length, Math.round(180 / d.step));
  for (const row of d.grid) {
    let n = 0; for (let i = 0; i < row.length; i += 2) { assert.ok(row[i] >= 0 && row[i] < 88); n += row[i + 1]; }
    assert.equal(n, cols);
  }
});

test('well-known stars carry their names and sit in their constellations', () => {
  const want = { Sirius: ['α CMa', 'Canis Major'], Polaris: ['α UMi', 'Ursa Minor'], Betelgeuse: ['α Ori', 'Orion'], Vega: ['α Lyr', 'Lyra'], Acrux: ['α1 Cru', 'Crux'], Antares: ['α Sco', 'Scorpius'] };
  for (const [name, [desig, con]] of Object.entries(want)) {
    const s = d.stars.find(x => x[1] === name);
    assert.ok(s, `${name} is missing`);
    assert.equal(s[2], desig);
    assert.equal(cell(stars[s[0] * 4], stars[s[0] * 4 + 1]), con, `${name} should be in ${con}`);
  }
});

test('the celestial poles and the wrap at 0 h land in the right constellations', () => {
  assert.equal(cell(10, 89.9), 'Ursa Minor');
  assert.equal(cell(200, -89.9), 'Octans');
  assert.equal(cell(0.1, 40), 'Andromeda'); assert.equal(cell(359.9, 40), 'Andromeda');
});
