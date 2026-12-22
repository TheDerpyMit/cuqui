import { useEffect, useRef, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './SwitchCarousel.css';

// Reference specs, not measurements of the recorded boards. See CHERRY MX2A
// Blue/Brown/Red product sheets and novelkeys.com/products/nk-cream-series.
// Don't infer travel or force where the recorded variant is unknown.
function mechanical(tint: string, type: string, point: string, force: string) {
  return { tint, stats: { Type: type, Actuation: point, 'Op. force': force, Travel: '4.0 mm' } };
}
function effect(tint: string, tone: string, presses: number, releases: number) {
  return { tint, stats: { Type: 'Effect', Tone: tone, Presses: presses, Releases: releases } };
}
const profiles: Record<string, { tint: string; stats: Record<string, string | number> }> = {
  'nk-creams': mechanical('#f5bb75', 'Linear', '2.0 mm', '55 gf'),
  'cherrymx-blue-abs': mechanical('#439aff', 'Clicky', '2.2 mm', '60 cN'),
  'cherrymx-brown-pbt': mechanical('#bd784d', 'Tactile', '2.0 mm', '55 cN'),
  'cherrymx-red-abs': mechanical('#ff5262', 'Linear', '2.0 mm', '45 cN'),
  'eg-oreo': { tint: '#c7c7ce', stats: { Type: 'Tactile', Presses: 6, Releases: 6 } },
  'glorious-panda': { tint: '#ffaa54', stats: { Type: 'Tactile', Presses: 1, Releases: 1 } },
  'model-fxt': { tint: '#decaa2', stats: { Type: 'Buckling spring', Presses: 6, Releases: 6 } },
  'eg-crystal-purple': { tint: '#c38aff', stats: { Type: 'Tactile', Stem: 'MX', Presses: 6, Releases: 6 } },
  'topre-purple-hybrid-pbt': {
    tint: '#9675ff',
    stats: { Type: 'Capacitive', Feel: 'Tactile', Presses: 6, Releases: 6 },
  },
  click: effect('#69c5ff', 'Crisp', 3, 0),
  pop: effect('#ff83ad', 'Round', 3, 0),
  typewriter: effect('#edac6b', 'Vintage', 6, 6),
};

const illustrations: Record<string, string> = {
  'eg-oreo': 'cherrymx-brown-pbt', 'glorious-panda': 'nk-creams', 'model-fxt': 'typewriter',
};

type Props = { packs: Record<string, string>; value: string; onChange: (id: string) => void };

export function SwitchCarousel({ packs, value, onChange }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef({ sum: 0, last: 0, changed: -Infinity });
  const start = useRef<number | null>(null);
  const ids = [...new Set([...Object.keys(profiles), ...Object.keys(packs)])].filter((id) =>
    Object.hasOwn(packs, id),
  );
  const count = ids.length;
  const index = Math.max(0, ids.indexOf(value));
  const current = ids[index];
  const profile = profiles[current];
  function move(step: number) {
    if (count > 1) onChange(ids[(index + step + count) % count]);
  }

  useEffect(() => {
    const el = track.current;
    if (!el || count < 2) return;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      // Keep normal page scrolling until the user engages the picker.
      if (!horizontal && !el?.parentElement?.matches(':focus-within')) return;
      e.preventDefault();
      const state = gesture.current;
      const now = performance.now();
      const delta =
        (horizontal ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      if (now - state.last > 150 || delta * state.sum < 0) state.sum = 0;
      state.last = now;
      if (now - state.changed < 230) return;
      state.sum += delta;
      if (Math.abs(state.sum) >= 36) {
        state.changed = now;
        move(Math.sign(state.sum));
        state.sum = 0;
      }
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  if (!count) return null;
  return (
    <section
      className="switch-deck"
      aria-label="Sound pack"
      aria-roledescription="carousel"
      style={{ '--switch-tint': profile?.tint ?? 'var(--accent-primary)' } as CSSProperties}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        switch (e.key) {
          case 'ArrowLeft':
            move(-1);
            break;
          case 'ArrowRight':
            move(1);
            break;
          case 'Home':
            onChange(ids[0]);
            break;
          case 'End':
            onChange(ids[count - 1]);
            break;
          default:
            return;
        }
        e.preventDefault();
      }}
    >
      <div className="switch-head">
        <span>Sound pack</span>
        <span>
          {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
        </span>
      </div>
      <div
        className="switch-track"
        ref={track}
        tabIndex={0}
        role="group"
        aria-label="Click and scroll, swipe or use the left and right arrow keys to select a sound pack"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
          e.currentTarget.focus({ preventScroll: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = e.clientX;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(e) => {
          if (start.current === null || !e.isPrimary) return;
          const dx = e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) > 32) move(-Math.sign(dx));
          else {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width;
            if (x < 0.36 || x > 0.64) move(x < 0.36 ? -1 : 1);
          }
        }}
      >
        {ids.map((id, i) => {
          const half = Math.floor(count / 2);
          const offset = ((i - index + half + count) % count) - half;
          return (
            <img
              key={id}
              alt=""
              draggable={false}
              src={profiles[id] ? './switches/' + (illustrations[id] ?? id) + '.png' : './cuqui-icon.png'}
              data-distance={Math.abs(offset)}
              style={{ '--offset': offset } as CSSProperties}
            />
          );
        })}
        <button type="button" aria-label="Previous sound pack" disabled={count < 2} onClick={() => move(-1)}>
          <ChevronLeft size={18} />
        </button>
        <button type="button" aria-label="Next sound pack" disabled={count < 2} onClick={() => move(1)}>
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="switch-progress" aria-hidden="true">
        {ids.map((id) => (
          <i key={id} className={id === current ? 'active' : ''} />
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className="switch-info" key={current}>
          <strong>{packs[current]}</strong>
          {profile && (
            <dl>
              {Object.entries(profile.stats).map(([label, stat]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{stat}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
