import { RATING_COLOR, RATING_PIPS } from '../lib/view.js';

// Three small bars showing a rating: great = 3 dark, ok = 2 silver, poor = 1 red.
// The rating itself comes from conditions.json; this only draws it.
export default function Pips({ rating }) {
  const pips = RATING_PIPS[rating ?? 'none'];
  return (
    <div className="pips" role="img" aria-label={rating ? `Rated ${rating}` : 'No rating'}>
      {pips.map((tone, i) => <span key={i} className="pip" style={{ background: RATING_COLOR[tone] }} />)}
    </div>
  );
}
