import { useEffect, useState } from 'react';
import ResortCard from './ResortCard.jsx';
import { formatAge } from './freshness.js';

const SUPPORTED_SCHEMA_VERSION = 1;

// Downloads one JSON file from public/data. `cache: 'no-store'` makes the browser
// always get the latest file instead of a saved copy.
async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status})`);
  return response.json();
}

export default function App() {
  // "State" is data React remembers between redraws. Changing it redraws the page.
  const [resorts, setResorts] = useState(null);
  const [conditions, setConditions] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => new Date());

  // Runs once when the page first appears: load both files at the same time.
  useEffect(() => {
    Promise.all([loadJson('/data/resorts.json'), loadJson('/data/conditions.json')])
      .then(([resortsData, conditionsData]) => {
        setResorts(resortsData);
        setConditions(conditionsData);
      })
      .catch((err) => setError(err.message));
  }, []);

  // Update "now" every minute so the "3h ago" labels stay correct if the tab stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer); // cleanup: stop the timer if this component goes away
  }, []);

  if (error) return <p className="warning">Error: {error}</p>;
  if (!resorts || !conditions) return <p>Loading…</p>;

  return (
    <main>
      <h1>Sloan Ski Dashboard</h1>
      <p className="muted">
        conditions.json generated {formatAge(conditions.generated_at, now)} ({conditions.generated_at})
      </p>

      {conditions.schema_version !== SUPPORTED_SCHEMA_VERSION && (
        <p className="warning">
          conditions.json uses schema version {conditions.schema_version}, but this page expects version{' '}
          {SUPPORTED_SCHEMA_VERSION}. Some values may display incorrectly.
        </p>
      )}

      {resorts.map((resort) => (
        <ResortCard
          key={resort.id}
          resort={resort}
          conditions={conditions.resorts[resort.id]}
          now={now}
        />
      ))}
    </main>
  );
}
