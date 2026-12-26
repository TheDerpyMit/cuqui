import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, Layers, Moon, Search, Server, X } from 'lucide-react';
import type { CuquiPerformanceSnapshot, CuquiTabUsage } from '../bridge/gecko';
import './PerformanceTables.css';

const labels: Record<string, string> = {
  browser: 'Cuqui core / UI',
  web: 'Website content',
  webIsolated: 'Isolated website',
  webServiceWorker: 'Service worker',
  withCoopCoep: 'Isolated website',
  file: 'Local files',
  extension: 'Extensions',
  privilegedabout: 'Internal pages',
  privilegedmozilla: 'Internal services',
  gpu: 'Graphics / GPU',
  rdd: 'Media decoder',
  socket: 'Network / sockets',
  utility: 'System utility',
  gmpPlugin: 'Media plugin',
  plugin: 'Plugin',
  preallocated: 'Standby content',
  vr: 'Virtual reality',
  forkServer: 'Process launcher',
  inference: 'Local inference',
};

const stateLabel: Record<CuquiTabUsage['state'], string> = {
  active: 'Active',
  idle: 'Idle',
  sleeping: 'Sleeping',
  protected: 'Playing media',
  pinned: 'Pinned',
  unavailable: 'Protected',
};

const ramText = (ram: number | null) =>
  ram === null ? '—' : ram >= 1024 ? `${(ram / 1024).toFixed(2)} GB` : `${Math.round(ram)} MB`;

const cpuText = (cpu: number | null) => (cpu === null ? '—' : `${cpu.toFixed(1)}%`);

// Five decimal places in minutes keep rounding error below half a millisecond.
function durationText(ms: number, unit: 'minutes' | 'seconds') {
  return String(Number((ms / (unit === 'minutes' ? 60000 : 1000)).toFixed(5)));
}

export function SleepTimeout({
  value,
  onSave,
}: {
  value: number;
  onSave: (ms: number) => void;
}) {
  const [draft, setDraft] = useState(durationText(value, 'minutes'));
  const [unit, setUnit] = useState<'minutes' | 'seconds'>('minutes');
  useEffect(() => {
    setDraft(durationText(value, unit));
  }, [value]);
  const number = Number(draft);
  const ms = Math.round(number * (unit === 'minutes' ? 60000 : 1000));
  const valid =
    draft.trim() !== '' &&
    Number.isFinite(number) &&
    (number === 0 || ms >= 1000) &&
    ms <= 604800000;

  return (
    <form
      className="performance-timeout"
      onSubmit={e => {
        e.preventDefault();
        if (valid) onSave(ms);
      }}
    >
      <div className="perf-control-copy">
        <strong>Sleep inactive tabs</strong>
        <small>Set to 0 to disable. Checked every ~30 seconds.</small>
      </div>
      <div className="performance-timeout-controls">
        <input
          type="number"
          onFocus={e => e.currentTarget.select()}
          min={0}
          max={unit === 'minutes' ? 10080 : 604800}
          step="any"
          aria-label="Custom sleep timeout"
          value={draft}
          onChange={e => setDraft(e.target.value)}
        />
        <select
          aria-label="Sleep timeout unit"
          value={unit}
          onChange={e => {
            const next = e.target.value as typeof unit;
            if (valid) setDraft(durationText(ms, next));
            setUnit(next);
          }}
        >
          <option value="minutes">min</option>
          <option value="seconds">sec</option>
        </select>
        <button type="submit" disabled={!valid || ms === value}>
          Save
        </button>
      </div>
      {!valid && (
        <small className="perf-timeout-error" role="status">
          Enter 0, or a duration between 1 second and 7 days.
        </small>
      )}
    </form>
  );
}

