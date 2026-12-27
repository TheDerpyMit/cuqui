import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Globe,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AI_PROVIDER_META,
  DEFAULT_QUICK_SEARCH_CONFIG,
  isValidCustomAiUrl,
  normalizeQuickSearchConfig,
  QUICK_SEARCH_SOURCE_META,
  type QuickSearchAiProvider,
  type QuickSearchAiTrigger,
  type QuickSearchAnimation,
  type QuickSearchConfig,
  type QuickSearchDensity,
  type QuickSearchEmptyFocus,
  type QuickSearchGlassMaterial,
  type QuickSearchOpenTarget,
  type QuickSearchPosition,
  type QuickSearchSourceId,
  type QuickSearchWidth,
} from '../data/quickSearch';
import './QuickSearchSettings.css';

interface QuickSearchSettingsProps {
  value?: string;
  onChange?: (json: string) => void;
  geckoMode?: boolean;
}

const SOURCE_ICONS: Record<QuickSearchSourceId, typeof Globe> = {
  websites: Globe,
  ai: Sparkles,
  recent: Clock,
  suggestions: Search,
  tabs: Layers,
  actions: SlidersHorizontal,
};

const PRIORITY_PRESETS: { label: string; order: QuickSearchSourceId[]; empty: QuickSearchEmptyFocus }[] = [
  {
    label: 'Websites first',
    order: ['websites', 'recent', 'suggestions', 'ai', 'tabs', 'actions'],
    empty: 'websites',
  },
  {
    label: 'Ask AI first',
    order: ['ai', 'websites', 'recent', 'suggestions', 'tabs', 'actions'],
    empty: 'recent',
  },
  {
    label: 'Recent first',
    order: ['recent', 'suggestions', 'websites', 'ai', 'tabs', 'actions'],
    empty: 'recent',
  },
  {
    label: 'Tabs first',
    order: ['tabs', 'websites', 'recent', 'ai', 'suggestions', 'actions'],
    empty: 'tabs',
  },
];

