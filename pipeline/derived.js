// Values the PIPELINE calculates from other values, so the frontend never has to.

import { metric, missingMetric } from './metric.js';

// Totals daily forecast snowfall from today through the coming Sunday.
export function weekendSnowfallTotal(forecastDaily, days) {
  const sundayIndex = days.findIndex((d) => d.weekday === 0);
  const weekend = forecastDaily.slice(0, sundayIndex + 1);
  const first = weekend[0].snowfall;
  const extra = { period_start: weekend[0].date, period_end: weekend[weekend.length - 1].date };
  const common = {
    unit: 'in',
    source: `${first.source}, daily snowfall added up by the pipeline`,
    sourceUrl: first.source_url,
    fetchedAt: first.fetched_at,
    staleAfterHours: first.stale_after_hours,
    extra,
  };

  const missingDay = weekend.find((d) => d.snowfall.value === null);
  if (missingDay) {
    return missingMetric({ ...common, reason: `Daily snowfall forecast missing for ${missingDay.date}: ${missingDay.snowfall.missing_reason}` });
  }

  // Add in tenths of an inch, then convert back, so 0.1 + 0.2 doesn't become 0.30000000000000004.
  const tenths = weekend.reduce((sum, d) => sum + Math.round(d.snowfall.value * 10), 0);
  // The total is only as fresh as its oldest input.
  const observed = weekend.map((d) => d.snowfall.observed_at).filter(Boolean).sort()[0] ?? null;
  return metric({ ...common, value: tenths / 10, observedAt: observed });
}

// Resort-reported metrics we have no licensed source for yet (see README > Data sources).
export function unlicensedMetric(resort, unit) {
  return missingMetric({
    unit,
    source: 'none (no licensed source yet)',
    sourceUrl: resort.snow_report_url,
    staleAfterHours: 12,
    reason: "No licensed source yet. See the resort's own snow report (linked).",
  });
}

export function icinessPlaceholder() {
  return missingMetric({
    unit: null,
    source: 'none (method not decided yet)',
    staleAfterHours: 12,
    reason: 'Iciness method not decided yet; it will be calculated from recent temperature and rain.',
  });
}
