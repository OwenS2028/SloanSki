// Live wiring for the overall score: works out each weekend day's fresh snow from NOAA's
// measured maps plus the weather model's forecast, then scores the weekend
// (pipeline/overall.js) and builds the `overall` metric for conditions.json.

import { metric, missingMetric } from './metric.js';
import { scoreWeekend, SCORE_VERSION, WEIGHTS } from './overall.js';

const HOUR = 3600 * 1000;
const WINDOW_HOURS = 72; // fresh snow = the 72 hours up to 9am that day
const STALE_HOURS = 12;
export const SOURCE = `Calculated by the pipeline (overall score ${SCORE_VERSION}) from NOAA measured snowfall, the Open-Meteo forecast and the iciness formula`;

const round1 = (v) => Math.round(v * 10) / 10;
const sum = (values) => values.reduce((total, v) => total + (v ?? 0), 0);

// "2026-10-17T09:00" local + UTC offset -> milliseconds since 1970 (UTC).
const localToUtcMs = (local, offsetSeconds) => Date.parse(`${local}:00Z`) - offsetSeconds * 1000;
// The reverse, giving the local hour string used in Open-Meteo's hourly times.
const utcMsToLocal = (ms, offsetSeconds) => new Date(ms + offsetSeconds * 1000).toISOString().slice(0, 13) + ':00';

// Fresh snow for the 72 hours up to 9am on `date`:
//   - the part that has already fallen comes from NOAA's newest measured map
//     (24h, 48h or 72h, whichever best matches how much of the window has passed);
//   - the rest comes from the weather model's hourly forecast, which tends to run low in the mountains.
// measured: { endTime: Date, at: { '24h': (lat, lon) => inches|null, '48h': ..., '72h': ... } } or null.
// Returns { inches, measuredIn, measuredPeriod, forecastIn } or { inches: null, reason }.
export function freshSnowFor(date, { hourly, utcOffsetSeconds, measured, lat, lon }) {
  const endLocal = `${date}T09:00`;
  const end = hourly.time.indexOf(endLocal);
  if (end === -1 || end - WINDOW_HOURS + 1 < 0) return { inches: null, reason: `No hourly weather around ${endLocal}` };
  const windowEnd = localToUtcMs(endLocal, utcOffsetSeconds);
  const windowStart = windowEnd - WINDOW_HOURS * HOUR;
  const forecastBetween = (fromIndex) => round1(sum(hourly.snowfall.slice(fromIndex, end + 1)));
  const allForecast = () => ({ inches: forecastBetween(end - WINDOW_HOURS + 1), measuredIn: null, measuredPeriod: null, forecastIn: forecastBetween(end - WINDOW_HOURS + 1) });

  const analysisEnd = measured?.endTime?.getTime();
  if (!analysisEnd || analysisEnd <= windowStart) return allForecast(); // the window hasn't started yet

  const elapsedHours = (Math.min(analysisEnd, windowEnd) - windowStart) / HOUR;
  const period = elapsedHours <= 36 ? '24h' : elapsedHours <= 60 ? '48h' : '72h';
  const measuredIn = measured.at[period]?.(lat, lon);
  if (measuredIn === null || measuredIn === undefined) return allForecast(); // NOAA has no value here

  // Forecast covers whatever is left between NOAA's analysis and 9am that day.
  const afterAnalysis = analysisEnd >= windowEnd ? end + 1 : hourly.time.indexOf(utcMsToLocal(analysisEnd, utcOffsetSeconds)) + 1;
  const forecastIn = afterAnalysis > end || afterAnalysis === 0 ? 0 : forecastBetween(afterAnalysis);
  return { inches: round1(measuredIn + forecastIn), measuredIn: round1(measuredIn), measuredPeriod: period, forecastIn };
}

// Short label for the explanation: "4.1″ measured (48h) + 2″ forecast".
export function freshSnowNote(f) {
  if (f.measuredIn === null) return `${f.forecastIn}″ forecast`;
  return f.forecastIn > 0 ? `${f.measuredIn}″ measured (${f.measuredPeriod}) + ${f.forecastIn}″ forecast` : `${f.measuredIn}″ measured (${f.measuredPeriod})`;
}

// The `overall` metric for one resort.
// weather: the Open-Meteo result for the resort ({ weather, failure }); measured: see freshSnowFor.
export function overallMetric(resort, weatherResult, measured, weekend, fetchedAt) {
  const common = { unit: null, source: SOURCE, fetchedAt, staleAfterHours: STALE_HOURS };
  const { weather, failure } = weatherResult;
  if (!weather) return missingMetric({ ...common, reason: `No hourly weather to score from (${failure})` });
  if (weekend.length === 0) return missingMetric({ ...common, reason: 'The weekend is not in the 7-day forecast' });

  const fresh = weekend.map((d) => freshSnowFor(d.date, { hourly: weather.hourly, utcOffsetSeconds: weather.utcOffsetSeconds, measured, lat: resort.lat, lon: resort.lon }));
  const noFresh = fresh.find((f) => f.inches === null);
  if (noFresh) return missingMetric({ ...common, sourceUrl: weather.sourceUrl, reason: noFresh.reason });

  const result = scoreWeekend(weather.hourly, weekend.map((d, i) => ({ ...d, freshSnow: fresh[i].inches })));
  if (result.score === null) return missingMetric({ ...common, sourceUrl: weather.sourceUrl, reason: result.reason });

  const days = result.days.map((d, i) => ({
    date: d.date,
    label: d.label,
    score: d.score,
    factors: d.factors,
    fresh_snow_note: freshSnowNote(fresh[i]),
  }));
  return metric({
    ...common,
    sourceUrl: weather.sourceUrl,
    value: result.score,
    extra: {
      explanation: result.explanation,
      days,
      weights: WEIGHTS,
      version: SCORE_VERSION,
    },
  });
}
