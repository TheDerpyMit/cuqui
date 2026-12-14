import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Circle, Settings, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  CuquiSpace,
  MAX_SHORTCUTS,
  MAX_SPACES,
  normalizeShortcutUrl,
  QuickShortcut,
  slugifySpace,
} from '../data/customize';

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
    <div className="start-page">
      <div className="start-content">
        <h1><img src="./cuqui-icon.png" alt="" />Cuqui</h1>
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
        {shortcuts.length > 0 && (
          <div className="start-links">
            {shortcuts.map(item => (
              <button key={item.id} title={item.url} onClick={() => onNavigate(item.url)}>
                <span aria-hidden="true">{item.label.slice(0, 1).toUpperCase()}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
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
                <input
                  type="text"
                  value={shortcut.label}
                  maxLength={28}
                  aria-label={`Shortcut name for ${shortcut.label}`}
                  onChange={(e) => updateShortcut(shortcut.id, { label: e.target.value })}
                  className="cuqui-inset"
                  style={{ ...inputStyle, flex: '0 1 160px' }}
                />
                <input
                  type="text"
                  value={shortcut.url}
                  aria-label={`Shortcut address for ${shortcut.label}`}
                  onChange={(e) => updateShortcut(shortcut.id, { url: e.target.value })}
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
