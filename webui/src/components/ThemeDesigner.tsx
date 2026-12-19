import { useMemo, useState } from 'react';
import { Search, ArrowRight, RotateCcw } from 'lucide-react';
import type { CuquiGeckoBridge } from '../bridge/gecko';
import { THEMES } from '../data/themes';
import { ShaderBackdrop } from './ShaderBackdrop';
import './designer.css';

const labels = { frame: 'Background', toolbar: 'Search & toolbar', ink: 'Text' };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const seeds = [
  { frame: '#141a29', toolbar: '#2b3856', ink: '#f0f4ff', accent: '#a6caff' },
  { frame: '#251619', toolbar: '#492a32', ink: '#fff0e7', accent: '#ffad86' },
  { frame: '#e1efe8', toolbar: '#fafdf9', ink: '#18352d', accent: '#147358' },
  { frame: '#f4e5fc', toolbar: '#fff9fc', ink: '#392147', accent: '#893995' },
];

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ThemeDesigner({ bridge }: { bridge: CuquiGeckoBridge }) {
  const [initial] = useState(() => bridge.getState());
  const editing = initial.savedThemes?.find(t => t.id === bridge.editingId());
  const original = editing ?? initial.savedThemes?.find(t => t.id === initial.customId) ?? seeds[0];
  const [colors, setColors] = useState(original);
  const [name, setName] = useState(editing?.name ?? '');
  const [error, setError] = useState('');
  const palette = useMemo(() => bridge.previewTheme({ ...colors, name: '' }), [bridge, colors]);
  const lowContrast = [colors.frame, colors.toolbar].some((bg) => {
    const a = luminance(bg),
      b = luminance(colors.ink);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5;
  });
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
            <input aria-label="Preview search" placeholder="Search the web or enter an address" />
            <ArrowRight color="var(--accent-primary)" size={20} />
          </div>
        </div>
      </section>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <h1>{editing ? 'Edit theme' : 'Make your own'}</h1>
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
              onClick={() => setColors(s)}
            />
          ))}
        </div>
        {keys.map((key) => (
          <label className="design-row" key={key}>
            {labels[key]}
            <code>{colors[key].toUpperCase()}</code>
            <input
              type="color"
              value={colors[key]}
              onChange={(e) => setColors({ ...colors, [key]: e.target.value })}
            />
          </label>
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
