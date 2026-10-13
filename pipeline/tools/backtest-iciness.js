// Backtest: runs the iciness formula on every day of last winter at a few resorts,
// to see whether the thresholds give sensible results before we rely on them.
// Run with: npm run backtest:iciness
//
// Uses Open-Meteo's archive of past forecasts (the same weather model the live
// pipeline uses) and the exact same rateIciness() function as the pipeline.

import { readFileSync } from 'node:fs';
import { fetchWithRetry } from '../http.js';
import { rateIciness, RULES, RULES_VERSION } from '../iciness.js';

const RESORT_IDS = ['stowe', 'killington', 'sunday-river', 'loon', 'wachusett', 'mohawk-mountain'];
const SEASON_START = '2025-12-01';
const SEASON_END = '2026-03-31';
const HISTORY_START = '2025-11-24'; // 7 days before the season, so day 1 has full history
const RATE_AT = '09:00'; // rate each morning, when people start skiing

const resorts = JSON.parse(readFileSync(new URL('../../public/data/resorts.json', import.meta.url), 'utf8'))
  .filter((r) => RESORT_IDS.includes(r.id));

const params = new URLSearchParams({
  latitude: resorts.map((r) => r.lat).join(','),
  longitude: resorts.map((r) => r.lon).join(','),
  start_date: HISTORY_START,
  end_date: SEASON_END,
  hourly: 'temperature_2m,rain,snowfall,weather_code,snow_depth',
  timezone: 'America/New_York',
  temperature_unit: 'fahrenheit',
  precipitation_unit: 'inch',
});
const url = `https://historical-forecast-api.open-meteo.com/v1/forecast?${params}`;

console.log(`Fetching ${HISTORY_START} to ${SEASON_END} for ${resorts.length} resorts…`);
const locations = await (await fetchWithRetry(url, { timeoutMs: 120_000 })).json();

const LEVELS = ['low', 'moderate', 'high'];

// Rule sets to compare: the live rules, plus the earlier v1 for reference.
// To try a change, add a line here, e.g. 'colder refreeze': { ...RULES, REFREEZE_F: 28 }.
const VARIANTS = {
  'v1 (previous)': { ...RULES, HEAVY_RAIN_IN: 0.05, GROOMED_AFTER_HOURS: Infinity },
  [`${RULES_VERSION} (live)`]: RULES,
};
const LIVE = `${RULES_VERSION} (live)`;

// Rate every morning of the season at every resort with one rule set.
function runSeason(rules) {
  const rows = []; // { resortId, date, level, explanation }
  resorts.forEach((resort, i) => {
    const h = locations[i].hourly;
    const hourly = {
      time: h.time, temperature: h.temperature_2m, rain: h.rain, snowfall: h.snowfall,
      weatherCode: h.weather_code, snowDepthFt: h.snow_depth,
    };
    h.time.forEach((t, at) => {
      const [date, clock] = t.split('T');
      if (clock !== RATE_AT || date < SEASON_START) return;
      const r = rateIciness(hourly, at, rules);
      rows.push({ resortId: resort.id, name: resort.name, date, level: r.level, explanation: r.explanation });
    });
  });
  return rows;
}

const pct = (n, total) => `${Math.round((100 * n) / total)}%`;
const share = (rows) => Object.fromEntries(LEVELS.map((l) => [l, rows.filter((r) => r.level === l).length]));
const regionalDays = (rows) => {
  const highs = new Map();
  for (const r of rows) if (r.level === 'high') highs.set(r.date, (highs.get(r.date) ?? 0) + 1);
  return [...highs].filter(([, n]) => n >= 4).map(([date]) => date);
};

const results = Object.fromEntries(Object.entries(VARIANTS).map(([name, rules]) => [name, runSeason(rules)]));

console.log(`\nAll ${resorts.length} resorts, every morning at ${RATE_AT}, ${SEASON_START} to ${SEASON_END}:\n`);
console.log('rules'.padEnd(20) + LEVELS.map((l) => l.padStart(10)).join('') + '   regional ice days (high at 4+ resorts)');
for (const [name, rows] of Object.entries(results)) {
  const c = share(rows);
  const total = c.low + c.moderate + c.high;
  console.log(name.padEnd(20) + LEVELS.map((l) => pct(c[l], total).padStart(10)).join('') + String(regionalDays(rows).length).padStart(12));
}

const proposed = results[LIVE];
console.log(`\n${LIVE} by resort:\n`);
console.log('resort'.padEnd(16) + LEVELS.map((l) => l.padStart(10)).join(''));
for (const resort of resorts) {
  const c = share(proposed.filter((r) => r.resortId === resort.id));
  const total = c.low + c.moderate + c.high;
  console.log(resort.id.padEnd(16) + LEVELS.map((l) => pct(c[l], total).padStart(10)).join(''));
}

console.log(`\n${LIVE} by month (all resorts):\n`);
for (const month of [...new Set(proposed.map((r) => r.date.slice(0, 7)))]) {
  const c = share(proposed.filter((r) => r.date.startsWith(month)));
  const total = c.low + c.moderate + c.high;
  console.log(month.padEnd(16) + LEVELS.map((l) => pct(c[l], total).padStart(10)).join(''));
}

console.log(`\n${LIVE} regional ice days (high at 4+ resorts), with one example each:\n`);
for (const date of regionalDays(proposed)) {
  const example = proposed.find((r) => r.date === date && r.level === 'high');
  console.log(`  ${date}  ${example.name}: ${example.explanation}`);
}
