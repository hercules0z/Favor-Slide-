// Names a sign from the 21 points of a hand. MediaPipe's own names miss many clear signs, such
// as an open hand with the fingers together. Points: 0 is the wrist, then four for each finger.

const FINGERS = [8, 12, 16, 20];

/** Points need x and y in the same unit, with y going down. Null when the shape is not clear. */
export function readShape(points) {
  const apart = (a, b) => Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
  const size = apart(0, 9);
  // A straight finger ends much farther from the wrist than its middle joint. A folded one does not.
  const reach = FINGERS.map((tip) => apart(tip, 0) / apart(tip - 2, 0));
  // Measured: open hands give 1.1 to 1.4, and fists about 0.7.
  const average = reach.reduce((sum, r) => sum + r) / reach.length;
  if (average > 1.1 && reach.every((r) => r > 1)) {
    const isUpright = points[0].y - points[12].y > size;
    return isUpright ? 'Open_Palm' : null;
  }
  if (reach.every((r) => r < 0.95)) {
    const thumb = points[4];
    const others = points.slice(5).map(({ y }) => y);
    if (Math.min(...others) - thumb.y > 0.3 * size) return 'Thumb_Up';
    if (thumb.y - Math.max(...others) > 0.3 * size) return 'Thumb_Down';
  }
  return null;
}
