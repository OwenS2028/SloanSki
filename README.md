# Sloan Ski Dashboard

Ranks New England ski resorts by current conditions so MIT Sloan students can pick where to ski each weekend.

> **Status:** skeleton only. All conditions are **mock data**. Real data sources and the ranking formula come in later steps.

## How it works

The project has two halves that never talk to each other directly. The only thing they share is one file.

```
  pipeline/build-conditions.js  ──writes──▶  public/data/conditions.json  ◀──reads──  React app (src/)
          (gathers data)                       (every number lives here)                (only displays)
```

1. **The data pipeline** (`pipeline/`) is a script that gathers conditions for every resort and writes them to `public/data/conditions.json`. Eventually it will run on a schedule and fetch real data; for now it writes made-up values.
2. **The frontend** (`src/`) is a web page built with React. It reads the JSON files and shows them. It **never calculates or changes a condition value**: every number you see on the page is in the JSON, so you can open the file and check it by hand.

The frontend does work out one thing on its own: how old each value is and whether to flag it as stale. That comes from timestamps, not from the conditions themselves.

## Folder structure

```
SloanSki/
├── README.md
├── package.json              # project dependencies + npm scripts (shortcuts like `npm run dev`)
├── vite.config.js            # settings for Vite, the dev server/build tool
├── index.html                # page shell; React draws everything inside <div id="root">
├── pipeline/
│   └── build-conditions.js   # reads resorts.json, writes conditions.json (mock for now)
├── public/
│   └── data/
│       ├── resorts.json      # static resort info, edited by hand
│       └── conditions.json   # generated; only the pipeline writes this
└── src/
    ├── main.jsx              # starts React
    ├── App.jsx               # loads both JSON files, lists the resorts
    ├── ResortCard.jsx        # one resort: current conditions table + 7-day forecast table
    └── freshness.js          # "how old is this?" and "is it stale?" helpers
```

Files in `public/` are served exactly as they are, so the page downloads `/data/conditions.json` when it loads. That means the pipeline can update the data without rebuilding the app.

## Running it locally

You need [Node.js](https://nodejs.org) (version 20 or newer). Then, in this folder:

```bash
npm install
```

Downloads React and Vite into `node_modules/`. Only needed once, or after dependencies change.

```bash
npm run pipeline
```

Regenerates `public/data/conditions.json`. Mock timestamps are relative to when you run it, so re-run this if the page shows everything as stale.

```bash
npm run dev
```

Starts the site at http://localhost:5173. It reloads automatically when you edit files. Press `Ctrl+C` to stop it.

## Data files

### `resorts.json`: static resort info

A list of resorts. These details rarely change and are edited by hand.

| Field | Meaning |
|---|---|
| `id` | Short, permanent key that links this resort to its entry in `conditions.json`. Never change it, even if the name changes. |
| `name` | Name shown on the page |
| `state` | Two-letter code. New England only: VT, NH, ME, MA, CT, RI |
| `lat`, `lon` | Location in decimal degrees (used later to look up forecasts) |
| `website` | Resort homepage |
| `total_trails` | Total trails on the mountain, so open trails can be shown as "42 of 155" |

> ⚠ The five placeholder resorts' coordinates and trail counts are **approximate** and have not been verified. Check them against each resort's website before relying on them.

### `conditions.json`: generated conditions

```json
{
  "schema_version": 1,
  "generated_at": "2026-10-05T20:15:00Z",
  "resorts": {
    "killington": { "snowfall_24h": { ... }, "forecast_daily": [ ... ], ... }
  }
}
```

| Field | Meaning |
|---|---|
| `schema_version` | Version of this file's format. Bumped if the shape changes, so the page can warn if it's out of date. |
| `generated_at` | When the pipeline wrote the file (UTC) |
| `resorts` | Conditions for each resort, looked up by the resort's `id` |

#### The metric object

Every value in the file, current or forecast, uses this same shape:

```json
{
  "value": 3,
  "unit": "in",
  "source": "mock",
  "source_url": null,
  "fetched_at": "2026-10-05T20:15:00Z",
  "observed_at": "2026-10-05T16:00:00Z",
  "missing_reason": null
}
```

| Field | Meaning |
|---|---|
| `value` | The number, or a label for iciness. `null` if we don't have it. |
| `unit` | `"in"`, `"°F"`, `"mph"`, `"trails"`, or `null` for labels |
| `source` | Where the value came from (`"mock"` for now) |
| `source_url` | A link you can open to check the value, or `null` |
| `fetched_at` | When the pipeline downloaded it |
| `observed_at` | When the **source** says the measurement was taken (for forecasts: when the forecast was issued). `null` if the source doesn't say. |
| `missing_reason` | Plain-English reason the value is missing. Required whenever `value` is `null`; otherwise `null`. |

Why `observed_at` matters: once the pipeline runs on a schedule, `fetched_at` will always look recent, even if a resort hasn't updated its snow report in days. Ages are measured from `observed_at` when it's available, and from `fetched_at` when it isn't.

#### Current conditions (one metric object each)

| Key | What it is | Unit |
|---|---|---|
| `snowfall_24h` | New snow in the past 24 hours | in |
| `snowfall_48h` | New snow in the past 48 hours. **Includes** the 24h amount, so don't add them together. | in |
| `forecast_snowfall_weekend` | Total forecast snow from today through Sunday. Has two extra fields, `period_start` and `period_end` (dates), stating the exact window. The pipeline adds up the daily forecasts to get this total. | in |
| `base_depth` | Depth of the packed snow base | in |
| `open_trails` | Trails open now (the total is in `resorts.json`) | trails |
| `temperature` | Current air temperature (summit or base will be decided when data sources are chosen) | °F |
| `iciness` | `"low"`, `"moderate"` or `"high"`. How it's worked out will be decided later; the pipeline computes it, never the frontend. | none |

#### `forecast_daily`: 7-day forecast

A list with one entry per day, from today through 6 days out:

| Field | Meaning | Unit |
|---|---|---|
| `date` | Calendar day in **Eastern time**, as `YYYY-MM-DD` | |
| `snowfall` | Forecast new snow that day | in |
| `rain` | Forecast rain that day | in |
| `temp_high` / `temp_low` | Forecast high and low temperatures | °F |
| `wind_speed` | Forecast wind speed | mph |

Each field except `date` is a metric object. The forecast stops at 7 days because weather forecasts lose most of their accuracy beyond about a week.

## Stale flags

The page highlights a value in red with a "⚠ STALE" label when it is:
- **missing**: `value` is `null`, or the field isn't in the file at all
- **old**: more than 12 hours since `observed_at` (or `fetched_at` if there's no `observed_at`)
- **untimestamped**: it has no timestamp, so its age is unknown

The 12-hour limit is `STALE_AFTER_HOURS` in `src/freshness.js`.

The mock data includes three deliberate problems so you can see the flags work: Sunday River's open trails are 20 hours old, Wachusett's base depth is missing, and one day of Loon's wind forecast is missing.

## Safety check in the pipeline

Before writing, `build-conditions.js` checks that every metric has all seven fields, that the timestamps are valid, and that every `null` value has a `missing_reason`. If anything fails, it prints the problems and **does not overwrite** `conditions.json`, so the page keeps showing the last good file.
