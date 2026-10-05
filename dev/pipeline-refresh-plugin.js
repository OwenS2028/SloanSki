// A Vite plugin that lets the page's "Pull fresh data" button run the data
// pipeline on your computer. It only exists while `npm run dev` is running:
// it is never part of the built site, so the published version can't trigger it.
//
// The page sends   POST /api/refresh
// and this runs    node pipeline/build-conditions.js   (the same as `npm run pipeline`)
// then replies with whether it worked and the pipeline's ✓/✗ summary.

import { spawn } from 'node:child_process';

// Lines the pipeline prints that are known to be harmless (see pipeline/sources/nohrsc.js).
const NOISE = /EOI_CODE/;

export default function pipelineRefresh() {
  let running = false;

  return {
    name: 'pipeline-refresh',
    apply: 'serve', // dev server only

    configureServer(server) {
      server.middlewares.use('/api/refresh', (req, res) => {
        const reply = (status, body) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };

        if (req.method !== 'POST') return reply(405, { ok: false, output: 'Use POST' });

        // Only accept clicks from this dashboard itself. Any other website open in
        // your browser could also send a request to localhost; browsers label every
        // such request with the site it came from (the Origin header), so we check it.
        const origin = req.headers.origin;
        if (!origin || new URL(origin).host !== req.headers.host) {
          return reply(403, { ok: false, output: 'Refresh requests must come from the dashboard page' });
        }

        // One pull at a time, so two clicks can't write conditions.json at once.
        if (running) return reply(409, { ok: false, output: 'A data pull is already running' });
        running = true;

        const child = spawn(process.execPath, ['pipeline/build-conditions.js'], { cwd: server.config.root });
        let output = '';
        child.stdout.on('data', (chunk) => (output += chunk));
        child.stderr.on('data', (chunk) => (output += chunk));
        child.on('close', (exitCode) => {
          running = false;
          const lines = output.split('\n').filter((line) => line.trim() && !NOISE.test(line));
          reply(200, { ok: exitCode === 0, output: lines.join('\n') });
        });
        child.on('error', (err) => {
          running = false;
          reply(500, { ok: false, output: `Could not start the pipeline: ${err.message}` });
        });
      });
    },
  };
}
