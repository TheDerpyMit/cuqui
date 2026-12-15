import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  Compass,
  HelpCircle,
  Lock,
  Mail,
  Notebook,
  Palette,
  PanelLeft,
  Plus,
  RotateCw,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  ChromeLayout,
  getThemeMeta,
  GlassDensity,
  ShaderMood,
  ThemeId,
} from '../data/themes';
import { CuquiSpace, QuickShortcut, spaceLabel } from '../data/customize';
import { QuietReader } from './QuietReader';
import { StartPage } from './StartPage';
import { ThemeStudio } from './ThemeStudio';
import { getActiveTourTarget, TourPopups } from './TourPopups';

interface BrowserShellProps {
  themeId: ThemeId;
  glass: GlassDensity;
  shader: ShaderMood;
  layout: ChromeLayout;
  shaderPaused: boolean;
  spaces: CuquiSpace[];
  shortcuts: QuickShortcut[];
  onChangeSpaces: (next: CuquiSpace[]) => void;
  onChangeShortcuts: (next: QuickShortcut[]) => void;
  onSelectTheme: (id: ThemeId) => void;
  onCycleTheme: () => void;
  onSelectGlass: (g: GlassDensity) => void;
  onSelectShader: (s: ShaderMood) => void;
  onCycleShader: () => void;
  onToggleLayout: () => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onToggleShaderPause: () => void;
  onOpenCommandPalette: () => void;
  onReplayOnboarding: () => void;
  activeUrl: string;
  onNavigate: (url: string) => void;
}

const TABS = [
  { title: 'Start Page', short: 'Start', url: 'cuqui://start', icon: Compass },
  { title: 'Theme Studio', short: 'Theme Studio', url: 'cuqui://theme', icon: Palette },
  { title: 'Designing a Quieter…', short: 'Quiet Reader', url: 'cuqui://reading', icon: BookOpen },
];

