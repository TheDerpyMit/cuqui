import { Play, RotateCcw } from 'lucide-react';
import { TypingTest } from './TypingTest';
import { SwitchCarousel } from './SwitchCarousel';
import { useState } from 'react';
import type { KeyboardSoundsPatch } from '../bridge/gecko';

export function KeyboardSoundSettings({ compact = false }: { compact?: boolean }) {
  const bridge = window.cuquiGecko;
  const [settings, setSettings] = useState(() => bridge?.getKeyboardSounds?.());
  const [browserSounds, setBrowserSounds] = useState(() => bridge?.getBrowserSounds?.() ?? false);
  if (!settings || !bridge) return null;

  function change(patch: KeyboardSoundsPatch) {
    if (bridge) setSettings(bridge.setKeyboardSounds(patch));
  }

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
      <label>
        <span>3D Sound<small>Hear keys to the left, centre and right, just below you. Best with headphones.</small></span>
        <input type="checkbox" role="switch" checked={settings.spatial}
          onChange={event => change({ spatial: event.target.checked })} />
      </label>
      <TypingTest preview={(code, phase) => {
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
