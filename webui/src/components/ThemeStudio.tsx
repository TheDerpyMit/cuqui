import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Plus, Palette, PanelTop, House, Layers, Gauge, Volume2, Download, SlidersHorizontal, Settings, ChevronRight } from 'lucide-react';
import type { AppearancePatch, FirefoxThemeState, SavedTheme } from '../bridge/gecko';
import { CustomActions, EffectGallery } from './Effects';
import { LayoutPicker, GlassPreview } from './WindowPreviews';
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

interface ThemeStudioProps extends SpaceProps {
  frameless?: boolean;
  savedThemes?: SavedTheme[];
  customId?: string;
  themeId?: ThemeId;
  onSelectTheme?: (id: ThemeId) => void;
  effects?: SavedEffect[];
  shader: ShaderMood;
  layout: ChromeLayout;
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
  pureTint?: string;
  liveGlass?: AppearancePatch['liveGlass'];
  glassRadius?: number;
  glassFollowTheme?: boolean;
  frostColor?: string;
  frostTint?: number;
  windows?: boolean;
  preferCuquiTheme?: boolean;
  firefoxTheme?: FirefoxThemeState;
  lightweight?: boolean;
  onAppearance?: (patch: AppearancePatch) => void;
  nativeRustLoaded?: boolean;
  rustVersion?: string;
  unlockify?: boolean;
  spotifyAdBlock?: boolean;
  idleSleepMs?: number;
  onSelectIdleSleepMs?: (ms: number) => void;
  onNavigate?: (url: string) => void;
}


const CATEGORIES = [
  { id: 'appearance', label: 'Appearance', icon: Palette, group: 'Personalization' },
  { id: 'layout', label: 'Layout & window', icon: PanelTop, group: 'Personalization' },
  { id: 'new-tab', label: 'New tab', icon: House, group: 'Personalization' },
  { id: 'spaces', label: 'Spaces', icon: Layers, group: 'Personalization' },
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

export function ThemeStudio({
  themeId = 'midnight-atlas',
  onSelectTheme,
  shader, effects,
  layout,
  shaderPaused,
  onSelectShader,
  onSelectLayout,
  onToggleShaderPause,
  onReplayOnboarding,
  geckoMode = false,
  spaces, activeSpace, onSelectSpace, onChangeSpaces, frameless,
  lightweight = false, tabSnap = true, smoothScroll = true, showSpaces, pureGlass = false, pureFrost = 55, pureTint = '#101116', liveGlass, glassRadius = 14, glassFollowTheme = true, frostColor = "#8796ab", frostTint = 16, windows, onAppearance,
  firefoxTheme, preferCuquiTheme = true, savedThemes = [], customId,
  nativeRustLoaded = false,
  rustVersion = 'cuqui-core 0.1.0',
  unlockify = false,
  spotifyAdBlock = false,
  idleSleepMs = 300_000,
  onSelectIdleSleepMs,
  onNavigate,
}: ThemeStudioProps) {
  const selectedTheme = savedThemes.find(t => t.id === customId);
  const [selected, setSelected] = useState<CategoryId>(() => geckoMode ? readCategory() : 'appearance');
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
        <div className="settings-sidebar-footer">
          <span className="settings-engine-dot" data-loaded={nativeRustLoaded} />
          <div>Cuqui Browser<small>{nativeRustLoaded ? 'Native engine loaded' : 'Browser settings'}</small></div>
        </div>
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
        {windows && onAppearance && pureGlass && <label>
          <span>Frost<small>Higher values make the glass denser and blur Cuqui panels more.</small></span>
          <span className="window-transparency-control">
            <input type="range" min={0} max={100} value={pureFrost} aria-label="Frost"
              aria-valuetext={pureFrost + '%'} onChange={e => onAppearance({ pureFrost: e.target.valueAsNumber })} />
            <span aria-hidden="true">{pureFrost}%</span>
          </span>
        </label>}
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
        {category.id === 'new-tab' && <>
        <EffectGallery themeId={themeId} shader={shader} effects={effects} select={onSelectShader}
          colors={firefoxTheme?.active || customId ? firefoxTheme?.shaderColors : undefined}
          paused={lightweight || shaderPaused} />
        <label><span>Animate background{lightweight && <small>Paused by lightweight mode</small>}</span>
          <input type="checkbox" role="switch" disabled={lightweight} checked={!lightweight && !shaderPaused} onChange={onToggleShaderPause} />
        </label>
        </>}
        {category.id === 'performance' && onSelectIdleSleepMs && <>
          {onAppearance && <label>
            <span>Lightweight mode<small>Use a static background and reduce blur to save GPU work.</small></span>
            <input type="checkbox" role="switch" checked={lightweight}
              onChange={event => onAppearance({ lightweight: event.target.checked })} />
          </label>}
          <ResourcePanel windows={windows} idleSleepMs={idleSleepMs} onSelectIdleSleepMs={onSelectIdleSleepMs} />
        </>}
        {category.id === 'sounds' && <KeyboardSoundSettings />}
        {category.id === 'updates' && <UpdateSettings windows={!!windows} />}
        {category.id === 'tweaks' && <>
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
        </>}
        {category.id === 'browser' && <>
        {onNavigate && <button onClick={() => onNavigate('about:preferences')}>
          Gecko Settings <ArrowUpRight size={16} />
        </button>}
        {onNavigate && <>
          <button onClick={() => onNavigate('about:preferences#privacy')}>Privacy & security <ArrowUpRight size={16} /></button>
          <button onClick={() => onNavigate('about:preferences#search')}>Search settings <ArrowUpRight size={16} /></button>
          <button onClick={() => onNavigate('about:addons')}>Extensions and themes <ArrowUpRight size={16} /></button>
        </>}
        <button onClick={onReplayOnboarding}>Run setup again <ArrowUpRight size={16} /></button>
        <small>{rustVersion} · {nativeRustLoaded ? 'Native engine loaded' : 'Preview'}</small>
        </>}
      </section>
      </div>
    </div>
  );
}
