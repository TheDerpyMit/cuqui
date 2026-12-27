import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  Code2,
  Blocks,
  FileCode2,
  Sparkles,
  RefreshCw,
  ShieldAlert,
  Globe,
  AlignLeft,
  Hash,
  Gauge,
  BarChart3,
  List,
  Minus,
  Type,
  Wand2,
} from 'lucide-react';
import {
  apiExample,
  htmlExample,
  frameDocument,
  example,
  lookup,
  parseWidget,
  prompt,
  readJSON,
  type Spec,
} from './widgetKit';
import type { Data } from './model';
import './widgetStudio.css';

type BlockType = Spec['blocks'][number]['type'];
type StudioMode = 'visual' | 'json' | 'html';
type PreviewSize = 'sm' | 'md' | 'lg';

const HABIT_TEMPLATE = JSON.stringify(
  {
    version: 1,
    title: 'Daily Focus',
    accent: '#7ee0a8',
    blocks: [
      { type: 'metric', text: '{{time}}' },
      { type: 'text', text: '{{date}}' },
      { type: 'divider' },
      { type: 'counter', text: 'Deep work blocks' },
      { type: 'counter', text: 'Water glasses' },
    ],
  },
  null,
  2,
);

const GITHUB_TEMPLATE = JSON.stringify(
  {
    version: 1,
    title: 'Cuqui Repository',
    accent: '#9cc5ff',
    api: {
      url: 'https://api.github.com/repos/TheDerpyMit/cuqui',
      minutes: 30,
    },
    blocks: [
      { type: 'metric', text: '{{data.stargazers_count}} ★' },
      { type: 'text', text: '{{data.full_name}}' },
      { type: 'divider' },
      { type: 'text', text: 'Forks: {{data.forks_count}} · Open issues: {{data.open_issues_count}}' },
    ],
  },
  null,
  2,
);

const POMODORO_HTML = `<style>
  body { margin: 0; font: 13px system-ui, sans-serif; color: #f4f6fc; display: grid; place-items: center; min-height: 100vh; }
  .pomo { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; padding: 6px; }
  .time { font: 700 32px/1 ui-monospace, monospace; letter-spacing: -1px; color: #ffbe8a; }
  .row { display: flex; gap: 8px; }
  button { padding: 6px 13px; border-radius: 999px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.10); color: inherit; font: 600 12px system-ui; cursor: pointer; }
  button:hover { background: rgba(255,255,255,.18); }
</style>
<div class="pomo">
  <div class="time" id="t">25:00</div>
  <div class="row">
    <button id="toggle">Start</button>
    <button id="reset">Reset</button>
  </div>
</div>
<script>
  let left = 25 * 60, timer = null;
  const t = document.getElementById('t'), btn = document.getElementById('toggle');
  const draw = () => {
    const m = String(Math.floor(left / 60)).padStart(2, '0');
    const s = String(left % 60).padStart(2, '0');
    t.textContent = m + ':' + s;
  };
  btn.onclick = () => {
    if (timer) { clearInterval(timer); timer = null; btn.textContent = 'Start'; return; }
    btn.textContent = 'Pause';
    timer = setInterval(() => { if (left > 0) { left--; draw(); } else { clearInterval(timer); timer = null; btn.textContent = 'Done'; } }, 1000);
  };
  document.getElementById('reset').onclick = () => { clearInterval(timer); timer = null; left = 25 * 60; btn.textContent = 'Start'; draw(); };
</script>`;

const WIDGET_TEMPLATES: Array<{
  id: string;
  label: string;
  badge: string;
  mode: StudioMode;
  code: string;
}> = [
  { id: 'today', label: 'Today & Tasks', badge: 'Visual', mode: 'visual', code: example },
  { id: 'habits', label: 'Daily Focus', badge: 'Visual', mode: 'visual', code: HABIT_TEMPLATE },
  { id: 'weather', label: 'Local Weather', badge: 'API', mode: 'visual', code: apiExample },
  { id: 'github', label: 'GitHub Repo', badge: 'API', mode: 'visual', code: GITHUB_TEMPLATE },
  { id: 'pomodoro', label: 'Pomodoro', badge: 'HTML', mode: 'html', code: POMODORO_HTML },
];

