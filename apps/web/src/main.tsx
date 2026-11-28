import './render/canvasPolyfills.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { installGameKeyboard } from './ui/shared/gameKeyboard.js';
import { App } from './ui/App.js';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element');
}

const releaseKeyboard = installGameKeyboard(rootEl);
import.meta.hot?.dispose(releaseKeyboard);

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
