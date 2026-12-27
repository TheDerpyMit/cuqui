import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Plus, Palette, PanelTop, House, Layers, Gauge, Search, Volume2, Download, SlidersHorizontal, Settings, ChevronRight } from 'lucide-react';
import type { AppearancePatch, FirefoxThemeState, SavedTheme } from '../bridge/gecko';
import { CustomActions, EffectGallery } from './Effects';
import { LayoutPicker, DensityPicker, GlassPreview } from './WindowPreviews';
import { CustomizationFileActions } from './CustomizationFileActions';
import { CursorSettings } from './CursorSettings';
import { UpdateSettings } from './UpdateSettings';
import { KeyboardSoundSettings } from './KeyboardSoundSettings';
import {
  ChromeLayout,
  type SavedEffect,
  ShaderMood,
  THEMES,
  ThemeId,
} from '../data/themes';

import { SpaceSettings, type SpaceProps } from './SpaceSettings';
import { ResourcePanel } from './ResourcePanel';
import { QuickSearchSettings } from './QuickSearchSettings';

interface ThemeStudioProps extends SpaceProps {
  frameless?: boolean;
  savedThemes?: SavedTheme[];
  customId?: string;
  themeId?: ThemeId;
  onSelectTheme?: (id: ThemeId) => void;
  effects?: SavedEffect[];
  shader: ShaderMood;
  layout: ChromeLayout;
  compactDensity?: boolean;
  shaderPaused: boolean;
  onSelectShader: (s: ShaderMood) => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onToggleShaderPause: () => void;
  onReplayOnboarding: () => void;
  geckoMode?: boolean;
  tabSnap?: boolean;
  smoothScroll?: boolean;
  showSpaces?: boolean;
  pureGlass?: boolean;
  pureFrost?: number;
  pureBlur?: number;
  reactiveGlass?: boolean;
  glassComponents?: boolean;
  pureTint?: string;
  liveGlass?: AppearancePatch['liveGlass'];
  glassRadius?: number;
  glassFollowTheme?: boolean;
  frostColor?: string;
  frostTint?: number;
  windows?: boolean;
  preferCuquiTheme?: boolean;
  themeWebsites?: boolean;
  firefoxTheme?: FirefoxThemeState;
  lightweight?: boolean;
  onAppearance?: (patch: AppearancePatch) => void;
  nativeRustLoaded?: boolean;
  rustVersion?: string;
  unlockify?: boolean;
  spotifyAdBlock?: boolean;
  inertiaScroll?: boolean;
  inertiaGlide?: 'slow' | 'medium' | 'long';
  behindTheOverlay?: boolean;
  idleSleepMs?: number;
  onSelectIdleSleepMs?: (ms: number) => void;
  startOptions?: string;
  onChangeStartOptions?: (json: string) => void;
  quickSearchOptions?: string;
  onChangeQuickSearchOptions?: (json: string) => void;
  onNavigate?: (url: string) => void;
}


const CATEGORIES = [
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Personalization' },
  { id: 'layout', label: 'Layout & window', icon: PanelTop, group: 'Personalization' },
  { id: 'new-tab', label: 'New tab', icon: House, group: 'Personalization' },
  { id: 'spaces', label: 'Spaces', icon: Layers, group: 'Personalization' },
  { id: 'quick-search', label: 'Quick search', icon: Search, group: 'Personalization' },
  { id: 'sounds', label: 'Sounds', icon: Volume2, group: 'Personalization' },
  { id: 'performance', label: 'Performance', icon: Gauge, group: 'Browser' },
  { id: 'tweaks', label: 'Tweaks', icon: SlidersHorizontal, group: 'Browser' },
  { id: 'updates', label: 'Updates', icon: Download, group: 'Browser' },
  { id: 'browser', label: 'General & privacy', icon: Settings, group: 'Browser' },
] as const;
type CategoryId = (typeof CATEGORIES)[number]['id'];

function readCategory(): CategoryId {
  const hash = window.location.hash.slice(1);
  return CATEGORIES.find(item => item.id === hash)?.id ?? 'appearance';
}

