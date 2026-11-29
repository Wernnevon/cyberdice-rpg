// Derived from .specs/features/roll-benchmark/spec.md (BEN-01 AC 7-10, BEN-02 AC 2 and 6). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countFallbackReads, isSoftwareRenderer, markdownReport, medianMetrics, summarize, verdict, type Env, type RollMetrics } from './stats.ts';

const metrics = (n: number): RollMetrics => ({
  p50: n, p95: n, worst: n, fps: n, slowPct: n, durationMs: n, drawCalls: n, triangles: n, fallbackReads: n,
});

test('BEN-01.7 summarizes the frames of a roll', () => {
  // 18 frames of 20 ms, one of 40 and one of 100: 500 ms in total, in no particular order
  const frames = [100, ...Array(9).fill(20), 40, ...Array(9).fill(20)];
  assert.deepEqual(summarize({ frames, durationMs: 512, drawCalls: 230, triangles: 4600, readTimes: [900] }), {
    p50: 20,
    p95: 40,
    worst: 100,
    fps: 40,
    slowPct: 10,
    durationMs: 512,
    drawCalls: 230,
    triangles: 4600,
    fallbackReads: 0,
  });
});

test('BEN-01.7 a frame of exactly 33.4 ms is not slow', () => {
  const m = summarize({ frames: [33.4, 33.5], durationMs: 70, drawCalls: 1, triangles: 1, readTimes: [] });
  assert.equal(m.slowPct, 50);
});

test('BEN-01.8 counts fallback reads', () => {
  assert.equal(countFallbackReads([1200, 9999, 10000, 10250]), 2);
  assert.equal(summarize({ frames: [16], durationMs: 10100, drawCalls: 1, triangles: 1, readTimes: [10001] }).fallbackReads, 1);
});

test('BEN-01.9 takes the median of 3 rolls', () => {
  assert.deepEqual(medianMetrics([metrics(30), metrics(10), metrics(20)]), metrics(20));
  // each metric on its own, not one whole roll
  const m = medianMetrics([{ ...metrics(1), p95: 9 }, { ...metrics(2), p95: 7 }, { ...metrics(3), p95: 8 }]);
  assert.equal(m.p50, 2);
  assert.equal(m.p95, 8);
});

test('BEN-01.10 fails above 33.4 ms', () => {
  assert.equal(verdict(33.4), 'pass');
  assert.equal(verdict(33.5), 'fail');
});

test('BEN-02.2 detects a software renderer', () => {
  assert.ok(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'));
  assert.ok(isSoftwareRenderer('ANGLE (Mesa, llvmpipe (LLVM 20.1.2 256 bits), OpenGL 4.5)'));
  assert.ok(isSoftwareRenderer('')); // no renderer name: the GPU cannot be confirmed
  assert.ok(!isSoftwareRenderer('ANGLE (Intel, Mesa Intel(R) UHD Graphics (CML GT2), OpenGL 4.6)'));
  assert.ok(!isSoftwareRenderer('Adreno (TM) 610'));
});

test('BEN-02.6 report carries its environment', () => {
  const env: Env = {
    date: '2026-11-27T12:00:00.000Z',
    commit: 'abc1234',
    userAgent: 'TestAgent/1.0',
    renderer: 'Adreno (TM) 610',
    viewport: { width: 360, height: 800 },
    dpr: 2,
    theme: 'classic',
    cpuThrottle: '4x',
  };
  const md = markdownReport({
    env,
    results: [
      { id: 'd6-10', status: 'pass', timedOut: false, metrics: { ...metrics(1), p95: 21.46 } },
      { id: 'd20-100', status: 'fail', timedOut: true, metrics: null },
    ],
  });
  for (const value of ['2026-11-27T12:00:00.000Z', 'abc1234', 'TestAgent/1.0', 'Adreno (TM) 610', '360x800', 'DPR: 2', 'classic', '4x']) {
    assert.ok(md.includes(value), value);
  }
  assert.match(md, /^\| d6-10 \| pass \| 1 \| 21\.5 \|/m);
  assert.match(md, /^\| d20-100 \| fail \(timeout\) \| - \|/m);
});
