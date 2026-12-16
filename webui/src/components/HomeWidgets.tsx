import { useRef, type PointerEvent } from 'react';
import { Grip, MoveDiagonal } from 'lucide-react';

export const widgetSizes = ['small', 'medium', 'large'] as const;
export type WidgetSize = typeof widgetSizes[number];

export function ClockWidget({ now }: { now: Date }) {
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const minutes = now.getMinutes();
  const hours = now.getHours() % 12 + minutes / 60;
  return <div className="home-widget widget-clock" aria-label={time}>
    <div className="clock-dial" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => <i className={i % 5 === 0 ? 'major' : ''} key={i}
        style={{ transform: `rotate(${i * 6}deg)` }} />)}
      {[12, 3, 6, 9].map(n => <b key={n} data-hour={n}>{n}</b>)}
      <span className="clock-hand hour-hand" style={{ transform: `rotate(${hours * 30}deg)` }} />
      <span className="clock-hand minute-hand" style={{ transform: `rotate(${minutes * 6}deg)` }} />
      <span className="clock-hub" />
    </div>
    <div className="clock-caption">
      <strong>{time}</strong>
      <span>{now.toLocaleDateString([], { weekday: 'long' })}</span>
      <small>{now.toLocaleDateString([], { month: 'long', day: 'numeric' })}</small>
    </div>
  </div>;
}

export function CalendarWidget({ now }: { now: Date }) {
  const y = now.getFullYear(), m = now.getMonth(), date = now.getDate();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => i - first + 1);
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + i).toLocaleDateString([], { weekday: 'narrow' }));
  return <div className="home-widget widget-calendar" aria-label={now.toLocaleDateString([], { dateStyle: 'full' })}>
    <header>
      <span>{now.toLocaleDateString([], { weekday: 'long' })}</span>
      <strong>{date}</strong>
      <small>{now.toLocaleDateString([], { month: 'long' })} {y}</small>
    </header>
    <div className="calendar-month" aria-hidden="true">
      <span className="calendar-month-label">{now.toLocaleDateString([], { month: 'long' })}</span>
      <div className="calendar-days">
        {weekdays.map((day, i) => <b key={i}>{day}</b>)}
        {cells.map((d, i) => <span key={i} data-today={d === date ? 'true' : undefined}>
          {d >= 1 && d <= days ? d : ''}
        </span>)}
      </div>
    </div>
  </div>;
}

export function WidgetResizeHandle({ size, onSize }: { size: WidgetSize; onSize: (size: WidgetSize) => void }) {
  const start = useRef<{ x: number; y: number; index: number } | undefined>(undefined);
  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY, index: widgetSizes.indexOf(size) };
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!start.current) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const distance = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    const index = Math.max(0, Math.min(widgetSizes.length - 1, start.current.index + Math.round(distance / 65)));
    const next = widgetSizes[index];
    if (next !== size) onSize(next);
  }
  return <button type="button" className="widget-resize-handle" title="Drag to resize; use arrow keys to change size"
    aria-label={`Resize widget, current size ${size}`} onPointerDown={begin} onPointerMove={move}
    onPointerUp={() => { start.current = undefined; }} onPointerCancel={() => { start.current = undefined; }}
    onLostPointerCapture={() => { start.current = undefined; }}
    onDragStart={e => { e.preventDefault(); e.stopPropagation(); }}
    onKeyDown={event => {
      const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
      if (!delta) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(2, widgetSizes.indexOf(size) + delta));
      onSize(widgetSizes[index]);
    }}><MoveDiagonal size={14} /></button>;
}

export function WidgetMoveIcon() {
  return <Grip size={16} aria-hidden="true" />;
}
