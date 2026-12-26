import { Headphones, Play, RotateCcw } from 'lucide-react';
import { TypingTest } from './TypingTest';
import { SwitchCarousel } from './SwitchCarousel';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardSoundsPatch } from '../bridge/gecko';
import './SpatialKeyboardVisual.css';

const SPATIAL_ZONES = [
  { zone: -2, label: 'Far left', keys: 'Q W A S', code: 'KeyQ', left: 94, right: 18 },
  { zone: -1, label: 'Left', keys: 'E R D F', code: 'KeyE', left: 76, right: 36 },
  { zone: 0, label: 'Center', keys: 'T Y G H', code: 'KeyG', left: 62, right: 62 },
  { zone: 1, label: 'Right', keys: 'I O J K', code: 'KeyI', left: 36, right: 76 },
  { zone: 2, label: 'Far right', keys: 'P L ; ↵', code: 'KeyP', left: 18, right: 94 },
] as const;

const CODE_TO_ZONE = new Map<string, number>();
for (const [zone, codes] of [
  [-2, 'Backquote Digit1 Digit2 KeyQ KeyW KeyA KeyS KeyZ'],
  [-1, 'Digit3 Digit4 KeyE KeyR KeyD KeyF KeyX KeyC'],
  [1, 'Digit8 Digit9 KeyI KeyO KeyJ KeyK KeyM Comma'],
  [2, 'Digit0 Minus Equal Backspace Delete KeyP BracketLeft BracketRight Backslash KeyL Semicolon Quote Enter Period Slash'],
] as const) {
  for (const code of codes.split(' ')) CODE_TO_ZONE.set(code, zone);
}

function zoneForCode(code: string): number {
  if (code.startsWith('Numpad')) return 2;
  return CODE_TO_ZONE.get(code) ?? 0;
}

