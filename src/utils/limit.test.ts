// Derived from .specs/features/dice-limit/spec.md. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAdd, countBodies, MAX_BODIES, parse, parseSyntax } from './dice.ts';
import { frame } from './framing.ts';
import { groupTotals } from './groups.ts';
import type { DieResult } from '../types/dice';

test('AC1 up to 40 physical dice, a d100 counting as 2', () => {
  assert.equal(MAX_BODIES, 40);
  assert.ok(parse('40d6'));
  assert.ok(parse('20d6+20d20'));
  assert.ok(parse('20d%'));
  assert.equal(parse('41d6'), null);
  assert.equal(parse('39d6+d%'), null);
});

test('AC2 the tray counts bodies and has no per-type limit', () => {
  assert.equal(countBodies({}), 0);
  assert.equal(countBodies({ 6: 20, 100: 3 }), 26);
  assert.ok(canAdd({ 6: 39 }, 6));
});

test('AC3 a die that does not fit cannot be added', () => {
  assert.ok(!canAdd({ 6: 40 }, 4));
  assert.ok(canAdd({ 6: 39 }, 20));
  assert.ok(!canAdd({ 6: 39 }, 100));
  assert.ok(canAdd({ 6: 38 }, 100));
});

test('AC4 a formula over the limit is told apart from a bad one', () => {
  assert.ok(parseSyntax('50d6'));
  assert.equal(parseSyntax('banana'), null);
});

test('AC5 the table is 25% wider above 15 dice', () => {
  const aspect = 356 / 400;
  assert.deepEqual(frame(0, aspect), frame(15, aspect));
  assert.ok(Math.abs(frame(15, aspect).w - 6) < 1e-9);
  assert.ok(Math.abs(frame(16, aspect).w - 7.5) < 1e-9);
  // a short, wide panel is held by the minimum height, which grows with it
  assert.equal(frame(1, 2).h, 5.5);
  assert.equal(frame(40, 2).h, 5.5 * 1.25);
});

test('AC6 subtotals per die type, in roll order, without dropped dice', () => {
  const die = (sides: DieResult['sides'], value: number, kept = true, sign: 1 | -1 = 1): DieResult => ({ sides, value, kept, sign });
  const dice = [die(6, 4), die(6, 2), die(6, 1, false), die(20, 15), die(6, 5), die(4, 3, true, -1)];
  assert.deepEqual(groupTotals(dice), [
    { sides: 6, sign: 1, count: 3, sum: 11 },
    { sides: 20, sign: 1, count: 1, sum: 15 },
    { sides: 4, sign: -1, count: 1, sum: 3 },
  ]);
});
