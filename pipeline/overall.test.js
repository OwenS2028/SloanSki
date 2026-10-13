// Tests for the overall score. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, WEIGHTS, scoreDay, scoreWeekend } from './overall.js';

test('weights add up to 100%', () => {
  assert.equal(Math.round(Object.values(WEIGHTS).reduce((a, b) => a + b, 0) * 100), 100);
});

test('fresh snow: 0 in = 0, 5 in = 50, 10 in or more = 100', () => {
  assert.equal(POINTS.fresh_snow(0), 0);
  assert.equal(POINTS.fresh_snow(5), 50);
  assert.equal(POINTS.fresh_snow(14), 100);
});

test('temperature: 15-30°F is ideal, 0 points at -5°F and 45°F', () => {
  for (const t of [15, 22, 30]) assert.equal(POINTS.temperature(t), 100);
  assert.equal(POINTS.temperature(5), 50);
  assert.equal(POINTS.temperature(-5), 0);
  assert.equal(POINTS.temperature(-20), 0);
  assert.equal(POINTS.temperature(45), 0);
});

test('wind: 15 mph or less = 100, 40 mph or more = 0', () => {
  assert.equal(POINTS.wind(10), 100);
  assert.equal(POINTS.wind(27.5), 50);
  assert.equal(POINTS.wind(50), 0);
});

test('rain: none = 100, a quarter inch or more = 0', () => {
  assert.equal(POINTS.rain(0), 100);
  assert.equal(POINTS.rain(0.25), 0);
});

test('surface: low 100, moderate 50, high 0', () => {
  assert.deepEqual(['low', 'moderate', 'high'].map(POINTS.surface), [100, 50, 0]);
});

// Hourly weather for 10 days starting Jan 1, with values set per hour by a function.
function hourly({ temp = () => 20, snow = () => 0, rain = () => 0, wind = () => 10 } = {}) {
  const n = 24 * 10;
  const time = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString().slice(0, 16));
  return {
    time,
    temperature: time.map((t, i) => temp(i, t)),
    snowfall: time.map((t, i) => snow(i, t)),
    rain: time.map((t, i) => rain(i, t)),
    windSpeed: time.map((t, i) => wind(i, t)),
    weatherCode: time.map(() => 3),
    snowDepthFt: time.map(() => 2),
  };
}

test('a perfect powder day scores 100', () => {
  // 1 in of snow every hour for the 10 hours before 9am on Jan 8, cold and calm, no rain.
  const h = hourly({ snow: (i, t) => (t >= '2026-01-07T23:00' && t <= '2026-01-08T08:00' ? 1 : 0) });
  const day = scoreDay(h, '2026-01-08');
  assert.equal(day.factors.fresh_snow.value, 10);
  assert.equal(day.factors.surface.value, 'low');
  assert.equal(day.score, 100);
});

test('rain during ski hours costs points', () => {
  const dry = scoreDay(hourly(), '2026-01-08').score;
  const wet = scoreDay(hourly({ rain: (i, t) => (t.startsWith('2026-01-08T1') ? 0.05 : 0) }), '2026-01-08').score;
  assert.ok(wet < dry);
});

test('only ski hours count: a windy night does not lower the score', () => {
  const calm = scoreDay(hourly(), '2026-01-08').score;
  const windyNight = scoreDay(hourly({ wind: (i, t) => (t.slice(11, 13) < '06' ? 60 : 10) }), '2026-01-08').score;
  assert.equal(windyNight, calm);
});

test('missing hours give no score, with a reason', () => {
  const day = scoreDay(hourly(), '2026-02-20');
  assert.equal(day.score, null);
  assert.ok(day.reason);
});

test('weekend score is the average of Saturday and Sunday', () => {
  const h = hourly({ snow: (i, t) => (t >= '2026-01-07T23:00' && t <= '2026-01-08T08:00' ? 1 : 0) });
  const w = scoreWeekend(h, [{ date: '2026-01-08', label: 'Sat' }, { date: '2026-01-09', label: 'Sun' }]);
  const [sat, sun] = w.days.map((d) => d.score);
  assert.equal(w.score, Math.round((sat + sun) / 2));
  assert.match(w.explanation, /^Sat \d+: .* · Sun \d+: /);
});

test('measured fresh snow, when given, replaces the weather model', () => {
  const day = scoreDay(hourly(), '2026-01-08', { freshSnow: 12 });
  assert.equal(day.factors.fresh_snow.value, 12);
  assert.equal(day.factors.fresh_snow.points, 100);
});
