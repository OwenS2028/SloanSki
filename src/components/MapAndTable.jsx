import NewEnglandMap from './NewEnglandMap.jsx';
import { FACTORS, factorDisplay } from './ResortRow.jsx';
import { staleReason } from '../freshness.js';
import { href, navigate } from '../lib/router.js';
import { SORTS, RATING_COLOR, formatDrive, passLabel, matchesFilters, filterParams } from '../lib/view.js';

// How good each resort is on the current sort, as a 0-1 score relative to the best resort
// in your current filters (so a state's best resort gets the biggest dot in that state).
// This only sets a drawing size; it isn't shown as a number anywhere.
const DOT_SCORE = {
  overall: (row) => row.c.overall?.value ?? 0,
  weekend: (row) => row.c.forecast_snowfall_weekend.value ?? 0,
  new: (row) => row.c.snowfall_48h.value ?? 0,
  ice: (row) => ({ low: 1, moderate: 0.5, high: 0.15 })[row.c.iciness.value] ?? 0,
  closest: (row) => 1 - (row.resort.drive_minutes_from_cambridge ?? 360) / 360,
};
// Which metric's rating colors the dots (closest has no rating, so it uses weekend snow).
const TONE_METRIC = { overall: 'overall', weekend: 'forecast_snowfall_weekend', new: 'snowfall_48h', ice: 'iciness', closest: 'forecast_snowfall_weekend' };

export default function MapAndTable({ rows, ranked, filters, now, linkParams }) {
  const score = DOT_SCORE[filters.sort];
  const best = Math.max(0, ...ranked.map(score));
  // If nobody in your filters has any (e.g. no snow forecast anywhere in the state),
  // they're all tied: give them the same middle size instead of the smallest.
  const relative = (row) => (best > 0 ? Math.min(1, Math.max(0, score(row) / best)) : 0.5);
  const rankOf = new Map(ranked.map((row, i) => [row.resort.id, i + 1]));
  const openResort = (id) => navigate(`/resort/${id}`, linkParams);
  // Clicking a state on the map is the same as picking it in the State filter.
  const selectState = (state) => navigate('/', filterParams({ ...filters, state }), { replace: true });

  // Every resort is on the map; ones outside your filters are faded rather than hidden.
  const points = rows.map((row) => ({
    id: row.resort.id,
    name: row.resort.short_name,
    lat: row.resort.lat,
    lon: row.resort.lon,
    score: relative(row),
    tone: row.c[TONE_METRIC[filters.sort]]?.rating ?? 'ok',
    rank: rankOf.get(row.resort.id) ?? null,
    dim: !matchesFilters(row, filters),
    label: SORTS[filters.sort].mapLabel(row),
  }));

  return (
    <div className="dash">
      <div className="map-card">
        <NewEnglandMap points={points} onSelect={openResort} onSelectState={selectState}
          focusState={filters.state === 'all' ? null : filters.state} />
        <div className="map-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: RATING_COLOR.great }} />Great</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: RATING_COLOR.ok }} />OK</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: RATING_COLOR.poor }} />Poor</span>
          <span>Bigger dot = better on {SORTS[filters.sort].label.toLowerCase()}</span>
        </div>
      </div>

      <div className="table-card">
        <table className="table resort-table">
          <thead>
            <tr><th>#</th><th>Mountain</th><th>Drive</th><th>Pass</th><th>Overall</th><th>Wknd snow</th><th>New 48h</th><th>Temp</th><th>Ice</th></tr>
          </thead>
          <tbody>
            {ranked.map((row, i) => (
              // The whole row is clickable; the name is also a real link, for keyboards and new tabs.
              <tr key={row.resort.id} onClick={() => openResort(row.resort.id)}>
                <td className="rank-cell">{i + 1}</td>
                <td className="name-cell">
                  <a href={href(`/resort/${row.resort.id}`, linkParams)} onClick={(e) => e.stopPropagation()}>{row.resort.short_name}</a>{' '}
                  <span className="muted-state">{row.resort.state}</span>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{formatDrive(row.resort.drive_minutes_from_cambridge)}</td>
                <td><span className="pass-cell">{passLabel(row.resort)}</span></td>
                {FACTORS.map((f) => {
                  const metric = row.c[f.key];
                  const stale = staleReason(metric, now);
                  return (
                    <td key={f.key} className="factor-cell" title={stale ? `Stale: ${stale}` : undefined}>
                      <span className="factor-cell-inner">
                        <span className="rating-dot" style={{ background: RATING_COLOR[metric?.rating ?? 'none'] }} />
                        {factorDisplay(metric, f.show)}
                        {stale && <span className="stale-word">stale</span>}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
