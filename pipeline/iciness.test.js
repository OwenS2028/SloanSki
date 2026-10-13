// Tests for the iciness formula, using made-up weather where we know the right answer.
// Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateIciness } from './iciness.js';

// Builds 7 days + 1 hour of hourly weather (enough history for every rule), all
// cold and dry at 20°F with snow on the ground. `changes` edits specific hours,
// counted backwards from the rated hour: { hoursAgo: 30, temperature: 38, rain: 0.1 }.
function weather(changes = []) {
  const hours = 169;
  const hourly = {
    time: Array.from({ length: hours }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1, 0) + i * 3600 * 1000);
      return d.toISOString().slice(0, 16);
    }),
    temperature: Array(hours).fill(20),
    rain: Array(hours).fill(0),
    snowfall: Array(hours).fill(0),
    weatherCode: Array(hours).fill(3),
    snowDepthFt: Array(hours).fill(2),
  };
  const at = hours - 1;
  for (const { hoursAgo, ...values } of changes) {
    for (const [key, value] of Object.entries(values)) hourly[key][at - hoursAgo] = value;
  }
  return { hourly, at };
}

// A run of hours with the same weather, e.g. hours(40, 30, { temperature: 38 }) = 40 to 31 hours ago.
const hours = (from, to, values) => Array.from({ length: from - to }, (_, k) => ({ hoursAgo: from - k, ...values }));

test('rain, then a refreeze, no new snow -> high', () => {
  const { hourly, at } = weather(hours(40, 30, { temperature: 38, rain: 0.05 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.level, 'high');
  assert.equal(r.inputs.rain_72h_in, 0.5);
  assert.match(r.explanation, /0.5 in of rain/);
});

test('rain, refreeze, then 5 in of snow -> low (covered)', () => {
  const { hourly, at } = weather([
    ...hours(40, 30, { temperature: 38, rain: 0.05 }),
    ...hours(20, 10, { snowfall: 0.5 }),
  ]);
  assert.equal(rateIciness(hourly, at).level, 'low');
});

test('rain, refreeze, then 3 in of snow -> moderate (partly covered)', () => {
  const { hourly, at } = weather([
    ...hours(40, 30, { temperature: 38, rain: 0.05 }),
    ...hours(20, 14, { snowfall: 0.5 }),
  ]);
  assert.equal(rateIciness(hourly, at).level, 'moderate');
});

test('big thaw (reaches 40°F), then a refreeze -> high', () => {
  const { hourly, at } = weather(hours(30, 24, { temperature: 42 }));
  assert.equal(rateIciness(hourly, at).level, 'high');
});

test('small thaw (35°F), then a refreeze -> moderate', () => {
  const { hourly, at } = weather(hours(30, 24, { temperature: 35 }));
  assert.equal(rateIciness(hourly, at).level, 'moderate');
});

test('thawing right now, not refrozen yet -> moderate (soft now)', () => {
  const { hourly, at } = weather(hours(5, -1, { temperature: 45 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.level, 'moderate');
  assert.match(r.explanation, /not refrozen yet/);
});

test('freezing rain counts as a rain event even with no liquid rain total', () => {
  const { hourly, at } = weather(hours(30, 28, { weatherCode: 66 }));
  assert.equal(rateIciness(hourly, at).level, 'high');
});

test('a trace of rain below the threshold is not an event', () => {
  const { hourly, at } = weather([{ hoursAgo: 30, rain: 0.02 }, ...hours(100, 90, { snowfall: 0.5 })]);
  assert.equal(rateIciness(hourly, at).level, 'low');
});

test('cold and dry for a week -> moderate (hardpack)', () => {
  const { hourly, at } = weather();
  const r = rateIciness(hourly, at);
  assert.equal(r.level, 'moderate');
  assert.match(r.explanation, /hardpack/);
});

test('cold with recent snow -> low', () => {
  const { hourly, at } = weather(hours(100, 90, { snowfall: 0.5 }));
  assert.equal(rateIciness(hourly, at).level, 'low');
});

test('not enough history -> null with a reason', () => {
  const { hourly } = weather();
  const r = rateIciness(hourly, 50);
  assert.equal(r.level, null);
  assert.ok(r.reason);
});

test('no natural snow on the ground is mentioned in the explanation', () => {
  const { hourly, at } = weather([{ hoursAgo: 0, snowDepthFt: 0 }]);
  assert.match(rateIciness(hourly, at).explanation, /no natural snow/);
});

// ---- v1.1 rules ----

test('light rain (under 0.25 in), then a refreeze -> moderate, not high', () => {
  const { hourly, at } = weather(hours(40, 30, { temperature: 38, rain: 0.01 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.inputs.rain_72h_in, 0.1);
  assert.equal(r.level, 'moderate');
});

test('heavy rain refrozen more than 36h ago -> moderate (groomed since)', () => {
  const { hourly, at } = weather(hours(60, 50, { temperature: 38, rain: 0.05 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.level, 'moderate');
  assert.match(r.explanation, /grooming/);
});

test('heavy rain refrozen exactly 36h ago is still high', () => {
  // Rain from 46 to 37 hours ago, so the refreeze starts 36 hours ago (hours() stops one short of `to`).
  const { hourly, at } = weather(hours(46, 36, { temperature: 38, rain: 0.05 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.inputs.hours_since_refreeze, 36);
  assert.equal(r.level, 'high');
});

test('heavy rain refrozen 37h ago -> moderate (one hour past the grooming limit)', () => {
  const { hourly, at } = weather(hours(47, 37, { temperature: 38, rain: 0.05 }));
  const r = rateIciness(hourly, at);
  assert.equal(r.inputs.hours_since_refreeze, 37);
  assert.equal(r.level, 'moderate');
});
