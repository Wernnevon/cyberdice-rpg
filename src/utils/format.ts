import type { Roll } from '../types/dice';
import { t } from '../i18n/t';
import { groupTotals } from './groups';

/** "6 + 5 − 2  (1 fora)": kept dice and modifier. */
export function breakdown(roll: Roll) {
  const kept = roll.dice.filter((d) => d.kept);
  let out = kept.map((d, i) => (i === 0 && d.sign > 0 ? '' : d.sign > 0 ? ' + ' : ' − ') + d.value).join('');
  if (roll.modifier) out += (roll.modifier > 0 ? ' + ' : ' − ') + Math.abs(roll.modifier);
  const dropped = roll.dice.length - kept.length;
  return dropped ? `${out}  ${t('outCount', { n: dropped })}` : out;
}

/** Above this many dice every value no longer fits, so the result line adds them up per type. */
const GROUP_ABOVE = 12;

/** The result line: "2d6 = 4 + 5", or "20d6: 70 + 1d20: 14 + 3" for big rolls (each value is in the list). */
export function summary(roll: Roll) {
  if (roll.dice.length <= GROUP_ABOVE) return `${pretty(roll.notation)} = ${breakdown(roll)}`;
  let out = groupTotals(roll.dice)
    .map((g, i) => (g.sign < 0 ? (i ? ' − ' : '− ') : i ? ' + ' : '') + `${g.count}d${g.sides}: ${g.sum}`)
    .join('');
  if (roll.modifier) out += (roll.modifier > 0 ? ' + ' : ' − ') + Math.abs(roll.modifier);
  const dropped = roll.dice.filter((d) => !d.kept).length;
  return dropped ? `${out}  ${t('outCount', { n: dropped })}` : out;
}

export const pretty = (notation: string) => notation.replace(/\s+/g, '').replace(/([+-])/g, ' $1 ').replace(/-/g, '−').trim();
