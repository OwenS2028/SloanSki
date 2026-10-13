// Rating bands and the one-line "reason" shown for each resort.
//
// These classify values the pipeline already has; they don't create new numbers.
// They live in the pipeline (not the page) so the frontend only displays what's in
// conditions.json. Thresholds come from the Claude Design handoff (design/).

// Each rated metric: value -> 'great' | 'ok' | 'poor'.
export const BANDS = {
  forecast_snowfall_weekend: (v) => (v >= 6 ? 'great' : v >= 2 ? 'ok' : 'poor'),
  snowfall_48h: (v) => (v >= 4 ? 'great' : v >= 1 ? 'ok' : 'poor'),
  // The design rates the 24h card with the same bands as 48h; it defines no 24h bands of its own.
  snowfall_24h: (v) => (v >= 4 ? 'great' : v >= 1 ? 'ok' : 'poor'),
  // Cold enough to keep snow dry, not so cold you're miserable.
  temperature: (v) => (v >= 5 && v <= 28 ? 'great' : v >= -5 && v <= 34 ? 'ok' : 'poor'),
  iciness: (v) => ({ low: 'great', moderate: 'ok', high: 'poor' })[v],
  // The overall score (0-100). In the backtest on winter 2025-26, about 1 in 5 resort-weekends was "great".
  overall: (v) => (v >= 70 ? 'great' : v >= 45 ? 'ok' : 'poor'),
};

// Adds `rating` to each rated metric of one resort. A missing value gets rating null.
export function addRatings(resortConditions) {
  for (const [key, band] of Object.entries(BANDS)) {
    const metric = resortConditions[key];
    if (metric) metric.rating = metric.value === null ? null : band(metric.value);
  }
}

// Drive times are routing estimates, so they're shown as approximations:
// "~25 min" under an hour (nearest 5 min), otherwise the nearest half hour ("~4 hours", "~2.5 hours").
// The page (src/lib/view.js) uses the same wording; the pipeline and page don't share code.
export function formatDrive(minutes) {
  if (minutes < 60) return `~${Math.round(minutes / 5) * 5} min`;
  const hours = Math.round(minutes / 30) / 2;
  return `~${hours} hour${hours === 1 ? '' : 's'}`;
}

// The first rule that matches wins. Missing values count as 0 / no ice.
export function reasonFor(resortConditions, resort) {
  const weekend = resortConditions.forecast_snowfall_weekend?.value ?? null;
  const new48 = resortConditions.snowfall_48h?.value ?? null;
  const ice = resortConditions.iciness?.value ?? null;
  const drive = resort.drive_minutes_from_cambridge ?? null;

  if ((weekend ?? 0) >= 6) return `Storm incoming: ${weekend}″ forecast by Sunday.`;
  if ((new48 ?? 0) >= 4) return `${new48}″ of fresh snow in the last 48 hours.`;
  if (ice === 'high') return 'Rain then a hard freeze. Tune your edges.';
  if ((weekend ?? 0) >= 2) return `A few inches on the way: ${weekend}″ by Sunday.`;
  if (drive !== null && drive <= 75) return `Close by: ${formatDrive(drive)} from Cambridge.`;
  return 'Quiet weekend. Expect groomers, not powder.';
}
