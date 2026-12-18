// Adapted from Torii's Widgets registry, cleanState, fillDefaults and responsive
// layout routines. See public/home-licenses.txt. Geometry is separate from data.
import type { WeatherCity } from '../data/weather';

export const Widgets = {
  logo: ['Cuqui', 8, 3],
  search: ['Search', 12, 3],
  links: ['Shortcuts', 12, 4],
  bookmarks: ['Bookmarks & folders', 7, 7],
  topsites: ['Frequent sites', 7, 6],
  recent: ['Recently closed', 7, 6],
  clock: ['Digital clock', 6, 4],
  analog: ['Analog clock', 5, 6],
  calendar: ['Calendar', 6, 7],
  weather: ['Weather', 7, 7],
  notes: ['Notes', 6, 6],
  todo: ['To-do list', 6, 6],
  pomodoro: ['Pomodoro', 6, 5],
  countdown: ['Countdown', 6, 4],
  habits: ['Habits', 7, 6],
  pic: ['Picture', 6, 6],
  text: ['Floating text', 6, 3],
} as const;
export type Kind = keyof typeof Widgets;
export const kinds = Object.keys(Widgets) as Kind[];
export const fonts = {
  inherit: 'inherit',
  system: 'system-ui',
  'League Spartan': '"League Spartan", system-ui',
  'Times New Roman': '"Times New Roman", Times, "Liberation Serif", serif',
  Inter: 'Inter, system-ui',
  Montserrat: 'Montserrat, system-ui',
  'Playfair Display': '"Playfair Display", Georgia, serif',
  'Roboto Mono': '"Roboto Mono", monospace',
  Arial: 'Arial, "Liberation Sans", sans-serif',
  Verdana: 'Verdana, sans-serif',
  Georgia: 'Georgia, serif',
  serif: 'Georgia, serif',
  mono: 'ui-monospace, monospace',
  rounded: 'ui-rounded, system-ui',
};
export const ranges = {
  size: [10, 96, 16],
  weight: [100, 900, 400],
  opacity: [5, 100, 100],
  alpha: [0, 100, 82],
  radius: [0, 96, 18],
  blur: [0, 40, 0],
  border: [0, 8, 0],
  padding: [0, 48, 12],
  gap: [0, 40, 8],
};
export const choices = {
  font: Object.keys(fonts),
  align: ['center', 'left', 'right'],
  surface: ['inherit', 'solid', 'glass', 'transparent'],
  shadow: ['inherit', 'none', 'soft', 'deep'],
  fit: ['contain', 'cover', 'fill'],
  ratio: ['auto', '1/1', '4/3', '16/9', '3/4', '9/16'],
};
export type Look = Partial<
  Record<keyof typeof ranges, number> &
    Record<keyof typeof choices | 'color' | 'background' | 'stroke' | 'family', string>
