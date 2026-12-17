import { useRef, useState, type ReactNode, type PointerEvent, type KeyboardEvent } from 'react';
import { GripHorizontal, Settings2, MoveDiagonal2 } from 'lucide-react';
import { freePositions, moveFree, Widgets, type Layout, type Bucket, type FreeBox, type Item } from './model';

export default function FreeCanvas({
  layout,
  bucket,
  render,
  editing,
  selected,
  select,
  commit,
}: {
  layout: Layout;
  bucket: Bucket;
  render: (item: Item) => ReactNode;
  editing: boolean;
  selected: string;
  select: (id: string) => void;
  commit: (id: string, box: FreeBox) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const positions = freePositions(layout.items, bucket);
  const drag = useRef<{
    pointer: number;
    id: string;
    start: FreeBox;
    x: number;
    y: number;
    width: number;
    resize: boolean;
  } | null>(null);
  const [preview, setPreview] = useState<{ id: string; box: FreeBox }>();
  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }
  function begin(e: PointerEvent<HTMLButtonElement>, id: string, resize: boolean) {
    if (e.button !== 0 || drag.current) return;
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
    const box = moveFree(d.start, d.width, e.clientX - rect.left - d.x, e.clientY - rect.top - d.y, d.resize);
    if (finish) {
      cancel();
      commit(d.id, box);
    } else setPreview({ id: d.id, box });
  }
  function nudge(e: KeyboardEvent, id: string, resize: boolean) {
    if (e.key === 'Escape' && drag.current) {
      e.stopPropagation();
      cancel();
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
    const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
    if ((!dx && !dy) || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    commit(id, moveFree(positions[id], root.current!.getBoundingClientRect().width, dx, dy, resize));
  }
  if (preview && editing) positions[preview.id] = preview.box;
  return (
    <div
      ref={root}
      className="home-free"
      data-editing={editing}
      style={{ height: Math.max(0, ...Object.values(positions).map((p) => p.y + p.h)) }}
      onPointerMove={(e) => track(e)}
      onPointerUp={(e) => track(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
      {layout.items.map((i) => {
        const p = positions[i.id],
          name = Widgets[i.type][0];
        const active = editing && selected === i.id;
        const handle = (resize: boolean) => ({
          onPointerDown: (e: PointerEvent<HTMLButtonElement>) => begin(e, i.id, resize),
          onKeyDown: (e: KeyboardEvent) => nudge(e, i.id, resize),
          onClick: (e: React.MouseEvent) => {
            if (e.detail === 0) commit(i.id, p);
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
              zIndex: editing && preview?.id === i.id ? 51 : active ? 50 : p.layer,
            }}
          >
            <div
              className="home-free-body"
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
                    title="Drag or use arrow keys to move"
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
                    title="Drag or use arrow keys to resize"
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
