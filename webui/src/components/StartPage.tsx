import { useState, type DragEvent, type FormEvent } from 'react';
import { ArrowRight, Check, Circle, Settings, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  readStoredJson, writeStoredJson, CuquiSpace,
  MAX_SHORTCUTS,
  MAX_SPACES,
  normalizeShortcutUrl,
  QuickShortcut,
  slugifySpace,
} from '../data/customize';

import { WeatherTile } from './WeatherTile';

const defaults = { city: '', alerts: false, fahrenheit: false, logo: true, compact: false, tiles: true };
function loadOptions() {
  try {
    const json = window.cuquiGecko?.getStartOptions();
    return { ...defaults, ...(json ? JSON.parse(json) : readStoredJson('cuqui.startOptions', {})) } as typeof defaults;
  } catch {
    return defaults;
  }
}

interface StartPageProps {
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
  activeSpace,
  spaces,
  shortcuts,
  onSelectSpace,
  onChangeSpaces,
  onChangeShortcuts,
  onOpenCommandPalette,
  onNavigate,

}: StartPageProps) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);

  const [options, setOptions] = useState(loadOptions);
  const [city, setCity] = useState(options.city);
  const [notice, setNotice] = useState('');
  const [dragging, setDragging] = useState('');
  function change(patch: Partial<typeof defaults>) {
    const next = { ...options, ...patch };
    setOptions(next);
    if (window.cuquiGecko) window.cuquiGecko.setStartOptions(JSON.stringify(next));
    else writeStoredJson('cuqui.startOptions', next);
  }
  async function requestAlerts(enabled: boolean) {
    setNotice('');
    if (enabled) {
      try {
        if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') {
          setNotice('Allow notifications to receive weather alerts.');
          return;
        }
      } catch {
        setNotice('Notifications unavailable in this window.');
        return;
      }
    }
    change({ alerts: enabled });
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

  const updateSpaceLabel = (id: string, label: string) => {
    onChangeSpaces(spaces.map((space) => (space.id === id ? { ...space, label } : space)));
  };

  const addSpace = () => {
    if (spaces.length >= MAX_SPACES) return;
    const base = 'New space';
    const used = new Set(spaces.map((space) => space.id));
    let n = 1;
    let label = base;
    while (used.has(slugifySpace(label))) {
      n += 1;
      label = `${base} ${n}`;
    }
    onChangeSpaces([...spaces, { id: slugifySpace(label), label }]);
  };

  const removeSpace = (id: string) => {
    if (spaces.length <= 1) return;
    const next = spaces.filter((space) => space.id !== id);
    onChangeSpaces(next);
    if (activeSpace === id) onSelectSpace?.(next[0].id);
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
    onChangeShortcuts([...shortcuts, { id, label: 'New shortcut', url: 'https://' }]);
  };

  const removeShortcut = (id: string) => {
    onChangeShortcuts(shortcuts.filter((shortcut) => shortcut.id !== id));
  };

  return (
    <div className="start-page" onDragOver={event => {
      if (dragging || event.dataTransfer.types.includes('text/uri-list') ||
          event.dataTransfer.types.includes('text/plain')) event.preventDefault();
    }} onDrop={event => dropTile(event, shortcuts.length)}>
      <div className="start-content">
        {options.city && <WeatherTile key={options.city} city={options.city}
          alerts={options.alerts} fahrenheit={options.fahrenheit} />}
        {options.logo && <h1><img src="./cuqui-icon.png" alt="" />Cuqui</h1>}
        <form className="start-search" onSubmit={handleSubmit}>
          <Search size={20} />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search the web or enter an address"
            aria-label="Search the web or enter an address"
          />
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
          className="cuqui-card"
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
            <label><input type="checkbox" checked={options.logo}
              onChange={e => change({ logo: e.target.checked })} />Logo</label>
            <label><input type="checkbox" checked={options.tiles}
              onChange={e => change({ tiles: e.target.checked })} />Tiles</label>
            <label><input type="checkbox" checked={options.compact}
              onChange={e => change({ compact: e.target.checked })} />Compact tiles</label>
            <form onSubmit={e => { e.preventDefault(); change({ city: city.trim() }); }}>
              <input className="cuqui-inset" placeholder="City for weather" aria-label="Weather city"
                maxLength={64} value={city} onChange={e => setCity(e.target.value)} />
              <button type="submit" disabled={!city.trim()}>Set city</button>
              {options.city && <button type="button" onClick={() => {
                setCity(''); change({ city: '', alerts: false });
              }}>Remove</button>}
            </form>
            {options.city && <>
              <label><input type="checkbox" checked={options.fahrenheit}
                onChange={e => change({ fahrenheit: e.target.checked })} />Fahrenheit</label>
              <label><input type="checkbox" checked={options.alerts}
                onChange={e => void requestAlerts(e.target.checked)} />Rain, snow and storm alerts</label>
            </>}
            <small>Drag tiles to reorder, or drop a website link on this page to add it.</small>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={sectionLabel}>Spaces</span>
              <button
                type="button"
                onClick={addSpace}
                disabled={spaces.length >= MAX_SPACES}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '10px',
                  opacity: spaces.length >= MAX_SPACES ? 0.45 : 1,
                }}
                className="cuqui-inset"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            {spaces.map((space) => (
              <div key={space.id} style={rowStyle}>
                <button
                  type="button"
                  title={space.id === activeSpace ? 'Active space' : `Switch to ${space.label}`}
                  onClick={() => onSelectSpace?.(space.id)}
                  className="cuqui-inset"
                  style={{
                    ...smallIconButton,
                    borderRadius: '999px',
                    color:
                      space.id === activeSpace ? 'var(--accent-primary)' : 'var(--ink-muted)',
                  }}
                >
                  {space.id === activeSpace ? <Check size={12} /> : <Circle size={10} />}
                </button>
                <input
                  type="text"
                  value={space.label}
                  maxLength={24}
                  aria-label={`Space name for ${space.label}`}
                  onChange={(e) => updateSpaceLabel(space.id, e.target.value)}
                  className="cuqui-inset"
                  style={inputStyle}
                />
                <button
                  type="button"
                  title={`Remove ${space.label}`}
                  onClick={() => removeSpace(space.id)}
                  disabled={spaces.length <= 1}
                  style={{ ...smallIconButton, opacity: spaces.length <= 1 ? 0.35 : 1 }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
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
            {shortcuts.map((shortcut) => (
              <div key={shortcut.id} style={rowStyle}>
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
                  onBlur={(e) => updateShortcut(shortcut.id, { label: e.target.value })}
                  className="cuqui-inset"
                  style={{ ...inputStyle, flex: '0 1 160px' }}
                />
                <input
                  type="text"
                  key={shortcut.url}
                  defaultValue={shortcut.url}
                  aria-label={`Shortcut address for ${shortcut.label}`}
                  onBlur={(e) =>
                    updateShortcut(shortcut.id, { url: normalizeShortcutUrl(e.target.value) })
                  }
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
