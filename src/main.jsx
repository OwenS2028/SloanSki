// Entry point: finds the empty <div id="root"> in index.html and lets React draw the app inside it.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are installed locally (npm @fontsource packages) instead of loaded from Google,
// so the site doesn't depend on another server.
import '@fontsource/caprasimo/400.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import './styles/design-system.css';
import './styles/app.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
