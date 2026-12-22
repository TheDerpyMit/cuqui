import { CustomWidget } from './WidgetStudio';
// Torii widgets.js / widgets-more.js adapted to React lifecycle and Cuqui services.
import { useEffect, useState } from 'react';
import { ArrowLeft, Folder, RefreshCw, X } from 'lucide-react';
import { WeatherTile } from '../components/WeatherTile';
import { type Data, type Item, type Row, Widgets } from './model';
import { usePhoto } from './profile';
import { onlineQuote, quotes, randomQuoteIndex } from './quotes';

function useNow(seconds = false) {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function tick() {
      clearTimeout(timer);
      if (document.hidden) return;
      set(new Date());
      const delay = seconds ? 1000 : 60000;
      timer = window.setTimeout(tick, delay - (Date.now() % delay) + 10);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [seconds]);
  return now;
}
function AnalogFace({ d, seconds }: { d: Date; seconds?: boolean }) {
  const s = seconds ? d.getSeconds() : 0,
    m = d.getMinutes() + s / 60,
    hr = (d.getHours() % 12) + m / 60;
  return (
    <svg
      viewBox="0 0 100 100"
      className="home-face"
      role="img"
      aria-label={d.toLocaleTimeString()}
      stroke="currentColor"
    >
      <circle fill="none" cx="50" cy="50" r="48" />
      {Array.from({ length: 60 }, (_, i) => {
        const big = i % 5 === 0;
        return (
          <line
            key={i}
            x1="50"
            y1={big ? 5.5 : 5}
            x2="50"
            y2={big ? 11 : 7.2}
            opacity={big ? 1 : 0.5}
            transform={'rotate(' + i * 6 + ' 50 50)'}
          />
        );
      })}
      <line x1="50" y1="54" x2="50" y2="27" strokeWidth="3" transform={'rotate(' + hr * 30 + ' 50 50)'} />
      <line x1="50" y1="56" x2="50" y2="14" strokeWidth="2" transform={'rotate(' + m * 6 + ' 50 50)'} />
      {seconds && (
        <line
          x1="50"
          y1="60"
          x2="50"
          y2="9"
          stroke="var(--accent-primary)"
          transform={'rotate(' + s * 6 + ' 50 50)'}
        />
      )}
      <circle cx="50" cy="50" r="2.2" fill="currentColor" />
    </svg>
  );
}
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
type Patch = (data: Partial<Data>) => void;
export function Time({ item, patch }: { item: Item; patch: Patch }) {
  const { type, data: d } = item;
  const now = useNow(d.seconds || !!d.endsAt || type === 'countdown');
  if (type === 'analog') return <AnalogFace d={now} seconds={d.seconds} />;
  if (type === 'clock')
    return (
      <time style={{ fontSize: item.look.size ? 'inherit' : '2em' }}>
        {now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: d.seconds ? '2-digit' : undefined,
          hour12: d.hour12,
        })}
      </time>
    );
  if (type === 'calendar') {
    const year = now.getFullYear(),
      month = now.getMonth();
    return (
      <>
        <strong>{now.toLocaleDateString([], { month: 'long', year: 'numeric' })}</strong>
        <div className="home-month">
          {Array.from({ length: 7 }, (_, i) => (
            <small key={i}>{new Date(2024, 8, 1 + i).toLocaleDateString([], { weekday: 'narrow' })}</small>
          ))}
          {Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => (
            <span
              key={i}
              style={{ gridColumnStart: i ? undefined : new Date(year, month, 1).getDay() + 1 }}
              aria-current={i + 1 === now.getDate() ? 'date' : undefined}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </>
    );
  }
  if (type === 'countdown') {
    const end = Date.parse(d.date || '');
    const secs = Math.max(0, Math.ceil((end - now.getTime()) / 1000));
    return (
      <>
        {d.text || 'Countdown'}
        <strong>
          {!Number.isFinite(end)
            ? 'Choose a date in Customize'
            : Math.floor(secs / 86400) +
              'd ' +
              pad(Math.floor(secs / 3600) % 24) +
              ':' +
              pad(Math.floor(secs / 60) % 60) +
              ':' +
              pad(secs % 60)}
        </strong>
      </>
    );
  }
  const phase = d.phase ?? 'work';
  const len = (ph: string) => (ph === 'work' ? (d.work ?? 25) : (d.rest ?? 5)) * 60000;
  const left = d.endsAt ? Math.max(0, d.endsAt - now.getTime()) : (d.left ?? len(phase));
  const sec = Math.ceil(left / 1000);
  const next = phase === 'work' ? 'rest' : 'work';
  return (
    <>
      <span>{phase === 'work' ? 'Focus' : 'Break'}</span>
      <strong style={{ fontSize: '1.45em' }}>
        {pad(Math.floor(sec / 60))}:{pad(sec % 60)}
      </strong>
      <progress max={len(phase)} value={len(phase) - left} />
      <div>
        <button
          onClick={() =>
            patch(
              !left
                ? { phase: next, left: len(next), endsAt: undefined }
                : d.endsAt
                  ? { left: Math.max(0, d.endsAt - Date.now()), endsAt: undefined }
                  : { endsAt: Date.now() + left },
            )
          }
        >
          {!left ? (next === 'work' ? 'Next focus' : 'Take a break') : d.endsAt ? 'Pause' : 'Start'}
        </button>
        <button onClick={() => patch({ left: len(phase), endsAt: undefined })}>Reset</button>
      </div>
    </>
  );
}
function Checklist({ habits, rows, patch }: { habits: boolean; rows: Row[]; patch: Patch }) {
  const [value, set] = useState('');
  const now = useNow(),
    today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - 6 + i);
    return dayKey(d);
  });
  function streak(row: Row) {
    let n = 0;
    const d = new Date();
    if (!row.days.includes(dayKey(d))) d.setDate(d.getDate() - 1);
    while (row.days.includes(dayKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  return (
    <div className="home-list">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() && rows.length < 60) {
            patch({ rows: [...rows, { label: value.trim(), days: [], done: false }] });
            set('');
          }
        }}
      >
        <input
          placeholder={habits ? 'Add habit' : 'Add task'}
          aria-label={habits ? 'New habit' : 'New task'}
          maxLength={120}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={rows.length >= 60}>Add</button>
      </form>
      {rows.map((row, i) => {
        const edit = (r: Row) => patch({ rows: rows.map((old, j) => (i === j ? r : old)) });
        return (
          <div key={i}>
            <div className="home-row">
              {habits ? (
                <span>
                  {row.label} · {streak(row)}d
                </span>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    checked={row.done}
                    onChange={() => edit({ ...row, done: !row.done })}
                  />
                  {row.done ? <s>{row.label}</s> : row.label}
                </label>
              )}
              <button
                aria-label={'Remove ' + row.label}
                onClick={() => patch({ rows: rows.filter((_, j) => i !== j) })}
              >
                <X size={14} />
              </button>
            </div>
            {habits && (
              <div className="home-week">
                {days.map((day) => {
                  const checked = row.days.includes(day);
                  return (
                    <button
                      key={day}
                      aria-label={row.label + ' ' + day}
                      title={day}
                      aria-pressed={checked}
                      onClick={() =>
                        edit({
                          ...row,
                          days: checked ? row.days.filter((k) => k !== day) : [...row.days, day].slice(-366),
                        })
                      }
                    >
                      {day === today ? '•' : day.slice(-2)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
function BrowserLinks({ kind, navigate }: { kind: string; navigate: (url: string) => void }) {
  const [path, setPath] = useState<string[]>([]);
  const [rows, set] = useState<Awaited<ReturnType<NonNullable<typeof window.cuquiGecko>['homeLinks']>>>([]);
  const [status, message] = useState('');
  useEffect(() => {
    let live = true,
      sequence = 0;
    async function refresh() {
      const n = ++sequence;
      if (document.hidden) return;
      try {
        const list = await window.cuquiGecko!.homeLinks(kind, path.at(-1));
        if (live && n === sequence) {
          set(list);
          message(list.length ? '' : 'Nothing here yet');
        }
      } catch {
        if (live) {
          set([]);
          message('Unavailable in this window');
        }
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [kind, path]);
  return (
    <div className="home-list">
      {path.length > 0 && (
        <button onClick={() => setPath(path.slice(0, -1))}>
          <ArrowLeft size={14} /> Back
        </button>
      )}
      {status}
      {rows.map((row, i) => (
        <button
          key={i}
          title={row.url || row.title}
          onClick={() => {
            if (row.folder) setPath([...path, row.folder]);
            else if (row.closedId !== undefined) window.cuquiGecko?.restoreHomeTab(row.closedId);
            else if (row.url && /^https?:\/\//i.test(row.url)) navigate(row.url);
          }}
        >
          {row.folder && <Folder size={15} />} {row.title}
        </button>
      ))}
    </div>
  );
}
function Picture({ item, revision }: { item: Item; revision: number }) {
  const src = usePhoto(item.data.media, undefined, revision);
  return src ? (
    <img
      alt={item.data.text || ''}
      src={src}
      style={{
        maxWidth: '100%',
        maxHeight: '100%',
        width: '100%',
        height: item.look.ratio && item.look.ratio !== 'auto' ? 'auto' : '100%',
        aspectRatio: item.look.ratio,
        objectFit: (item.look.fit as 'cover') || 'contain',
        borderRadius: 'inherit',
      }}
    />
  ) : (
    <>Choose a picture in Customize</>
  );
}
function Quote({ data }: { data: Data }) {
  const [index, setIndex] = useState(() => randomQuoteIndex());
  const [remote, setRemote] = useState<Awaited<ReturnType<typeof onlineQuote>>>();
  const online = !data.offlineQuotes && !window.cuquiGecko?.homePrivate();
  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    onlineQuote(controller.signal).then(next => {
      if (!controller.signal.aborted) setRemote(next);
    }).catch(() => { /* Keep the local quote offline. */ })
      .finally(() => window.clearTimeout(timeout));
    return () => { controller.abort(); window.clearTimeout(timeout); };
  }, [index, online]);
  const quote = online && remote ? remote : quotes[index];
  return (
    <figure className="home-quote">
      <blockquote aria-live="polite">“{quote.text}”</blockquote>
      <figcaption>
        {!data.hideAuthor && <cite title={quote.work}>— {quote.author}</cite>}
        <button type="button" title="New quote" aria-label="Show another quote"
          onClick={() => { setRemote(undefined); setIndex(old => randomQuoteIndex(old)); }}>
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </figcaption>
    </figure>
  );
}
export default function Widget({
  item,
  patch,
  navigate,
  revision,
}: {
  item: Item;
  patch: Patch;
  navigate: (url: string) => void;
  revision: number;
}) {
  const { type, data } = item;
  switch (type) {
    case 'custom': return <CustomWidget data={data} patch={patch} />;
    case 'quote':
      return <Quote data={data} />;
    case 'notes':
      return (
        <textarea
          aria-label="Notes"
          placeholder="Write a note…"
          maxLength={12000}
          value={data.text || ''}
          onChange={(e) => patch({ text: e.target.value })}
        />
      );
    case 'text':
      return <span>{data.text || 'Your text'}</span>;
    case 'pic':
      return <Picture item={item} revision={revision} />;
    case 'todo':
    case 'habits':
      return <Checklist habits={type === 'habits'} rows={data.rows || []} patch={patch} />;
    case 'weather':
      return data.city ? (
        <WeatherTile
          key={data.place?.id ?? data.city}
          city={data.city}
          place={data.place ?? null}
          alerts={false}
          fahrenheit={!!data.fahrenheit}
        />
      ) : (
        <>Choose a city in Customize</>
      );
    case 'bookmarks':
    case 'topsites':
    case 'recent':
      return (
        <>
          <strong>{Widgets[type][0]}</strong>
          <BrowserLinks kind={type} navigate={navigate} />
        </>
      );
    default:
      return <Time item={item} patch={patch} />;
  }
}
