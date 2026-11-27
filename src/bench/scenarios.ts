// What the benchmark rolls. Bench-only: the app keeps its own cap (MAX_BODIES).
import type { ActiveRoll, DiceTerm, DieSpec, Expression } from '../types/dice';
import { spawn, uid } from '../utils/dice.ts';

// no d100: it is two d10 bodies, and the cost is per body
const TYPES: DieSpec['sides'][] = [4, 6, 8, 10, 12, 20];
const COUNTS = [10, 25, 50, 100];

export type Scenario = { id: string; type: DieSpec['sides'] | 'mixed'; count: number };

export const SCENARIOS: Scenario[] = [...TYPES, 'mixed' as const].flatMap((type) =>
  COUNTS.map((count) => ({ id: `${type === 'mixed' ? type : `d${type}`}-${count}`, type, count })),
);

/** Equal parts of every type; the remainder goes to the first ones (d4 → d20). */
export const splitMixed = (count: number): DiceTerm[] =>
  TYPES.map((sides, i) => ({ sign: 1, sides, count: Math.floor(count / TYPES.length) + (i < count % TYPES.length ? 1 : 0) }));

/** A roll built past the parser, so the app's 30 dice cap does not apply. */
export function buildBenchRoll({ type, count }: Scenario): ActiveRoll {
  const terms: DiceTerm[] = type === 'mixed' ? splitMixed(count) : [{ sign: 1, sides: type, count }];
  const expr: Expression = { terms, modifier: 0 };
  const notation = terms.map((t) => `${t.count}d${t.sides}`).join('+');
  return { id: uid(), notation, expr, dice: spawn(expr), values: {} };
}
