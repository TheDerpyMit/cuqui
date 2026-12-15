import { Check, Circle, Plus, Trash2 } from 'lucide-react';
import { MAX_SPACES, slugifySpace, type CuquiSpace } from '../data/customize';

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
} as const;

const inputStyle = {
  flex: 1,
  minWidth: 0,
  padding: '7px 10px',
  borderRadius: 'var(--radius-control, 9px)',
  fontFamily: 'var(--font-sans)',
  fontSize: '12px',
} as const;

const smallIconButton = {
  width: '26px',
  height: '26px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: 'var(--ink-secondary)',
} as const;

const sectionLabel = {
  fontFamily: 'var(--font-sans)',
  fontSize: '10px',
  letterSpacing: '0.08em',
  color: 'var(--ink-muted)',
} as const;

export interface SpaceProps {
  spaces?: CuquiSpace[];
  activeSpace?: string;
  onSelectSpace?: (id: string) => void;
  onChangeSpaces?: (spaces: CuquiSpace[]) => void;
}

export function SpaceSettings({ spaces = [], activeSpace, onSelectSpace, onChangeSpaces }: SpaceProps) {
  if (!onChangeSpaces) return null;
  const updateSpaceLabel = (id: string, label: string) => {
    onChangeSpaces(spaces.map((space) => (space.id === id ? { ...space, label } : space)));
  };

  const addSpace = () => {
    if (spaces.length >= MAX_SPACES) return;
    const used = new Set(spaces.map((space) => space.id));
    let n = 1;
    let label = String(n);
    while (used.has(slugifySpace(label)) || spaces.some(space => space.label === label)) {
      n += 1;
      label = String(n);
    }
    onChangeSpaces([...spaces, { id: slugifySpace(label), label }]);
  };

  const removeSpace = (id: string) => {
    if (spaces.length <= 1) return;
    const next = spaces.filter((space) => space.id !== id);
    onChangeSpaces(next);
    if (activeSpace === id) onSelectSpace?.(next[0].id);
  };

  return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={sectionLabel}>Spaces</span>
              <button
                type="button"
                onClick={addSpace}
                disabled={spaces.length >= MAX_SPACES}
                style={{
                  ...smallIconButton,
                  width: 'auto',
                  padding: '0 8px',
                  gap: '4px',
                  fontFamily: 'var(--font-sans)',
                  fontSize: '10px',
                  opacity: spaces.length >= MAX_SPACES ? 0.45 : 1,
                }}
                className="cuqui-inset"
              >
                <Plus size={11} /> Add
              </button>
            </div>
            {spaces.map((space) => (
              <div key={space.id} style={rowStyle}>
                <button
                  type="button"
                  title={space.id === activeSpace ? 'Active space' : `Switch to ${space.label}`}
                  onClick={() => onSelectSpace?.(space.id)}
                  className="cuqui-inset"
                  style={{
                    ...smallIconButton,
                    borderRadius: '999px',
                    color:
                      space.id === activeSpace ? 'var(--accent-primary)' : 'var(--ink-muted)',
                  }}
                >
                  {space.id === activeSpace ? <Check size={12} /> : <Circle size={10} />}
                </button>
                <input
                  type="text"
                  value={space.label}
                  maxLength={24}
                  aria-label={`Space name for ${space.label}`}
                  onChange={(e) => updateSpaceLabel(space.id, e.target.value)}
                  className="cuqui-inset"
                  style={inputStyle}
                />
                <button
                  type="button"
                  title={`Remove ${space.label}`}
                  onClick={() => removeSpace(space.id)}
                  disabled={spaces.length <= 1}
                  style={{ ...smallIconButton, opacity: spaces.length <= 1 ? 0.35 : 1 }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

  );
}
