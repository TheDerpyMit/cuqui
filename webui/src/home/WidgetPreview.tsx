import { useMemo } from 'react';
import { CheckSquare, CloudSun, Folder, Globe, History, Search, Square, Star } from 'lucide-react';
import { create, type Kind } from './model';
import { Time } from './Widgets';

export function WidgetPreview({ kind }: { kind: Kind }) {
  const item = useMemo(() => create(kind), [kind]);
  switch (kind) {
    case 'clock':
    case 'analog':
    case 'calendar':
      return <Time item={item} patch={() => {}} />;
    case 'logo':
      return (
        <b>
          <img width="30" height="30" src="./cuqui-icon.png" alt="" />
          Cuqui
        </b>
      );
    case 'search':
      return (
        <span className="sample-search">
          <Search size={12} />
          Search the web
        </span>
      );
    case 'links':
      return (
        <span>
          {['G', 'Y', 'W'].map((x) => (
            <i key={x}>{x}</i>
          ))}
        </span>
      );
    case 'bookmarks':
      return (
        <>
          <span>
            <Folder size={13} />
            Inspiration
          </span>
          <span>
            <Star size={13} />
            Reading list
          </span>
        </>
      );
    case 'topsites':
      return (
        <>
          <span>
            <Globe size={13} />
            Wikipedia
          </span>
          <span>
            <Globe size={13} />
            GitHub
          </span>
        </>
      );
    case 'recent':
      return (
        <>
          <span>
            <History size={13} />
            Maps
          </span>
          <span>
            <History size={13} />
            New Tab
          </span>
        </>
      );
    case 'weather':
      return (
        <>
          <b>
            <CloudSun size={22} />
            23°
          </b>
          Partly cloudy
        </>
      );
    case 'notes':
      return (
        <>
          <strong>Weekend ideas</strong>
          <span>Explore the city</span>
          <span>Take photos</span>
        </>
      );
    case 'todo':
      return (
        <>
          <span>
            <CheckSquare size={13} />
            <s>Read a book</s>
          </span>
          <span>
            <Square size={13} />
            Go for a walk
          </span>
        </>
      );
    case 'pomodoro':
      return (
        <>
          Focus<b>25:00</b>
        </>
      );
    case 'countdown':
      return (
        <>
          Trip in<b>3d 12h</b>
        </>
      );
    case 'habits':
      return (
        <>
          Daily walk
          <span>
            {Array.from('●●○●●○○', (x, i) => (
              <small key={i}>{x}</small>
            ))}
          </span>
        </>
      );
    case 'pic':
      return (
        <svg viewBox="0 0 120 70" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="120" height="70" fill="#f3be97" />
          <circle cx="85" cy="22" r="12" fill="#fff2ce" />
          <path fill="#977992" d="M0 46L34 12L82 58L111 30L120 42V70H0Z" />
          <path fill="#474563" d="M0 40L46 61L91 35L120 54V70H0Z" />
        </svg>
      );
    case 'text':
      return <b>Hello!</b>;
    case 'custom': return <b>Custom widget</b>;
    case 'quote':
      return <><span>“The readiness is all.”</span><small>— Shakespeare</small></>;
  }
}
