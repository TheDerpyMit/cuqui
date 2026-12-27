import { Component, lazy, StrictMode, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/glass.css';
import './styles/pages.css';
import './styles/liquid-components.css';
import { App } from './App';

import { PrivateStart } from './components/PrivateStart';

const EffectDesigner = lazy(() => import('./components/Effects').then(m => ({ default: m.EffectDesigner })));
const ThemeDesigner = lazy(() => import('./components/ThemeDesigner').then(m => ({ default: m.ThemeDesigner })));

const root = createRoot(document.getElementById('root')!);
const page = new URLSearchParams(location.search).get('page');
const start = page === 'start';
const pageName = page === 'theme' ? 'Cuqui settings' : 'Cuqui';

function RouteStatus({ failed = false }: { failed?: boolean }) {
  return <div className="route-status" role={failed ? 'alert' : 'status'}>
    <h1>{failed ? `Couldn't open ${pageName}` : `Loading ${pageName}…`}</h1>
    {failed && <>
      <p>Try reloading the page to reconnect to the browser.</p>
      <button type="button" onClick={() => location.reload()}>Reload page</button>
    </>}
  </div>;
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <RouteStatus failed /> : this.props.children;
  }
}

let bridgeTimeout: number | undefined;

function mount() {
  window.removeEventListener('cuqui-gecko-ready', onBridgeReady);
  window.clearTimeout(bridgeTimeout);
  const bridge = window.cuquiGecko;
  let view: ReactNode;
  try {
    if (page === 'effects' && bridge) {
      document.title = bridge.editingId() ? 'Edit background effect' : 'Create a background effect';
      view = <EffectDesigner bridge={bridge} />;
    } else if (page === 'designer' && bridge) {
      document.title = bridge.editingId() ? 'Edit theme' : 'Create a theme';
      view = <ThemeDesigner bridge={bridge} />;
    } else {
      const isolated = start && bridge?.homePrivate();
      view = <StrictMode>{isolated ? <PrivateStart /> : <App />}</StrictMode>;
    }
  } catch (error) {
    console.error('Cuqui could not initialize the page', error);
    root.render(<RouteStatus failed />);
    return;
  }
  root.render(<RouteErrorBoundary><Suspense fallback={<RouteStatus />}>{view}</Suspense></RouteErrorBoundary>);
}

function onBridgeReady() {
  if (window.cuquiGecko) mount();
}

// Keep private start pages isolated until Gecko provides the privacy decision.
// Every privileged route displays a retry state if the bridge cannot connect.
if ((start || page === 'theme' || page === 'welcome' || page === 'designer' || page === 'effects') && location.protocol === 'chrome:' && !window.cuquiGecko) {
  window.addEventListener('cuqui-gecko-ready', onBridgeReady);
  root.render(<RouteStatus />);
  bridgeTimeout = window.setTimeout(() => root.render(<RouteStatus failed />), 5000);
  onBridgeReady();
} else mount();
