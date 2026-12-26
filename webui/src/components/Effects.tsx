import { useEffect, useRef, useState, useCallback } from 'react';
import { Check, Code2, Pause, Play, Plus, Search } from 'lucide-react';
import type { CuquiGeckoBridge } from '../bridge/gecko';
import { getThemeMeta, SHADER_MOODS, type SavedEffect, type ShaderMood, type ThemeId } from '../data/themes';
import { signatureForShader } from '../data/signatureThemes';
import { ShaderBackdrop } from './ShaderBackdrop';
import { EffectCanvas, type Palette } from './EffectCanvas';
import { CustomizationFileActions } from './CustomizationFileActions';
import './designer.css';
import './effects.css';

const example = `vec3 effect(vec2 uv, float time) {
  vec2 p = uv * 2.0 - 1.0;
  float t = time * 0.35;
  float fold = sin(3.0 * p.x + t)
             + cos(2.0 * p.y - t);
  float wave = p.y + 0.32 * fold;
  vec3 sky = mix(base, mid, uv.y);
  vec3 glow = mix(light, accent,
                  0.5 + 0.5 * sin(t + p.x));
  return mix(sky, glow,
             0.75 * exp(-5.0 * wave * wave));
}`;

function Sample() {
  return (
    <div className="effect-sample" aria-hidden="true">
      <strong>
        <img src="./cuqui-icon.png" alt="" />
        Cuqui
      </strong>
      <span>
        <Search size={15} />
        Search the web or enter an address
      </span>
    </div>
  );
}

