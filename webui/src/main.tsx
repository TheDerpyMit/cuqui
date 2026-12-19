import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/glass.css';
import './styles/pages.css';
import { EffectDesigner } from './components/Effects';
import { ThemeDesigner } from './components/ThemeDesigner';
import { App } from './App';

import { PrivateStart } from './components/PrivateStart';

const root = createRoot(document.getElementById('root')!);
const page = new URLSearchParams(location.search).get('page');
const start = page === 'start';
function mount() {
  if (page === 'effects' && window.cuquiGecko) {
    document.title = window.cuquiGecko.editingId() ? 'Edit background effect' : 'Create a background effect';
    root.render(<EffectDesigner bridge={window.cuquiGecko} />);
    return;
  }
  if (page === 'designer' && window.cuquiGecko) {
    document.title = window.cuquiGecko.editingId() ? 'Edit theme' : 'Create a theme';
    root.render(<ThemeDesigner bridge={window.cuquiGecko} />);
    return;
  }
  const isolated = start && window.cuquiGecko?.homePrivate();
  root.render(<StrictMode>{isolated ? <PrivateStart /> : <App />}</StrictMode>);
}

// Delayed Gecko startup can attach the bridge after this module loads.
// Wait for its privacy decision before opening the dashboard database.
if ((start || page === 'welcome' || page === 'designer' || page === 'effects') && location.protocol === 'chrome:' && !window.cuquiGecko) {
  window.addEventListener('cuqui-gecko-ready', mount, { once: true });
} else mount();
