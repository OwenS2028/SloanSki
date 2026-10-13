import RefreshButton from '../RefreshButton.jsx';
import { formatAge } from '../freshness.js';
import { href } from '../lib/router.js';
import logo from '../assets/sloan-logo.png';

const IS_DEV = import.meta.env.DEV;

export default function SiteNav({ screen, conditions, now, onRefreshed }) {
  const current = (name) => (screen === name ? 'page' : undefined);
  return (
    <nav className="nav site-nav">
      <a className="brand" href={href('/')}>
        <img className="brand-logo" src={logo} alt="MIT" />
        <span className="brand-divider" />
        <span className="brand-name">Sloan Ski</span>
      </a>
      <a href={href('/')} aria-current={screen === 'home' || screen === 'resort' ? 'page' : undefined}>This weekend</a>
      <a href={href('/going')} aria-current={current('going')} className="nav-link-soon">
        Who's going <span className="tag tag-accent-2">soon</span>
      </a>
      <a href={href('/how')} aria-current={current('how')}>How it works</a>
      {conditions && (
        <span className="fresh-pill" title={conditions.generated_at}>
          <span className="fresh-dot" />
          Updated {formatAge(conditions.generated_at, now)}
        </span>
      )}
      {conditions?.mock && (
        <span className="tag tag-accent" title="Made-up numbers from npm run pipeline:mock, not real conditions.">
          Sample winter data
        </span>
      )}
      {IS_DEV && <RefreshButton onRefreshed={onRefreshed} />}
    </nav>
  );
}
