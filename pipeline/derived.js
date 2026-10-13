// Values the PIPELINE calculates from other values, so the frontend never has to.

import { metric, missingMetric } from './metric.js';
import { rateIciness, RULES_VERSION } from './iciness.js';
import { toUtc } from './dates.js';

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

// ---------- iciness ----------

const ICINESS_SOURCE = `Calculated by the pipeline from Open-Meteo hourly weather (iciness formula ${RULES_VERSION})`;
const ICINESS_NOW_STALE_HOURS = 6;
const ICINESS_FORECAST_STALE_HOURS = 12;
export const ICINESS_FORECAST_HOUR = '09:00'; // forecast days are rated for the morning, when people start skiing

function icinessMetric(weather, localHour, { observedAt, staleAfterHours }) {
  const common = { unit: null, source: ICINESS_SOURCE, sourceUrl: weather.sourceUrl, fetchedAt: weather.fetchedAt, staleAfterHours };
  const at = weather.hourly.time.indexOf(localHour);
  if (at === -1) return missingMetric({ ...common, reason: `Open-Meteo returned no hourly weather for ${localHour}` });

  const rating = rateIciness(weather.hourly, at);
  if (rating.level === null) return missingMetric({ ...common, reason: rating.reason });
  return metric({
    ...common,
    value: rating.level,
    observedAt,
    // The reasoning travels with the rating, so any rating can be checked by hand.
    extra: { explanation: rating.explanation, inputs: rating.inputs },
  });
}

// Iciness now, and for the morning of each forecast day.
// Returns { now, byDate: { "2026-10-17": metric, ... } }.
export function icinessMetrics(openMeteoResult, days) {
  const { weather, failure } = openMeteoResult;
  if (!weather) {
    const missing = (staleAfterHours) => missingMetric({
      unit: null, source: ICINESS_SOURCE, staleAfterHours, reason: `No hourly weather to calculate from (${failure})`,
    });
    return {
      now: missing(ICINESS_NOW_STALE_HOURS),
      byDate: Object.fromEntries(days.map(({ date }) => [date, missing(ICINESS_FORECAST_STALE_HOURS)])),
    };
  }

  const now = weather.currentHour === null
    ? missingMetric({ unit: null, source: ICINESS_SOURCE, sourceUrl: weather.sourceUrl, fetchedAt: weather.fetchedAt,
        staleAfterHours: ICINESS_NOW_STALE_HOURS, reason: 'Open-Meteo returned no current time' })
    : icinessMetric(weather, weather.currentHour, {
        // "Now" is rated for the current hour, which is in the past or present, so it has an observed time.
        observedAt: toUtc(weather.currentHour, weather.utcOffsetSeconds),
        staleAfterHours: ICINESS_NOW_STALE_HOURS,
      });

  // Forecast mornings are in the future, so observed_at stays null, like other forecast values.
  const byDate = Object.fromEntries(days.map(({ date }) => [
    date,
    icinessMetric(weather, `${date}T${ICINESS_FORECAST_HOUR}`, { observedAt: null, staleAfterHours: ICINESS_FORECAST_STALE_HOURS }),
  ]));
  return { now, byDate };
}
