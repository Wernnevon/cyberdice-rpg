// Derived from .specs/features/roll-benchmark/spec.md (BEN-01, AC 1-4). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyCount, parse } from '../utils/dice.ts';
import { buildBenchRoll, SCENARIOS, splitMixed } from './scenarios.ts';

test('BEN-01.1 has 28 scenarios', () => {
  const ids = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'mixed'].flatMap((t) => [10, 25, 50, 100].map((n) => `${t}-${n}`));
  assert.deepEqual(SCENARIOS.map((s) => s.id), ids);
});

test('BEN-01.2 splits mixed dice evenly', () => {
  const split = (n: number) => splitMixed(n).map((t) => [t.sides, t.count]);
  assert.deepEqual(split(10), [[4, 2], [6, 2], [8, 2], [10, 2], [12, 1], [20, 1]]);
  assert.deepEqual(split(25), [[4, 5], [6, 4], [8, 4], [10, 4], [12, 4], [20, 4]]);
  assert.deepEqual(split(50), [[4, 9], [6, 9], [8, 8], [10, 8], [12, 8], [20, 8]]);
  assert.deepEqual(split(100), [[4, 17], [6, 17], [8, 17], [10, 17], [12, 16], [20, 16]]);
});

test('BEN-01.3 spawns more than 30 dice', () => {
  for (const s of SCENARIOS) {
    const roll = buildBenchRoll(s);
    assert.equal(roll.dice.length, s.count, s.id);
    assert.equal(new Set(roll.dice.map((d) => d.id)).size, s.count, s.id);
    assert.equal(bodyCount(roll.expr), s.count, s.id);
    assert.deepEqual(roll.values, {});
    if (s.type !== 'mixed') assert.ok(roll.dice.every((d) => d.sides === s.type && !d.role), s.id);
  }
  assert.notEqual(buildBenchRoll(SCENARIOS[0]).id, buildBenchRoll(SCENARIOS[0]).id);
});

test('BEN-01.4 app keeps its own dice cap', () => {
  assert.ok(parse('40d6'));
  assert.equal(parse('41d6'), null);
  assert.equal(parse('20d6+21d20'), null);
});
