import { ArrowLeft, ExternalLink, TriangleAlert } from 'lucide-react';
import Pips from '../components/Pips.jsx';
import { formatAge, referenceTime, staleReason } from '../freshness.js';
import { href } from '../lib/router.js';
import { SORTS, capitalize, formatDay, formatDrive, passTags, rankResorts, shortSource } from '../lib/view.js';

// "observed 1h ago", "fetched 3h ago", or "not fetched".
function ageText(metric, now) {
  const at = referenceTime(metric);
  if (!at) return 'not fetched';
  return `${metric.observed_at ? 'observed' : 'fetched'} ${formatAge(at, now)}`;
}

function StatCard({ label, metric, unit, now, show = (v) => v, wide = false }) {
  const stale = staleReason(metric, now);
  const value = metric?.value === null || metric?.value === undefined ? '—' : show(metric.value);
  return (
    <div className={`stat-card${wide ? ' wide' : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value-row">
        <span className="stat-value">{value}</span>
        {unit && <span className="stat-unit">{unit}</span>}
      </div>
      <Pips rating={metric?.rating} />
      {wide && metric?.explanation && <div className="stat-why">{metric.explanation}</div>}
      <div className="stat-source">
        {metric?.source_url
          ? <a href={metric.source_url} target="_blank" rel="noreferrer">{shortSource(metric.source)}</a>
          : shortSource(metric?.source)}
        {' · '}{ageText(metric, now)}
      </div>
      {stale && (
        <div className="stale-pill">
          <TriangleAlert className="icon" size={13} strokeWidth={2.75} aria-hidden="true" />
          Stale: {stale}
        </div>
      )}
    </div>
  );
}

const ICE_TAG = { low: 'tag-accent-2', moderate: 'tag-neutral', high: 'tag-accent' };

function DayCard({ day, maxSnow }) {
  const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
  const weekend = weekday === 6 || weekday === 0;
  const snow = day.snowfall?.value;
  const rain = day.rain?.value;
  const wind = day.wind_speed?.value;
  const ice = day.iciness?.value;
  return (
    <div className={`day-card${weekend ? ' weekend' : ''}`}>
      <div className="day-head">
        <span className="day-name">{formatDay(day.date, { weekday: 'short' })}</span>
        <span className="day-date">{formatDay(day.date, { month: 'short', day: 'numeric' })}</span>
      </div>
      {/* Bar height is only a drawing scale: snow / max(4 in, the week's biggest day). */}
      <div className="day-bar-area" aria-hidden="true">
        <div className={`day-bar${snow > 0 ? ' has-snow' : ''}`} style={{ height: `${Math.round(((snow || 0) / maxSnow) * 100)}%` }} />
      </div>
      <div><span className="day-snow">{snow ?? '—'}</span><span className="day-snow-unit">in</span></div>
      <div className="day-temps">{day.temp_high?.value ?? '—'}° / <span className="lo">{day.temp_low?.value ?? '—'}°</span></div>
      <div className="day-extra">{rain ? `${rain} in rain, ` : ''}{wind ?? '—'} mph wind</div>
      <span className={`tag ${ICE_TAG[ice] ?? 'tag-neutral'}`} title={day.iciness?.explanation ?? day.iciness?.missing_reason ?? ''}>
        {capitalize(ice)} ice
      </span>
    </div>
  );
}

const feet = (v) => (v === null || v === undefined ? '—' : `${v.toLocaleString()} ft`);

export default function ResortPage({ resorts, conditions, now, filters, resortId, linkParams }) {
  const resort = resorts.find((r) => r.id === resortId);
  const c = conditions.resorts[resortId];
  if (!resort || !c) {
    return (
      <div className="content content-detail">
        <a className="btn btn-ghost" href={href('/', linkParams)}><ArrowLeft className="icon" size={18} strokeWidth={2.75} /> All mountains</a>
        <div className="empty-card"><h3>We couldn't find that mountain.</h3><p>It may have been renamed or removed from the list.</p></div>
      </div>
    );
  }

  // Rank under the filters you came from, so it matches the list you clicked.
  const { ranked } = rankResorts(resorts, conditions, filters);
  const index = ranked.findIndex((row) => row.resort.id === resortId);
  const rank = index >= 0 ? index + 1 : null;
  const days = c.forecast_daily;
  const maxSnow = Math.max(4, ...days.map((d) => d.snowfall?.value || 0));

  return (
    <div className="content content-detail">
      <a className="btn btn-ghost" href={href('/', linkParams)} style={{ marginBottom: 18 }}>
        <ArrowLeft className="icon" size={18} strokeWidth={2.75} aria-hidden="true" /> All mountains
      </a>

      {/* The design has a resort photo beside this; it's left out until we have photos we may use. */}
      <div className="hero">
        <div className="hero-rank">
          <div className={`rank-circle${rank && rank <= 3 ? ' top' : ''}`}>{rank ?? '–'}</div>
          <span className="hero-rank-caption">
            {rank ? `#${rank} of ${ranked.length} on ${SORTS[filters.sort].label.toLowerCase()}` : 'Outside your current filters'}
          </span>
        </div>
        <h1>{resort.name}</h1>
        <div className="tag-row">
          <span className="tag tag-neutral">{resort.state}</span>
          <span className="tag tag-neutral">{formatDrive(resort.drive_minutes_from_cambridge)} from Cambridge</span>
          {passTags(resort).map((t) => <span key={t.text} className={`tag ${t.className}`} title={t.title}>{t.text}</span>)}
        </div>
        <p className="hero-reason">{c.reason}</p>
        <div className="hero-actions">
          <a className="btn btn-primary" href={resort.snow_report_url} target="_blank" rel="noreferrer">
            Resort snow report <ExternalLink className="icon" size={16} strokeWidth={2.75} aria-hidden="true" />
          </a>
          <a className="btn btn-secondary" href={resort.website} target="_blank" rel="noreferrer">Website</a>
        </div>
      </div>

      <h3 className="section-title">Right now</h3>
      <div className="stats">
        <StatCard label="New snow 24h" metric={c.snowfall_24h} unit="in" now={now} />
        <StatCard label="New snow 48h" metric={c.snowfall_48h} unit="in" now={now} />
        <StatCard label="Snow by Sunday" metric={c.forecast_snowfall_weekend} unit="in" now={now} />
        <StatCard label="Temp now" metric={c.temperature} unit="°F" now={now} />
        <StatCard label="Iciness now" metric={c.iciness} now={now} show={capitalize} wide />
      </div>

      <div className="forecast-head">
        <h3>Next 7 days</h3>
        <span className="forecast-note">
          Open-Meteo forecast at mid-mountain · fetched {formatAge(days[0]?.snowfall?.fetched_at, now)} · hover the ice rating to see why
        </span>
      </div>
      <div className="days">
        {days.map((day) => <DayCard key={day.date} day={day} maxSnow={maxSnow} />)}
      </div>

      <div className="bottom-row">
        <div className="mountain-card">
          <h4>The mountain</h4>
          <div className="facts">
            <div><div className="fact-label">Summit</div><div className="fact-value">{feet(resort.summit_elevation_ft)}</div></div>
            <div><div className="fact-label">Base</div><div className="fact-value">{feet(resort.base_elevation_ft)}</div></div>
            <div><div className="fact-label">Trails</div><div className="fact-value">{resort.total_trails ?? '—'}</div></div>
          </div>
          <a className="data-link" href={href(`/resort/${resort.id}/data`, linkParams)}>See every number and its source</a>
        </div>
        <div className="soon-card">
          <div className="soon-card-kicker">Coming soon</div>
          <div className="soon-card-title">Who's going to {resort.short_name}?</div>
          <p>Soon you'll be able to say you're going this weekend and see which classmates are too.</p>
          <a className="btn btn-ghost on-silver" href={href('/going')}>How it'll work →</a>
        </div>
      </div>
    </div>
  );
}
