import { lazy, Suspense, useState } from 'react';
import { Menu, Map as MapIcon } from 'lucide-react';
import ResortRow from '../components/ResortRow.jsx';
import SoonStrip from '../components/SoonStrip.jsx';
import { href, navigate } from '../lib/router.js';
import { SORTS, DRIVE_OPTIONS, PASS_OPTIONS, STATE_OPTIONS, STATE_NAMES, rankResorts, weekendLabel, filterParams } from '../lib/view.js';

const LIST_LIMIT = 10;

// The map (and its 115 KB of state outlines) only downloads when someone opens the
// Map & table tab, so the list view stays quick to load ("code splitting").
const MapAndTable = lazy(() => import('../components/MapAndTable.jsx'));

// One segmented control ("Sort by", "Drive from Cambridge", "Pass").
function Segmented({ label, name, options, value, onPick }) {
  return (
    <div className="field">
      <label id={`${name}-label`}>{label}</label>
      <div className="seg-scroll">
        <div className="seg" role="radiogroup" aria-labelledby={`${name}-label`}>
          {options.map(([v, text]) => (
            <label key={v} className="seg-opt">
              <input type="radio" name={name} value={v} checked={value === v} onChange={() => onPick(v)} />
              {text}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomePage({ resorts, conditions, now, filters }) {
  const [showAll, setShowAll] = useState(false);
  const { rows, ranked } = rankResorts(resorts, conditions, filters);
  const params = filterParams(filters);

  // Filters live in the address bar, so a filtered view can be shared as a link.
  const setFilter = (key, value) => {
    setShowAll(false);
    navigate('/', filterParams({ ...filters, [key]: value }), { replace: true });
  };

  const shown = showAll ? ranked : ranked.slice(0, LIST_LIMIT);
  const plural = ranked.length === 1 ? '' : 's';
  const count = filters.state === 'all'
    ? `${ranked.length} New England mountain${plural}`
    : `${ranked.length} mountain${plural} in ${STATE_NAMES[filters.state]}`;

  return (
    <div className="content">
      <div className="home-head">
        <div className="kicker">{weekendLabel(conditions)}</div>
        <h1 className="home-h1">Where are we skiing this weekend?</h1>
        <p className="lede">
          {filters.sort === 'overall' ? (
            <>
              {count}, sorted by <strong>overall score</strong> for this weekend: fresh snow, surface, wind,
              temperature and rain. It can't tell yet whether a resort is open. <a href={href('/how')}>How the score works</a>
            </>
          ) : (
            <>
              {count}, sorted by <strong>{SORTS[filters.sort].label.toLowerCase()}</strong>.{' '}
              <a href={href('/how')}>How this works</a>
            </>
          )}
        </p>
      </div>

      <div className="tabs" role="tablist" aria-label="View">
        <a className="tab" role="tab" aria-selected={filters.view === 'list'} href={href('/', filterParams({ ...filters, view: 'list' }))}>
          <Menu className="icon" size={18} strokeWidth={2.75} aria-hidden="true" /> List
        </a>
        <a className="tab" role="tab" aria-selected={filters.view === 'map'} href={href('/', filterParams({ ...filters, view: 'map' }))}>
          <MapIcon className="icon" size={18} strokeWidth={2.75} aria-hidden="true" /> Map &amp; table
        </a>
      </div>

      <div className="filters">
        <Segmented label="Sort by" name="sort" value={filters.sort}
          options={Object.entries(SORTS).map(([k, s]) => [k, s.label])} onPick={(v) => setFilter('sort', v)} />
        <Segmented label="Drive from Cambridge" name="drive" value={filters.drive} options={DRIVE_OPTIONS} onPick={(v) => setFilter('drive', v)} />
        <Segmented label="Pass" name="pass" value={filters.pass} options={PASS_OPTIONS} onPick={(v) => setFilter('pass', v)} />
        <Segmented label="State" name="state" value={filters.state} options={STATE_OPTIONS} onPick={(v) => setFilter('state', v)} />
      </div>

      {ranked.length === 0 ? (
        <div className="empty-card">
          <h3>Nothing matches those filters.</h3>
          <p>Try a longer drive, a different pass, or another state.</p>
        </div>
      ) : filters.view === 'list' ? (
        <div className="rank-list">
          {shown.map((row, i) => (
            <ResortRow key={row.resort.id} rank={i + 1} resort={row.resort} c={row.c} now={now} linkParams={params} />
          ))}
          {ranked.length > LIST_LIMIT && (
            <div className="show-more">
              <button className="btn btn-secondary" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show fewer' : `Show all ${ranked.length}`}
              </button>
            </div>
          )}
        </div>
      ) : (
        <Suspense fallback={<div className="empty-card"><p>Loading the map…</p></div>}>
          <MapAndTable rows={rows} ranked={ranked} filters={filters} now={now} linkParams={params} />
        </Suspense>
      )}

      <SoonStrip />
    </div>
  );
}
