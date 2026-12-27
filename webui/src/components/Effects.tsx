import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Check,
  Code2,
  Pause,
  Play,
  Plus,
  Search,
  Sliders,
  Shuffle,
  Sparkles,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import type { CuquiGeckoBridge } from '../bridge/gecko';
import { getThemeMeta, SHADER_MOODS, type SavedEffect, type ShaderMood, type ThemeId } from '../data/themes';
import { signatureForShader } from '../data/signatureThemes';
import { ShaderBackdrop } from './ShaderBackdrop';
import { EffectCanvas, type Palette } from './EffectCanvas';
import { CustomizationFileActions } from './CustomizationFileActions';
import './designer.css';
import './effects.css';

type ShaderPresetId =
  | 'silk-waves'
  | 'mesh-orbs'
  | 'prism-flow'
  | 'horizon-glow'
  | 'velvet-grain'
  | 'ripple-rings';

interface VisualShaderParams {
  preset: ShaderPresetId;
  speed: number;
  scale: number;
  intensity: number;
  softness: number;
  angle: number;
}

const VISUAL_PRESETS: Array<{ id: ShaderPresetId; label: string; hint: string }> = [
  { id: 'silk-waves', label: 'Silk Waves', hint: 'Flowing aurora ribbons' },
  { id: 'mesh-orbs', label: 'Mesh Orbs', hint: 'Drifting soft color orbs' },
  { id: 'prism-flow', label: 'Prism Flow', hint: 'Domain-warped satin' },
  { id: 'horizon-glow', label: 'Horizon Glow', hint: 'Calm light band' },
  { id: 'velvet-grain', label: 'Velvet Grain', hint: 'Soft atmospheric film' },
  { id: 'ripple-rings', label: 'Ripple Rings', hint: 'Concentric gentle waves' },
];

const DEFAULT_VISUAL: VisualShaderParams = {
  preset: 'silk-waves',
  speed: 0.45,
  scale: 1.2,
  intensity: 0.72,
  softness: 0.55,
  angle: 18,
};

function fmt(n: number) {
  const s = n.toFixed(3);
  return s.includes('.') ? s : s + '.0';
}

