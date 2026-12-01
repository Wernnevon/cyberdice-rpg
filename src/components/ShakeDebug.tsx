import { useSyncExternalStore } from 'react';
import { canShakeRollReason } from '../utils/shakeGesture';
import { shakeDebug } from '../utils/shakeDebug';

const WHY = { ok: 'yes', view: 'NO: not on the table screen', rolling: 'NO: the last roll has not finished', notation: 'NO: no valid roll chosen' };

/** Live numbers for finding why a shake does not roll. Shown only with ?shake-debug. */
export function ShakeDebug({ on, view, rolling, notation }: { on: boolean; view: string; rolling: boolean; notation: string }) {
  const d = useSyncExternalStore(shakeDebug.subscribe, shakeDebug.get);
  const lines = [
    `shake: ${on ? 'on' : 'OFF'}`,
    `readings/s: ${d.hz}${d.hz === 0 ? '  <- the sensor sends nothing' : ''}`,
    `force: ${d.force.toFixed(1)}   peak 1s: ${d.peak.toFixed(1)}   (starts above 12)`,
    `jolts: ${Math.min(d.jolts, 4)}/4   dice held: ${d.held ? 'yes' : 'no'}`,
    `can roll now: ${WHY[canShakeRollReason(view, rolling, notation)]}`,
    `last: ${d.last}`,
  ];
  return (
    <pre style={{ position: 'fixed', left: 6, bottom: 6, zIndex: 50, margin: 0, padding: 6, background: 'rgb(0 0 0 / 0.82)', color: '#9dff9d', font: '11px/1.3 monospace', pointerEvents: 'none', whiteSpace: 'pre-wrap', maxWidth: '92vw' }}>
      {lines.join('\n')}
    </pre>
  );
}
