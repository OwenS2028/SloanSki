// Builds one metric in the standard shape. Every metric in conditions.json goes
// through this function, so they can't drift apart.
//
// stale_after_hours tells the page how old this value may get before it's flagged.
// It lives here (not in the frontend) because only the pipeline knows how often
// each source updates.
export function metric({
  value,
  unit,
  source,
  sourceUrl = null,
  fetchedAt,
  observedAt = null,
  missingReason = null,
  staleAfterHours,
  extra = {},
}) {
  return {
    value,
    unit,
    source,
    source_url: sourceUrl,
    fetched_at: fetchedAt,
    observed_at: observedAt,
    missing_reason: value === null ? missingReason : null,
    stale_after_hours: staleAfterHours,
    ...extra,
  };
}

// Shorthand for a value we don't have, with the reason why.
export function missingMetric({ unit, source, reason, sourceUrl = null, fetchedAt = null, staleAfterHours, extra = {} }) {
  return metric({ value: null, unit, source, sourceUrl, fetchedAt, missingReason: reason, staleAfterHours, extra });
}

// Rounds to a fixed number of decimals. Sources report values like 0.7916308641,
// which suggests more precision than any snowfall measurement really has.
export function round(value, decimals) {
  if (value === null || value === undefined) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
