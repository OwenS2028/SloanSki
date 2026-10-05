// Data pipeline: reads the resort list, builds conditions for each resort,
// checks the result, and writes public/data/conditions.json.
//
// For now every value is MOCK data. Later steps will replace buildMockConditions()
// with real fetchers, but the output shape (and the checks below) stay the same.
//
// Run with: npm run pipeline

import { readFileSync, writeFileSync } from 'node:fs';

const SCHEMA_VERSION = 1;
const TIME_ZONE = 'America/New_York'; // all New England resorts are on Eastern time
const FORECAST_DAYS = 7;

// Paths are resolved relative to this file, so the script works no matter
// which folder you run it from.
const RESORTS_PATH = new URL('../public/data/resorts.json', import.meta.url);
const OUTPUT_PATH = new URL('../public/data/conditions.json', import.meta.url);

// ---------- helpers ----------

const now = new Date();

function hoursAgo(hours) {
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
}

// Builds one metric in the standard shape. Every metric in the file goes through
// this function, so they can't drift apart.
function metric({ value, unit, observedHoursAgo = null, missingReason = null, extra = {} }) {
  return {
    value,
    unit,
    source: 'mock',
    source_url: null,
    fetched_at: now.toISOString(),
    observed_at: observedHoursAgo === null ? null : hoursAgo(observedHoursAgo),
    missing_reason: value === null ? missingReason : null,
    ...extra,
  };
}

// Today's calendar date in Eastern time, as { year, month, day }.
function easternToday() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

// The next FORECAST_DAYS calendar days as "YYYY-MM-DD" strings plus weekday (0 = Sunday).
// We do date math in UTC on purpose: it has no daylight-saving jumps, so adding
// one day always lands on the next calendar date.
function upcomingDays() {
  const { year, month, day } = easternToday();
  return Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, day + i));
    return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay() };
  });
}

// ---------- mock data ----------

// Made-up values generated from each resort's position in the list, so every
// resort gets different but repeatable numbers (same input -> same output).
// A few values are deliberately missing or old so the stale flags have something to show.
const ICINESS_LEVELS = ['low', 'moderate', 'high'];

function mockCurrent(resort, index) {
  const snow24 = index % 5;
  // Open trails can't exceed the resort's total; if the total is unknown, use a small number.
  const open = resort.total_trails === null
    ? 5 + (index % 10)
    : Math.round(resort.total_trails * (0.3 + (index % 6) * 0.1));
  return {
    snow24,
    snow48: snow24 + (index % 3), // 48h always includes the 24h amount
    base: resort.id === 'wachusett' ? null : 8 + ((index * 7) % 30),
    open,
    temp: 14 + ((index * 5) % 21),
    ice: ICINESS_LEVELS[index % 3],
  };
}

function buildMockForecast(resortIndex, resortId) {
  return upcomingDays().map(({ date }, i) => {
    // Simple made-up pattern that varies by day and resort.
    const snowfall = (i + resortIndex) % 3 === 0 ? 1 + (resortIndex % 6) : 0;
    const issuedHoursAgo = 3; // pretend the forecast was issued 3 hours ago

    // Deliberate gap: Loon's wind forecast is missing for the 5th day.
    const windMissing = resortId === 'loon' && i === 4;

    return {
      date,
      snowfall: metric({ value: snowfall, unit: 'in', observedHoursAgo: issuedHoursAgo }),
      rain: metric({ value: i === 2 ? 0.2 : 0, unit: 'in', observedHoursAgo: issuedHoursAgo }),
      temp_high: metric({ value: 25 + (resortIndex % 10) + i, unit: '°F', observedHoursAgo: issuedHoursAgo }),
      temp_low: metric({ value: 10 + (resortIndex % 10) + i, unit: '°F', observedHoursAgo: issuedHoursAgo }),
      wind_speed: windMissing
        ? metric({ value: null, unit: 'mph', missingReason: 'Mock gap: forecast had no wind for this day' })
        : metric({ value: 10 + ((i * 3) % 12), unit: 'mph', observedHoursAgo: issuedHoursAgo }),
    };
  });
}

// Totals daily forecast snowfall from today through the coming Sunday.
// The PIPELINE does this sum so the frontend never has to compute a value.
function weekendSnowfallTotal(forecastDaily) {
  const sundayIndex = upcomingDays().findIndex((d) => d.weekday === 0);
  const days = forecastDaily.slice(0, sundayIndex + 1);
  const extra = { period_start: days[0].date, period_end: days[days.length - 1].date };

  const missingDay = days.find((d) => d.snowfall.value === null);
  if (missingDay) {
    return metric({
      value: null,
      unit: 'in',
      missingReason: `Daily snowfall forecast missing for ${missingDay.date}`,
      extra,
    });
  }
  const total = days.reduce((sum, d) => sum + d.snowfall.value, 0);
  // Use the oldest observed_at among the days we added, so the total is never
  // shown as fresher than its least fresh input.
  const oldest = days.map((d) => d.snowfall.observed_at).sort()[0];
  return { ...metric({ value: total, unit: 'in', extra }), observed_at: oldest };
}

