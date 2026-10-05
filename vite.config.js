import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pipelineRefresh from './dev/pipeline-refresh-plugin.js';

// The react plugin lets Vite understand JSX (the HTML-like syntax in .jsx files).
// pipelineRefresh powers the dev-only "Pull fresh data" button.
export default defineConfig({
  plugins: [react(), pipelineRefresh()],
});
