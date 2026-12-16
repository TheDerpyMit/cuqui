import { readWallpaper, writeWallpaper } from '../data/startWallpaper';
import { getThemeMeta, searchBarCharacters, type ThemeId } from '../data/themes';
import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { ImagePlus, Pipette, ArrowRight, Settings, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  readStoredJson, writeStoredJson, CuquiSpace,
  MAX_SHORTCUTS,
  normalizeShortcutUrl,
  QuickShortcut,
} from '../data/customize';

import { WeatherTile } from './WeatherTile';
import { ClockWidget, CalendarWidget, WidgetResizeHandle, WidgetMoveIcon, widgetSizes, type WidgetSize } from './HomeWidgets';
import { WeatherCityPicker } from './WeatherCityPicker';
import { formatWeatherCity, type WeatherCity } from '../data/weather';

const widgets = ['Clock', 'Calendar', 'Weather'] as const;
type Widget = typeof widgets[number];
const defaults = {
  wordmarkColors: {} as Partial<Record<ThemeId, string>>,
  hiddenSearchCharacters: {} as Partial<Record<ThemeId, boolean>>,
  slots: {} as Partial<Record<Widget, number>>,
  sizes: {} as Partial<Record<Widget, WidgetSize>>,
  widgetVersion: 2,
  city: '', weatherCity: null as WeatherCity | null, alerts: false, fahrenheit: false,
  logo: true, compact: false, tiles: true,
};
function loadOptions() {
  try {
    const json = window.cuquiGecko?.getStartOptions();
    const saved = (json ? JSON.parse(json) : readStoredJson('cuqui.startOptions', {})) as Partial<typeof defaults>;
    const next = { ...defaults, ...saved, slots: { ...saved.slots }, sizes: { ...saved.sizes } };
    // Older versions displayed configured weather above the search field.
    // Migrate it into a free widget position once, preserving the city.
    if (next.city && saved.widgetVersion !== 2 && next.slots.Weather === undefined) {
      const index = [3, 0, 4, 1, 5, 2].find(i => !Object.values(next.slots).includes(i));
      if (index !== undefined) next.slots.Weather = index;
    }
    next.widgetVersion = 2;
    return next;
  } catch {
    return defaults;
  }
}

interface StartPageProps {
  themeId: ThemeId;
  startOptions?: string;
  activeSpace: string;
  spaces: CuquiSpace[];
  shortcuts: QuickShortcut[];
  onSelectSpace?: (spaceId: string) => void;
  onChangeSpaces: (next: CuquiSpace[]) => void;
  onChangeShortcuts: (next: QuickShortcut[]) => void;
  onOpenCommandPalette?: () => void;
  onNavigate: (url: string) => void;
  geckoMode?: boolean;
}

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
} as const;

const inputStyle = {
  flex: 1,
  minWidth: 0,
  padding: '7px 10px',
  borderRadius: 'var(--radius-control, 9px)',
  fontFamily: 'var(--font-sans)',
  fontSize: '12px',
} as const;

const smallIconButton = {
  width: '26px',
  height: '26px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: 'var(--ink-secondary)',
} as const;

const sectionLabel = {
  fontFamily: 'var(--font-sans)',
  fontSize: '10px',
  letterSpacing: '0.08em',
  color: 'var(--ink-muted)',
} as const;

