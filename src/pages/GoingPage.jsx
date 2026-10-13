import { formatDrive, rankResorts, readFilters, weekendLabel } from '../lib/view.js';

const STEPS = [
  { title: 'Pick your mountain', body: 'Choose where you’re going Saturday, Sunday or both.', color: 'var(--color-accent)' },
  { title: 'See who else is in', body: 'Each mountain shows which classmates are going that weekend.', color: 'var(--color-accent-2-600)' },
  { title: 'Sort out rides', body: 'Offer seats or find a spot in someone else’s car.', color: 'var(--color-neutral-700)' },
];

// "Who's going" isn't built yet. This page explains the idea and shows a preview using
// this weekend's top 3 mountains. There's no sign-up form: nothing would save it yet.
export default function GoingPage({ resorts, conditions }) {
  const { ranked } = rankResorts(resorts, conditions, readFilters(new URLSearchParams()));
  const top3 = ranked.slice(0, 3);

  return (
    <div className="going">
      <div>
        <span className="tag tag-accent-2">Coming soon</span>
        <h1>Who's going where this weekend?</h1>
        <p className="going-lede">
          Right now the plan comes together across a dozen group-chat threads. Soon you'll mark your mountain here,
          see who else is going, and sort out rides in one place.
        </p>
        <div className="steps">
          {STEPS.map((step, i) => (
            <div key={step.title} className="step">
              <div className="step-n" style={{ background: step.color }}>{i + 1}</div>
              <div className="step-body">
                <div className="step-title">{step.title}</div>
                <div className="step-text">{step.body}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="signup-soon">
          <div className="signup-soon-title">Sign-ups open soon</div>
          <p>We're not collecting emails yet. When this is ready, it'll be for MIT Sloan students only.</p>
        </div>
      </div>

      {/* A picture of what it'll look like, not something you can use yet. */}
      <div className="preview" aria-hidden="true">
        <div className="preview-head">
          <div className="preview-kicker">Preview · {weekendLabel(conditions)}</div>
          <span className="tag sloan-only">SLOAN ONLY</span>
        </div>
        {top3.map(({ resort, c }) => (
          <div key={resort.id} className="preview-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="preview-name">{resort.short_name}</div>
              <div className="preview-line">
                {formatDrive(resort.drive_minutes_from_cambridge)} · {c.forecast_snowfall_weekend.value ?? '—'}″ by Sunday
              </div>
            </div>
            <div className="avatars">
              <span className="avatar" style={{ background: 'var(--color-accent-300)' }} />
              <span className="avatar" style={{ background: 'var(--color-accent-2-300)' }} />
              <span className="avatar" style={{ background: 'var(--color-neutral-300)' }} />
            </div>
            <span className="btn btn-secondary preview-btn">I'm in</span>
          </div>
        ))}
      </div>
    </div>
  );
}
