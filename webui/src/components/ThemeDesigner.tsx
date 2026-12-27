import { useMemo, useState } from 'react';
import {
  Search,
  ArrowRight,
  RotateCcw,
  Shuffle,
  Lock,
  LockOpen,
  Plus,
  X,
  Minus,
  Square,
  ArrowLeft,
  RefreshCw,
  Menu,
  Star,
  Sparkles,
  Check,
  AlertTriangle,
  Sun,
  Moon,
  PanelLeft,
  LayoutTemplate,
  Sliders,
  Home,
} from 'lucide-react';
import type { CuquiGeckoBridge, ThemeDraft } from '../bridge/gecko';
import { THEMES } from '../data/themes';
import { ShaderBackdrop } from './ShaderBackdrop';
import { generatePalette, minimumContrast, type PaletteMode } from '../data/themePalette';
import './designer.css';

type ColorKey = 'frame' | 'toolbar' | 'ink' | 'accent';

const COLOR_ROLES: Array<{ key: ColorKey; label: string; hint: string }> = [
  { key: 'frame', label: 'Window canvas', hint: 'Frame, sidebar & page base' },
  { key: 'toolbar', label: 'Toolbar & cards', hint: 'Tabs, URL bar & panels' },
  { key: 'ink', label: 'Text & icons', hint: 'Primary labels & glyphs' },
  { key: 'accent', label: 'Accent', hint: 'Highlights, focus & badges' },
];

const KEYS: ColorKey[] = ['frame', 'toolbar', 'ink', 'accent'];

const STARTER_PALETTES: Array<{
  name: string;
  frame: string;
  toolbar: string;
  ink: string;
  accent: string;
}> = [
  { name: 'Midnight', frame: '#111829', toolbar: '#22304d', ink: '#eff4ff', accent: '#9cc5ff' },
  { name: 'Espresso', frame: '#1c1210', toolbar: '#35221d', ink: '#fbf2ea', accent: '#f2a878' },
  { name: 'Forest', frame: '#0d1d17', toolbar: '#19352a', ink: '#eaf8ef', accent: '#7ce8a5' },
  { name: 'Amethyst', frame: '#19112b', toolbar: '#2e204f', ink: '#f6f0ff', accent: '#cfa6ff' },
  { name: 'Alabaster', frame: '#f7f2eb', toolbar: '#fffcf8', ink: '#222b42', accent: '#b87246' },
  { name: 'Blossom', frame: '#faf0f4', toolbar: '#fff9fb', ink: '#422234', accent: '#a84266' },
  { name: 'Mint', frame: '#e6f1eb', toolbar: '#f9fdfb', ink: '#17342b', accent: '#187a5e' },
  { name: 'Arctic', frame: '#edf4fc', toolbar: '#fafdff', ink: '#182b44', accent: '#2f63a8' },
];

function normalizeHex(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(clean)) return '#' + clean.toLowerCase();
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return (
      '#' +
      clean
        .split('')
        .map((c) => c + c)
        .join('')
        .toLowerCase()
    );
  }
  return null;
}

