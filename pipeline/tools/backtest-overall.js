// Backtest: runs the overall score on every weekend of last winter at a dozen resorts,
// to check the spread of scores and whether the top-scored days were real storm days.
// Run with: npm run backtest:overall
//
// Uses Open-Meteo's archive of past forecasts (the same weather model the live pipeline
// uses) and the exact same scoreWeekend() as the pipeline. For the top-scored days, it
// compares the model's "fresh snow" with NOAA's measured 72-hour snowfall.

import { readFileSync } from 'node:fs';
import { fetchWithRetry } from '../http.js';
import { scoreWeekend, WEIGHTS, SCORE_VERSION } from '../overall.js';
import { loadGrid, mapUrl } from '../sources/nohrsc.js';

const RESORT_IDS = [
  'jay-peak', 'stowe', 'sugarbush', 'killington', 'sunday-river', 'sugarloaf',
  'loon', 'cannon', 'wildcat', 'wachusett', 'jiminy-peak', 'mohawk-mountain',
];
const FIRST_SATURDAY = '2025-12-06';
const LAST_SUNDAY = '2026-03-29';
const HISTORY_START = '2025-11-28'; // 8 days before the first Saturday, for the look-backs

const resorts = JSON.parse(readFileSync(new URL('../../public/data/resorts.json', import.meta.url), 'utf8'))
  .filter((r) => RESORT_IDS.includes(r.id));

const params = new URLSearchParams({
  latitude: resorts.map((r) => r.lat).join(','),
  longitude: resorts.map((r) => r.lon).join(','),
  start_date: HISTORY_START,
  end_date: LAST_SUNDAY,
  hourly: 'temperature_2m,rain,snowfall,weather_code,snow_depth,wind_speed_10m',
  timezone: 'America/New_York',
  temperature_unit: 'fahrenheit',
  precipitation_unit: 'inch',
  wind_speed_unit: 'mph',
});
console.log(`Fetching ${HISTORY_START} to ${LAST_SUNDAY} for ${resorts.length} resorts…`);
const locations = await (await fetchWithRetry(`https://historical-forecast-api.open-meteo.com/v1/forecast?${params}`, { timeoutMs: 180_000 })).json();

// Every Saturday-Sunday pair in the season.
const weekends = [];
for (let d = new Date(`${FIRST_SATURDAY}T00:00:00Z`); d <= new Date(`${LAST_SUNDAY}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 7)) {
  const sat = d.toISOString().slice(0, 10);
  const sun = new Date(d.getTime() + 864e5).toISOString().slice(0, 10);
  weekends.push([{ date: sat, label: 'Sat' }, { date: sun, label: 'Sun' }]);
}

// NOAA's measured snowfall for the 72 hours before each day (map ending 12:00 UTC = 7am Eastern).
console.log('Reading NOAA measured 72h snowfall for each weekend day…');
const measured = new Map(); // date -> grid lookup (or null if NOAA has no map)
for (const day of weekends.flat()) {
  try { measured.set(day.date, await loadGrid(mapUrl('72h', new Date(`${day.date}T12:00:00Z`)))); }
  catch { measured.set(day.date, null); }
}
const noaaFor = (resort, date) => {
  const grid = measured.get(date);
  const v = grid ? grid(resort.lat, resort.lon) : null;
  return v === null ? null : Math.round(v * 10) / 10;
};

function run(useMeasured) {
  const results = [];
  resorts.forEach((resort, i) => {
    const h = locations[i].hourly;
    const hourly = {
      time: h.time, temperature: h.temperature_2m, rain: h.rain, snowfall: h.snowfall,
      weatherCode: h.weather_code, snowDepthFt: h.snow_depth, windSpeed: h.wind_speed_10m,
    };
    for (const weekend of weekends) {
      const days = useMeasured ? weekend.map((d) => ({ ...d, freshSnow: noaaFor(resort, d.date) })) : weekend;
      results.push({ resort, weekend: weekend[0].date, ...scoreWeekend(hourly, days) });
    }
  });
  return results;
}

function report(title, results) {
  const scored = results.filter((r) => r.score !== null);
  console.log(`\n══ ${title} ══  (${scored.length} of ${results.length} resort-weekends scored)\n`);
  console.log('Weekend scores:');
  for (const [lo, hi] of [[0, 20], [20, 40], [40, 60], [60, 80], [80, 101]]) {
    const n = scored.filter((r) => r.score >= lo && r.score < hi).length;
    console.log(`  ${String(lo).padStart(2)}-${hi === 101 ? 100 : hi - 1}  ${'█'.repeat(Math.round((50 * n) / scored.length)).padEnd(50)} ${n} (${Math.round((100 * n) / scored.length)}%)`);
  }
  console.log('\nFactor points (avg / spread):  ' + Object.keys(WEIGHTS).map((k) => {
    const pts = scored.flatMap((r) => r.days).map((d) => d.factors[k].points);
    const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
    const sd = Math.sqrt(pts.reduce((a, b) => a + (b - avg) ** 2, 0) / pts.length);
    return `${k} ${avg.toFixed(0)}/${sd.toFixed(0)}`;
  }).join(' · '));
  console.log('\nTop 10 resort-days:');
  scored.flatMap((r) => r.days.map((d) => ({ resort: r.resort, ...d })))
    .sort((a, b) => b.score - a.score).slice(0, 10)
    .forEach((d) => console.log(`  ${d.date} ${d.label}  ${String(d.score).padStart(3)}  ${d.resort.short_name.padEnd(16)} fresh ${String(d.factors.fresh_snow.value).padStart(5)}″ (model ${String(d.factors.fresh_snow.value === noaaFor(d.resort, d.date) ? '—' : '').padEnd(1)})  ${d.factors.surface.value} ice, ${d.factors.temperature.value}°F, ${d.factors.wind.value} mph, ${d.factors.rain.value}″ rain`));
  console.log('\nEach weekend\'s #1:  ' + weekends.map((w) => {
    const best = scored.filter((r) => r.weekend === w[0].date).sort((a, b) => b.score - a.score)[0];
    return best ? `${w[0].date.slice(5)} ${best.resort.short_name} ${best.score}` : `${w[0].date.slice(5)} —`;
  }).join(' · '));
}

report('A. Fresh snow from the weather model', run(false));
report('B. Fresh snow from NOAA measurements', run(true));
