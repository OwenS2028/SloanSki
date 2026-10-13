// The overall score (v1): how good a resort's conditions look for the weekend, 0-100.
//
// Each weekend day is scored for ski hours (9am-4pm) on five factors, each turned into
// 0-100 points, then combined with fixed weights. The weekend score is the average of
// Saturday and Sunday. Drive time and pass are deliberately NOT part of the score: they're
// about you, not the mountain, and they're already filters on the page.
//
// Like the iciness formula, this module only calculates. The live pipeline and the backtest
// (pipeline/tools/backtest-overall.js) run exactly the same code.

import { rateIciness } from './iciness.js';

export const SCORE_VERSION = 'v1';

export const WEIGHTS = { fresh_snow: 0.35, surface: 0.30, wind: 0.15, temperature: 0.10, rain: 0.10 };

export const SKI_HOURS = { start: 9, end: 16 }; // 9am to 4pm, local time
const FRESH_SNOW_HOURS = 72; // snow that fell in the 3 days up to 9am counts as fresh

// Straight line from (x0 -> 100 points) to (x1 -> 0 points), clamped to 0-100.
function slope(value, x0, x1) {
  const t = (value - x0) / (x1 - x0);
  return Math.round(100 * Math.min(1, Math.max(0, 1 - t)));
}

// Each factor: the raw value -> 0-100 points.
export const POINTS = {
  fresh_snow: (inches) => Math.round(Math.min(100, (inches / 10) * 100)), // 10 in or more = 100
  surface: (iciness) => ({ low: 100, moderate: 50, high: 0 })[iciness],
  temperature: (highF) => (highF < 15 ? slope(highF, 15, -5) : slope(highF, 30, 45)), // 15-30°F = 100
  wind: (mph) => slope(mph, 15, 40), // 15 mph or less = 100, 40 mph or more = 0
  rain: (inches) => slope(inches, 0, 0.25), // none = 100, a quarter inch or more = 0
};

const sum = (values) => values.reduce((total, v) => total + (v ?? 0), 0);
const round1 = (v) => Math.round(v * 10) / 10;

// hourly: the same shape rateIciness() uses, plus windSpeed[] (mph).
// date: "YYYY-MM-DD" (local).
// freshSnow (optional): inches of fresh snow from a better source than the weather model,
//   e.g. NOAA's measured snowfall. Weather models smooth mountains away and badly underestimate
//   mountain snow (the backtest found 0.7 in modeled vs 21.8 in measured at Stowe), so measured
//   snow is used wherever it exists. Without it, the model's hourly snowfall is used.
// Returns { score, factors } or { score: null, reason }.
export function scoreDay(hourly, date, { freshSnow = null } = {}) {
  const at = (h) => hourly.time.indexOf(`${date}T${String(h).padStart(2, '0')}:00`);
  const start = at(SKI_HOURS.start);
  const end = at(SKI_HOURS.end);
  if (start === -1 || end === -1) return { score: null, reason: `No hourly weather for ${date}` };
  const skiHours = Array.from({ length: end - start + 1 }, (_, k) => start + k);
  if (start - FRESH_SNOW_HOURS + 1 < 0) return { score: null, reason: `Not enough weather history before ${date}` };

  const temps = skiHours.map((i) => hourly.temperature[i]);
  const winds = skiHours.map((i) => hourly.windSpeed[i]);
  if ([...temps, ...winds].some((v) => v === null || v === undefined)) {
    return { score: null, reason: `Hourly temperature or wind missing for ${date}` };
  }
  const ice = rateIciness(hourly, start);
  if (ice.level === null) return { score: null, reason: `Iciness unavailable for ${date}: ${ice.reason}` };

  const raw = {
    fresh_snow: freshSnow ?? round1(sum(hourly.snowfall.slice(start - FRESH_SNOW_HOURS + 1, start + 1))),
    surface: ice.level,
    temperature: Math.round(Math.max(...temps)),
    wind: Math.round(Math.max(...winds)),
    rain: Math.round(sum(skiHours.map((i) => hourly.rain[i])) * 100) / 100,
  };
  const factors = Object.fromEntries(Object.entries(raw).map(([k, value]) => [k, { value, points: POINTS[k](value) }]));
  const score = Math.round(sum(Object.entries(WEIGHTS).map(([k, w]) => w * factors[k].points)));
  return { score, factors };
}

const UNITS = { fresh_snow: '″ fresh', surface: ' ice', temperature: '°F high', wind: ' mph wind', rain: '″ rain' };
const show = (k, v) => (k === 'surface' ? `${v[0].toUpperCase()}${v.slice(1)}${UNITS[k]}` : `${v}${UNITS[k]}`);

// "Sat 82: 9″ fresh (90), Low ice (100), 22°F high (100), 25 mph wind (60), 0″ rain (100)"
export function describeDay(label, day) {
  if (day.score === null) return `${label}: no score (${day.reason})`;
  const parts = Object.keys(WEIGHTS).map((k) => `${show(k, day.factors[k].value)} (${day.factors[k].points})`);
  return `${label} ${day.score}: ${parts.join(', ')}`;
}

// weekend: [{ date, label, freshSnow? }] for Saturday and Sunday (or just one day).
// Returns { score, explanation, days } where score is the average of the day scores,
// or null if any day can't be scored.
export function scoreWeekend(hourly, weekend) {
  const days = weekend.map(({ date, label, freshSnow }) => ({ date, label, ...scoreDay(hourly, date, { freshSnow }) }));
  const missing = days.find((d) => d.score === null);
  const explanation = days.map((d) => describeDay(d.label, d)).join(' · ');
  if (missing) return { score: null, reason: missing.reason, explanation, days };
  return { score: Math.round(sum(days.map((d) => d.score)) / days.length), explanation, days };
}
