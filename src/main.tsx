import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import './styles/resonance-tokens.css';
import './styles/panel-kit.css';
import './styles/seasons.css';
import './styles/stories.css';
import './styles/pptx-viewer.css';
import './styles/doc-viewers.css';
import './styles/welcome-companion.css';
import './styles/release-panels.css';
import './styles/command-palette.css';
import App from './App';

if (typeof window !== 'undefined' && window.sapira?.platform) {
  document.documentElement.dataset.platform = window.sapira.platform;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
