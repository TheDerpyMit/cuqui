import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

const prompts = [
  'soft rain on the window as the city lights turn blue',
  'follow the quiet path through the trees and over the hill',
  'a little cloud drifts across the sky above the lake',
  'warm light falls across the desk and the open book',
];

export function TypingTest({ preview }: { preview: (code: string, phase: 'press' | 'release') => void }) {
  const pressed = useRef(new Set<string>());
  const press = (code: string) => {
    if (pressed.current.has(code)) return;
    pressed.current.add(code);
    preview(code, 'press');
  };
  const input = useRef<HTMLInputElement>(null);
  const [round, setRound] = useState(0);
  const [typed, setTyped] = useState('');
  const [stats, setStats] = useState({ start: 0, end: 0, hits: 0, attempts: 0 });
  const prompt = prompts[round % prompts.length];

  const correct = [...typed].filter((letter, i) => letter === prompt[i]).length;
  const elapsed = stats.end - stats.start;
  const wpm = elapsed >= 500 ? Math.round((correct * 12000) / elapsed) : 0;
  function restart() {
    setRound((n) => n + 1);
    setTyped('');
    setStats({ start: 0, end: 0, hits: 0, attempts: 0 });
    input.current?.focus();
  }
  return (
    <section className="typing-test" aria-label="Keyboard sound test">
      <div className="typing-head">
        <strong>Try typing</strong>
        <span>{wpm} WPM</span>
        <span>{stats.attempts ? Math.round((stats.hits * 100) / stats.attempts) : 100}% accuracy</span>
        <button type="button" aria-label="New typing test" title="New typing test" onClick={restart}>
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="typing-line">
        <span aria-hidden="true">
          {[...prompt].map((letter, i) => (
            <span
              key={i}
              className={
                i === typed.length
                  ? 'cursor'
                  : i >= typed.length
                    ? ''
                    : typed[i] === letter
                      ? 'correct'
                      : 'miss'
              }
            >
              {letter}
            </span>
          ))}
        </span>
        <input
          ref={input}
          data-cuqui-sound-test="true"
          type="text"
          aria-label={'Type this phrase: ' + prompt}
          value={typed}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          onChange={() => {}}
          onBlur={() => pressed.current.clear()}
          onKeyUp={e => {
            if (pressed.current.delete(e.code)) preview(e.code, 'release');
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.metaKey) return;
            if (e.key === 'Backspace') {
              e.preventDefault();
              if (!typed) return;
              press(e.code);
              const word = e.ctrlKey || e.altKey;
              setTyped(value => word ? value.replace(/\S+\s*$|^\s+$/, '') : value.slice(0, -1));
              return;
            }
            if (e.ctrlKey || e.altKey) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              restart();
              return;
            }
            if (e.key.length !== 1) return;
            e.preventDefault();
            if (e.repeat) return;
            press(e.code);
            if (typed.length + 1 === prompt.length) {
              restart();
              return;
            }
            const now = performance.now();
            setStats({
              start: stats.start || now,
              end: now,
              attempts: stats.attempts + 1,
              hits: stats.hits + Number(e.key === prompt[typed.length]),
            });
            setTyped(typed + e.key);
          }}
        />
      </div>

    </section>
  );
}