function buildMockConditions(resorts) {
  const result = {};
  resorts.forEach((resort, index) => {
    const m = mockCurrent(resort, index);
    const forecastDaily = buildMockForecast(index, resort.id);
    result[resort.id] = {
      snowfall_24h: metric({ value: m.snow24, unit: 'in', observedHoursAgo: 4 }),
      snowfall_48h: metric({ value: m.snow48, unit: 'in', observedHoursAgo: 4 }),
      forecast_snowfall_weekend: weekendSnowfallTotal(forecastDaily),
      base_depth:
        m.base === null
          ? metric({ value: null, unit: 'in', missingReason: 'Mock gap: resort report did not list a base depth' })
          : metric({ value: m.base, unit: 'in', observedHoursAgo: 4 }),
      // Deliberately old: Sunday River's trail report is 20 hours old.
      open_trails: metric({ value: m.open, unit: 'trails', observedHoursAgo: resort.id === 'sunday-river' ? 20 : 4 }),
      temperature: metric({ value: m.temp, unit: '°F', observedHoursAgo: 1 }),
      iciness: metric({ value: m.ice, unit: null, observedHoursAgo: 4 }),
      forecast_daily: forecastDaily,
    };
  });
  return result;
}

// ---------- validation ----------
// Refuse to write a file that breaks the schema, so the frontend never sees bad data.

const CURRENT_METRICS = [
  'snowfall_24h', 'snowfall_48h', 'forecast_snowfall_weekend',
  'base_depth', 'open_trails', 'temperature', 'iciness',
];
const DAILY_METRICS = ['snowfall', 'rain', 'temp_high', 'temp_low', 'wind_speed'];
const REQUIRED_FIELDS = ['value', 'unit', 'source', 'source_url', 'fetched_at', 'observed_at', 'missing_reason'];

function isTimestampOrNull(v) {
  return v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));
}

function checkMetric(path, m, errors) {
  if (typeof m !== 'object' || m === null) {
    errors.push(`${path}: missing`);
    return;
  }
  for (const field of REQUIRED_FIELDS) {
    if (!(field in m)) errors.push(`${path}: missing field "${field}"`);
  }
  if (typeof m.source !== 'string' || m.source === '') errors.push(`${path}: source must be a non-empty string`);
  if (!isTimestampOrNull(m.fetched_at)) errors.push(`${path}: fetched_at is not a valid timestamp`);
  if (!isTimestampOrNull(m.observed_at)) errors.push(`${path}: observed_at is not a valid timestamp`);
  if (m.value === null && !m.missing_reason) errors.push(`${path}: value is null but missing_reason is empty`);
  if (m.value !== null && m.missing_reason !== null) errors.push(`${path}: has a value but also a missing_reason`);
}

function validate(data, resorts) {
  const errors = [];
  if (!isTimestampOrNull(data.generated_at) || data.generated_at === null) errors.push('generated_at is not a valid timestamp');

  for (const resort of resorts) {
    const r = data.resorts[resort.id];
    if (!r) {
      console.warn(`Warning: no conditions for "${resort.id}"; it will show as missing.`);
      continue;
    }
    for (const key of CURRENT_METRICS) checkMetric(`${resort.id}.${key}`, r[key], errors);

    if (!Array.isArray(r.forecast_daily)) {
      errors.push(`${resort.id}.forecast_daily must be a list`);
      continue;
    }
    r.forecast_daily.forEach((day, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) errors.push(`${resort.id}.forecast_daily[${i}].date must be YYYY-MM-DD`);
      for (const key of DAILY_METRICS) checkMetric(`${resort.id}.forecast_daily[${i}].${key}`, day[key], errors);
    });
  }
  return errors;
}

// Checks the hand-edited resort list, since a typo there would break everything downstream.
const NEW_ENGLAND_STATES = ['ME', 'NH', 'VT', 'MA', 'CT', 'RI'];

function validateResorts(resorts) {
  const errors = [];
  const seen = new Set();
  for (const r of resorts) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) errors.push(`resort id "${r.id}" must be lowercase-hyphenated`);
    if (seen.has(r.id)) errors.push(`resort id "${r.id}" is used twice`);
    seen.add(r.id);
    if (!NEW_ENGLAND_STATES.includes(r.state)) errors.push(`${r.id}: state "${r.state}" is not in New England`);
    if (typeof r.verified !== 'boolean') errors.push(`${r.id}: verified must be true or false`);
  }
  return errors;
}

// ---------- main ----------

const resorts = JSON.parse(readFileSync(RESORTS_PATH, 'utf8'));

const resortErrors = validateResorts(resorts);
if (resortErrors.length > 0) {
  console.error('resorts.json has problems; conditions.json NOT written:');
  for (const e of resortErrors) console.error('  - ' + e);
  process.exit(1);
}

const data = {
  schema_version: SCHEMA_VERSION,
  generated_at: now.toISOString(),
  resorts: buildMockConditions(resorts),
};

const errors = validate(data, resorts);
if (errors.length > 0) {
  console.error('conditions.json NOT written. Problems found:');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}

// The "2" pretty-prints with indentation so the file is readable by hand.
writeFileSync(OUTPUT_PATH, JSON.stringify(data, null, 2) + '\n');
console.log(`Wrote conditions for ${Object.keys(data.resorts).length} resorts to public/data/conditions.json`);