const ATTRIBUTIONS = [
  {
    name: 'Mozilla Firefox & Gecko',
    role: 'Browser rendering engine, native tab strip, split view, tab groups, and security architecture.',
    license: 'MPL-2.0',
    url: 'https://www.mozilla.org/en-US/MPL/2.0/',
  },
  {
    name: 'Torii',
    role: 'New Tab layout model, widget rendering, and storage adapters adapted for Cuqui.',
    license: 'MIT',
    url: 'https://github.com/dvmnum/torii',
  },
  {
    name: 'GridStack',
    role: 'Drag-and-drop responsive grid engine powering New Tab widget placement.',
    license: 'MIT',
    url: 'https://gridstackjs.com/',
  },
  {
    name: 'Rust & windows-rs',
    role: 'Native FFI core (cuqui-core, cuqui-ffi) and Windows Composition desktop backdrop.',
    license: 'MIT / Apache-2.0',
    url: 'https://github.com/microsoft/windows-rs',
  },
  {
    name: 'bilalgursen/liquid-glass',
    role: 'WebGL2 optical refraction control engine, hybrid glass surface calibration, and smooth glass component patterns.',
    license: 'MIT',
    url: 'https://github.com/bilalgursen/liquid-glass',
  },
  {
    name: 'rust-glass',
    role: 'Optical Liquid Glass tone calibration and desktop glass reference.',
    license: 'MIT / Apache-2.0',
    url: 'https://github.com/MasterKPG/rust-glass',
  },
  {
    name: 'React & Vite',
    role: 'Cuqui WebUI interface framework and production bundling toolchain.',
    license: 'MIT',
    url: 'https://react.dev/',
  },
  {
    name: 'Paper Shaders',
    role: 'Ambient GPU WebGL shader backdrops for Cuqui themes.',
    license: 'MIT',
    url: 'https://github.com/paper-design/shaders',
  },
  {
    name: 'Lucide Icons',
    role: 'Interface iconography across Settings, Start Page, and browser chrome.',
    license: 'ISC',
    url: 'https://lucide.dev/',
  },
  {
    name: 'Motion',
    role: 'Fluid UI animations and reduced-motion accessibility primitives.',
    license: 'MIT',
    url: 'https://motion.dev/',
  },
  {
    name: 'Color.js',
    role: 'Perceptual color space and contrast calculations for Cuqui themes.',
    license: 'MIT',
    url: 'https://colorjs.io/',
  },
  {
    name: 'Google Fonts',
    role: 'Bundled Inter, League Spartan, Montserrat, Playfair Display, Roboto Mono, and Italianno typefaces.',
    license: 'OFL-1.1',
    url: 'https://fonts.google.com/',
  },
] as const;

