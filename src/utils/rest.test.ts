// When a resting die is read or thrown again. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldReroll } from './rest.ts';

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
