// The iciness formula (v1). Rates how icy the snow surface is likely to be at a
// given hour, from hourly weather: low / moderate / high.
//
// How ice forms on New England slopes, and the rule for each:
//   1. Rain (or freezing rain) on snow, then a freeze  -> "boilerplate"
//   2. A thaw that melts the surface, then a freeze     -> refrozen crust
//   3. No new snow for days                             -> scraped hardpack
// What undoes it: fresh snow on top, or a surface that hasn't refrozen yet.
//
// This module only does the calculation. It doesn't fetch anything, so the live
// pipeline (pipeline/build-conditions.js) and the backtest
// (pipeline/tools/backtest-iciness.js) run exactly the same rules.
//
// The thresholds are educated guesses, meant to be tuned as we learn more.
// v1.1 (2026-10-13): after a backtest on winter 2025-26 showed v1 rated 38% of
// mornings "high", only heavy rain counts as severe, and grooming softens "high" after 36h.

// Bump this whenever a threshold or rule changes, so each rating in conditions.json
// records which version of the formula produced it.
export const RULES_VERSION = 'v1.1';

export const RULES = {
  LOOKBACK_HOURS: 72, // how far back to look for rain, thaws and refreezes
  SNOW_LOOKBACK_HOURS: 168, // 7 days, for the "no new snow" (hardpack) rule
  RAIN_EVENT_IN: 0.05, // at least this much rain counts as a rain event
  HEAVY_RAIN_IN: 0.25, // rain this heavy (or any freezing rain) can make it "high"; lighter rain at most "moderate" (v1: 0.05)
  MELT_F: 34, // hours at or above this count as thawing
  MIN_THAW_HOURS: 3, // a thaw needs at least this many thawing hours
  BIG_THAW_F: 40, // a thaw that reaches this is a big thaw
  REFREEZE_F: 30, // hours at or below this count as refreezing
  MIN_REFREEZE_HOURS: 2, // consecutive refreezing hours needed
  GROOMED_AFTER_HOURS: 36, // after this many hours refrozen, assume grooming has broken up the crust (v1: never)
  PARTIAL_COVER_IN: 2, // snow since the refreeze that partly covers ice
  FULL_COVER_IN: 4, // snow since the refreeze that fully covers ice
  HARDPACK_SNOW_7D_IN: 1, // less than this much snow in 7 days means hardpack
};

// Weather codes for freezing drizzle (56, 57) and freezing rain (66, 67).
const FREEZING_RAIN_CODES = new Set([56, 57, 66, 67]);

const sum = (values) => values.reduce((total, v) => total + (v ?? 0), 0);
const round = (v, decimals) => Math.round(v * 10 ** decimals) / 10 ** decimals;

// "2026-10-07T15:00" (local time) -> "Wed 3pm"
function describeHour(localTime) {
  const [date, clock] = localTime.split('T');
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const hour = Number(clock.slice(0, 2));
  const label = hour === 0 ? '12am' : hour === 12 ? '12pm' : hour < 12 ? `${hour}am` : `${hour - 12}pm`;
  return `${weekday} ${label}`;
}

