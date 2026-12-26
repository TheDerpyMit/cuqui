import { Check, Layers, Plus, Trash2 } from 'lucide-react';
import { MAX_SPACES, slugifySpace, type CuquiSpace } from '../data/customize';
import './SpaceSettings.css';

export interface SpaceProps {
  spaces?: CuquiSpace[];
  activeSpace?: string;
  onSelectSpace?: (id: string) => void;
  onChangeSpaces?: (spaces: CuquiSpace[]) => void;
}

export function SpaceSettings({
  spaces = [],
  activeSpace,
  onSelectSpace,
  onChangeSpaces,
}: SpaceProps) {
  if (!onChangeSpaces) return null;

  const updateSpaceLabel = (id: string, label: string) => {
    onChangeSpaces(spaces.map(space => (space.id === id ? { ...space, label } : space)));
  };

  const addSpace = () => {
    if (spaces.length >= MAX_SPACES) return;
    const used = new Set(spaces.map(space => space.id));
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
    const next = spaces.filter(space => space.id !== id);
    onChangeSpaces(next);
    if (activeSpace === id) onSelectSpace?.(next[0].id);
  };

  return (
    <section className="spaces-card" aria-label="Spaces list">
      <header className="spaces-card-head">
        <div className="spaces-card-title">
          <span className="spaces-card-icon" aria-hidden="true">
            <Layers size={15} />
          </span>
          <div>
            <strong>Your Spaces</strong>
            <small>
              {spaces.length} of {MAX_SPACES} workspaces
            </small>
          </div>
        </div>
        <button
          type="button"
          className="spaces-add-btn"
          onClick={addSpace}
          disabled={spaces.length >= MAX_SPACES}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Add space</span>
        </button>
      </header>

      <div className="spaces-list">
        {spaces.map((space, index) => {
          const isActive = space.id === activeSpace;
          return (
            <div key={space.id} className="space-row" data-active={isActive || undefined}>
              <button
                type="button"
                className="space-select-btn"
                title={isActive ? 'Active space' : `Switch to ${space.label}`}
                aria-pressed={isActive}
                onClick={() => onSelectSpace?.(space.id)}
              >
                {isActive ? <Check size={13} aria-hidden="true" /> : <span>{index + 1}</span>}
              </button>

              <input
                type="text"
                className="space-name-input"
                value={space.label}
                maxLength={24}
                placeholder={`Space ${index + 1}`}
                aria-label={`Space name for ${space.label}`}
                onChange={e => updateSpaceLabel(space.id, e.target.value)}
              />

              <span className="space-shortcut-hint" aria-hidden="true">
                {isActive ? 'Active' : `Ctrl+Alt+${index + 1}`}
              </span>

              <button
                type="button"
                className="space-delete-btn"
                title={spaces.length <= 1 ? 'At least one space is required' : `Remove ${space.label}`}
                aria-label={`Remove ${space.label}`}
                onClick={() => removeSpace(space.id)}
                disabled={spaces.length <= 1}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      <footer className="spaces-card-footer">
        <small>Switch Spaces anytime with Ctrl + Alt + 1–6 or Ctrl + Alt + Left/Right.</small>
      </footer>
    </section>
  );
}
