// Weather from Open-Meteo (https://open-meteo.com): the 7-day daily forecast, the
// current temperature, and hourly weather for the past 7 days plus the next 7
// (used by the iciness formula), at each resort's mid-mountain point.
// Free for non-commercial use; the page must credit "Weather data by Open-Meteo.com".

import { fetchWithRetry } from '../http.js';
import { metric, missingMetric, round } from '../metric.js';
import { TIME_ZONE, FORECAST_DAYS, toUtc } from '../dates.js';

const SOURCE = 'Open-Meteo forecast (weather model)';
const CURRENT_SOURCE = 'Open-Meteo current conditions (weather model estimate)';
const FORECAST_STALE_HOURS = 12;
const CURRENT_STALE_HOURS = 6;

// Our metric names -> Open-Meteo's variable names, units, and how many decimals to keep.
const DAILY = {
  snowfall: { variable: 'snowfall_sum', unit: 'in', expectedUnit: 'inch', decimals: 1 },
  rain: { variable: 'rain_sum', unit: 'in', expectedUnit: 'inch', decimals: 2 },
  temp_high: { variable: 'temperature_2m_max', unit: '°F', expectedUnit: '°F', decimals: 0 },
  temp_low: { variable: 'temperature_2m_min', unit: '°F', expectedUnit: '°F', decimals: 0 },
  wind_speed: { variable: 'wind_speed_10m_max', unit: 'mph', expectedUnit: 'mp/h', decimals: 0 },
};

// Hourly variables the iciness formula needs, with the units we expect back.
const HOURLY = {
  temperature: { variable: 'temperature_2m', expectedUnit: '°F' },
  rain: { variable: 'rain', expectedUnit: 'inch' },
  snowfall: { variable: 'snowfall', expectedUnit: 'inch' },
  weatherCode: { variable: 'weather_code', expectedUnit: 'wmo code' },
  snowDepthFt: { variable: 'snow_depth', expectedUnit: 'ft' },
  windSpeed: { variable: 'wind_speed_10m', expectedUnit: 'mp/h' }, // for the overall score
};

const BASE_PARAMS = {
  timezone: TIME_ZONE,
  forecast_days: String(FORECAST_DAYS),
  past_days: '7', // hourly history for the iciness formula's 7-day look-back
  temperature_unit: 'fahrenheit',
  wind_speed_unit: 'mph',
  precipitation_unit: 'inch',
  daily: Object.values(DAILY).map((d) => d.variable).join(','),
  current: 'temperature_2m',
  hourly: Object.values(HOURLY).map((h) => h.variable).join(','),
};

