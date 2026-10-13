import { useState } from 'react';

// "Pull fresh data": asks the dev server to run the data pipeline, then tells the
// page to reload conditions.json. Shown only during `npm run dev` (see SiteNav.jsx);
// the server side is dev/pipeline-refresh-plugin.js.
export default function RefreshButton({ onRefreshed }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'done' | 'failed'
  const [output, setOutput] = useState('');

  async function pullData() {
    setStatus('running');
    setOutput('');
    try {
      const response = await fetch('/api/refresh', { method: 'POST' });
      const result = await response.json();
      setOutput(result.output);
      setStatus(result.ok ? 'done' : 'failed');
      if (result.ok) onRefreshed();
    } catch (err) {
      setOutput(`Could not reach the dev server (is \`npm run dev\` running?): ${err.message}`);
      setStatus('failed');
    }
  }

  // A source can fail (✗) while the run as a whole still succeeds, so say so.
  const sourceFailed = output.includes('✗');
  const summary = {
    idle: '',
    running: 'Pulling, about 30 seconds…',
    done: sourceFailed ? 'Done, but a source failed (hover for details)' : 'Done',
    failed: 'Failed (hover for details)',
  }[status];

  return (
    <span className="dev-refresh">
      <button className="btn btn-secondary" onClick={pullData} disabled={status === 'running'}>
        Pull fresh data
      </button>
      {summary && (
        <span className={`dev-refresh-status${status === 'failed' || sourceFailed ? ' failed' : ''}`} title={output}>
          {summary}
        </span>
      )}
    </span>
  );
}