export function KeyboardSoundSettings({ compact = false }: { compact?: boolean }) {
  const bridge = window.cuquiGecko;
  const [settings, setSettings] = useState(() => bridge?.getKeyboardSounds?.());
  const [browserSounds, setBrowserSounds] = useState(() => bridge?.getBrowserSounds?.() ?? false);
  const [activeHit, setActiveHit] = useState<{ zone: number; seq: number } | null>(null);
  const decayTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(decayTimer.current), []);

  if (!settings || !bridge) return null;

  function change(patch: KeyboardSoundsPatch) {
    if (bridge) setSettings(bridge.setKeyboardSounds(patch));
  }

  function triggerVisual(code: string) {
    const zone = zoneForCode(code);
    setActiveHit(prev => ({ zone, seq: (prev?.seq ?? 0) + 1 }));
    window.clearTimeout(decayTimer.current);
    decayTimer.current = window.setTimeout(() => setActiveHit(null), 380);
  }

  const activeZoneMeta = activeHit
    ? SPATIAL_ZONES.find(z => z.zone === activeHit.zone) ?? SPATIAL_ZONES[2]
    : null;
  const leftLevel = !activeZoneMeta ? 18 : settings.spatial ? activeZoneMeta.left : 64;
  const rightLevel = !activeZoneMeta ? 18 : settings.spatial ? activeZoneMeta.right : 64;

  return <>
    {!compact && <h2>Sound effects</h2>}
    <label>
      <span>Browser sounds<small>Play soft sounds for buttons, tabs, and Spaces.</small></span>
      <input type="checkbox" role="switch" checked={browserSounds}
        onChange={event => setBrowserSounds(bridge.setBrowserSounds(event.target.checked))} />
    </label>
    {!compact && <BrowserClips />}
    {!compact && <h2>Keyboard sounds</h2>}
    <label>
      <span>Keyboard sounds<small>Muted in private windows and password fields.</small></span>
      <input type="checkbox" role="switch" checked={settings.enabled}
        onChange={event => change({ enabled: event.target.checked })} />
    </label>
    {!compact && <>
      <SwitchCarousel packs={settings.packs} value={settings.pack} onChange={pack => change({ pack })} />
      <label>
        <span>Volume</span>
        <span className="window-transparency-control">
          <input type="range" min={0} max={100} value={settings.volume} aria-label="Keyboard sound volume"
            aria-valuetext={`${settings.volume}%`} onChange={event => change({ volume: event.target.valueAsNumber })} />
          <span aria-hidden="true">{settings.volume}%</span>
        </span>
      </label>
      <div className="spatial-card">
        <label>
          <span>3D Sound<small>Hear keys to the left, centre and right, just below you. Best with headphones.</small></span>
          <input type="checkbox" role="switch" checked={settings.spatial}
            onChange={event => change({ spatial: event.target.checked })} />
        </label>
        <div className="spatial-stage" aria-label="3D keyboard spatial audio preview">
          <div className="spatial-head-row">
            <div className="spatial-ear left">
              <span>L</span>
              <span className="spatial-meter" aria-hidden="true">
                <span style={{ width: `${leftLevel}%`, opacity: activeZoneMeta ? 1 : 0.35 }} />
              </span>
            </div>
            <div className="spatial-listener" data-active={Boolean(activeZoneMeta)}>
              <span className={activeZoneMeta && leftLevel >= 55 ? 'spatial-arc left lit' : 'spatial-arc left'} aria-hidden="true" />
              <Headphones size={20} strokeWidth={1.8} aria-hidden="true" />
              <span className={activeZoneMeta && rightLevel >= 55 ? 'spatial-arc right lit' : 'spatial-arc right'} aria-hidden="true" />
            </div>
            <div className="spatial-ear right">
              <span className="spatial-meter" aria-hidden="true">
                <span style={{ width: `${rightLevel}%`, opacity: activeZoneMeta ? 1 : 0.35 }} />
              </span>
              <span>R</span>
            </div>
          </div>

          <div className="spatial-deck" role="group" aria-label="Test 3D sound zones">
            {SPATIAL_ZONES.map(item => {
              const isHit = activeHit?.zone === item.zone;
              return (
                <button
                  key={item.zone}
                  type="button"
                  className="spatial-zone-btn"
                  data-hit={isHit ? 'true' : undefined}
                  aria-label={`Preview ${item.label} zone (${item.keys})`}
                  onClick={() => {
                    triggerVisual(item.code);
                    if (settings.volume > 0) {
                      bridge.previewKeyboardSound(item.code, 'press');
                      window.setTimeout(() => bridge.previewKeyboardSound(item.code, 'release'), 75);
                    }
                  }}
                >
                  {isHit && <span key={activeHit.seq} className="spatial-ripple" aria-hidden="true" />}
                  <span className="spatial-zone-keys">{item.keys}</span>
                  <span className="spatial-zone-label">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="spatial-caption">
            <span>Click any key zone above or type below to test stereo positioning.</span>
            <span className={settings.spatial ? 'spatial-mode-badge on' : 'spatial-mode-badge'}>
              {settings.spatial ? '3D Stereo · 5 zones' : 'Centered Mono'}
            </span>
          </div>
        </div>
      </div>
      <TypingTest preview={(code, phase) => {
        if (phase === 'press') triggerVisual(code);
        if (settings.volume > 0) bridge.previewKeyboardSound(code, phase);
      }} />
    </>}
  </>;
}

const events = { click: 'Button click', open: 'Open tab', close: 'Close tab', space: 'Switch Space', split: 'Split view' };

async function validateClip(file: File) {
  if (!/[.](mp3|ogg)$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024)
    throw Error('Choose an MP3 or OGG file up to 5 MB.');
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  try {
    await new Promise<void>((resolve, reject) => {
      audio.onloadeddata = () => resolve();
      audio.onerror = () => reject(Error('Cuqui could not play this file. Try another clip.'));
      audio.preload = 'auto';
      audio.src = url;
    });
  } finally {
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(url);
  }
}

function BrowserClips() {
  const bridge = window.cuquiGecko!;
  const [names, setNames] = useState(() => bridge.browserSoundNames());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save(action: string, file: File | null) {
    setBusy(true);
    setMessage('');
    try {
      if (file) await validateClip(file);
      if (!await bridge.saveBrowserSound(action, file)) throw Error('Could not save this sound.');
      setNames(bridge.browserSoundNames());
      setMessage(file ? 'Saved to this profile.' : 'Default sound restored.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not change this sound.');
    } finally { setBusy(false); }
  }

  async function preview(action: string) {
    setMessage('');
    try {
      const result = await bridge.previewBrowserSound(action);
      if (!result) setMessage('Select the settings tab and press Play again.');
      else if (result === 'private') setMessage('Sound previews are muted in private windows.');
      else if (result === 'unavailable') setMessage('Audio is unavailable. Reopen settings in a regular window.');
    } catch { setMessage('Could not play this sound.'); }
  }

  return <div className="browser-clips">
    <small>Choose an MP3 or OGG for each event. Up to 5 MB per sound.</small>
    {Object.entries(events).map(([action, label]) =>
      <div key={action} className="browser-clip">
        <span>{label}<small title={names[action]}>{names[action] || 'Default'}</small></span>
        <button type="button" disabled={busy} aria-label={'Preview ' + label} title="Preview"
          onClick={() => void preview(action)}><Play size={16} /></button>
        <label>Choose file
          <input type="file" aria-label={'Choose sound for ' + label} disabled={busy}
            accept=".mp3,.ogg,audio/mpeg,audio/ogg" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void save(action, file);
            }} />
        </label>
        <button type="button" disabled={busy || !names[action]} title="Restore default"
          aria-label={'Reset ' + label} onClick={() => void save(action, null)}><RotateCcw size={16} /></button>
      </div>)}
    <small role="status">{message}</small>
  </div>;
}
