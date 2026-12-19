import { useRef, useState, type ReactNode, type PointerEvent, type KeyboardEvent } from 'react';
import { GripHorizontal, Settings2, MoveDiagonal2 } from 'lucide-react';
import {
  freePositions,
  moveFree,
  snapFree,
  gridFromFree,
  widgetMinimum,
  gridMinimum,
  cols,
  Widgets,
  type Guides,
  type Layout,
  type Bucket,
  type FreeBox,
  type Item,
} from './model';

export default function FreeCanvas({
  layout,
  bucket,
  width,
  shortcutCount,
  render,
  editing,
  initial,
  grid = false,
  viewportHeight,
  selection,
  select,
  commit,
}: {
  layout: Layout;
  bucket: Bucket;
  width: number;
  shortcutCount: number;
  render: (item: Item) => ReactNode;
  editing: boolean;
  initial?: Record<string, FreeBox>;
  grid?: boolean;
  viewportHeight: number;
  selection: string[];
  select: (id: string, multiple?: boolean) => void;
  commit: (id: string, changes: Record<string, FreeBox>) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const positions = initial
    ? { ...initial }
    : freePositions(grid ? layout.items.map((i) => ({ ...i, free: undefined })) : layout.items, bucket, width, shortcutCount);
  const drag = useRef<{
    pointer: number;
    id: string;
    start: FreeBox;
    x: number;
    y: number;
    width: number;
    resize: boolean;
  } | null>(null);
  const [preview, setPreview] = useState<{ changes: Record<string, FreeBox>; guides: Guides }>();
  function group(id: string, resize: boolean) {
    return !resize && selection.includes(id) ? selection.filter((key) => positions[key]) : [id];
  }
  function minimum(id: string, width: number) {
    const item = layout.items.find(i => i.id === id)!;
    if (!grid) return widgetMinimum(item, width, shortcutCount);
    const m = gridMinimum(item, bucket, width, shortcutCount);
    return { w: m.w * width / cols(bucket), h: m.h * 36 };
  }
  function changesFor(id: string, box: FreeBox, resize: boolean) {
    const ids = group(id, resize);
    const changes: Record<string, FreeBox> = {};
    if (ids.length === 1) changes[id] = box;
    else {
      const members = ids.map((key) => positions[key]);
      const dx = Math.max(
        ...members.map((p) => -p.x),
        Math.min(box.x - positions[id].x, ...members.map((p) => 1 - p.x - p.w)),
      );
      const dy = Math.max(
        ...members.map((p) => -p.y),
        Math.min(box.y - positions[id].y, ...members.map((p) => 54000 - p.y)),
      );
      for (const key of ids) {
        const p = positions[key];
        changes[key] = { ...p, x: p.x + dx, y: p.y + dy };
      }
    }
    return changes;
  }
  function save(id: string, changes: Record<string, FreeBox>) {
    commit(
      id,
      grid
        ? { ...changes, ...Object.fromEntries(Object.entries(positions).filter(([key]) => !changes[key])) }
        : changes,
    );
  }
  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }
  function begin(e: PointerEvent<HTMLButtonElement>, id: string, resize: boolean) {
    if (e.button !== 0 || drag.current || e.ctrlKey || e.metaKey) return;
    const rect = root.current!.getBoundingClientRect();
    if (!rect.width) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      pointer: e.pointerId,
      id,
      start: positions[id],
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      width: rect.width,
      resize,
    };
  }
  function track(e: PointerEvent, finish = false) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const rect = root.current!.getBoundingClientRect();
    const dx = e.clientX - rect.left - d.x,
      dy = e.clientY - rect.top - d.y;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
      if (finish) cancel();
      else setPreview(undefined);
      return;
    }
    const min = minimum(d.id, d.width);
    let box = moveFree(d.start, d.width, dx, dy, d.resize, min);
    let guides: Guides = {};
    if (grid) {
      const snapped = gridFromFree({ ...positions, [d.id]: box }, d.width, bucket, d.id, layout.items, shortcutCount)[d.id];
      box = {
        x: snapped.x / cols(bucket),
        w: snapped.w / cols(bucket),
        y: snapped.y * 36,
        h: snapped.h * 36,
        layer: box.layer,
      };
    } else if (!e.shiftKey) {
      ({ box, guides } = snapFree(
        box,
        Object.entries(positions)
          .filter(([id]) => !group(d.id, d.resize).includes(id))
          .map(([, p]) => p),
        d.width,
        viewportHeight,
        d.resize,
        7,
        min,
      ));
    }
    const changes = changesFor(d.id, box, d.resize);
    // A second member can hit the canvas edge before the dragged widget.
    if (Math.abs(changes[d.id].x - box.x) > 1e-6) delete guides.x;
    if (Math.abs(changes[d.id].y - box.y) > 1e-6) delete guides.y;
    if (finish) {
      cancel();
      save(d.id, changes);
    } else setPreview({ changes, guides });
  }
  function nudge(e: KeyboardEvent, id: string, resize: boolean) {
    if (e.key === 'Escape' && drag.current) {
      e.stopPropagation();
      cancel();
      return;
    }
    const width = root.current!.getBoundingClientRect().width;
    const stepX = grid ? width / cols(bucket) : e.shiftKey ? 1 : 5;
    const stepY = grid ? 36 : e.shiftKey ? 1 : 5;
    const dx = e.key === 'ArrowRight' ? stepX : e.key === 'ArrowLeft' ? -stepX : 0;
    const dy = e.key === 'ArrowDown' ? stepY : e.key === 'ArrowUp' ? -stepY : 0;
    if ((!dx && !dy) || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const box = moveFree(positions[id], width, dx, dy, resize, minimum(id, width));
    save(id, changesFor(id, box, resize));
  }
  const visible = editing ? { ...positions, ...preview?.changes } : positions;
  return (
    <div
      ref={root}
      className="home-free"
      data-editing={editing}
      data-preset={!!initial}
      style={{ height: Math.max(0, ...Object.values(visible).map((p) => p.y + p.h)) }}
      onPointerMove={(e) => track(e)}
      onPointerUp={(e) => track(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
      {preview?.guides.x !== undefined && (
        <div className="home-align-guide" data-axis="x" style={{ left: preview.guides.x }} />
      )}
      {preview?.guides.y !== undefined && (
        <div className="home-align-guide" data-axis="y" style={{ top: preview.guides.y }} />
      )}
      {layout.items
        .filter((i) => positions[i.id])
        .map((i) => {
          const p = visible[i.id],
            name = Widgets[i.type][0];
          const active = editing && selection.includes(i.id);
          const handle = (resize: boolean) => ({
            onPointerDown: (e: PointerEvent<HTMLButtonElement>) => begin(e, i.id, resize),
            onKeyDown: (e: KeyboardEvent) => nudge(e, i.id, resize),
            onClick: (e: React.MouseEvent) => {
              if (e.detail === 0) select(i.id);
            },
          });
          return (
            <div
              key={i.id}
              className="home-free-slot"
              data-selected={active}
              style={{
                left: p.x * 100 + '%',
                width: p.w * 100 + '%',
                top: p.y,
                height: p.h,
                zIndex: editing && preview?.changes[i.id] ? 51 : active ? 50 : p.layer,
              }}
            >
              <div
                className="home-free-body"
                onClickCapture={(e) => {
                  if (editing && (e.ctrlKey || e.metaKey)) {
                    e.stopPropagation();
                    select(i.id, true);
                  }
                }}
                onContextMenu={
                  editing
                    ? (e) => {
                        e.preventDefault();
                        select(i.id);
                      }
                    : undefined
                }
              >
                {editing ? (
                  <>
                    <div className="home-preview" inert={i.type !== 'links'}>
                      {render(i)}
                    </div>
                    <button
                      className="home-move"
                      aria-label={'Move ' + name}
                      title={grid ? 'Drag to move on grid' : 'Drag to move • Shift bypasses alignment guides'}
                      {...handle(false)}
                    >
                      <GripHorizontal size={16} />
                      {name}
                    </button>
                    <button className="home-config" aria-label={'Edit ' + name} onClick={() => select(i.id)}>
                      <Settings2 size={16} />
                    </button>
                    <button
                      className="home-resize"
                      aria-label={'Resize ' + name}
                      title={
                        grid ? 'Drag to resize on grid' : 'Drag to resize • Shift bypasses alignment guides'
                      }
                      {...handle(true)}
                    >
                      <MoveDiagonal2 size={16} />
                    </button>
                  </>
                ) : (
                  render(i)
                )}
              </div>
            </div>
          );
        })}
    </div>
  );
}