export function BrowserShell({
  themeId,
  glass,
  shader,
  layout,
  shaderPaused,
  spaces,
  shortcuts,
  onChangeSpaces,
  onChangeShortcuts,
  onSelectTheme,
  onCycleTheme,
  onSelectGlass,
  onSelectShader,
  onCycleShader,
  onToggleLayout,
  onSelectLayout,
  onToggleShaderPause,
  onOpenCommandPalette,
  onReplayOnboarding,
  activeUrl,
  onNavigate,
}: BrowserShellProps) {
  const [activeSpace, setActiveSpace] = useState<string>(spaces[0]?.id ?? 'personal');
  const activeSpaceId = spaces.some((space) => space.id === activeSpace)
    ? activeSpace
    : (spaces[0]?.id ?? 'personal');
  const [tourStep, setTourStep] = useState<number | null>(null);
  const themeMeta = getThemeMeta(themeId);
  const activeTarget = getActiveTourTarget(tourStep);

  const renderViewport = () => {
    if (activeUrl === 'cuqui://theme') {
      return (
        <ThemeStudio
          themeId={themeId}
          glass={glass}
          shader={shader}
          layout={layout}
          shaderPaused={shaderPaused}
          onSelectTheme={onSelectTheme}
          onSelectGlass={onSelectGlass}
          onSelectShader={onSelectShader}
          onSelectLayout={onSelectLayout}
          onToggleShaderPause={onToggleShaderPause}
          onReplayOnboarding={onReplayOnboarding}
        />
      );
    }
    if (activeUrl === 'cuqui://reading') {
      return <QuietReader />;
    }
    return (
      <StartPage
        themeId={themeId}
        activeSpace={activeSpaceId}
        spaces={spaces}
        shortcuts={shortcuts}
        onSelectSpace={setActiveSpace}
        onChangeSpaces={onChangeSpaces}
        onChangeShortcuts={onChangeShortcuts}
        onOpenCommandPalette={onOpenCommandPalette}
        onNavigate={onNavigate}
      />
    );
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 10,
        width: '100%',
        height: '100%',
        padding: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        className="cuqui-shell cuqui-theme-transition"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '1280px',
          height: '100%',
          maxHeight: '780px',
          padding: '6px',
          gap: '6px',
          borderRadius: 'var(--radius-window)',
          display: 'flex',
          flexDirection: layout === 'compact-top-bar' ? 'column' : 'row',
        }}
      >
        {layout === 'vertical-sidebar' && (
          <aside
            style={{
              width: '248px',
              flexShrink: 0,
              padding: '12px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#E27D68' }} />
                  <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#DA9A63' }} />
                  <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#889887' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="" style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                  <span style={{ fontSize: '13px', fontWeight: 600 }}>Cuqui</span>
                </div>
              </div>
              <button
                type="button"
                title="Cycle layout (Top Bar / Sidebar / Collapsed)"
                onClick={onToggleLayout}
                className={`cuqui-inset ${activeTarget === 'layout' ? 'cuqui-spotlight-ring' : ''}`}
                style={{ width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <PanelLeft size={14} style={{ color: 'var(--accent-primary)' }} />
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenCommandPalette}
              className={`cuqui-inset ${activeTarget === 'address' ? 'cuqui-spotlight-ring' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 'var(--radius-pill)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <span
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '999px',
                    background: 'var(--status-https-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Lock size={10} style={{ color: 'var(--status-https)' }} />
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{activeUrl}</span>
              </div>
              <span
                style={{
                  padding: '2px 6px',
                  borderRadius: '6px',
                  background: 'rgba(128,128,128,0.14)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: 'var(--ink-muted)',
                }}
              >
                ⌘K
              </span>
            </button>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => onNavigate('cuqui://start')} className="cuqui-card" style={{ flex: 1, height: '54px', padding: '8px 10px', borderRadius: 'var(--radius-control)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                  <Mail size={13} style={{ color: 'var(--accent-primary)' }} />
                  <span style={{ fontSize: '11px', fontWeight: 500 }}>Cuqui Mail</span>
                </button>
                <button type="button" onClick={() => onNavigate('cuqui://reading')} className="cuqui-card" style={{ flex: 1, height: '54px', padding: '8px 10px', borderRadius: 'var(--radius-control)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                  <Notebook size={13} style={{ color: 'var(--status-https)' }} />
                  <span style={{ fontSize: '11px', fontWeight: 500 }}>Atlas Notes</span>
                </button>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => onNavigate('cuqui://theme')} className="cuqui-card" style={{ flex: 1, height: '54px', padding: '8px 10px', borderRadius: 'var(--radius-control)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                  <Palette size={13} style={{ color: 'var(--ink-secondary)' }} />
                  <span style={{ fontSize: '11px', fontWeight: 500 }}>Theme Studio</span>
                </button>
                <button type="button" onClick={() => onNavigate('cuqui://reading')} className="cuqui-card" style={{ flex: 1, height: '54px', padding: '8px 10px', borderRadius: 'var(--radius-control)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                  <Bookmark size={13} style={{ color: 'var(--ink-secondary)' }} />
                  <span style={{ fontSize: '11px', fontWeight: 500 }}>Reading List</span>
                </button>
              </div>
            </div>

            <div className="cuqui-inset" style={{ display: 'flex', gap: '4px', padding: '4px', borderRadius: 'var(--radius-pill)' }}>
              {spaces.map((space) => {
                const active = activeSpaceId === space.id;
                return (
                  <button
                    key={space.id}
                    type="button"
                    onClick={() => setActiveSpace(space.id)}
                    title={space.label}
                    style={{
                      position: 'relative',
                      flex: 1,
                      padding: '5px 8px',
                      borderRadius: 'var(--radius-pill)',
                      fontSize: '11px',
                      fontWeight: active ? 600 : 500,
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="cuqui-space-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          borderRadius: 'var(--radius-pill)',
                          background: 'var(--accent-soft)',
                          border: '1px solid var(--accent-primary)',
                        }}
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1 }}>{space.label}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 8px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-muted)' }}>
                <span>OPEN TABS</span>
                <span>{TABS.length}</span>
              </div>
              {TABS.map((tab) => {
                const active = activeUrl === tab.url;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.url}
                    type="button"
                    onClick={() => onNavigate(tab.url)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-control)',
                      background: active ? 'var(--accent-soft)' : 'transparent',
                      border: active ? '1px solid rgba(218, 154, 99, 0.28)' : '1px solid transparent',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ width: '18px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon size={14} style={{ color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)' }} />
                    </span>
                    <span style={{ flex: 1, fontSize: '13px', fontWeight: active ? 600 : 500, color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)' }}>
                      {tab.title}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onNavigate('cuqui://start')}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: 'var(--radius-control)', color: 'var(--ink-muted)', fontSize: '13px' }}
              >
                <span style={{ width: '18px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                  <Plus size={13} />
                </span>
                <span>New Tab</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid var(--border-glass-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={onCycleTheme}
                  title="Cycle Theme"
                  className={`cuqui-inset ${activeTarget === 'theme' ? 'cuqui-spotlight-ring' : ''}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 10px 5px 6px', borderRadius: 'var(--radius-pill)', fontSize: '11px', color: 'var(--ink-secondary)' }}
                >
                  <span
                    style={{
                      width: '15px',
                      height: '15px',
                      borderRadius: '999px',
                      background: `linear-gradient(135deg, ${themeMeta.swatches[1]} 50%, ${themeMeta.swatches[2]} 50%)`,
                    }}
                  />
                  <span>{themeMeta.shortName}</span>
                </button>
                <button
                  type="button"
                  onClick={onCycleShader}
                  title="Cycle Shader Atmosphere"
                  className={`cuqui-inset ${activeTarget === 'shader' ? 'cuqui-spotlight-ring' : ''}`}
                  style={{ width: '28px', height: '28px', borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
                </button>
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  title="Replay Guided Tour"
                  onClick={() => setTourStep(0)}
                  className="cuqui-inset"
                  style={{ width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <HelpCircle size={13} style={{ color: 'var(--ink-secondary)' }} />
                </button>
                <button
                  type="button"
                  title="Theme & Settings"
                  onClick={() => onNavigate('cuqui://theme')}
                  className="cuqui-inset"
                  style={{ width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Settings size={13} style={{ color: 'var(--ink-secondary)' }} />
                </button>
              </div>
            </div>
          </aside>
        )}

        {layout === 'collapsed-sidebar' && (
          <aside
            style={{
              width: '56px',
              flexShrink: 0,
              padding: '12px 8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', width: '100%' }}>
              <img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="Cuqui" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />

              <button
                type="button"
                title="Cycle layout (Top Bar / Sidebar / Collapsed)"
                onClick={onToggleLayout}
                className="cuqui-inset"
                style={{ width: '36px', height: '32px', borderRadius: '9px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <PanelLeft size={14} style={{ color: 'var(--accent-primary)' }} />
              </button>

              <button
                type="button"
                title="Search or enter URL (⌘K)"
                onClick={onOpenCommandPalette}
                className="cuqui-inset"
                style={{ width: '36px', height: '34px', borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Search size={14} style={{ color: 'var(--ink-secondary)' }} />
              </button>

              <div style={{ width: '24px', height: '1px', background: 'var(--border-glass-subtle)' }} />

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                {TABS.map((tab) => {
                  const active = activeUrl === tab.url;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.url}
                      type="button"
                      title={tab.title}
                      onClick={() => onNavigate(tab.url)}
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: active ? 'var(--accent-soft)' : 'transparent',
                        border: active ? '1px solid rgba(218, 154, 99, 0.34)' : '1px solid transparent',
                      }}
                    >
                      <Icon size={15} style={{ color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)' }} />
                    </button>
                  );
                })}
                <button
                  type="button"
                  title="New Tab"
                  onClick={() => onNavigate('cuqui://start')}
                  style={{ width: '36px', height: '32px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                title={`Space: ${spaceLabel(spaces, activeSpaceId)}`}
                onClick={() => {
                  const index = spaces.findIndex((space) => space.id === activeSpaceId);
                  const next = spaces[(index + 1) % spaces.length];
                  setActiveSpace(next?.id ?? activeSpaceId);
                }}
                className="cuqui-inset"
                style={{ width: '32px', height: '24px', borderRadius: '999px', fontSize: '10px', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}
              >
                {spaceLabel(spaces, activeSpaceId)[0]}
              </button>
              <button
                type="button"
                onClick={onCycleTheme}
                title="Cycle Theme"
                className="cuqui-inset"
                style={{ width: '32px', height: '32px', borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <span
                  style={{
                    width: '15px',
                    height: '15px',
                    borderRadius: '999px',
                    background: `linear-gradient(135deg, ${themeMeta.swatches[1]} 50%, ${themeMeta.swatches[2]} 50%)`,
                  }}
                />
              </button>
              <button
                type="button"
                onClick={onCycleShader}
                title="Cycle Shader Atmosphere"
                className="cuqui-inset"
                style={{ width: '32px', height: '32px', borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
              </button>
              <button
                type="button"
                title="Theme & Settings"
                onClick={() => onNavigate('cuqui://theme')}
                className="cuqui-inset"
                style={{ width: '32px', height: '32px', borderRadius: '9px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Settings size={13} style={{ color: 'var(--ink-secondary)' }} />
              </button>
            </div>
          </aside>
        )}

        {layout === 'compact-top-bar' && (
          <header
            style={{
              height: '58px',
              flexShrink: 0,
              padding: '0 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#E27D68' }} />
                <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#DA9A63' }} />
                <span style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: '#889887' }} />
              </div>
              <img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="Cuqui" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
              <div style={{ display: 'flex', gap: '2px', color: 'var(--ink-secondary)' }}>
                <button type="button" onClick={() => onNavigate('cuqui://start')} style={{ padding: '4px' }}><ArrowLeft size={13} /></button>
                <button type="button" onClick={() => onNavigate('cuqui://reading')} style={{ padding: '4px', opacity: 0.55 }}><ArrowRight size={13} /></button>
                <button type="button" style={{ padding: '4px' }}><RotateCw size={13} /></button>
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                {TABS.map((tab) => {
                  const active = activeUrl === tab.url;
                  return (
                    <button
                      key={tab.url}
                      type="button"
                      onClick={() => onNavigate(tab.url)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '9px',
                        fontSize: '12px',
                        fontWeight: active ? 600 : 500,
                        background: active ? 'var(--accent-soft)' : 'transparent',
                        border: active ? '1px solid rgba(218, 154, 99, 0.30)' : '1px solid transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      }}
                    >
                      {tab.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="cuqui-inset"
              style={{
                width: '300px',
                padding: '7px 12px',
                borderRadius: 'var(--radius-pill)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Lock size={11} style={{ color: 'var(--status-https)' }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{activeUrl}</span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-muted)' }}>⌘K</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={onCycleTheme}
                className="cuqui-inset"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 10px 5px 6px', borderRadius: 'var(--radius-pill)', fontSize: '11px' }}
              >
                <span
                  style={{
                    width: '15px',
                    height: '15px',
                    borderRadius: '999px',
                    background: `linear-gradient(135deg, ${themeMeta.swatches[1]} 50%, ${themeMeta.swatches[2]} 50%)`,
                  }}
                />
                <span>{themeMeta.shortName}</span>
              </button>
              <button
                type="button"
                onClick={onCycleShader}
                className="cuqui-inset"
                style={{ width: '28px', height: '28px', borderRadius: '999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
              </button>
              <button
                type="button"
                title="Cycle layout (Top Bar / Sidebar / Collapsed)"
                onClick={onToggleLayout}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-primary)',
                }}
              >
                <PanelLeft size={14} style={{ color: 'var(--accent-primary)' }} />
              </button>
            </div>
          </header>
        )}

        <main
          className="cuqui-theme-transition"
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            borderRadius: 'var(--radius-viewport)',
            backgroundColor: 'var(--bg-viewport)',
            border: '1px solid var(--border-glass-subtle)',
            overflow: 'hidden',
          }}
        >
          {renderViewport()}
        </main>

        {layout === 'vertical-sidebar' && (
          <TourPopups
            stepIndex={tourStep}
            onNext={() => setTourStep((prev) => (prev === null ? null : prev + 1))}
            onClose={() => setTourStep(null)}
            onTryToggleLayout={onToggleLayout}
          />
        )}
      </div>
    </div>
  );
}
