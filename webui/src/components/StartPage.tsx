import { useState, type FormEvent } from 'react';
import { Check, Globe, Paintbrush, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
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

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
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
  fontFamily: 'var(--font-mono)',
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
  geckoMode = false,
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
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        padding: '32px',
        gap: '24px',
        overflowY: 'auto',
      }}
    >
      <button
        type="button"
        onClick={() => onNavigate('cuqui://theme')}
        title="Open Cuqui settings and themes"
        aria-label="Open Cuqui settings and themes"
        style={{
          position: 'absolute',
          right: '22px',
          bottom: '22px',
          width: '42px',
          height: '42px',
          borderRadius: '999px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--glass-card)',
          border: '1px solid var(--border-glass)',
          color: 'var(--accent-primary)',
          backdropFilter: 'blur(18px) saturate(150%)',
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.18)',
        }}
      >
        <Paintbrush size={17} />
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '42px',
            fontWeight: 400,
            lineHeight: '48px',
            letterSpacing: '-0.015em',
          }}
        >
          {getGreeting()}
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="cuqui-card"
        style={{
          width: '100%',
          maxWidth: '540px',
          padding: '10px 16px',
          borderRadius: 'var(--radius-pill)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
          <Search size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the web or enter URL..."
            aria-label="Search the web or enter URL"
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: '14px',
              color: 'var(--ink-primary)',
            }}
          />
        </div>
        {onOpenCommandPalette ? (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="cuqui-inset"
            style={{
              padding: '3px 8px',
              borderRadius: '7px',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              color: 'var(--ink-secondary)',
              flexShrink: 0,
            }}
          >
            ⌘K
          </button>
        ) : (
          <button
            type="submit"
            className="cuqui-inset"
            style={{
              padding: '4px 10px',
              borderRadius: '7px',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              color: 'var(--ink-secondary)',
              flexShrink: 0,
            }}
          >
            Go ↵
          </button>
        )}
      </form>

      {shortcuts.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: '12px',
            width: '100%',
            maxWidth: '540px',
          }}
        >
          {shortcuts.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.url)}
              className="cuqui-card"
              style={{
                height: '94px',
                padding: '14px',
                borderRadius: 'var(--radius-card)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              <Globe size={16} style={{ color: 'var(--accent-primary)' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '12px', fontWeight: 600 }}>{item.label}</div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    color: 'var(--ink-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.url.replace(/^https?:\/\//, '')}
                </div>
              </div>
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
              <span style={sectionLabel}>SPACES</span>
              <button
                type="button"
                onClick={addSpace}
                disabled={spaces.length >= MAX_SPACES}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-mono)',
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
                  {space.id === activeSpace ? <Check size={12} /> : <span style={{ fontSize: '9px' }}>○</span>}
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
              <span style={sectionLabel}>QUICK SHORTCUTS</span>
              <button
                type="button"
                onClick={addShortcut}
                disabled={shortcuts.length >= MAX_SHORTCUTS}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-mono)',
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
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: '11px' }}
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

      <button
        type="button"
        onClick={() => setEditing((prev) => !prev)}
        className="cuqui-inset"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 12px',
          borderRadius: 'var(--radius-pill)',
          fontFamily: 'var(--font-mono)',
          fontSize: '10px',
          letterSpacing: '0.06em',
          color: 'var(--ink-secondary)',
        }}
        title={editing ? 'Close customization' : 'Customize spaces and shortcuts'}
      >
        {editing ? <X size={12} /> : <SlidersHorizontal size={12} />}
        {editing ? 'CLOSE' : 'CUSTOMIZE'}
        {geckoMode && !editing && <span style={{ opacity: 0.6 }}>· {activeSpace}</span>}
      </button>
    </div>
  );
}
