import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, Moon, Search, X } from 'lucide-react';
import type { CuquiPerformanceSnapshot, CuquiTabUsage } from '../bridge/gecko';
import './PerformanceTables.css';

const labels: Record<string, string> = {
  browser: 'Cuqui core / UI', web: 'Website content', webIsolated: 'Isolated website',
  webServiceWorker: 'Service worker', withCoopCoep: 'Isolated website',
  file: 'Local files', extension: 'Extensions', privilegedabout: 'Internal pages',
  privilegedmozilla: 'Internal services', gpu: 'Graphics / GPU', rdd: 'Media decoder',
  socket: 'Network / sockets', utility: 'System utility', gmpPlugin: 'Media plugin',
  plugin: 'Plugin', preallocated: 'Standby content', vr: 'Virtual reality',
  forkServer: 'Process launcher', inference: 'Local inference',
};
const stateLabel: Record<CuquiTabUsage['state'], string> = {
  active: 'Active', idle: 'Idle', sleeping: 'Sleeping', protected: 'Media protected',
  pinned: 'Pinned', unavailable: 'Protected / busy',
};
const ramText = (ram: number | null) => ram === null ? '—' : ram >= 1024
  ? `${(ram / 1024).toFixed(2)} GB` : `${Math.round(ram)} MB`;
const cpuText = (cpu: number | null) => cpu === null ? '—' : `${cpu.toFixed(1)}%`;

// Five decimal places in minutes keep rounding error below half a millisecond.
function durationText(ms: number, unit: 'minutes' | 'seconds') {
  return String(Number((ms / (unit === 'minutes' ? 60000 : 1000)).toFixed(5)));
}

export function SleepTimeout({ value, onSave }: { value: number; onSave: (ms: number) => void }) {
  const [draft, setDraft] = useState(durationText(value, 'minutes'));
  const [unit, setUnit] = useState<'minutes' | 'seconds'>('minutes');
  useEffect(() => { setDraft(durationText(value, unit)); }, [value]);
  const number = Number(draft);
  const ms = Math.round(number * (unit === 'minutes' ? 60000 : 1000));
  const valid = draft.trim() !== '' && Number.isFinite(number) && (number === 0 || ms >= 1000) && ms <= 604800000;
  return <form className="performance-timeout" onSubmit={e => { e.preventDefault(); if (valid) onSave(ms); }}>
    <div>
      <strong>Automatically sleep inactive tabs</strong>
      <small>0 disables automatic sleeping. Checked approximately every 30 seconds.</small>
    </div>
    <div className="performance-timeout-controls">
      <input type="number" onFocus={e => e.currentTarget.select()} min={0} max={unit === 'minutes' ? 10080 : 604800} step="any"
        aria-label="Custom sleep timeout" value={draft} onChange={e => setDraft(e.target.value)} />
      <select aria-label="Sleep timeout unit" value={unit} onChange={e => {
        const next = e.target.value as typeof unit;
        if (valid) setDraft(durationText(ms, next));
        setUnit(next);
      }}>
        <option value="minutes">min</option><option value="seconds">sec</option>
      </select>
      <button type="submit" disabled={!valid || ms === value}>Save</button>
    </div>
    {!valid && <small role="status">Enter 0, or a duration between one second and seven days.</small>}
  </form>;
}