export function StartPage({
  themeId,
  startOptions,
  shortcuts,
  onChangeShortcuts,
  onOpenCommandPalette,
  onNavigate,

}: StartPageProps) {
  const [query, setQuery] = useState('');
  const bang = window.cuquiGecko?.bangHint?.(query);
  const [editing, setEditing] = useState(false);

  const [options, setOptions] = useState(loadOptions);
  const searchCharacter = searchBarCharacters[themeId];
  const savedWordmarkColor = options.wordmarkColors?.[themeId];
  const wordmarkColor = savedWordmarkColor && /^#[0-9a-f]{6}$/i.test(savedWordmarkColor)
    ? savedWordmarkColor : undefined;
  const defaultWordmarkColor = themeId === 'astolfo-blossom' ? '#A32C60'
    : themeId === 'astolfo-white' ? '#40251F' : getThemeMeta(themeId).previewInk;
  const currentColor = (wordmarkColor ?? defaultWordmarkColor).toLowerCase();
  const setTextColor = (color: string) => change({
    wordmarkColors: { ...options.wordmarkColors, [themeId]: color },
  });
  const showSearchCharacter = !options.hiddenSearchCharacters?.[themeId];
  useEffect(() => {
    if (startOptions !== undefined) setOptions(loadOptions());
  }, [startOptions]);
  const [notice, setNotice] = useState('');
  const [wallpaper, setWallpaper] = useState<{ theme: ThemeId; url: string }>();
  const [wallpaperRevision, refreshWallpaper] = useState(0);
  const [savingWallpaper, setSavingWallpaper] = useState(false);
  const wallpaperUrl = wallpaper?.theme === themeId ? wallpaper.url : undefined;

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    void readWallpaper(themeId).then(image => {
      if (!active) return;
      url = image && URL.createObjectURL(image);
      setWallpaper(url ? { theme: themeId, url } : undefined);
    }).catch(() => {
      if (active) setWallpaper(undefined);
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [themeId, wallpaperRevision]);

  useEffect(() => {
    const channel = new BroadcastChannel('cuqui.start-wallpapers');
    channel.onmessage = () => refreshWallpaper(revision => revision + 1);
    return () => channel.close();
  }, []);

  async function changeWallpaper(file?: File) {
    setSavingWallpaper(true);
    setNotice('');
    try {
      if (file) {
        const url = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      await writeWallpaper(themeId, file);
      refreshWallpaper(revision => revision + 1);
      const channel = new BroadcastChannel('cuqui.start-wallpapers');
      channel.postMessage(themeId);
      channel.close();
    } catch {
      setNotice(file ? 'Could not use this image as a wallpaper.' : 'Could not reset the wallpaper.');
    } finally {
      setSavingWallpaper(false);
    }
  }

  const [dragging, setDragging] = useState('');
  const [moving, setMoving] = useState<Widget>();
  const [now, setNow] = useState(() => new Date());
  const hasClock = options.slots.Clock !== undefined;
  const hasCalendar = options.slots.Calendar !== undefined;
  useEffect(() => {
    if (!hasClock && !hasCalendar) return;
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = new Date();
      setNow(current);
      const next = new Date(current);
      if (hasClock) next.setMinutes(current.getMinutes() + 1, 0, 0);
      else next.setHours(24, 0, 0, 0);
      timer = window.setTimeout(tick, next.getTime() - current.getTime());
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [hasClock, hasCalendar]);
  function place(widget: Widget, index: number) {
    const slots = { ...options.slots };
    if (index < 0) delete slots[widget];
    else {
      const occupied = widgets.find(name => name !== widget && slots[name] === index);
      if (occupied) {
        if (slots[widget] === undefined) return;
        slots[occupied] = slots[widget];
      }
      slots[widget] = index;
    }
    change({ slots });
    setMoving(undefined);
  }
  const widgetSize = (widget: Widget): WidgetSize => widgetSizes.includes(options.sizes?.[widget] as WidgetSize)
    ? options.sizes[widget]! : 'medium';
  const resizeWidget = (widget: Widget, size: WidgetSize) => change({
    sizes: { ...options.sizes, [widget]: size },
  });
  const weather = options.city && <WeatherTile key={options.weatherCity?.id ?? options.city}
    city={options.city} place={options.weatherCity}
    alerts={options.alerts} fahrenheit={options.fahrenheit} />;
  function change(patch: Partial<typeof defaults>) {
    const next = { ...(window.cuquiGecko ? loadOptions() : options), ...patch };
    setOptions(next);
    if (window.cuquiGecko) window.cuquiGecko.setStartOptions(JSON.stringify(next));
    else writeStoredJson('cuqui.startOptions', next);
  }
  async function requestAlerts(enabled: boolean) {
    setNotice('');
    if (enabled) {
      try {
        if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') {
          setNotice('Allow notifications to receive weather alerts.');
          return;
        }
      } catch {
        setNotice('Notifications unavailable in this window.');
        return;
      }
    }
    change({ alerts: enabled });
  }

  function dropTile(event: DragEvent, index: number) {
    event.preventDefault();
    event.stopPropagation();
    if (dragging) {
      const from = shortcuts.findIndex(item => item.id === dragging);
      if (from < 0) return;
      const next = [...shortcuts];
      const [tile] = next.splice(from, 1);
      next.splice(index, 0, tile);
      onChangeShortcuts(next);
      setDragging('');
      return;
    }
    if (shortcuts.length >= MAX_SHORTCUTS) {
      setNotice('Remove a tile before adding another.');
      return;
    }
    const raw = event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
    try {
      const link = new URL(raw.split('\n').find(line => !line.startsWith('#'))?.trim() || '');
      if (!['http:', 'https:'].includes(link.protocol)) throw new Error();
      const next = [...shortcuts];
      next.splice(index, 0, { id: crypto.randomUUID(), label: link.hostname, url: link.href });
      onChangeShortcuts(next);
      change({ tiles: true });
      setNotice('');
    } catch {
      setNotice('Drop a website link here.');
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      onOpenCommandPalette?.();
      return;
    }
    onNavigate(trimmed);
  };

  const updateShortcut = (id: string, patch: Partial<QuickShortcut>) => {
    onChangeShortcuts(
      shortcuts.map((shortcut) => (shortcut.id === id ? { ...shortcut, ...patch } : shortcut)),
    );
  };

  const addShortcut = () => {
    if (shortcuts.length >= MAX_SHORTCUTS) return;
    const used = new Set(shortcuts.map((shortcut) => shortcut.id));
    let n = shortcuts.length + 1;
    let id = `shortcut-${n}`;
    while (used.has(id)) {
      n += 1;
      id = `shortcut-${n}`;
    }
    if (!options.tiles) change({ tiles: true });
    onChangeShortcuts([...shortcuts, { id, label: 'New shortcut', url: 'https://' }]);
  };

  const removeShortcut = (id: string) => {
    onChangeShortcuts(shortcuts.filter((shortcut) => shortcut.id !== id));
  };

  return (
    <div className="start-page" data-custom-wallpaper={wallpaperUrl ? 'true' : undefined}
      style={wallpaperUrl ? { backgroundImage: 'url("' + wallpaperUrl + '")' } : undefined}
      onDragOver={event => {
      if (dragging || event.dataTransfer.types.includes('text/uri-list') ||
          event.dataTransfer.types.includes('text/plain')) event.preventDefault();
    }} onDrop={event => dropTile(event, shortcuts.length)}>
      <div className="widget-grid" data-editing={editing} data-placing={!!moving}>
        {Array.from({ length: 6 }, (_, index) => {
          const widget = widgets.find(name => options.slots[name] === index);
          if (!widget && !moving) return null;
          const canPlace = !!moving && (!widget || options.slots[moving] !== undefined);
          return <div className={'widget-slot' + (widget ? ' occupied' : '')} key={index}
            data-size={widget ? widgetSize(widget) : 'small'}
            data-side={index < 3 ? 'left' : 'right'}
            style={{ gridArea: `${index % 3 + 1} / ${index < 3 ? 1 : 3}` }}
            draggable={editing && !!widget}
            onDragStart={e => {
              if (!widget) return;
              e.dataTransfer.setData('application/x-cuqui-widget', widget);
              e.dataTransfer.effectAllowed = 'move';
              setMoving(widget);
            }}
            onDragEnd={() => setMoving(undefined)}
            onDragOver={e => { if (canPlace) e.preventDefault(); }}
            onDrop={e => {
              if (!moving) return;
              e.preventDefault();
              e.stopPropagation();
              if (canPlace) place(moving, index);
            }}>
            {widget === 'Clock' && <ClockWidget now={now} />}
            {widget === 'Calendar' && <CalendarWidget now={now} />}
            {widget === 'Weather' && (weather || <div className="home-widget widget-weather weather-empty"><button onClick={() => setEditing(true)}>Choose a city</button></div>)}
            {editing && widget && <div className="widget-edit-actions">
              <button className="widget-drag-button" title={`Move ${widget}`} aria-label={`Move ${widget}`}
                onClick={() => setMoving(moving === widget ? undefined : widget)}><WidgetMoveIcon /></button>
              <button title={`Remove ${widget}`} aria-label={`Remove ${widget}`} onClick={() => place(widget, -1)}><X size={14} /></button>
              <WidgetResizeHandle size={widgetSize(widget)} onSize={size => resizeWidget(widget, size)} />
            </div>}
            {!widget && moving && <button type="button" className="widget-place" onClick={() => place(moving, index)}>Place {moving} here</button>}
            {widget && moving && moving !== widget && canPlace && <button type="button" className="widget-swap" onClick={() => place(moving, index)}>Swap with {widget}</button>}
          </div>;
        })}
      </div>
      <div className="start-content">
        {options.logo && <h1 style={{ color: wordmarkColor }}><img src={themeId === 'astolfo-blossom' ? './cuqui-astolfo.png' : './cuqui-icon.png'} alt="" />Cuqui</h1>}
        <form className="start-search" onSubmit={handleSubmit}>
          {searchCharacter && showSearchCharacter &&
            <img className="start-search-character" src={searchCharacter} alt="" draggable={false} />}
          <Search size={20} />
          <input
            type="text"
            value={query}
            onKeyDown={e => {
              if (bang && e.key === 'Tab' && !e.shiftKey && !e.nativeEvent.isComposing &&
                  (!bang.target || !query.includes(' '))) {
                e.preventDefault();
                setQuery(bang.completion);
              }
            }}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search the web or enter an address"
            aria-label="Search the web or enter an address"
          />
          {bang && <span className="bang-hint" role="status" title={bang.host}>
            {bang.target ? bang.name : `Tab → !${bang.tag} · ${bang.name}`}
          </span>}
          <button type="submit" aria-label="Go" disabled={!query.trim() && !onOpenCommandPalette}>
            <ArrowRight size={19} />
          </button>
        </form>
        {options.tiles && shortcuts.length > 0 && (
          <div className="start-links" data-compact={options.compact}>
            {shortcuts.map((item, index) => (
              <button key={item.id} title={item.url} draggable
                onDragStart={event => {
                  setDragging(item.id);
                  event.dataTransfer.setData('text/uri-list', item.url);
                  event.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragEnd={() => setDragging('')}
                onDrop={event => dropTile(event, index)}
                onClick={() => onNavigate(item.url)}>
                <span aria-hidden="true">{item.icon || item.label.slice(0, 1).toUpperCase()}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      {notice && <div role="status">{notice}</div>}
      {editing && (
        <div
          className="cuqui-card customize-card"
          style={{
            width: '100%',
            maxWidth: '540px',
            padding: '16px',
            borderRadius: 'var(--radius-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div className="home-options">
            <strong>Appearance</strong>
            <div className="custom-row">
              <span>Cuqui text color</span>
              <div className="color-choices" role="group" aria-label="Cuqui text color">
                {['#fafafa', '#292633', '#ffac62', '#ff91bb', '#b39aff', '#74beff', '#63d5b1'].map(color =>
                  <button type="button" key={color} style={{ backgroundColor: color }}
                    aria-label={color} title={color} aria-pressed={currentColor === color}
                    onClick={() => setTextColor(color)} />)}
                <label className="picker-button">
                  <Pipette size={14} />{currentColor.toUpperCase()}
                  <input type="color" aria-label="Custom Cuqui text color" value={currentColor}
                    onChange={event => setTextColor(event.target.value)} />
                </label>
                {wordmarkColor && <button type="button" aria-label="Reset text color" title="Reset text color"
                  onClick={() => {
                    const wordmarkColors = { ...options.wordmarkColors };
                    delete wordmarkColors[themeId];
                    change({ wordmarkColors });
                  }}>Reset</button>}
              </div>
            </div>
            <div className="custom-row">
              <span>Background</span>
              <div className="background-actions">
                {wallpaperUrl && <button type="button" disabled={savingWallpaper}
                  onClick={() => void changeWallpaper()}>Restore theme</button>}
                <label className="picker-button">
                  <ImagePlus size={15} />
                  {savingWallpaper ? 'Saving…' : wallpaperUrl ? 'Change image' : 'Choose image'}
                  <input type="file" accept="image/*" aria-label="Choose wallpaper image" disabled={savingWallpaper}
                    onChange={event => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = '';
                      if (file) void changeWallpaper(file);
                    }} />
                </label>
              </div>
            </div>
            <strong>Layout</strong>
            <div className="layout-options">
              {searchCharacter && <label>
                <input type="checkbox" checked={showSearchCharacter} onChange={event => change({
                  hiddenSearchCharacters: { ...options.hiddenSearchCharacters, [themeId]: !event.target.checked },
                })} />
                Show search bar character
              </label>}
              <label><input type="checkbox" checked={options.logo}
                onChange={e => change({ logo: e.target.checked })} />Logo</label>
              <label><input type="checkbox" checked={options.tiles}
                onChange={e => change({ tiles: e.target.checked })} />Tiles</label>
              <label><input type="checkbox" disabled={!options.tiles} checked={options.compact}
                onChange={e => change({ compact: e.target.checked })} />Compact tiles</label>
            </div>
            <strong>Widgets</strong>
            <small>Choose a widget and a spot. Drag its corner or select a size to resize it.</small>
            <div className="widget-tray">
              {widgets.map(name => <div className="widget-tray-item" key={name}>
                <button draggable aria-pressed={moving === name}
                  onClick={() => setMoving(moving === name ? undefined : name)}
                  onDragStart={e => {
                    e.dataTransfer.setData('application/x-cuqui-widget', name);
                    setMoving(name);
                  }}
                  onDragEnd={() => setMoving(undefined)}>{name}</button>
                {options.slots[name] !== undefined && <select aria-label={`${name} size`} value={widgetSize(name)}
                  onChange={e => resizeWidget(name, e.target.value as WidgetSize)}>
                  {widgetSizes.map(size => <option value={size} key={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
                </select>}
              </div>)}
            </div>
            <WeatherCityPicker city={options.city}
              onSelect={weatherCity => {
                const index = options.slots.Weather ?? [3, 0, 4, 1, 5, 2].find(i => !Object.values(options.slots).includes(i));
                change({ city: formatWeatherCity(weatherCity), weatherCity,
                  ...(index !== undefined ? { slots: { ...options.slots, Weather: index } } : {}) });
              }}
              onRemove={() => change({ city: '', weatherCity: null, alerts: false })} />
            {options.city && <>
              <label><input type="checkbox" checked={options.fahrenheit}
                onChange={e => change({ fahrenheit: e.target.checked })} />Fahrenheit</label>
              <label><input type="checkbox" checked={options.alerts}
                onChange={e => void requestAlerts(e.target.checked)} />Rain, snow and storm alerts</label>
            </>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={sectionLabel}>Shortcuts</span>
              <button
                type="button"
                onClick={addShortcut}
                disabled={shortcuts.length >= MAX_SHORTCUTS}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '10px',
                  opacity: shortcuts.length >= MAX_SHORTCUTS ? 0.45 : 1,
                }}
                className="cuqui-inset"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            {shortcuts.length === 0 && (
              <span style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                No shortcuts yet. Add one to show it on this page.
              </span>
            )}
            <small>Drag tiles to reorder, or drop a website link on this page to add it.</small>
            {shortcuts.map((shortcut) => (
              <div className="shortcut-edit" key={shortcut.id} style={rowStyle}>
                <input className="cuqui-inset" placeholder="+" maxLength={12}
                  aria-label={`Icon or emoji for ${shortcut.label}`}
                  style={{ width: 38, padding: 6, textAlign: 'center' }}
                  value={shortcut.icon || ''}
                  onChange={e => updateShortcut(shortcut.id, { icon: e.target.value })} />
                <input
                  type="text"
                  defaultValue={shortcut.label}
                  maxLength={28}
                  aria-label={`Shortcut name for ${shortcut.label}`}
                  onChange={e => updateShortcut(shortcut.id, { label: e.target.value })}
                  className="cuqui-inset"
                  style={{ ...inputStyle, flex: '0 1 160px' }}
                />
                <input
                  type="text"
                  defaultValue={shortcut.url}
                  aria-label={`Shortcut address for ${shortcut.label}`}
                  onChange={e => {
                    if (e.target.value.trim()) updateShortcut(shortcut.id, { url: normalizeShortcutUrl(e.target.value) });
                  }}
                  className="cuqui-inset"
                  style={{ ...inputStyle, fontFamily: 'var(--font-sans)', fontSize: '11px' }}
                />
                <button
                  type="button"
                  title={`Remove ${shortcut.label}`}
                  onClick={() => removeShortcut(shortcut.id)}
                  style={smallIconButton}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      </div>
      <div className="start-tools">
        <button onClick={() => { setMoving(undefined); setEditing(!editing); }} aria-expanded={editing}>
          {editing ? <X size={16} /> : <SlidersHorizontal size={16} />}
          {editing ? 'Done' : 'Customize'}
        </button>
        <button onClick={() => onNavigate('cuqui://theme')} aria-label="Cuqui settings" title="Cuqui settings">
          <Settings size={18} />
        </button>
      </div>
    </div>
  );
}
