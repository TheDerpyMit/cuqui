import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowUpRight, Check, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import type { CuquiUpdateState } from '../bridge/gecko';
import { ACTIVE_UPDATE_STAGES, UPDATE_STEPS, activeStep, downloadPercent, formatBytes, formatETA } from '../data/updateProgress';

const IDLE: CuquiUpdateState = { status: 'idle' };

function statusCopy(state: CuquiUpdateState): [string, string] {
  switch (state.status) {
    case 'available': return ['Update available', `Download the ${formatBytes(state.totalBytes ?? 0)} installer now or come back later.`];
    case 'checking': return ['Checking for updates', 'Looking for a newer Cuqui release on GitHub.'];
    case 'downloading': return ['Downloading update', 'You can keep browsing while the installer downloads.'];
    case 'verifying': return ['Verifying download', 'Checking the installer size and SHA-256 checksum.'];
    case 'ready': return ['Ready to restart', state.portable
      ? 'Restart to install Cuqui for your Windows account. Your profile will be kept.'
      : state.automatic
        ? 'Downloaded and verified. Cuqui will install it the next time you open the browser after closing it.'
        : 'The installer is verified. Restart Cuqui to apply the update and reopen your session.'];
    case 'rechecking': return ['Preparing to install', 'Checking the staged installer once more before restarting.'];
    case 'installing': return ['Installing update', 'Cuqui will close. Follow the Windows installer’s progress; Cuqui will reopen when it finishes.'];
    case 'current': return ['You’re up to date', 'No newer Windows release was found.'];
    case 'unsupported': return ['Automatic updates unavailable', 'Automatic installation requires the Windows x64 build.'];
    case 'error':
      if (state.phase === 'checking') {
        const detail = state.httpStatus === 429 || state.httpStatus === 403
          ? 'GitHub limited or denied the request. Try again later.'
          : state.httpStatus ? `GitHub returned HTTP ${state.httpStatus}. Try again later.`
          : 'Could not compare your installed build with GitHub releases. Try again.';
        return ['Could not check for updates', detail];
      }
      return ['Couldn’t update Cuqui', state.phase === 'verifying' || state.phase === 'rechecking'
      ? 'The installer failed verification. Download it again to retry.'
      : state.phase === 'installing'
        ? 'The installer did not complete. Check the installer window or try again.'
        : 'The update could not be prepared. Check your connection and try again.'];
    default: return ['Check for a new version', 'Get the latest published Cuqui build and security fixes.'];
  }
}

