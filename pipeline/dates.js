// Date helpers. All New England resorts are on Eastern time, and "Saturday"
// means Saturday at the mountain, so forecast days are Eastern calendar dates.

export const TIME_ZONE = 'America/New_York';
export const FORECAST_DAYS = 7;

export function hoursAgo(now, hours) {
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
}

// Today's calendar date in Eastern time, as { year, month, day }.
function easternToday(now) {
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
// Date math is done in UTC on purpose: it has no daylight-saving jumps, so adding
// one day always lands on the next calendar date.
export function upcomingDays(now) {
  const { year, month, day } = easternToday(now);
  return Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, day + i));
    return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay() };
  });
}

// Converts a local time with no offset ("2026-10-05T18:15", as Open-Meteo gives it),
// plus that place's UTC offset in seconds, to a UTC timestamp like every other time in our file.
export function toUtc(localTime, utcOffsetSeconds) {
  return new Date(Date.parse(`${localTime}:00Z`) - utcOffsetSeconds * 1000).toISOString();
}

// The weekend the site is about: the coming Saturday and the Sunday after it.
// On a Sunday, Saturday has passed, so "the weekend" is just today.
// days: from upcomingDays(). Returns [{ date, label: 'Sat' | 'Sun' }].
export function weekendDays(days) {
  if (days[0]?.weekday === 0) return [{ date: days[0].date, label: 'Sun' }];
  const sat = days.findIndex((d) => d.weekday === 6);
  if (sat === -1) return [];
  const weekend = [{ date: days[sat].date, label: 'Sat' }];
  if (days[sat + 1]) weekend.push({ date: days[sat + 1].date, label: 'Sun' });
  return weekend;
}
