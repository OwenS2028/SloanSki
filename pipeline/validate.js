// Safety checks. The pipeline refuses to write a file that breaks the schema,
// so the frontend never sees bad data.

const CURRENT_METRICS = [
  'overall', 'snowfall_24h', 'snowfall_48h', 'forecast_snowfall_weekend',
  'base_depth', 'open_trails', 'temperature', 'iciness',
];
const DAILY_METRICS = ['snowfall', 'rain', 'temp_high', 'temp_low', 'wind_speed', 'iciness'];
const ICINESS_LEVELS = ['low', 'moderate', 'high'];
const RATED_METRICS = ['overall', 'snowfall_24h', 'snowfall_48h', 'forecast_snowfall_weekend', 'temperature', 'iciness'];
const RATINGS = ['great', 'ok', 'poor'];
const REQUIRED_FIELDS = [
  'value', 'unit', 'source', 'source_url', 'fetched_at', 'observed_at', 'missing_reason', 'stale_after_hours',
];
const NEW_ENGLAND_STATES = ['ME', 'NH', 'VT', 'MA', 'CT', 'RI'];

function isTimestampOrNull(v) {
  return v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));
}

function checkMetric(path, m, errors) {
  if (typeof m !== 'object' || m === null) {
    errors.push(`${path}: missing`);
    return;
  }
  for (const field of REQUIRED_FIELDS) {
    if (!(field in m)) errors.push(`${path}: missing field "${field}"`);
  }
  if (typeof m.source !== 'string' || m.source === '') errors.push(`${path}: source must be a non-empty string`);
  if (!isTimestampOrNull(m.fetched_at)) errors.push(`${path}: fetched_at is not a valid timestamp`);
  if (!isTimestampOrNull(m.observed_at)) errors.push(`${path}: observed_at is not a valid timestamp`);
  if (m.value === null && !m.missing_reason) errors.push(`${path}: value is null but missing_reason is empty`);
  if (m.value !== null && m.missing_reason !== null) errors.push(`${path}: has a value but also a missing_reason`);
  if (typeof m.value === 'number' && !Number.isFinite(m.value)) errors.push(`${path}: value is not a real number`);
  if (!(m.stale_after_hours > 0)) errors.push(`${path}: stale_after_hours must be a positive number`);
  if (path.endsWith('.overall') && m.value !== null) {
    if (!Number.isInteger(m.value) || m.value < 0 || m.value > 100) errors.push(`${path}: overall score must be a whole number from 0 to 100`);
    if (typeof m.explanation !== 'string' || m.explanation === '') errors.push(`${path}: overall score needs an explanation`);
  }
  if (path.endsWith('.iciness') && m.value !== null) {
    if (!ICINESS_LEVELS.includes(m.value)) errors.push(`${path}: iciness must be low, moderate or high`);
    if (typeof m.explanation !== 'string' || m.explanation === '') errors.push(`${path}: iciness needs an explanation`);
  }
}

export function validateConditions(data, resorts) {
  const errors = [];
  if (!isTimestampOrNull(data.generated_at) || data.generated_at === null) errors.push('generated_at is not a valid timestamp');

  for (const resort of resorts) {
    const r = data.resorts[resort.id];
    if (!r) {
      errors.push(`no conditions for "${resort.id}"`);
      continue;
    }
    for (const key of CURRENT_METRICS) checkMetric(`${resort.id}.${key}`, r[key], errors);
    for (const key of RATED_METRICS) {
      const m = r[key];
      if (!m) continue;
      if (m.value === null ? m.rating !== null : !RATINGS.includes(m.rating)) {
        errors.push(`${resort.id}.${key}: rating must be great/ok/poor (or null when the value is missing)`);
      }
    }
    if (typeof r.reason !== 'string' || r.reason === '') errors.push(`${resort.id}: reason must be a non-empty string`);

    if (!Array.isArray(r.forecast_daily)) {
      errors.push(`${resort.id}.forecast_daily must be a list`);
      continue;
    }
    r.forecast_daily.forEach((day, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) errors.push(`${resort.id}.forecast_daily[${i}].date must be YYYY-MM-DD`);
      for (const key of DAILY_METRICS) checkMetric(`${resort.id}.forecast_daily[${i}].${key}`, day[key], errors);
    });
  }
  return errors;
}

// Checks the hand-edited resort list, since a typo there would break everything downstream.
export function validateResorts(resorts) {
  const errors = [];
  const seen = new Set();
  for (const r of resorts) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) errors.push(`resort id "${r.id}" must be lowercase-hyphenated`);
    if (seen.has(r.id)) errors.push(`resort id "${r.id}" is used twice`);
    seen.add(r.id);
    if (!NEW_ENGLAND_STATES.includes(r.state)) errors.push(`${r.id}: state "${r.state}" is not in New England`);
    if (typeof r.verified !== 'boolean') errors.push(`${r.id}: verified must be true or false`);
    if (!Number.isInteger(r.drive_minutes_from_cambridge) && r.drive_minutes_from_cambridge !== null) errors.push(`${r.id}: drive_minutes_from_cambridge must be whole minutes or null`);
    if (!Array.isArray(r.passes) || r.passes.some((p) => !['Epic', 'Ikon', 'Indy'].includes(p))) errors.push(`${r.id}: passes must be a list of Epic, Ikon, Indy`);
    if (!Array.isArray(r.bonus_passes) || r.bonus_passes.some((p) => !['Epic', 'Ikon', 'Indy'].includes(p))) errors.push(`${r.id}: bonus_passes must be a list of Epic, Ikon, Indy`);
  }
  return errors;
}