export function UpdateSettings({ windows, onNavigate }: { windows: boolean; onNavigate?: (url: string) => void }) {
  const bridge = window.cuquiGecko;
  const info = useMemo(() => {
    try { return bridge?.buildInfo?.(); } catch { return undefined; }
  }, [bridge]);
  const patchDate = info?.date && new Date(info.date).toLocaleDateString(undefined, {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  const [state, setState] = useState<CuquiUpdateState>(() => {
    if (!windows) return { status: 'unsupported' };
    try { return bridge?.getUpdateState?.() ?? IDLE; }
    catch { return { status: 'error' }; }
  });
  const [requesting, setRequesting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (!confirmed) return;
    const timer = window.setTimeout(() => setConfirmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmed]);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!bridge?.getUpdateState || !windows) return;
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      try {
        const next = bridge.getUpdateState();
        setState(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
        // Keep cross-window updates visible without polling idle pages at download speed.
        timer = window.setTimeout(refresh, ACTIVE_UPDATE_STAGES.has(next.status) ? 300 : 5000);
      } catch {
        setState({ status: 'error' });
        timer = window.setTimeout(refresh, 5000);
      }
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [bridge, windows, requesting]);

  const [autoError, setAutoError] = useState(false);
  const reduced = useReducedMotion();
  const [deferred, setDeferred] = useState<number>();
  const available = state.status === 'available' && state.offer !== deferred;
  const working = ACTIVE_UPDATE_STAGES.has(state.status) || requesting;
  const ready = state.status === 'ready';
  const percent = downloadPercent(state);
  const step = activeStep(state);
  const complete = ready || state.status === 'current';
  const [title, message] = statusCopy(state.status === 'available' && !available ? IDLE : state);

  async function update() {
    if (!bridge || working || inFlight.current) return;
    inFlight.current = true;
    setConfirmed(false);
    setRequesting(true);
    try {
      // Invoke directly from the click to preserve Gecko's user-activation check.
      const operation = ready ? bridge.installUpdate() :
        available && state.offer !== undefined ? bridge.downloadUpdate(state.offer) : bridge.prepareUpdate();
      const initial = bridge.getUpdateState?.();
      if (initial) setState(initial);
      const result = await operation;
      if (result.status === 'current') setConfirmed(true);
      const snapshot = bridge.getUpdateState?.();
      if (snapshot && (result.status === 'busy' || result.status !== 'error' || snapshot.status === 'error')) {
        setState(snapshot);
      } else if (result.status !== 'busy') {
        setState(result.status === 'ready' ? result : { status: result.status });
      }
    } catch {
      setState({ status: 'error', phase: state.status });
    } finally {
      inFlight.current = false;
      setRequesting(false);
    }
  }

  const downloaded = state.downloadedBytes ?? 0;
  const total = state.totalBytes ?? 0;
  const speed = state.bytesPerSecond ?? 0;
  const eta = formatETA(total - downloaded, speed);
  const StatusIcon = state.status === 'error' ? AlertCircle : complete ? ShieldCheck :
    state.status === 'downloading' ? Download : RefreshCw;

  return <>
    {windows && bridge?.setAutoUpdates && <label>
      <span>Automatic updates<small>Check for new releases in the background every 30 minutes, download verified installers, and install on the next launch. Portable copies update to an installed Windows copy.</small></span>
      <input type="checkbox" role="switch" checked={!!state.automatic}
        onChange={event => {
          const enabled = event.target.checked;
          try {
            const next = bridge.setAutoUpdates(enabled);
            setState(next);
            setAutoError(next.automatic !== enabled);
          } catch { setAutoError(true); }
        }} />
    </label>}
    {autoError && <small role="alert">Couldn’t save automatic updates. Use a regular Windows settings tab.</small>}
    {confirmed && state.status === 'current' && (
      <div className="update-confirmation" role="status">
        <Check size={17} aria-hidden="true" /> No updates found
      </div>
    )}
    <div className="update-card" data-update-status={state.status}>
      <motion.div className="update-card-top" key={title}
        initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .22 }}>
        <div className="update-status-icon"><StatusIcon size={24} strokeWidth={1.7} aria-hidden="true" /></div>
        <div className="update-status-copy">
          <h2>{title}</h2>
          <p role="status" aria-live="polite">{message}</p>
        </div>
        {(state.status !== 'available' || available) && (state.version || state.tag) && <span className="update-version">{state.tag && <strong>{state.tag}</strong>}{state.version && <span>Gecko {state.version}</span>}</span>}
      </motion.div>
      <AnimatePresence initial={false}>
      {(ready || step >= 0) && <motion.div className="update-detail-wrap" key="progress"
        initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }} transition={{ duration: reduced ? 0 : .28, ease: 'easeInOut' }}
        style={{ overflow: 'hidden', display: 'grid', gap: 16 }}>
        <div className="update-transfer">
          <div className="update-transfer-label">
            <span>{state.status === 'downloading' ? `${formatBytes(downloaded)} of ${formatBytes(total)}` :
              state.status === 'ready' ? 'Download verified' :
              state.status === 'error' ? 'Update interrupted' :
              state.status === 'installing' ? 'Opening installer' :
              state.status === 'checking' ? 'Checking release metadata' : 'Verifying files'}</span>
            {percent !== undefined ? <strong>{percent}%</strong> : ready ? <Check size={16} aria-label="Complete" /> : null}
          </div>
          {state.status !== 'error' && <div className="update-progress" role="progressbar"
            aria-label={state.status === 'downloading' ? 'Update download' : title}
            {...(percent !== undefined || ready ? { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': ready ? 100 : percent } : {})}>
            <span className={percent === undefined && !ready ? 'update-progress-indeterminate' : ''}
              style={percent !== undefined || ready ? { width: `${ready ? 100 : percent}%` } : undefined} />
          </div>}
          {state.status === 'downloading' && <div className="update-transfer-detail">
            <span>{speed > 0 ? `${formatBytes(speed)}/s` : 'Measuring transfer speed…'}</span>
            {eta && <span>{eta}</span>}
          </div>}
        </div>
        {step >= 0 && <ol className="update-steps" aria-label="Update stages">
          {UPDATE_STEPS.map((label, index) => <li key={label}
            data-step={index < step ? 'done' : index === step ? state.status === 'error' ? 'failed' : ready ? 'next' : 'active' : 'pending'}
            aria-current={index === step ? 'step' : undefined}>
            <span>{index < step ? <Check size={14} aria-label="Complete" /> : <span aria-hidden="true" />}</span>
            {label}
          </li>)}
        </ol>}
      </motion.div>}
      </AnimatePresence>
      {windows && <div className="update-card-actions">
        {available && <button type="button" disabled={working} onClick={() => setDeferred(state.offer)}>Not now</button>}
        <button type="button" className="update-primary" disabled={working || state.status === 'unsupported' || !bridge} onClick={() => void update()}>
          {ready ? 'Restart and update' : working ? (state.status === 'checking' ? 'Checking…' : 'Updating…') : available ? 'Download update' : state.status === 'error' ? 'Try again' : 'Check for updates'}
          {ready ? <RefreshCw size={15} /> : <Download size={15} />}
        </button>
      </div>}
    </div>
    {onNavigate && (
      <button type="button" onClick={() => onNavigate('cuqui://whats-new')}>
        <span>What’s new in this release<small>View animated release highlights, additions, fixes, and changes.</small></span>
        <ArrowUpRight size={16} />
      </button>
    )}
    {info && <>
      <h2>Installed version</h2>
      <dl className="build-versions">
        <dt>Cuqui</dt><dd>{info.cuqui}</dd>
        <dt>Gecko</dt><dd>{info.gecko}</dd>
        <dt>Security fixes</dt><dd>{patchDate && info.patch ? `${patchDate} · Firefox ${info.patch}` : 'Unverified'}</dd>
      </dl>
    </>}
  </>;
}
