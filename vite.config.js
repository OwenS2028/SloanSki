import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pipelineRefresh from './dev/pipeline-refresh-plugin.js';

// The react plugin lets Vite understand JSX (the HTML-like syntax in .jsx files).
// pipelineRefresh powers the dev-only "Pull fresh data" button.
// base: the built site uses relative links ("./"), so it works wherever it's hosted:
// username.github.io/SloanSki/, a portfolio domain, or a subfolder. The dev server stays at "/".
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), pipelineRefresh()],
}));
