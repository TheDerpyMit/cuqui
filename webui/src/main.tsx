import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/glass.css';
import './styles/pages.css';
import { App } from './App';

import { PrivateStart } from './components/PrivateStart';

const EffectDesigner = lazy(() => import('./components/Effects').then(m => ({ default: m.EffectDesigner })));
const ThemeDesigner = lazy(() => import('./components/ThemeDesigner').then(m => ({ default: m.ThemeDesigner })));

const root = createRoot(document.getElementById('root')!);
const page = new URLSearchParams(location.search).get('page');
const start = page === 'start';
function mount() {
  if (page === 'effects' && window.cuquiGecko) {
    document.title = window.cuquiGecko.editingId() ? 'Edit background effect' : 'Create a background effect';
    root.render(<Suspense fallback={null}><EffectDesigner bridge={window.cuquiGecko} /></Suspense>);
    return;
  }
  if (page === 'designer' && window.cuquiGecko) {
    document.title = window.cuquiGecko.editingId() ? 'Edit theme' : 'Create a theme';
    root.render(<Suspense fallback={null}><ThemeDesigner bridge={window.cuquiGecko} /></Suspense>);
    return;
  }
  const isolated = start && window.cuquiGecko?.homePrivate();
  root.render(<Suspense fallback={null}><StrictMode>{isolated ? <PrivateStart /> : <App />}</StrictMode></Suspense>);
}

// Delayed Gecko startup can attach the bridge after this module loads.
// Wait for its privacy decision before opening the dashboard database.
if ((start || page === 'theme' || page === 'welcome' || page === 'designer' || page === 'effects') && location.protocol === 'chrome:' && !window.cuquiGecko) {
  window.addEventListener('cuqui-gecko-ready', mount, { once: true });
} else mount();
