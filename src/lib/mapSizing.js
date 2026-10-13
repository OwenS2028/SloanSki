// Dot sizes for the map, chosen so resorts don't hide each other.
//
// Each dot's radius is BASE + score * R, where score (0-1) says how good the resort is on
// the current sort. We pick the biggest R (up to MAX) for which no dot covers another dot's
// center, so every resort stays visible and clickable. A few resorts are so close together
// (e.g. Killington and Pico) that even the smallest dots touch; those pairs are ignored here,
// and the map draws smaller dots on top so both still show.

export const BASE = 4; // px, the smallest dot
export const MAX = 16; // px, the biggest dot (the design's size)
const GAP = 2; // px of clear space around each dot's center

// points: [{ x, y, score, minR? }] in screen pixels. minR is a size a point always takes up
// at least, e.g. the rank badge drawn on a top-3 resort. Returns one radius per point.
export function dotRadii(points, { base = BASE, max = MAX } = {}) {
  const radiusFor = (p, R) => Math.max(p.minR ?? 0, base + p.score * R);
  // Three kinds of pair:
  // - nearly the same spot (closer than two minimum dots, e.g. Killington and Pico): ignored,
  //   since no size separates them; the smaller dot is drawn on top so both show.
  // - overlapping even at their smallest sizes (usually because of a rank badge): capped, so
  //   sizing never makes the overlap worse than it already is.
  // - everything else: no dot may cover the other's center.
  const smallest = points.map((p) => radiusFor(p, 0));
  const kind = (i, j, d) => {
    if (d < 2 * base) return 'ignore';
    if (d < Math.max(smallest[i], smallest[j]) + GAP) return 'cap';
    return 'separate';
  };

  const fits = (R) => {
    const r = points.map((p) => radiusFor(p, R));
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
        const k = kind(i, j, d);
        if (k === 'cap' && Math.max(r[i], r[j]) > Math.max(smallest[i], smallest[j])) return false;
        if (k === 'separate' && d < Math.max(r[i], r[j]) + GAP) return false;
      }
    }
    return true;
  };

  // Binary search: halve the range of possible R until it's precise to a fraction of a pixel.
  let lo = 0;
  let hi = max - base;
  if (fits(hi)) lo = hi;
  else for (let step = 0; step < 20; step++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return points.map((p) => radiusFor(p, lo));
}
