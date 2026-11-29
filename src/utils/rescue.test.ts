// The safety net for dice that get through the box (many held dice shaken together). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rescue } from './framing.ts';

const arena = { w: 7, h: 8 };
const at = (x: number, y: number, z: number) => ({ x, y, z });

test('a die inside the box, or only pressing into a side of it, is left alone', () => {
  assert.equal(rescue(at(0, 1, 0), arena, 2.4), null);
  assert.equal(rescue(at(3.5 + 0.7, 1, 0), arena, 2.4), null);
  assert.equal(rescue(at(0, -0.7, -4.7), arena, 2.4), null);
  assert.equal(rescue(at(0, 3.1, 0), arena, 2.4), null);
});

test('a die well past a wall, the floor or the lid comes back inside', () => {
  assert.deepEqual(rescue(at(4.3, 1, 0), arena, 2.4), at(2.7, 1, 0));
  assert.deepEqual(rescue(at(-9, 1, 0), arena, 2.4), at(-2.7, 1, 0));
  assert.deepEqual(rescue(at(1, 1, -4.8), arena, 2.4), at(1, 1, -3.2));
  assert.deepEqual(rescue(at(1, -30, 4.8), arena, 2.4), at(1, 0.8, 3.2));
  assert.deepEqual(rescue(at(1, 3.2, 2), arena, 2.4), at(1, 2.4 - 0.8, 2));
});

test('the height limit is the one of the moment: low while held, high once thrown', () => {
  assert.equal(rescue(at(0, 5, 0), arena, 6.5), null);
  assert.ok(rescue(at(0, 5, 0), arena, 2.4));
});