function requestUrl(lats, lons) {
  const params = new URLSearchParams({ latitude: lats.join(','), longitude: lons.join(','), ...BASE_PARAMS });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

// Open-Meteo states its units in every response. If they ever differ from what
// we expect, stop rather than silently store numbers in the wrong unit.
function checkUnits(location) {
  for (const { variable, expectedUnit } of Object.values(DAILY)) {
    if (location.daily_units[variable] !== expectedUnit) {
      throw new Error(`Open-Meteo returned ${variable} in "${location.daily_units[variable]}", expected "${expectedUnit}"`);
    }
  }
  if (location.current_units.temperature_2m !== '°F') throw new Error('Open-Meteo current temperature is not in °F');
  for (const { variable, expectedUnit } of Object.values(HOURLY)) {
    if (location.hourly_units[variable] !== expectedUnit) {
      throw new Error(`Open-Meteo returned hourly ${variable} in "${location.hourly_units[variable]}", expected "${expectedUnit}"`);
    }
  }
}

function failedResort(days, reason) {
  const missing = (unit, staleAfterHours, source = SOURCE) => missingMetric({ unit, source, reason, staleAfterHours });
  return {
    temperature: missing('°F', CURRENT_STALE_HOURS, CURRENT_SOURCE),
    forecast_daily: days.map(({ date }) => ({
      date,
      ...Object.fromEntries(Object.entries(DAILY).map(([key, d]) => [key, missing(d.unit, FORECAST_STALE_HOURS)])),
    })),
    weather: null, // no hourly weather, so iciness can't be calculated
    failure: reason,
  };
}

// Returns { [resortId]: { temperature, forecast_daily, weather } }. `weather` is the
// hourly series for the iciness formula; it is used by the pipeline, not written
// to conditions.json. Never throws: if the
// request fails, every value is null with the reason, so the gap is visible.
export async function fetchOpenMeteo(resorts, { now, days }) {
  const fetchedAt = now.toISOString();
  const located = resorts.filter((r) => r.lat !== null && r.lon !== null);
  const result = {};

  for (const r of resorts) {
    if (r.lat === null || r.lon === null) {
      result[r.id] = failedResort(days, 'Resort has no coordinates in resorts.json, so no weather lookup was possible');
    }
  }

  let locations;
  try {
    // One request for every resort: Open-Meteo returns a list in the same order.
    const response = await fetchWithRetry(requestUrl(located.map((r) => r.lat), located.map((r) => r.lon)));
    locations = await response.json();
    if (!Array.isArray(locations) || locations.length !== located.length) {
      throw new Error(`Open-Meteo returned ${locations.length ?? 'no'} locations, expected ${located.length}`);
    }
    locations.forEach(checkUnits);
  } catch (err) {
    const reason = `Open-Meteo request failed: ${err.message}`;
    for (const r of located) result[r.id] = failedResort(days, reason);
    return { result, error: reason };
  }

  located.forEach((resort, i) => {
    const loc = locations[i];
    // A link to just this resort's data, so any number can be checked by hand.
    const sourceUrl = requestUrl([resort.lat], [resort.lon]);
    const dateIndex = new Map(loc.daily.time.map((date, idx) => [date, idx]));

    const forecast_daily = days.map(({ date }) => {
      const idx = dateIndex.get(date);
      const entry = { date };
      for (const [key, d] of Object.entries(DAILY)) {
        const raw = idx === undefined ? null : loc.daily[d.variable][idx];
        entry[key] = raw === null
          ? missingMetric({
              unit: d.unit, source: SOURCE, sourceUrl, fetchedAt, staleAfterHours: FORECAST_STALE_HOURS,
              reason: idx === undefined ? `Open-Meteo returned no forecast for ${date}` : `Open-Meteo returned no ${d.variable} for ${date}`,
            })
          // observed_at is null: Open-Meteo doesn't say when its forecast was issued,
          // so the page measures age from fetched_at instead.
          : metric({ value: round(raw, d.decimals), unit: d.unit, source: SOURCE, sourceUrl, fetchedAt, staleAfterHours: FORECAST_STALE_HOURS });
      }
      return entry;
    });

    const temp = loc.current?.temperature_2m;
    const temperature = temp === null || temp === undefined
      ? missingMetric({ unit: '°F', source: CURRENT_SOURCE, sourceUrl, fetchedAt, staleAfterHours: CURRENT_STALE_HOURS, reason: 'Open-Meteo returned no current temperature' })
      : metric({
          value: round(temp, 0), unit: '°F', source: CURRENT_SOURCE, sourceUrl, fetchedAt,
          observedAt: toUtc(loc.current.time, loc.utc_offset_seconds), staleAfterHours: CURRENT_STALE_HOURS,
        });

    // Hourly series in the shape rateIciness() expects (see pipeline/iciness.js).
    const hourly = Object.fromEntries(Object.entries(HOURLY).map(([key, h]) => [key, loc.hourly[h.variable]]));
    hourly.time = loc.hourly.time;
    const weather = {
      hourly,
      currentHour: loc.current?.time ? `${loc.current.time.slice(0, 13)}:00` : null, // "2026-10-13T14:15" -> "2026-10-13T14:00"
      utcOffsetSeconds: loc.utc_offset_seconds,
      sourceUrl,
      fetchedAt,
    };

    result[resort.id] = { temperature, forecast_daily, weather };
  });

  return { result, error: null };
}
