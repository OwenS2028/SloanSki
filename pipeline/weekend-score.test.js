// Tests for combining measured and forecast fresh snow. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshSnowFor, freshSnowNote } from './weekend-score.js';

// 10 days of hourly local times from Jan 1 (EST, UTC-5), with 0.5 in of model snow every hour.
const OFFSET = -5 * 3600;
const hourly = (() => {
  const time = Array.from({ length: 240 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString().slice(0, 16));
  return { time, snowfall: time.map(() => 0.5) };
})();
// NOAA maps that report 24h = 3 in, 48h = 6 in, 72h = 9 in everywhere.
const measuredAt = (endIso) => ({
  endTime: new Date(endIso),
  at: { '24h': () => 3, '48h': () => 6, '72h': () => 9 },
});
const day = '2026-01-08'; // 9am EST = 14:00 UTC; the window is Jan 5 14:00 UTC to Jan 8 14:00 UTC

test('window not started yet: all 72 hours come from the forecast', () => {
  const f = freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured: measuredAt('2026-01-05T12:00:00Z'), lat: 0, lon: 0 });
  assert.equal(f.measuredIn, null);
  assert.equal(f.inches, 36); // 72 hours x 0.5 in
  assert.equal(freshSnowNote(f), '36″ forecast');
});

test('window partly over: measured so far plus forecast for the rest', () => {
  // NOAA's analysis ends Jan 7 12:00 UTC: 46 hours into the window, so the 48h map is used.
  const f = freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured: measuredAt('2026-01-07T12:00:00Z'), lat: 0, lon: 0 });
  assert.equal(f.measuredPeriod, '48h');
  assert.equal(f.measuredIn, 6);
  assert.equal(f.forecastIn, 13); // 26 hours after the analysis, to 9am Jan 8, x 0.5 in
  assert.equal(f.inches, 19);
  assert.equal(freshSnowNote(f), '6″ measured (48h) + 13″ forecast');
});

test('the morning of: the 7am NOAA map plus the last 2 hours of forecast', () => {
  // NOAA's maps end at 12:00 UTC = 7am Eastern, two hours before the 9am window ends.
  const f = freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured: measuredAt('2026-01-08T12:00:00Z'), lat: 0, lon: 0 });
  assert.equal(f.measuredPeriod, '72h');
  assert.equal(f.measuredIn, 9);
  assert.equal(f.forecastIn, 1); // 8am and 9am x 0.5 in
  assert.equal(f.inches, 10);
});

test('window over: a map ending after 9am counts as all measured, no forecast', () => {
  const f = freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured: measuredAt('2026-01-09T00:00:00Z'), lat: 0, lon: 0 });
  assert.equal(f.forecastIn, 0);
  assert.equal(f.inches, 9);
  assert.equal(freshSnowNote(f), '9″ measured (72h)');
});

test('no NOAA data at all: falls back to the forecast', () => {
  const f = freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured: null, lat: 0, lon: 0 });
  assert.equal(f.measuredIn, null);
  assert.equal(f.inches, 36);
});

test('NOAA has no value at this spot: falls back to the forecast', () => {
  const measured = { endTime: new Date('2026-01-08T12:00:00Z'), at: { '24h': () => null, '48h': () => null, '72h': () => null } };
  assert.equal(freshSnowFor(day, { hourly, utcOffsetSeconds: OFFSET, measured, lat: 0, lon: 0 }).measuredIn, null);
});
