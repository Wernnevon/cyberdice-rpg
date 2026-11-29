// When a resting die is read or thrown again. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMoving, shouldReread, shouldReroll } from './rest.ts';

test('a die resting flat is read', () => {
  assert.equal(shouldReroll(1, 0), false);
  assert.equal(shouldReroll(0.95, 0), false);
});

test('a cocked die is thrown again the first time', () => {
  assert.equal(shouldReroll(0.949, 0), true);
  assert.equal(shouldReroll(0.6, 0), true);
});

test('a die already thrown again is read even if cocked, so a crowded table cannot loop', () => {
  assert.equal(shouldReroll(0.6, 1), false);
  assert.equal(shouldReroll(0.6, 2), false);
});

test('a die is at rest only when both its speed and its spin are low', () => {
  assert.equal(isMoving(0.099, 0.199), false);
  assert.equal(isMoving(0.1, 0), true);
  assert.equal(isMoving(0, 0.2), true);
});

test('a read die that moves again is read again, while the result is still open', () => {
  assert.equal(shouldReread({ open: true, timedOut: false, moving: true }), true);
  assert.equal(shouldReread({ open: true, timedOut: false, moving: false }), false);
  assert.equal(shouldReread({ open: false, timedOut: false, moving: true }), false, 'the result on screen never changes');
  assert.equal(shouldReread({ open: true, timedOut: true, moving: true }), false, 'after the fallback nothing may be left unread');
});

test('once every die is read, a die that moved is not thrown again', () => {
  assert.equal(shouldReroll(0.6, 0, false), false);
  assert.equal(shouldReroll(0.6, 0, true), true);
});