export function PerformanceTables({ profile }: { profile: CuquiPerformanceSnapshot }) {
  const [view, setView] = useState<'tabs' | 'processes'>('tabs');
  const [sort, setSort] = useState<'ram' | 'cpu'>('ram');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState<string>();
  const [pending, setPending] = useState<string>();
  const lock = useRef(false);
  const [feedback, setFeedback] = useState('');

  const processes = [...profile.processes].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const maxProcessRam = Math.max(1, ...processes.map(p => p.ram ?? 0));
  const q = query.trim().toLowerCase();
  const tabs = profile.tabs
    .filter(tab => (tab.title + ' ' + tab.site).toLowerCase().includes(q))
    .sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const maxTabRam = Math.max(1, ...tabs.map(t => t.ram ?? 0));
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
        protected: 'Tab stayed open because it is active, playing media, or busy.',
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

  return (
    <div className="performance-profiler">
      <div className="performance-toolbar">
        <div className="perf-view-tabs" role="tablist" aria-label="Activity view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'tabs'}
            onClick={() => setView('tabs')}
          >
            <Layers size={14} aria-hidden="true" />
            <span>Open tabs</span>
            <span className="perf-tab-pill">{profile.tabs.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'processes'}
            onClick={() => setView('processes')}
          >
            <Server size={14} aria-hidden="true" />
            <span>Processes</span>
            <span className="perf-tab-pill">{profile.processes.length}</span>
          </button>
        </div>

        <div className="perf-toolbar-controls">
          {view === 'tabs' && (
            <label className="performance-search">
              <Search size={14} aria-hidden="true" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Filter tabs…"
                aria-label="Find a tab"
              />
            </label>
          )}
          <label className="performance-sort">
            <ArrowDownWideNarrow size={14} aria-hidden="true" />
            <select
              aria-label="Sort performance tables"
              value={sort}
              onChange={e => setSort(e.target.value as typeof sort)}
            >
              <option value="ram">By memory</option>
              <option value="cpu">By CPU</option>
            </select>
          </label>
        </div>
      </div>

      {view === 'tabs' ? (
        <section className="performance-table-card" aria-label="Open tabs">
          <div className="perf-list">
            {tabs.map(tab => (
              <div className="perf-row perf-tab-row" key={tab.id}>
                <div className="perf-row-main">
                  <div className="perf-row-headline">
                    <strong title={tab.title}>{tab.title}</strong>
                    <span className="perf-state-badge" data-state={tab.state}>
                      {stateLabel[tab.state]}
                    </span>
                  </div>
                  <small title={tab.site}>
                    {tab.site}
                    {tab.otherWindow ? ' · Other window' : ''}
                  </small>
                </div>

                <div
                  className="perf-row-metrics"
                  title={tab.shared ? 'Shared process estimate' : 'Process estimate'}
                >
                  <div className="perf-row-ram">
                    <span>{ramText(tab.ram)}</span>
                    <span className="perf-mini-bar" aria-hidden="true">
                      <span
                        style={{
                          width: tab.ram ? `${Math.max(6, (tab.ram / maxTabRam) * 100)}%` : '0%',
                        }}
                      />
                    </span>
                  </div>
                  <span className="perf-row-cpu">{cpuText(tab.cpu)}</span>
                </div>

                <div className="performance-tab-actions">
                  {confirmId === tab.id ? (
                    <>
                      <button
                        type="button"
                        disabled={!!pending || !tab.canTerminate}
                        className="performance-danger"
                        onClick={() => void act(tab, 'terminate')}
                      >
                        Close tab
                      </button>
                      <button type="button" onClick={() => setConfirmId(undefined)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!!pending || !tab.canSleep}
                        title={tab.canSleep ? 'Sleep tab' : 'This tab cannot be slept'}
                        onClick={() => void act(tab, 'sleep')}
                      >
                        <Moon size={13} aria-hidden="true" />
                        <span>Sleep</span>
                      </button>
                      <button
                        type="button"
                        disabled={!!pending || !tab.canTerminate}
                        title={tab.canTerminate ? 'Close this tab' : 'This tab is protected'}
                        onClick={() => setConfirmId(tab.id)}
                      >
                        <X size={13} aria-hidden="true" />
                        <span>Close</span>
                      </button>
                    </>
                  )}
                  {pending === tab.id && <small className="perf-working">Working…</small>}
                </div>
              </div>
            ))}
            {!tabs.length && <div className="perf-empty">No matching tabs.</div>}
          </div>

          <footer className="perf-card-footer">
            <small className="performance-note">
              Tab numbers are process estimates. Sleeping keeps your session; playing media is protected.
            </small>
            {feedback && (
              <p className="performance-feedback" role="status">
                {feedback}
              </p>
            )}
          </footer>
        </section>
      ) : (
        <section className="performance-table-card" aria-label="Browser processes">
          <div className="performance-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Component</th>
                  <th scope="col">PID</th>
                  <th scope="col">CPU</th>
                  <th scope="col">Memory</th>
                </tr>
              </thead>
              <tbody>
                {processes.map(process => (
                  <tr key={process.pid}>
                    <th scope="row">{labels[process.type] || process.type}</th>
                    <td className="perf-pid">{process.pid}</td>
                    <td>{cpuText(process.cpu)}</td>
                    <td className="perf-ram-cell">
                      <span>{ramText(process.ram)}</span>
                      <span className="perf-mini-bar" aria-hidden="true">
                        <span
                          style={{
                            width: process.ram
                              ? `${Math.max(5, (process.ram / maxProcessRam) * 100)}%`
                              : '0%',
                          }}
                        />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {profile.partial ? 'Main process only' : 'Browser total'}
                  </th>
                  <td>{totalCpu === null ? 'Measuring…' : cpuText(totalCpu)}</td>
                  <td>{ramText(profile.ram)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <footer className="perf-card-footer">
            <small className="performance-note">
              CPU is a share of total system capacity. Memory is the sum reported by Gecko.
            </small>
          </footer>
        </section>
      )}
    </div>
  );
}
