# Sloan Ski Dashboard

Ranks New England ski resorts by current conditions so MIT Sloan students can pick where to ski each weekend.

> **Status:** the pipeline fetches **real** weather and new-snow data (see [Data sources](#data-sources)) and calculates an [overall weekend score](#overall-score) for every resort. The site implements the full Claude Design handoff: home list, map & table with state zoom, resort pages, How it works, and a Who's going preview. Open trails and base depth are empty until a licensed source is available, so the score can't tell whether a resort is open.

## How it works

The project has two halves that never talk to each other directly. The only thing they share is one file.

```
  pipeline/build-conditions.js  ──writes──▶  public/data/conditions.json  ◀──reads──  React app (src/)
          (gathers data)                       (every number lives here)                (only displays)
```

1. **The data pipeline** (`pipeline/`) is a script that gathers conditions for every resort and writes them to `public/data/conditions.json`. Each data source has its own file in `pipeline/sources/`. Eventually the pipeline will run on a schedule; for now you run it by hand.
2. **The frontend** (`src/`) is a web page built with React. It reads the JSON files and shows them. It **never calculates or changes a condition value**: every number you see on the page is in the JSON, so you can open the file and check it by hand.

The frontend does work out one thing on its own: how old each value is and whether to flag it as stale. That comes from timestamps, not from the conditions themselves.

## Data sources

Chosen and implemented 2026-10-05.

| Metric | Source | Notes |
|---|---|---|
| `forecast_daily` (snow, rain, high/low, wind) | [Open-Meteo](https://open-meteo.com) forecast API | 7 days, at each resort's mid-mountain `lat`/`lon`. One request covers all resorts. |
| `forecast_snowfall_weekend` | Open-Meteo | The pipeline adds up the daily snowfall from today through Sunday. |
| `temperature` | Open-Meteo "current" value | A model estimate at mid-mountain, **not** a thermometer reading. |
| `snowfall_24h`, `snowfall_48h` | [NOAA National Snowfall Analysis](https://www.nohrsc.noaa.gov/snowfall/) | Measured snowfall maps (weather stations + radar), published twice daily; the pipeline reads the value at each resort's point. Independent and consistent across resorts. Can undercount mountain snow, because most stations are in valleys. |
| `iciness` (now and each forecast morning) | Calculated by the pipeline from Open-Meteo's hourly weather: the past 7 days plus the forecast | See [Iciness formula](#iciness-formula). |
| `base_depth`, `open_trails` | **None yet.** Written as `null` with the reason "No licensed source yet", plus a link to the resort's own `snow_report_url`. | The intended source is the [SnoCountry feed API](https://feeds.snocountry.net/): resort-submitted reports covering all 60 resorts, with a report timestamp. It needs a purchased key; access has been requested. |

**Map zoom.** Pick a state in the State filter, or click a state on the map, and the map is redrawn fitted to that state ("← All of New England" zooms back out). The list and table narrow to that state, and the ranks, top-3 badges and dot sizes are all worked out among that state's resorts, so its best resort gets the biggest dot.

**Dot sizes.** Each dot's size shows how good a resort is on the current sort, relative to the best resort in your filters. The sizes are then scaled down as far as needed so that **no dot or rank badge covers another resort's center** (`src/lib/mapSizing.js`, tested in `mapSizing.test.js`). Smaller dots are drawn on top. Two exceptions:
- **Resorts on nearly the same spot** at the current scale (e.g. Killington and Pico on the New England view) can't be separated by size. They're left as they are, and the smaller dot stays on top.
- **A rank badge crowded against a neighbor** overlaps at any size, so neither dot is allowed to grow past that.

The all-of-New-England view therefore has smaller dots (about 9px) than the state views (up to 16px).

**Map outlines.** The Map & table tab draws US state outlines from the [us-atlas](https://github.com/topojson/us-atlas) package (US Census Bureau data, public domain), bundled with the site rather than loaded from a CDN. The map code and outlines (about 140 KB) only download when someone opens that tab ("code splitting").

**Terms we've agreed to by using these:**
- **Open-Meteo** is free for non-commercial use (no ads or subscriptions), under 10,000 calls a day, and requires the credit "Weather data by Open-Meteo.com" ([CC BY 4.0](https://open-meteo.com/en/licence)).
- **NOAA** data is US government work and in the public domain.

**Sources we considered and rejected:**
- **National Weather Service API:** snowfall amounts only reach about 3.5 days ahead, which isn't far enough for weekend planning. We may use it later as a cross-check.
- **Scraping resort websites directly:** it would take about 39 different parsers, and Vail, Alterra, Killington and Jiminy forbid automated collection in their terms.
- **OnTheSnow:** its terms limit use to "strictly personal use". A dashboard shared with classmates goes beyond that.
- **OpenSnow:** its API is for commercial partners only.
- **skiresort.info:** it blocks automated crawlers.

## Folder structure

```
SloanSki/
├── README.md
├── package.json              # project dependencies + npm scripts (shortcuts like `npm run dev`)
├── vite.config.js            # settings for Vite, the dev server/build tool
├── .github/workflows/
│   └── deploy.yml            # GitHub Actions: pull data, build, publish to GitHub Pages (not live yet)
├── dev/
│   └── pipeline-refresh-plugin.js  # dev-server-only: lets the page's button run the pipeline
├── index.html                # page shell; React draws everything inside <div id="root">
├── pipeline/
│   ├── build-conditions.js   # the coordinator: calls each source, checks, writes conditions.json
│   ├── sources/
│   │   ├── open-meteo.js     # 7-day forecast + current temperature
│   │   ├── nohrsc.js         # NOAA observed 24h/48h snowfall
│   │   └── mock.js           # made-up data for offline work (npm run pipeline:mock)
│   ├── derived.js            # values the pipeline calculates: weekend snow total, iciness metrics
│   ├── iciness.js            # the iciness formula (rules and thresholds)
│   ├── overall.js            # the overall weekend score (factors, points, weights)
│   ├── weekend-score.js      # live wiring: measured + forecast fresh snow, the `overall` metric
│   ├── iciness.test.js       # tests for the formula (npm test)
│   ├── tools/
│   │   ├── backtest-iciness.js  # runs the iciness formula over last winter (npm run backtest:iciness)
│   │   └── backtest-overall.js  # runs the overall score over last winter (npm run backtest:overall)
│   ├── metric.js             # builds every metric in the standard shape
│   ├── validate.js           # safety checks on resorts.json and conditions.json
│   ├── dates.js              # Eastern-time calendar helpers
│   └── http.js               # downloads with a timeout and retries
├── public/
│   └── data/
│       ├── resorts.json      # static resort info, edited by hand
│       └── conditions.json   # generated; only the pipeline writes this (not tracked by git)
├── design/
│   └── claude-design-handoff-2026-10-13.zip  # the Claude Design handoff the interface is built from
└── src/
    ├── main.jsx              # starts React; loads fonts and styles
    ├── App.jsx               # loads both JSON files, picks the screen from the address
    ├── pages/                # HomePage, ResortPage, DataPage (every number + source), HowPage, GoingPage
    ├── components/           # nav, footer, list rows, rating pips, "coming soon" strip,
    │                         # MapAndTable + NewEnglandMap (the Map & table tab)
    ├── lib/router.js         # #/ addresses: #/, #/resort/stowe, #/how, with filters like ?pass=Ikon&state=VT
    ├── lib/view.js           # display helpers: sorting, filters, labels (no condition values)
    ├── styles/               # design-system.css (from the handoff, MIT colors) + app.css (layouts, phone)
    ├── assets/sloan-logo.png # MIT dome logo, from the handoff
    ├── ResortCard.jsx        # the original plain table of every value (used by DataPage)
    ├── RefreshButton.jsx     # "Pull fresh data" button (only shown during npm run dev)
    └── freshness.js          # "how old is this?" and "is it stale?" helpers
```

Files in `public/` are served exactly as they are, so the page downloads `data/conditions.json` (next to the page, wherever it's hosted) when it loads. That means the pipeline can update the data without rebuilding the app.

## Running it locally

You need [Node.js](https://nodejs.org) (version 20 or newer). Then, in this folder:

```bash
npm install
```

Downloads React and Vite into `node_modules/`. Only needed once, or after dependencies change.

`conditions.json` is **not stored in git**, because the pipeline rewrites it completely on every pull. On a fresh copy of the project, the page shows "missing data" until you pull data once, with the command below or the button on the page.

```bash
npm run pipeline
```

Fetches real data and rewrites `public/data/conditions.json`. It takes about 30 seconds. It prints ✓ or ✗ for each source: if a source fails, its values become `null` with the reason, and everything else is still written.

To work offline, or to see the stale flags in action, use made-up data instead (the page shows a MOCK DATA banner):

```bash
npm run pipeline:mock
```

To check the iciness formula (see [Iciness formula](#iciness-formula)):

```bash
npm test
```

```bash
npm run backtest:iciness
```

```bash
npm run backtest:overall
```

```bash
npm run dev
```

Starts the site at http://localhost:5173. It reloads automatically when you edit files. Press `Ctrl+C` to stop it.

### Pulling fresh data

For now, data is only fetched when you ask for it; nothing runs on a schedule. Either:
- click **Pull fresh data** at the top of the page (while `npm run dev` is running), or
- run `npm run pipeline` in a terminal.

Both run exactly the same script.

**How the button works.** A web page isn't allowed to run programs on your computer, but the Vite dev server is a Node program that can. The button sends `POST /api/refresh` to the dev server. A small plugin (`dev/pipeline-refresh-plugin.js`) runs `node pipeline/build-conditions.js` and sends back the ✓/✗ summary, and then the page reloads `conditions.json`. The page itself still only reads the JSON.

**Safety rules the plugin follows:**
- It only accepts requests from the dashboard page itself; other websites open in your browser can't trigger it.
- It runs one pull at a time.
- It exists only in dev mode, so the built site (`npm run build`) contains no button and no endpoint.

Once the site is published, GitHub Actions will run the same pipeline on a schedule (see [Publishing](#publishing-github-pages)). The button stays for local work.

## Publishing (GitHub Pages)

**Status: live** at https://owens2028.github.io/SloanSki/ (public repository, since 2026-12-07). To take the site down, turn off Pages in Settings → Pages; to pause the data refresh, set the repository variable `PUBLISH_SITE` to anything other than `true` (Settings → Secrets and variables → Actions → Variables).

`.github/workflows/deploy.yml` tells GitHub what to do. Every 3 hours (and on each push to `main`, or from the **Run workflow** button on the repo's Actions tab), a fresh GitHub computer:
1. installs the dependencies (`npm ci`) and runs the tests;
2. runs `npm run pipeline`, the same script as the local button, to make a fresh `conditions.json`;
3. builds the site (`npm run build`) and publishes the `dist/` folder to GitHub Pages.

If any step fails, nothing is published and the previous version stays up. `conditions.json` is made fresh on every run and never committed.

**Works at any address.** The built site uses relative links (`base: './'` in `vite.config.js`) and `#/` page addresses, so it works at `username.github.io/SloanSki/`, on a custom domain, or in a subfolder of a portfolio site. To try the built site under `/SloanSki/` locally:

```bash
npm run build
```

```bash
npx vite preview --base /SloanSki/
```

**Before publishing, decide** (the MIT dome logo stays, decided 2026-10-19):
- public or private repository (GitHub Pages from a private repository needs GitHub Pro);
- how often to refresh (the `cron` line in `deploy.yml`; GitHub's clock is UTC).

**To publish:** in the repository's Settings → Pages, set Source to "GitHub Actions" (a private repository needs GitHub Pro for this, or make the repository public first). Then set the `PUBLISH_SITE` variable to `true` and run the workflow from the Actions tab. Note that GitHub pauses scheduled runs on public repositories after 60 days with no new commits; a push or a manual run restarts them.

## Data files

### `resorts.json`: static resort info

A list of every New England ski area that meets the inclusion rule below: **60 resorts** (ME 10, NH 19, VT 16, MA 10, CT 4, RI 1). These details rarely change and are edited by hand. The list was researched on 2026-10-05.

#### Inclusion rule

A ski area is in `resorts.json` if, as of the date checked, **all** of these are true:

1. **It's in New England** (ME, NH, VT, MA, CT or RI). Its base area and mailing address are in one of those states.
2. **It has at least one chairlift or gondola.** Surface lifts (T-bars, J-bars, rope tows, magic carpets) don't count.
3. **It publishes a snow/conditions report.** Either the resort posts one on its own website, or a *trusted* third-party service carries it. Trusted means the resort submits the data itself (not user-submitted or estimated), and the service has dated updates from the 2025–26 season. Facebook posts don't count.
4. **It's open to the public and expected to operate in 2026–27.** The evidence is 2026–27 passes on sale or an announced opening. Recent sales, ownership changes and reopenings don't matter as long as it's going to be open.

Everything else found during research is listed under [Excluded or uncertain](#excluded-or-uncertain), with the reason.

#### Fields

| Field | Meaning |
|---|---|
| `id` | Short, permanent, lowercase-hyphenated key that links this resort to its entry in `conditions.json`. Never change it, even if the name changes. |
| `name` | Current official name |
| `short_name` | Shorter name for lists, e.g. "Attitash" for "Attitash Mountain Resort" (from the design) |
| `state` | Two-letter code: ME, NH, VT, MA, CT or RI |
| `lat`, `lon` | A point roughly mid-mountain, used later for weather lookups. **Computed**: the midpoint of `summit_point` and `base_point`. |
| `summit_elevation_ft` | Highest **lift-served** point, in feet. Hike-to peaks don't count. |
| `base_elevation_ft` | Lowest lift-served base, in feet, as the resort or its best source states it. This can be lower than the main lodge (Killington's Skyeship base, for example). |
| `total_trails` | Total trails as the resort publishes it. Resorts count differently (some include glades, some don't); `notes` says which when known. |
| `drive_minutes_from_cambridge` | Driving time from MIT Sloan (100 Main St) to `base_point`, in minutes, rounded to 5. Calculated with [Valhalla](https://valhalla1.openstreetmap.de) routing on OpenStreetMap data (© OpenStreetMap contributors), with no traffic. **Medium confidence:** these estimates run longer than commonly quoted times on rural routes (Killington comes out at 3h35). The site therefore shows them as approximations: "~25 min" under an hour, otherwise the nearest half hour ("~3.5 hours"). The drive filters use the stored minutes. |
| `passes` | Multi-resort passes the resort is on for 2026–27: any of `"Epic"`, `"Ikon"`, `"Indy"`, or `[]` for none. From the official epicpass.com, ikonpass.com and indyskipass.com lists. Ikon "Bonus Mountains" are in `bonus_passes` instead. |
| `bonus_passes` | Passes that give only limited "bonus" access: Cranmore, Jiminy Peak and Ski Butternut are Ikon Bonus Mountains (up to 2 days, full Ikon Pass only, with blackout dates). They appear under the Ikon filter with an "Ikon bonus" label that explains this on hover. |
| `website` | Resort homepage |
| `snow_report_url` | The page where daily conditions are posted. This is what later data-source work will read. |
| `snow_report_kind` | `"official"` (the resort's own site) or `"third_party"` (a trusted service, per rule 3) |
| `summit_point` | `{lat, lon}` of the top of the lift-served terrain, usually the top station of the highest lift |
| `base_point` | `{lat, lon}` of the main base lodge |
| `source` | The URL each fact came from, one entry per field. `lat_lon` says it was computed. |
| `confidence` | `"high"`, `"medium"` or `"low"` for each researched value (see below) |
| `notes` | Plain-English notes on anything null, conflicting or judgment-based |
| `verified` | `false` until a person has checked the entry by hand and flipped it to `true` |

#### How the values were checked

- **The rule for missing values.** If a value couldn't be confirmed, it's `null` with a note. We don't guess.
- **Confidence.**
  - `high`: the resort's own figure, consistent with other sources.
  - `medium`: from a secondary source (usually Wikipedia), or a minor conflict between sources.
  - `low`: weak sourcing or a significant conflict.
- **Elevation cross-check.** Every stated summit and base elevation was compared with the [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) ground elevation at that resort's `summit_point` and `base_point`. Where a published figure differed by more than 150 ft and nothing explained the difference, it was set to `null`. A lower separate base area is one such explanation. The USGS readings are only used as a check and appear in `notes`; they are never stored as the value.
- **Sources.** Coordinates come from OpenStreetMap lift stations, peaks and lodge buildings; `source` links the exact map feature.

#### Excluded or uncertain

**Have a chairlift but excluded:**

| Area | State | Reason |
|---|---|---|
| Catamount | NY/MA line | Mailing address is Hillsdale, NY, and Wikipedia lists it under New York. Rule 1. |
| Hermon Mountain | ME | No snow report on its own site and not in SnoCountry. OnTheSnow carries 2025–26 reports, but its listing has the wrong town and no website, so it couldn't be confirmed that the resort submits them. Rule 3. **Closest call on this list.** |
| Ski Quechee | VT | 2026–27 operation not confirmed. It's an amenity of the Quechee Lakes community that also sells public tickets. Rule 4. |
| Campton Mountain | NH | Semi-private (Waterville Estates community), no conditions report, 2026–27 not confirmed. Rules 3 and 4. |
| Hermitage Club at Haystack | VT | Private, members only. Rule 4. |
| Easton Ski Area (Eaglebrook School) | MA | Private, for school students and faculty only. Rule 4. |
| Lakeridge | CT | Private, for residents of the Lakeridge community only. Rule 4. |
| Woodbury Ski Area | CT | Closed since 2016; property sold in 2024 with no plans to reopen |
| Ski Blandford | MA | Closed permanently in 2020 |
| Eaton Mountain | ME | Closed since 2018–19 |
| The Balsams Wilderness | NH | Closed since 2011 |
| Plymouth Notch | VT | Lifts not running since about 2018 |

**Surface lifts only (rule 2).** These are small community, school, club and private hills. Several are open to the public and well loved, but none has a chairlift.

- **ME:** Titcomb Mountain, Mt. Jefferson, Spruce Mountain, Lonesome Pine Trails, Quoggy Jo, Baker Mountain, Powderhouse Hill, Pinnacle Ski Club, Millinocket town hill, Quarry Road Trails, O'Connor slope (Kents Hill School), Caribou High School slope
- **NH:** Abenaki, Arrowhead, Storrs Hill, Veterans Memorial Recreation Area, Kanc Rec Area, Mount Eustis, Red Hill Outing Club, Proctor Academy, Rowell Hill, Clancy Mountain (Cardigan Mountain School), Norm Wight Ski Area (Dublin School), Mount Prospect (dormant since 2020–21)
- **VT:** Ascutney Outdoors, Brattleboro Ski Hill, Bellows Falls Ski Tow, Cochran's, Hard'Ack, Harrington Hill, Lyndon Outing Club, Northeast Slopes, Chapman Hill, Cosmic Hill, Gebbies' Maplehurst Farm, Grill Hill, High Pond, Hitching Post Farm, Pine Mountain, Seaver Hill, Vermont Academy, Vermont Tech (Sunset Hill)
- **MA:** Mount Greylock Ski Club, Waidlich Family Tow, Osceola Park (likely closed)

**Not separate entries:** Mittersill (part of Cannon), Carinthia (part of Mount Snow), Mt Ellen (part of Sugarbush), and Highland Mountain Bike Park (its chairlift runs only for summer biking).

**Changes since the research date.** This list reflects 2026-10-05. Resorts open, close and sell, so re-check the excluded list each fall.

### `conditions.json`: generated conditions

```json
{
  "schema_version": 1,
  "generated_at": "2026-10-05T20:15:00Z",
  "mock": false,
  "resorts": {
    "killington": { "snowfall_24h": { ... }, "forecast_daily": [ ... ], ... }
  }
}
```

| Field | Meaning |
|---|---|
| `schema_version` | Version of this file's format. Bumped if the shape changes, so the page can warn if it's out of date. |
| `mock` | `true` if the file was made by `npm run pipeline:mock`. The page shows a warning banner. |
| `generated_at` | When the pipeline wrote the file (UTC) |
| `resorts` | Conditions for each resort, looked up by the resort's `id` |

#### The metric object

Every value in the file, current or forecast, uses this same shape:

```json
{
  "value": 0.8,
  "unit": "in",
  "source": "NOAA National Snowfall Analysis v2",
  "source_url": "https://www.nohrsc.noaa.gov/snowfall_v2/data/202602/sfav2_CONUS_24h_2026021512.tif",
  "fetched_at": "2026-02-15T16:05:00.000Z",
  "observed_at": "2026-02-15T12:00:00.000Z",
  "missing_reason": null,
  "stale_after_hours": 18
}
```

| Field | Meaning |
|---|---|
| `value` | The number, or a label for iciness. `null` if we don't have it. |
| `unit` | `"in"`, `"°F"`, `"mph"`, `"trails"`, or `null` for labels |
| `source` | Where the value came from, e.g. `"NOAA National Snowfall Analysis v2"` |
| `source_url` | A link you can open to check the value, or `null` |
| `fetched_at` | When the pipeline downloaded it |
| `observed_at` | When the **source** says the measurement was taken (for forecasts: when the forecast was issued). `null` if the source doesn't say. |
| `missing_reason` | Plain-English reason the value is missing. Required whenever `value` is `null`; otherwise `null`. |
| `stale_after_hours` | How old the value may get before the page flags it. Set by the pipeline per source, because only the pipeline knows how often each source updates. |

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
| `iciness` | `"low"`, `"moderate"` or `"high"`, rated for the current hour. Has two extra fields: `explanation` (plain English) and `inputs` (the numbers the formula used). See [Iciness formula](#iciness-formula). | none |

Each resort also has an **`overall`** metric: the [overall weekend score](#overall-score), a whole number from 0 to 100. Besides the usual fields it has `explanation` (one line per day), `days` (each day's score, factors with their values and points, and how much of the fresh snow was measured versus forecast), `weights` and `version`.

Each resort also has a **`reason`**: one plain sentence for the list, e.g. "Storm incoming: 11.4″ forecast by Sunday."

**Ratings.** `snowfall_24h`, `snowfall_48h`, `forecast_snowfall_weekend`, `temperature` and `iciness` each carry a `rating`: `"great"`, `"ok"` or `"poor"`, or `null` when the value is missing. The page draws these as three small bars. The pipeline writes them (`pipeline/ratings.js`, tested in `ratings.test.js`), so the page never classifies values itself.

| Metric | great | ok | poor |
|---|---|---|---|
| `overall` | 70 or more | 45–69 | under 45 |
| `forecast_snowfall_weekend` | 6 in or more | 2–6 in | under 2 in |
| `snowfall_48h` (and `snowfall_24h`, which the design rates the same way) | 4 in or more | 1–4 in | under 1 in |
| `temperature` | 5–28°F | −5–34°F | anything else |
| `iciness` | low | moderate | high |

The `reason` is the first rule that matches: 6+ in by Sunday ("Storm incoming"), 4+ in new in 48h, high iciness ("Tune your edges"), 2+ in by Sunday, a drive of 75 minutes or less ("Close by: ~1 hour from Cambridge"), otherwise "Quiet weekend".

#### `forecast_daily`: 7-day forecast

A list with one entry per day, from today through 6 days out:

| Field | Meaning | Unit |
|---|---|---|
| `date` | Calendar day in **Eastern time**, as `YYYY-MM-DD` | |
| `snowfall` | Forecast new snow that day | in |
| `rain` | Forecast rain that day | in |
| `temp_high` / `temp_low` | Forecast high and low temperatures | °F |
| `wind_speed` | Forecast wind speed | mph |
| `iciness` | Iciness rated for **9am** that day, using past weather plus the forecast up to that hour. Same extra fields as the current `iciness`. | none |

Each field except `date` is a metric object. The forecast stops at 7 days because weather forecasts lose most of their accuracy beyond about a week.

## Stale flags

The page highlights a value in red with a "⚠ STALE" label when it is:
- **missing**: `value` is `null`, or the field isn't in the file at all
- **old**: more than `stale_after_hours` since `observed_at` (or `fetched_at` if there's no `observed_at`)
- **untimestamped**: it has no timestamp, so its age is unknown

Each source sets its own limit, based on how often it updates:

| Source | Limit | Why |
|---|---|---|
| NOAA new snowfall | 18h | A new map every 12h, plus a few hours for NOAA to publish it |
| Open-Meteo current temperature | 6h | Temperature changes fast |
| Open-Meteo forecasts | 12h | Forecasts update several times a day. Open-Meteo doesn't say when a forecast was issued, so the age is measured from `fetched_at`. |
| Iciness now | 6h | It depends on the current temperature |
| Iciness on forecast days | 12h | Same as other forecasts |
| Overall score | 12h | Built from the forecast, so it ages like one |

If a metric has no limit, the page uses 12h (`DEFAULT_STALE_AFTER_HOURS` in `src/freshness.js`).

With `npm run pipeline:mock`, the made-up data includes four deliberate problems so you can see the flags work: Sunday River's current temperature and open trails are 20 hours old, Wachusett's base depth is missing, and one day of Loon's wind forecast is missing. The temperature is the one you'll see on the page (Sunday River shows "stale"); open trails and base depth are hidden until there's a licensed source. Every other mock value is generated from the resort's position in the list.

## Overall score

`pipeline/overall.js` rates how good a resort's conditions look **for the weekend**, from 0 to 100. Each weekend day is scored for ski hours (9am–4pm), and the weekend score is the average of Saturday and Sunday. On a Sunday, "the weekend" is just that day. It's the default sort on the site.

| Factor | Weight | What it measures | Points |
|---|---|---|---|
| Fresh snow | 35% | Snow in the 72 hours up to 9am that day | 0″ = 0, 10″ or more = 100 |
| Surface | 30% | The iciness rating for 9am that day | low 100 · moderate 50 · high 0 |
| Wind | 15% | Strongest wind during ski hours | 15 mph or less = 100, 40+ mph = 0 |
| Temperature | 10% | High during ski hours | 15–30°F = 100, falling to 0 at −5°F and 45°F |
| Rain | 10% | Rain during ski hours | none = 100, 0.25″ or more = 0 |

**Not in the score:**
- **Drive time and pass.** They're about you, not the mountain, and they're already filters.
- **Whether a resort is open, open trails and base depth.** There's no licensed source for these yet, so a closed resort with a good forecast could rank high early or late in the season. The page says so next to the score.

**Fresh snow is measured wherever possible.** Weather models smooth mountains away and badly underestimate mountain snow. In the backtest, for the late-December storm at Stowe, the model gave 0.7″ where NOAA measured 21.8″. So `pipeline/weekend-score.js` builds fresh snow from two parts:
- **Snow that has already fallen**, from NOAA's newest measured map (24h, 48h or 72h, whichever best matches how much of the window has passed).
- **The rest of the 72-hour window**, from the Open-Meteo forecast.

The resort page shows the split (e.g. "4.1″ measured (48h) + 2″ forecast"). The closer it is to the weekend, the more of the score is measured. Forecast snow probably still runs low.

**The backtest** (`npm run backtest:overall`) scores every weekend of winter 2025–26 at 12 resorts, using the same code as the pipeline. It compares fresh snow from the model with fresh snow from NOAA's measurements:

| Fresh snow from | Fresh snow points (avg) | Highest score | Weekends 80+ | Top days |
|---|---|---|---|---|
| Weather model | 8 | 68 | 0% | "fresh" days with under 1″ |
| **NOAA measurements (used)** | 24 | 100 | 4% | the big storms: 21.8″ Stowe, 13.1″ Jay Peak, 10″+ Killington |

About 1 in 5 resort-weekends rated "great" (70+). Stowe was the top resort on 8 of 17 weekends, which fits it being New England's snowiest major resort.

**Tests:** `overall.test.js` covers the points scales, a perfect powder day scoring 100, rain costing points, only ski hours counting, and the weekend average. `weekend-score.test.js` covers fresh snow at each point in the week: all forecast, part measured, the morning of, and NOAA data missing. `dates.test.js` covers which days count as the weekend.

## Iciness formula

`pipeline/iciness.js` rates how icy the snow surface is likely to be at a given hour, as `low`, `moderate` or `high`. The rating uses hourly temperature, rain, snowfall and weather codes at the resort's mid-mountain point. It's a set of plain rules, not a weighted score, so every rating can be explained in a sentence and checked by hand. The thresholds are educated guesses (version **v1.1**), meant to be tuned as we get more data.

**How ice forms on New England slopes:**
1. Rain on snow, then a freeze, makes "boilerplate".
2. A thaw, then a freeze, makes a refrozen crust.
3. Days without new snow leave scraped hardpack.

New snow on top undoes all three, and so does a surface that hasn't refrozen yet.

**The rules (v1.1):**
1. **Look for an ice-making event in the last 72 hours:**
   - rain of 0.05 in or more, or any freezing rain or drizzle. It's *heavy rain* at 0.25 in or more; or
   - a thaw: 3+ hours at or above 34°F. It's a *big thaw* if it reaches 40°F.
2. **Check for a refreeze:** 2 hours in a row at or below 30°F after the event ended.
3. **Measure the new snow since the refreeze.**

| Situation | Iciness |
|---|---|
| Heavy rain, freezing rain or a big thaw → refroze within the last 36h → under 2 in of snow since | high |
| Same, but refroze more than 36h ago (nightly grooming has likely broken up the crust) | moderate |
| Light rain or a small thaw → refroze → under 2 in of snow since | moderate |
| Any event → refroze → 2–4 in of snow since | moderate |
| Event, but not refrozen yet (soft or wet now, icy if it freezes) | moderate |
| No event, but under 1 in of snow in 7 days (hardpack) | moderate |
| No event, or 4+ in of snow since the refreeze | low |

**Where it's used:**
- **Now:** rated for the current hour.
- **Each forecast day:** rated for 9am, when people start skiing, using the past weather plus the forecast up to that hour.

Each rating stores its `explanation` and `inputs`, and its `source` names the formula version. The page shows the explanation; on forecast days, hover over the rating.

**Caveat:** the weather model doesn't know about snowmaking. When it shows no natural snow on the ground, the explanation says so.

### Checking the formula

- **Tests** (`npm test`, file `pipeline/iciness.test.js`): made-up weather scenarios with known right answers, one for each rule. Run them after changing any threshold.
- **Backtest** (`npm run backtest:iciness`): runs the formula on every morning of last winter at six resorts (Stowe, Killington, Sunday River, Loon, Wachusett, Mohawk). It uses Open-Meteo's archive of past forecasts and the same `rateIciness()` function as the pipeline, and compares the current rules with proposed changes.

**Why v1.1 replaced v1 (backtest on winter 2025–26, adopted 2026-10-13):**
- **v1 is too sensitive.** It rated 38% of mornings "high" across the six resorts.
- **Two causes:**
  - A trace of rain (0.06 in) counts the same as a downpour.
  - "High" lasts up to 3 days, even though nightly grooming breaks up a refrozen crust.
- **v1.1 fixes most of it.** It makes only 0.25 in+ of rain or freezing rain count as severe, and drops "high" to "moderate" 36 hours after the refreeze. That cut "high" to 18% of mornings. The 13 days that stayed "high" at most resorts at once were real rain-and-freeze events.

  | Rules | low | moderate | high |
  |---|---|---|---|
  | v1 | 19% | 42% | 38% |
  | **v1.1 (live)** | 19% | 63% | 18% |

- **Known issue:** "moderate" is now 63% of mornings, too common to tell you much. Its main causes are "not refrozen yet" (21%), light rain or small thaws (22%) and hardpack (15%).
- **Next.** Comparing with resort-reported surface conditions (SnoCountry reports "Icy", "Hard Packed" and so on) is the best way to settle these thresholds.

## Safety check in the pipeline

Before writing, `build-conditions.js` checks that every metric has all eight fields, that the timestamps are valid, that `stale_after_hours` is positive, and that every `null` value has a `missing_reason`. If anything fails, it prints the problems and **does not overwrite** `conditions.json`, so the page keeps showing the last good file.
