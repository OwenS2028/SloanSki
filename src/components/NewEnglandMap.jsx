import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import usStates from 'us-atlas/states-10m.json';
import { dotRadii, BASE } from '../lib/mapSizing.js';
import { STATE_NAMES } from '../lib/view.js';

// US state outlines (US Census data via the us-atlas package), bundled with the site.
// Each state has a numeric id (its FIPS code).
const STATE_IDS = { CT: '09', ME: '23', MA: '25', NH: '33', RI: '44', VT: '50' };
const CODE_FOR_ID = Object.fromEntries(Object.entries(STATE_IDS).map(([code, id]) => [id, code]));
const CONTEXT = ['36', '34', '42']; // NY, NJ, PA, drawn faintly so New England isn't floating
const allStates = feature(usStates, usStates.objects.states).features;
const neStates = { type: 'FeatureCollection', features: allStates.filter((f) => CODE_FOR_ID[f.id]) };
const contextStates = allStates.filter((f) => CONTEXT.includes(f.id));

const CAMBRIDGE = [-71.1097, 42.3736]; // [lon, lat]
const TONE_FILL = { great: 'var(--color-text)', ok: 'var(--color-accent-2-400)', poor: 'var(--color-accent)' };
const MARGIN = 24; // px between the map and the card edge, so edge dots aren't cut off
const BADGE_R = 8; // px, the numbered badge on the top 3

// Keeps track of an element's size, so the map redraws to fit its card.
function useSize(ref) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// points: [{ id, name, lat, lon, score (0-1), tone, rank, dim, label }]
// focusState: a state code like "VT" to draw just that state, or null for all of New England.
// onSelectState(code or 'all'): called when someone clicks a state or "All of New England".
export default function NewEnglandMap({ points, onSelect, focusState = null, onSelectState }) {
  const areaRef = useRef(null);
  const size = useSize(areaRef);
  const [hover, setHover] = useState(null);

  // The projection turns [lon, lat] into x, y on screen. It's rebuilt for each view,
  // fitted either to all of New England or to the chosen state.
  const projection = useMemo(() => {
    if (!size) return null;
    const focus = focusState && neStates.features.find((f) => f.id === STATE_IDS[focusState]);
    return geoMercator().fitExtent([[MARGIN, MARGIN], [size.width - MARGIN, size.height - MARGIN]], focus || neStates);
  }, [size, focusState]);
  const path = projection ? geoPath(projection) : null;

  // Place every dot, then size the ones in your filters so none hides another.
  // Faded dots (outside your filters) stay at the smallest size and sit underneath.
  const placed = projection
    ? points.filter((p) => p.lat !== null && p.lon !== null).map((p) => {
        const [x, y] = projection([p.lon, p.lat]);
        return { ...p, x, y };
      })
    : [];
  // Top-3 resorts carry a badge, so they take up at least the badge's size.
  const shown = placed.filter((p) => !p.dim).map((p) => (p.rank && p.rank <= 3 ? { ...p, minR: BADGE_R } : p));
  const radii = dotRadii(shown);
  shown.forEach((p, i) => { p.r = radii[i]; });
  const faded = placed.filter((p) => p.dim).map((p) => ({ ...p, r: BASE }));
  // Big dots first, so smaller ones are drawn on top and never disappear underneath.
  const drawOrder = [...faded, ...[...shown].sort((a, b) => b.r - a.r)];
  const ranked = shown.filter((p) => p.rank && p.rank <= 3);

  const showTip = (p) => setHover({ x: p.x, y: p.y, text: `${p.name} · ${p.label}` });
  const zoomTo = (code) => { setHover(null); onSelectState(code); };

  return (
    <div className="map-area" ref={areaRef}>
      {projection && (
        <svg role="img" aria-label={focusState ? `Map of ski resorts in ${STATE_NAMES[focusState]}` : 'Map of New England ski resorts'}>
          {contextStates.map((f) => <path key={f.id} d={path(f)} fill="var(--color-neutral-200)" />)}
          {/* Click a state to zoom to it (the same as picking it in the State filter). */}
          {neStates.features.map((f) => {
            const code = CODE_FOR_ID[f.id];
            const current = code === focusState;
            return (
              <path
                key={f.id} d={path(f)}
                className={current ? 'map-state' : 'map-state clickable'}
                fill="var(--color-surface)" stroke="var(--color-neutral-400)" strokeWidth={1.2} strokeLinejoin="round"
                role={current ? undefined : 'button'} tabIndex={current ? undefined : 0}
                aria-label={current ? undefined : `Zoom to ${STATE_NAMES[code]}`}
                onClick={current ? undefined : () => zoomTo(code)}
                onKeyDown={current ? undefined : (e) => { if (e.key === 'Enter') zoomTo(code); }}
              >
                {!current && <title>Zoom to {STATE_NAMES[code]}</title>}
              </path>
            );
          })}

          {(() => {
            const [x, y] = projection(CAMBRIDGE);
            return (
              <g aria-hidden="true" pointerEvents="none">
                <circle cx={x} cy={y} r={5} fill="var(--color-text)" />
                <text x={x + 9} y={y + 4} fontFamily="var(--font-heading)" fontSize={13} fill="var(--color-text)">Cambridge</text>
              </g>
            );
          })()}

          {drawOrder.map((p) => {
            const open = () => onSelect(p.id);
            return (
              <circle
                key={p.id}
                className="map-dot"
                cx={p.x} cy={p.y} r={p.r}
                fill={TONE_FILL[p.tone]} fillOpacity={p.dim ? 0.18 : 0.85}
                stroke="var(--color-bg)" strokeWidth={1.5}
                role="link" tabIndex={p.dim ? -1 : 0} aria-label={`${p.name}: ${p.label}`}
                onMouseEnter={() => showTip(p)} onMouseLeave={() => setHover(null)}
                onFocus={() => showTip(p)} onBlur={() => setHover(null)}
                onClick={open}
                onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
              />
            );
          })}

          {/* Rank badges go on top of everything. */}
          {ranked.map((p) => (
            <g key={`rank-${p.id}`} pointerEvents="none" aria-hidden="true">
              <circle cx={p.x} cy={p.y} r={BADGE_R} fill="var(--color-text)" />
              <text x={p.x} y={p.y + 3.5} textAnchor="middle" fontFamily="var(--font-heading)" fontSize={10} fill="var(--color-bg)">{p.rank}</text>
            </g>
          ))}
        </svg>
      )}
      {focusState && (
        <button className="btn btn-secondary map-back" onClick={() => zoomTo('all')}>← All of New England</button>
      )}
      {hover && <div className="map-tip" style={{ left: hover.x, top: hover.y - 6 }}>{hover.text}</div>}
    </div>
  );
}
