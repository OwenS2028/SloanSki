// Tests for the date helpers. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upcomingDays, weekendDays } from './dates.js';

// Noon UTC is morning in Boston, so these land on the intended Eastern date.
const at = (iso) => upcomingDays(new Date(`${iso}T16:00:00Z`));

test('upcomingDays starts today (Eastern) and runs 7 days', () => {
  const days = at('2026-10-13'); // a Tuesday
  assert.equal(days.length, 7);
  assert.equal(days[0].date, '2026-10-13');
  assert.equal(days[0].weekday, 2);
});

test('on a weekday, the weekend is the coming Saturday and Sunday', () => {
  assert.deepEqual(weekendDays(at('2026-10-13')), [{ date: '2026-10-17', label: 'Sat' }, { date: '2026-10-18', label: 'Sun' }]);
});

test('on a Saturday, the weekend is today and tomorrow', () => {
  assert.deepEqual(weekendDays(at('2026-10-17')).map((d) => d.date), ['2026-10-17', '2026-10-18']);
});

test('on a Sunday, the weekend is just today (not next Saturday)', () => {
  assert.deepEqual(weekendDays(at('2026-10-18')), [{ date: '2026-10-18', label: 'Sun' }]);
});
