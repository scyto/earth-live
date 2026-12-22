// The shipped space station model. Run: node --test tests/test_models.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the station model is whole, the right size and the right way round', () => {
  const b = readFileSync(new URL('../web/models/iss.bin', import.meta.url)), n = b.readUInt32LE(0), k = b.readUInt32LE(4), step = b.readFloatLE(8);
  assert.equal(b.length, 12 + n * 12 + k * 2); assert.equal(k % 3, 0); assert.ok(b.length < 3e5, 'too heavy: ' + b.length);
  const P = Array.from({ length: n }, (_, i) => [0, 1, 2].map(a => b.readInt16LE(12 + i * 8 + a * 2) * step));
  for (let i = 0; i < k; i++) assert.ok(b.readUInt16LE(12 + n * 12 + i * 2) < n);
  const span = a => Math.max(...P.map(p => p[a])) - Math.min(...P.map(p => p[a])); assert.ok(Math.abs(span(2) - 108.5) < 0.2);
  // Ahead of the truss, below it, Japan's laboratory with its outside platform reaches further to port than Europe's does to starboard.
  // The source file is mirrored, so this fails if the model is ever built without turning it back.
  const front = P.filter(p => p[0] > 9 && p[0] < 17 && Math.abs(p[2]) < 25).map(p => p[2]); assert.ok(-Math.min(...front) > Math.max(...front) + 5, `port ${-Math.min(...front)}, starboard ${Math.max(...front)}`);
});
