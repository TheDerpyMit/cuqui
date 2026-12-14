import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserShell } from './components/BrowserShell';
import { CommandPalette } from './components/CommandPalette';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ShaderBackdrop } from './components/ShaderBackdrop';
import {
  ChromeLayout,
  GlassDensity,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  ThemeId,
} from './data/themes';

export function App() {
  const [themeId, setThemeId] = useState<ThemeId>('midnight-atlas');
  const [glass, setGlass] = useState<GlassDensity>('crystal');
  const [shader, setShader] = useState<ShaderMood>('calm-mesh');
  const [layout, setLayout] = useState<ChromeLayout>('compact-top-bar');
  const [shaderPaused, setShaderPaused] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeUrl, setActiveUrl] = useState('cuqui://start');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    document.documentElement.setAttribute('data-glass', glass);
  }, [themeId, glass]);

  const toggleLayout = useCallback(() => {
    setLayout((prev) => {
      if (prev === 'compact-top-bar') return 'vertical-sidebar';
      if (prev === 'vertical-sidebar') return 'collapsed-sidebar';
      return 'compact-top-bar';
    });
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeId((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      return THEMES[(idx + 1) % THEMES.length].id;
    });
  }, []);

  const cycleShader = useCallback(() => {
    setShader((prev) => {
      const idx = SHADER_MOODS.findIndex((m) => m.id === prev);
      return SHADER_MOODS[(idx + 1) % SHADER_MOODS.length].id;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
            onSelectTheme={setThemeId}
            onSelectGlass={setGlass}
            onSelectShader={setShader}
            onSelectLayout={setLayout}
            onComplete={() => setShowOnboarding(false)}
          />
        ) : (
          <BrowserShell
            themeId={themeId}
            glass={glass}
            shader={shader}
            layout={layout}
            shaderPaused={shaderPaused}
            onSelectTheme={setThemeId}
            onCycleTheme={cycleTheme}
            onSelectGlass={setGlass}
            onSelectShader={setShader}
            onCycleShader={cycleShader}
            onToggleLayout={toggleLayout}
            onSelectLayout={setLayout}
            onToggleShaderPause={() => setShaderPaused((p) => !p)}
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
          onSelectTheme={setThemeId}
          onToggleLayout={toggleLayout}
          onToggleShaderPause={() => setShaderPaused((p) => !p)}
        />
      </div>
    </MotionConfig>
  );
}
export default App;
