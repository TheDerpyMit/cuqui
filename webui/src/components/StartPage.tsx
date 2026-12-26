import {
  bucketOf,
  cols,
  commitPositions,
  commitFree,
  gridFromFree,
  type FreeBox,
  fonts,
  fromLegacy,
  hex,
  shownPositions,
  type Item,
  type Look,
} from '../home/model';
import { usePhoto, useProfile } from '../home/profile';
import type { Change } from '../home/Editor';
import '../home/home.css';
import { type ThemeId } from '../data/themes';
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
} from 'react';
import { ArrowRight, Settings, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  readStoredJson,
  CuquiSpace,
  MAX_SHORTCUTS,
  normalizeShortcutUrl,
  QuickShortcut,
} from '../data/customize';

const defaults = {
  wordmarkColors: {} as Partial<Record<ThemeId, string>>,
  logo: true,
  compact: false,
  tiles: true,
};
function loadOptions() {
  try {
    const json = window.cuquiGecko?.getStartOptions();
    const saved = json ? JSON.parse(json) : readStoredJson('cuqui.startOptions', {});
    return { ...defaults, ...saved } as typeof defaults;
  } catch {
    return defaults;
  }
}

interface StartPageProps {
  themeId: ThemeId;
  onCover?: (value: boolean) => void;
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

const FreeCanvas = lazy(() => import('../home/FreeCanvas'));
const EditGrid = lazy(() => import('../home/EditGrid'));
const Editor = lazy(() => import('../home/Editor'));
const Widget = lazy(() => import('../home/Widgets'));

function SearchBox({
  onOpenCommandPalette,
  onNavigate,
}: Pick<StartPageProps, 'onOpenCommandPalette' | 'onNavigate'>) {
  const [query, setQuery] = useState('');
  const bang = query.trim() ? window.cuquiGecko?.bangHint?.(query) : null;
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      onOpenCommandPalette?.();
      return;
    }
    onNavigate(trimmed);
  };

  return (
    <form className="start-search" onSubmit={handleSubmit}>
      <Search size={20} />
      <input
        type="text"
        value={query}
        onKeyDown={(e) => {
          if (
            bang &&
            e.key === 'Tab' &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            (!bang.target || !query.includes(' '))
          ) {
            e.preventDefault();
            setQuery(bang.completion);
          }
        }}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search the web or enter an address"
        aria-label="Search the web or enter an address"
      />
      {bang && (
        <span className="bang-hint" role="status" title={bang.host}>
          {bang.target ? bang.name : `Tab → !${bang.tag} · ${bang.name}`}
        </span>
      )}
      <button type="submit" aria-label="Go" disabled={!query.trim() && !onOpenCommandPalette}>
        <ArrowRight size={19} />
      </button>
    </form>
  );
}

function appearance(l: Look, flat: boolean): CSSProperties {
  const glass = l.surface === 'glass';
  const clear = l.surface === 'transparent';
  const fill = l.background || 'var(--bg-canvas-mid)';
  const alpha = l.alpha ?? (glass ? 45 : 85);
  const surface = clear
    ? 'transparent'
    : flat && !l.background && l.alpha === undefined && (!l.surface || l.surface === 'inherit')
      ? undefined
      : 'color-mix(in srgb, ' + fill + ' ' + alpha + '%, transparent)';
  return {
    fontFamily: l.family ? '"' + l.family + '", system-ui' : fonts[l.font as keyof typeof fonts],
    fontSize: l.size,
    fontWeight: l.weight,
    textAlign: l.align as CSSProperties['textAlign'],
    alignItems: l.align === 'left' ? 'flex-start' : l.align === 'right' ? 'flex-end' : undefined,
    color: l.color,
    background: surface,
    opacity: (l.opacity ?? 100) / 100,
    backdropFilter: l.blur || glass ? 'blur(' + (l.blur ?? 16) + 'px)' : undefined,
    border: l.border ? l.border + 'px solid ' + (l.stroke || 'var(--border-glass)') : undefined,
    borderRadius: l.radius,
    padding: l.padding,
    gap: l.gap,
    boxShadow:
      l.shadow === 'soft'
        ? '0 6px 20px #0002'
        : l.shadow === 'deep'
          ? '0 12px 36px #0005'
          : l.shadow === 'none'
            ? 'none'
            : undefined,
  };
}