export function PerformanceTables({ profile }: { profile: CuquiPerformanceSnapshot }) {
  const [sort, setSort] = useState<'ram' | 'cpu'>('ram');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string>();
  const [pending, setPending] = useState<string>();
  const lock = useRef(false);
  const [feedback, setFeedback] = useState('');
  const processes = [...profile.processes].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const q = query.trim().toLowerCase();
  const tabs = profile.tabs.filter(tab => (tab.title + ' ' + tab.site).toLowerCase().includes(q))
    .sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const totalCpu = profile.processes.every(row => row.cpu !== null) ? profile.cpu : null;

  async function act(tab: CuquiTabUsage, action: 'sleep' | 'terminate') {
    if (lock.current || !window.cuquiGecko) return;
    lock.current = true;
    setPending(tab.id);
    setConfirmId(undefined);
    setFeedback('');
    try {
      const { status } = await window.cuquiGecko.managePerformanceTab(tab.id, action);
      const message = {
        slept: 'Tab put to sleep. It will reload when selected.',
        closed: 'Tab closed. You can restore it from recently closed tabs.',
        'close-requested': 'Close requested; check the tab for a confirmation prompt.',
        protected: 'Tab stayed open because it is active, playing media, busy, or otherwise unsafe to unload.',
        busy: 'This tab is already being processed.',
        missing: 'That tab is no longer open.',
        invalid: 'Invalid tab action.',
        error: 'Could not complete the tab action.',
      }[status];
      setFeedback(message);
    } catch {
      setFeedback('Could not complete the tab action.');
    } finally {
      lock.current = false;
      setPending(undefined);
    }
  }

  return <div className="performance-profiler">
    <div className="performance-toolbar">
      <h3>Memory &amp; CPU profiler</h3>
      <label className="performance-sort"><ArrowDownWideNarrow size={15} aria-hidden="true" />
        <select aria-label="Sort performance tables" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="ram">RAM usage</option><option value="cpu">CPU usage</option>
        </select>
      </label>
    </div>
    <section className="performance-table-card" aria-label="Browser processes">
      <header><h4>Browser processes</h4><small>{profile.processes.length} processes</small></header>
      <div className="performance-scroll">
        <table>
          <thead><tr><th scope="col">Component</th><th scope="col">PID</th><th scope="col">CPU</th><th scope="col">RAM</th></tr></thead>
          <tbody>{processes.map(process => <tr key={process.pid}>
            <th scope="row">{labels[process.type] || process.type}</th><td>{process.pid}</td>
            <td>{cpuText(process.cpu)}</td><td>{ramText(process.ram)}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row" colSpan={2}>{profile.partial ? 'Main process only' : 'Browser total'}</th><td>{totalCpu === null ? 'Measuring…' : cpuText(totalCpu)}</td><td>{ramText(profile.ram)}</td></tr></tfoot>
        </table>
      </div>
      <small className="performance-note">CPU uses total system capacity. RAM is the summed process memory reported by Gecko.</small>
    </section>
    <section className="performance-table-card" aria-label="Open tabs">
      <header><h4>Open tabs <span className="performance-tab-count">{profile.tabs.length}</span></h4>
        <label className="performance-search"><Search size={15} aria-hidden="true" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a tab" aria-label="Find a tab" />
        </label>
      </header>
      <div className="performance-scroll">
        <table className="performance-tabs">
          <thead><tr><th scope="col">Tab / website</th><th scope="col">CPU</th><th scope="col">RAM</th><th scope="col">Actions</th></tr></thead>
          <tbody>{tabs.map(tab => <tr key={tab.id}>
            <th scope="row" className="performance-tab-title">
              <strong title={tab.title}>{tab.title}</strong>
              <small title={tab.site}>{tab.site} · {stateLabel[tab.state]}{tab.otherWindow ? ' · Other window' : ''}</small>
            </th>
            <td title={tab.shared ? 'Shared process estimate' : 'Process estimate'}>{cpuText(tab.cpu)}</td>
            <td title={tab.shared ? 'Shared process estimate' : 'Process estimate'}>{ramText(tab.ram)}</td>
            <td><div className="performance-tab-actions">
              {confirmId === tab.id ? <>
                <button type="button" disabled={!!pending || !tab.canTerminate} className="performance-danger" onClick={() => void act(tab, 'terminate')}>Close tab</button>
                <button type="button" onClick={() => setConfirmId(undefined)}>Cancel</button>
              </> : <>
                <button type="button" disabled={!!pending || !tab.canSleep} title={tab.canSleep ? 'Sleep tab' : 'This tab cannot be slept'}
                  onClick={() => void act(tab, 'sleep')}><Moon size={14} aria-hidden="true" />Sleep</button>
                <button type="button" disabled={!!pending || !tab.canTerminate} title={tab.canTerminate ? 'Terminate (close this tab)' : 'This tab is protected'}
                  onClick={() => setConfirmId(tab.id)}><X size={14} aria-hidden="true" />Terminate</button>
              </>}
              {pending === tab.id && <small>Working…</small>}
            </div></td>
          </tr>)}
          {!tabs.length && <tr><td colSpan={4}>No matching tabs.</td></tr>}</tbody>
        </table>
      </div>
      <small className="performance-note">Tab CPU/RAM values are estimates from their content processes, not additional memory. Sleeping tabs retain session state; Terminate closes the selected tab, not a shared process. Playing media is protected.</small>
      <p className="performance-feedback" role="status">{feedback}</p>
    </section>
  </div>;
}
