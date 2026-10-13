import { formatAge, referenceTime, staleReason } from './freshness.js';

// Which metrics to show, in what order, with what label.
const CURRENT_METRICS = [
  ['snowfall_24h', 'New snow (24h)'],
  ['snowfall_48h', 'New snow (48h)'],
  ['forecast_snowfall_weekend', 'Forecast snow through weekend'],
  ['base_depth', 'Base depth'],
  ['open_trails', 'Open trails'],
  ['temperature', 'Temperature'],
  ['iciness', 'Iciness'],
];

const DAILY_METRICS = [
  ['snowfall', 'Snow'],
  ['rain', 'Rain'],
  ['temp_high', 'High'],
  ['temp_low', 'Low'],
  ['wind_speed', 'Wind'],
  ['iciness', 'Ice (9am)'],
];

// "2026-10-10" -> "Sat Oct 10". We tell the formatter to use UTC because
// new Date("2026-10-10") means midnight UTC, which is still Oct 9 in Boston.
function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

// Shows a value exactly as stored, with its unit. No math.
function displayValue(metric) {
  if (!metric || metric.value === null) return '—';
  return metric.unit ? `${metric.value} ${metric.unit}` : String(metric.value);
}

// "62 of 155 trails", or "62 trails (total unknown)" if resorts.json has no total.
// Returns null for every other metric so the caller falls back to displayValue.
function displayOpenTrails(metric, totalTrails) {
  if (totalTrails === undefined || !metric || metric.value === null) return null;
  if (totalTrails === null) return `${metric.value} ${metric.unit} (total unknown)`;
  return `${metric.value} of ${totalTrails} ${metric.unit}`;
}

function StaleLabel({ reason }) {
  // Text label as well as color, so the flag is readable without seeing color.
  return reason ? <span className="stale-label"> ⚠ STALE: {reason}</span> : null;
}

function MetricRow({ label, metric, now, totalTrails }) {
  const reason = staleReason(metric, now);
  return (
    <tr className={reason ? 'stale' : ''}>
      <th scope="row">{label}</th>
      <td>
        {displayOpenTrails(metric, totalTrails) ?? displayValue(metric)}
        {metric?.missing_reason && <div className="muted">{metric.missing_reason}</div>}
        {metric?.explanation && <div className="muted">{metric.explanation}</div>}
        {metric?.period_start && (
          <div className="muted">
            {formatDate(metric.period_start)} – {formatDate(metric.period_end)}
          </div>
        )}
      </td>
      <td><SourceLink metric={metric} /></td>
      <td>
        {referenceTime(metric)
          ? `${metric.observed_at ? 'observed' : 'fetched'} ${formatAge(referenceTime(metric), now)}`
          : 'not fetched'}
        <StaleLabel reason={reason} />
      </td>
    </tr>
  );
}

// The source name, linked to the exact page or file the value came from (if any),
// so any number on the page can be checked by hand in one click.
function SourceLink({ metric }) {
  if (!metric) return '—';
  if (!metric.source_url) return metric.source;
  return <a href={metric.source_url} target="_blank" rel="noreferrer">{metric.source}</a>;
}

function ForecastCell({ metric, now }) {
  const reason = staleReason(metric, now);
  return (
    // Hover over a cell to see why it's missing or, for iciness, how it was rated.
    <td className={reason ? 'stale' : ''} title={metric?.missing_reason ?? metric?.explanation ?? ''}>
      {displayValue(metric)}
      <StaleLabel reason={reason} />
    </td>
  );
}

export default function ResortCard({ resort, conditions, now }) {
  const forecast = conditions?.forecast_daily ?? [];
  return (
    <section>
      <h2>
        {resort.name} ({resort.state}){' '}
        <a href={resort.website} target="_blank" rel="noreferrer" className="muted">website</a>
      </h2>

      {!conditions && <p className="warning">No conditions in conditions.json for this resort.</p>}

      <table>
        <thead>
          <tr><th>Metric</th><th>Value</th><th>Source</th><th>Age</th></tr>
        </thead>
        <tbody>
          {CURRENT_METRICS.map(([key, label]) => (
            <MetricRow
              key={key}
              label={label}
              metric={conditions?.[key]}
              now={now}
              totalTrails={key === 'open_trails' ? resort.total_trails : undefined}
            />
          ))}
        </tbody>
      </table>

      <h3>7-day forecast</h3>
      {forecast.length === 0 ? (
        <p className="stale">⚠ No daily forecast in file.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Day</th>
              {DAILY_METRICS.map(([key, label]) => <th key={key}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {forecast.map((day) => (
              <tr key={day.date}>
                <th scope="row">{formatDate(day.date)}</th>
                {DAILY_METRICS.map(([key]) => <ForecastCell key={key} metric={day[key]} now={now} />)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {forecast.length > 0 && (
        <p className="muted">
          Forecast {forecast[0].snowfall?.observed_at ? 'issued' : 'fetched'}{' '}
          {formatAge(referenceTime(forecast[0].snowfall), now)} · source:{' '}
          <SourceLink metric={forecast[0].snowfall} />
        </p>
      )}
    </section>
  );
}
