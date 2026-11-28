/** cos(~18°): below this the die rests on an edge or on another die. */
const FLAT = 0.95;
/** One rethrow only: with many dice they lean on each other again and again, until the 10 s fallback. */
const MAX_REROLLS = 1;

/** `tilt`: cos of the angle between the read face and straight up (1 = flat). */
export const shouldReroll = (tilt: number, rerolls: number) => tilt < FLAT && rerolls < MAX_REROLLS;
