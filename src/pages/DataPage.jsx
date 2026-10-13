import { ArrowLeft } from 'lucide-react';
import ResortCard from '../ResortCard.jsx';
import { href } from '../lib/router.js';

// Every value for one resort with its source, age and stale flag: the original
// "data inspector" view, kept so any number on the site can be checked by hand.
export default function DataPage({ resorts, conditions, now, resortId, linkParams }) {
  const resort = resorts.find((r) => r.id === resortId);
  return (
    <div className="content content-detail data-page">
      <a className="btn btn-ghost" href={href(`/resort/${resortId}`, linkParams)} style={{ marginBottom: 18 }}>
        <ArrowLeft className="icon" size={18} strokeWidth={2.75} aria-hidden="true" /> Back to {resort?.short_name ?? 'resort'}
      </a>
      {resort
        ? <ResortCard resort={resort} conditions={conditions.resorts[resortId]} now={now} />
        : <div className="empty-card"><h3>We couldn't find that mountain.</h3></div>}
    </div>
  );
}
