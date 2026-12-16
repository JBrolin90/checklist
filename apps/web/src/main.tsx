import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { buildBaseStylesheet } from '@checklist/ui-design';
import { App } from './App.js';
import './styles/app.css';
import './styles/templates.css';

function injectDesignSystemStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('cl-design-tokens')) return;
  const style = document.createElement('style');
  style.id = 'cl-design-tokens';
  style.textContent = buildBaseStylesheet();
  document.head.prepend(style);
}

injectDesignSystemStyles();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