// hourly: { time[], temperature[], rain[], snowfall[], weatherCode[], snowDepthFt[] }
//         (parallel lists, one entry per hour, times in local Eastern time)
// at:     index of the hour to rate (the formula only looks at hours up to and including it)
//
// rules: the thresholds to use. Defaults to RULES; the backtest passes alternatives to compare.
//
// Returns { level, explanation, inputs } or { level: null, reason } if there isn't enough data.
export function rateIciness(hourly, at, rules = RULES) {
  const start = at - rules.LOOKBACK_HOURS + 1;
  const snowStart = at - rules.SNOW_LOOKBACK_HOURS + 1;
  if (start < 0 || snowStart < 0) return { level: null, reason: 'Not enough weather history before this hour' };

  const window = [];
  for (let i = start; i <= at; i++) window.push(i);
  if (window.some((i) => hourly.temperature[i] === null || hourly.temperature[i] === undefined)) {
    return { level: null, reason: 'Hourly temperature history has gaps' };
  }

  // Step 1: ice-making events in the last 72 hours.
  const isRainHour = (i) => (hourly.rain[i] ?? 0) > 0 || FREEZING_RAIN_CODES.has(hourly.weatherCode[i]);
  const rainTotal = sum(window.map((i) => hourly.rain[i]));
  const freezingRain = window.some((i) => FREEZING_RAIN_CODES.has(hourly.weatherCode[i]));
  const rainEvent = rainTotal >= rules.RAIN_EVENT_IN || freezingRain;

  const thawHours = window.filter((i) => hourly.temperature[i] >= rules.MELT_F);
  const maxTemp = Math.max(...window.map((i) => hourly.temperature[i]));
  const thawEvent = thawHours.length >= rules.MIN_THAW_HOURS;
  const bigThaw = thawEvent && maxTemp >= rules.BIG_THAW_F;

  const severe = rainTotal >= rules.HEAVY_RAIN_IN || freezingRain || bigThaw;

  const lastRainHour = rainEvent ? Math.max(...window.filter(isRainHour)) : -1;
  const lastThawHour = thawEvent ? Math.max(...thawHours) : -1;
  const eventEnd = Math.max(lastRainHour, lastThawHour);
  const hadEvent = eventEnd >= 0;

  // Step 2: did it refreeze after the event? (MIN_REFREEZE_HOURS in a row at or below REFREEZE_F)
  let refreezeStart = null;
  if (hadEvent) {
    for (let i = eventEnd + 1; i + rules.MIN_REFREEZE_HOURS - 1 <= at; i++) {
      const run = Array.from({ length: rules.MIN_REFREEZE_HOURS }, (_, k) => hourly.temperature[i + k]);
      if (run.every((t) => t <= rules.REFREEZE_F)) {
        refreezeStart = i;
        break;
      }
    }
  }

  // Step 3: snow since the refreeze, and over the past 7 days.
  const snowSinceRefreeze = refreezeStart === null ? null : sum(hourly.snowfall.slice(refreezeStart, at + 1));
  const snow7d = sum(hourly.snowfall.slice(snowStart, at + 1));
  const snowOnGround = (hourly.snowDepthFt?.[at] ?? 0) > 0;

  const inputs = {
    rated_hour: hourly.time[at],
    rain_72h_in: round(rainTotal, 2),
    freezing_rain_72h: freezingRain,
    hours_at_or_above_34F_72h: thawHours.length,
    max_temp_72h_F: round(maxTemp, 0),
    refroze_at: refreezeStart === null ? null : hourly.time[refreezeStart],
    hours_since_refreeze: refreezeStart === null ? null : at - refreezeStart,
    snow_since_refreeze_in: snowSinceRefreeze === null ? null : round(snowSinceRefreeze, 1),
    snow_7d_in: round(snow7d, 1),
    model_snow_on_ground: snowOnGround,
  };

  // Plain-English pieces for the explanation.
  const what = [
    rainEvent && `${round(rainTotal, 2)} in of rain${freezingRain ? ' (including freezing rain)' : ''}`,
    thawEvent && `${thawHours.length} hours at or above ${rules.MELT_F}°F (high ${round(maxTemp, 0)}°F)`,
  ].filter(Boolean).join(' and ');

  let level;
  let explanation;
  if (hadEvent && refreezeStart === null) {
    level = 'moderate';
    explanation = `${what} in the last 72h, through ${describeHour(hourly.time[eventEnd])}; not refrozen yet, so soft or wet now, icy if it freezes.`;
  } else if (hadEvent) {
    const refroze = describeHour(hourly.time[refreezeStart]);
    const since = snowSinceRefreeze < 0.05
      ? `no new snow since it refroze ${refroze}`
      : `${round(snowSinceRefreeze, 1)} in of snow since it refroze ${refroze}`;
    const hoursRefrozen = at - refreezeStart;
    if (snowSinceRefreeze >= rules.FULL_COVER_IN) {
      level = 'low';
      explanation = `${what}, then a refreeze, but ${since} covers it.`;
    } else if (snowSinceRefreeze >= rules.PARTIAL_COVER_IN) {
      level = 'moderate';
      explanation = `${what}, then a refreeze; ${since} partly covers it.`;
    } else if (severe && hoursRefrozen <= rules.GROOMED_AFTER_HOURS) {
      level = 'high';
      explanation = `${what}, then a refreeze; ${since}.`;
    } else if (severe) {
      level = 'moderate';
      explanation = `${what}, then a refreeze ${hoursRefrozen}h ago; ${since}, but grooming has likely broken up the crust.`;
    } else {
      level = 'moderate';
      explanation = `${what}, then a refreeze; ${since}.`;
    }
  } else if (snow7d < rules.HARDPACK_SNOW_7D_IN) {
    level = 'moderate';
    explanation = `No rain or thaw in the last 72h, but only ${round(snow7d, 1)} in of snow in 7 days: likely scraped hardpack.`;
  } else {
    level = 'low';
    explanation = `No rain or thaw in the last 72h, and ${round(snow7d, 1)} in of snow in 7 days.`;
  }

  if (!snowOnGround) explanation += ' (The weather model shows no natural snow on the ground; resorts may be making their own.)';
  // Capitalize the first letter, since some explanations start with a number or word.
  explanation = explanation[0].toUpperCase() + explanation.slice(1);
  return { level, explanation, inputs };
}