>;
export type Row = { label: string; done: boolean; days: string[] };
export type Data = {
  text?: string;
  date?: string;
  media?: string;
  rows?: Row[];
  city?: string;
  place?: WeatherCity;
  fahrenheit?: boolean;
  compact?: boolean;
  hideCharacter?: boolean;
  seconds?: boolean;
  hour12?: boolean;
  work?: number;
  rest?: number;
  phase?: 'work' | 'rest';
  left?: number;
  endsAt?: number;
};
export type Box = { x: number; y: number; w: number; h: number };
export const bucketOf = (w: number) => (w < 700 ? 'sm' : w < 1400 ? 'md' : 'lg');
export type Bucket = ReturnType<typeof bucketOf>;
export type Item = {
  id: string;
  type: Kind;
  data: Data;
  look: Look;
  free?: Partial<Record<Bucket, FreeBox>>;
  positions: Partial<Record<Bucket, Box>>;
};
export type Background = {
  mode: 'theme' | 'photo' | 'gradient' | 'plain';
  a: string;
  b: string;
  dim: number;
  blur: number;
  media?: string;
};
export type Layout = {
  legacy?: boolean;
  id: string;
  name: string;
  items: Item[];
  bg: Background;
  flow: boolean;
  freePlacement?: boolean;
};
export type Profile = {
  version: 1;
  revision: number;
  active: string;
  spaces: Record<string, string>;
  layouts: Layout[];
};
export const uid = () => crypto.randomUUID() as string;
export const create = (type: Kind, id = uid()): Item => ({ type, id, positions: {}, look: {}, data: {} });
export const factory = (id = uid(), name = 'Cuqui'): Layout => ({
  id,
  name,
  items: (['logo', 'search', 'links'] as const).map((type) => create(type, type)),
  flow: true,
  bg: { mode: 'theme', a: '#354463', b: '#171a26', dim: 0, blur: 0 },
});
export const cols = (bucket: Bucket) => (bucket === 'sm' ? 8 : 24);
export const geom = ({ x, y, w, h }: Box) => ({ x, y, w, h });
const SOURCES: Record<Bucket, Bucket[]> = { sm: ['sm', 'md', 'lg'], md: ['md', 'lg'], lg: ['lg', 'md'] };
export function shownPositions(items: Item[], bucket: Bucket) {
  const boxes: Record<string, Box> = Object.create(null);
  const columns = cols(bucket);
  let bottom = 0;
  for (const item of items) {
    const src = SOURCES[bucket].find((b) => item.positions[b]);
    const pos = src && item.positions[src];
    const [, width, height] = Widgets[item.type];
    const stack = bucket === 'sm' && src !== 'sm';
    const w = stack ? columns : Math.min(columns, pos?.w ?? width);
    const h = pos?.h ?? height;
    const x = stack ? 0 : Math.min(columns - w, pos?.x ?? Math.floor((columns - w) / 2));
    let y = stack ? bottom : (pos?.y ?? bottom);
    for (;;) {
      const hit = Object.values(boxes).find(
        (r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y,
      );
      if (!hit) break;
      y = hit.y + hit.h;
    }
    boxes[item.id] = { x, y, w, h };
    bottom = Math.max(bottom, y + h);
  }
  return boxes;
}
export function commitPositions(layout: Layout, bucket: Bucket, boxes: Record<string, Box>): Layout {
  return {
    ...layout,
    flow: false,
    items: layout.items.map((i) =>
      !boxes[i.id] ? i : { ...i, positions: { ...i.positions, [bucket]: geom(boxes[i.id]) } },
    ),
  };
}
// Horizontal values are fractions of the canvas. Vertical values are CSS pixels
// so moving the bottom widget cannot rescale everything above it.
export type FreeBox = Box & { layer: number };
export function freePositions(items: Item[], bucket: Bucket) {
  const grid = shownPositions(items, bucket);
  const result: Record<string, FreeBox> = Object.create(null);
  for (const [index, item] of items.entries()) {
    const p = grid[item.id];
    const saved =
      item.free?.[bucket] ?? (bucket === 'sm' ? undefined : item.free?.[bucket === 'md' ? 'lg' : 'md']);
    result[item.id] = saved ?? {
      x: p.x / cols(bucket),
      y: p.y * 36,
      w: p.w / cols(bucket),
      h: p.h * 36,
      layer: index,
    };
  }
  return result;
}
// Transform measured default-preview rectangles into grid cells only after a
// deliberate move, resize or insertion. Opening the inspector stays read-only.
export function gridFromFree(
  positions: Record<string, FreeBox>,
  width: number,
  bucket: Bucket,
  first?: string,
) {
  const columns = cols(bucket);
  const ids = Object.keys(positions);
  if (first && ids.includes(first)) {
    ids.splice(ids.indexOf(first), 1);
    ids.unshift(first);
  }
  const items = ids.map((id) => {
    const p = positions[id];
    const w = clamp(Math.round(p.w * columns), 2, columns);
    const h = clamp(Math.round(p.h / 36), 2, 30);
    return {
      ...create('logo', id),
      positions: {
        [bucket]: {
          x: clamp(Math.round(p.x * columns), 0, columns - w),
          y: clamp(Math.round(p.y / 36), 0, 1440),
          w,
          h,
        },
      },
    };
  });
  // width is supplied by the editor; an unmeasured canvas must not commit.
  return width > 0 ? shownPositions(items, bucket) : {};
}

export type Guides = { x?: number; y?: number };
// Smart guides use CSS pixel distance, independent of column count or window
// width. Only the nearest useful edge/center on each axis is selected.
export function snapFree(
  box: FreeBox,
  others: FreeBox[],
  width: number,
  height: number,
  resize: boolean,
  threshold = 7,
) {
  const guides: Guides = {};
  const p = { ...box };
  if (width <= 0) return { box: p, guides };
  const nearest = (anchors: number[], targets: number[], valid: (delta: number) => boolean) => {
    let best: { delta: number; target: number } | undefined;
    for (const anchor of anchors)
      for (const target of targets) {
        const delta = target - anchor;
        if (Math.abs(delta) <= threshold && valid(delta) && (!best || Math.abs(delta) < Math.abs(best.delta)))
          best = { delta, target };
      }
    return best;
  };
  const targetsX = [
    0,
    width / 2,
    width,
    ...others.flatMap((o) => [o.x * width, (o.x + o.w / 2) * width, (o.x + o.w) * width]),
  ];
  const targetsY = [0, height / 2, height, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const x1 = p.x * width,
    x2 = (p.x + p.w) * width,
    y1 = p.y,
    y2 = p.y + p.h;
  const sx = nearest(resize ? [x2] : [x1, (x1 + x2) / 2, x2], targetsX, (d) =>
    resize
      ? p.w * width + d >= Math.min(84, width - x1) - 0.001 && x2 + d <= width + 0.001
      : x1 + d >= -0.001 && x2 + d <= width + 0.001,
  );
  const sy = nearest(resize ? [y2] : [y1, (y1 + y2) / 2, y2], targetsY, (d) =>
    resize ? p.h + d >= 62 && p.h + d <= 2400 : y1 + d >= 0 && y1 + d <= 54000,
  );
  if (sx) {
    if (resize) p.w = (x2 + sx.delta - x1) / width;
    else p.x = clamp((x1 + sx.delta) / width, 0, 1 - p.w);
    guides.x = sx.target;
  }
  if (sy) {
    if (resize) p.h += sy.delta;
    else p.y += sy.delta;
    guides.y = sy.target;
  }
  return { box: p, guides };
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
export function moveFree(start: FreeBox, width: number, dx: number, dy: number, resize: boolean): FreeBox {
  const minWidth = Math.min(1, 84 / width);
  if (resize)
    return {
      ...start,
      w: clamp(start.w + dx / width, Math.min(minWidth, 1 - start.x), 1 - start.x),
      h: clamp(start.h + dy, 62, 2400),
    };
  return { ...start, x: clamp(start.x + dx / width, 0, 1 - start.w), y: clamp(start.y + dy, 0, 54000) };
}
export function commitFree(layout: Layout, bucket: Bucket, id: string, box: FreeBox): Layout {
  const positions = freePositions(layout.items, bucket);
  const order = Object.keys(positions)
    .filter((k) => k !== id)
    .sort((a, b) => positions[a].layer - positions[b].layer);
  order.push(id);
  return {
    ...layout,
    items: layout.items.map((i) => ({
      ...i,
      free: { ...i.free, [bucket]: { ...(i.id === id ? box : positions[i.id]), layer: order.indexOf(i.id) } },
    })),
  };
}
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;
export const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const validId = (v: unknown): v is string =>
  typeof v === 'string' && /^[\w-]{1,80}$/.test(v) && !(v in Object.prototype);
function fillDefaults(raw: unknown): Look {
  const look: Look = {};
  if (!obj(raw)) return look;
  for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
    if (typeof raw[key] === 'number')
      look[key] = num(raw[key], ranges[key][0], ranges[key][1], ranges[key][2]);
  }
  for (const key of Object.keys(choices) as (keyof typeof choices)[]) {
    if (choices[key].includes(str(raw[key]))) look[key] = str(raw[key]);
  }
  for (const k of ['color', 'background', 'stroke'] as const) if (hex(raw[k])) look[k] = raw[k];
  if (/^[\p{L}\d _-]{1,60}$/u.test(str(raw.family))) look.family = str(raw.family);
  return look;
}
function cleanData(v: unknown, imported: boolean): Data {
  if (!obj(v)) return {};
  const d: Data = {
    text: str(v.text, 12000),
    date: str(v.date, 16),
    compact: v.compact === true,
    fahrenheit: v.fahrenheit === true,
    seconds: v.seconds === true,
    hideCharacter: typeof v.hideCharacter === 'boolean' ? v.hideCharacter : undefined,
  };
  if (typeof v.hour12 === 'boolean') d.hour12 = v.hour12;
  if (!imported) {
    d.city = str(v.city, 120);
    const place = v.place;
    if (
      obj(place) &&
      typeof place.id === 'number' &&
      Number.isSafeInteger(place.id) &&
      typeof place.latitude === 'number' &&
      Math.abs(place.latitude) <= 90 &&
      typeof place.longitude === 'number' &&
      Math.abs(place.longitude) <= 180
    ) {
      d.place = { id: place.id, name: str(place.name), latitude: place.latitude, longitude: place.longitude };
    }
    if (validId(v.media)) d.media = v.media;
  }
  if (Array.isArray(v.rows))
    d.rows = v.rows
      .slice(0, 60)
      .filter(obj)
      .map((r) => ({
        label: str(r.label, 120),
        done: r.done === true,
        days: Array.isArray(r.days)
          ? r.days.filter((x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)).slice(-366)
          : [],
      }));
  d.work = num(v.work, 1, 120, 25);
  d.rest = num(v.rest, 1, 60, 5);
  d.phase = v.phase === 'rest' ? 'rest' : 'work';
  if (typeof v.left === 'number') d.left = num(v.left, 0, 7200000, 0);
  if (!imported && typeof v.endsAt === 'number') d.endsAt = num(v.endsAt, 0, Date.now() + 7200000, 0);
  return d;
}
export function cleanLayout(raw: unknown, imported = false): Layout {
  if (!obj(raw) || !validId(raw.id) || !Array.isArray(raw.items) || raw.items.length > 48)
    throw Error('Invalid layout');
  const layout = factory(imported ? uid() : raw.id, str(raw.name, 40) || 'Untitled');
  layout.freePlacement = raw.freePlacement === true;
  layout.legacy = !imported && raw.legacy === true;
  const seen = new Set<string>();
  layout.items = raw.items.map((v) => {
    if (!obj(v) || !validId(v.id) || seen.has(v.id) || !kinds.includes(v.type as Kind))
      throw Error('Invalid widget');
    seen.add(v.id);
    const i = create(v.type as Kind, v.id);
    i.look = fillDefaults(v.look);
    i.data = cleanData(v.data, imported);
    if (obj(v.free))
      for (const b of ['sm', 'md', 'lg'] as const) {
        const p = v.free[b];
        if (!obj(p)) continue;
        const fraction = (n: unknown, fallback: number) =>
          typeof n === 'number' && Number.isFinite(n) ? n : fallback;
        const w = clamp(fraction(p.w, 0.3), 0.015, 1);
        (i.free ??= {})[b] = {
          w,
          x: clamp(fraction(p.x, 0), 0, 1 - w),
          y: clamp(fraction(p.y, 0), 0, 54000),
          h: clamp(fraction(p.h, 144), 62, 2400),
          layer: num(p.layer, 0, 47, 0),
        };
      }
    if (obj(v.positions))
      for (const b of ['sm', 'md', 'lg'] as const) {
        const p = v.positions[b];
        if (obj(p))
          i.positions[b] = {
            x: num(p.x, 0, cols(b) - 1, 0),
            y: num(p.y, 0, 1440, 0),
            w: num(p.w, 2, cols(b), 4),
            h: num(p.h, 2, 30, 4),
          };
      }
    return i;
  });
  layout.flow = raw.flow === true && layout.items.every((i) => ['logo', 'search', 'links'].includes(i.type));
  const bg = raw.bg;
  if (obj(bg)) {
    if (bg.mode === 'gradient' || bg.mode === 'plain') layout.bg.mode = bg.mode;
    if (!imported && bg.mode === 'photo' && validId(bg.media))
      Object.assign(layout.bg, { mode: 'photo', media: bg.media });
    if (hex(bg.a)) layout.bg.a = bg.a;
    if (hex(bg.b)) layout.bg.b = bg.b;
    layout.bg.blur = num(bg.blur, 0, 40, 0);
    layout.bg.dim = num(bg.dim, 0, 90, 0);
  }
  return layout;
}
export function cleanState(raw: unknown): Profile {
  if (
    !obj(raw) ||
    raw.version !== 1 ||
    !Array.isArray(raw.layouts) ||
    !raw.layouts.length ||
    raw.layouts.length > 16
  )
    throw Error('Unsupported profile');
  const layouts = raw.layouts.map((l) => cleanLayout(l));
  const ids = new Set(layouts.map((l) => l.id));
  if (ids.size !== layouts.length) throw Error('Duplicate layout');
  const spaces = Object.fromEntries(
    Object.entries(obj(raw.spaces) ? raw.spaces : {}).filter(
      ([k, v]) => validId(k) && typeof v === 'string' && ids.has(v),
    ),
  ) as Record<string, string>;
  return {
    version: 1,
    layouts,
    spaces,
    active: validId(raw.active) && ids.has(raw.active) ? raw.active : layouts[0].id,
    revision: num(raw.revision, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}
export function fromLegacy(raw: unknown): Profile {
  const l = factory('default');
  l.legacy = true;
  const v = obj(raw) ? raw : {};
  l.items = l.items.filter(
    (i) => !((i.type === 'logo' && v.logo === false) || (i.type === 'links' && v.tiles === false)),
  );
  for (const i of l.items) if (i.type === 'links') i.data.compact = v.compact === true;
  for (const [name, type] of [
    ['Clock', 'clock'],
    ['Calendar', 'calendar'],
    ['Weather', 'weather'],
  ] as const) {
    if (!obj(v.slots) || !Number.isInteger(v.slots[name])) continue;
    const i = create(type, type);
    if (type === 'weather') {
      i.data.place = cleanData({ place: v.weatherCity }, false).place;
      i.data.city = obj(v.weatherCity) ? str(v.weatherCity.name) : str(v.city);
      i.data.fahrenheit = v.fahrenheit === true;
    }
    const slot = Number(v.slots[name]);
    const large = obj(v.sizes) && v.sizes[name] === 'large';
    i.positions.md = { x: slot % 2 ? 17 : 0, y: slot > 1 ? 10 : 0, w: large ? 7 : 6, h: large ? 8 : 6 };
    l.items.push(i);
    l.flow = false;
  }
  return { version: 1, revision: 0, active: l.id, layouts: [l], spaces: {} };
}