function LogoImage({ media, revision, fallback }: { media?: string; revision: number; fallback: string }) {
  const url = usePhoto(media, undefined, revision);
  return <img src={url || fallback} alt="" style={{ objectFit: 'contain' }} />;
}

export function StartPage({
  themeId,
  startOptions,
  shortcuts,
  onChangeShortcuts,
  onOpenCommandPalette,
  onNavigate,
  activeSpace,
  onCover,
}: StartPageProps) {
  const isolated = window.cuquiGecko?.homePrivate?.() ?? false;
  const parsedStartOptions = (() => {
    try {
      const raw = startOptions ?? window.cuquiGecko?.getStartOptions();
      const parsed = raw ? JSON.parse(raw) : readStoredJson('cuqui.startOptions', {});
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  })() as { showCustomizeButton?: boolean; showSettingsButton?: boolean };
  const showCustomizeButton = parsedStartOptions.showCustomizeButton !== false;
  const showSettingsButton = parsedStartOptions.showSettingsButton !== false;
  const [legacy] = useState(() => (isolated ? defaults : loadOptions()));
  const [initial] = useState(() => fromLegacy(legacy));
  const { profile, update, ready, issue, mediaRevision } = useProfile(initial, isolated);
  const active = profile.spaces[activeSpace] || profile.active;
  const layout = profile.layouts.find((l) => l.id === active) || profile.layouts[0];
  const [editing, setEditing] = useState(false);
  const panelPosition = useRef<{ x: number; y: number } | null>(null);
  const [panel, show] = useState(false);
  useEffect(() => {
    if (isolated || !ready || window.location.hash !== '#customize') return;
    setEditing(true);
    show(true);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [isolated, ready]);
  const [selection, setSelection] = useState<string[]>([]);
  const selected = selection.at(-1) || '';
  useEffect(() => setSelection([]), [active]);
  const [notice, setNotice] = useState('');
  const [dragging, setDragging] = useState('');
  const page = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({
    width: window.innerWidth - 40,
    height: Math.max(0, window.innerHeight - 126),
  });
  const [preset, setPreset] = useState<Record<string, FreeBox>>({});
  const flow = layout.flow && !layout.freePlacement;
  const [bucket, setBucket] = useState<ReturnType<typeof bucketOf>>(() => bucketOf(window.innerWidth - 40));
  // Measure the original flowing preset instead of creating unrelated cells at row zero.
  const slotSignature = layout.items.map((i) => i.id).join('|');
  useLayoutEffect(() => {
    const host = canvas.current!,
      container = page.current!;
    function measure() {
      const root = host.getBoundingClientRect();
      const css = getComputedStyle(container);
      const height = Math.max(
        0,
        container.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom),
      );
      const size = { width: root.width, height };
      setDimensions((old) => (old.width === size.width && old.height === size.height ? old : size));
      if (root.width > 0) setBucket(bucketOf(root.width));
      // The flowing preset needs individual widget rectangles only while editing.
      if (!editing || !flow || root.width <= 0) return;
      const next: Record<string, FreeBox> = {};
      const elements = host.querySelectorAll<HTMLElement>('[data-flow-slot]');
      const group = host.querySelector('.start-content')?.getBoundingClientRect();
      for (const [index, el] of Array.from(elements).entries()) {
        const r = el.getBoundingClientRect();
        next[el.dataset.flowSlot!] = {
          x: (r.left - root.left) / root.width,
          y: r.top - root.top,
          w: r.width / root.width,
          h: r.height,
          layer: index,
        };
      }
      // Offer a target for hidden empty shortcuts without moving the visible preset.
      for (const [index, id] of slotSignature.split('|').filter(Boolean).entries())
        if (!next[id] && group) {
          next[id] = {
            x: (group.left - root.left) / root.width,
            y: group.bottom - root.top + 26,
            w: group.width / root.width,
            h: 72,
            layer: index,
          };
        }
      setPreset((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    }
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(host);
    if (editing && flow) {
      for (const el of host.querySelectorAll('[data-flow-slot]')) ro.observe(el);
    }
    measure();
    return () => ro.disconnect();
  }, [editing, flow, layout.id, slotSignature, shortcuts.length]);
  const bg = layout.bg;
  const wallpaper = usePhoto(bg.media, !isolated && bg.mode === 'theme' ? themeId : undefined, mediaRevision);
  const image =
    bg.mode === 'gradient'
      ? 'linear-gradient(135deg,' + bg.a + ',' + bg.b + ')'
      : wallpaper
        ? 'url("' + wallpaper + '")'
        : undefined;
  useEffect(() => {
    onCover?.(!!image);
    return () => onCover?.(false);
  }, [!!image, onCover]);
  const change: Change = (fn, files) =>
    update(
      (p) => ({
        ...p,
        layouts: p.layouts.map((l) => {
          if (l.id !== layout.id) return l;
          let next = fn(l);
          if (l.flow && !l.freePlacement && dimensions.width > 0 && Object.keys(preset).length) {
            if (next.freePlacement && !l.items.some((i) => i.free?.[bucket])) {
              const pad = 5 / dimensions.width;
              next = {
                ...next,
                items: next.items.map((i) => {
                  const box = preset[i.id];
                  if (!box) return i;
                  const x = Math.max(0, box.x - pad);
                  return {
                    ...i,
                    free: {
                      ...i.free,
                      [bucket]: {
                        ...box,
                        x,
                        w: Math.min(1 - x, box.w + pad * 2),
                        y: Math.max(0, box.y - 5),
                        h: Math.max(62, box.h + 10),
                      },
                    },
                  };
                }),
              };
            } else if (!next.flow && next.items.some((i) => !l.items.some((prev) => prev.id === i.id))) {
              const seed = gridFromFree(preset, dimensions.width, bucket, undefined, next.items, shortcuts.length);
              next = {
                ...next,
                items: next.items.map((i) =>
                  seed[i.id] ? { ...i, positions: { ...i.positions, [bucket]: seed[i.id] } } : i,
                ),
              };
            }
          }
          return next;
        }),
      }),
      files,
    );
  const select = (id: string, multiple = false) => {
    setSelection((ids) =>
      !id ? [] : !multiple ? [id] : ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id],
    );
    show(true);
    setEditing(true);
  };
  function toggle() {
    setSelection([]);
    show(!editing);
    setEditing(!editing);
  }
  const boxes = shownPositions(layout.items, bucket, dimensions.width, shortcuts.length);
  function dropTile(event: DragEvent, index: number) {
    event.preventDefault();
    event.stopPropagation();
    if (dragging) {
      const from = shortcuts.findIndex((item) => item.id === dragging);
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
      const link = new URL(
        raw
          .split('\n')
          .find((line) => !line.startsWith('#'))
          ?.trim() || '',
      );
      if (!['http:', 'https:'].includes(link.protocol)) throw new Error();
      const next = [...shortcuts];
      next.splice(index, 0, { id: crypto.randomUUID(), label: link.hostname, url: link.href });
      onChangeShortcuts(next);

      setNotice('');
    } catch {
      setNotice('Drop a website link here.');
    }
  }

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

    onChangeShortcuts([...shortcuts, { id, label: 'New shortcut', url: 'https://' }]);
  };

  const removeShortcut = (id: string) => {
    onChangeShortcuts(shortcuts.filter((shortcut) => shortcut.id !== id));
  };

  const shortcutEditor = (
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
          <input
            className="cuqui-inset"
            placeholder="+"
            maxLength={12}
            aria-label={`Icon or emoji for ${shortcut.label}`}
            style={{ width: 38, padding: 6, textAlign: 'center' }}
            value={shortcut.icon || ''}
            onChange={(e) => updateShortcut(shortcut.id, { icon: e.target.value })}
          />
          <input
            type="text"
            defaultValue={shortcut.label}
            maxLength={28}
            aria-label={`Shortcut name for ${shortcut.label}`}
            onChange={(e) => updateShortcut(shortcut.id, { label: e.target.value })}
            className="cuqui-inset"
            style={{ ...inputStyle, flex: '0 1 160px' }}
          />
          <input
            type="text"
            defaultValue={shortcut.url}
            aria-label={`Shortcut address for ${shortcut.label}`}
            onChange={(e) => {
              const url = normalizeShortcutUrl(e.target.value);
              if (!url) return;
              if (/^https?:\/\/$/i.test(url)) {
                updateShortcut(shortcut.id, { url });
                return;
              }
              try {
                const parsed = new URL(url);
                if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password)
                  updateShortcut(shortcut.id, { url });
              } catch {
                // Allow editing an incomplete address without dropping the shortcut.
              }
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
  );
  function render(item: Item) {
    const type = item.type;
    const flat = ['logo', 'search', 'links', 'clock', 'analog', 'pic', 'text'].includes(type);
    const color = legacy.wordmarkColors?.[themeId];
    const original = layout.legacy;
    const content =
      type === 'logo' ? (
        <h1
          style={{
            color: item.look.color || (original && hex(color) ? color : undefined),
            fontSize: item.look.size,
            fontWeight: item.look.weight,
            fontFamily: appearance(item.look, true).fontFamily,
          }}
        >
          <LogoImage
            media={item.data.media}
            revision={mediaRevision}
            fallback={'./cuqui-icon.png'}
          />
          {item.data.text?.trim() || 'Cuqui'}
        </h1>
      ) : type === 'search' ? (
        <SearchBox
          onNavigate={onNavigate}
          onOpenCommandPalette={onOpenCommandPalette}
        />
      ) : type === 'links' ? (
        <div
          className="start-links"
          data-compact={!!item.data.compact}
          style={{
            justifyContent:
              item.look.align === 'left'
                ? 'flex-start'
                : item.look.align === 'right'
                  ? 'flex-end'
                  : undefined,
          }}
        >
          {shortcuts.map((item, index) => (
            <button
              key={item.id}
              title={item.url}
              draggable={editing}
              onDragStart={(event) => {
                setDragging(item.id);
                event.dataTransfer.setData('text/uri-list', item.url);
                event.dataTransfer.effectAllowed = 'copyMove';
              }}
              onDragEnd={() => setDragging('')}
              onDrop={(event) => {
                if (editing) dropTile(event, index);
              }}
              onClick={() => {
                if (!editing) onNavigate(item.url);
              }}
            >
              <span aria-hidden="true">{item.icon || item.label.slice(0, 1).toUpperCase()}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <Suspense fallback={null}>
          <Widget
            item={item}
            navigate={onNavigate}
            revision={mediaRevision}
            patch={(data) =>
              change((l) => ({
                ...l,
                items: l.items.map((i) => (i.id === item.id ? { ...i, data: { ...i.data, ...data } } : i)),
              }))
            }
          />
        </Suspense>
      );
    return (
      <section
        className="home-item"
        data-type={type}
        data-flat={flat}
        data-surface={item.look.surface}
        data-custom={Object.keys(item.look).length > 0}
        style={appearance(item.look, flat)}
        onContextMenu={(e) => {
          if (!ready || (e.target as Element).closest('input,textarea')) return;
          e.preventDefault();
          select(item.id);
        }}
      >
        {content}
      </section>
    );
  }
  return (
    <div
      className="start-page"
      ref={page}
      data-customizing={editing}
      style={
        {
          '--home-work-height': dimensions.height + 'px',
          '--home-column': dimensions.width / cols(bucket) + 'px',
        } as CSSProperties
      }
      data-custom-wallpaper={image ? 'true' : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && editing) {
          if (panel) show(false);
          else toggle();
        }
      }}
      onDragOver={(event) => {
        if (editing && (dragging || event.dataTransfer.types.includes('text/uri-list')))
          event.preventDefault();
      }}
      onDrop={(event) => {
        if (editing) dropTile(event, shortcuts.length);
      }}
    >
      <div
        className="home-back"
        style={{
          backgroundImage: image,
          backdropFilter: bg.blur ? 'blur(' + bg.blur + 'px)' : undefined,
          filter: image && bg.blur ? 'blur(' + bg.blur + 'px)' : undefined,
        }}
      />
      <div className="home-back" style={{ background: 'rgba(0,0,0,' + bg.dim / 100 + ')' }} />
      <div className="home-canvas" ref={canvas}>
        {editing && !layout.freePlacement && <div className="home-grid-dots" aria-hidden="true" />}
        <div
          className="start-content"
          data-flow={flow}
          data-edit={editing}
          inert={flow && editing}
          style={
            !flow && !editing && !layout.freePlacement
              ? { gridTemplateColumns: 'repeat(' + cols(bucket) + ',minmax(0,1fr))' }
              : undefined
          }
        >
          {layout.freePlacement || (editing && !flow && selection.length > 1) ? (
            <Suspense fallback={null}>
              <FreeCanvas
                key={layout.id + bucket}
                layout={layout}
                bucket={bucket}
                editing={editing}
                viewportHeight={dimensions.height}
                width={dimensions.width}
                shortcutCount={shortcuts.length}
                selection={selection}
                select={select}
                render={render}
                grid={!layout.freePlacement}
                commit={(id, changes) =>
                  change((l) =>
                    l.freePlacement
                      ? Object.entries(changes).reduce(
                          (next, [key, box]) => commitFree(next, bucket, key, box, dimensions.width, shortcuts.length),
                          l,
                        )
                      : commitPositions(l, bucket, gridFromFree(changes, dimensions.width, bucket, id, l.items, shortcuts.length)),
                  )
                }
              />
            </Suspense>
          ) : editing && !flow ? (
            <Suspense fallback={<span>Opening editor…</span>}>
              <EditGrid
                layout={layout}
                bucket={bucket}
                width={dimensions.width}
                shortcutCount={shortcuts.length}
                render={render}
                select={select}
                selection={selection}
                commit={(next) => change((l) => commitPositions(l, bucket, next))}
              />
            </Suspense>
          ) : (
            layout.items.map((i) => {
              if (flow && i.type === 'links' && !shortcuts.length) return null;
              const p = boxes[i.id];
              return (
                <div
                  className="home-slot"
                  data-flow-slot={flow ? i.id : undefined}
                  key={layout.id + i.id}
                  style={
                    flow
                      ? undefined
                      : {
                          gridColumn: p.x + 1 + ' / span ' + p.w,
                          gridRow: p.y + 1 + ' / span ' + p.h,
                        }
                  }
                >
                  {render(i)}
                </div>
              );
            })
          )}
        </div>
        {flow && editing && Object.keys(preset).length > 0 && (
          <div className="start-content home-preset-overlay" data-flow="true">
            <Suspense fallback={null}>
              <FreeCanvas
                key={layout.id + bucket}
                layout={layout}
                bucket={bucket}
                editing
                selection={selection}
                select={select}
                render={render}
                initial={preset}
                grid
                viewportHeight={dimensions.height}
                width={dimensions.width}
                shortcutCount={shortcuts.length}
                commit={(id, changes) =>
                  change((l) =>
                    commitPositions(l, bucket, gridFromFree(changes, dimensions.width, bucket, id, l.items, shortcuts.length)),
                  )
                }
              />
            </Suspense>
          </div>
        )}
      </div>
      {editing && panel && (
        <Suspense fallback={null}>
          <Editor
            key={layout.id + JSON.stringify(selection)}
            panelPosition={panelPosition}
            profile={profile}
            layout={layout}
            space={activeSpace}
            selection={selection}
            select={select}
            selected={selected}
            update={update}
            change={change}
            shortcuts={shortcutEditor}
            close={() => show(false)}
          />
        </Suspense>
      )}
      {(issue || notice) && (
        <div className="home-notice" role="alert">
          {issue || notice}
          {issue && !ready && (
            <button
              onClick={() => {
                if (window.confirm('Replace unreadable layouts with the Cuqui preset?'))
                  update(() => fromLegacy({}), new Map(), true);
              }}
            >
              Reset profile layouts
            </button>
          )}
        </div>
      )}
      {(editing || (!isolated && showCustomizeButton) || showSettingsButton) && (
        <div className="start-tools">
          {editing && !panel && <button onClick={() => select('')}>Widgets</button>}
          {!isolated && (editing || showCustomizeButton) && (
            <button disabled={!ready} onClick={() => toggle()} aria-expanded={editing}>
              {editing ? <X size={16} /> : <SlidersHorizontal size={16} />}
              {editing ? 'Done' : 'Customize'}
            </button>
          )}
          {showSettingsButton && (
            <button
              onClick={() => onNavigate('cuqui://theme')}
              aria-label="Cuqui settings"
              title="Cuqui settings"
            >
              <Settings size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
