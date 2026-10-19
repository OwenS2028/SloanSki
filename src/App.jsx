import { useEffect, useState } from 'react';
import SiteNav from './components/SiteNav.jsx';
import SiteFooter from './components/SiteFooter.jsx';
import RefreshButton from './RefreshButton.jsx';
import HomePage from './pages/HomePage.jsx';
import ResortPage from './pages/ResortPage.jsx';
import DataPage from './pages/DataPage.jsx';
import GoingPage from './pages/GoingPage.jsx';
import HowPage from './pages/HowPage.jsx';
import { useRoute } from './lib/router.js';
import { readFilters, filterParams } from './lib/view.js';

const SUPPORTED_SCHEMA_VERSION = 1;

// True only while running `npm run dev`. Vite sets this; in the built site it is
// false, so the refresh button and its code are left out entirely.
const IS_DEV = import.meta.env.DEV;

// Downloads one JSON file from public/data. `cache: 'no-store'` makes the browser
// always get the latest file instead of a saved copy.
// BASE_URL is where the site lives ("/" locally, "./" in the built site), so the same
// code works at localhost, at username.github.io/SloanSki/, or on any other address.
async function loadJson(path) {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, { cache: 'no-store' });
  // A missing file can come back as the HTML page instead of an error, so check the type too.
  const isJson = response.headers.get('content-type')?.includes('json');
  if (!response.ok || !isJson) throw new Error(`Could not load ${path} (missing or not JSON)`);
  return response.json();
}

// Which screen the address points to: #/, #/resort/:id, #/resort/:id/data, #/going, #/how.
function screenFor(parts) {
  if (parts[0] === 'resort' && parts[1]) return parts[2] === 'data' ? 'data' : 'resort';
  if (parts[0] === 'going') return 'going';
  if (parts[0] === 'how') return 'how';
  return 'home';
}

export default function App() {
  // "State" is data React remembers between redraws. Changing it redraws the page.
  const [resorts, setResorts] = useState(null);
  const [conditions, setConditions] = useState(null);
  const [error, setError] = useState(null);
  const [now, setNow] = useState(() => new Date());
  // Bumped after each data pull; the effect below re-runs whenever it changes.
  const [dataVersion, setDataVersion] = useState(0);

  const route = useRoute();
  const screen = screenFor(route.parts);
  const resortId = route.parts[1];
  const filters = readFilters(route.params);
  const linkParams = filterParams(filters);

  // Load both files at the same time: when the page first appears, and again after each pull.
  useEffect(() => {
    Promise.all([loadJson('data/resorts.json'), loadJson('data/conditions.json')])
      .then(([resortsData, conditionsData]) => {
        setResorts(resortsData);
        setConditions(conditionsData);
        setError(null);
        setNow(new Date());
      })
      .catch((err) => setError(err.message));
  }, [dataVersion]);

  // Update "now" every minute so the "3h ago" labels stay correct if the tab stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer); // cleanup: stop the timer if this component goes away
  }, []);

  // Start each new screen at the top, like a normal page change.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, resortId]);

  const onRefreshed = () => setDataVersion((v) => v + 1);

  let body;
  if (error) {
    // Even when loading fails, show the button: pulling data is usually the fix.
    body = (
      <div className="content">
        <div className="empty-card">
          <h3>The data didn't load.</h3>
          <p>{error}</p>
          {IS_DEV && <p style={{ marginTop: 12 }}><RefreshButton onRefreshed={onRefreshed} /></p>}
        </div>
      </div>
    );
  } else if (!resorts || !conditions) {
    body = <div className="content"><p>Loading…</p></div>;
  } else {
    const props = { resorts, conditions, now, filters, linkParams, resortId };
    body = (
      <>
        {conditions.schema_version !== SUPPORTED_SCHEMA_VERSION && (
          <div className="content">
            <p className="tag tag-accent">
              conditions.json uses schema version {conditions.schema_version}, but this page expects version{' '}
              {SUPPORTED_SCHEMA_VERSION}. Some values may display incorrectly.
            </p>
          </div>
        )}
        {screen === 'home' && <HomePage {...props} />}
        {screen === 'resort' && <ResortPage {...props} />}
        {screen === 'data' && <DataPage {...props} />}
        {screen === 'going' && <GoingPage {...props} />}
        {screen === 'how' && <HowPage {...props} />}
      </>
    );
  }

  return (
    <div className="page">
      <SiteNav screen={screen} conditions={conditions} now={now} onRefreshed={onRefreshed} />
      <main>{body}</main>
      <SiteFooter />
    </div>
  );
}
