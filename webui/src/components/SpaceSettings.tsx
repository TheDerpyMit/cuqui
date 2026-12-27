import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Layers, Plus, Trash2 } from 'lucide-react';
import { MAX_SPACES, slugifySpace, type CuquiSpace } from '../data/customize';
import './SpaceSettings.css';

export interface SpaceProps {
  spaces?: CuquiSpace[];
  activeSpace?: string;
  onSelectSpace?: (id: string) => void;
  onChangeSpaces?: (spaces: CuquiSpace[]) => void;
}

const SAMPLE_TABS: string[][] = [
  ['Start Page', 'Docs', 'Design'],
  ['Inbox', 'Calendar', 'Notes'],
  ['Music', 'Videos', 'News'],
  ['Repo', 'Issues', 'Deploy'],
  ['Research', 'Bookmarks'],
  ['Reading', 'Archive'],
];

export function SpaceSettings({
  spaces = [],
  activeSpace,
  onSelectSpace,
  onChangeSpaces,
}: SpaceProps) {
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  if (!onChangeSpaces) return null;

  const activeIndex = Math.max(
    0,
    spaces.findIndex(space => space.id === activeSpace),
  );
  const currentSpace = spaces[activeIndex] ?? spaces[0];
  const currentLabel = currentSpace?.label?.trim() || `Space ${activeIndex + 1}`;
  const displayHudLabel =
    currentLabel === String(activeIndex + 1) ? `Space ${activeIndex + 1}` : currentLabel;
  const previewTabs = SAMPLE_TABS[activeIndex % SAMPLE_TABS.length];

  const selectWithDirection = (id: string) => {
    const nextIndex = spaces.findIndex(space => space.id === id);
    if (nextIndex !== -1 && nextIndex !== activeIndex) {
      setSlideDir(nextIndex > activeIndex ? 1 : -1);
    }
    onSelectSpace?.(id);
  };

  const stepSpace = (delta: -1 | 1) => {
    if (spaces.length <= 1) return;
    const nextIndex = (activeIndex + delta + spaces.length) % spaces.length;
    setSlideDir(delta);
    onSelectSpace?.(spaces[nextIndex].id);
  };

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
    <div className="spaces-settings-stack">
      {spaces.length > 0 && (
        <section className="spaces-visual-card" aria-label="Spaces workspace visualization">
          <div className="spaces-visual-head">
            <div>
              <strong>Workspace preview</strong>
              <small>Each Space keeps its own tabs separated while sharing your pinned tabs.</small>
            </div>
            <div className="spaces-visual-stepper" role="group" aria-label="Preview space switch">
              <button
                type="button"
                aria-label="Previous space"
                disabled={spaces.length <= 1}
                onClick={() => stepSpace(-1)}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next space"
                disabled={spaces.length <= 1}
                onClick={() => stepSpace(1)}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="spaces-visual-stage">
            <div className="spaces-mini-window">
              <div className="spaces-mini-tabstrip" key={currentSpace?.id} data-dir={slideDir}>
                {previewTabs.map((tabName, idx) => (
                  <span key={tabName} className={idx === 0 ? 'spaces-mini-tab active' : 'spaces-mini-tab'}>
                    <i aria-hidden="true" />
                    <span>{tabName}</span>
                  </span>
                ))}
              </div>

              <div className="spaces-mini-toolbar">
                <div className="spaces-mini-urlbar" aria-hidden="true">
                  <span />
                </div>
                <div className="spaces-mini-switcher" role="tablist" aria-label="Switch space">
                  {spaces.map((space, index) => {
                    const isActive = index === activeIndex;
                    return (
                      <button
                        key={space.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className="spaces-mini-pill"
                        onClick={() => selectWithDirection(space.id)}
                      >
                        {space.label || index + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="spaces-mini-viewport" key={`vp-${currentSpace?.id}`} data-dir={slideDir}>
                <div className="spaces-mini-page-lines" aria-hidden="true">
                  <span className="spaces-mini-title-bar" />
                  <span />
                  <span />
                </div>

                <div className="spaces-mini-hud" aria-hidden="true">
                  <span className="spaces-mini-hud-index">{activeIndex + 1}</span>
                  <span className="spaces-mini-hud-label">{displayHudLabel}</span>
                  {spaces.length > 1 && (
                    <span className="spaces-mini-hud-dots">
                      {spaces.map((space, index) => (
                        <span
                          key={space.id}
                          className="spaces-mini-hud-dot"
                          data-active={index === activeIndex || undefined}
                        />
                      ))}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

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
                  onClick={() => selectWithDirection(space.id)}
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
    </div>
  );
}
