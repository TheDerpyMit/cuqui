import { useState, type FormEvent } from 'react';
import { BookOpen, Compass, Palette, Puzzle, Search, SlidersHorizontal } from 'lucide-react';

interface StartPageProps {
  activeSpace: string;
  onOpenCommandPalette?: () => void;
  onNavigate: (url: string) => void;
  adblockEnabled?: boolean;
  blockedCount?: number;
  geckoMode?: boolean;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function StartPage({
  activeSpace,
  onOpenCommandPalette,
  onNavigate,
  adblockEnabled = true,
  blockedCount = 0,
  geckoMode = false,
}: StartPageProps) {
  const [query, setQuery] = useState('');

  const shortcuts = geckoMode
    ? [
        { label: 'Theme Studio', sub: 'cuqui://theme', icon: Palette, url: 'cuqui://theme' },
        { label: 'Quiet Reader', sub: 'cuqui://reading', icon: BookOpen, url: 'cuqui://reading' },
        { label: 'Firefox Add-ons', sub: 'addons.mozilla.org', icon: Puzzle, url: 'https://addons.mozilla.org' },
        { label: 'Preferences', sub: 'about:preferences', icon: SlidersHorizontal, url: 'about:preferences' },
      ]
    : [
        { label: 'Theme Studio', sub: 'cuqui://theme', icon: Palette, url: 'cuqui://theme' },
        { label: 'Quiet Reader', sub: 'cuqui://reading', icon: BookOpen, url: 'cuqui://reading' },
        { label: 'Daily Digest', sub: '4 stories', icon: Compass, url: 'cuqui://reading' },
        { label: 'Preferences', sub: 'cuqui://theme', icon: SlidersHorizontal, url: 'cuqui://theme' },
      ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      onOpenCommandPalette?.();
      return;
    }
    onNavigate(trimmed);
  };

  const shieldLabel = adblockEnabled
    ? `RUST ADBLOCK ACTIVE${blockedCount > 0 ? ` · ${blockedCount} BLOCKED` : ''}`
    : 'RUST ADBLOCK PAUSED';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        padding: '32px',
        gap: '24px',
      }}
    >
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
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '12px',
            color: 'var(--ink-muted)',
            letterSpacing: '0.03em',
          }}
        >
          {activeSpace.toUpperCase()} SPACE · {shieldLabel}
        </span>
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

      <div style={{ display: 'flex', gap: '12px', width: '100%', maxWidth: '540px' }}>
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.url)}
              className="cuqui-card"
              style={{
                flex: 1,
                height: '94px',
                padding: '14px',
                borderRadius: 'var(--radius-card)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              <Icon size={16} style={{ color: 'var(--accent-primary)' }} />
              <div>
                <div style={{ fontSize: '12px', fontWeight: 600 }}>{item.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-muted)' }}>
                  {item.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
