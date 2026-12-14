import { useState } from 'react';
import { Moon, Pause, Play, Puzzle, RotateCcw, Shield, ShieldOff } from 'lucide-react';
import {
  ChromeLayout,
  GLASS_DENSITIES,
  GlassDensity,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  ThemeId,
} from '../data/themes';

interface ThemeStudioProps {
  themeId: ThemeId;
  glass: GlassDensity;
  shader: ShaderMood;
  layout: ChromeLayout;
  shaderPaused: boolean;
  onSelectTheme: (id: ThemeId) => void;
  onSelectGlass: (g: GlassDensity) => void;
  onSelectShader: (s: ShaderMood) => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onToggleShaderPause: () => void;
  onReplayOnboarding: () => void;
  geckoMode?: boolean;
  adblockEnabled?: boolean;
  blockedCount?: number;
  nativeRustLoaded?: boolean;
  rustVersion?: string;
  idleSleepMs?: number;
  onToggleAdblock?: (enabled: boolean) => void;
  onSelectIdleSleepMs?: (ms: number) => void;
  onSleepBackgroundNow?: () => number;
  onNavigate?: (url: string) => void;
}

const SLEEP_OPTIONS: { label: string; ms: number }[] = [
  { label: '1 min', ms: 60_000 },
  { label: '5 min', ms: 300_000 },
  { label: '15 min', ms: 900_000 },
  { label: 'Never', ms: 0 },
];

