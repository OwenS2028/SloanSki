// Observed new snowfall from NOAA's National Snowfall Analysis (NOHRSC):
// https://www.nohrsc.noaa.gov/snowfall/
// NOAA publishes a map of measured snowfall for the whole US every 12 hours
// (ending 00:00 and 12:00 UTC), built from weather stations and radar. Each
// map is a GeoTIFF: a grid of numbers where each cell covers 0.04° x 0.04°
// (about 3-4 km in New England). We read the cell each resort sits in.
// NOAA data is US government work and in the public domain.

import { fromArrayBuffer } from 'geotiff';
import { fetchWithRetry } from '../http.js';
import { metric, missingMetric, round } from '../metric.js';

const SOURCE = 'NOAA National Snowfall Analysis v2';
const STALE_HOURS = 18; // a new map every 12h, plus a few hours for NOAA to publish it
const NO_DATA = -99999; // the grid's value for "no analysis here"
const HOURS_TO_LOOK_BACK = 48; // if no map this recent exists, report the gap

// Analysis end times to try, newest first: the most recent 00:00 or 12:00 UTC, then earlier.
function candidateEndTimes(now) {
  const latest = new Date(now);
  latest.setUTCMinutes(0, 0, 0);
  latest.setUTCHours(latest.getUTCHours() >= 12 ? 12 : 0);
  const times = [];
  for (let h = 0; h <= HOURS_TO_LOOK_BACK; h += 12) times.push(new Date(latest.getTime() - h * 3600 * 1000));
  return times;
}

// e.g. https://www.nohrsc.noaa.gov/snowfall_v2/data/202602/sfav2_CONUS_24h_2026021512.tif
export function mapUrl(period, endTime) {
  const iso = endTime.toISOString(); // "2026-02-15T12:00:00.000Z"
  const yyyymm = iso.slice(0, 4) + iso.slice(5, 7);
  const stamp = yyyymm + iso.slice(8, 10) + iso.slice(11, 13);
  return `https://www.nohrsc.noaa.gov/snowfall_v2/data/${yyyymm}/sfav2_CONUS_${period}_${stamp}.tif`;
}

// Note: the geotiff library may print "ran off the end of the buffer before finding
// EOI_CODE" while decompressing NOAA's files. It's harmless: on 2026-10-05 we checked
// the values at all 60 resorts against NOAA's NetCDF copy of the same maps, and they
// matched exactly.
export async function loadGrid(url) {
  const response = await fetchWithRetry(url, { timeoutMs: 60_000 });
  const image = await (await fromArrayBuffer(await response.arrayBuffer())).getImage();
  const [values] = await image.readRasters();
  const [originLon, originLat] = image.getOrigin(); // top-left corner of the grid
  const [cellWidth, cellHeight] = image.getResolution(); // 0.04, -0.04 (negative: rows go south)
  const width = image.getWidth();
  const height = image.getHeight();

  // The value of the grid cell containing (lat, lon), or null outside the grid.
  return function valueAt(lat, lon) {
    const row = Math.floor((lat - originLat) / cellHeight);
    const col = Math.floor((lon - originLon) / cellWidth);
    if (row < 0 || row >= height || col < 0 || col >= width) return null;
    const v = values[row * width + col];
    return v === NO_DATA ? null : v;
  };
}

// Finds the newest analysis time that NOAA has published (a 404 means "not yet").
async function findLatestGrid(now) {
  for (const endTime of candidateEndTimes(now)) {
    const url = mapUrl('24h', endTime);
    try {
      return { endTime, url, valueAt: await loadGrid(url) };
    } catch (err) {
      if (err.status !== 404) throw err;
    }
  }
  throw new Error(`no NOAA snowfall analysis published in the last ${HOURS_TO_LOOK_BACK} hours`);
}

function readMetric(valueAt, resort, { url, endTime, fetchedAt }) {
  const common = { unit: 'in', source: SOURCE, sourceUrl: url, fetchedAt, staleAfterHours: STALE_HOURS };
  if (resort.lat === null || resort.lon === null) {
    return missingMetric({ ...common, reason: 'Resort has no coordinates in resorts.json' });
  }
  const inches = valueAt(resort.lat, resort.lon); // the GeoTIFF maps are in inches (checked against NOAA's NetCDF, which is in meters)
  if (inches === null) return missingMetric({ ...common, reason: 'NOAA analysis has no data for this location' });
  return metric({ ...common, value: round(inches, 1), observedAt: endTime.toISOString() });
}

// Returns { result: { [resortId]: { snowfall_24h, snowfall_48h } }, error, measured }. Never throws.
// `measured` hands the 24h/48h/72h maps to the overall score (pipeline/weekend-score.js);
// it isn't written to conditions.json.
export async function fetchNohrsc(resorts, { now }) {
  const fetchedAt = now.toISOString();
  const result = {};
  const fail = (reason) => missingMetric({ unit: 'in', source: SOURCE, fetchedAt, staleAfterHours: STALE_HOURS, reason });

  let latest;
  try {
    latest = await findLatestGrid(now);
  } catch (err) {
    const reason = `NOAA snowfall request failed: ${err.message}`;
    for (const r of resorts) result[r.id] = { snowfall_24h: fail(reason), snowfall_48h: fail(reason) };
    return { result, error: reason, measured: null };
  }

  // Use the 48h map ending at the same time, so the two numbers line up.
  const url48 = mapUrl('48h', latest.endTime);
  let valueAt48 = null;
  let error48 = null;
  try {
    valueAt48 = await loadGrid(url48);
  } catch (err) {
    error48 = `NOAA 48h snowfall request failed: ${err.message}`;
  }

  // The 72h map, for the overall score's fresh snow. Optional: without it, the score uses
  // the 24h/48h maps or the forecast.
  let valueAt72 = null;
  try {
    valueAt72 = await loadGrid(mapUrl('72h', latest.endTime));
  } catch {
    valueAt72 = null;
  }
  const measured = { endTime: latest.endTime, at: { '24h': latest.valueAt, '48h': valueAt48, '72h': valueAt72 } };

  for (const r of resorts) {
    result[r.id] = {
      snowfall_24h: readMetric(latest.valueAt, r, { url: latest.url, endTime: latest.endTime, fetchedAt }),
      snowfall_48h: valueAt48
        ? readMetric(valueAt48, r, { url: url48, endTime: latest.endTime, fetchedAt })
        : fail(error48),
    };
  }
  return { result, error: error48, measured };
}
