// Data pipeline: reads the resort list, gathers conditions from each source,
// checks the result, and writes public/data/conditions.json.
//
// Run with:  npm run pipeline        (real data from Open-Meteo and NOAA)
//            npm run pipeline:mock   (made-up data, works offline)
//
// Sources live in pipeline/sources/. Each one returns values for every resort and
// never crashes the run: if a source fails, its values become null with the reason.

import { readFileSync, writeFileSync } from 'node:fs';
import { upcomingDays, weekendDays } from './dates.js';
import { validateConditions, validateResorts } from './validate.js';
import { weekendSnowfallTotal, unlicensedMetric, icinessMetrics } from './derived.js';
import { fetchOpenMeteo } from './sources/open-meteo.js';
import { fetchNohrsc } from './sources/nohrsc.js';
import { buildMockConditions } from './sources/mock.js';
import { addRatings, reasonFor } from './ratings.js';
import { overallMetric } from './weekend-score.js';

const SCHEMA_VERSION = 1;

// Paths are resolved relative to this file, so the script works no matter
// which folder you run it from.
const RESORTS_PATH = new URL('../public/data/resorts.json', import.meta.url);
const OUTPUT_PATH = new URL('../public/data/conditions.json', import.meta.url);

function fail(heading, problems) {
  console.error(heading);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

async function buildRealConditions(resorts, context) {
  // Both sources are independent, so ask them at the same time instead of one after the other.
  const [weather, snowfall] = await Promise.all([
    fetchOpenMeteo(resorts, context),
    fetchNohrsc(resorts, context),
  ]);
  for (const [name, source] of [['Open-Meteo', weather], ['NOAA', snowfall]]) {
    console.log(source.error ? `  ✗ ${name}: ${source.error}` : `  ✓ ${name}`);
  }

  const result = {};
  for (const resort of resorts) {
    const w = weather.result[resort.id];
    const s = snowfall.result[resort.id];
    const iciness = icinessMetrics(w, context.days);
    result[resort.id] = {
      overall: overallMetric(resort, w, snowfall.measured, weekendDays(context.days), context.now.toISOString()),
      snowfall_24h: s.snowfall_24h,
      snowfall_48h: s.snowfall_48h,
      base_depth: unlicensedMetric(resort, 'in'),
      open_trails: unlicensedMetric(resort, 'trails'),
      temperature: w.temperature,
      iciness: iciness.now,
      forecast_daily: w.forecast_daily.map((day) => ({ ...day, iciness: iciness.byDate[day.date] })),
    };
  }
  return result;
}

// ---------- main ----------

const useMock = process.argv.includes('--mock');
const now = new Date();
const context = { now, days: upcomingDays(now) };

const resorts = JSON.parse(readFileSync(RESORTS_PATH, 'utf8'));
const resortErrors = validateResorts(resorts);
if (resortErrors.length > 0) fail('resorts.json has problems; conditions.json NOT written:', resortErrors);

console.log(useMock ? 'Building MOCK conditions…' : 'Fetching conditions…');
const conditions = useMock
  ? buildMockConditions(resorts, context)
  : await buildRealConditions(resorts, context);

// The weekend total, ratings and reason line are calculated the same way for real and mock data.
for (const resort of resorts) {
  const r = conditions[resort.id];
  r.forecast_snowfall_weekend = weekendSnowfallTotal(r.forecast_daily, context.days);
  addRatings(r);
  r.reason = reasonFor(r, resort);
}

const data = {
  schema_version: SCHEMA_VERSION,
  generated_at: now.toISOString(),
  mock: useMock,
  resorts: conditions,
};

const errors = validateConditions(data, resorts);
if (errors.length > 0) fail('conditions.json NOT written. Problems found:', errors);

// The "2" pretty-prints with indentation so the file is readable by hand.
writeFileSync(OUTPUT_PATH, JSON.stringify(data, null, 2) + '\n');
console.log(`Wrote conditions for ${Object.keys(conditions).length} resorts to public/data/conditions.json`);
