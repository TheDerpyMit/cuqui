import { BookOpen, Bookmark, Compass, Palette, Search } from 'lucide-react';

interface StartPageProps {
  activeSpace: string;
  onOpenCommandPalette: () => void;
  onNavigate: (url: string) => void;
}

export function StartPage({ activeSpace, onOpenCommandPalette, onNavigate }: StartPageProps) {
  const shortcuts = [
    { label: 'Theme Studio', sub: 'cuqui://theme', icon: Palette, url: 'cuqui://theme' },
    { label: 'Quiet Reader', sub: 'cuqui://reading', icon: BookOpen, url: 'cuqui://reading' },
    { label: 'Daily Digest', sub: '4 stories', icon: Compass, url: 'cuqui://reading' },
    { label: 'Bookmarks', sub: '12 saved', icon: Bookmark, url: 'cuqui://theme' },
  ];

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
          Good afternoon
        </h1>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '12px',
            color: 'var(--ink-muted)',
            letterSpacing: '0.03em',
          }}
        >
          {activeSpace.toUpperCase()} SPACE · RUST ADBLOCK ACTIVE
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="cuqui-card"
        style={{
          width: '100%',
          maxWidth: '540px',
          padding: '13px 18px',
          borderRadius: 'var(--radius-pill)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Search size={16} style={{ color: 'var(--accent-primary)' }} />
          <span style={{ fontSize: '14px', color: 'var(--ink-muted)' }}>
            Search the web or enter URL...
          </span>
        </div>
        <span
          className="cuqui-inset"
          style={{
            padding: '3px 8px',
            borderRadius: '7px',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            color: 'var(--ink-secondary)',
          }}
        >
          ⌘K
        </span>
      </button>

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
