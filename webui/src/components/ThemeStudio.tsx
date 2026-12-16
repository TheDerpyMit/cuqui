import { useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import type { AppearancePatch, FirefoxThemeState } from '../bridge/gecko';
import { UpdateSettings } from './UpdateSettings';
import { KeyboardSoundSettings } from './KeyboardSoundSettings';
import {
  ChromeLayout,
  GLASS_DENSITIES,
  GlassDensity,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  searchBarCharacters,
  ThemeId,
} from '../data/themes';

import { SpaceSettings, type SpaceProps } from './SpaceSettings';
import { ResourcePanel } from './ResourcePanel';

interface ThemeStudioProps extends SpaceProps {
  frameless?: boolean;
  autoHide?: boolean;
  themeId?: ThemeId;
  onSelectTheme?: (id: ThemeId) => void;
  glass: GlassDensity;
  shader: ShaderMood;
  layout: ChromeLayout;
  shaderPaused: boolean;
  onSelectGlass: (g: GlassDensity) => void;
  onSelectShader: (s: ShaderMood) => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onToggleShaderPause: () => void;
  onReplayOnboarding: () => void;
  geckoMode?: boolean;
  smoothScroll?: boolean;
  showSpaces?: boolean;
  backdrop?: AppearancePatch['backdrop'];
  windowTransparency?: number;
  frostClarity?: boolean;
  frostColor?: string;
  frostTint?: number;
  windows?: boolean;
  preferCuquiTheme?: boolean;
  firefoxTheme?: FirefoxThemeState;
  lightweight?: boolean;
  onAppearance?: (patch: AppearancePatch) => void;
  nativeRustLoaded?: boolean;
  rustVersion?: string;
  idleSleepMs?: number;
  onSelectIdleSleepMs?: (ms: number) => void;
  onSleepBackgroundNow?: () => Promise<number>;
  onNavigate?: (url: string) => void;
}

const SLEEP_OPTIONS: { label: string; ms: number }[] = [
  { label: '1 min', ms: 60_000 },
  { label: '5 min', ms: 300_000 },
  { label: '15 min', ms: 900_000 },
  { label: 'Never', ms: 0 },
];

export function ThemeStudio({
  themeId = 'midnight-atlas',
  onSelectTheme,
  glass,
  shader,
  layout,
  shaderPaused,
  onSelectGlass,
  onSelectShader,
  onSelectLayout,
  onToggleShaderPause,
  onReplayOnboarding,
  spaces, activeSpace, onSelectSpace, onChangeSpaces, frameless, autoHide,
  lightweight = false, smoothScroll = true, showSpaces, backdrop, windowTransparency = 84, frostClarity = false, frostColor = "#8796ab", frostTint = 16, windows, onAppearance,
  firefoxTheme, preferCuquiTheme = true,
  nativeRustLoaded = false,
  rustVersion = 'cuqui-core 0.1.0',
  idleSleepMs = 300_000,
  onSelectIdleSleepMs,
  onSleepBackgroundNow,
  onNavigate,
}: ThemeStudioProps) {
  const [sleepFeedback, setSleepFeedback] = useState<string | null>(null);

  const [sleepWorking, setSleepWorking] = useState(false);
  const handleSleepNow = async () => {
    if (!onSleepBackgroundNow || sleepWorking) return;
    setSleepWorking(true);
    setSleepFeedback('Checking background tabs for playing media...');
    try {
      const count = await onSleepBackgroundNow();
      setSleepFeedback(count > 0 ? `Slept ${count} idle tab${count === 1 ? '' : 's'}` : 'No eligible idle tabs. Playing media stays active.');
    } catch {
      setSleepFeedback('Could not check background tabs.');
    } finally {
      setSleepWorking(false);
    }
  };

  return (
    <div className="preferences">
      <div className="preferences-body">
        <h1><img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="" width="54" height="54" />Cuqui settings</h1>
        <h2>Appearance</h2>
        {onNavigate && <button onClick={() => onNavigate('about:addons')}>
          Manage Firefox themes <ArrowUpRight size={16} />
        </button>}
        {onAppearance && <label>
          <span>Use Cuqui theme throughout<small>Apply Cuqui colors across browser controls and internal pages, overriding the Firefox theme.</small></span>
          <input type="checkbox" role="switch" checked={preferCuquiTheme}
            onChange={event => onAppearance({ preferCuquiTheme: event.target.checked })} />
        </label>}
        {firefoxTheme?.active ? (
          <p className="theme-override-note" role="status">
            <strong>{firefoxTheme.name}</strong> is active. Turn on the Cuqui override to use Cuqui presets.
          </p>
        ) : (
          <div className="theme-groups">
            {[false, true].map(characters => (
              <section key={String(characters)} aria-label={characters ? 'Character themes' : 'Cuqui themes'}>
                {characters && <h3 className="character-themes-heading">Character themes</h3>}
                <div className="theme-options">
                  {THEMES.filter(theme => !!searchBarCharacters[theme.id] === characters).map(theme => (
                    <button key={theme.id} title={theme.name} aria-pressed={theme.id === themeId}
                      onClick={() => onSelectTheme?.(theme.id)}>
                      <span className="theme-preview" style={{ background: theme.previewBg }}>
                        <span style={{ background: theme.previewSidebar }} />
                        <span style={{ background: theme.previewViewport }} />
                        {theme.id === themeId && <Check size={16} style={{ color: theme.previewInk }} />}
                      </span>
                      {characters ? theme.name : theme.shortName}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
        <label>Tab layout
          <select value={layout} onChange={e => onSelectLayout(e.target.value as ChromeLayout)}>
            <option value="compact-top-bar">Top bar</option>
            <option value="vertical-sidebar">Sidebar</option>
            <option value="collapsed-sidebar">Compact sidebar</option>
          </select>
        </label>
        {onAppearance && <>
          <label>Frameless mode (Ctrl + Alt + F)
            <input type="checkbox" role="switch" checked={frameless}
              onChange={e => onAppearance({ frameless: e.target.checked })} />
          </label>
          <label>Auto-hide toolbars
            <input type="checkbox" role="switch" checked={autoHide}
              onChange={e => onAppearance({ autoHide: e.target.checked })} />
          </label>
        </>}
        {onAppearance && <label>Smooth scrolling
          <input type="checkbox" role="switch" checked={smoothScroll}
            onChange={e => onAppearance({ smoothScroll: e.target.checked })} />
        </label>}
        {onAppearance && <label><span>Show Spaces in the toolbar<small>Ctrl + ← / → switches Spaces. Ctrl + 1–6 selects a Space instead of a tab.</small></span>
          <input type="checkbox" role="switch" checked={showSpaces}
            onChange={e => onAppearance({ showSpaces: e.target.checked })} />
        </label>}
        {windows && onAppearance && <label>
          <span>Window theme<small>Requires Windows transparency effects.</small></span>
          <select value={backdrop} onChange={e => onAppearance({
            backdrop: e.target.value as AppearancePatch['backdrop'],
          })}>
            <option value="solid">Solid</option>
            <option value="frost">Frosted glass</option>
            <option value="clear">Pure transparency</option>
          </select>
        </label>}
        {windows && onAppearance && backdrop === 'frost' && <>
          <label>
            <span>Frost clarity<small>Switch between Windows Acrylic blur and clear glass.</small></span>
            <span className="window-transparency-control">
              <input type="range" min={0} max={1} value={Number(frostClarity)}
                aria-label="Frost clarity" aria-valuetext={frostClarity ? 'Clear' : 'Frosted'}
                onChange={e => onAppearance({ frostClarity: e.target.valueAsNumber === 1 })} />
              <span aria-hidden="true">{frostClarity ? 'Clear' : 'Frosted'}</span>
            </span>
          </label>
          <label>Frost tint color
            <input type="color" value={frostColor} onChange={e => onAppearance({ frostColor: e.target.value })} />
          </label>
          <label>Frost tint strength
            <span className="window-transparency-control">
              <input type="range" min={0} max={100} value={frostTint} aria-label="Frost tint strength"
                onChange={e => onAppearance({ frostTint: e.target.valueAsNumber })} />
              <span aria-hidden="true">{frostTint}%</span>
            </span>
          </label>
        </>}
        {windows && onAppearance && backdrop === 'clear' && (
          <label>
            <span>Window transparency<small>Adjust how much shows through the frame.</small></span>
            <span className="window-transparency-control">
              <input type="range" min={0} max={100} value={windowTransparency}
                aria-label="Window transparency" aria-valuetext={`${windowTransparency}%`}
                onChange={e => onAppearance({ windowTransparency: e.target.valueAsNumber })} />
              <span aria-hidden="true">{windowTransparency}%</span>
            </span>
          </label>
        )}
        <label>Glass finish
          <select value={glass} onChange={e => onSelectGlass(e.target.value as GlassDensity)}>
            {GLASS_DENSITIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {showSpaces && <SpaceSettings {...{spaces, activeSpace, onSelectSpace, onChangeSpaces}} />}
        <h2>New tab</h2>
        <label>Background
          <select value={shader} onChange={e => onSelectShader(e.target.value as ShaderMood)}>
            {SHADER_MOODS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label><span>Animate background{lightweight && <small>Paused by lightweight mode</small>}</span>
          <input type="checkbox" role="switch" disabled={lightweight} checked={!lightweight && !shaderPaused} onChange={onToggleShaderPause} />
        </label>
        {onSelectIdleSleepMs && <>
          <h2>Performance</h2>
          {onAppearance && <label>
            <span>Lightweight mode<small>Use a static background and reduce blur to save GPU work.</small></span>
            <input type="checkbox" role="switch" checked={lightweight}
              onChange={event => onAppearance({ lightweight: event.target.checked })} />
          </label>}
          <ResourcePanel windows={windows} />
          <label>Sleep inactive tabs after
            <select value={idleSleepMs} onChange={e => onSelectIdleSleepMs(Number(e.target.value))}>
              {SLEEP_OPTIONS.map(item => <option key={item.ms} value={item.ms}>{item.label}</option>)}
            </select>
          </label>
          <button disabled={sleepWorking} onClick={() => void handleSleepNow()}>{sleepWorking ? "Checking tabs..." : "Sleep background tabs now"}</button>
          <small role="status">{sleepFeedback}</small>
        </>}
        <KeyboardSoundSettings />
        <UpdateSettings windows={!!windows} />
        <h2>Browser</h2>
        {onNavigate && <button onClick={() => onNavigate('about:preferences')}>
          General settings <ArrowUpRight size={16} />
        </button>}
        <button onClick={onReplayOnboarding}>Run setup again <ArrowUpRight size={16} /></button>
        <small>{rustVersion} ? {nativeRustLoaded ? 'Native engine loaded' : 'Preview'}</small>
      </div>
    </div>
  );
}