export function ThemeStudio({
  themeId = 'midnight-atlas',
  onSelectTheme,
  shader, effects,
  layout,
  compactDensity = false,
  shaderPaused,
  onSelectShader,
  onSelectLayout,
  onToggleShaderPause,
  onReplayOnboarding,
  geckoMode = false,
  spaces, activeSpace, onSelectSpace, onChangeSpaces, frameless,
  lightweight = false, tabSnap = true, smoothScroll = true, showSpaces, pureGlass = false, pureFrost = 35, pureBlur = 14, reactiveGlass = true, glassComponents = true, pureTint = '#101116', liveGlass, glassRadius = 14, glassFollowTheme = true, frostColor = "#8796ab", frostTint = 16, windows, onAppearance,
  firefoxTheme, preferCuquiTheme = true, themeWebsites = true, savedThemes = [], customId,
  nativeRustLoaded = false,
  rustVersion = 'cuqui-core 0.1.0',
  unlockify = false,
  spotifyAdBlock = false,
  inertiaScroll = false,
  inertiaGlide = 'medium',
  behindTheOverlay = false,
  idleSleepMs = 300_000,
  onSelectIdleSleepMs,
  startOptions = '{}',
  onChangeStartOptions,
  quickSearchOptions = '{}',
  onChangeQuickSearchOptions,
  onNavigate,
}: ThemeStudioProps) {
  const parsedStartOptions = (() => {
    try {
      const parsed = JSON.parse(startOptions || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  })() as { showCustomizeButton?: boolean; showSettingsButton?: boolean; [key: string]: unknown };
  const showCustomizeButton = parsedStartOptions.showCustomizeButton !== false;
  const showSettingsButton = parsedStartOptions.showSettingsButton !== false;
  const updateStartOption = (patch: { showCustomizeButton?: boolean; showSettingsButton?: boolean }) => {
    const next = JSON.stringify({ ...parsedStartOptions, ...patch });
    onChangeStartOptions?.(next);
  };
  const selectedTheme = savedThemes.find(t => t.id === customId);
  const [selected, setSelected] = useState<CategoryId>(() => geckoMode ? readCategory() : 'appearance');
  const [overlayBusy, setOverlayBusy] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const categories = CATEGORIES.filter(item => {
    if (item.id === 'spaces') return !!onChangeSpaces;
    if (item.id === 'performance') return !!onSelectIdleSleepMs;
    if (item.id === 'sounds' || item.id === 'updates' || item.id === 'tweaks') return geckoMode;
    return true;
  });
  const category = categories.find(item => item.id === selected) ?? categories[0];
  useEffect(() => {
    if (!geckoMode) return;
    const sync = () => {
      setSelected(readCategory());
      if (window.location.hash === '#cursors') {
        window.requestAnimationFrame(() => {
          if (window.location.hash === '#cursors') content.current?.querySelector('.cursor-settings')?.scrollIntoView({ block: 'start' });
        });
      } else if (content.current) content.current.scrollTop = 0;
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [geckoMode]);
  useLayoutEffect(() => { if (!content.current) return;
    if (window.location.hash === '#cursors') content.current.querySelector('.cursor-settings')?.scrollIntoView({ block: 'start' });
    else content.current.scrollTop = 0;
  }, [category.id]);

  const selectCategory = (id: CategoryId) => {
    setSelected(id);
    if (geckoMode && window.location.hash !== '#' + id) window.history.pushState(null, '', '#' + id);
  };

  return (
    <div className="preferences settings-layout">
      <aside className="settings-sidebar">
        <div className="settings-brand">
          <img src={'./cuqui-icon.png'} alt="" width="36" height="36" />
          <span>Cuqui <strong>Settings</strong></span>
        </div>
        <nav aria-label="Settings categories" className="settings-nav">
          {['Personalization', 'Browser'].map(group => (
            <div className="settings-nav-group" key={group}>
              <span className="settings-nav-label">{group}</span>
              {categories.filter(item => item.group === group).map(item => (
                <button type="button" key={item.id} data-settings-category={item.id}
                  aria-current={category.id === item.id ? 'page' : undefined}
                  onClick={() => selectCategory(item.id)}>
                  <item.icon size={18} strokeWidth={1.7} aria-hidden="true" />
                  <span>{item.label}</span><ChevronRight size={14} className="settings-nav-chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="settings-content" ref={content}>
      <section className="preferences-body" key={category.id} aria-labelledby={category.id}>
        <header className="settings-heading">
          <h1 id={category.id}>{category.label}</h1>
        </header>

        {category.id === 'appearance' && <>
        {onNavigate && <button onClick={() => onNavigate('about:addons')}>
          Manage Firefox themes <ArrowUpRight size={16} />
        </button>}
        {onAppearance && <label>
          <span>Use Cuqui theme throughout<small>Apply Cuqui colors across browser controls and internal pages, overriding the Firefox theme.</small></span>
          <input type="checkbox" role="switch" checked={preferCuquiTheme}
            onChange={event => onAppearance({ preferCuquiTheme: event.target.checked })} />
        </label>}
        {onAppearance && !firefoxTheme?.active && <label>
          <span>
            <span className="settings-label-head">
              Match supported websites to theme
              <span className="settings-beta-tag">Beta</span>
            </span>
            <small>Tint supported sites (YouTube, GitHub, Reddit, Wikipedia, ChatGPT, Claude, Discord, Twitch, Spotify, DuckDuckGo) to match your active Cuqui theme without clashing with opposite light/dark modes.</small>
          </span>
          <input type="checkbox" role="switch" checked={themeWebsites}
            onChange={event => onAppearance({ themeWebsites: event.target.checked })} />
        </label>}
        {firefoxTheme?.active ? (
          <p className="theme-override-note" role="status">
            <strong>{firefoxTheme.name}</strong> is active. Turn on the Cuqui override to use Cuqui presets.
          </p>
        ) : (
          <div className="theme-groups">
            {[false, true].map(signature => (
              <section key={String(signature)} aria-label={signature ? 'Signature Themes' : 'Cuqui themes'}>
                {signature && <h3 className="signature-themes-heading">Signature Themes</h3>}
                <div className={signature ? "theme-options signature-options" : "theme-options"}>
                  {THEMES.filter(theme => !!theme.signature === signature).map(theme => (
                    <button key={theme.id} title={signature ? theme.subtitle : theme.name} aria-label={theme.name} aria-pressed={!customId && theme.id === themeId}
                      onClick={() => onSelectTheme?.(theme.id)}>
                      <span className="theme-preview" style={{ background: signature ? theme.previewViewport : theme.previewBg }}>
                        <span style={{ background: theme.previewSidebar }} />
                        <span style={{ background: signature ? theme.previewBg : theme.previewViewport }} />
                        {!customId && theme.id === themeId && <Check size={16} style={{ color: theme.previewInk }} />}
                      </span>
                      {signature ? <span className="signature-name">{theme.name}<small>{theme.mode}</small></span> : theme.shortName}
                    </button>
                  ))}
                  {!signature && savedThemes.map(t => (
                    <button key={t.id} title={t.name} aria-pressed={customId === t.id}
                      onClick={() => onAppearance?.({ theme: t.id })}>
                      <span className="theme-preview" style={{ background: `linear-gradient(135deg,${t.toolbar},${t.frame})` }}>
                        <span style={{ background: t.toolbar, borderTop: '2px solid ' + t.accent }} />
                        <span style={{ background: t.frame }} />
                        {customId === t.id && <Check size={16} style={{ color: t.ink }} />}
                      </span>
                      <span className="theme-name">{t.name}</span>
                    </button>
                  ))}
                  {!signature && window.cuquiGecko && (
                    <button onClick={() => window.cuquiGecko?.openDesigner()}>
                      <span className="theme-preview theme-create"><Plus size={22} /></span>
                      Make your own
                    </button>
                  )}
                </div>
                {!signature && savedThemes.filter(t => t.id === customId).map(t =>
                  <CustomActions key={t.id} kind="designer" id={t.id} name={t.name} />)}
              </section>
            ))}
          </div>
        )}
        {window.cuquiGecko && <CustomizationFileActions kind="theme"
          name={selectedTheme?.name ?? themeId}
          payload={firefoxTheme?.active ? undefined : { kind: 'theme', data: selectedTheme ?? { preset: themeId } }}
          onImport={file => {
            if (file.kind !== 'theme') return;
            if ('preset' in file.data) onAppearance?.({ theme: file.data.preset, preferCuquiTheme: true });
            else if (!window.cuquiGecko?.openDesigner('designer', '', JSON.stringify(file.data)))
              throw Error('Close the existing theme editor before importing.');
          }} />}
        {window.cuquiGecko?.getCursors && <CursorSettings />}
        </>}
        {category.id === 'layout' && <>
        <LayoutPicker layout={layout} select={onSelectLayout} />
        {onAppearance && (
          <DensityPicker
            compact={compactDensity}
            select={compact => onAppearance({ compactDensity: compact })}
          />
        )}
        {onAppearance && <>
          <label>Frameless mode (Ctrl + Alt + F)
            <input type="checkbox" role="switch" checked={frameless}
              onChange={e => onAppearance({ frameless: e.target.checked })} />
          </label>
        </>}
        {onAppearance && <label>
          <span>Snap tabs to split view<small>Drag a tab to any page edge to split. Drag outside the window to detach it.</small></span>
          <input type="checkbox" role="switch" checked={tabSnap}
            onChange={e => onAppearance({ tabSnap: e.target.checked })} />
        </label>}
        {onAppearance && <label>Smooth scrolling
          <input type="checkbox" role="switch" checked={smoothScroll}
            onChange={e => onAppearance({ smoothScroll: e.target.checked })} />
        </label>}
        {onAppearance && <label>Page corner radius
          <span className="window-transparency-control">
            <input type="range" min={0} max={24} value={glassRadius} aria-label="Page corner radius"
              aria-valuetext={glassRadius + ' pixels'} onChange={e => onAppearance({ glassRadius: e.target.valueAsNumber })} />
            <span aria-hidden="true">{glassRadius}px</span>
          </span>
        </label>}
        {windows && onAppearance && <div className="glass-choice">
          <label>
          <span>Live Glass<small>Blur the desktop behind the frame. Enable Transparency effects in Windows.</small></span>
          <input type="checkbox" role="switch" checked={pureGlass || !!liveGlass} disabled={pureGlass}
            onChange={e => onAppearance({ liveGlass: e.target.checked })} />
          </label>
          <GlassPreview layout={layout} enabled={pureGlass || !!liveGlass} radius={glassRadius}
            color={pureGlass ? `color-mix(in srgb, ${pureTint} 40%, #101116)` : glassFollowTheme ? 'var(--bg-canvas-mid)' : frostColor} tint={pureGlass ? Math.round(28 + pureFrost * .6) : frostTint} />
        </div>}
        {windows && onAppearance && <label>
          <span>Pure Glass plus pro 5g 100% real<small>Pause the theme and frost the frame, new tabs and supported website backgrounds. Turn off to restore your theme.</small></span>
          <input type="checkbox" role="switch" checked={pureGlass}
            onChange={e => onAppearance({ pureGlass: e.target.checked })} />
        </label>}
        {windows && onAppearance && pureGlass && <div className="pure-tint-row">
          <label htmlFor="pure-glass-tint">Frost tint</label>
          <div>
            {Object.entries({ Graphite: '#101116', Slate: '#536985', Lavender: '#9074b5', Pine: '#417a6e', Amber: '#bd7852' }).map(([name, color]) =>
              <button key={name} type="button" title={name} aria-label={name + ' frost tint'}
                aria-pressed={pureTint.toLowerCase() === color} style={{ backgroundColor: color }}
                onClick={() => onAppearance({ pureTint: color })} />)}
            <input id="pure-glass-tint" type="color" value={pureTint} title="Custom frost tint"
              onChange={e => onAppearance({ pureTint: e.target.value })} />
          </div>
        </div>}
        {windows && onAppearance && pureGlass && <>
          <label>
            <span>Desktop blur radius<small>True GPU blur radius over the live Windows desktop (0px = crystal clear glass).</small></span>
            <span className="window-transparency-control">
              <input type="range" min={0} max={45} value={pureBlur} aria-label="Desktop blur radius"
                aria-valuetext={pureBlur + ' pixels'} onChange={e => onAppearance({ pureBlur: e.target.valueAsNumber })} />
              <span aria-hidden="true">{pureBlur}px</span>
            </span>
          </label>
          <label>
            <span>Frost density<small>Higher values make the glass tint denser and blur UI panels more.</small></span>
            <span className="window-transparency-control">
              <input type="range" min={0} max={100} value={pureFrost} aria-label="Frost density"
                aria-valuetext={pureFrost + '%'} onChange={e => onAppearance({ pureFrost: e.target.valueAsNumber })} />
              <span aria-hidden="true">{pureFrost}%</span>
            </span>
          </label>
          <label>
            <span>Reactive Liquid Glass<small>Subtle pointer-following glass sheen on buttons and tabs while Pure Glass is on.</small></span>
            <input type="checkbox" role="switch" checked={reactiveGlass}
              onChange={e => onAppearance({ reactiveGlass: e.target.checked })} />
          </label>
          <label>
            <span>Glass Components<small>Restyle switches, sliders, buttons, top bar, and all browser menus with smooth bilalgursen/liquid-glass WebGL2 refraction lenses and hybrid glass surfaces.</small></span>
            <input type="checkbox" role="switch" checked={glassComponents}
              onChange={e => onAppearance({ glassComponents: e.target.checked })} />
          </label>
        </>}
        {windows && onAppearance && liveGlass && !pureGlass && <>
          <label>Follow browser theme
            <input type="checkbox" role="switch" checked={glassFollowTheme}
              onChange={e => onAppearance({ glassFollowTheme: e.target.checked })} />
          </label>
          {!glassFollowTheme && <label>Tint color
            <input type="color" value={frostColor} onChange={e => onAppearance({ frostColor: e.target.value })} />
          </label>}
          <label>Tint intensity
            <span className="window-transparency-control">
              <input type="range" min={0} max={100} value={frostTint} aria-label="Tint intensity"
                aria-valuetext={frostTint + '%'} onChange={e => onAppearance({ frostTint: e.target.valueAsNumber })} />
              <span aria-hidden="true">{frostTint}%</span>
            </span>
          </label>
        </>}
        </>}
        {category.id === 'spaces' && <>
        {onAppearance && <label><span>Show Spaces in the toolbar<small>Ctrl + Alt + Left/Right switches Spaces. Ctrl + Alt + 1–6 selects a Space.</small></span>
          <input type="checkbox" role="switch" checked={showSpaces}
            onChange={e => onAppearance({ showSpaces: e.target.checked })} />
        </label>}
          <SpaceSettings {...{spaces, activeSpace, onSelectSpace, onChangeSpaces}} />
        </>}
        {category.id === 'quick-search' && (
          <QuickSearchSettings
            value={quickSearchOptions}
            onChange={onChangeQuickSearchOptions}
            geckoMode={geckoMode}
          />
        )}
        {category.id === 'new-tab' && <>
        <EffectGallery themeId={themeId} shader={shader} effects={effects} select={onSelectShader}
          colors={firefoxTheme?.active || customId ? firefoxTheme?.shaderColors : undefined}
          paused={lightweight || shaderPaused} />
        <label><span>Animate background{lightweight && <small>Paused by lightweight mode</small>}</span>
          <input type="checkbox" role="switch" disabled={lightweight} checked={!lightweight && !shaderPaused} onChange={onToggleShaderPause} />
        </label>
        <button type="button" onClick={() => {
          if (window.cuquiGecko?.openNewTabCustomize) {
            window.cuquiGecko.openNewTabCustomize();
          } else {
            onNavigate?.('cuqui://start');
          }
        }}>
          <span>Customize New Tab widgets<small>Open a new tab with the widget layout and editor panel open.</small></span>
          <ArrowUpRight size={16} />
        </button>
        {onChangeStartOptions && <>
          <label>
            <span>Show Customize button on New Tab<small>Show the Customize button in the bottom-right corner of the Start Page.</small></span>
            <input type="checkbox" role="switch" checked={showCustomizeButton}
              onChange={e => updateStartOption({ showCustomizeButton: e.target.checked })} />
          </label>
          <label>
            <span>Show Settings button on New Tab<small>Show the Settings cog in the bottom-right corner of the Start Page.</small></span>
            <input type="checkbox" role="switch" checked={showSettingsButton}
              onChange={e => updateStartOption({ showSettingsButton: e.target.checked })} />
          </label>
        </>}
        </>}
        {category.id === 'performance' && onSelectIdleSleepMs && (
          <ResourcePanel
            windows={windows}
            lightweight={lightweight}
            onAppearance={onAppearance}
            idleSleepMs={idleSleepMs}
            onSelectIdleSleepMs={onSelectIdleSleepMs}
          />
        )}
        {category.id === 'sounds' && <KeyboardSoundSettings />}
        {category.id === 'updates' && <UpdateSettings windows={!!windows} onNavigate={onNavigate} />}
        {category.id === 'tweaks' && <>
          <label>
            <span>Force Inertia Smooth Scroll<small>Apply buttery Lenis-style inertia scrolling to every website using frame-rate-independent momentum. Respects Ctrl/Meta zoom, reduced motion, and nested scroll areas.</small></span>
            <input type="checkbox" role="switch" aria-label="Force Inertia Smooth Scroll" checked={inertiaScroll}
              onChange={event => window.cuquiGecko?.setInertiaScroll?.(event.target.checked)} />
          </label>
          {inertiaScroll && (
            <label>
              <span>Scroll glide<small>How long scrolling coasts and settles after you stop moving the wheel.</small></span>
              <select
                aria-label="Scroll glide"
                value={inertiaGlide}
                onChange={event => window.cuquiGecko?.setInertiaGlide?.(event.target.value as 'slow' | 'medium' | 'long')}
              >
                <option value="slow">Slow</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </select>
            </label>
          )}
          <label>
            <span>Spotify AD-Block<small>Hide display ads and mute detected ads on open.spotify.com. Ads may still play silently. Embedded players are excluded.</small></span>
            <input type="checkbox" role="switch" aria-label="Spotify AD-Block" checked={spotifyAdBlock}
              onChange={event => window.cuquiGecko?.setSpotifyAdBlock(event.target.checked)} />
          </label>
          <label>
            <span>Unlockify<small>Identify as Chrome on snapchat.com and its subdomains to help with unsupported browser warnings. Reload open Snapchat tabs after changing this.</small></span>
            <input type="checkbox" role="switch" aria-label="Unlockify" checked={unlockify}
              onChange={event => window.cuquiGecko?.setUnlockify(event.target.checked)} />
          </label>
          <label>
            <span>
              Behind The Overlay
              <small>
                {overlayBusy
                  ? 'Updating Behind The Overlay add-on from Mozilla Add-ons…'
                  : overlayError
                    ? overlayError
                    : 'Install and enable the Behind The Overlay Firefox add-on to close intrusive signup/login overlays with one click or Ctrl + Shift + X.'}
              </small>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Behind The Overlay"
              disabled={overlayBusy}
              checked={behindTheOverlay}
              onChange={async event => {
                const next = event.target.checked;
                setOverlayBusy(true);
                setOverlayError(null);
                try {
                  const res = await window.cuquiGecko?.setBehindTheOverlay?.(next);
                  if (res && !res.ok) {
                    setOverlayError('Could not download Behind The Overlay from Mozilla Add-ons. Check your connection and try again.');
                  }
                } catch {
                  setOverlayError('Could not update Behind The Overlay right now.');
                } finally {
                  setOverlayBusy(false);
                }
              }}
            />
          </label>
        </>}
        {category.id === 'browser' && <>
        {onNavigate && <button type="button" onClick={() => onNavigate('cuqui://whats-new')}>
          <span>What’s new in Cuqui<small>See the latest release highlights, changes, fixes, and removals.</small></span>
          <ArrowUpRight size={16} />
        </button>}
        {onNavigate && <button onClick={() => onNavigate('about:preferences')}>
          Gecko Settings <ArrowUpRight size={16} />
        </button>}
        {onNavigate && <>
          <button onClick={() => onNavigate('about:preferences#privacy')}>Privacy & security <ArrowUpRight size={16} /></button>
          <button onClick={() => onNavigate('about:preferences#search')}>Search settings <ArrowUpRight size={16} /></button>
          <button onClick={() => onNavigate('about:addons')}>Extensions and themes <ArrowUpRight size={16} /></button>
        </>}
        <button onClick={onReplayOnboarding}>Run setup again <ArrowUpRight size={16} /></button>
        <details className="attribution-card">
          <summary>
            <span>
              <strong>Attribution &amp; open-source licenses</strong>
              <small>Projects, libraries, and licenses that help power Cuqui Browser.</small>
            </span>
            <ChevronDown size={16} className="attribution-chevron" aria-hidden="true" />
          </summary>
          <ul className="attribution-list">
            {ATTRIBUTIONS.map(item => (
              <li key={item.name} className="attribution-item">
                <div>
                  <div className="attribution-head">
                    <strong>{item.name}</strong>
                    <span className="attribution-license">{item.license}</span>
                  </div>
                  <small>{item.role}</small>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    className="attribution-link"
                    aria-label={`Open ${item.name} website`}
                    onClick={() => onNavigate(item.url)}
                  >
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <footer className="attribution-footer">
            <small>Cuqui Browser itself is licensed under MPL-2.0. {rustVersion} · {nativeRustLoaded ? 'Native engine loaded' : 'Preview'}</small>
          </footer>
        </details>
        </>}
      </section>
      </div>
    </div>
  );
}
