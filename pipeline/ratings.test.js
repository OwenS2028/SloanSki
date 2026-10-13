// Tests for rating bands and reason lines. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, addRatings, reasonFor, formatDrive } from './ratings.js';

test('weekend snow bands: 6+ great, 2 to 6 ok, under 2 poor', () => {
  assert.equal(BANDS.forecast_snowfall_weekend(6), 'great');
  assert.equal(BANDS.forecast_snowfall_weekend(5.9), 'ok');
  assert.equal(BANDS.forecast_snowfall_weekend(2), 'ok');
  assert.equal(BANDS.forecast_snowfall_weekend(1.9), 'poor');
});

test('48h snow bands: 4+ great, 1 to 4 ok, under 1 poor', () => {
  assert.equal(BANDS.snowfall_48h(4), 'great');
  assert.equal(BANDS.snowfall_48h(3.9), 'ok');
  assert.equal(BANDS.snowfall_48h(1), 'ok');
  assert.equal(BANDS.snowfall_48h(0.9), 'poor');
});

test('temperature bands: 5 to 28 great, -5 to 34 ok, otherwise poor', () => {
  for (const t of [5, 17, 28]) assert.equal(BANDS.temperature(t), 'great');
  for (const t of [-5, 4, 29, 34]) assert.equal(BANDS.temperature(t), 'ok');
  for (const t of [-6, 35, 50]) assert.equal(BANDS.temperature(t), 'poor');
});

test('iciness bands: low great, moderate ok, high poor', () => {
  assert.equal(BANDS.iciness('low'), 'great');
  assert.equal(BANDS.iciness('moderate'), 'ok');
  assert.equal(BANDS.iciness('high'), 'poor');
});

test('addRatings rates each metric, and gives null for a missing value', () => {
  const r = {
    forecast_snowfall_weekend: { value: 7 },
    snowfall_48h: { value: null },
    temperature: { value: 20 },
    iciness: { value: 'high' },
  };
  addRatings(r);
  assert.equal(r.forecast_snowfall_weekend.rating, 'great');
  assert.equal(r.snowfall_48h.rating, null);
  assert.equal(r.temperature.rating, 'great');
  assert.equal(r.iciness.rating, 'poor');
});

const conditions = (weekend, new48, ice) => ({
  forecast_snowfall_weekend: { value: weekend },
  snowfall_48h: { value: new48 },
  iciness: { value: ice },
});

test('reason: rules apply in order, first match wins', () => {
  const far = { drive_minutes_from_cambridge: 200 };
  assert.equal(reasonFor(conditions(8, 5, 'high'), far), 'Storm incoming: 8″ forecast by Sunday.');
  assert.equal(reasonFor(conditions(1, 5, 'high'), far), '5″ of fresh snow in the last 48 hours.');
  assert.equal(reasonFor(conditions(3, 0, 'high'), far), 'Rain then a hard freeze. Tune your edges.');
  assert.equal(reasonFor(conditions(3, 0, 'low'), far), 'A few inches on the way: 3″ by Sunday.');
  assert.equal(reasonFor(conditions(0, 0, 'low'), { drive_minutes_from_cambridge: 60 }), 'Close by: ~1 hour from Cambridge.');
  assert.equal(reasonFor(conditions(0, 0, 'low'), far), 'Quiet weekend. Expect groomers, not powder.');
});

test('reason: missing values do not crash and fall through to later rules', () => {
  assert.equal(reasonFor(conditions(null, null, null), { drive_minutes_from_cambridge: null }), 'Quiet weekend. Expect groomers, not powder.');
});

test('formatDrive rounds to an approximate time', () => {
  assert.equal(formatDrive(24), '~25 min');
  assert.equal(formatDrive(60), '~1 hour');
  assert.equal(formatDrive(75), '~1.5 hours');
  assert.equal(formatDrive(215), '~3.5 hours');
  assert.equal(formatDrive(240), '~4 hours');
});

test('overall score bands: 70+ great, 45 to 69 ok, under 45 poor', () => {
  assert.equal(BANDS.overall(70), 'great');
  assert.equal(BANDS.overall(69), 'ok');
  assert.equal(BANDS.overall(45), 'ok');
  assert.equal(BANDS.overall(44), 'poor');
});