function buildVisualShader(p: VisualShaderParams): string {
  const speed = fmt(p.speed);
  const scale = fmt(p.scale);
  const intensity = fmt(p.intensity);
  const angleRad = fmt((p.angle * Math.PI) / 180);

  switch (p.preset) {
    case 'mesh-orbs': {
      const spread = fmt(1.2 + (1.0 - p.softness) * 3.0);
      const lift = fmt(0.55 + p.softness * 0.45);
      return `vec3 effect(vec2 uv, float time) {
  float t = time * ${speed};
  float a = ${angleRad};
  vec2 c1 = vec2(0.28 + 0.20 * sin(t * 0.7 + a), 0.30 + 0.18 * cos(t * 0.6));
  vec2 c2 = vec2(0.74 + 0.18 * cos(t * 0.55 - a), 0.66 + 0.20 * sin(t * 0.5));
  vec2 c3 = vec2(0.50 + 0.24 * sin(t * 0.45 + 1.8), 0.24 + 0.18 * cos(t * 0.75 + a));
  float s = ${scale} * ${spread};
  float w1 = exp(-s * dot(uv - c1, uv - c1));
  float w2 = exp(-s * dot(uv - c2, uv - c2));
  float w3 = exp(-s * 1.25 * dot(uv - c3, uv - c3));
  vec3 col = mix(base, mid, clamp(w1 * ${intensity} + 0.22 * uv.y, 0.0, 1.0));
  col = mix(col, light, clamp(w2 * ${intensity} * ${lift}, 0.0, 1.0));
  col = mix(col, accent, clamp(w3 * ${intensity} * 0.80, 0.0, 1.0));
  return clamp(col, 0.0, 1.0);
}`;
    }
    case 'prism-flow': {
      const power = fmt(0.75 + (1.0 - p.softness) * 2.4);
      return `vec3 effect(vec2 uv, float time) {
  float t = time * ${speed};
  float a = ${angleRad};
  vec2 q = uv * 2.0 - 1.0;
  vec2 p = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * ${scale};
  vec2 warp = vec2(sin(p.y * 2.2 + t), cos(p.x * 2.0 - t * 0.85));
  vec2 p2 = p + 0.42 * warp;
  float f = 0.5 + 0.5 * sin(p2.x * 1.8 + cos(p2.y * 1.9 + t * 0.7));
  float band = smoothstep(0.15, 0.88, f);
  vec3 bg = mix(base, mid, band);
  vec3 sheen = mix(light, accent, 0.5 + 0.5 * sin(p2.y * 1.4 - t));
  float mask = pow(clamp(0.5 + 0.5 * cos(p2.x - p2.y + t * 0.6), 0.0, 1.0), ${power});
  return clamp(mix(bg, sheen, clamp(mask * ${intensity}, 0.0, 1.0)), 0.0, 1.0);
}`;
    }
    case 'horizon-glow': {
      const sharpness = fmt(3.0 + (1.0 - p.softness) * 14.0);
      return `vec3 effect(vec2 uv, float time) {
  float t = time * ${speed};
  float a = ${angleRad};
  vec2 q = uv - 0.5;
  vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + 0.5;
  float drift = 0.48 + 0.09 * sin(r.x * ${scale} * 2.4 + t);
  float dist = abs(r.y - drift);
  float beam = exp(-${sharpness} * dist * dist);
  float halo = exp(-${sharpness} * 0.22 * dist * dist);
  vec3 sky = mix(base, mid, clamp(r.y, 0.0, 1.0));
  vec3 bloom = mix(light, accent, 0.45 + 0.45 * sin(t * 0.7 + r.x * 2.5));
  vec3 col = mix(sky, light, clamp(halo * ${intensity} * 0.55, 0.0, 1.0));
  return clamp(mix(col, bloom, clamp(beam * ${intensity}, 0.0, 1.0)), 0.0, 1.0);
}`;
    }
    case 'velvet-grain': {
      const grainAmp = fmt(0.02 + p.softness * 0.08);
      return `vec3 effect(vec2 uv, float time) {
  float t = time * ${speed};
  float a = ${angleRad};
  vec2 q = uv - 0.5;
  vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + 0.5;
  float wash = smoothstep(0.0, 1.0, r.y + 0.16 * sin(r.x * ${scale} * 2.2 + t));
  vec3 grad = mix(base, mid, wash);
  float pocket = exp(-2.6 * length(uv - vec2(0.5 + 0.22 * sin(t * 0.6), 0.42 + 0.16 * cos(t * 0.5))));
  vec3 col = mix(grad, mix(light, accent, 0.55), clamp(pocket * ${intensity}, 0.0, 1.0));
  float grain = fract(sin(dot(uv * resolution + vec2(t * 17.0, t * 9.0), vec2(12.9898, 78.233))) * 43758.5453);
  return clamp(col + (grain - 0.5) * ${grainAmp}, 0.0, 1.0);
}`;
    }
    case 'ripple-rings': {
      const decay = fmt(0.8 + (1.0 - p.softness) * 3.4);
      return `vec3 effect(vec2 uv, float time) {
  float t = time * ${speed};
  vec2 aspect = vec2(resolution.x / max(resolution.y, 1.0), 1.0);
  vec2 c1 = vec2(0.42 + 0.12 * sin(t * 0.45), 0.52 + 0.10 * cos(t * 0.4));
  vec2 c2 = vec2(0.62 + 0.10 * cos(t * 0.35), 0.44 + 0.12 * sin(t * 0.5));
  float d1 = length((uv - c1) * aspect);
  float d2 = length((uv - c2) * aspect);
  float rings = 0.5 + 0.5 * sin(d1 * ${scale} * 14.0 - t * 2.4) * cos(d2 * ${scale} * 10.0 - t * 1.8);
  float falloff = exp(-${decay} * (d1 * d1 + d2 * d2));
  vec3 col = mix(base, mid, clamp(uv.y * 0.7 + 0.15, 0.0, 1.0));
  vec3 crest = mix(light, accent, smoothstep(0.25, 0.9, rings));
  return clamp(mix(col, crest, clamp(rings * falloff * ${intensity}, 0.0, 1.0)), 0.0, 1.0);
}`;
    }
    case 'silk-waves':
    default: {
      const tightness = fmt(2.2 + (1.0 - p.softness) * 7.5);
      return `vec3 effect(vec2 uv, float time) {
  float a = ${angleRad};
  vec2 p = uv * 2.0 - 1.0;
  vec2 r = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  float t = time * ${speed};
  float fold = sin(${scale} * 2.6 * r.x + t) + cos(${scale} * 1.9 * r.y - t * 0.8);
  float wave1 = r.y + 0.30 * fold;
  float wave2 = r.y - 0.24 * cos(${scale} * 2.1 * r.x - t * 0.7);
  vec3 sky = mix(base, mid, clamp(uv.y * 0.85 + 0.1, 0.0, 1.0));
  vec3 glow = mix(light, accent, 0.5 + 0.5 * sin(t + r.x * 1.6));
  float ribbon = exp(-${tightness} * wave1 * wave1) + 0.55 * exp(-${tightness} * 1.4 * wave2 * wave2);
  return clamp(mix(sky, glow, clamp(${intensity} * ribbon, 0.0, 1.0)), 0.0, 1.0);
}`;
    }
  }
}

