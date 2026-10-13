// Display helpers shared by the screens. Nothing here creates a condition value:
// sorting and filtering only reorder what's in conditions.json, and every rating
// and reason was written by the pipeline (see pipeline/ratings.js).

export const SORTS = {
  overall: { label: 'Overall', mapLabel: (r) => `${r.c.overall?.value ?? '—'} overall` },
  weekend: { label: 'Weekend snow', mapLabel: (r) => `${r.c.forecast_snowfall_weekend.value ?? '—'}″ by Sunday` },
  new: { label: 'New snow', mapLabel: (r) => `${r.c.snowfall_48h.value ?? '—'}″ new` },
  ice: { label: 'Least icy', mapLabel: (r) => `${capitalize(r.c.iciness.value)} ice` },
  closest: { label: 'Closest', mapLabel: (r) => `${formatDrive(r.resort.drive_minutes_from_cambridge)} drive` },
};

export const DRIVE_OPTIONS = [['any', 'Any'], ['180', 'Under 3h'], ['300', 'Under 5h']];
export const PASS_OPTIONS = [['all', 'All'], ['Epic', 'Epic'], ['Ikon', 'Ikon'], ['Indy', 'Indy']];

export const STATE_NAMES = {
  ME: 'Maine', NH: 'New Hampshire', VT: 'Vermont', MA: 'Massachusetts', CT: 'Connecticut', RI: 'Rhode Island',
};
export const STATE_OPTIONS = [['all', 'All'], ...Object.keys(STATE_NAMES).map((s) => [s, s])];

// Filters come from the address bar, with safe defaults for anything unexpected.
export function readFilters(params) {
  const pick = (key, allowed, fallback) => (allowed.includes(params.get(key)) ? params.get(key) : fallback);
  return {
    sort: pick('sort', Object.keys(SORTS), 'overall'),
    drive: pick('drive', DRIVE_OPTIONS.map(([v]) => v), 'any'),
    pass: pick('pass', PASS_OPTIONS.map(([v]) => v), 'all'),
    state: pick('state', STATE_OPTIONS.map(([v]) => v), 'all'),
    view: pick('view', ['list', 'map'], 'list'),
  };
}

// Only the non-default filters go in the address, so links stay short.
export function filterParams(filters) {
  const defaults = { sort: 'overall', drive: 'any', pass: 'all', state: 'all', view: 'list' };
  return Object.fromEntries(Object.entries(filters).filter(([k, v]) => defaults[k] !== v));
}

const ICE_ORDER = { low: 0, moderate: 1, high: 2 };
const desc = (a, b) => (b ?? -1) - (a ?? -1); // bigger first; missing values last

const COMPARE = {
  overall: (a, b) => desc(a.c.overall?.value, b.c.overall?.value)
    || desc(a.c.forecast_snowfall_weekend.value, b.c.forecast_snowfall_weekend.value),
  weekend: (a, b) => desc(a.c.forecast_snowfall_weekend.value, b.c.forecast_snowfall_weekend.value)
    || desc(a.c.snowfall_48h.value, b.c.snowfall_48h.value),
  new: (a, b) => desc(a.c.snowfall_48h.value, b.c.snowfall_48h.value)
    || desc(a.c.forecast_snowfall_weekend.value, b.c.forecast_snowfall_weekend.value),
  ice: (a, b) => (ICE_ORDER[a.c.iciness.value] ?? 3) - (ICE_ORDER[b.c.iciness.value] ?? 3)
    || desc(a.c.forecast_snowfall_weekend.value, b.c.forecast_snowfall_weekend.value),
  closest: (a, b) => (a.resort.drive_minutes_from_cambridge ?? Infinity) - (b.resort.drive_minutes_from_cambridge ?? Infinity),
};