export function ThemeStudio({
  themeId,
  glass,
  shader,
  layout,
  shaderPaused,
  onSelectTheme,
  onSelectGlass,
  onSelectShader,
  onSelectLayout,
  onToggleShaderPause,
  onReplayOnboarding,
  geckoMode = false,
  adblockEnabled = true,
  blockedCount = 0,
  nativeRustLoaded = false,
  rustVersion = 'cuqui-core 0.1.0',
  idleSleepMs = 300_000,
  onToggleAdblock,
  onSelectIdleSleepMs,
  onSleepBackgroundNow,
  onNavigate,
}: ThemeStudioProps) {
  const [sleepFeedback, setSleepFeedback] = useState<string | null>(null);

  const handleSleepNow = () => {
    if (!onSleepBackgroundNow) return;
    const count = onSleepBackgroundNow();
    setSleepFeedback(count > 0 ? `Slept ${count} background tab${count === 1 ? '' : 's'}` : 'All background tabs already sleeping');
  };

  return (
    <div style={{ height: '100%', padding: '28px 36px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--accent-primary)', letterSpacing: '0.06em' }}>
            CUQUI://THEME
          </span>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 600 }}>
            Theme &amp; Glass Studio
          </h1>
        </div>
        <button
          type="button"
          onClick={onReplayOnboarding}
          className="cuqui-card"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            padding: '8px 14px',
            borderRadius: 'var(--radius-pill)',
            fontSize: '12px',
            fontWeight: 500,
          }}
        >
          <RotateCcw size={13} /> Replay Setup
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
        {THEMES.map((t) => {
          const active = t.id === themeId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTheme(t.id)}
              style={{
                flex: '1 1 calc(50% - 6px)',
                minWidth: '240px',
                padding: '14px 16px',
                borderRadius: 'var(--radius-card)',
                background: t.previewBg,
                border: active ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-glass)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: t.previewInk }}>{t.name}</div>
                <div style={{ fontSize: '12px', color: t.previewMuted }}>{t.subtitle}</div>
              </div>
              <div style={{ display: 'flex', gap: '5px' }}>
                {t.swatches.map((hex) => (
                  <span
                    key={hex}
                    style={{
                      width: '14px',
                      height: '14px',
                      borderRadius: '999px',
                      backgroundColor: hex,
                      border: '1px solid rgba(128,128,128,0.3)',
                    }}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
        <div className="cuqui-card" style={{ flex: 1, minWidth: '240px', padding: '14px 16px', borderRadius: 'var(--radius-card)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 600 }}>Glass Density</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {GLASS_DENSITIES.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onSelectGlass(d.id)}
                className="cuqui-inset"
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: '12px',
                  fontWeight: glass === d.id ? 600 : 500,
                  background: glass === d.id ? 'var(--accent-soft)' : undefined,
                  borderColor: glass === d.id ? 'var(--accent-primary)' : undefined,
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="cuqui-card" style={{ flex: 1, minWidth: '240px', padding: '14px 16px', borderRadius: 'var(--radius-card)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>Shader Atmosphere</span>
            <button
              type="button"
              onClick={onToggleShaderPause}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-primary)' }}
            >
              {shaderPaused ? <Play size={12} /> : <Pause size={12} />}
              {shaderPaused ? 'Resume' : 'Pause'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {SHADER_MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectShader(m.id)}
                className="cuqui-inset"
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: '12px',
                  fontWeight: shader === m.id ? 600 : 500,
                  background: shader === m.id ? 'var(--accent-soft)' : undefined,
                  borderColor: shader === m.id ? 'var(--accent-primary)' : undefined,
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="cuqui-card" style={{ padding: '14px 16px', borderRadius: 'var(--radius-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 600 }}>Chrome Layout</div>
          <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>Instant switch with preserved tabs &amp; Spaces</div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={() => onSelectLayout('compact-top-bar')}
            className="cuqui-inset"
            style={{
              padding: '7px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              background: layout === 'compact-top-bar' ? 'var(--accent-soft)' : undefined,
              borderColor: layout === 'compact-top-bar' ? 'var(--accent-primary)' : undefined,
            }}
          >
            Top Bar
          </button>
          <button
            type="button"
            onClick={() => onSelectLayout('vertical-sidebar')}
            className="cuqui-inset"
            style={{
              padding: '7px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              background: layout === 'vertical-sidebar' ? 'var(--accent-soft)' : undefined,
              borderColor: layout === 'vertical-sidebar' ? 'var(--accent-primary)' : undefined,
            }}
          >
            Sidebar
          </button>
          <button
            type="button"
            onClick={() => onSelectLayout('collapsed-sidebar')}
            className="cuqui-inset"
            style={{
              padding: '7px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              background: layout === 'collapsed-sidebar' ? 'var(--accent-soft)' : undefined,
              borderColor: layout === 'collapsed-sidebar' ? 'var(--accent-primary)' : undefined,
            }}
          >
            Collapsed
          </button>
        </div>
      </div>

      <div className="cuqui-card" style={{ padding: '16px', borderRadius: 'var(--radius-card)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600 }}>Gecko Engine, Rust Adblock &amp; Memory</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-muted)' }}>
              Gecko 162 · {rustVersion} · {nativeRustLoaded ? 'Native FFI Linked' : geckoMode ? 'JS Fallback' : 'Standalone Preview'}
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('about:addons')}
              className="cuqui-inset"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: 'var(--radius-pill)',
                fontSize: '12px',
                fontWeight: 500,
              }}
            >
              <Puzzle size={13} style={{ color: 'var(--accent-primary)' }} />
              Manage Firefox Add-ons
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-glass-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {adblockEnabled ? (
              <Shield size={15} style={{ color: 'var(--status-https)' }} />
            ) : (
              <ShieldOff size={15} style={{ color: 'var(--status-warning)' }} />
            )}
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600 }}>
                Rust Necko Ad &amp; Tracker Shield
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-muted)' }}>
                {blockedCount} request{blockedCount === 1 ? '' : 's'} blocked this session
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleAdblock?.(!adblockEnabled)}
            className="cuqui-inset"
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              fontWeight: 600,
              background: adblockEnabled ? 'var(--status-https-bg)' : undefined,
              borderColor: adblockEnabled ? 'var(--status-https)' : undefined,
              color: adblockEnabled ? 'var(--status-https)' : 'var(--ink-secondary)',
            }}
          >
            {adblockEnabled ? 'Shield Enabled' : 'Shield Paused'}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--border-glass-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Moon size={15} style={{ color: 'var(--accent-primary)' }} />
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600 }}>Idle Background Tab Sleep</div>
              <div style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                {sleepFeedback ?? 'Discards inactive Gecko tab memory until focused again'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {SLEEP_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onSelectIdleSleepMs?.(opt.ms)}
                className="cuqui-inset"
                style={{
                  padding: '6px 11px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: '11px',
                  fontWeight: idleSleepMs === opt.ms ? 600 : 500,
                  background: idleSleepMs === opt.ms ? 'var(--accent-soft)' : undefined,
                  borderColor: idleSleepMs === opt.ms ? 'var(--accent-primary)' : undefined,
                }}
              >
                {opt.label}
              </button>
            ))}
            {onSleepBackgroundNow && (
              <button
                type="button"
                onClick={handleSleepNow}
                className="cuqui-inset"
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--accent-primary)',
                }}
              >
                Sleep Background Tabs Now
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
