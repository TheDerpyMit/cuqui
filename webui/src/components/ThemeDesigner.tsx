import { useMemo, useState } from 'react';
import { Search, ArrowRight, RotateCcw, Shuffle, Lock, LockOpen, Plus, X, Minus, Square, ArrowLeft, RefreshCw, Menu, Star } from 'lucide-react';
import type { CuquiGeckoBridge, ThemeDraft } from '../bridge/gecko';
import { THEMES } from '../data/themes';
import { ShaderBackdrop } from './ShaderBackdrop';
import { generatePalette, minimumContrast, type PaletteMode } from '../data/themePalette';
import './designer.css';

const labels = { frame: 'Background', toolbar: 'Search & toolbar', ink: 'Text', accent: 'Accent' };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const seeds = [
  { frame: '#141a29', toolbar: '#2b3856', ink: '#f0f4ff', accent: '#a6caff' },
  { frame: '#251619', toolbar: '#492a32', ink: '#fff0e7', accent: '#ffad86' },
  { frame: '#e1efe8', toolbar: '#fafdf9', ink: '#18352d', accent: '#147358' },
  { frame: '#f4e5fc', toolbar: '#fff9fc', ink: '#392147', accent: '#893995' },
];

export function ThemeDesigner({ bridge }: { bridge: CuquiGeckoBridge }) {
  const [initial] = useState(() => bridge.getState());
  const editing = initial.savedThemes?.find(t => t.id === bridge.editingId());
  const [imported] = useState<ThemeDraft | undefined>(() => {
    const raw = bridge.editorDraft();
    return raw ? JSON.parse(raw) : undefined;
  });
  const original = imported ?? editing ?? initial.savedThemes?.find(t => t.id === initial.customId) ?? seeds[0];
  const [colors, setColors] = useState(original);
  const [locks, setLocks] = useState<Partial<Record<keyof typeof labels, boolean>>>({});
  const fixed = Object.fromEntries(keys.filter(k => locks[k]).map(k => [k, colors[k]]));
  const side = initial.layout !== 'compact-top-bar';
  const compact = initial.layout === 'collapsed-sidebar';
  const [name, setName] = useState(imported?.name ?? editing?.name ?? '');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<PaletteMode>('any');
  const palette = useMemo(() => bridge.previewTheme({ ...colors, name: '' }), [bridge, colors]);
  const lowContrast = minimumContrast(colors.ink, [colors.frame, colors.toolbar]) < 4.5;
  function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give your theme a name.');
    const taken = THEMES.some((t) =>
      [t.name, t.shortName].some((n) => n.toLowerCase() === trimmed.toLowerCase()),
    );
    try {
      if (taken || !bridge.saveTheme({ ...colors, name: trimmed }))
        return setError('That name is taken. Try another.');
      window.close();
    } catch {
      setError('Couldn’t save the theme. Please try again.');
    }
  }
  return (
    <main className="designer">
      <section
        className="design-sample"
        aria-label="Live preview"
        style={{ ...palette.webui, colorScheme: palette.dark ? 'dark' : 'light' }}
      >
        <div className="browser-model" aria-hidden="true" style={{ background: colors.frame, color: colors.ink }}>
          <div className="model-title">
            <img src="./cuqui-icon.png" width="18" alt="" />
            {!side && <><span style={{ background: colors.toolbar }}>New tab <X size={12} /></span><Plus size={14} /></>}
            <Minus size={13} style={{ marginLeft: 'auto' }} /><Square size={12} /><X size={14} />
          </div>
          <div className="model-tools">
            <ArrowLeft size={16} /><ArrowRight size={16} /><RefreshCw size={14} />
            <span style={{ background: colors.toolbar }}><Search size={14} /> Search or enter address <Star color={colors.accent} size={14} /></span>
            <Menu size={16} />
          </div>
          <div className="model-body">
            {side && <div className="model-tabs">
              <span style={{ background: colors.toolbar, borderLeft: '3px solid ' + colors.accent }}>
                <img src="./cuqui-icon.png" width="16" alt="" />{!compact && 'New tab'}
              </span><Plus size={15} />
            </div>}
            <div className="model-page">
        <ShaderBackdrop
          themeId={palette.dark ? 'midnight-atlas' : 'morning-cuqui'}
          mood={initial.shader}
          source={initial.effects?.find(e => e.id === initial.shader)?.source}
          colors={palette.shaderColors}
          paused={initial.lightweight || initial.shaderPaused}
        />
        <div className="start-content">
          <h1>
            <img src="./cuqui-icon.png" alt="" />
            Cuqui
          </h1>
          <div className="start-search">
            <Search size={20} />
            <input disabled aria-label="Preview search" placeholder="Search the web or enter an address" />
            <ArrowRight color="var(--accent-primary)" size={20} />
          </div>
        </div>
            </div>
          </div>
        </div>
      </section>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <h1>{imported ? 'Review imported theme' : editing ? 'Edit theme' : 'Make your own'}</h1>
        <label>
          Theme name
          <input
            maxLength={32}
            placeholder="My theme"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </label>
        <div className="design-seeds">
          {seeds.map((s, i) => (
            <button
              key={s.frame}
              type="button"
              aria-label={['Ocean', 'Rosewood', 'Mint', 'Lilac'][i]}
              style={{
                background: `linear-gradient(120deg,${s.frame} 35%,${s.toolbar} 35% 68%,${s.accent} 68%)`,
              }}
              onClick={() => setColors({ ...s, ...fixed })}
            />
          ))}
        </div>
        <div className="design-generate">
          <select aria-label="Generated palette appearance" value={mode}
            onChange={(e) => setMode(e.target.value as PaletteMode)}>
            <option value="any">Any style</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
          <button type="button" disabled={keys.every(k => locks[k])}
            onClick={() => setColors(generatePalette(mode, Math.random, fixed))}>
            <Shuffle size={16} aria-hidden="true" /> Generate colors
          </button>
        </div>
        {keys.map((key) => (
          <div className="design-row" key={key}>
            {labels[key]}
            <code>{colors[key].toUpperCase()}</code>
            <input
              aria-label={labels[key]} type="color"
              value={colors[key]}
              onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
            />
            <button type="button" aria-label={'Lock ' + labels[key]} aria-pressed={!!locks[key]}
              title={locks[key] ? 'Unlock color' : 'Keep color when generating'}
              onClick={() => setLocks({ ...locks, [key]: !locks[key] })}>
              {locks[key] ? <Lock size={15} /> : <LockOpen size={15} />}
            </button>
          </div>
        ))}
        <button type="button" className="design-reset" onClick={() => setColors(original)}>
          <RotateCcw size={14} /> Reset colors
        </button>
        <p role="status">
          {error || (lowContrast ? 'Low contrast. Try a lighter or darker text color.' : '')}
        </p>
        <footer>
          <button type="button" onClick={() => window.close()}>
            Cancel
          </button>
          <button type="submit">Save & apply</button>
        </footer>
      </form>
    </main>
  );
}