export function CustomActions({ kind, id, name }: {
  kind: 'effects' | 'designer';
  id: string;
  name: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const bridge = window.cuquiGecko;
  if (!bridge) return null;
  return (
    <div className="custom-actions">
      <strong>{name}</strong>
      <button type="button" onClick={() => bridge.openDesigner(kind, id)}>Edit</button>
      <button type="button" onClick={() => {
        if (!confirm) return setConfirm(true);
        bridge.deleteCustom(kind, id);
        setConfirm(false);
      }}>{confirm ? 'Confirm delete' : 'Delete'}</button>
      {confirm && <button type="button" onClick={() => setConfirm(false)}>Cancel</button>}
    </div>
  );
}

export function EffectGallery({
  themeId,
  shader,
  effects = [],
  colors,
  paused,
  select,
}: {
  themeId: ThemeId;
  shader: ShaderMood;
  effects?: SavedEffect[];
  colors?: Palette;
  paused: boolean;
  select: (id: ShaderMood) => void;
}) {
  const [hover, setHover] = useState<ShaderMood>();
  const current = hover ?? shader;
  const options: Array<{ id: ShaderMood; label: string; source?: string; thumbnail?: string }> = [
    ...SHADER_MOODS, ...effects,
  ];
  const meta = getThemeMeta(themeId);
  const [a, b, c, d] = colors ?? meta.meshColors;
  const swatches: Record<string, string> = {
    'calm-mesh': `radial-gradient(ellipse at 18% 12%,${d},transparent 58%),radial-gradient(at 85% 85%,${c},transparent 70%),${a}`,
    'tactile-grain': `repeating-radial-gradient(circle at 28% 110%,${b}50 0 1px, transparent 1px 3px),linear-gradient(140deg,${c},${a},${d})`,
    'fluid-warp': `radial-gradient(ellipse at 15% 115%,${a} 20%,${c} 44%,transparent 45%),linear-gradient(155deg,${b} 30%,${d},${a})`,
  };
  return (
    <section className="effect-gallery" aria-label="New tab effects">
      <div className="effect-stage">
        <ShaderBackdrop
          themeId={themeId}
          mood={current}
          paused={paused}
          colors={colors}
          source={effects.find((e) => e.id === current)?.source}
        />
        <Sample />
        <small>{options.find((o) => o.id === current)?.label}</small>
      </div>
      <div className="effect-choices" onMouseLeave={() => setHover(undefined)}>
        {options.map((o) => (
          <button
            type="button"
            key={o.id}
            aria-pressed={shader === o.id}
            title={o.label}
            onMouseEnter={() => setHover(o.id)}
            onFocus={() => setHover(o.id)}
            onBlur={() => setHover(undefined)}
            onClick={() => {
              setHover(undefined);
              select(o.id);
            }}
          >
            <span style={{ background: signatureForShader(o.id)?.preview ?? swatches[o.id] ?? `linear-gradient(120deg,${a},${c})` }}>
              {'source' in o &&
                (o.thumbnail ? (
                  <img className="effect-thumb" src={o.thumbnail} alt="" />
                ) : (
                  <Code2 size={19} />
                ))}
              {shader === o.id && <Check size={16} />}
            </span>
            <b>{o.label}</b>
          </button>
        ))}
        <button
          type="button"
          className="effect-create"
          onMouseEnter={() => setHover(undefined)}
          onClick={() => window.cuquiGecko?.openDesigner('effects')}
        >
          <span>
            <Plus size={21} />
          </span>
          Make your own
        </button>
      </div>
      {effects.filter(e => e.id === shader).map(e =>
        <CustomActions key={e.id} kind="effects" id={e.id} name={e.label} />)}
      <CustomizationFileActions kind="shader" name={options.find(o => o.id === shader)?.label ?? 'shader'}
        payload={{ kind: 'shader', data: effects.find(e => e.id === shader) ?? { preset: shader } }}
        onImport={file => {
          if (file.kind !== 'shader') return;
          if ('preset' in file.data) select(file.data.preset);
          else if (!window.cuquiGecko?.openDesigner('effects', '', JSON.stringify(file.data)))
            throw Error('Close the existing effect editor before importing.');
        }} />
    </section>
  );
}

export function EffectDesigner({ bridge }: { bridge: CuquiGeckoBridge }) {
  const [initial] = useState(() => bridge.getState());
  const meta = getThemeMeta(initial.theme);
  const colors =
    initial.customId || initial.firefoxTheme?.active ? initial.firefoxTheme.shaderColors : meta.meshColors;
  const editing = initial.effects?.find(e => e.id === bridge.editingId());
  const [imported] = useState<{ label: string; source: string } | undefined>(() => {
    const raw = bridge.editorDraft();
    return raw ? JSON.parse(raw) : undefined;
  });
  const [previewEnabled, setPreviewEnabled] = useState(!imported);
  const [name, setName] = useState(imported?.label ?? editing?.label ?? '');
  const [showSample, setShowSample] = useState(true);
  const gutter = useRef<HTMLPreElement>(null);
  const [draft, setDraft] = useState(imported?.source ?? editing?.source ?? example);
  const [compiled, setCompiled] = useState(imported?.source ?? editing?.source ?? example);
  const [result, setResult] = useState({ source: '', error: '' });
  const report = useCallback((error: string) => setResult({ source: compiled, error }), [compiled]);
  const error = result.error;
  const [message, setMessage] = useState('');
  const [paused, setPaused] = useState(
    () =>
      !!imported || initial.shaderPaused || initial.lightweight || matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const timer = setTimeout(() => setCompiled(draft), 450);
    return () => clearTimeout(timer);
  }, [draft]);
  const pending = compiled !== draft || result.source !== compiled;
  function save() {
    if (!previewEnabled || pending || error || !name.trim()) return;
    try {
      const canvas = document.querySelector<HTMLCanvasElement>('.effect-stage canvas');
      const thumb = document.createElement('canvas');
      thumb.width = 160;
      thumb.height = 80;
      if (canvas) thumb.getContext('2d')?.drawImage(canvas, 0, 0, 160, 80);
      if (
        SHADER_MOODS.some((o) => o.label.toLowerCase() === name.trim().toLowerCase()) ||
        !bridge.saveEffect(name.trim(), compiled, thumb.toDataURL('image/webp', 0.7))
      ) {
        setMessage('Choose a different name.');
        return;
      }
      window.close();
    } catch {
      setMessage('Could not save the effect. Try again.');
    }
  }
  return (
    <main className="designer effect-designer">
      <section className="effect-stage" style={{ background: colors[0] }}>
        {previewEnabled && <EffectCanvas colors={colors} source={compiled} paused={paused} onResult={report} />}
        {showSample && <Sample />}
        <button className="effect-overlay-toggle" type="button" aria-pressed={showSample}
          onClick={() => setShowSample(!showSample)}>
          {showSample ? 'Hide search bar' : 'Show search bar'}
        </button>
        <button
          type="button"
          aria-label={paused ? 'Play preview' : 'Pause preview'}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
      </section>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h1>{imported ? 'Review imported effect' : editing ? 'Edit effect' : 'Create an effect'}</h1>
        <label>
          Effect name
          <input
            maxLength={32}
            value={name}
            placeholder="Evening tide"
            onChange={(e) => {
              setName(e.target.value);
              setMessage('');
            }}
          />
        </label>
        <div className="effect-code-head">
          <label htmlFor="fragment"><Code2 size={16} /> Fragment shader</label>
          <button type="button" onClick={() => setDraft(imported?.source ?? editing?.source ?? example)}>
            {editing ? 'Revert changes' : 'Reset example'}
          </button>
        </div>
        <div className="effect-source">
          <pre aria-hidden="true" ref={gutter}>
            {draft.split('\n').map((_, i) => i + 1).join('\n')}
          </pre>
          <textarea
            id="fragment"
            maxLength={8192}
            value={draft}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-invalid={!pending && !!error}
            aria-describedby="shader-help shader-status"
            onScroll={e => {
              if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
            }}
            onChange={e => setDraft(e.target.value)}
          />
        </div>
        <small id="shader-help">
          Return an RGB color from <code>vec3 effect(vec2 uv, float time)</code> without loops.
          UV spans 0 to 1, time is in seconds and resolution is in pixels.
        </small>
        {!previewEnabled && <div className="customization-file-actions">
          <small>Only preview shaders from sources you trust. A complex shader can slow down your browser.</small>
          <button type="button" onClick={() => setPreviewEnabled(true)}>Preview imported shader</button>
        </div>}
        <output id="shader-status" role="status" data-error={(!pending && !!error) || !!message}>
          {message || (!previewEnabled ? 'Preview to validate the imported code.' : pending ? 'Compiling…' : error || (name.trim() ? 'Ready to save' : 'Enter a name to save your effect.'))}
        </output>
        <footer>
          <button type="button" onClick={() => window.close()}>
            Cancel
          </button>
          <button type="submit" disabled={!previewEnabled || pending || !!error || !name.trim()}>
            Save & apply
          </button>
        </footer>
      </form>
    </main>
  );
}
