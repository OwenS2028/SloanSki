import { useState } from 'react';

// "Pull fresh data": asks the dev server to run the data pipeline, then tells the
// page to reload conditions.json. Shown only during `npm run dev` (see App.jsx);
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

  return (
    <div className="refresh">
      <button onClick={pullData} disabled={status === 'running'}>
        {status === 'running' ? 'Pulling data… (about 30 seconds)' : 'Pull fresh data'}
      </button>
      {output && <pre className={status === 'failed' ? 'warning' : 'muted'}>{output}</pre>}
    </div>
  );
}