const PREVIEW_PALETTES: Array<{ id: string; label: string; colors?: Palette; swatch: string }> = [
  { id: 'current', label: 'Current theme', swatch: 'conic-gradient(from 45deg, #60a5fa, #c084fc, #f59e0b, #60a5fa)' },
  { id: 'midnight', label: 'Midnight', colors: ['#0b1120', '#17223b', '#303f6a', '#da9a63'], swatch: '#17223b' },
  { id: 'espresso', label: 'Espresso', colors: ['#140d0a', '#281a15', '#4e352d', '#da9a63'], swatch: '#3d251d' },
  { id: 'morning', label: 'Morning Light', colors: ['#faf4ec', '#f1e3d2', '#e5ceb3', '#b4754c'], swatch: '#f1e3d2' },
  { id: 'emerald', label: 'Aurora', colors: ['#071c16', '#0e3328', '#174d3d', '#85ef9b'], swatch: '#0e3328' },
];

const UNIFORM_CHIPS = [
  { token: 'uv', type: 'vec2' },
  { token: 'time', type: 'float' },
  { token: 'resolution', type: 'vec2' },
  { token: 'base', type: 'vec3' },
  { token: 'mid', type: 'vec3' },
  { token: 'light', type: 'vec3' },
  { token: 'accent', type: 'vec3' },
];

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

export function CustomActions({
  kind,
  id,
  name,
}: {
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
      <button type="button" onClick={() => bridge.openDesigner(kind, id)}>
        <Pencil size={13} /> Edit
      </button>
      <button
        type="button"
        className="custom-actions-delete"
        onClick={() => {
          if (!confirm) return setConfirm(true);
          bridge.deleteCustom(kind, id);
          setConfirm(false);
        }}
      >
        <Trash2 size={13} /> {confirm ? 'Confirm delete' : 'Delete'}
      </button>
      {confirm && (
        <button type="button" onClick={() => setConfirm(false)}>
          Cancel
        </button>
      )}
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
    ...SHADER_MOODS,
    ...effects,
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
            <span
              style={{
                background:
                  signatureForShader(o.id)?.preview ??
                  swatches[o.id] ??
                  `linear-gradient(120deg,${a},${c})`,
              }}
            >
              {'source' in o &&
                (o.thumbnail ? (
                  <img className="effect-thumb" src={o.thumbnail} alt="" />
                ) : (
                  <Code2 size={19} />
                ))}
              {shader === o.id && <Check size={15} />}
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
            <Plus size={20} />
          </span>
          <b>Create effect</b>
        </button>
      </div>
      {effects
        .filter((e) => e.id === shader)
        .map((e) => (
          <CustomActions key={e.id} kind="effects" id={e.id} name={e.label} />
        ))}
      <CustomizationFileActions
        kind="shader"
        name={options.find((o) => o.id === shader)?.label ?? 'shader'}
        payload={{ kind: 'shader', data: effects.find((e) => e.id === shader) ?? { preset: shader } }}
        onImport={(file) => {
          if (file.kind !== 'shader') return;
          if ('preset' in file.data) select(file.data.preset);
          else if (!window.cuquiGecko?.openDesigner('effects', '', JSON.stringify(file.data)))
            throw Error('Close the existing effect editor before importing.');
        }}
      />
    </section>
  );
}