export function QuickSearchSettings({ value = '{}', onChange, geckoMode = false }: QuickSearchSettingsProps) {
  const config = useMemo(() => normalizeQuickSearchConfig(value), [value]);
  const [customUrlDraft, setCustomUrlDraft] = useState(config.aiCustomUrl);
  const [clearedStatus, setClearedStatus] = useState<string | null>(null);
  const [glassStatus, setGlassStatus] = useState<'idle' | 'preloading' | 'ready' | 'unsupported' | 'disabled'>(() => {
    if (!config.liquidGlass) return 'disabled';
    const current = window.cuquiGecko?.getQuickSearchGlassStatus?.();
    if (current === 'ready' || current === 'preloading' || current === 'unsupported' || current === 'disabled') {
      return current;
    }
    return 'idle';
  });

  const triggerGlassPreload = async () => {
    if (!window.cuquiGecko?.preloadQuickSearchGlass) return;
    setGlassStatus('preloading');
    try {
      const res = await window.cuquiGecko.preloadQuickSearchGlass();
      const s = res?.status;
      if (s === 'ready' || s === 'unsupported' || s === 'disabled') {
        setGlassStatus(s);
      } else {
        setGlassStatus('ready');
      }
    } catch {
      setGlassStatus('unsupported');
    }
  };

  useEffect(() => {
    if (!geckoMode) return;
    if (!config.liquidGlass) {
      setGlassStatus('disabled');
      return;
    }
    const current = window.cuquiGecko?.getQuickSearchGlassStatus?.();
    if (current === 'ready' || current === 'preloading' || current === 'unsupported' || current === 'idle') {
      setGlassStatus(current);
    }
  }, [geckoMode, config.liquidGlass]);

  const commit = (patch: Partial<QuickSearchConfig>) => {
    const next = normalizeQuickSearchConfig({ ...config, ...patch });
    onChange?.(JSON.stringify(next));
  };

  const moveSource = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.sourceOrder.length) return;
    const next = [...config.sourceOrder];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    commit({ sourceOrder: next });
  };

  const toggleSource = (id: QuickSearchSourceId, enabled: boolean) => {
    commit({ enabledSources: { ...config.enabledSources, [id]: enabled } });
  };

  const firstEnabled = config.sourceOrder.find(id => config.enabledSources[id]) ?? 'websites';
  const aiLabel = config.aiProvider === 'custom'
    ? 'Custom AI'
    : AI_PROVIDER_META[config.aiProvider].label;

  const customUrlValid = isValidCustomAiUrl(customUrlDraft);

  const handleClearRecent = async () => {
    const ok = await window.cuquiGecko?.clearRecentSearches?.();
    setClearedStatus(ok ? 'Synced recent searches cleared.' : 'Cleared local recent searches.');
    window.setTimeout(() => setClearedStatus(null), 2600);
  };

  const previewRows = config.sourceOrder
    .filter(id => config.enabledSources[id])
    .slice(0, 3)
    .map(id => {
      if (id === 'ai') return { id, label: `Ask ${aiLabel}: “explain liquid glass refraction”`, badge: `AI · ${aiLabel}` };
      if (id === 'recent') return { id, label: 'rust-glass shader calibration', badge: 'Recent' };
      if (id === 'websites') return { id, label: 'github.com/MasterKPG/rust-glass', badge: 'Website' };
      if (id === 'suggestions') return { id, label: 'liquid glass css vs webgl2', badge: 'Suggest' };
      if (id === 'tabs') return { id, label: 'Cuqui Browser — Settings', badge: 'Tab' };
      return { id, label: 'Quick search settings', badge: 'Action' };
    });

  return (
    <div className="qs-settings">
      <div className="qs-hero-card">
        <div
          className="qs-preview-stage"
          data-glass={config.liquidGlass ? config.glassMaterial : 'off'}
          data-width={config.width}
          data-density={config.density}
        >
          <div className="qs-preview-dialog">
            <div className="qs-preview-input">
              <Search size={14} aria-hidden="true" />
              <span>
                {firstEnabled === 'ai'
                  ? `Ask ${aiLabel}, search websites…`
                  : firstEnabled === 'recent'
                    ? 'Search recent searches, websites…'
                    : 'Search websites, Ask AI, tabs…'}
              </span>
              {config.loadingAnimations && <span className="qs-preview-beam" aria-hidden="true" />}
            </div>
            {config.showFilterChips && (
              <div className="qs-preview-chips" aria-hidden="true">
                <span className="active">All</span>
                <span>Ask AI</span>
                <span>Websites</span>
                <span>Recent</span>
                <span>Tabs</span>
              </div>
            )}
            <div className="qs-preview-rows" aria-hidden="true">
              {previewRows.map((row, idx) => (
                <div key={row.id} className={idx === 0 ? 'qs-preview-row active' : 'qs-preview-row'}>
                  <span className="qs-preview-dot" data-kind={row.id} />
                  <span className="qs-preview-text">{row.label}</span>
                  {config.showCategoryBadges && <small>{row.badge}</small>}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="qs-hero-bar">
          <div>
            <strong>Spotlight Quick Search</strong>
            <small>
              Press <kbd>Ctrl</kbd> + <kbd>K</kbd> anytime · Searching{' '}
              <strong>{QUICK_SEARCH_SOURCE_META[firstEnabled].label}</strong> first ·{' '}
              {config.liquidGlass ? `Liquid Glass (${config.glassMaterial})` : 'Classic solid panel'}
            </small>
          </div>
          {geckoMode && (
            <button
              type="button"
              className="qs-try-btn"
              onClick={() => window.cuquiGecko?.openQuickSearch?.()}
            >
              <Search size={14} aria-hidden="true" />
              Open Quick Search
            </button>
          )}
        </div>
      </div>

      <h2>Search priority</h2>
      <div className="qs-card">
        <div className="qs-presets-row">
          <span className="qs-presets-label">Quick presets</span>
          <div className="qs-chip-group">
            {PRIORITY_PRESETS.map(preset => {
              const active = preset.order[0] === config.sourceOrder[0];
              return (
                <button
                  key={preset.label}
                  type="button"
                  className="qs-pill-btn"
                  aria-pressed={active}
                  onClick={() => commit({ sourceOrder: preset.order, emptyFocus: preset.empty })}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="qs-priority-list" aria-label="Result source priority">
          {config.sourceOrder.map((id, idx) => {
            const meta = QUICK_SEARCH_SOURCE_META[id];
            const Icon = SOURCE_ICONS[id];
            const enabled = config.enabledSources[id];
            const isFirst = id === firstEnabled;
            return (
              <li key={id} className={enabled ? 'qs-source-row' : 'qs-source-row disabled'}>
                <span className={isFirst ? 'qs-rank first' : 'qs-rank'}>
                  {isFirst ? '#1 First' : `#${idx + 1}`}
                </span>
                <span className="qs-source-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={1.8} />
                </span>
                <div className="qs-source-copy">
                  <strong>{meta.label}</strong>
                  <small>{meta.description}</small>
                </div>
                <div className="qs-source-controls">
                  <button
                    type="button"
                    className="qs-order-btn"
                    disabled={idx === 0}
                    aria-label={`Move ${meta.label} up`}
                    onClick={() => moveSource(idx, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="qs-order-btn"
                    disabled={idx === config.sourceOrder.length - 1}
                    aria-label={`Move ${meta.label} down`}
                    onClick={() => moveSource(idx, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={`Enable ${meta.label}`}
                    checked={enabled}
                    onChange={e => toggleSource(id, e.target.checked)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <label>
        <span>
          When search bar is empty, show first
          <small>Choose what appears immediately when you open Quick Search before typing.</small>
        </span>
        <select
          value={config.emptyFocus}
          onChange={e => commit({ emptyFocus: e.target.value as QuickSearchEmptyFocus })}
        >
          <option value="recent">Recent searches</option>
          <option value="tabs">Open tabs</option>
          <option value="websites">Recent websites</option>
          <option value="actions">Quick actions</option>
        </select>
      </label>

      <label>
        <span>
          Maximum results
          <small>How many results can appear in the Quick Search list at once.</small>
        </span>
        <span className="window-transparency-control">
          <input
            type="range"
            min={5}
            max={16}
            value={config.maxResults}
            aria-label="Maximum results"
            onChange={e => commit({ maxResults: e.target.valueAsNumber })}
          />
          <span aria-hidden="true">{config.maxResults}</span>
        </span>
      </label>

      <h2>Ask AI</h2>
      <div className="qs-card">
        <div className="qs-card-head">
          <strong>AI assistant</strong>
          <small>Used whenever you pick Ask AI in Quick Search or press Enter with Ask AI set first.</small>
        </div>
        <div className="qs-chip-group">
          {(Object.keys(AI_PROVIDER_META) as QuickSearchAiProvider[]).map(provider => (
            <button
              key={provider}
              type="button"
              className="qs-pill-btn"
              aria-pressed={config.aiProvider === provider}
              onClick={() => commit({ aiProvider: provider })}
            >
              {AI_PROVIDER_META[provider].label}
            </button>
          ))}
        </div>
        {config.aiProvider === 'custom' && (
          <div className="qs-custom-url">
            <input
              type="url"
              value={customUrlDraft}
              placeholder="https://your-ai.example/search?q={query}"
              aria-label="Custom AI URL template"
              onChange={e => {
                const next = e.target.value;
                setCustomUrlDraft(next);
                if (isValidCustomAiUrl(next)) commit({ aiCustomUrl: next });
              }}
            />
            <small className={customUrlValid ? undefined : 'qs-error'}>
              {customUrlValid
                ? 'Use https:// and include {query} where your search text should be inserted.'
                : 'Enter a valid https:// URL (without credentials).'}
            </small>
          </div>
        )}
      </div>

      <label>
        <span>
          When to show Ask AI
          <small>Control whether Ask AI appears on every query or only questions and prompts.</small>
        </span>
        <select
          value={config.aiTrigger}
          onChange={e => commit({ aiTrigger: e.target.value as QuickSearchAiTrigger })}
        >
          <option value="always">Always when typing</option>
          <option value="questions">Questions &amp; 3+ word prompts</option>
          <option value="priority">Only when AI is #1 or filtered</option>
        </select>
      </label>

      <h2>Liquid Glass &amp; appearance</h2>
      <label>
        <span>
          <span className="qs-label-head">
            Liquid Glass for Quick Search
            {geckoMode && config.liquidGlass && glassStatus === 'preloading' && (
              <span className="qs-glass-pill preloading" role="status">
                <Loader2 size={12} className="qs-spin" aria-hidden="true" />
                Preloading Liquid Glass…
              </span>
            )}
            {geckoMode && config.liquidGlass && glassStatus === 'ready' && (
              <span className="qs-glass-pill ready" role="status">
                <Check size={12} aria-hidden="true" />
                Ready
              </span>
            )}
            {geckoMode && config.liquidGlass && glassStatus === 'unsupported' && (
              <span className="qs-glass-pill" role="status">
                CSS glass fallback
              </span>
            )}
          </span>
          <small>Render Quick Search with the optical rust-glass refraction, squircle bevel, and chromatic edge shader.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.liquidGlass}
          onChange={e => {
            const next = e.target.checked;
            commit({ liquidGlass: next });
            if (next) {
              setGlassStatus('preloading');
              window.setTimeout(() => { void triggerGlassPreload(); }, 20);
            } else {
              setGlassStatus('disabled');
            }
          }}
        />
      </label>

      {config.liquidGlass && (
        <>
          <div className="qs-segment-row">
            <span>
              Glass material
              <small>Optical clarity profile inspired by rust-glass Clear, Regular, and Frosted surfaces.</small>
            </span>
            <div className="qs-segment" role="group" aria-label="Glass material">
              {(['clear', 'regular', 'frosted'] as QuickSearchGlassMaterial[]).map(mat => (
                <button
                  key={mat}
                  type="button"
                  aria-pressed={config.glassMaterial === mat}
                  onClick={() => commit({ glassMaterial: mat })}
                >
                  {mat[0].toUpperCase() + mat.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <label>
            <span>
              Glass blur intensity
              <small>Controls the 5-level tent-filter blur pyramid behind the Quick Search panel.</small>
            </span>
            <span className="window-transparency-control">
              <input
                type="range"
                min={0}
                max={100}
                value={config.glassBlur}
                aria-label="Glass blur intensity"
                onChange={e => commit({ glassBlur: e.target.valueAsNumber })}
              />
              <span aria-hidden="true">{config.glassBlur}%</span>
            </span>
          </label>

          <label>
            <span>
              Edge refraction &amp; dispersion
              <small>Adjusts quarter-circle bevel lensing and subtle RGB edge dispersion.</small>
            </span>
            <span className="window-transparency-control">
              <input
                type="range"
                min={0}
                max={100}
                value={config.glassRefraction}
                aria-label="Edge refraction and dispersion"
                onChange={e => commit({ glassRefraction: e.target.valueAsNumber })}
              />
              <span aria-hidden="true">{config.glassRefraction}%</span>
            </span>
          </label>

          <label>
            <span>
              Inverted edge reflections
              <small>Mirror and refract the backdrop along the glass rim. Turn off for clean frosted glass without edge reflections.</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={config.glassInvertedReflections}
              onChange={e => commit({ glassInvertedReflections: e.target.checked })}
            />
          </label>

          <label>
            <span>
              Reactive liquid pill highlight
              <small>Spring-animated Liquid Glass capsule that glides smoothly behind the active result.</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={config.reactiveGlass}
              onChange={e => commit({ reactiveGlass: e.target.checked })}
            />
          </label>
        </>
      )}

      <label>
        <span>
          Open &amp; close animation
          <small>Choose how Quick Search enters when summoned with Ctrl + K.</small>
        </span>
        <select
          value={config.animation}
          onChange={e => commit({ animation: e.target.value as QuickSearchAnimation })}
        >
          <option value="spotlight">Spotlight spring</option>
          <option value="pop">Zoom pop</option>
          <option value="fade">Smooth fade</option>
          <option value="none">Instant (no animation)</option>
        </select>
      </label>

      <label>
        <span>
          Loading animations while searching
          <small>Show the animated spinner, glowing search beam, and skeleton placeholders while fetching live results.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.loadingAnimations}
          onChange={e => commit({ loadingAnimations: e.target.checked })}
        />
      </label>

      <div className="qs-segment-row">
        <span>
          Window width
          <small>Horizontal size of the Quick Search spotlight panel.</small>
        </span>
        <div className="qs-segment" role="group" aria-label="Window width">
          {(['compact', 'standard', 'wide'] as QuickSearchWidth[]).map(w => (
            <button
              key={w}
              type="button"
              aria-pressed={config.width === w}
              onClick={() => commit({ width: w })}
            >
              {w[0].toUpperCase() + w.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="qs-segment-row">
        <span>
          Vertical position
          <small>Where Quick Search floats on the screen.</small>
        </span>
        <div className="qs-segment" role="group" aria-label="Vertical position">
          {([
            ['top', 'Top'],
            ['upper', 'Upper'],
            ['center', 'Center'],
          ] as [QuickSearchPosition, string][]).map(([pos, label]) => (
            <button
              key={pos}
              type="button"
              aria-pressed={config.position === pos}
              onClick={() => commit({ position: pos })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="qs-segment-row">
        <span>
          Result density
          <small>Row spacing and height inside the results list.</small>
        </span>
        <div className="qs-segment" role="group" aria-label="Result density">
          {(['compact', 'comfortable', 'spacious'] as QuickSearchDensity[]).map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={config.density === d}
              onClick={() => commit({ density: d })}
            >
              {d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <label>
        <span>
          Backdrop dim
          <small>How much the page behind Quick Search dims when it opens.</small>
        </span>
        <span className="window-transparency-control">
          <input
            type="range"
            min={0}
            max={70}
            value={config.backdropDim}
            aria-label="Backdrop dim"
            onChange={e => commit({ backdropDim: e.target.valueAsNumber })}
          />
          <span aria-hidden="true">{config.backdropDim}%</span>
        </span>
      </label>

      <label>
        <span>
          Show quick filter tabs
          <small>Display All, Ask AI, Websites, Recent, and Tabs pills (Alt + 1–5).</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.showFilterChips}
          onChange={e => commit({ showFilterChips: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Show category badges
          <small>Display source tags like AI, Recent, Tab, or domain names on the right of each row.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.showCategoryBadges}
          onChange={e => commit({ showCategoryBadges: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Show keyboard hints footer
          <small>Display Navigate, Complete, Open, and Close shortcuts at the bottom.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.showFooterHints}
          onChange={e => commit({ showFooterHints: e.target.checked })}
        />
      </label>

      <h2>Sync &amp; behavior</h2>
      <label>
        <span>
          Sync recent searches with normal search
          <small>Share recent searches two-way between Firefox’s address bar and Quick Search.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.syncRecentSearches}
          onChange={e => commit({ syncRecentSearches: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Sync search autocompletes
          <small>Pull live suggestions and history completions from your default Firefox search engine.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.syncAutocompletes}
          onChange={e => commit({ syncAutocompletes: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Inline ghost autocomplete
          <small>Preview the top match right inside the input field; press Tab or → to complete.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.inlineAutocomplete}
          onChange={e => commit({ inlineAutocomplete: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Enable !bang shortcuts
          <small>Type shortcuts like !yt, !gh, or !w inside Quick Search to search sites directly.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.enableBangs}
          onChange={e => commit({ enableBangs: e.target.checked })}
        />
      </label>

      <label>
        <span>
          Fetch live web page results
          <small>Show direct matching web pages alongside search suggestions.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={config.liveWebResults}
          onChange={e => commit({ liveWebResults: e.target.checked })}
        />
      </label>

      <div className="qs-segment-row">
        <span>
          Open results in
          <small>Whether selected websites, searches, and AI queries open in a new tab or the current tab.</small>
        </span>
        <div className="qs-segment" role="group" aria-label="Open results in">
          {([
            ['tab', 'New tab'],
            ['current', 'Current tab'],
          ] as [QuickSearchOpenTarget, string][]).map(([target, label]) => (
            <button
              key={target}
              type="button"
              aria-pressed={config.openIn === target}
              onClick={() => commit({ openIn: target })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="qs-actions-footer">
        <button type="button" className="qs-secondary-btn" onClick={handleClearRecent}>
          <Trash2 size={14} aria-hidden="true" />
          Clear synced recent searches
        </button>
        <button
          type="button"
          className="qs-secondary-btn"
          onClick={() => {
            setCustomUrlDraft('');
            onChange?.(JSON.stringify(DEFAULT_QUICK_SEARCH_CONFIG));
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset Quick Search defaults
        </button>
      </div>
      {clearedStatus && (
        <p className="qs-status-note" role="status">
          {clearedStatus}
        </p>
      )}
    </div>
  );
}
