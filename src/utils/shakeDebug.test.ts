// The shake diagnostic (?shake-debug): what the phone's sensor reports and why a shake may be blocked. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSampleLog } from './shakeDebug.ts';
import { canShakeRollReason, createShakeGesture, createShakeHandler } from './shakeGesture.ts';

test('the sample log reports samples per second, the last force and the peak of the last second', () => {
  const log = createSampleLog();
  for (let i = 0; i < 30; i++) log.push(i * 50, i === 5 ? 31 : 4); // 20 samples a second
  const stats = log.stats(29 * 50);
  assert.equal(stats.hz, 20);
  assert.equal(stats.force, 4);
  assert.equal(stats.peak, 4, 'the 31 came 1200 ms ago, outside the last second');
  log.push(29 * 50 + 10, 25);
  assert.equal(log.stats(29 * 50 + 10).peak, 25);
});

test('an empty log, or one gone silent, reports zero samples a second', () => {
  const log = createSampleLog();
  assert.deepEqual(log.stats(1000), { hz: 0, force: 0, peak: 0 });
  log.push(0, 9);
  assert.equal(log.stats(5000).hz, 0);
});

test('the reason a shake cannot roll names the first thing in the way', () => {
  assert.equal(canShakeRollReason('table', false, '1d20'), 'ok');
  assert.equal(canShakeRollReason('history', false, '1d20'), 'view');
  assert.equal(canShakeRollReason('table', true, '1d20'), 'rolling');
  assert.equal(canShakeRollReason('table', false, ''), 'notation');
  assert.equal(canShakeRollReason('table', false, '41d6'), 'notation');
});

test('the gesture and the handler tell how many jolts are counted and whether dice are held', () => {
  const g = createShakeGesture();
  assert.equal(g.jolts(), 0);
  g(20, 0, true);
  g(0, 50, true);
  g(20, 100, true);
  assert.equal(g.jolts(), 2);
  const handle = createShakeHandler(() => {}, () => {}, () => true);
  assert.equal(handle.active(), false);
  for (const t of [0, 110, 220, 330]) {
    handle(20, t, 0, 0);
    handle(0, t + 50, 0, 0);
  }
  handle(20, 440, 0, 0);
  assert.equal(handle.active(), true);
  assert.ok(handle.jolts() >= 4, 'the four jolts that started it are still counted while it lasts');
});
