// Shake diagnostic, shown only with ?shake-debug in the address: what the sensor reports, and what blocks a shake.

export const debugOn = typeof location !== 'undefined' && new URLSearchParams(location.search).has('shake-debug');

/** The last second of readings: how many arrive, the latest force and the highest one. */
export function createSampleLog(windowMs = 1000) {
  let samples: { t: number; force: number }[] = [];
  return {
    push(t: number, force: number) {
      samples.push({ t, force });
      samples = samples.filter((s) => t - s.t < windowMs);
    },
    stats(now: number) {
      const recent = samples.filter((s) => now - s.t < windowMs); // half open: 20 readings a second read 20, not 21
      if (!recent.length) return { hz: 0, force: 0, peak: 0 };
      return { hz: recent.length, force: recent[recent.length - 1].force, peak: Math.max(...recent.map((s) => s.force)) };
    },
  };
}

export type DebugState = { hz: number; force: number; peak: number; jolts: number; held: boolean; last: string };

const initial: DebugState = { hz: 0, force: 0, peak: 0, jolts: 0, held: false, last: '-' };
let state = initial;
const listeners = new Set<() => void>();
export const shakeDebug = {
  get: () => state,
  set(patch: Partial<DebugState>) {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
};