const BLOCK_CATALOG: Array<{
  type: BlockType;
  label: string;
  icon: typeof Type;
  defaultBlock: Spec['blocks'][number];
}> = [
  { type: 'metric', label: 'Metric', icon: Type, defaultBlock: { type: 'metric', text: '{{time}}' } },
  { type: 'text', label: 'Text', icon: AlignLeft, defaultBlock: { type: 'text', text: '{{date}}' } },
  { type: 'counter', label: 'Counter', icon: Hash, defaultBlock: { type: 'counter', text: 'Completed' } },
  { type: 'progress', label: 'Progress', icon: Gauge, defaultBlock: { type: 'progress', text: 'Goal', value: '65', max: 100 } },
  { type: 'bars', label: 'Bars', icon: BarChart3, defaultBlock: { type: 'bars', text: 'Trend', value: '{{data.hourly.temperature_2m}}' } },
  { type: 'list', label: 'List', icon: List, defaultBlock: { type: 'list', text: 'Items', value: '{{data.topics}}' } },
  { type: 'divider', label: 'Divider', icon: Minus, defaultBlock: { type: 'divider' } },
];

function decode(code: string) {
  try {
    return { spec: parseWidget(code) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Invalid widget' };
  }
}

function primitive(v: unknown) {
  return ['string', 'number', 'boolean'].includes(typeof v) ? String(v).slice(0, 300) : '—';
}

function Render({
  spec,
  allowed,
  counts,
  save,
}: {
  spec: Spec;
  allowed: boolean;
  counts: number[];
  save: (v: number[]) => void;
}) {
  const [now, tick] = useState(() => new Date());
  const [response, setResponse] = useState<unknown>();
  const [status, setStatus] = useState('');
  const [nonce, reload] = useState(0);
  const url = allowed ? spec.api?.url : undefined;
  const minutes = spec.api?.minutes ?? 30;

  useEffect(() => {
    const timer = window.setInterval(() => tick(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!url) return;
    let live = true,
      due = 0,
      busy = false,
      timer: number;
    const controller = new AbortController();
    async function refresh() {
      if (!live || !url || document.hidden || busy || Date.now() < due) return;
      busy = true;
      setStatus('Refreshing…');
      const request = new AbortController();
      const stop = () => request.abort();
      controller.signal.addEventListener('abort', stop);
      const timeout = window.setTimeout(stop, 8000);
      try {
        const value = await readJSON(url, request.signal);
        if (live) {
          setResponse(value);
          setStatus('');
        }
      } catch {
        if (live) setStatus('Couldn’t refresh data');
      } finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener('abort', stop);
        busy = false;
        due = Date.now() + minutes * 60000;
        if (live) timer = window.setTimeout(refresh, minutes * 60000);
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      live = false;
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [url, minutes, nonce]);

  return (
    <div className="kit-widget">
      <div className="kit-widget-head">
        <strong>{spec.title}</strong>
        {url && (
          <button
            type="button"
            className="kit-refresh-btn"
            disabled={status === 'Refreshing…'}
            title={status || 'Refresh data'}
            onClick={() => reload((n) => n + 1)}
          >
            <RefreshCw size={12} />
            {status ? <span>{status}</span> : null}
          </button>
        )}
      </div>
      {spec.api && !allowed && <small className="kit-api-muted">API paused · Approve in Customize</small>}
      {spec.blocks.map((block, i) => {
        const label = block.text?.replace(/\{\{([\w.-]+)\}\}/g, (_, path) =>
          primitive(lookup(path, response, now)),
        );
        const raw = block.value ?? '';
        const match = /^\{\{([\w.-]+)\}\}$/.exec(raw);
        const value = match ? lookup(match[1], response, now) : raw;
        const color = spec.accent ?? 'var(--accent-primary)';
        const adjust = (delta: number) => {
          const next = Array.from({ length: spec.blocks.length }, (_, j) => counts[j] ?? 0);
          next[i] += delta;
          save(next);
        };
        switch (block.type) {
          case 'divider':
            return <hr key={i} />;
          case 'metric':
            return (
              <b key={i} className="kit-metric" style={{ color }}>
                {label}
              </b>
            );
          case 'counter':
            return (
              <div key={i} className="kit-counter">
                <span>{label}</span>
                <div className="kit-counter-controls">
                  <button type="button" aria-label="Decrease" onClick={() => adjust(-1)}>
                    −
                  </button>
                  <output>{counts[i] ?? 0}</output>
                  <button type="button" aria-label="Increase" onClick={() => adjust(1)}>
                    +
                  </button>
                </div>
              </div>
            );
          case 'progress': {
            const num = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
            const max = block.max ?? 100;
            const pct = Number.isFinite(num) ? Math.max(0, Math.min(100, (num / max) * 100)) : 0;
            return (
              <div key={i} className="kit-progress-block">
                <div className="kit-progress-head">
                  <span>{label}</span>
                  <span>{Number.isFinite(num) ? `${Math.round(num)}` : '—'}</span>
                </div>
                <div className="kit-progress-track">
                  <div className="kit-progress-fill" style={{ width: `${pct}%`, background: color }} />
                </div>
              </div>
            );
          }
          case 'list':
            return (
              <div key={i} className="kit-list-block">
                {label && <small>{label}</small>}
                {Array.isArray(value) ? (
                  <ul>
                    {value.slice(0, 10).map((x, j) => (
                      <li key={j}>{primitive(x)}</li>
                    ))}
                  </ul>
                ) : (
                  <small className="kit-empty-dash">—</small>
                )}
              </div>
            );
          case 'bars': {
            const values = Array.isArray(value) ? value.slice(0, 24).filter(Number.isFinite) : [];
            const max = Math.max(1, ...values);
            return (
              <div key={i} className="kit-bars-block">
                {label && <small>{label}</small>}
                <div className="kit-bars">
                  {values.length ? (
                    values.map((x, j) => (
                      <i
                        key={j}
                        title={String(x)}
                        style={{ height: `${Math.max(8, (x / max) * 100)}%`, background: color }}
                      />
                    ))
                  ) : (
                    <small className="kit-empty-dash">—</small>
                  )}
                </div>
              </div>
            );
          }
          default:
            return (
              <div key={i} className="kit-text-line">
                {label}
              </div>
            );
        }
      })}
    </div>
  );
}

function Frame({ code }: { code: string }) {
  return (
    <iframe
      title="Custom HTML widget"
      className="kit-frame"
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      allow="camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'"
      srcDoc={frameDocument(code)}
    />
  );
}

export function CustomWidget({ data, patch }: { data: Data; patch: (d: Data) => void }) {
  if (data.text?.trimStart().startsWith('<'))
    return data.apiAllowed === true ? (
      <Frame code={data.text} />
    ) : (
      <small>HTML disabled · Review in Customize</small>
    );
  const { spec } = decode(data.text ?? '');
  return spec ? (
    <Render
      key={data.text}
      spec={spec}
      allowed={data.apiAllowed === true}
      counts={data.counts ?? []}
      save={(counts) => patch({ counts })}
    />
  ) : (
    <small>Open Customize to repair this widget.</small>
  );
}

export function WidgetStudio({
  initial,
  close,
  save,
}: {
  initial?: Data;
  close: () => void;
  save: (data: Data) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const codeGutter = useRef<HTMLPreElement>(null);
  const startCode = initial?.text ?? example;
  const startHtml = startCode.trimStart().startsWith('<');

  const [code, setCode] = useState(startCode);
  const [mode, setMode] = useState<StudioMode>(startHtml ? 'html' : 'visual');
  const [visualSpec, setVisualSpec] = useState<Spec | null>(() =>
    startHtml ? null : decode(startCode).spec ?? null,
  );
  const [previewSize, setPreviewSize] = useState<PreviewSize>('md');
  const [approved, approve] = useState(false);
  const [copied, copyStatus] = useState('');
  const [counts, setCounts] = useState<number[]>([]);

  const html = code.trimStart().startsWith('<');
  const { spec, error } = html ? { spec: undefined, error: undefined } : decode(code);
  const activeVisual = spec ?? visualSpec;

  const edit = (nextCode: string, nextMode?: StudioMode) => {
    setCode(nextCode);
    approve(false);
    setCounts([]);
    const nextIsHtml = nextCode.trimStart().startsWith('<');
    if (!nextIsHtml) {
      const parsed = decode(nextCode).spec;
      if (parsed) setVisualSpec(parsed);
    }
    if (nextMode) setMode(nextMode);
  };

  const commitSpec = (next: Spec) => {
    setVisualSpec(next);
    setCode(JSON.stringify(next, null, 2));
    if (next.api?.url !== activeVisual?.api?.url) approve(false);
  };

  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      copyStatus('AI prompt copied');
      setTimeout(() => copyStatus(''), 2500);
    } catch {
      copyStatus('Select and copy the prompt below.');
    }
  }

  function formatJson() {
    if (html) return;
    try {
      setCode(JSON.stringify(JSON.parse(code), null, 2));
    } catch {
      // Keep invalid draft intact so user can see error.
    }
  }

  const updateBlock = (index: number, patch: Partial<Spec['blocks'][number]>) => {
    if (!activeVisual) return;
    const nextBlocks = activeVisual.blocks.map((b, i) => {
      if (i !== index) return b;
      const merged = { ...b, ...patch };
      if (merged.text === '') delete merged.text;
      if (merged.value === '' && !['progress', 'bars', 'list'].includes(merged.type)) {
        delete merged.value;
      }
      if (merged.max === undefined || Number.isNaN(merged.max)) delete merged.max;
      return merged;
    });
    commitSpec({ ...activeVisual, blocks: nextBlocks });
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    if (!activeVisual) return;
    const target = index + dir;
    if (target < 0 || target >= activeVisual.blocks.length) return;
    const nextBlocks = [...activeVisual.blocks];
    [nextBlocks[index], nextBlocks[target]] = [nextBlocks[target], nextBlocks[index]];
    commitSpec({ ...activeVisual, blocks: nextBlocks });
  };

  const removeBlock = (index: number) => {
    if (!activeVisual || activeVisual.blocks.length <= 1) return;
    commitSpec({ ...activeVisual, blocks: activeVisual.blocks.filter((_, i) => i !== index) });
  };

  const addBlock = (type: BlockType) => {
    if (!activeVisual || activeVisual.blocks.length >= 16) return;
    const def = BLOCK_CATALOG.find((c) => c.type === type)?.defaultBlock ?? { type: 'text', text: 'New line' };
    commitSpec({ ...activeVisual, blocks: [...activeVisual.blocks, { ...def }] });
  };

  const apiChips = activeVisual?.api?.url.includes('open-meteo.com')
    ? ['{{data.current.temperature_2m}}', '{{data.current.relative_humidity_2m}}']
    : activeVisual?.api?.url.includes('api.github.com')
      ? ['{{data.stargazers_count}}', '{{data.forks_count}}', '{{data.full_name}}']
      : [];

  return createPortal(
    <dialog
      ref={dialog}
      className="kit-dialog"
      aria-label="Custom widget studio"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="kit-header">
        <div className="kit-title-group">
          <h2>{initial ? 'Edit Custom Widget' : 'Widget Studio'}</h2>
          <span className="kit-subtitle">
            Build blocks visually, edit Widget Kit JSON, or write sandboxed HTML.
          </span>
        </div>

        <div className="kit-header-right">
          <div className="kit-mode-tabs" role="tablist" aria-label="Editor mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'visual'}
              aria-pressed={mode === 'visual'}
              onClick={() => {
                if (html) edit(example, 'visual');
                else setMode('visual');
              }}
            >
              <Blocks size={13} /> Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'json'}
              aria-pressed={mode === 'json'}
              onClick={() => {
                if (html) edit(example, 'json');
                else setMode('json');
              }}
            >
              <Code2 size={13} /> JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'html'}
              aria-pressed={mode === 'html'}
              onClick={() => {
                if (!html) edit(htmlExample, 'html');
                else setMode('html');
              }}
            >
              <FileCode2 size={13} /> HTML + JS
            </button>
          </div>
          <button type="button" className="kit-close-btn" onClick={close} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      </header>

      <div className="kit-template-strip" aria-label="Starter templates">
        <span className="kit-strip-label">Templates</span>
        <div className="kit-templates">
          {WIDGET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="kit-template-chip"
              onClick={() => edit(tpl.code, tpl.mode)}
            >
              <span>{tpl.label}</span>
              <em>{tpl.badge}</em>
            </button>
          ))}
        </div>
        <button type="button" className="kit-prompt-btn" onClick={copyPrompt}>
          {copied === 'AI prompt copied' ? <Check size={13} /> : <Copy size={13} />}
          {copied === 'AI prompt copied' ? 'Prompt copied' : 'Copy AI Prompt'}
        </button>
      </div>

      {copied.startsWith('Select') && (
        <textarea
          className="kit-prompt-fallback"
          readOnly
          aria-label="Framework prompt"
          value={prompt}
          onFocus={(e) => e.target.select()}
        />
      )}

      <div className="kit-workspace">
        <section className="kit-editor-pane" aria-label="Widget configuration">
          {mode === 'visual' && activeVisual ? (
            <div className="kit-visual-scroll">
              <div className="kit-card-group">
                <div className="kit-field-grid">
                  <label className="kit-field">
                    <span>Widget title</span>
                    <input
                      className="kit-input"
                      maxLength={60}
                      value={activeVisual.title}
                      onChange={(e) => commitSpec({ ...activeVisual, title: e.target.value })}
                    />
                  </label>
                  <div className="kit-field kit-accent-field">
                    <span>Accent</span>
                    <div className="kit-accent-row">
                      <label className="kit-swatch" title="Pick widget accent color">
                        <span style={{ background: activeVisual.accent ?? 'var(--accent-primary)' }} />
                        <input
                          type="color"
                          aria-label="Widget accent color"
                          value={activeVisual.accent ?? '#ecab75'}
                          onChange={(e) => commitSpec({ ...activeVisual, accent: e.target.value })}
                        />
                      </label>
                      {activeVisual.accent && (
                        <button
                          type="button"
                          className="kit-mini-btn"
                          onClick={() => {
                            const next = { ...activeVisual };
                            delete next.accent;
                            commitSpec(next);
                          }}
                        >
                          Theme
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="kit-card-group">
                <div className="kit-group-head">
                  <strong>Blocks ({activeVisual.blocks.length}/16)</strong>
                  <div className="kit-binding-chips">
                    {['{{time}}', '{{date}}', ...apiChips].map((chip) => (
                      <span key={chip} className="kit-token-tag" title="Usable inside text fields">
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="kit-block-list">
                  {activeVisual.blocks.map((block, i) => (
                    <div className="kit-block-card" key={i}>
                      <div className="kit-block-top">
                        <span className="kit-block-type">{block.type}</span>
                        <div className="kit-block-actions">
                          <button
                            type="button"
                            disabled={i === 0}
                            aria-label="Move up"
                            onClick={() => moveBlock(i, -1)}
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={i === activeVisual.blocks.length - 1}
                            aria-label="Move down"
                            onClick={() => moveBlock(i, 1)}
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={activeVisual.blocks.length <= 1}
                            aria-label="Remove block"
                            className="kit-block-del"
                            onClick={() => removeBlock(i)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {block.type !== 'divider' && (
                        <div className="kit-block-inputs">
                          <input
                            className="kit-input"
                            aria-label={`${block.type} text`}
                            maxLength={300}
                            placeholder={
                              block.type === 'metric'
                                ? 'e.g. {{time}} or 42'
                                : block.type === 'counter'
                                  ? 'Counter label'
                                  : 'Label or {{time}} / {{date}}'
                            }
                            value={block.text ?? ''}
                            onChange={(e) => updateBlock(i, { text: e.target.value })}
                          />
                          {(block.type === 'progress' ||
                            block.type === 'bars' ||
                            block.type === 'list') && (
                            <div className="kit-block-subrow">
                              <input
                                className="kit-input"
                                aria-label="Block value or data binding"
                                maxLength={300}
                                placeholder={
                                  block.type === 'progress'
                                    ? 'Value (e.g. 65 or {{data...}})'
                                    : 'Binding (e.g. {{data.items}})'
                                }
                                value={block.value ?? ''}
                                onChange={(e) => updateBlock(i, { value: e.target.value })}
                              />
                              {block.type === 'progress' && (
                                <input
                                  className="kit-input kit-max-input"
                                  type="number"
                                  min={1}
                                  aria-label="Max value"
                                  placeholder="Max"
                                  value={block.max ?? 100}
                                  onChange={(e) =>
                                    updateBlock(i, {
                                      max: Math.max(1, Number(e.target.value) || 100),
                                    })
                                  }
                                />
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="kit-add-bar">
                  {BLOCK_CATALOG.map(({ type, label, icon: Icon }) => (
                    <button
                      key={type}
                      type="button"
                      disabled={activeVisual.blocks.length >= 16}
                      onClick={() => addBlock(type)}
                    >
                      <Plus size={12} /> <Icon size={12} /> {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="kit-card-group">
                <div className="kit-group-head">
                  <strong>
                    <Globe size={13} /> Live data source (optional)
                  </strong>
                  <div className="kit-api-presets">
                    <button
                      type="button"
                      aria-pressed={!activeVisual.api}
                      onClick={() => {
                        const next = { ...activeVisual };
                        delete next.api;
                        commitSpec(next);
                      }}
                    >
                      Offline
                    </button>
                    <button
                      type="button"
                      aria-pressed={!!activeVisual.api?.url.includes('open-meteo.com')}
                      onClick={() =>
                        commitSpec({
                          ...activeVisual,
                          api: {
                            url: 'https://api.open-meteo.com/v1/forecast?latitude=28.6&longitude=77.2&current=temperature_2m,relative_humidity_2m',
                            minutes: 30,
                          },
                        })
                      }
                    >
                      Open-Meteo
                    </button>
                    <button
                      type="button"
                      aria-pressed={!!activeVisual.api?.url.includes('api.github.com')}
                      onClick={() =>
                        commitSpec({
                          ...activeVisual,
                          api: {
                            url: 'https://api.github.com/repos/TheDerpyMit/cuqui',
                            minutes: 30,
                          },
                        })
                      }
                    >
                      GitHub
                    </button>
                  </div>
                </div>
                {activeVisual.api && (
                  <div className="kit-api-fields">
                    <input
                      className="kit-input"
                      aria-label="HTTPS API URL"
                      maxLength={512}
                      value={activeVisual.api.url}
                      onChange={(e) =>
                        commitSpec({
                          ...activeVisual,
                          api: { ...activeVisual.api!, url: e.target.value },
                        })
                      }
                    />
                    <label className="kit-interval-input">
                      <span>Every</span>
                      <input
                        className="kit-input"
                        type="number"
                        min={5}
                        max={1440}
                        value={activeVisual.api.minutes}
                        onChange={(e) =>
                          commitSpec({
                            ...activeVisual,
                            api: {
                              ...activeVisual.api!,
                              minutes: Math.max(5, Math.min(1440, Math.round(Number(e.target.value) || 30))),
                            },
                          })
                        }
                      />
                      <span>min</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="kit-code-pane">
              <div className="kit-code-toolbar">
                <span>
                  {mode === 'html'
                    ? 'Sandboxed HTML + CSS + JS'
                    : 'Widget Kit v1 JSON'}
                </span>
                <div className="kit-code-toolbar-right">
                  {mode === 'json' && (
                    <button type="button" className="kit-mini-btn" onClick={formatJson}>
                      <Wand2 size={12} /> Format
                    </button>
                  )}
                  <span className="kit-char-meter">{code.length.toLocaleString()} / 12,000</span>
                </div>
              </div>
              <div className="kit-code-box">
                <pre aria-hidden="true" ref={codeGutter}>
                  {code
                    .split('\n')
                    .map((_, i) => i + 1)
                    .join('\n')}
                </pre>
                <textarea
                  maxLength={12000}
                  spellCheck={false}
                  wrap="off"
                  value={code}
                  aria-label="Widget code"
                  onScroll={(e) => {
                    if (codeGutter.current) codeGutter.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  onChange={(e) => edit(e.target.value)}
                />
              </div>
              {error && (
                <div className="kit-error-pill" role="alert">
                  {error}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="kit-preview-pane" aria-label="Live widget preview">
          <div className="kit-preview-bar">
            <strong>New tab preview</strong>
            <div className="kit-size-toggle" role="group" aria-label="Preview card size">
              {(['sm', 'md', 'lg'] as PreviewSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={previewSize === sz}
                  onClick={() => setPreviewSize(sz)}
                >
                  {sz === 'sm' ? 'Small' : sz === 'md' ? 'Medium' : 'Wide'}
                </button>
              ))}
            </div>
          </div>

          <div className="kit-preview-stage">
            <div className="kit-preview-card" data-size={previewSize}>
              {html ? (
                approved ? (
                  <Frame code={code} />
                ) : (
                  <div className="kit-preview-locked">
                    <ShieldAlert size={22} />
                    <strong>Sandboxed HTML preview paused</strong>
                    <small>Review the code and check the trust box below to run scripts.</small>
                  </div>
                )
              ) : spec ? (
                <Render
                  key={code}
                  spec={spec}
                  allowed={approved}
                  counts={counts}
                  save={setCounts}
                />
              ) : (
                <div className="kit-preview-locked">
                  <ShieldAlert size={22} />
                  <strong>Fix JSON to preview</strong>
                  <small>{error}</small>
                </div>
              )}
            </div>
          </div>

          {html && (
            <label className="kit-consent-box">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => approve(e.target.checked)}
              />
              <span>
                <strong>Trust &amp; run HTML scripts</strong>
                <small>
                  Allow sandboxed scripts and external HTTPS requests in preview and on new tabs.
                  Never paste passwords or tokens.
                </small>
              </span>
            </label>
          )}

          {!html && spec?.api && (
            <label className="kit-consent-box">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => approve(e.target.checked)}
              />
              <span>
                <strong>Allow live HTTPS fetch</strong>
                <small>
                  Refresh every {spec.api.minutes} min from <code>{spec.api.url}</code>.
                </small>
              </span>
            </label>
          )}

          {!html && !spec?.api && (
            <p className="kit-safe-note" role="note">
              Offline declarative widget · No scripts or network access required.
            </p>
          )}
        </section>
      </div>

      <footer className="kit-footer">
        <span className="kit-footer-status">
          {html
            ? 'HTML + JS · Sandboxed iframe'
            : spec
              ? `Valid Widget Kit v1 · ${spec.blocks.length} block${spec.blocks.length === 1 ? '' : 's'}`
              : 'Fix validation errors to save'}
        </span>
        <div className="kit-footer-actions">
          <button type="button" className="kit-btn-secondary" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="kit-btn-primary"
            disabled={!spec && !html}
            onClick={() =>
              save({
                text: code,
                apiAllowed: (html || !!spec?.api) && approved,
                counts: initial?.text === code ? initial.counts : [],
              })
            }
          >
            <Sparkles size={14} /> {initial ? 'Save changes' : 'Add to new tab'}
          </button>
        </div>
      </footer>
    </dialog>,
    document.body,
  );
}
