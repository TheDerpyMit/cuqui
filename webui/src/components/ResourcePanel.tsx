import { useEffect, useState } from 'react';
import { Cpu, MemoryStick } from 'lucide-react';
import type { AppearancePatch, CuquiPerformanceSnapshot } from '../bridge/gecko';
import { PerformanceTables, SleepTimeout } from './PerformanceTables';

function formatMemory(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}

function MetricCard({
  icon,
  title,
  valueText,
  percent,
  limitPercent,
  badge,
  subtitle,
  overLimit,
}: {
  icon: 'ram' | 'cpu';
  title: string;
  valueText: string;
  percent: number;
  limitPercent: number | null;
  badge: string;
  subtitle: string;
  overLimit: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="perf-metric-card" data-over={overLimit || undefined}>
      <div className="perf-metric-head">
        <span className="perf-metric-title">
          <span className="perf-metric-icon" aria-hidden="true">
            {icon === 'ram' ? <MemoryStick size={16} /> : <Cpu size={16} />}
          </span>
          {title}
        </span>
        <span className="perf-metric-badge" data-over={overLimit || undefined}>
          {badge}
        </span>
      </div>
      <div className="perf-metric-value">{valueText}</div>
      <div className="perf-meter" aria-hidden="true">
        <span className="perf-meter-fill" style={{ width: `${clamped}%` }} />
        {limitPercent !== null && (
          <span
            className="perf-meter-marker"
            style={{ left: `${Math.max(4, Math.min(96, limitPercent))}%` }}
          />
        )}
      </div>
      <small className="perf-metric-sub">{subtitle}</small>
    </div>
  );
}

export function ResourcePanel({
  windows,
  lightweight = false,
  onAppearance,
  idleSleepMs,
  onSelectIdleSleepMs,
}: {
  windows?: boolean;
  lightweight?: boolean;
  onAppearance?: (patch: AppearancePatch) => void;
  idleSleepMs: number;
  onSelectIdleSleepMs: (ms: number) => void;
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
        if (active) {
          setUsage(next);
          setError(false);
        }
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

  const lightweightRow = onAppearance ? (
    <label className="perf-control-row">
      <span>
        Lightweight mode
        <small>Use a static background and reduce blur to save GPU work.</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={lightweight}
        onChange={event => onAppearance({ lightweight: event.target.checked })}
      />
    </label>
  ) : null;

  if (!bridge?.performanceProfile) {
    return (
      <div className="perf-stack">
        <div className="perf-controls-card">
          {lightweightRow}
          <SleepTimeout value={idleSleepMs} onSave={onSelectIdleSleepMs} />
        </div>
        <small className="perf-status-note">
          Live memory &amp; CPU profiling is available inside Cuqui Browser.
        </small>
      </div>
    );
  }

  if (!usage) {
    return (
      <div className="perf-stack">
        <div className="perf-controls-card">
          {lightweightRow}
          <SleepTimeout value={idleSleepMs} onSave={onSelectIdleSleepMs} />
        </div>
        <small className="perf-status-note" role="status">
          {error ? 'Usage unavailable. Retrying…' : 'Measuring browser usage…'}
        </small>
      </div>
    );
  }

  async function apply(patch: { cpuLimit?: number; ramLimit?: number }) {
    try {
      const next = await bridge!.resources(patch);
      setUsage(prev => prev && { ...prev, ...next });
    } catch {
      setError(true);
    }
  }

  const cpuValue = usage.processes.some(row => row.cpu === null) ? null : usage.cpu;
  const ramScale = Math.max(4096, usage.ramLimit || 0, usage.ram * 1.15);
  const ramLimit = usage.partial ? 0 : usage.ramLimit;
  const cpuLimit = usage.partial ? 0 : usage.cpuLimit;
  const ramOver = Boolean(ramLimit && usage.ram > ramLimit);
  const cpuOver = Boolean(cpuLimit && cpuValue !== null && cpuValue > cpuLimit);

  return (
    <div className="perf-stack">
      <div className="resource-grid" data-sample={usage.partial ? 'partial' : 'full'}>
        <MetricCard
          icon="ram"
          title="Memory"
          valueText={formatMemory(usage.ram)}
          percent={(usage.ram / ramScale) * 100}
          limitPercent={ramLimit ? (ramLimit / ramScale) * 100 : null}
          badge={
            usage.partial
              ? 'Main process'
              : ramLimit
                ? `Target ${formatMemory(ramLimit)}`
                : 'Unlimited'
          }
          subtitle={`${usage.processes.length} processes · ${usage.tabs.length} open ${usage.tabs.length === 1 ? 'tab' : 'tabs'}`}
          overLimit={ramOver}
        />
        <MetricCard
          icon="cpu"
          title="CPU"
          valueText={cpuValue === null ? 'Measuring…' : `${cpuValue.toFixed(1)}%`}
          percent={cpuValue ?? 0}
          limitPercent={cpuLimit ? cpuLimit : null}
          badge={
            usage.partial
              ? 'Main process'
              : cpuLimit
                ? `Limit ${cpuLimit}%`
                : 'Unlimited'
          }
          subtitle="Share of total system CPU"
          overLimit={cpuOver}
        />
      </div>

      <section className="perf-controls-card" aria-label="Power and resource limits">
        {lightweightRow}
        <label className="perf-control-row">
          <span>
            RAM target
            <small>Sleep idle background tabs when memory exceeds this target.</small>
          </span>
          <select
            value={usage.ramLimit}
            onChange={e => void apply({ ramLimit: Number(e.target.value) })}
          >
            <option value={0}>Unlimited</option>
            {[512, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 16384].map(n => (
              <option key={n} value={n}>
                {n >= 1024 ? `${n / 1024} GB` : `${n} MB`}
              </option>
            ))}
          </select>
        </label>
        {windows && (
          <label className="perf-control-row">
            <span>
              CPU limit
              <small>Cap maximum CPU share used by Cuqui.</small>
            </span>
            <select
              value={usage.cpuLimit}
              onChange={e => void apply({ cpuLimit: Number(e.target.value) })}
            >
              <option value={0}>Unlimited</option>
              {[10, 20, 25, 30, 40, 50, 60, 75, 90].map(n => (
                <option key={n} value={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
        )}
        <SleepTimeout value={idleSleepMs} onSave={onSelectIdleSleepMs} />
      </section>

      {usage.partial && (
        <small className="perf-status-note" role="status">
          Collecting child-process metrics…
        </small>
      )}
      {(error || usage.cpuStatus) && (
        <small className="perf-status-note" role="status">
          {usage.cpuStatus || 'Usage unavailable; showing the last reading.'}
        </small>
      )}

      <PerformanceTables profile={usage} />
    </div>
  );
}
