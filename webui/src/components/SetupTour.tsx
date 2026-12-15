import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

const lessons = [
  ['Bangs', 'Search a site directly. Type !yt followed by your search, then press Enter.'],
  ['Snap to grid', 'Drag a tab from the top bar or sidebar to an edge. Drag the divider to resize.'],
  ['Frameless mode', 'Press Ctrl + Alt + F to remove the page border. Press it again to bring it back.'],
  ['Quick search', 'Press Ctrl + K to Google a query, open a website, switch tabs or run a browser command.'],
  ['Choose your search engine', 'Use your preferred search engine on the start page and in the address bar.'],
];

function EnginePicker() {
  const [names, setNames] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const bridge = window.cuquiGecko;
  useEffect(() => {
    if (!bridge?.searchEngines) return;
    bridge.searchEngines().then(data => {
      setNames(data.names);
      setSelected(data.current);
    }).catch(() => setError(true));
  }, [bridge]);
  if (!bridge?.searchEngines) return <span>Available in Cuqui Browser</span>;
  return <div className="engine-picker">
    {names.map(name => <button key={name} disabled={saving} aria-pressed={selected === name} onClick={async () => {
      setSaving(true);
      try {
        if (!await bridge.chooseSearchEngine(name)) throw new Error();
        setSelected(name);
        setError(false);
      } catch { setError(true); } finally { setSaving(false); }
    }}>{name}</button>)}
    {error && <small role="alert">Couldn’t change search engines. Try again in Settings.</small>}
    {!names.length && !error && <span>Loading search engines…</span>}
  </div>;
}

export function SetupTour({ lesson, goTo }: { lesson: number; goTo: (step: number) => void }) {
  const [title, description] = lessons[lesson];
  return <motion.section className="setup-tour" initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .2 }}>
    <h2>{title}</h2>
    <div className="tour-stage">
      {lesson === 4 ? <EnginePicker /> : <div className={'tour-browser lesson-' + lesson} aria-hidden="true">
        <div className="tour-tabs"><span>Cuqui</span><span>Notes</span></div>
        {lesson === 0 && <div className="tour-query"><b>!yt</b> <span>lofi music</span><em>YouTube ↗</em></div>}
        {lesson === 1 && <div className="tour-split"><span>Research</span><span>Notes</span></div>}
        {lesson === 2 && <div className="tour-frame"><kbd>Ctrl + Alt + F</kbd></div>}
        {lesson === 3 && <div className="tour-palette"><kbd>Ctrl + K</kbd><b>hist</b><span>History</span><span>Clear recent history…</span></div>}
      </div>}
    </div>
    <p>{description}</p>
    <div className="tour-nav">
      <button onClick={() => goTo(lesson + 3)}>Back</button>
      <button onClick={() => goTo(lesson + 5)}>Continue →</button>
    </div>
  </motion.section>;
}
