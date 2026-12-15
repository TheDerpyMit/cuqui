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
    {!compact && <h2>Keyboard sounds</h2>}
    <label>
      <span>Keyboard sounds<small>Muted in private windows and password fields.</small></span>
      <input type="checkbox" role="switch" checked={settings.enabled}
        onChange={event => change({ enabled: event.target.checked })} />
    </label>
    {!compact && <>
      <label>Sound pack
        <select value={settings.pack} onChange={event => change({ pack: event.target.value })}>
          {Object.entries(settings.packs).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>
        <span>Volume</span>
        <span className="window-transparency-control">
          <input type="range" min={0} max={100} value={settings.volume} aria-label="Keyboard sound volume"
            aria-valuetext={`${settings.volume}%`} onChange={event => change({ volume: event.target.valueAsNumber })} />
          <span aria-hidden="true">{settings.volume}%</span>
        </span>
      </label>
      <button type="button" disabled={settings.volume === 0} onClick={() => bridge.previewKeyboardSound()}>
        Preview sound
      </button>
    </>}
  </>;
}
