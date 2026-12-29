import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/app.css';
import '../styles/resonance-tokens.css';
import '../styles/panel-kit.css';
import '../styles/pptx-viewer.css';
import '../styles/doc-viewers.css';
import '../styles/desk.css';
import '../styles/desk-signature.css';
import '../styles/desk-typography.css';
import { SapiraDeskApp } from './SapiraDeskApp';

if (typeof window !== 'undefined' && window.sapira?.platform) {
  document.documentElement.dataset.platform = window.sapira.platform;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SapiraDeskApp />
  </StrictMode>
);
