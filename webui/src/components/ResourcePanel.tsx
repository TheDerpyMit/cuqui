import { useEffect, useState } from 'react';
import type { CuquiPerformanceSnapshot } from '../bridge/gecko';
import { PerformanceTables, SleepTimeout } from './PerformanceTables';

function Gauge({ title, value, limit, max, unit, partial = false }: {
  title: string; value: number | null; limit: number; max: number; unit: string; partial?: boolean;
}) {
  const scale = Math.max(max, limit, value ?? 0);
  const angle = (n: number) => 180 * n / scale - 90;
  return <div className="resource-gauge">
    <strong>{title}</strong>
    <svg viewBox="0 0 180 95" aria-hidden="true">
      <path d="M14 87 A76 76 0 0 1 166 87" stroke="var(--border-glass)" />
      <path d="M14 87 A76 76 0 0 1 166 87" pathLength="100" strokeDasharray="100"
        style={{ strokeDashoffset: 100 - (value ?? 0) / scale * 100 }}
        stroke={limit && value !== null && value > limit ? '#db755c' : 'var(--accent-primary)'} />
      {limit > 0 && <line x1="90" y1="4" x2="90" y2="20" stroke="currentColor"
        style={{ transform: `rotate(${angle(limit)}deg)` }} />}
      <line x1="90" y1="87" x2="90" y2="32" stroke="currentColor"
        style={{ transform: `rotate(${angle(value ?? 0)}deg)` }} />
      <circle cx="90" cy="87" r="5" fill="currentColor" />
    </svg>
    <b>{value === null ? 'Measuring…' : `${value} ${unit}`}</b>
    <small>{partial ? 'Main process only' : limit ? `${title === 'RAM' ? 'Target' : 'Limit'} ${limit} ${unit}` : 'Unlimited'}</small>
  </div>;
}

export function ResourcePanel({ windows, idleSleepMs, onSelectIdleSleepMs }: {
  windows?: boolean; idleSleepMs: number; onSelectIdleSleepMs: (ms: number) => void;
}) {
  const [usage, setUsage] = useState<CuquiPerformanceSnapshot>();
  const [error, setError] = useState(false);
  const bridge = window.cuquiGecko;
  useEffect(() => {
    if (!bridge?.performanceProfile) return;
    let active = true;
    let pending = false;
    let timer: number;
    const refresh = async () => {
      window.clearTimeout(timer);
      if (pending) return;
      pending = true;
      try {
        const next = await bridge.performanceProfile();
        if (active) { setUsage(next); setError(false); }
      } catch {
        if (active) setError(true);
      } finally {
        pending = false;
        if (active && !document.hidden) timer = window.setTimeout(refresh, 1500);
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [bridge]);
  if (!bridge?.performanceProfile) return <small>Performance profiling requires the native Cuqui browser.</small>;
  if (!usage) return <>
    <SleepTimeout value={idleSleepMs} onSave={onSelectIdleSleepMs} />
    <small role="status">{error ? 'Usage unavailable. Retrying…' : 'Measuring browser usage…'}</small>
  </>;
  async function apply(patch: { cpuLimit?: number; ramLimit?: number }) {
    try {
      const next = await bridge!.resources(patch);
      setUsage(prev => prev && { ...prev, ...next });
    } catch { setError(true); }
  }
  return <>
    <div className="resource-grid" data-sample={usage.partial ? 'partial' : 'full'}>
      <Gauge title="RAM" value={usage.ram} partial={usage.partial} limit={usage.partial ? 0 : usage.ramLimit} max={4096} unit="MB" />
      <Gauge title="CPU" value={!usage.processes.some(row => row.cpu !== null) ? null : usage.cpu} partial={usage.partial} limit={usage.partial ? 0 : usage.cpuLimit} max={100} unit="%" />
    </div>
    <label><span>RAM target<small>Above this target, Cuqui sleeps idle background tabs.</small></span>
      <select value={usage.ramLimit} onChange={e => void apply({ ramLimit: Number(e.target.value) })}>
        <option value={0}>Unlimited</option>
        {[512, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 16384].map(n =>
          <option key={n} value={n}>{n} MB</option>)}
      </select>
    </label>
    {windows && <label>CPU limit
      <select value={usage.cpuLimit} onChange={e => void apply({ cpuLimit: Number(e.target.value) })}>
        <option value={0}>Unlimited</option>
        {[10, 20, 25, 30, 40, 50, 60, 75, 90].map(n => <option key={n} value={n}>{n}%</option>)}
      </select>
    </label>}
    <SleepTimeout value={idleSleepMs} onSave={onSelectIdleSleepMs} />
    {usage.partial && <small role="status">Showing Cuqui’s main process while Gecko collects child-process data.</small>}
    {(error || usage.cpuStatus) && <small role="status">{usage.cpuStatus || 'Usage unavailable; showing the last reading.'}</small>}
    <PerformanceTables profile={usage} />
  </>;
}