export function matchesFilters(row, { drive, pass, state }) {
  const minutes = row.resort.drive_minutes_from_cambridge;
  const driveOk = drive === 'any' || (minutes !== null && minutes <= Number(drive));
  // Bonus mountains count for their pass, and are labeled "bonus" wherever they appear.
  const passOk = pass === 'all' || (row.resort.passes ?? []).includes(pass) || (row.resort.bonus_passes ?? []).includes(pass);
  const stateOk = state === 'all' || row.resort.state === state;
  return driveOk && passOk && stateOk;
}

// All resorts paired with their conditions, sorted; `ranked` is the filtered list
// (filters apply before ranking, so rank = position in the filtered list).
export function rankResorts(resorts, conditions, filters) {
  const rows = resorts
    .filter((resort) => conditions.resorts[resort.id])
    .map((resort) => ({ resort, c: conditions.resorts[resort.id] }))
    .sort(COMPARE[filters.sort]);
  const ranked = rows.filter((row) => matchesFilters(row, filters));
  return { rows, ranked };
}

// Drive times are routing estimates, so they're shown as approximations:
// "~25 min" under an hour (nearest 5 min), otherwise the nearest half hour ("~4 hours").
// Same wording as pipeline/ratings.js, which writes the "Close by" reason line.
export function formatDrive(minutes) {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `~${Math.round(minutes / 5) * 5} min`;
  const hours = Math.round(minutes / 30) / 2;
  return `~${hours} hour${hours === 1 ? '' : 's'}`;
}

const BONUS_NOTE = {
  Ikon: 'Ikon Bonus Mountain: up to 2 days, full Ikon Pass only (not Ikon Base or Session), with blackout dates.',
};

// One tag per pass: "Indy", "Ikon bonus", or "No pass".
export function passTags(resort) {
  // `?? []` tolerates an older resorts.json without these fields (e.g. a cached copy).
  const tags = [
    ...(resort.passes ?? []).map((p) => ({ text: p, className: 'tag-accent-2' })),
    ...(resort.bonus_passes ?? []).map((p) => ({ text: `${p} bonus`, className: 'tag-outline-silver', title: BONUS_NOTE[p] })),
  ];
  return tags.length ? tags : [{ text: 'No pass', className: 'tag-outline' }];
}

// Plain-text version for the table and tooltips.
export function passLabel(resort) {
  return passTags(resort).map((t) => t.text).join(' · ');
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : '—';
}

// "THIS WEEKEND · Sat, Jan 16 – Sun, Jan 17" from the forecast dates in the file.
// Same rule as the pipeline (pipeline/dates.js weekendDays): the coming Saturday and the
// Sunday after it, or just today if today is Sunday.
export function weekendLabel(conditions) {
  const first = Object.values(conditions.resorts)[0];
  const dates = first?.forecast_daily.map((d) => d.date) ?? [];
  const weekday = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
  const day = (d) => formatDay(d, { weekday: 'short', month: 'short', day: 'numeric' });
  if (dates[0] && weekday(dates[0]) === 0) return `This weekend · ${day(dates[0])}`;
  const sat = dates.findIndex((d) => weekday(d) === 6);
  if (sat === -1 || !dates[sat + 1]) return 'This weekend';
  return `This weekend · ${day(dates[sat])} – ${day(dates[sat + 1])}`;
}

// Dates in the file are calendar days ("2026-10-17"); format them in UTC so they
// don't shift by a day in US time zones.
export function formatDay(date, options) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
}

// Short source names for small captions: drop parenthetical notes and the
// "daily snowfall added up by the pipeline" suffix.
export function shortSource(source) {
  return (source ?? '').replace(/, daily snowfall.*$/, '').replace(/ \(.*\)$/, '');
}

// Colors for each rating (from the design): great = ink, ok = silver, poor = cardinal.
export const RATING_COLOR = {
  great: 'var(--color-text)',
  ok: 'var(--color-accent-2-400)',
  poor: 'var(--color-accent)',
  none: 'var(--color-neutral-300)',
};
export const RATING_PIPS = {
  great: ['great', 'great', 'great'],
  ok: ['ok', 'ok', 'none'],
  poor: ['poor', 'none', 'none'],
  none: ['none', 'none', 'none'],
};
