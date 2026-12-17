import { readWallpaper, writeWallpaper } from '../data/startWallpaper';
import { getThemeMeta, searchBarCharacters, type ThemeId } from '../data/themes';
import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { ImagePlus, Pipette, ArrowRight, Settings, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  readStoredJson, writeStoredJson, CuquiSpace,
  MAX_SHORTCUTS,
  normalizeShortcutUrl,
  QuickShortcut,
} from '../data/customize';

const defaults = {
  wordmarkColors: {} as Partial<Record<ThemeId, string>>,
  hiddenSearchCharacters: {} as Partial<Record<ThemeId, boolean>>,
  logo: true, compact: false, tiles: true,
};
function loadOptions() {
  try {
    const json = window.cuquiGecko?.getStartOptions();
    const saved = json ? JSON.parse(json) : readStoredJson('cuqui.startOptions', {});
    return { ...defaults, ...saved } as typeof defaults;
  } catch {
    return defaults;
  }
}

interface StartPageProps {
  themeId: ThemeId;
  startOptions?: string;
  activeSpace: string;
  spaces: CuquiSpace[];
  shortcuts: QuickShortcut[];
  onSelectSpace?: (spaceId: string) => void;
  onChangeSpaces: (next: CuquiSpace[]) => void;
  onChangeShortcuts: (next: QuickShortcut[]) => void;
  onOpenCommandPalette?: () => void;
  onNavigate: (url: string) => void;
  geckoMode?: boolean;
}

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
} as const;

const inputStyle = {
  flex: 1,
  minWidth: 0,
  padding: '7px 10px',
  borderRadius: 'var(--radius-control, 9px)',
  fontFamily: 'var(--font-sans)',
  fontSize: '12px',
} as const;

const smallIconButton = {
  width: '26px',
  height: '26px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: 'var(--ink-secondary)',
} as const;

const sectionLabel = {
  fontFamily: 'var(--font-sans)',
  fontSize: '10px',
  letterSpacing: '0.08em',
  color: 'var(--ink-muted)',
} as const;

