import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserShell } from './components/BrowserShell';
import { CommandPalette } from './components/CommandPalette';
import { OnboardingFlow } from './components/OnboardingFlow';
import { QuietReader } from './components/QuietReader';
import { ShaderBackdrop } from './components/ShaderBackdrop';
import { StartPage } from './components/StartPage';
import { ThemeStudio } from './components/ThemeStudio';
import {
  AppearancePatch,
  CuquiGeckoState,
  DEFAULT_GECKO_STATE,
  formatSpaceLabel,
  GeckoPageMode,
  getGeckoPageMode,
} from './bridge/gecko';
import {
  ChromeLayout,
  GlassDensity,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  ThemeId,
} from './data/themes';

export function App() {
  const initialPage = getGeckoPageMode();
  const [geckoPage, setGeckoPage] = useState<GeckoPageMode | null>(initialPage);

  const [geckoState, setGeckoState] = useState<CuquiGeckoState>(() => {
    if (typeof window !== 'undefined' && window.cuquiGecko) {
      return window.cuquiGecko.getState();
    }
    return DEFAULT_GECKO_STATE;
  });

  const [themeId, setThemeId] = useState<ThemeId>(geckoState.theme);
  const [glass, setGlass] = useState<GlassDensity>(geckoState.glass);
  const [shader, setShader] = useState<ShaderMood>(geckoState.shader);
  const [layout, setLayout] = useState<ChromeLayout>(geckoState.layout);
  const [shaderPaused, setShaderPaused] = useState(geckoState.shaderPaused);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeUrl, setActiveUrl] = useState('cuqui://start');

  const syncFromState = useCallback((next: CuquiGeckoState) => {
    setGeckoState(next);
    setThemeId(next.theme);
    setGlass(next.glass);
    setShader(next.shader);
    setLayout(next.layout);
    setShaderPaused(next.shaderPaused);
  }, []);

  useEffect(() => {
    const root = document.getElementById('root');
    root?.setAttribute('data-cuqui-ready', 'true');
    root?.setAttribute('data-cuqui-page', geckoPage ?? 'shell');
    if (geckoPage === 'start') document.title = 'Start Page';
    else if (geckoPage === 'theme') document.title = 'Theme Studio';
    else if (geckoPage === 'welcome') document.title = 'Welcome to Cuqui';
    else if (geckoPage === 'reading') document.title = 'Quiet Reader';
  }, [geckoPage]);

  useEffect(() => {
    if (!geckoPage) return;

    let unsubscribe: (() => void) | undefined;
    const attach = () => {
      if (!window.cuquiGecko) return;
      syncFromState(window.cuquiGecko.getState());
      unsubscribe?.();
      unsubscribe = window.cuquiGecko.onStateChange(syncFromState);
    };

    attach();
    window.addEventListener('cuqui-gecko-ready', attach);
    return () => {
      window.removeEventListener('cuqui-gecko-ready', attach);
      unsubscribe?.();
    };
  }, [geckoPage, syncFromState]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-glass', glass);
  }, [themeId, glass]);

  const pushAppearance = useCallback((patch: AppearancePatch) => {
    if (window.cuquiGecko) {
      window.cuquiGecko.setAppearance(patch);
    }
  }, []);

  const handleSelectTheme = useCallback(
    (next: ThemeId) => {
      setThemeId(next);
      pushAppearance({ theme: next });
    },
    [pushAppearance],
  );

  const handleSelectGlass = useCallback(
    (next: GlassDensity) => {
      setGlass(next);
      pushAppearance({ glass: next });
    },
    [pushAppearance],
  );

  const handleSelectShader = useCallback(
    (next: ShaderMood) => {
      setShader(next);
      pushAppearance({ shader: next });
    },
    [pushAppearance],
  );

  const handleSelectLayout = useCallback(
    (next: ChromeLayout) => {
      setLayout(next);
      pushAppearance({ layout: next });
    },
    [pushAppearance],
  );

  const handleToggleShaderPause = useCallback(() => {
    setShaderPaused((prev) => {
      const next = !prev;
      pushAppearance({ shaderPaused: next });
      return next;
    });
  }, [pushAppearance]);

  const toggleLayout = useCallback(() => {
    setLayout((prev) => {
      const next =
        prev === 'compact-top-bar'
          ? 'vertical-sidebar'
          : prev === 'vertical-sidebar'
            ? 'collapsed-sidebar'
            : 'compact-top-bar';
      pushAppearance({ layout: next });
      return next;
    });
  }, [pushAppearance]);

  const cycleTheme = useCallback(() => {
    setThemeId((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      const next = THEMES[(idx + 1) % THEMES.length].id;
      pushAppearance({ theme: next });
      return next;
    });
  }, [pushAppearance]);

  const cycleShader = useCallback(() => {
    setShader((prev) => {
      const idx = SHADER_MOODS.findIndex((m) => m.id === prev);
      const next = SHADER_MOODS[(idx + 1) % SHADER_MOODS.length].id;
      pushAppearance({ shader: next });
      return next;
    });
  }, [pushAppearance]);

  const handleGeckoNavigate = useCallback((target: string) => {
    if (window.cuquiGecko) {
      window.cuquiGecko.navigate(target);
      return;
    }
    if (target === 'cuqui://start') setGeckoPage('start');
    else if (target === 'cuqui://theme') setGeckoPage('theme');
    else if (target === 'cuqui://reading') setGeckoPage('reading');
    else if (target === 'cuqui://welcome') setGeckoPage('welcome');
    else setActiveUrl(target);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (geckoPage) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [geckoPage]);

  if (geckoPage !== null) {
    return (
      <MotionConfig reducedMotion="user">
        <div
          style={{
            position: 'relative',
            width: '100vw',
            height: '100vh',
            overflow: 'hidden',
          }}
        >
          <ShaderBackdrop themeId={themeId} mood={shader} paused={shaderPaused} />

          <main
            style={{
              position: 'relative',
              zIndex: 10,
              width: '100%',
              height: '100%',
              overflow: 'hidden',
            }}
          >
            {geckoPage === 'welcome' && (
              <OnboardingFlow
                themeId={themeId}
                glass={glass}
                shader={shader}
                layout={layout}
                onSelectTheme={handleSelectTheme}
                onSelectGlass={handleSelectGlass}
                onSelectShader={handleSelectShader}
                onSelectLayout={handleSelectLayout}
                onComplete={() => {
                  if (window.cuquiGecko) {
                    window.cuquiGecko.completeOnboarding();
                  } else {
                    setGeckoPage('start');
                  }
                }}
              />
            )}

            {geckoPage === 'theme' && (
              <ThemeStudio
                themeId={themeId}
                glass={glass}
                shader={shader}
                layout={layout}
                shaderPaused={shaderPaused}
                onSelectTheme={handleSelectTheme}
                onSelectGlass={handleSelectGlass}
                onSelectShader={handleSelectShader}
                onSelectLayout={handleSelectLayout}
                onToggleShaderPause={handleToggleShaderPause}
                onReplayOnboarding={() => handleGeckoNavigate('cuqui://welcome')}
                geckoMode
                adblockEnabled={geckoState.adblockEnabled}
                blockedCount={geckoState.blockedCount}
                nativeRustLoaded={geckoState.nativeRustLoaded}
                rustVersion={geckoState.rustVersion}
                idleSleepMs={geckoState.idleSleepMs}
                onToggleAdblock={(enabled) => {
                  setGeckoState((prev) => ({ ...prev, adblockEnabled: enabled }));
                  window.cuquiGecko?.setAdblockEnabled(enabled);
                }}
                onSelectIdleSleepMs={(ms) => {
                  setGeckoState((prev) => ({ ...prev, idleSleepMs: ms }));
                  window.cuquiGecko?.setIdleSleepMs(ms);
                }}
                onSleepBackgroundNow={() => window.cuquiGecko?.sleepBackgroundTabsNow() ?? 0}
                onNavigate={handleGeckoNavigate}
              />
            )}

            {geckoPage === 'reading' && <QuietReader />}

            {geckoPage === 'start' && (
              <StartPage
                activeSpace={formatSpaceLabel(geckoState.activeSpace)}
                onNavigate={handleGeckoNavigate}
                adblockEnabled={geckoState.adblockEnabled}
                blockedCount={geckoState.blockedCount}
                geckoMode
              />
            )}
          </main>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
        <ShaderBackdrop themeId={themeId} mood={shader} paused={shaderPaused} />

        {showOnboarding ? (
          <OnboardingFlow
            themeId={themeId}
            glass={glass}
            shader={shader}
            layout={layout}
            onSelectTheme={handleSelectTheme}
            onSelectGlass={handleSelectGlass}
            onSelectShader={handleSelectShader}
            onSelectLayout={handleSelectLayout}
            onComplete={() => setShowOnboarding(false)}
          />
        ) : (
          <BrowserShell
            themeId={themeId}
            glass={glass}
            shader={shader}
            layout={layout}
            shaderPaused={shaderPaused}
            onSelectTheme={handleSelectTheme}
            onCycleTheme={cycleTheme}
            onSelectGlass={handleSelectGlass}
            onSelectShader={handleSelectShader}
            onCycleShader={cycleShader}
            onToggleLayout={toggleLayout}
            onSelectLayout={handleSelectLayout}
            onToggleShaderPause={handleToggleShaderPause}
            onOpenCommandPalette={() => setPaletteOpen(true)}
            onReplayOnboarding={() => setShowOnboarding(true)}
            activeUrl={activeUrl}
            onNavigate={setActiveUrl}
          />
        )}

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onSelectUrl={(url) => {
            setShowOnboarding(false);
            setActiveUrl(url);
          }}
          onSelectTheme={handleSelectTheme}
          onToggleLayout={toggleLayout}
          onToggleShaderPause={handleToggleShaderPause}
        />
      </div>
    </MotionConfig>
  );
}
export default App;
