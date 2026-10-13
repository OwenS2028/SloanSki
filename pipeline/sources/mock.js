// Made-up conditions for every resort, for working on the page offline or
// demonstrating the stale flags. Run with: npm run pipeline:mock
//
// Values are generated from each resort's position in the list, so every resort
// gets different but repeatable numbers. Four are deliberately bad:
// Sunday River's open trails and current temperature are 20h old, Wachusett's
// base depth is missing, and Loon's wind forecast is missing for the 5th day.

import { metric, missingMetric } from '../metric.js';
import { hoursAgo } from '../dates.js';

const SOURCE = 'mock';
const STALE_HOURS = 12;
const ICINESS_LEVELS = ['low', 'moderate', 'high'];

export function buildMockConditions(resorts, { now, days }) {
  const fetchedAt = now.toISOString();
  const m = (value, unit, observedHoursAgo) => metric({
    value, unit, source: SOURCE, fetchedAt, observedAt: hoursAgo(now, observedHoursAgo), staleAfterHours: STALE_HOURS,
  });
  const gap = (unit, reason) => missingMetric({ unit, source: SOURCE, fetchedAt, staleAfterHours: STALE_HOURS, reason });

  const mockIciness = (level) => ({ ...m(level, null, 1), explanation: 'Mock value, not calculated.', inputs: {} });

  const result = {};
  resorts.forEach((resort, index) => {
    const snow24 = index % 5;
    // Open trails can't exceed the resort's total; if the total is unknown, use a small number.
    const open = resort.total_trails === null
      ? 5 + (index % 10)
      : Math.round(resort.total_trails * (0.3 + (index % 6) * 0.1));

    const forecast_daily = days.map(({ date }, i) => ({
      date,
      snowfall: m((i + index) % 3 === 0 ? 1 + (index % 6) : 0, 'in', 3),
      rain: m(i === 2 ? 0.2 : 0, 'in', 3),
      temp_high: m(25 + (index % 10) + i, '°F', 3),
      temp_low: m(10 + (index % 10) + i, '°F', 3),
      wind_speed: resort.id === 'loon' && i === 4
        ? gap('mph', 'Mock gap: forecast had no wind for this day')
        : m(10 + ((i * 3) % 12), 'mph', 3),
      iciness: mockIciness(ICINESS_LEVELS[(index + i) % 3]),
    }));

    const overall = 20 + ((index * 13) % 75);
    result[resort.id] = {
      overall: { ...m(overall, null, 1), explanation: 'Mock value, not calculated.', days: [] },
      snowfall_24h: m(snow24, 'in', 4),
      snowfall_48h: m(snow24 + (index % 3), 'in', 4), // 48h always includes the 24h amount
      base_depth: resort.id === 'wachusett'
        ? gap('in', 'Mock gap: resort report did not list a base depth')
        : m(8 + ((index * 7) % 30), 'in', 4),
      open_trails: m(open, 'trails', resort.id === 'sunday-river' ? 20 : 4),
      // Deliberately old, so the stale flag shows in the list and on the resort page.
      temperature: m(14 + ((index * 5) % 21), '°F', resort.id === 'sunday-river' ? 20 : 1),
      iciness: mockIciness(ICINESS_LEVELS[index % 3]),
      forecast_daily,
    };
  });
  return result;
}
