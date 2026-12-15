import { useState } from 'react';
import type { AppearancePatch } from '../bridge/gecko';
import { getThemeMeta, THEMES, type CustomTheme, type ThemeId } from '../data/themes';

interface Props {
  themes: CustomTheme[];
  selected: string;
  base: ThemeId;
  onAppearance: (patch: AppearancePatch) => void;
}

export function CustomThemeSettings({ themes, selected, base, onAppearance }: Props) {
  const [draft, setDraft] = useState<CustomTheme>();
  const active = themes.find(theme => theme.id === selected);

  function create() {
    const preset = getThemeMeta(base);
    setDraft({
      id: crypto.randomUUID(), name: '', base,
      accent: active?.accent ?? preset.previewAccent,
      colors: active?.colors ?? [...preset.meshColors],
    });
  }

  return <section className="custom-theme-settings" aria-label="Custom themes">
    <label>Custom theme
      <select value={active?.id ?? ''} onChange={event => {
        setDraft(undefined);
        onAppearance({ customThemeId: event.target.value });
      }}>
        <option value="">Use a preset</option>
        {themes.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
      </select>
    </label>
    <div className="custom-theme-actions">
      <button type="button" onClick={create} disabled={themes.length >= 40}>Create theme</button>
      {active && <button type="button" onClick={() => setDraft(active)}>Edit</button>}
      {active && <button type="button" onClick={() => {
        setDraft(undefined);
        onAppearance({ removeCustomTheme: active.id });
      }}>Delete</button>}
    </div>
    {draft && <form onSubmit={event => {
      event.preventDefault();
      const name = draft.name.trim();
      if (!name) return;
      onAppearance({ saveCustomTheme: { ...draft, name } });
      setDraft(undefined);
    }}>
      <div className="custom-theme-preview" aria-hidden="true"
        style={{ background: `linear-gradient(135deg, ${draft.colors.join(', ')})`, borderColor: draft.accent }} />
      <label>Name
        <input type="text" required maxLength={40} value={draft.name}
          onChange={event => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <label>Base appearance
        <select value={draft.base} onChange={event => setDraft({ ...draft, base: event.target.value as ThemeId })}>
          {THEMES.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
        </select>
      </label>
      <label>Accent
        <input type="color" value={draft.accent} onChange={event => setDraft({ ...draft, accent: event.target.value })} />
      </label>
      {draft.colors.map((color, index) => <label key={index}>Background color {index + 1}
        <input type="color" value={color} onChange={event => {
          const colors: CustomTheme['colors'] = [...draft.colors];
          colors[index] = event.target.value;
          setDraft({ ...draft, colors });
        }} />
      </label>)}
      <div className="custom-theme-actions">
        <button type="submit" disabled={!draft.name.trim()}>Save and apply</button>
        <button type="button" onClick={() => setDraft(undefined)}>Cancel</button>
      </div>
    </form>}
  </section>;
}