export function StartPage({
  themeId,
  startOptions,
  shortcuts,
  onChangeShortcuts,
  onOpenCommandPalette,
  onNavigate,

}: StartPageProps) {
  const [query, setQuery] = useState('');
  const bang = window.cuquiGecko?.bangHint?.(query);
  const [editing, setEditing] = useState(false);

  const [options, setOptions] = useState(loadOptions);
  const searchCharacter = searchBarCharacters[themeId];
  const savedWordmarkColor = options.wordmarkColors?.[themeId];
  const wordmarkColor = savedWordmarkColor && /^#[0-9a-f]{6}$/i.test(savedWordmarkColor)
    ? savedWordmarkColor : undefined;
  const defaultWordmarkColor = themeId === 'astolfo-blossom' ? '#A32C60'
    : themeId === 'astolfo-white' ? '#40251F' : getThemeMeta(themeId).previewInk;
  const currentColor = (wordmarkColor ?? defaultWordmarkColor).toLowerCase();
  const setTextColor = (color: string) => change({
    wordmarkColors: { ...options.wordmarkColors, [themeId]: color },
  });
  const showSearchCharacter = !options.hiddenSearchCharacters?.[themeId];
  useEffect(() => {
    if (startOptions !== undefined) setOptions(loadOptions());
  }, [startOptions]);
  const [notice, setNotice] = useState('');
  const [wallpaper, setWallpaper] = useState<{ theme: ThemeId; url: string }>();
  const [wallpaperRevision, refreshWallpaper] = useState(0);
  const [savingWallpaper, setSavingWallpaper] = useState(false);
  const wallpaperUrl = wallpaper?.theme === themeId ? wallpaper.url : undefined;

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    void readWallpaper(themeId).then(image => {
      if (!active) return;
      url = image && URL.createObjectURL(image);
      setWallpaper(url ? { theme: themeId, url } : undefined);
    }).catch(() => {
      if (active) setWallpaper(undefined);
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [themeId, wallpaperRevision]);

  useEffect(() => {
    const channel = new BroadcastChannel('cuqui.start-wallpapers');
    channel.onmessage = () => refreshWallpaper(revision => revision + 1);
    return () => channel.close();
  }, []);

  async function changeWallpaper(file?: File) {
    setSavingWallpaper(true);
    setNotice('');
    try {
      if (file) {
        const url = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      await writeWallpaper(themeId, file);
      refreshWallpaper(revision => revision + 1);
      const channel = new BroadcastChannel('cuqui.start-wallpapers');
      channel.postMessage(themeId);
      channel.close();
    } catch {
      setNotice(file ? 'Could not use this image as a wallpaper.' : 'Could not reset the wallpaper.');
    } finally {
      setSavingWallpaper(false);
    }
  }

  const [dragging, setDragging] = useState('');
  function change(patch: Partial<typeof defaults>) {
    const next = { ...(window.cuquiGecko ? loadOptions() : options), ...patch };
    setOptions(next);
    if (window.cuquiGecko) window.cuquiGecko.setStartOptions(JSON.stringify(next));
    else writeStoredJson('cuqui.startOptions', next);
  }

  function dropTile(event: DragEvent, index: number) {
    event.preventDefault();
    event.stopPropagation();
    if (dragging) {
      const from = shortcuts.findIndex(item => item.id === dragging);
      if (from < 0) return;
      const next = [...shortcuts];
      const [tile] = next.splice(from, 1);
      next.splice(index, 0, tile);
      onChangeShortcuts(next);
      setDragging('');
      return;
    }
    if (shortcuts.length >= MAX_SHORTCUTS) {
      setNotice('Remove a tile before adding another.');
      return;
    }
    const raw = event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
    try {
      const link = new URL(raw.split('\n').find(line => !line.startsWith('#'))?.trim() || '');
      if (!['http:', 'https:'].includes(link.protocol)) throw new Error();
      const next = [...shortcuts];
      next.splice(index, 0, { id: crypto.randomUUID(), label: link.hostname, url: link.href });
      onChangeShortcuts(next);
      change({ tiles: true });
      setNotice('');
    } catch {
      setNotice('Drop a website link here.');
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      onOpenCommandPalette?.();
      return;
    }
    onNavigate(trimmed);
  };

  const updateShortcut = (id: string, patch: Partial<QuickShortcut>) => {
    onChangeShortcuts(
      shortcuts.map((shortcut) => (shortcut.id === id ? { ...shortcut, ...patch } : shortcut)),
    );
  };

  const addShortcut = () => {
    if (shortcuts.length >= MAX_SHORTCUTS) return;
    const used = new Set(shortcuts.map((shortcut) => shortcut.id));
    let n = shortcuts.length + 1;
    let id = `shortcut-${n}`;
    while (used.has(id)) {
      n += 1;
      id = `shortcut-${n}`;
    }
    if (!options.tiles) change({ tiles: true });
    onChangeShortcuts([...shortcuts, { id, label: 'New shortcut', url: 'https://' }]);
  };

  const removeShortcut = (id: string) => {
    onChangeShortcuts(shortcuts.filter((shortcut) => shortcut.id !== id));
  };

  return (
    <div className="start-page" data-custom-wallpaper={wallpaperUrl ? 'true' : undefined}
      style={wallpaperUrl ? { backgroundImage: 'url("' + wallpaperUrl + '")' } : undefined}
      onDragOver={event => {
      if (dragging || event.dataTransfer.types.includes('text/uri-list') ||
          event.dataTransfer.types.includes('text/plain')) event.preventDefault();
    }} onDrop={event => dropTile(event, shortcuts.length)}>
      <div className="start-content">
        {options.logo && <h1 style={{ color: wordmarkColor }}><img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="" />Cuqui</h1>}
        <form className="start-search" onSubmit={handleSubmit}>
          {searchCharacter && showSearchCharacter &&
            <img className="start-search-character" src={searchCharacter} alt="" draggable={false} />}
          <Search size={20} />
          <input
            type="text"
            value={query}
            onKeyDown={e => {
              if (bang && e.key === 'Tab' && !e.shiftKey && !e.nativeEvent.isComposing &&
                  (!bang.target || !query.includes(' '))) {
                e.preventDefault();
                setQuery(bang.completion);
              }
            }}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search the web or enter an address"
            aria-label="Search the web or enter an address"
          />
          {bang && <span className="bang-hint" role="status" title={bang.host}>
            {bang.target ? bang.name : `Tab → !${bang.tag} · ${bang.name}`}
          </span>}
          <button type="submit" aria-label="Go" disabled={!query.trim() && !onOpenCommandPalette}>
            <ArrowRight size={19} />
          </button>
        </form>
        {options.tiles && shortcuts.length > 0 && (
          <div className="start-links" data-compact={options.compact}>
            {shortcuts.map((item, index) => (
              <button key={item.id} title={item.url} draggable
                onDragStart={event => {
                  setDragging(item.id);
                  event.dataTransfer.setData('text/uri-list', item.url);
                  event.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragEnd={() => setDragging('')}
                onDrop={event => dropTile(event, index)}
                onClick={() => onNavigate(item.url)}>
                <span aria-hidden="true">{item.icon || item.label.slice(0, 1).toUpperCase()}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      {notice && <div role="status">{notice}</div>}
      {editing && (
        <div
          className="cuqui-card customize-card"
          style={{
            width: '100%',
            maxWidth: '540px',
            padding: '16px',
            borderRadius: 'var(--radius-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div className="home-options">
            <strong>Appearance</strong>
            <div className="custom-row">
              <span>Cuqui text color</span>
              <div className="color-choices" role="group" aria-label="Cuqui text color">
                {['#fafafa', '#292633', '#ffac62', '#ff91bb', '#b39aff', '#74beff', '#63d5b1'].map(color =>
                  <button type="button" key={color} style={{ backgroundColor: color }}
                    aria-label={color} title={color} aria-pressed={currentColor === color}
                    onClick={() => setTextColor(color)} />)}
                <label className="picker-button">
                  <Pipette size={14} />{currentColor.toUpperCase()}
                  <input type="color" aria-label="Custom Cuqui text color" value={currentColor}
                    onChange={event => setTextColor(event.target.value)} />
                </label>
                {wordmarkColor && <button type="button" aria-label="Reset text color" title="Reset text color"
                  onClick={() => {
                    const wordmarkColors = { ...options.wordmarkColors };
                    delete wordmarkColors[themeId];
                    change({ wordmarkColors });
                  }}>Reset</button>}
              </div>
            </div>
            <div className="custom-row">
              <span>Background</span>
              <div className="background-actions">
                {wallpaperUrl && <button type="button" disabled={savingWallpaper}
                  onClick={() => void changeWallpaper()}>Restore theme</button>}
                <label className="picker-button">
                  <ImagePlus size={15} />
                  {savingWallpaper ? 'Saving…' : wallpaperUrl ? 'Change image' : 'Choose image'}
                  <input type="file" accept="image/*" aria-label="Choose wallpaper image" disabled={savingWallpaper}
                    onChange={event => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = '';
                      if (file) void changeWallpaper(file);
                    }} />
                </label>
              </div>
            </div>
            <strong>Layout</strong>
            <div className="layout-options">
              {searchCharacter && <label>
                <input type="checkbox" checked={showSearchCharacter} onChange={event => change({
                  hiddenSearchCharacters: { ...options.hiddenSearchCharacters, [themeId]: !event.target.checked },
                })} />
                Show search bar character
              </label>}
              <label><input type="checkbox" checked={options.logo}
                onChange={e => change({ logo: e.target.checked })} />Logo</label>
              <label><input type="checkbox" checked={options.tiles}
                onChange={e => change({ tiles: e.target.checked })} />Tiles</label>
              <label><input type="checkbox" disabled={!options.tiles} checked={options.compact}
                onChange={e => change({ compact: e.target.checked })} />Compact tiles</label>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={sectionLabel}>Shortcuts</span>
              <button
                type="button"
                onClick={addShortcut}
                disabled={shortcuts.length >= MAX_SHORTCUTS}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '10px',
                  opacity: shortcuts.length >= MAX_SHORTCUTS ? 0.45 : 1,
                }}
                className="cuqui-inset"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            {shortcuts.length === 0 && (
              <span style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                No shortcuts yet. Add one to show it on this page.
              </span>
            )}
            <small>Drag tiles to reorder, or drop a website link on this page to add it.</small>
            {shortcuts.map((shortcut) => (
              <div className="shortcut-edit" key={shortcut.id} style={rowStyle}>
                <input className="cuqui-inset" placeholder="+" maxLength={12}
                  aria-label={`Icon or emoji for ${shortcut.label}`}
                  style={{ width: 38, padding: 6, textAlign: 'center' }}
                  value={shortcut.icon || ''}
                  onChange={e => updateShortcut(shortcut.id, { icon: e.target.value })} />
                <input
                  type="text"
                  defaultValue={shortcut.label}
                  maxLength={28}
                  aria-label={`Shortcut name for ${shortcut.label}`}
                  onChange={e => updateShortcut(shortcut.id, { label: e.target.value })}
                  className="cuqui-inset"
                  style={{ ...inputStyle, flex: '0 1 160px' }}
                />
                <input
                  type="text"
                  defaultValue={shortcut.url}
                  aria-label={`Shortcut address for ${shortcut.label}`}
                  onChange={e => {
                    if (e.target.value.trim()) updateShortcut(shortcut.id, { url: normalizeShortcutUrl(e.target.value) });
                  }}
                  className="cuqui-inset"
                  style={{ ...inputStyle, fontFamily: 'var(--font-sans)', fontSize: '11px' }}
                />
                <button
                  type="button"
                  title={`Remove ${shortcut.label}`}
                  onClick={() => removeShortcut(shortcut.id)}
                  style={smallIconButton}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      </div>
      <div className="start-tools">
        <button onClick={() => setEditing(!editing)} aria-expanded={editing}>
          {editing ? <X size={16} /> : <SlidersHorizontal size={16} />}
          {editing ? 'Done' : 'Customize'}
        </button>
        <button onClick={() => onNavigate('cuqui://theme')} aria-label="Cuqui settings" title="Cuqui settings">
          <Settings size={18} />
        </button>
      </div>
    </div>
  );
}
