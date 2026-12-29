import { flushSync } from 'react-dom';
import { lazy, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ShaderBackdrop } from './components/ShaderBackdrop';
import { StartPage } from './components/StartPage';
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
  shaderForTheme,
  ShaderMood,
  THEMES,
  ThemeId,
} from './data/themes';

const BrowserShell = lazy(() => import('./components/BrowserShell').then(m => ({ default: m.BrowserShell })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then(m => ({ default: m.CommandPalette })));
const OnboardingFlow = lazy(() => import('./components/OnboardingFlow').then(m => ({ default: m.OnboardingFlow })));
const QuietReader = lazy(() => import('./components/QuietReader').then(m => ({ default: m.QuietReader })));
const ThemeStudio = lazy(() => import('./components/ThemeStudio').then(m => ({ default: m.ThemeStudio })));
const WhatsNewPage = lazy(() => import('./components/WhatsNewPage').then(m => ({ default: m.WhatsNewPage })));

function transitionTheme(apply: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-lightweight')) {
    apply();
    return;
  }
  if (document.startViewTransition) {
    document.startViewTransition(() => flushSync(apply));
  } else {
    apply();
    document.getElementById('root')?.animate([{ opacity: .65 }, { opacity: 1 }], { duration: 240 });
  }
}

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
  useEffect(() => {
    document.documentElement.toggleAttribute('data-lightweight', geckoState.lightweight);
  }, [geckoState.lightweight]);

  const [homeCovered, setHomeCovered] = useState(false);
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
    else if (geckoPage === 'whats-new') document.title = "What’s New in Cuqui";
  }, [geckoPage]);

  useLayoutEffect(() => {
    if (!geckoPage) return;

    let unsubscribe: (() => void) | undefined;
    const attach = (event?: Event) => {
      if (!window.cuquiGecko) return;
      // The start page already read this state in its initializer. Subscribe
      // before paint, and resync if the host replaces the bridge.
      if (event || geckoPage !== 'start') syncFromState(window.cuquiGecko.getState());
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

  useLayoutEffect(() => {
    const root = document.documentElement;
    const pureActive = geckoState.pureGlass && (geckoPage === 'theme' || geckoPage === 'start' || geckoPage === 'whats-new');
    const reactiveActive = pureActive && geckoState.reactiveGlass && !geckoState.lightweight;
    const componentsActive = pureActive && geckoState.glassComponents;
    root.toggleAttribute('data-pure-glass', pureActive);
    root.toggleAttribute('data-reactive-glass', reactiveActive);
    root.toggleAttribute('data-glass-components', componentsActive);
    root.style.setProperty('--pure-tint', geckoState.pureTint);
    root.style.setProperty(
      '--pure-blur',
      geckoState.pureBlur === 0
        ? '0px'
        : Math.round(geckoState.pureBlur * 0.85 + geckoState.pureFrost * 0.12) + 'px',
    );
    root.style.setProperty(
      '--pure-surface-alpha',
      geckoState.pureBlur === 0 && geckoState.pureFrost === 0
        ? '0.02'
        : (0.04 + geckoState.pureFrost * 0.0042).toFixed(3),
    );
    const firefoxTheme = geckoState.firefoxTheme;
    const active = Boolean(firefoxTheme?.active || geckoState.customId);
    root.toggleAttribute('data-firefox-theme', active);
    if (!active) return;
    for (const [name, value] of Object.entries(firefoxTheme.palette)) {
      root.style.setProperty(name, value);
    }
    root.style.colorScheme = firefoxTheme.dark ? 'dark' : 'light';
    return () => {
      for (const name of Object.keys(firefoxTheme.palette)) {
        root.style.removeProperty(name);
      }
      root.style.removeProperty('color-scheme');
    };
  }, [geckoState.firefoxTheme, geckoState.customId, geckoState.pureGlass, geckoState.pureFrost, geckoState.pureBlur, geckoState.reactiveGlass, geckoState.glassComponents, geckoState.lightweight, geckoState.pureTint, geckoPage]);

  useEffect(() => {
    const componentsActive =
      geckoState.pureGlass &&
      geckoState.glassComponents &&
      (geckoPage === 'theme' || geckoPage === 'start' || geckoPage === 'whats-new');
    if (!componentsActive) return;

    const syncSlider = (input: HTMLInputElement) => {
      const min = Number(input.min || 0);
      const max = Number(input.max || 100);
      const val = Number(input.value || 0);
      const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
      input.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
    };

    const syncAllSliders = () => {
      document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(syncSlider);
    };

    syncAllSliders();
    const observer = new MutationObserver(syncAllSliders);
    const rootTarget = document.getElementById('root') ?? document.body;
    observer.observe(rootTarget, { childList: true, subtree: true });

    let draggingEl: HTMLElement | null = null;
    const clearDrag = () => {
      if (draggingEl) {
        draggingEl.removeAttribute('data-lg-dragging');
        draggingEl = null;
      }
    };

    const onInput = (ev: Event) => {
      const target = ev.target as HTMLInputElement | null;
      if (target?.matches?.('input[type="range"]')) syncSlider(target);
    };

    const onPointerDown = (ev: PointerEvent) => {
      const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>(
        'input[type="range"], input[type="checkbox"][role="switch"]'
      );
      if (target) {
        clearDrag();
        draggingEl = target;
        draggingEl.setAttribute('data-lg-dragging', 'true');
      }
    };

    let disposed = false;
    let unmountControls: (() => void) | undefined;
    if (!geckoState.lightweight) {
      void import('./lib/liquid-glass/enhanceControls')
        .then(({ mountLiquidGlassControls }) => {
          if (!disposed) unmountControls = mountLiquidGlassControls();
        })
        .catch(() => {});
    }

    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onInput, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', clearDrag, true);
    window.addEventListener('pointercancel', clearDrag, true);
    window.addEventListener('blur', clearDrag);
    return () => {
      disposed = true;
      unmountControls?.();
      observer.disconnect();
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('change', onInput, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', clearDrag, true);
      window.removeEventListener('pointercancel', clearDrag, true);
      window.removeEventListener('blur', clearDrag);
      clearDrag();
    };
  }, [geckoState.pureGlass, geckoState.glassComponents, geckoState.lightweight, geckoPage]);

  useEffect(() => {
    const reactiveActive =
      geckoState.pureGlass &&
      geckoState.reactiveGlass &&
      !geckoState.lightweight &&
      (geckoPage === 'theme' || geckoPage === 'start');
    if (!reactiveActive) return;

    const SELECTOR =
      '.start-tools, .preferences-body > button, .spaces-add-btn, .perf-view-tabs button, .performance-tab-actions button, .update-primary';
    let rafId = 0;
    let pending: PointerEvent | null = null;
    let activeEl: HTMLElement | null = null;

    const clear = () => {
      if (activeEl) {
        activeEl.removeAttribute('data-lg-hover');
        activeEl.style.removeProperty('--lg-x');
        activeEl.style.removeProperty('--lg-y');
        activeEl.style.removeProperty('--lg-nx');
        activeEl.style.removeProperty('--lg-ny');
        activeEl.style.removeProperty('--lg-angle');
        activeEl = null;
      }
    };

    const flush = () => {
      rafId = 0;
      const ev = pending;
      pending = null;
      if (!ev) return;
      const next = (ev.target as HTMLElement | null)?.closest<HTMLElement>(SELECTOR) ?? null;
      if (next !== activeEl) {
        clear();
        activeEl = next;
        if (activeEl) activeEl.setAttribute('data-lg-hover', 'true');
      }
      if (activeEl) {
        const rect = activeEl.getBoundingClientRect();
        const lx = ev.clientX - rect.left;
        const ly = ev.clientY - rect.top;
        const dx = lx - rect.width * 0.5;
        const dy = ly - rect.height * 0.5;
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        const nx = rect.width ? Math.max(-1, Math.min(1, (lx / rect.width) * 2 - 1)) : 0;
        const ny = rect.height ? Math.max(-1, Math.min(1, (ly / rect.height) * 2 - 1)) : 0;
        activeEl.style.setProperty('--lg-x', `${lx.toFixed(1)}px`);
        activeEl.style.setProperty('--lg-y', `${ly.toFixed(1)}px`);
        activeEl.style.setProperty('--lg-nx', nx.toFixed(3));
        activeEl.style.setProperty('--lg-ny', ny.toFixed(3));
        activeEl.style.setProperty('--lg-angle', `${angle.toFixed(1)}deg`);
      }
    };

    const onMove = (ev: PointerEvent) => {
      pending = ev;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };
    const onLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pending = null;
      clear();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      onLeave();
    };
  }, [geckoState.pureGlass, geckoState.reactiveGlass, geckoState.lightweight, geckoPage]);

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-glass', glass);
  }, [themeId, glass]);

  const pushAppearance = useCallback((patch: AppearancePatch) => {
    if (window.cuquiGecko) {
      const { pureGlass, pureFrost, pureBlur, reactiveGlass, glassComponents, compactDensity, themeWebsites, pureTint, liveGlass, glassRadius, frostTint, frostColor, glassFollowTheme } = patch;
      setGeckoState(state => ({
        ...state,
        pureGlass: pureGlass ?? state.pureGlass,
        pureTint: pureTint ?? state.pureTint,
        pureFrost: pureFrost ?? state.pureFrost,
        pureBlur: pureBlur ?? state.pureBlur,
        reactiveGlass: reactiveGlass ?? state.reactiveGlass,
        glassComponents: glassComponents ?? state.glassComponents,
        compactDensity: compactDensity ?? state.compactDensity,
        themeWebsites: themeWebsites ?? state.themeWebsites,
        liveGlass: liveGlass ?? state.liveGlass,
        glassRadius: glassRadius ?? state.glassRadius,
        frostTint: frostTint ?? state.frostTint,
        frostColor: frostColor ?? state.frostColor,
        glassFollowTheme: glassFollowTheme ?? state.glassFollowTheme,
      }));
      window.cuquiGecko.setAppearance(patch);
    }
  }, []);

  const handleSelectTheme = useCallback(
    (next: ThemeId) => {
      transitionTheme(() => {
        const nextShader = shaderForTheme(next, shader);
        setThemeId(next);
        setShader(nextShader);
        pushAppearance({ theme: next, shader: nextShader });
      });
    },
    [pushAppearance, shader],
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
    const idx = THEMES.findIndex(t => t.id === themeId);
    handleSelectTheme(THEMES[(idx + 1) % THEMES.length].id);
  }, [themeId, handleSelectTheme]);

  const cycleShader = useCallback(() => {
    setShader((prev) => {
      const moods = [...SHADER_MOODS, ...(geckoState.effects ?? [])];
      const idx = moods.findIndex((m) => m.id === prev);
      const next = moods[(idx + 1) % moods.length].id;
      pushAppearance({ shader: next });
      return next;
    });
  }, [pushAppearance, geckoState.effects]);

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
    else if (target === 'cuqui://whats-new') setGeckoPage('whats-new');
    else setActiveUrl(target);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (geckoPage || showOnboarding) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [geckoPage, showOnboarding]);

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
          {((geckoPage === 'start' && !geckoState.pureGlass) || geckoPage === 'welcome') &&
            <ShaderBackdrop themeId={themeId} mood={shader} source={geckoState.effects?.find(e => e.id === shader)?.source} paused={geckoPage === 'start' && (homeCovered || shaderPaused || geckoState.lightweight)}
              colors={geckoState.firefoxTheme?.active || geckoState.customId ? geckoState.firefoxTheme.shaderColors : undefined} />}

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
              <OnboardingFlow effects={geckoState.effects}
                themeId={themeId}
                shader={shader}
                layout={layout}
                onSelectTheme={handleSelectTheme}
                onSelectShader={handleSelectShader}
                onSelectLayout={handleSelectLayout}
                onComplete={(sync) => {
                  if (window.cuquiGecko) {
                    window.cuquiGecko.completeOnboarding(sync);
                  } else {
                    setGeckoPage('start');
                  }
                }}
              />
            )}

            {geckoPage === 'theme' && (
              <ThemeStudio
                tabSnap={geckoState.tabSnap}
                smoothScroll={geckoState.smoothScroll}
                showSpaces={geckoState.showSpaces}
                frameless={geckoState.frameless}
                spaces={spaces}
                onChangeSpaces={handleChangeSpaces}
                activeSpace={geckoState.activeSpace}
                onSelectSpace={handleSelectSpace}
                pureGlass={geckoState.pureGlass}
                pureFrost={geckoState.pureFrost}
                pureBlur={geckoState.pureBlur}
                reactiveGlass={geckoState.reactiveGlass}
                glassComponents={geckoState.glassComponents}
                pureTint={geckoState.pureTint}
                liveGlass={geckoState.liveGlass}
                glassRadius={geckoState.glassRadius}
                glassFollowTheme={geckoState.glassFollowTheme}
                frostColor={geckoState.frostColor}
                frostTint={geckoState.frostTint}
                windows={geckoState.windows}
                effects={geckoState.effects}
                savedThemes={geckoState.savedThemes}
                customId={geckoState.customId}
                firefoxTheme={geckoState.firefoxTheme}
                lightweight={geckoState.lightweight}
                preferCuquiTheme={geckoState.preferCuquiTheme}
                themeWebsites={geckoState.themeWebsites}
                onAppearance={patch => patch.theme || patch.preferCuquiTheme !== undefined ? transitionTheme(() => pushAppearance(patch)) : pushAppearance(patch)}
                themeId={themeId}
                shader={shader}
                layout={layout}
                compactDensity={geckoState.compactDensity}
                shaderPaused={shaderPaused}
                onSelectTheme={handleSelectTheme}
                onSelectShader={handleSelectShader}
                onSelectLayout={handleSelectLayout}
                onToggleShaderPause={handleToggleShaderPause}
                onReplayOnboarding={() => handleGeckoNavigate('cuqui://welcome')}
                geckoMode
                nativeRustLoaded={geckoState.nativeRustLoaded}
                rustVersion={geckoState.rustVersion}
                unlockify={geckoState.unlockify}
                spotifyAdBlock={geckoState.spotifyAdBlock}
                inertiaScroll={geckoState.inertiaScroll}
                inertiaGlide={geckoState.inertiaGlide}
                behindTheOverlay={geckoState.behindTheOverlay}
                idleSleepMs={geckoState.idleSleepMs}
                onSelectIdleSleepMs={(ms) => {
                  setGeckoState((prev) => ({ ...prev, idleSleepMs: ms }));
                  window.cuquiGecko?.setIdleSleepMs(ms);
                }}
                startOptions={geckoState.startOptions}
                onChangeStartOptions={(json) => {
                  setGeckoState((prev) => ({ ...prev, startOptions: json }));
                  if (window.cuquiGecko) {
                    window.cuquiGecko.setStartOptions(json);
                  } else {
                    try {
                      writeStoredJson('cuqui.startOptions', JSON.parse(json));
                    } catch {
                      // Ignore malformed preview JSON.
                    }
                  }
                }}
                quickSearchOptions={geckoState.quickSearchOptions}
                onChangeQuickSearchOptions={(json) => {
                  setGeckoState((prev) => ({ ...prev, quickSearchOptions: json }));
                  if (window.cuquiGecko?.setQuickSearchOptions) {
                    window.cuquiGecko.setQuickSearchOptions(json);
                  } else {
                    try {
                      writeStoredJson('cuqui.quickSearch', JSON.parse(json));
                    } catch {
                      // Ignore malformed preview JSON.
                    }
                  }
                }}
                onNavigate={handleGeckoNavigate}
              />
            )}

            {geckoPage === 'reading' && <QuietReader />}

            {geckoPage === 'whats-new' && (
              <WhatsNewPage onNavigate={handleGeckoNavigate} geckoMode />
            )}

            {geckoPage === 'start' && (
              <StartPage
                onCover={setHomeCovered}
                themeId={themeId}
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
        <ShaderBackdrop themeId={themeId} mood={shader} source={geckoState.effects?.find(e => e.id === shader)?.source} paused={shaderPaused} />

        {showOnboarding ? (
          <OnboardingFlow effects={geckoState.effects}
            themeId={themeId}
            shader={shader}
            layout={layout}
            onSelectTheme={handleSelectTheme}
            onSelectShader={handleSelectShader}
            onSelectLayout={handleSelectLayout}
            onComplete={() => setShowOnboarding(false)}
          />
        ) : (
          <BrowserShell
            themeId={themeId}
            shader={shader}
            layout={layout}
            shaderPaused={shaderPaused}
            spaces={spaces}
            shortcuts={shortcuts}
            onChangeSpaces={handleChangeSpaces}
            onChangeShortcuts={handleChangeShortcuts}
            onSelectTheme={handleSelectTheme}
            onCycleTheme={cycleTheme}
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
          open={!showOnboarding && paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onSelectUrl={(url) => {
            if (showOnboarding) return;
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
