import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Compass, Layout, Palette, Pause, Search } from 'lucide-react';
import { THEMES, ThemeId } from '../data/themes';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectUrl: (url: string) => void;
  onSelectTheme: (id: ThemeId) => void;
  onToggleLayout: () => void;
  onToggleShaderPause: () => void;
}

interface PaletteItem {
  id: string;
  group: 'OPEN TABS' | 'SWITCH THEME' | 'BROWSER ACTIONS';
  label: string;
  hint: string;
  run: () => void;
  kind: 'tab' | 'theme' | 'layout' | 'shader';
}

export function CommandPalette({
  open,
  onClose,
  onSelectUrl,
  onSelectTheme,
  onToggleLayout,
  onToggleShaderPause,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  const items: PaletteItem[] = useMemo(
    () => [
      {
        id: 'tab-start',
        group: 'OPEN TABS',
        label: 'Start Page',
        hint: 'cuqui://start',
        kind: 'tab',
        run: () => onSelectUrl('cuqui://start'),
      },
      {
        id: 'tab-theme',
        group: 'OPEN TABS',
        label: 'Theme Studio',
        hint: 'cuqui://theme',
        kind: 'tab',
        run: () => onSelectUrl('cuqui://theme'),
      },
      {
        id: 'tab-reading',
        group: 'OPEN TABS',
        label: 'Designing a Quieter Browser',
        hint: 'cuqui://reading',
        kind: 'tab',
        run: () => onSelectUrl('cuqui://reading'),
      },
      ...THEMES.map((t) => ({
        id: `theme-${t.id}`,
        group: 'SWITCH THEME' as const,
        label: `${t.name} — ${t.subtitle}`,
        hint: t.mode,
        kind: 'theme' as const,
        run: () => onSelectTheme(t.id),
      })),
      {
        id: 'action-layout',
        group: 'BROWSER ACTIONS',
        label: 'Cycle Layout (Top Bar / Sidebar / Collapsed)',
        hint: '⌘⇧L',
        kind: 'layout',
        run: onToggleLayout,
      },
      {
        id: 'action-shader',
        group: 'BROWSER ACTIONS',
        label: 'Pause or Resume Shader Motion',
        hint: '⌘⇧M',
        kind: 'shader',
        run: onToggleShaderPause,
      },
    ],
    [onSelectTheme, onSelectUrl, onToggleLayout, onToggleShaderPause],
  );

  const filtered = items.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.hint.toLowerCase().includes(query.toLowerCase()),
  );

  const groups: ('OPEN TABS' | 'SWITCH THEME' | 'BROWSER ACTIONS')[] = [
    'OPEN TABS',
    'SWITCH THEME',
    'BROWSER ACTIONS',
  ];

  const renderIcon = (kind: PaletteItem['kind']) => {
    if (kind === 'tab') return <Compass size={14} style={{ color: 'var(--accent-primary)' }} />;
    if (kind === 'theme') return <Palette size={14} style={{ color: 'var(--accent-secondary)' }} />;
    if (kind === 'layout') return <Layout size={14} style={{ color: 'var(--ink-secondary)' }} />;
    return <Pause size={14} style={{ color: 'var(--accent-secondary)' }} />;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '110px',
            backgroundColor: 'rgba(6, 10, 20, 0.36)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="cuqui-elevated"
            style={{
              width: '100%',
              maxWidth: '560px',
              padding: '10px',
              borderRadius: 'var(--radius-viewport)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderBottom: '1px solid var(--border-glass-subtle)',
              }}
            >
              <Search size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command, tab, or URL..."
                style={{ flex: 1, fontSize: '14px' }}
              />
              <button
                type="button"
                onClick={onClose}
                className="cuqui-inset"
                style={{
                  padding: '3px 8px',
                  borderRadius: '6px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--ink-muted)',
                }}
              >
                ESC
              </button>
            </div>

            <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '4px 0' }}>
              {groups.map((group) => {
                const groupItems = filtered.filter((i) => i.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        letterSpacing: '0.06em',
                        color: 'var(--ink-muted)',
                        padding: '2px 10px',
                      }}
                    >
                      {group}
                    </span>
                    {groupItems.map((item, idx) => {
                      const highlighted = group === 'OPEN TABS' && idx === 0 && query === '';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            item.run();
                            setQuery('');
                            onClose();
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '9px 10px',
                            borderRadius: 'var(--radius-control)',
                            background: highlighted ? 'var(--accent-soft)' : 'transparent',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ width: '20px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                            {item.id === 'tab-reading' ? (
                              <BookOpen size={14} style={{ color: 'var(--ink-secondary)' }} />
                            ) : (
                              renderIcon(item.kind)
                            )}
                          </div>
                          <span style={{ flex: 1, fontSize: '13px', fontWeight: highlighted ? 600 : 500 }}>
                            {item.label}
                          </span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: highlighted ? 'var(--accent-primary)' : 'var(--ink-muted)' }}>
                            {item.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
