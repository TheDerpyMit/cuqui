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
  GeckoPageMode,
  getGeckoPageMode,
} from './bridge/gecko';
import {
  CuquiSpace,
  DEFAULT_SPACES,
  normalizeShortcuts,
  normalizeSpaces,
  QuickShortcut,
  readStoredJson,
  SHORTCUTS_STORAGE_KEY,
  SPACES_STORAGE_KEY,
  writeStoredJson,
} from './data/customize';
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
  const [spaces, setSpaces] = useState<CuquiSpace[]>(() => {
    if (Array.isArray(geckoState.spaces) && geckoState.spaces.length > 0) {
      return normalizeSpaces(geckoState.spaces);
    }
    return normalizeSpaces(readStoredJson(SPACES_STORAGE_KEY, DEFAULT_SPACES));
  });
  const [shortcuts, setShortcuts] = useState<QuickShortcut[]>(() => {
    if (Array.isArray(geckoState.shortcuts)) {
      return normalizeShortcuts(geckoState.shortcuts);
    }
    return normalizeShortcuts(readStoredJson(SHORTCUTS_STORAGE_KEY, []));
  });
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
    if (Array.isArray(next.spaces) && next.spaces.length > 0) {
      setSpaces(normalizeSpaces(next.spaces));
    }
    if (Array.isArray(next.shortcuts)) {
      setShortcuts(normalizeShortcuts(next.shortcuts));
    }
  }, []);

  useEffect(() => {
    const root = document.getElementById('root');
    root?.setAttribute('data-cuqui-ready', 'true');
    root?.setAttribute('data-cuqui-page', geckoPage ?? 'shell');
    if (geckoPage === 'start') document.title = 'Start Page';
    else if (geckoPage === 'theme') document.title = 'Cuqui Settings';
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

  const customTheme = geckoState.customThemes?.find(item => item.id === geckoState.customThemeId);

  useEffect(() => {
    const root = document.documentElement;
    if (customTheme) {
      root.style.setProperty('--accent-primary', customTheme.accent);
    } else {
      root.style.removeProperty('--accent-primary');
    }
  }, [customTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const palette = geckoState.nativePalette;
    if (!palette) return;
    const values = {
      '--bg-canvas': palette.canvas,
      '--bg-canvas-mid': palette.middle,
      '--bg-canvas-glow': palette.middle,
      '--accent-primary': palette.accent,
      '--accent-soft': `color-mix(in srgb, ${palette.accent} 18%, transparent)`,
      '--setup-ink': palette.ink,
      '--bg-surface': palette.field,
    };
    for (const [key, value] of Object.entries(values)) root.style.setProperty(key, value);
    root.style.colorScheme = palette.scheme;
    return () => {
      for (const key of Object.keys(values)) root.style.removeProperty(key);
      root.style.removeProperty('color-scheme');
    };
  }, [geckoState.nativePalette]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-glass', glass);
  }, [themeId, glass]);

  const pushAppearance = useCallback((patch: AppearancePatch) => {
    if (window.cuquiGecko) {
      const { windowTransparency, frostTint, frostColor, frostClarity } = patch;
      setGeckoState(state => ({
        ...state,
        windowTransparency: windowTransparency ?? state.windowTransparency,
        frostTint: frostTint ?? state.frostTint,
        frostColor: frostColor ?? state.frostColor,
        frostClarity: frostClarity ?? state.frostClarity,
      }));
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

  const handleChangeSpaces = useCallback((next: CuquiSpace[]) => {
    const normalized = normalizeSpaces(next);
    setSpaces(normalized);
    if (window.cuquiGecko) {
      window.cuquiGecko.setSpaces(normalized);
      return;
    }
    writeStoredJson(SPACES_STORAGE_KEY, normalized);
  }, []);

  const handleChangeShortcuts = useCallback((next: QuickShortcut[]) => {
    const normalized = normalizeShortcuts(next);
    setShortcuts(normalized);
    if (window.cuquiGecko) {
      window.cuquiGecko.setShortcuts(normalized);
      return;
    }
    writeStoredJson(SHORTCUTS_STORAGE_KEY, normalized);
  }, []);

  const handleSelectSpace = useCallback((spaceId: string) => {
    if (window.cuquiGecko) {
      window.cuquiGecko.switchSpace(spaceId);
      return;
    }
    setGeckoState((prev) => ({ ...prev, activeSpace: spaceId }));
  }, []);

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
          {(geckoPage === 'start' || geckoPage === 'welcome') &&
            <ShaderBackdrop themeId={themeId} mood={shader} paused={shaderPaused} colors={geckoState.nativePalette
              ? [geckoState.nativePalette.canvas, geckoState.nativePalette.middle, geckoState.nativePalette.field, geckoState.nativePalette.accent]
              : customTheme?.colors} />}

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
                isDefaultBrowser={geckoState.isDefaultBrowser}
                onSetDefaultBrowser={() => window.cuquiGecko?.setDefaultBrowser()}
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
                showSpaces={geckoState.showSpaces}
                frameless={geckoState.frameless}
                autoHide={geckoState.autoHide}
                spaces={spaces}
                onChangeSpaces={handleChangeSpaces}
                activeSpace={geckoState.activeSpace}
                onSelectSpace={handleSelectSpace}
                backdrop={geckoState.backdrop}
                windowTransparency={geckoState.windowTransparency}
                frostClarity={geckoState.frostClarity}
                frostColor={geckoState.frostColor}
                frostTint={geckoState.frostTint}
                windows={geckoState.windows}
                onAppearance={pushAppearance}
                glass={glass}
                shader={shader}
                layout={layout}
                shaderPaused={shaderPaused}
                onSelectGlass={handleSelectGlass}
                onSelectShader={handleSelectShader}
                onSelectLayout={handleSelectLayout}
                onToggleShaderPause={handleToggleShaderPause}
                onReplayOnboarding={() => handleGeckoNavigate('cuqui://welcome')}
                geckoMode
                nativeRustLoaded={geckoState.nativeRustLoaded}
                rustVersion={geckoState.rustVersion}
                idleSleepMs={geckoState.idleSleepMs}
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
                startOptions={geckoState.startOptions}
                activeSpace={geckoState.activeSpace}
                spaces={spaces}
                shortcuts={shortcuts}
                onSelectSpace={handleSelectSpace}
                onChangeSpaces={handleChangeSpaces}
                onChangeShortcuts={handleChangeShortcuts}
                onNavigate={handleGeckoNavigate}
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
            isDefaultBrowser={false}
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
            spaces={spaces}
            shortcuts={shortcuts}
            onChangeSpaces={handleChangeSpaces}
            onChangeShortcuts={handleChangeShortcuts}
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
