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
