// Derived from .specs/features/roll-benchmark/spec.md (BEN-01 AC 6, 11, 12). Run: npm test
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { runAll, runScenario, type Play } from './protocol.ts';
import { SCENARIOS, type Scenario } from './scenarios.ts';
import type { Sample } from './stats.ts';

const [first, second] = SCENARIOS;
const sample = (frameMs: number): Sample => ({ frames: [frameMs], durationMs: 100, drawCalls: 1, triangles: 1, readTimes: [100] });

/** What each launched roll does, in order: end with a frame time, or never end. */
type Script = { frameMs?: number; hidden?: boolean };

function fakePlay(script: (scenario: Scenario, call: number) => Script) {
  const log = { launched: [] as string[], cancelled: 0 };
  const play: Play = async (scenario) => {
    const { frameMs, hidden = false } = script(scenario, log.launched.length);
    log.launched.push(scenario.id);
    return {
      done: frameMs === undefined ? new Promise<Sample>(() => {}) : Promise.resolve(sample(frameMs)),
      wasHidden: () => hidden,
      cancel: () => log.cancelled++,
    };
  };
  return { play, log };
}

const flush = () => new Promise((r) => setImmediate(r));

test('BEN-01.6 discards the warm-up and records 3 rolls', async () => {
  // a slow warm-up must not reach the numbers
  const { play, log } = fakePlay((_, call) => ({ frameMs: [500, 10, 30, 20][call] }));
  const result = await runScenario(first, play);
  assert.equal(log.launched.length, 4);
  assert.equal(log.cancelled, 4);
  assert.equal(result.id, first.id);
  assert.equal(result.timedOut, false);
  assert.equal(result.status, 'pass');
  assert.equal(result.metrics?.p95, 20);
  assert.equal(result.metrics?.worst, 20);
});

test('BEN-01.10 a slow median fails the scenario', async () => {
  const { play } = fakePlay((_, call) => ({ frameMs: [10, 50, 10, 50][call] }));
  assert.equal((await runScenario(first, play)).status, 'fail');
});

test('BEN-01.11 fails a timed out scenario and continues', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { play, log } = fakePlay((s) => (s.id === first.id ? {} : { frameMs: 16 }));
  const seen: string[] = [];
  let results: Awaited<ReturnType<typeof runAll>> | undefined;
  const running = runAll([first, second], play, (r) => seen.push(r.id)).then((r) => (results = r));

  await flush();
  mock.timers.tick(19_999);
  await flush();
  assert.deepEqual(log.launched, [first.id], 'still waiting just before 20 s');
  mock.timers.tick(1);
  await running;

  assert.deepEqual(results?.[0], { id: first.id, status: 'fail', timedOut: true, metrics: null });
  assert.equal(results?.[1].status, 'pass');
  assert.deepEqual(seen, [first.id, second.id]);
  assert.deepEqual(log.launched, [first.id, ...Array(4).fill(second.id)]);
  assert.equal(log.cancelled, 5);
});

test('BEN-01.12 repeats a roll hidden midway', async () => {
  // call 2 is the second recorded roll: hidden, with a frame time that would fail the scenario
  const { play, log } = fakePlay((_, call) => (call === 2 ? { frameMs: 900, hidden: true } : { frameMs: 16 }));
  const result = await runScenario(first, play);
  assert.equal(log.launched.length, 5);
  assert.equal(result.status, 'pass');
  assert.equal(result.metrics?.worst, 16);
});

test('BEN-01.12 a hidden roll that never ends is repeated, not timed out', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { play, log } = fakePlay((_, call) => (call === 1 ? { hidden: true } : { frameMs: 16 }));
  const running = runScenario(first, play);
  await flush();
  mock.timers.tick(20_000);
  const result = await running;
  assert.equal(result.timedOut, false);
  assert.equal(log.launched.length, 5);
});
