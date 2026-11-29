/** cos(~18°): below this the die rests on an edge or on another die. */
const FLAT = 0.95;
/** One rethrow only: with many dice they lean on each other again and again, until the 10 s fallback. */
const MAX_REROLLS = 1;
// ponytail: rest knobs. Below both speeds the die looks still.
const REST_LIN = 0.1; // m/s
const REST_ANG = 0.2; // rad/s

export const isMoving = (linear: number, angular: number) => linear >= REST_LIN || angular >= REST_ANG;

/**
 * A die already read that moves again (its support was thrown) may show another face: read it again.
 * `open`: some die of the roll still has no value. `timedOut`: its fallback fired, so nothing would force it later.
 */
export const shouldReread = ({ open, timedOut, moving }: { open: boolean; timedOut: boolean; moving: boolean }) => open && !timedOut && moving;

/**
 * `tilt`: cos of the angle between the read face and straight up (1 = flat). `open`: some die still has no
 * value. A die can learn one frame late that the roll closed, so a closed roll never throws it again.
 */
export const shouldReroll = (tilt: number, rerolls: number, open = true) => open && tilt < FLAT && rerolls < MAX_REROLLS;
