import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { GridStack } from './gridstack.js';
import './gridstack.css';
import { cols, geom, gridMinimum, shownPositions, Widgets, type Bucket, type Layout, type Item, type Box } from './model';
import { GripHorizontal, Settings2 } from 'lucide-react';

export default function EditGrid({
  layout,
  bucket,
  width,
  shortcutCount,
  render,
  select,
  commit,
  selection,
}: {
  layout: Layout;
  bucket: Bucket;
  width: number;
  shortcutCount: number;
  render: (i: Item) => ReactNode;
  select: (id: string, multiple?: boolean) => void;
  commit: (positions: Record<string, Box>) => void;
  selection: string[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const callback = useRef(commit);
  callback.current = commit;
  const boxes = shownPositions(layout.items, bucket, width, shortcutCount);
  const limits = Object.fromEntries(layout.items.map(i => [i.id, gridMinimum(i, bucket, width, shortcutCount)]));
  const signature = JSON.stringify({ positions: boxes, limits });
  useLayoutEffect(() => {
    const el = root.current!;
    const { positions, limits } = JSON.parse(signature) as { positions: Record<string, Box>; limits: Record<string, { w: number; h: number }> };
    for (const child of Array.from(el.children)) {
      const id = child.getAttribute('gs-id')!;
      const box = positions[id];
      if (limits[id]) {
        child.setAttribute('gs-min-w', String(limits[id].w));
        child.setAttribute('gs-min-h', String(limits[id].h));
      }
      if (box) for (const [k, v] of Object.entries(box)) child.setAttribute('gs-' + k, String(v));
    }
    const grid = GridStack.init(
      {
        column: cols(bucket),
        cellHeight: 36,
        margin: 5,
        float: true,
        animate: false,
        handle: '.home-move',
        resizable: { handles: 'se,sw,e,w,s' },
        alwaysShowResizeHandle: true,
      },
      el,
    );
    let active = true;
    grid.on('change', () => {
      const next = Object.fromEntries(grid.engine.nodes.map((n) => [n.id, geom(n)]));
      if (Object.keys(next).length === Object.keys(positions).length)
        queueMicrotask(() => {
          if (active) callback.current(next);
        });
    });
    return () => {
      active = false;
      grid.destroy(false);
    };
  }, [bucket, signature, layout.id]);
  return (
    <div className="grid-stack home-grid" ref={root}>
      {layout.items.map((i) => (
        <div
          className="grid-stack-item"
          gs-id={i.id}
          gs-min-w={String(limits[i.id].w)}
          gs-min-h={String(limits[i.id].h)}
          gs-max-h="30"
          key={i.id}
          data-selected={selection.includes(i.id)}
        >
          <div
            className="grid-stack-item-content"
            onClickCapture={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.stopPropagation();
                select(i.id, true);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              select(i.id);
            }}
          >
            <div className="home-preview" inert={i.type !== 'links'}>
              {render(i)}
            </div>
            <div
              className="home-move"
              title="Drag to move"
              onMouseDownCapture={(e) => {
                if (e.ctrlKey || e.metaKey) e.stopPropagation();
              }}
            >
              <GripHorizontal size={16} />
              {Widgets[i.type][0]}
            </div>
            <button
              className="home-config"
              aria-label={'Edit ' + Widgets[i.type][0]}
              onClick={() => select(i.id)}
            >
              <Settings2 size={16} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
