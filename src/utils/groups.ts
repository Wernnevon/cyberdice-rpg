import type { DieResult } from '../types/dice';

export type Group = { sides: DieResult['sides']; sign: 1 | -1; count: number; sum: number };

/** Kept dice added up per die type and sign, in the order they first appear. */
export function groupTotals(dice: DieResult[]): Group[] {
  const groups = new Map<string, Group>();
  for (const { sides, sign, value, kept } of dice) {
    if (!kept) continue;
    const key = `${sign}:${sides}`;
    const group = groups.get(key) ?? { sides, sign, count: 0, sum: 0 };
    group.count++;
    group.sum += value;
    groups.set(key, group);
  }
  return [...groups.values()];
}
