// ponytail: framing knobs. The table shows VIEW_W world units across (a die is ~1.4), so dice
// keep the same share of the panel on any screen; MIN_H keeps short panels from zooming in too far.
const VIEW_W = 6;
const MIN_H = 5.5;
// crowded rolls get a wider table: fewer numbers end up hidden under other dice
const CROWD_ABOVE = 15;
const CROWD_ZOOM = 1.25;

/** Table size in world units for `bodies` dice on a panel of width/height `aspect`. */
export function frame(bodies: number, aspect: number) {
  const zoom = bodies > CROWD_ABOVE ? CROWD_ZOOM : 1;
  const h = Math.max((VIEW_W * zoom) / aspect, MIN_H * zoom);
  return { w: h * aspect, h };
}

/** Height of the invisible ceiling over the table: far below the closest camera (about 31). */
export const CEILING = 6.5;

// ponytail: safety net knobs. A die's center PAST a limit is about half a die through it: the physics
// will not bring it back. INSET puts it a whole die inside.
const PAST = 0.7;
const INSET = 0.8;

/** Where to put back a die that got through the box (`top`: lid or ceiling), or null while it is inside. */
export function rescue(p: { x: number; y: number; z: number }, arena: { w: number; h: number }, top: number) {
  const halfW = arena.w / 2;
  const halfH = arena.h / 2;
  if (Math.max(Math.abs(p.x) - halfW, Math.abs(p.z) - halfH, -p.y, p.y - top) <= PAST + 1e-9) return null;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  return {
    x: clamp(p.x, INSET - halfW, halfW - INSET),
    y: clamp(p.y, INSET, top - INSET),
    z: clamp(p.z, INSET - halfH, halfH - INSET),
  };
}
