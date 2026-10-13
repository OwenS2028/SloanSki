import { RATING_COLOR, shortSource } from '../lib/view.js';

// The rating bands as written in pipeline/ratings.js. If you change a threshold there,
// change the text here too (the page doesn't import pipeline code, by design).
const FACTORS = [
  {
    title: 'Snow by Sunday',
    body: 'Forecast snowfall from today through Sunday, added up day by day.',
    metric: 'forecast_snowfall_weekend',
    bands: ['6 in or more', '2–6 in', 'Under 2 in'],
  },
  {
    title: 'New snow (48h)',
    body: 'What has actually fallen in the last two days, measured rather than forecast.',
    metric: 'snowfall_48h',
    bands: ['4 in or more', '1–4 in', 'Under 1 in'],
  },
  {
    title: 'Temperature',
    body: 'Current air temperature at mid-mountain. Cold enough to keep snow dry, not so cold you’re miserable.',
    metric: 'temperature',
    bands: ['5–28°F', '−5–34°F', 'Outside that'],
  },
  {
    title: 'Iciness',
    body: 'How icy the surface is likely to be, from recent rain, thaws and refreezes. See the rules below.',
    metric: 'iciness',
    bands: ['Low', 'Moderate', 'High'],
  },
];
const BAND_TONES = ['great', 'ok', 'poor'];

// The iciness rules as written in pipeline/iciness.js (v1.1).
const ICE_RULES = [
  ['Heavy rain, freezing rain or a big thaw, refroze within the last 36h, under 2 in of snow since', 'high'],
  ['Same, but refroze more than 36h ago (grooming has likely broken up the crust)', 'moderate'],
  ['Light rain or a small thaw, refroze, under 2 in of snow since', 'moderate'],
  ['Any event, refroze, 2–4 in of snow since', 'moderate'],
  ['Event, but not refrozen yet (soft or wet now, icy if it freezes)', 'moderate'],
  ['No event, but under 1 in of snow in 7 days (hardpack)', 'moderate'],
  ['No event, or 4+ in of snow since the refreeze', 'low'],
];
const ICE_TAG = { low: 'tag-accent-2', moderate: 'tag-neutral', high: 'tag-accent' };

const hours = (h) => (h ? `${h} hours` : '—');

export default function HowPage({ conditions }) {
  // Sources and stale limits come from the data itself, so this page stays in step with the pipeline.
  const sample = Object.values(conditions.resorts)[0];
  const day = sample?.forecast_daily[0];
  const formulaVersion = sample?.iciness.source.match(/formula (v[\d.]+)/)?.[1] ?? '';
  const sources = [
    ['New snow (24h, 48h)', sample?.snowfall_24h],
    ['Temperature now', sample?.temperature],
    ['7-day forecast & snow by Sunday', day?.snowfall],
    ['Iciness now', sample?.iciness],
    ['Iciness on forecast days (rated for 9am)', day?.iciness],
  ];

  return (
    <div className="content content-narrow how">
      <h1>How the ranking works</h1>
      <p className="how-lede">
        Every number comes from a public source you can check, and none of it is made up on this page. We haven't
        settled how much each factor should count yet, so there's no single score. You choose which factor to sort by.
      </p>

      <h3 style={{ marginBottom: 18 }}>What we look at</h3>
      <div className="factor-cards">
        {FACTORS.map((f) => (
          <div key={f.title} className="factor-card">
            <div className="factor-card-head"><span className="factor-card-title">{f.title}</span></div>
            <div className="factor-card-body">{f.body}</div>
            <div className="band-chips">
              {f.bands.map((text, i) => (
                <span key={text} className="band-chip">
                  <span className="rating-dot" style={{ background: RATING_COLOR[BAND_TONES[i]] }} />{text}
                </span>
              ))}
            </div>
            <div className="factor-card-source">Source: {shortSource(sample?.[f.metric]?.source)}</div>
          </div>
        ))}
        <div className="factor-card waiting">
          <div className="factor-card-head">
            <span className="factor-card-title">Open trails &amp; base depth</span>
            <span className="tag tag-neutral">waiting on a data source</span>
          </div>
          <div className="factor-card-body">
            These will join the factors once a licensed source is in place. Until then, check the resort’s own snow
            report, linked on every mountain page.
          </div>
          <div className="factor-card-source">Source: SnoCountry feed (access requested)</div>
        </div>
      </div>

      <h3>Iciness, explained</h3>
      <p className="how-intro">
        Ice on New England slopes comes from rain on snow followed by a freeze, a thaw followed by a freeze, or many
        days with no new snow. Fresh snow covers all three. These are plain rules{formulaVersion && ` (formula ${formulaVersion})`},
        so every rating can be explained in one sentence.
      </p>
      <div className="how-table-card">
        <table className="table">
          <thead><tr><th>Situation</th><th style={{ width: 140 }}>Iciness</th></tr></thead>
          <tbody>
            {ICE_RULES.map(([situation, level]) => (
              <tr key={situation}>
                <td>{situation}</td>
                <td><span className={`tag ${ICE_TAG[level]}`}>{level[0].toUpperCase() + level.slice(1)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Where the numbers come from</h3>
      <p className="how-intro">
        Each value has a shelf life. If it gets older than that, or goes missing, we flag it as{' '}
        <strong style={{ color: 'var(--color-accent-700)' }}>stale</strong> instead of quietly showing it.
      </p>
      <div className="how-table-card">
        <table className="table">
          <thead><tr><th>What</th><th>Source</th><th style={{ width: 150 }}>Stale after</th></tr></thead>
          <tbody>
            {sources.map(([what, metric]) => (
              <tr key={what}>
                <td style={{ fontWeight: 600 }}>{what}</td>
                <td>{shortSource(metric?.source)}</td>
                <td>{hours(metric?.stale_after_hours)}</td>
              </tr>
            ))}
            <tr>
              <td style={{ fontWeight: 600 }}>Drive time from Cambridge</td>
              <td>Valhalla routing on OpenStreetMap data (© OpenStreetMap contributors), no traffic, shown as approximate</td>
              <td>Fixed</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>Passes (Epic, Ikon, Indy)</td>
              <td>The official 2026–27 resort lists on epicpass.com, ikonpass.com and indyskipass.com</td>
              <td>Fixed (re-check each season)</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