export function ThemeDesigner({ bridge }: { bridge: CuquiGeckoBridge }) {
  const [initial] = useState(() => bridge.getState());
  const editing = initial.savedThemes?.find((t) => t.id === bridge.editingId());
  const [imported] = useState<ThemeDraft | undefined>(() => {
    const raw = bridge.editorDraft();
    return raw ? JSON.parse(raw) : undefined;
  });
  const original =
    imported ??
    editing ??
    initial.savedThemes?.find((t) => t.id === initial.customId) ??
    STARTER_PALETTES[0];

  const [colors, setColors] = useState({
    frame: original.frame,
    toolbar: original.toolbar,
    ink: original.ink,
    accent: original.accent,
  });
  const [hexDrafts, setHexDrafts] = useState<Partial<Record<ColorKey, string>>>({});
  const [locks, setLocks] = useState<Partial<Record<ColorKey, boolean>>>({});
  const [name, setName] = useState(imported?.name ?? editing?.name ?? '');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<PaletteMode>('any');
  const [previewLayout, setPreviewLayout] = useState<'top' | 'sidebar'>(
    initial.layout === 'compact-top-bar' ? 'top' : 'sidebar',
  );
  const [previewSurface, setPreviewSurface] = useState<'start' | 'ui'>('start');

  const fixed = Object.fromEntries(
    KEYS.filter((k) => locks[k]).map((k) => [k, colors[k]]),
  );

  const palette = useMemo(
    () => bridge.previewTheme({ ...colors, name: '' }),
    [bridge, colors],
  );

  const textContrast = useMemo(
    () => minimumContrast(colors.ink, [colors.frame, colors.toolbar]),
    [colors.ink, colors.frame, colors.toolbar],
  );
  const lowContrast = textContrast < 4.5;
  const contrastGrade = textContrast >= 7 ? 'AAA' : textContrast >= 4.5 ? 'AA' : 'Low';

  const applyColors = (next: { frame: string; toolbar: string; ink: string; accent: string }) => {
    setColors(next);
    setHexDrafts({});
  };

  const setColor = (key: ColorKey, hex: string) => {
    setColors((prev) => ({ ...prev, [key]: hex }));
    setHexDrafts((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const fixContrast = () => {
    const fixedInk = palette.dark ? '#f4f6fc' : '#1b2234';
    setColor('ink', fixedInk);
  };

  function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give your theme a name.');
    const taken = THEMES.some((t) =>
      [t.name, t.shortName].some((n) => n.toLowerCase() === trimmed.toLowerCase()),
    );
    try {
      if (taken || !bridge.saveTheme({ ...colors, name: trimmed })) {
        return setError('That name is already taken. Try another.');
      }
      window.close();
    } catch {
      setError('Couldn’t save the theme. Please try again.');
    }
  }

  return (
    <main className="designer theme-studio-window">
      <section
        className="design-sample"
        aria-label="Live theme preview"
        style={{ ...palette.webui, colorScheme: palette.dark ? 'dark' : 'light' }}
      >
        <div className="design-preview-bar">
          <div className="studio-segment" role="group" aria-label="Preview layout">
            <button
              type="button"
              aria-pressed={previewLayout === 'top'}
              onClick={() => setPreviewLayout('top')}
            >
              <LayoutTemplate size={13} /> Top tabs
            </button>
            <button
              type="button"
              aria-pressed={previewLayout === 'sidebar'}
              onClick={() => setPreviewLayout('sidebar')}
            >
              <PanelLeft size={13} /> Sidebar
            </button>
          </div>
          <div className="studio-segment" role="group" aria-label="Preview screen">
            <button
              type="button"
              aria-pressed={previewSurface === 'start'}
              onClick={() => setPreviewSurface('start')}
            >
              <Home size={13} /> New tab
            </button>
            <button
              type="button"
              aria-pressed={previewSurface === 'ui'}
              onClick={() => setPreviewSurface('ui')}
            >
              <Sliders size={13} /> Controls
            </button>
          </div>
          <div
            className="contrast-pill"
            data-level={lowContrast ? 'low' : textContrast >= 7 ? 'aaa' : 'aa'}
            title="Minimum WCAG contrast ratio of text over window & toolbar"
          >
            {lowContrast ? <AlertTriangle size={12} /> : <Check size={12} />}
            <span>
              {contrastGrade} {textContrast.toFixed(1)}:1
            </span>
            {lowContrast && (
              <button type="button" className="contrast-fix-btn" onClick={fixContrast}>
                Fix
              </button>
            )}
          </div>
        </div>

        <div
          className="browser-model"
          aria-hidden="true"
          style={{ background: colors.frame, color: colors.ink }}
        >
          <div className="model-title">
            <img src="./cuqui-icon.png" width="17" height="17" alt="" />
            {previewLayout === 'top' && (
              <>
                <span
                  className="model-tab-active"
                  style={{
                    background: colors.toolbar,
                    boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${colors.accent} 45%, transparent)`,
                  }}
                >
                  New tab <X size={11} />
                </span>
                <span className="model-tab-idle">Cuqui Settings</span>
                <Plus size={13} className="model-muted-icon" />
              </>
            )}
            <div className="model-win-controls">
              <Minus size={12} />
              <Square size={10} />
              <X size={13} />
            </div>
          </div>

          <div className="model-tools" style={{ background: colors.toolbar }}>
            <ArrowLeft size={14} />
            <ArrowRight size={14} className="model-muted-icon" />
            <RefreshCw size={13} />
            <span
              className="model-urlbar"
              style={{
                background: `color-mix(in srgb, ${colors.frame} 65%, transparent)`,
                borderColor: `color-mix(in srgb, ${colors.ink} 14%, transparent)`,
              }}
            >
              <Search size={12} className="model-muted-icon" />
              <em>Search or enter address</em>
              <Star color={colors.accent} size={13} />
            </span>
            <span
              className="model-space-pill"
              style={{
                background: `color-mix(in srgb, ${colors.accent} 20%, transparent)`,
                color: colors.accent,
              }}
            >
              1
            </span>
            <Menu size={14} />
          </div>

          <div className="model-body">
            {previewLayout === 'sidebar' && (
              <div
                className="model-tabs"
                style={{
                  background: `color-mix(in srgb, ${colors.toolbar} 72%, transparent)`,
                  borderColor: `color-mix(in srgb, ${colors.ink} 10%, transparent)`,
                }}
              >
                <span
                  className="model-side-tab"
                  style={{
                    background: colors.toolbar,
                    borderLeft: `3px solid ${colors.accent}`,
                  }}
                >
                  <img src="./cuqui-icon.png" width="14" height="14" alt="" />
                  New tab
                </span>
                <span className="model-side-tab model-side-idle">Settings</span>
                <span className="model-side-add">
                  <Plus size={13} /> New tab
                </span>
              </div>
            )}

            <div className="model-page">
              {previewSurface === 'start' ? (
                <>
                  <ShaderBackdrop
                    themeId={palette.dark ? 'midnight-atlas' : 'morning-cuqui'}
                    mood={initial.shader}
                    source={initial.effects?.find((e) => e.id === initial.shader)?.source}
                    colors={palette.shaderColors}
                    paused={initial.lightweight || initial.shaderPaused}
                  />
                  <div className="start-content">
                    <h1>
                      <img src="./cuqui-icon.png" alt="" />
                      Cuqui
                    </h1>
                    <div className="start-search">
                      <Search size={17} />
                      <input
                        disabled
                        aria-label="Preview search"
                        placeholder="Search the web or enter an address"
                      />
                      <ArrowRight color="var(--accent-primary)" size={17} />
                    </div>
                  </div>
                </>
              ) : (
                <div
                  className="model-ui-preview"
                  style={{ background: colors.frame, color: colors.ink }}
                >
                  <div className="model-ui-head">
                    <strong>Appearance</strong>
                    <span
                      className="model-ui-badge"
                      style={{
                        background: `color-mix(in srgb, ${colors.accent} 20%, transparent)`,
                        color: colors.accent,
                      }}
                    >
                      {palette.dark ? 'Dark' : 'Light'} theme
                    </span>
                  </div>
                  <div className="model-ui-card" style={{ background: colors.toolbar }}>
                    <div>
                      <b>Accent highlights</b>
                      <small>Active controls, links &amp; focus rings</small>
                    </div>
                    <span className="model-ui-switch" style={{ background: colors.accent }}>
                      <i />
                    </span>
                  </div>
                  <div className="model-ui-card" style={{ background: colors.toolbar }}>
                    <div>
                      <b>Floating panels</b>
                      <small>Menus, sidebars &amp; cards</small>
                    </div>
                    <span
                      className="model-ui-btn"
                      style={{
                        background: colors.accent,
                        color: palette.dark ? colors.frame : '#ffffff',
                      }}
                    >
                      Apply
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <form
        className="studio-inspector"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <header className="studio-inspector-head">
          <div>
            <h1>
              {imported ? 'Review imported theme' : editing ? 'Edit theme' : 'Theme Studio'}
            </h1>
            <p className="studio-subtitle">
              Craft a custom palette for your chrome, tabs &amp; start page.
            </p>
          </div>
          <span className="studio-polarity-badge" data-dark={palette.dark}>
            {palette.dark ? <Moon size={12} /> : <Sun size={12} />}
            {palette.dark ? 'Dark' : 'Light'}
          </span>
        </header>

        <div className="studio-scroll">
          <div className="studio-section">
            <div className="studio-label-row">
              <label htmlFor="theme-name-input">Theme name</label>
              <span className="studio-char-count">{name.length}/32</span>
            </div>
            <input
              id="theme-name-input"
              className="studio-text-input"
              maxLength={32}
              placeholder="e.g. Velvet Dusk"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="studio-section">
            <div className="studio-label-row">
              <span>Starter palettes</span>
            </div>
            <div className="design-seeds">
              {STARTER_PALETTES.map((s) => {
                const active =
                  colors.frame.toLowerCase() === s.frame &&
                  colors.toolbar.toLowerCase() === s.toolbar &&
                  colors.accent.toLowerCase() === s.accent;
                return (
                  <button
                    key={s.name}
                    type="button"
                    className="seed-chip"
                    aria-pressed={active}
                    title={s.name}
                    onClick={() => applyColors({ ...s, ...fixed })}
                  >
                    <span
                      className="seed-swatch"
                      style={{
                        background: `linear-gradient(125deg, ${s.frame} 38%, ${s.toolbar} 38% 72%, ${s.accent} 72%)`,
                      }}
                    />
                    <small>{s.name}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="studio-section">
            <div className="studio-label-row">
              <span>Palette generator</span>
            </div>
            <div className="design-generate-box">
              <div className="studio-segment studio-segment-full" role="group" aria-label="Generated palette style">
                {(['any', 'dark', 'light'] as PaletteMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                  >
                    {m === 'any' ? 'Any' : m === 'dark' ? 'Dark' : 'Light'}
                  </button>
                ))}
              </div>
              <div className="design-generate-actions">
                <button
                  type="button"
                  className="studio-action-btn"
                  disabled={KEYS.every((k) => locks[k])}
                  onClick={() => applyColors(generatePalette(mode, Math.random, fixed))}
                >
                  <Shuffle size={14} aria-hidden="true" /> Generate
                </button>
                <button
                  type="button"
                  className="studio-icon-btn"
                  title="Reset to starting colors"
                  aria-label="Reset colors"
                  onClick={() =>
                    applyColors({
                      frame: original.frame,
                      toolbar: original.toolbar,
                      ink: original.ink,
                      accent: original.accent,
                    })
                  }
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="studio-section">
            <div className="studio-label-row">
              <span>Colors</span>
              <span className="studio-hint-inline">Lock any swatch before generating</span>
            </div>
            <div className="design-color-list">
              {COLOR_ROLES.map(({ key, label, hint }) => {
                const draft = hexDrafts[key] ?? colors[key].toUpperCase();
                return (
                  <div className="design-row" key={key}>
                    <label className="design-swatch-btn" title={`Pick ${label}`}>
                      <span
                        className="design-swatch-fill"
                        style={{ background: colors[key] }}
                      />
                      <input
                        aria-label={label}
                        type="color"
                        value={colors[key]}
                        onChange={(e) => setColor(key, e.target.value)}
                      />
                    </label>
                    <div className="design-row-info">
                      <strong>{label}</strong>
                      <small>{hint}</small>
                    </div>
                    <input
                      className="design-hex-input"
                      aria-label={`${label} hex code`}
                      maxLength={7}
                      spellCheck={false}
                      value={draft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHexDrafts((prev) => ({ ...prev, [key]: val }));
                        const parsed = normalizeHex(val);
                        if (parsed) setColors((prev) => ({ ...prev, [key]: parsed }));
                      }}
                      onBlur={() => {
                        setHexDrafts((prev) => {
                          const copy = { ...prev };
                          delete copy[key];
                          return copy;
                        });
                      }}
                    />
                    <button
                      type="button"
                      className="design-lock-btn"
                      aria-label={`Lock ${label}`}
                      aria-pressed={!!locks[key]}
                      title={locks[key] ? 'Unlock color' : 'Keep color when generating'}
                      onClick={() => setLocks((prev) => ({ ...prev, [key]: !prev[key] }))}
                    >
                      {locks[key] ? <Lock size={14} /> : <LockOpen size={14} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {(error || lowContrast) && (
          <p className="studio-status" data-error={!!error} role="status">
            {error || 'Low text contrast — use Fix above or adjust your text color.'}
          </p>
        )}

        <footer className="studio-footer">
          <button type="button" className="studio-btn-secondary" onClick={() => window.close()}>
            Cancel
          </button>
          <button type="submit" className="studio-btn-primary">
            <Sparkles size={14} /> Save &amp; apply
          </button>
        </footer>
      </form>
    </main>
  );
}
