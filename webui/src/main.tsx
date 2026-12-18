import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/glass.css';
import './styles/pages.css';
import { App } from './App';

import { PrivateStart } from './components/PrivateStart';

const root = createRoot(document.getElementById('root')!);
const start = new URLSearchParams(location.search).get('page') === 'start';
function mount() {
  const isolated = start && window.cuquiGecko?.homePrivate();
  root.render(<StrictMode>{isolated ? <PrivateStart /> : <App />}</StrictMode>);
}

// Delayed Gecko startup can attach the bridge after this module loads.
// Wait for its privacy decision before opening the dashboard database.
if (start && location.protocol === 'chrome:' && !window.cuquiGecko) {
  window.addEventListener('cuqui-gecko-ready', mount, { once: true });
} else mount();
