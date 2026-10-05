import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The react plugin lets Vite understand JSX (the HTML-like syntax in .jsx files).
export default defineConfig({
  plugins: [react()],
});