export function EffectDesigner({ bridge }: { bridge: CuquiGeckoBridge }) {
  const [initial] = useState(() => bridge.getState());
  const meta = getThemeMeta(initial.theme);
  const themeColors: Palette =
    initial.customId || initial.firefoxTheme?.active
      ? initial.firefoxTheme.shaderColors
      : meta.meshColors;
  const editing = initial.effects?.find((e) => e.id === bridge.editingId());
  const [imported] = useState<{ label: string; source: string } | undefined>(() => {
    const raw = bridge.editorDraft();
    return raw ? JSON.parse(raw) : undefined;
  });

  const [tab, setTab] = useState<'visual' | 'code'>(imported || editing ? 'code' : 'visual');
  const [visual, setVisual] = useState<VisualShaderParams>(DEFAULT_VISUAL);
  const [previewEnabled, setPreviewEnabled] = useState(!imported);
  const [name, setName] = useState(imported?.label ?? editing?.label ?? '');
  const [showSample, setShowSample] = useState(true);
  const [paletteId, setPaletteId] = useState('current');
  const gutter = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const initialSource = imported?.source ?? editing?.source ?? buildVisualShader(DEFAULT_VISUAL);
  const [draft, setDraft] = useState(initialSource);
  const [compiled, setCompiled] = useState(initialSource);
  const [result, setResult] = useState({ source: '', error: '' });
  const report = useCallback((error: string) => setResult({ source: compiled, error }), [compiled]);
  const error = result.error;
  const [message, setMessage] = useState('');
  const [paused, setPaused] = useState(
    () =>
      !!imported ||
      initial.shaderPaused ||
      initial.lightweight ||
      matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const activeColors =
    PREVIEW_PALETTES.find((p) => p.id === paletteId)?.colors ?? themeColors;

  useEffect(() => {
    const delay = tab === 'visual' ? 60 : 380;
    const timer = setTimeout(() => setCompiled(draft), delay);
    return () => clearTimeout(timer);
  }, [draft, tab]);

  const updateVisual = (patch: Partial<VisualShaderParams>) => {
    setVisual((prev) => {
      const next = { ...prev, ...patch };
      setDraft(buildVisualShader(next));
      return next;
    });
  };

  const randomizeVisual = () => {
    const preset = VISUAL_PRESETS[Math.floor(Math.random() * VISUAL_PRESETS.length)].id;
    const next: VisualShaderParams = {
      preset,
      speed: Math.round((0.18 + Math.random() * 1.15) * 20) / 20,
      scale: Math.round((0.7 + Math.random() * 1.8) * 20) / 20,
      intensity: Math.round((0.45 + Math.random() * 0.5) * 20) / 20,
      softness: Math.round((0.25 + Math.random() * 0.65) * 20) / 20,
      angle: Math.round(Math.random() * 360),
    };
    setVisual(next);
    setDraft(buildVisualShader(next));
  };

  const insertToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + token + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const pending = compiled !== draft || result.source !== compiled;

  function save() {
    if (!previewEnabled || pending || error || !name.trim()) return;
    try {
      const canvas = document.querySelector<HTMLCanvasElement>('.effect-stage canvas');
      const thumb = document.createElement('canvas');
      thumb.width = 240;
      thumb.height = 120;
      if (canvas) thumb.getContext('2d')?.drawImage(canvas, 0, 0, 240, 120);
      if (
        SHADER_MOODS.some((o) => o.label.toLowerCase() === name.trim().toLowerCase()) ||
        !bridge.saveEffect(name.trim(), compiled, thumb.toDataURL('image/webp', 0.78))
      ) {
        setMessage('That name is already taken. Choose another.');
        return;
      }
      window.close();
    } catch {
      setMessage('Could not save the effect. Try again.');
    }
  }

  return (
    <main className="designer effect-designer">
      <section className="effect-stage" style={{ background: activeColors[0] }}>
        {previewEnabled && (
          <EffectCanvas
            colors={activeColors}
            source={compiled}
            paused={paused}
            onResult={report}
          />
        )}
        {showSample && <Sample />}

        <div className="effect-stage-hud">
          <button
            type="button"
            className="effect-hud-btn"
            aria-label={paused ? 'Play preview' : 'Pause preview'}
            title={paused ? 'Play animation' : 'Pause animation'}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>

          <button
            type="button"
            className="effect-hud-btn effect-hud-pill"
            aria-pressed={showSample}
            onClick={() => setShowSample(!showSample)}
          >
            {showSample ? <EyeOff size={13} /> : <Eye size={13} />}
            {showSample ? 'Hide overlay' : 'Show overlay'}
          </button>

          <div className="effect-palette-dots" role="group" aria-label="Preview palette">
            {PREVIEW_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Preview with ${p.label}`}
                aria-pressed={paletteId === p.id}
                title={`Preview with ${p.label}`}
                style={{ background: p.swatch }}
                onClick={() => setPaletteId(p.id)}
              />
            ))}
          </div>
        </div>
      </section>

      <form
        className="studio-inspector"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <header className="studio-inspector-head">
          <div>
            <h1>
              {imported ? 'Review imported effect' : editing ? 'Edit effect' : 'Effect Studio'}
            </h1>
            <p className="studio-subtitle">
              Build an animated GPU backdrop visually or write custom GLSL.
            </p>
          </div>
          <div className="studio-segment" role="tablist" aria-label="Effect editor mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'visual'}
              aria-pressed={tab === 'visual'}
              onClick={() => {
                setTab('visual');
                if (!editing && !imported) setDraft(buildVisualShader(visual));
              }}
            >
              <Sliders size={12} /> Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'code'}
              aria-pressed={tab === 'code'}
              onClick={() => setTab('code')}
            >
              <Code2 size={12} /> GLSL
            </button>
          </div>
        </header>

        <div className="studio-scroll">
          <div className="studio-section">
            <div className="studio-label-row">
              <label htmlFor="effect-name-input">Effect name</label>
              <span className="studio-char-count">{name.length}/32</span>
            </div>
            <input
              id="effect-name-input"
              className="studio-text-input"
              maxLength={32}
              value={name}
              placeholder="e.g. Evening Tide"
              onChange={(e) => {
                setName(e.target.value);
                setMessage('');
              }}
            />
          </div>

          {tab === 'visual' ? (
            <>
              <div className="studio-section">
                <div className="studio-label-row">
                  <span>Shader style</span>
                  <button
                    type="button"
                    className="effect-inline-btn"
                    onClick={randomizeVisual}
                  >
                    <Shuffle size={12} /> Randomize
                  </button>
                </div>
                <div className="effect-preset-grid">
                  {VISUAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="effect-preset-card"
                      aria-pressed={visual.preset === preset.id}
                      onClick={() => updateVisual({ preset: preset.id })}
                    >
                      <strong>{preset.label}</strong>
                      <small>{preset.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="studio-section">
                <div className="studio-label-row">
                  <span>Parameters</span>
                  <button
                    type="button"
                    className="effect-inline-btn"
                    onClick={() => {
                      setVisual(DEFAULT_VISUAL);
                      setDraft(buildVisualShader(DEFAULT_VISUAL));
                    }}
                  >
                    <RotateCcw size={12} /> Reset
                  </button>
                </div>

                <div className="effect-slider-list">
                  <label className="effect-slider-row">
                    <span>
                      Motion speed
                      <output>{visual.speed.toFixed(2)}×</output>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={2.4}
                      step={0.05}
                      value={visual.speed}
                      onChange={(e) => updateVisual({ speed: Number(e.target.value) })}
                    />
                  </label>

                  <label className="effect-slider-row">
                    <span>
                      Pattern scale
                      <output>{visual.scale.toFixed(2)}×</output>
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      value={visual.scale}
                      onChange={(e) => updateVisual({ scale: Number(e.target.value) })}
                    />
                  </label>

                  <label className="effect-slider-row">
                    <span>
                      Glow intensity
                      <output>{Math.round(visual.intensity * 100)}%</output>
                    </span>
                    <input
                      type="range"
                      min={0.15}
                      max={1.0}
                      step={0.05}
                      value={visual.intensity}
                      onChange={(e) => updateVisual({ intensity: Number(e.target.value) })}
                    />
                  </label>

                  <label className="effect-slider-row">
                    <span>
                      Softness
                      <output>{Math.round(visual.softness * 100)}%</output>
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.95}
                      step={0.05}
                      value={visual.softness}
                      onChange={(e) => updateVisual({ softness: Number(e.target.value) })}
                    />
                  </label>

                  <label className="effect-slider-row">
                    <span>
                      Flow angle
                      <output>{Math.round(visual.angle)}°</output>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={visual.angle}
                      onChange={(e) => updateVisual({ angle: Number(e.target.value) })}
                    />
                  </label>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="studio-section">
                <div className="studio-label-row">
                  <span>Starter templates</span>
                  <button
                    type="button"
                    className="effect-inline-btn"
                    onClick={() => setDraft(initialSource)}
                  >
                    <RotateCcw size={12} /> {editing ? 'Revert' : 'Reset'}
                  </button>
                </div>
                <div className="effect-template-pills">
                  {VISUAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setDraft(buildVisualShader({ ...visual, preset: preset.id }))}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="studio-section effect-code-section">
                <div className="studio-label-row">
                  <label htmlFor="fragment">Fragment shader (GLSL ES 3.00)</label>
                  <span className="studio-char-count">{draft.length}/8192</span>
                </div>
                <div className="effect-uniform-bar" aria-label="Insert uniform">
                  {UNIFORM_CHIPS.map((u) => (
                    <button
                      key={u.token}
                      type="button"
                      title={`Insert ${u.type} ${u.token}`}
                      onClick={() => insertToken(u.token)}
                    >
                      <code>{u.token}</code>
                      <span>{u.type}</span>
                    </button>
                  ))}
                </div>
                <div className="effect-source">
                  <pre aria-hidden="true" ref={gutter}>
                    {draft
                      .split('\n')
                      .map((_, i) => i + 1)
                      .join('\n')}
                  </pre>
                  <textarea
                    ref={textareaRef}
                    id="fragment"
                    maxLength={8192}
                    value={draft}
                    wrap="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    aria-invalid={!pending && !!error}
                    aria-describedby="shader-help shader-status"
                    onKeyDown={(e) => {
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        insertToken('  ');
                      }
                    }}
                    onScroll={(e) => {
                      if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
                    }}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </div>
                <small id="shader-help" className="effect-code-hint">
                  Return RGB from <code>vec3 effect(vec2 uv, float time)</code> without loops or
                  directives. Colors adapt automatically via <code>base</code>, <code>mid</code>,{' '}
                  <code>light</code>, and <code>accent</code>.
                </small>
              </div>
            </>
          )}

          {!previewEnabled && (
            <div className="effect-trust-banner">
              <small>
                Only preview shaders from sources you trust. A heavy shader can slow down rendering.
              </small>
              <button
                type="button"
                className="studio-action-btn"
                onClick={() => setPreviewEnabled(true)}
              >
                Preview imported shader
              </button>
            </div>
          )}
        </div>

        <output
          id="shader-status"
          className="effect-compile-bar"
          role="status"
          data-state={
            (!pending && !!error) || !!message
              ? 'error'
              : !previewEnabled || pending
                ? 'pending'
                : 'ready'
          }
        >
          {message ||
            (!previewEnabled
              ? 'Preview imported code to validate before saving.'
              : pending
                ? 'Compiling shader…'
                : error ||
                  (name.trim() ? 'Shader compiled · Ready to save' : 'Enter a name to save your effect.'))}
        </output>

        <footer className="studio-footer">
          <button type="button" className="studio-btn-secondary" onClick={() => window.close()}>
            Cancel
          </button>
          <button
            type="submit"
            className="studio-btn-primary"
            disabled={!previewEnabled || pending || !!error || !name.trim()}
          >
            <Sparkles size={14} /> Save &amp; apply
          </button>
        </footer>
      </form>
    </main>
  );
}
