import { WidgetStudio } from './WidgetStudio';
import { useLayoutEffect, useRef, useState, type RefObject, type CSSProperties, type ReactNode } from 'react';
import { Copy, Trash2, X, Plus, GripVertical } from 'lucide-react';
import {
  choices,
  fonts,
  cleanLayout,
  create,
  factory,
  kinds,
  ranges,
  uid,
  Widgets,
  type Background,
  type Data,
  type Item,
  type Layout,
  type Look,
  type Profile,
} from './model';
import { WidgetPreview } from './WidgetPreview';
import { shrinkImage } from './profile';
import { WeatherCityPicker } from '../components/WeatherCityPicker';

type Files = Map<string, Blob>;
type Update = (fn: (p: Profile) => Profile, files?: Files) => void;
export type Change = (fn: (l: Layout) => Layout, files?: Files) => void;
const accept = 'image/png,image/jpeg,image/webp';
const titles: Record<string, string> = {
  size: 'Font size',
  alpha: 'Background opacity',
  gap: 'Spacing',
  stroke: 'Border color',
  color: 'Text color',
  family: 'Installed font',
};
const title = (k: string) => titles[k] || k[0].toUpperCase() + k.slice(1);
function Slider({
  name,
  min = 0,
  max,
  step = 1,
  value,
  onChange,
}: {
  name: string;
  min?: number;
  max: number;
  step?: number;
  value: number;
  onChange: (n: number) => void;
}) {
  const label = title(name);
  const unit = ['alpha', 'opacity', 'dim'].includes(name) ? '%' : name === 'weight' ? '' : 'px';
  return (
    <label className="home-slider">
      <span>{label}</span>
      <output>
        {value}
        {unit}
      </output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={value + unit}
        style={{ '--fill': ((value - min) / (max - min)) * 100 + '%' } as CSSProperties}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
function StyleEditor({ item, patch }: { item: Item; patch: (v: Look) => void }) {
  const look = item.look;
  return (
    <details open>
      <summary>Appearance</summary>
      {(Object.keys(choices) as (keyof typeof choices)[]).map(
        (k) =>
          (item.type === 'pic' || !['fit', 'ratio'].includes(k)) && (
            <label key={k}>
              {title(k)}
              <select
                value={look[k] ?? choices[k][0]}
                onChange={(e) =>
                  patch({ [k]: e.target.value, ...(k === 'font' ? { family: undefined } : {}) })
                }
              >
                {choices[k].map((v) => (
                  <option
                    key={v}
                    value={v}
                    style={k === 'font' ? { fontFamily: fonts[v as keyof typeof fonts] } : undefined}
                  >
                    {title(v)}
                  </option>
                ))}
              </select>
            </label>
          ),
      )}
      <label>
        Installed font
        <input
          maxLength={60}
          placeholder="Use theme"
          value={look.family || ''}
          onChange={(e) => patch({ family: e.target.value.replace(/[^\p{L}\d _-]/gu, '') })}
        />
      </label>
      {(['color', 'background', 'stroke'] as const).map((k) => (
        <label key={k}>
          {title(k)}
          <input
            type="color"
            value={look[k] || (k === 'background' ? '#252938' : '#ffffff')}
            onChange={(e) => patch({ [k]: e.target.value })}
          />
        </label>
      ))}
      {(Object.keys(ranges) as (keyof typeof ranges)[]).map((k) => {
        const [min, max, def] = ranges[k];
        return (
          <Slider
            key={k}
            name={k}
            min={min}
            max={max}
            step={k === 'weight' ? 100 : 1}
            value={look[k] ?? def}
            onChange={(v) => patch({ [k]: v })}
          />
        );
      })}
      <button onClick={() => patch({})}>Use theme defaults</button>
    </details>
  );
}
export default function Editor({
  panelPosition,
  profile,
  layout,
  space,
  hideCharacter,
  selected,
  selection,
  select,
  update,
  change,
  shortcuts,
  close,
}: {
  panelPosition: RefObject<{ x: number; y: number } | null>;
  profile: Profile;
  layout: Layout;
  space: string;
  hideCharacter: boolean;
  selected: string;
  selection: string[];
  select: (id: string) => void;
  update: Update;
  change: Change;
  shortcuts: ReactNode;
  close: () => void;
}) {
  const [error, message] = useState('');
  const [confirm, ask] = useState('');
  const item = layout.items.find((i) => i.id === selected);
  const [studio, setStudio] = useState<'add' | 'edit' | null>(null);
  const full = layout.items.length >= 48;
  const pinned = !!profile.spaces[space];
  function mutate(fn: (i: Item) => Item, files?: Files) {
    change((l) => ({ ...l, items: l.items.map((i) => (i.id === selected ? fn(i) : i)) }), files);
  }
  function data(v: Data) {
    mutate((i) => ({ ...i, data: { ...i.data, ...v } }));
  }
  function background(v: Partial<Background>, files?: Files) {
    change((l) => ({ ...l, bg: { ...l.bg, ...v } }), files);
  }
  function add(i: Item) {
    if (full) return;
    change((l) => ({ ...l, flow: false, items: [...l.items, i] }));
    select(i.id);
  }
  function activate(id: string, extra?: Layout, files?: Files) {
    update(
      (p) => ({
        ...p,
        layouts: extra ? [...p.layouts, extra] : p.layouts,
        ...(pinned ? { spaces: { ...p.spaces, [space]: id } } : { active: id }),
      }),
      files,
    );
    select('');
  }
  function save(l: Layout, files?: Files) {
    if (profile.layouts.length >= 16) return message('Remove a layout first.');
    activate(l.id, l, files);
  }
  async function upload(file?: File, wall = false) {
    if (!file) return;
    try {
      const { id, blob } = await shrinkImage(file);
      const files = new Map([[id, blob]]);
      if (wall) background({ mode: 'photo', media: id }, files);
      else mutate((i) => ({ ...i, data: { ...i.data, media: id } }), files);
      message('');
    } catch {
      message('Choose a PNG, JPEG or WebP under 16 MB.');
    }
  }
  async function restore(file?: File) {
    if (!file) return;
    try {
      if (file.size > 4000000) throw Error();
      const raw = JSON.parse(await file.text());
      if (raw.version !== 1) throw Error();
      save(cleanLayout(raw.layout, true));
    } catch {
      message('Choose a valid Cuqui layout file under 4 MB.');
    }
  }
  function download() {
    const safe = cleanLayout(layout, true);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, layout: safe })], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cuqui-layout.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function destructive(action: string) {
    if (action !== confirm) {
      ask(action);
      return;
    }
    ask('');
    if (action === 'Delete layout')
      update((p) => {
        const layouts = p.layouts.filter((l) => l.id !== layout.id);
        return {
          ...p,
          layouts,
          active: p.active === layout.id ? layouts[0].id : p.active,
          spaces: Object.fromEntries(Object.entries(p.spaces).filter(([, id]) => id !== layout.id)),
        };
      });
    else if (action === 'Reset To Default') change(l => factory(l.id, l.name));
    else change((l) => ({ ...l, items: l.items.filter((i) => !selection.includes(i.id)) }));
    select('');
  }
  const danger = (action: string) => (
    <button onClick={() => destructive(action)}>
      <Trash2 size={14} />
      {confirm === action ? 'Confirm ' + action.toLowerCase() : action}
    </button>
  );
  const bg = layout.bg;
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ pointer: number; dx: number; dy: number } | null>(null);
  function place(x: number, y: number) {
    const el = panel.current!;
    const parent = el.offsetParent as HTMLElement;
    if (!parent) return;
    const left = Math.max(0, Math.min(x, parent.clientWidth - el.offsetWidth - 8));
    const top = Math.max(0, Math.min(y, parent.clientHeight - el.offsetHeight - 72));
    panelPosition.current = { x: left, y: top };
    Object.assign(el.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto' });
  }
  useLayoutEffect(() => {
    const el = panel.current!;
    const fit = () => {
      const point = panelPosition.current;
      if (point) place(point.x, point.y);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    if (el.offsetParent) observer.observe(el.offsetParent);
    return () => observer.disconnect();
  }, [panelPosition]);
  return (
    <aside ref={panel} className="home-panel" aria-label="Customize new tab">
      {studio && <WidgetStudio initial={studio === 'edit' ? item?.data : undefined}
        close={() => setStudio(null)} save={value => {
          if (studio === 'add') add({...create('custom'), data:value});
          else if (item?.type === 'custom') data(value);
          setStudio(null);
        }} />}
      <header>
        <div
          className="home-panel-grip"
          tabIndex={0}
          role="group"
          aria-label="Move Customize panel"
          title="Drag to move. Arrow keys move the panel. Double-click to reset."
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            const el = panel.current!;
            drag.current = {
              pointer: e.pointerId,
              dx: e.clientX - el.offsetLeft,
              dy: e.clientY - el.offsetTop,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d && d.pointer === e.pointerId) place(e.clientX - d.dx, e.clientY - d.dy);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onDoubleClick={() => {
            panelPosition.current = null;
            for (const key of ['left', 'right', 'top', 'bottom']) panel.current!.style.removeProperty(key);
          }}
          onKeyDown={(e) => {
            if (e.altKey || e.metaKey || e.ctrlKey) return;
            const step = e.shiftKey ? 1 : 12;
            const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
            if (!dx && !dy) return;
            e.preventDefault();
            const el = panel.current!;
            place(el.offsetLeft + dx, el.offsetTop + dy);
          }}
        >
          <GripVertical size={16} aria-hidden="true" />
          <strong>
            {selection.length > 1
              ? selection.length + ' selected'
              : item
                ? Widgets[item.type][0]
                : 'Customize'}
          </strong>
        </div>
        {item && <button onClick={() => select('')}>All widgets</button>}
        <button aria-label="Hide panel" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <label className="home-mode">
        <span>
          Free placement<small>Align to nearby edges and centers. Hold Shift to move without snapping.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Free placement"
          checked={!!layout.freePlacement}
          onChange={() => change((l) => ({ ...l, freePlacement: !l.freePlacement }))}
        />
      </label>
      {layout.freePlacement && !item && layout.items.length > 0 && (
        <details>
          <summary>Find a widget</summary>
          {layout.items.map((i, n) => (
            <button key={i.id} onClick={() => select(i.id)}>
              {n + 1}. {Widgets[i.type][0]}
            </button>
          ))}
        </details>
      )}
      {error && <small role="alert">{error}</small>}
      <small>Ctrl or Cmd + click to select multiple widgets.</small>
      {item && selection.length > 1 ? (
        <>
          {danger('Remove selected')}
          <StyleEditor
            item={item}
            patch={(look) => {
              change((l) => ({
                ...l,
                items: l.items.map((i) =>
                  selection.includes(i.id)
                    ? { ...i, look: Object.keys(look).length ? { ...i.look, ...look } : {} }
                    : i,
                ),
              }));
            }}
          />
        </>
      ) : item ? (
        <>
          <div className="home-row">
            <button
              disabled={full}
              onClick={() => add({ ...item, id: uid(), positions: {}, free: undefined })}
            >
              <Copy size={14} />
              Duplicate
            </button>
            {danger('Remove widget')}
          </div>
          {item.type === 'custom' && <button type="button" onClick={() => setStudio('edit')}>Edit widget code</button>}
          {item.type === 'links' && (
            <>
              <label>
                Compact tiles
                <input
                  type="checkbox"
                  checked={!!item.data.compact}
                  onChange={(e) => data({ compact: e.target.checked })}
                />
              </label>
              {shortcuts}
            </>
          )}
          {item.type === 'search' && (
            <label>
              Hide theme character
              <input
                type="checkbox"
                checked={item.data.hideCharacter ?? hideCharacter}
                onChange={(e) => data({ hideCharacter: e.target.checked })}
              />
            </label>
          )}
          {['logo', 'pic', 'text', 'countdown'].includes(item.type) && (
            <label>
              {item.type === 'pic' ? 'Alt text' : item.type === 'logo' ? 'Logo text' : 'Text'}
              <input
                placeholder={item.type === 'logo' ? 'Cuqui' : undefined}
                maxLength={item.type === 'logo' ? 60 : 400}
                value={item.data.text || ''}
                onChange={(e) => data({ text: e.target.value })}
              />
            </label>
          )}
          {item.type === 'logo' && (
            <>
              <label>
                Logo image
                <input
                  type="file"
                  accept={accept}
                  onChange={(e) => {
                    void upload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              {item.data.media && (
                <button onClick={() => data({ media: undefined })}>Restore theme logo</button>
              )}
            </>
          )}
          {item.type === 'pic' && (
            <label>
              Picture
              <input type="file" accept={accept} onChange={(e) => void upload(e.target.files?.[0])} />
            </label>
          )}
          {item.type === 'weather' && (
            <>
              <small>City search and forecasts use Open-Meteo.</small>
              <WeatherCityPicker
                city={item.data.city || ''}
                onRemove={() => data({ city: '', place: undefined })}
                onSelect={(place) => data({ city: place.name, place })}
              />
              <label>
                Fahrenheit
                <input
                  type="checkbox"
                  checked={!!item.data.fahrenheit}
                  onChange={(e) => data({ fahrenheit: e.target.checked })}
                />
              </label>
            </>
          )}
          {item.type === 'quote' && <>
            <label>Show author<input type="checkbox" checked={!item.data.hideAuthor}
              onChange={e => data({ hideAuthor: !e.target.checked })} /></label>
            <label>Online quotes (DummyJSON)<input type="checkbox" checked={!item.data.offlineQuotes}
              onChange={e => data({ offlineQuotes: !e.target.checked })} /></label>
          </>}
          {['clock', 'analog'].includes(item.type) && (
            <label>
              Seconds
              <input
                type="checkbox"
                checked={!!item.data.seconds}
                onChange={(e) => data({ seconds: e.target.checked })}
              />
            </label>
          )}
          {item.type === 'clock' && (
            <label>
              Time format
              <select
                value={String(item.data.hour12)}
                onChange={(e) =>
                  data({ hour12: e.target.value === 'undefined' ? undefined : e.target.value === 'true' })
                }
              >
                <option value="undefined">System</option>
                <option value="true">12 hours</option>
                <option value="false">24 hours</option>
              </select>
            </label>
          )}
          {item.type === 'countdown' && (
            <label>
              Until
              <input
                type="datetime-local"
                value={item.data.date || ''}
                onChange={(e) => data({ date: e.target.value })}
              />
            </label>
          )}
          {item.type === 'pomodoro' &&
            (['work', 'rest'] as const).map((k) => (
              <label key={k}>
                {title(k)} minutes
                <input
                  type="number"
                  min="1"
                  max={k === 'work' ? 120 : 60}
                  value={item.data[k] ?? (k === 'work' ? 25 : 5)}
                  onChange={(e) =>
                    data({
                      [k]: Math.max(1, Math.min(+e.target.max, Math.round(+e.target.value))),
                      endsAt: undefined,
                      left: undefined,
                    })
                  }
                />
              </label>
            ))}
          <StyleEditor
            item={item}
            patch={(look) =>
              mutate((i) => ({ ...i, look: Object.keys(look).length ? { ...i.look, ...look } : {} }))
            }
          />
        </>
      ) : (
        <>
          <label>
            Layout
            <select value={layout.id} onChange={(e) => activate(e.target.value)}>
              {profile.layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Name
            <input
              maxLength={40}
              value={layout.name}
              onChange={(e) => change((l) => ({ ...l, name: e.target.value }))}
            />
          </label>
          {space && (
            <label>
              Pin layout to this Space
              <input
                type="checkbox"
                checked={pinned}
                onChange={() =>
                  update((p) => {
                    const spaces = { ...p.spaces };
                    if (pinned) delete spaces[space];
                    else spaces[space] = layout.id;
                    return { ...p, spaces };
                  })
                }
              />
            </label>
          )}
          <div className="home-row">
            <button onClick={() => save({ ...factory(), items: [], flow: false, name: 'Blank' })}>
              New blank
            </button>
            <button
              onClick={() => save({ ...layout, id: uid(), name: (layout.name + ' copy').slice(0, 40) })}
            >
              Save a copy
            </button>
          </div>
          <details>
            <summary>Manage layouts</summary>
            <small>
              Changes save automatically. Exports include notes and lists. Photos, weather locations and
              browser data stay here.
            </small>
            <button onClick={download}>Export JSON</button>
            <label>
              Import
              <input type="file" accept=".json" onChange={(e) => void restore(e.target.files?.[0])} />
            </label>
            {profile.layouts.length > 1 && danger('Delete layout')}
          </details>
          <details>
            <summary>Background</summary>
            <label>
              Source
              <select
                aria-label="Background source"
                value={bg.mode}
                onChange={(e) => background({ mode: e.target.value as Background['mode'], media: undefined })}
              >
                <option value="theme">Theme and saved wallpaper</option>
                <option value="plain">Theme only</option>
                <option value="gradient">Gradient</option>
                {bg.mode === 'photo' && <option value="photo">Photo</option>}
              </select>
            </label>
            <label>
              Upload
              <input
                type="file"
                aria-label="Upload wallpaper"
                accept={accept}
                onChange={(e) => void upload(e.target.files?.[0], true)}
              />
            </label>
            {bg.mode === 'gradient' &&
              (['a', 'b'] as const).map((k) => (
                <label key={k}>
                  {k === 'a' ? 'From' : 'To'}
                  <input type="color" value={bg[k]} onChange={(e) => background({ [k]: e.target.value })} />
                </label>
              ))}
            {(['blur', 'dim'] as const).map((k) => (
              <Slider
                key={k}
                name={k}
                max={k === 'blur' ? 40 : 90}
                value={bg[k]}
                onChange={(v) => background({ [k]: v })}
              />
            ))}
          </details>
          <strong>Add widget</strong>
          <button type="button" disabled={full} className="kit-add" onClick={() => setStudio('add')}><Plus size={15} /> Add Custom Widgets</button>
          <div className="home-library">
            {kinds.filter(k => k !== 'custom').map((k) => (
              <button key={k} disabled={full} onClick={() => add(create(k))}>
                <span className="widget-sample" aria-hidden="true">
                  <WidgetPreview kind={k} />
                </span>
                <span>
                  <Plus size={13} />
                  {Widgets[k][0]}
                </span>
              </button>
            ))}
          </div>
          <small>
            Drag the top handle to move. Resize from an edge or lower corner. Right-click a widget to edit it.
          </small>
          {confirm === 'Reset To Default' && <small>This clears widgets, notes and the background in this layout.</small>}
          {danger('Reset To Default')}
          {confirm === 'Reset To Default' && <button onClick={() => ask('')}>Cancel</button>}
        </>
      )}
    </aside>
  );
}
