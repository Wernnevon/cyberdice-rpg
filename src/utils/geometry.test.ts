import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Quaternion, Vector3 } from 'three';
import { atlasSize, drawAtlas, getDie, randomQuaternion, readValue, type Atlas } from './geometry.ts';
import { themeStore } from './themeStore.ts';
import { THEMES } from './themes.ts';

test('C18 geometry does not depend on the theme', () => {
  assert.equal(getDie.length, 2); // sides and role only: no theme argument
  const dice = [[4], [6], [8], [10], [12], [20], [10, 'tens'], [10, 'units']] as const;
  for (const [sides, role] of dice) {
    const def = getDie(sides, role);
    assert.equal(getDie(sides, role).geometry, def.geometry);
    assert.ok(!('color' in def));
  }

  // switching theme keeps every shape, face position, and the value a resting die reads
  const rotations = [[0, 0, 0], [1, 0.3, 2], [2.5, 4, 0.7]].map(([x, y, z]) => new Quaternion().setFromEuler(new Euler(x, y, z)));
  const snapshot = () =>
    dice.map(([sides, role]) => {
      const def = getDie(sides, role);
      return {
        def,
        geometry: def.geometry,
        data: JSON.stringify([Array.from(def.hull), def.readouts, def.labels, rotations.map((q) => readValue(def, q))]),
      };
    });
  const initial = themeStore.get();
  const before = snapshot();
  try {
    for (const { id } of THEMES) {
      themeStore.set(id);
      assert.equal(themeStore.get(), id);
      snapshot().forEach((after, i) => {
        assert.equal(after.def, before[i].def);
        assert.equal(after.geometry, before[i].geometry);
        assert.equal(after.data, before[i].data, `die ${dice[i]} changed under ${id}`);
      });
    }
  } finally {
    themeStore.set(initial);
  }
});

test('C33 every face has uvs in range', () => {
  const dice = [[4], [6], [8], [10], [12], [20], [10, 'tens'], [10, 'units']] as const;
  for (const [sides, role] of dice) {
    const { geometry } = getDie(sides, role);
    const uv = geometry.getAttribute('uv');
    assert.equal(uv.count, geometry.getAttribute('position').count);
    for (const n of uv.array) assert.ok(n >= 0 && n <= 1, `d${sides} uv ${n}`);
    // each triangle covers a real area of the texture
    for (let i = 0; i < uv.count; i += 3) {
      const area = (uv.getX(i + 1) - uv.getX(i)) * (uv.getY(i + 2) - uv.getY(i)) - (uv.getX(i + 2) - uv.getX(i)) * (uv.getY(i + 1) - uv.getY(i));
      assert.ok(area > 0.01, `d${sides} triangle ${i / 3} area ${area}`);
    }
  }
});

/** Draws the atlas on a canvas that records where each text lands: text -> top-left of its 128px square. */
function drawnAt(atlas: Atlas) {
  const at = new Map<string, [number, number]>();
  const stack: [number, number][] = [];
  let origin: [number, number] = [0, 0];
  const ctx = {
    save: () => stack.push(origin),
    restore: () => (origin = stack.pop()!),
    translate: (x: number, y: number) => (origin = [origin[0] + x, origin[1] + y]),
    fillText: (text: string) => at.set(text, origin),
    clearRect() {}, beginPath() {}, rect() {}, clip() {}, strokeText() {},
  };
  drawAtlas({ ...atlasSize(atlas), getContext: () => ctx } as unknown as HTMLCanvasElement, atlas, THEMES[0]);
  return at;
}

test('numbers keep a transparent margin in the atlas, so a shrunk texture does not bleed a neighbor in', () => {
  for (const sides of [4, 6, 8, 10, 12, 20] as const) {
    const { atlas } = getDie(sides);
    const { width, height } = atlasSize(atlas);
    const squares = [...drawnAt(atlas).values()];
    assert.equal(squares.length, atlas.texts.length, `d${sides}`);
    for (const [i, [x, y]] of squares.entries()) {
      assert.ok(x >= 16 && y >= 16 && x + 128 <= width - 16 && y + 128 <= height - 16, `d${sides} text ${i} touches the border`);
      for (const [ox, oy] of squares.slice(i + 1)) {
        const gap = Math.max(Math.abs(x - ox), Math.abs(y - oy)) - 128;
        assert.ok(gap >= 32, `d${sides} squares ${gap}px apart`);
      }
    }
  }
});

test('all numbers of a die are one geometry, each where its label says', () => {
  const dice = [[4], [6], [8], [10], [12], [20], [10, 'tens'], [10, 'units']] as const;
  for (const [sides, role] of dice) {
    const { labels, labelGeometry, atlas } = getDie(sides, role);
    const name = `d${sides}${role ?? ''}`;
    const pos = labelGeometry.getAttribute('position');
    const uv = labelGeometry.getAttribute('uv');
    assert.equal(pos.count, labels.length * 4, name);
    assert.equal(labelGeometry.index!.count, labels.length * 6, name);

    // the atlas holds each text once, in a grid big enough for all of them
    assert.deepEqual([...atlas.texts].sort(), [...new Set(labels.map((l) => l.text))].sort(), name);
    assert.ok(atlas.cols * atlas.rows >= atlas.texts.length, name);

    labels.forEach((l, i) => {
      // PlaneGeometry corner order: top-left, top-right, bottom-left, bottom-right
      const corner = (x: number, y: number) => new Vector3((x * l.size) / 2, (y * l.size) / 2, 0).applyQuaternion(l.quaternion).add(l.position);
      [corner(-1, 1), corner(1, 1), corner(-1, -1), corner(1, -1)].forEach((expected, j) => {
        const actual = new Vector3().fromBufferAttribute(pos, i * 4 + j);
        assert.ok(actual.distanceTo(expected) < 1e-5, `${name} label ${i} corner ${j}`);
      });

      // its uvs show exactly the 128px square where its own text is drawn, upright (canvas row 0 is at v = 1)
      const { width, height } = atlasSize(atlas);
      const [x, y] = drawnAt(atlas).get(l.text)!;
      [[x, y], [x + 128, y], [x, y + 128], [x + 128, y + 128]].forEach(([px, py], j) => {
        const [atX, atY] = [uv.getX(i * 4 + j) * width, (1 - uv.getY(i * 4 + j)) * height];
        assert.ok(Math.abs(atX - px) < 1e-3 && Math.abs(atY - py) < 1e-3, `${name} label ${i} uv ${j}: ${atX},${atY}`);
      });
    });
  }
});

test('SHA-06.7 randomQuaternion is a unit quaternion, uniform over orientations', () => {
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const def = getDie(20);
  const n = 20000;
  const counts = new Array(20).fill(0);
  let w2 = 0;
  for (let i = 0; i < n; i++) {
    const [x, y, z, w] = randomQuaternion(random);
    assert.ok(Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-9);
    w2 += w * w;
    counts[readValue(def, { x, y, z, w }).value - 1]++;
  }
  assert.ok(Math.abs(w2 / n - 0.25) < 0.01); // uniform on the 3-sphere: each component averages 1/4 squared
  const chi2 = counts.reduce((s, o) => s + (o - n / 20) ** 2 / (n / 20), 0);
  assert.ok(chi2 < 43.8, `chi2 ${chi2}`); // df 19, p = 0.001
});
