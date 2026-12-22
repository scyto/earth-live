// Tiangong, Dragon and Soyuz as simple shapes, in metres, built from published dimensions. Axes as in models/iss.bin:
// +x forward (for a ship: its docking end), +y away from the Earth, +z starboard. One mesh each, coloured by corner.
import * as THREE from 'three';

const WHITE = 0xe4e4de, GREY = 0x9b9da0, DARK = 0x24262b, CELLS = 0x1c2a4e, GOLD = 0xb08a45, GREEN = 0x5d6552;
// Collects parts into one geometry without shared corners: the shader finds each face's direction itself.
function builder() {
  const pos = [], col = [], c = new THREE.Color();
  const add = (g, color, place) => {
    const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, m = new THREE.Matrix4(); if (place) m.compose(new THREE.Vector3(...(place.at || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.turn || [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
    const v = new THREE.Vector3(); c.set(color).convertLinearToSRGB();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    g.dispose(); if (n !== g) n.dispose();
  };
  return {
    // A body of revolution along x from [x, radius] pairs; place turns it to another axis.
    body: (profile, color, place, sides = 28) => { const g = new THREE.LatheGeometry(profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-3), x)), sides); g.rotateZ(-Math.PI / 2); add(g, color, place); },
    box: (size, color, at, turn) => add(new THREE.BoxGeometry(...size), color, { at, turn }),
    ball: (r, color, at) => add(new THREE.IcosahedronGeometry(r, 3), color, { at }),
    // A solar wing in the x-z plane from `from`, `long` metres along `axis` ('x' or 'z', signed), in `folds` panels with gaps.
    wing: (from, axis, sign, long, wide, folds, color) => {
      const step = long / folds;
      for (let i = 0; i < folds; i++) { const o = sign * (i + .5) * step, size = axis === 'x' ? [step * .95, .06, wide] : [wide, .06, step * .95]; add(new THREE.BoxGeometry(...size), color, { at: axis === 'x' ? [from[0] + o, from[1], from[2]] : [from[0], from[1], from[2] + o] }); }
      add(new THREE.BoxGeometry(...(axis === 'x' ? [long, .16, .16] : [.16, .16, long])), GREY, { at: axis === 'x' ? [from[0] + sign * long / 2, from[1], from[2]] : [from[0], from[1], from[2] + sign * long / 2] });
    },
    done: () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; },
  };
}

// The T shape since 2022: Tianhe (16.6 m, 4.2 m across) along the flight direction with its docking hub in front, Wentian on the
// starboard and Mengtian on the port side (17.9 m each, 39 m together), each with wings about 55 m from tip to tip at the outer end.
export function tiangong() {
  const b = builder();
  b.ball(1.5, WHITE, [0, 0, 0]); b.body([[1.2, .9], [1.75, .75], [1.75, 0]], GREY); b.body([[1.2, .9], [1.75, .75], [1.75, 0]], GREY, { turn: [0, 0, -Math.PI / 2] });
  b.body([[-14.9, 0], [-14.9, .8], [-14.4, 1.4], [-13.6, 1.4], [-13.4, 2.1], [-7.9, 2.1], [-6.9, 1.4], [-1.1, 1.4], [-.8, 1.1]], WHITE);
  for (const x of [-12.9, -10.6, -8.4]) b.body([[x - .08, 2.13], [x + .08, 2.13]], GREY);
  for (const s of [-1, 1]) { b.wing([-5, 0, s * 1.8], 'z', s, 12.6, 4.6, 6, CELLS); b.box([.5, .5, .8], GREY, [-5, 0, s * 1.6]); }
  for (const s of [-1, 1]) {
    const place = { turn: [0, -s * Math.PI / 2, 0] };
    b.body([[1.3, .8], [1.9, 1.1], [2.5, 2.1], [11.4, 2.1], [12, 1.5], [15.6, 1.5], [16, 1.9], [16.9, 1.9], [16.9, 0]], WHITE, place);
    for (const x of [3, 6.9, 10.9]) b.body([[x - .08, 2.13], [x + .08, 2.13]], GREY, place);
    b.box([.9, .9, 2.4], GREY, [0, 0, s * 17.9]);
    for (const f of [-1, 1]) b.wing([f * .8, 0, s * 18.4], 'x', f, 26.8, 4.1, 14, CELLS);
  }
  b.box([.25, .25, 9], WHITE, [-9.5, 2.5, 0], [0, Math.PI / 2, 0]);   // the robot arm, folded along the core
  return b.done();
}

// Dragon 2: 8.1 m with its trunk, 4 m across, the nose cap swung open. The docking ring is at x = 0.
export function dragon() {
  const b = builder(), X = -3.9;   // where the capsule's base is
  b.body([[X, 0], [X, 1.8], [X + .3, 2], [X + .75, 1.98], [X + 3.05, 1.28], [X + 3.45, .85], [-.25, .8], [0, .72], [0, 0]], WHITE);
  b.body([[X - .12, 1.86], [X + .02, 1.86]], DARK);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; b.box([1.7, .5, .75], WHITE, [X + 1.35, Math.cos(a) * 1.82, Math.sin(a) * 1.82], [a, 0, 0]); }   // engine pods
  for (const a of [-.42, .42]) b.box([.45, .06, .42], DARK, [X + 2.35, Math.cos(a) * 1.52, Math.sin(a) * 1.52], [a, 0, -.3]);
  b.body([[0, .95], [.35, .85], [.62, .5], [.7, 0]], WHITE, { at: [-.6, 1.75, 0], turn: [0, 0, 1.75] });   // nose cap
  b.body([[X - 3.6, 1.83], [X - .1, 1.83]], WHITE); b.body([[X - 3.6, 0], [X - 3.6, 1.8]], DARK);
  for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * .42; b.box([3.2, .05, .74], CELLS, [X - 1.85, Math.cos(a) * 1.86, Math.sin(a) * 1.86], [a, 0, 0]); }   // half of the trunk is covered in solar cells
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; b.box([1.9, .95, .1], WHITE, [X - 2.6, Math.cos(a) * 2.25, Math.sin(a) * 2.25], [a, 0, 0]); }
  return b.done();
}

// Soyuz MS: 7.2 m long, 2.7 m across, 10.6 m between the tips of its wings. The docking ring is at x = 0.
export function soyuz() {
  const b = builder();
  b.body([[-.3, .62], [0, .55], [0, 0]], GREY);
  b.body([[-2.75, .75], [-2.6, .95], [-2.2, 1.1], [-1.5, 1.13], [-.9, 1.04], [-.5, .8], [-.25, .6]], GREEN);
  b.body([[-4.85, 1.08], [-4.4, 1.07], [-3.6, .98], [-3.1, .82], [-2.7, .62]], 0x77786f);
  b.body([[-7.2, 0], [-7.2, 1.3], [-6.7, 1.36], [-6.2, 1.18], [-5.95, 1.1], [-4.85, 1.1]], GREEN); b.body([[-7.05, 1.38], [-6.75, 1.38]], WHITE);
  b.body([[-7.45, .55], [-7.2, .35]], DARK);
  for (const s of [-1, 1]) { b.wing([-6, 0, s * 1.15], 'z', s, 4.15, 1.05, 4, CELLS); b.ball(.16, GOLD, [-5.2, s * 1.2, 0]); }
  b.box([.08, .7, .08], GREY, [-.9, 1.3, 0]); b.box([.5, .12, .5], WHITE, [-.9, 1.7, 0]);
  return b.done();
}
