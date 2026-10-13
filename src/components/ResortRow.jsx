import { ChevronRight } from 'lucide-react';
import Pips from './Pips.jsx';
import { staleReason } from '../freshness.js';
import { href } from '../lib/router.js';
import { capitalize, formatDrive, passTags } from '../lib/view.js';

// The four factors shown on every row, in order. Values are displayed exactly as stored.
export const FACTORS = [
  { key: 'overall', label: 'Overall', show: (v) => `${v}` },
  { key: 'forecast_snowfall_weekend', label: 'Wknd snow', show: (v) => `${v}″` },
  { key: 'snowfall_48h', label: 'New 48h', show: (v) => `${v}″` },
  { key: 'temperature', label: 'Temp now', show: (v) => `${v}°F` },
  { key: 'iciness', label: 'Iciness', show: (v) => capitalize(v) },
];

export function factorDisplay(metric, show) {
  return metric?.value === null || metric?.value === undefined ? '—' : show(metric.value);
}

function Meter({ factor, metric, now }) {
  const stale = staleReason(metric, now);
  return (
    <div className="meter">
      <div className="meter-label">{factor.label}</div>
      <div className="meter-value-row">
        <span className="meter-value">{factorDisplay(metric, factor.show)}</span>
        {stale && <span className="stale-word" title={`Stale: ${stale}`}>stale</span>}
      </div>
      <Pips rating={metric?.rating} />
    </div>
  );
}

export default function ResortRow({ rank, resort, c, now, linkParams }) {
  return (
    <a className="rank-row" href={href(`/resort/${resort.id}`, linkParams)}>
      <div className={`rank-circle${rank <= 3 ? ' top' : ''}`}>{rank}</div>
      <div className="row-name">
        <div className="row-title">{resort.short_name}</div>
        <div className="tag-row">
          <span className="tag tag-neutral">{resort.state}</span>
          <span className="tag tag-neutral">{formatDrive(resort.drive_minutes_from_cambridge)}</span>
          {passTags(resort).map((t) => <span key={t.text} className={`tag ${t.className}`} title={t.title}>{t.text}</span>)}
        </div>
        <div className="row-reason">{c.reason}</div>
      </div>
      <div className="meters">
        {FACTORS.map((f) => <Meter key={f.key} factor={f} metric={c[f.key]} now={now} />)}
      </div>
      <ChevronRight className="chevron icon" size={22} strokeWidth={2.75} aria-hidden="true" />
    </a>
  );
}
