import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Search, Settings } from 'lucide-react';
import {
  resolveReleaseForVersion,
  WHATS_NEW_RELEASES,
  type ChangeCategory,
  type ReleaseSection,
} from '../data/whatsNew';
import './WhatsNewPage.css';

interface WhatsNewPageProps {
  onNavigate?: (url: string) => void;
  geckoMode?: boolean;
}

const CATEGORY_ORDER: readonly ChangeCategory[] = ['added', 'changed', 'fixed', 'removed'];
const CATEGORY_LABEL: Record<ChangeCategory, string> = {
  added: 'Added',
  changed: 'Changed',
  fixed: 'Fixed',
  removed: 'Removed',
};

function SectionDiagram({ id }: { id: ReleaseSection['id'] }) {
  if (id === 'quick-search') {
    return (
      <figure className="wn-figure" aria-hidden="true">
        <div className="wn-diagram-search">
          <div className="wn-ds-input">
            <Search size={14} />
            <span>Ask AI, search tabs, or jump to a site…</span>
            <kbd>Ctrl K</kbd>
          </div>
          <div className="wn-ds-bar">
            <span className="wn-ds-beam" />
          </div>
          <div className="wn-ds-chips">
            <span className="active">All</span>
            <span>Ask AI</span>
            <span>Websites</span>
            <span>Recent</span>
            <span>Tabs</span>
          </div>
          <div className="wn-ds-rows">
            <div className="wn-ds-row active">
              <span className="dot accent" />
              <span>Ask ChatGPT: “summarize this page”</span>
              <small>AI</small>
            </div>
            <div className="wn-ds-row">
              <span className="dot" />
              <span>github.com/TheDerpyMit/cuqui</span>
              <small>Website</small>
            </div>
            <div className="wn-ds-row">
              <span className="dot" />
              <span>recent search synced from address bar</span>
              <small>Recent</small>
            </div>
          </div>
        </div>
      </figure>
    );
  }

  if (id === 'tab-snap') {
    return (
      <figure className="wn-figure" aria-hidden="true">
        <div className="wn-diagram-split">
          <div className="wn-dsp-tabs">
            <span className="tab" />
            <span className="tab active" />
            <span className="tab" />
          </div>
          <div className="wn-dsp-body">
            <div className="wn-dsp-pane">
              <span className="line w70" />
              <span className="line w50" />
              <span className="line w85" />
            </div>
            <div className="wn-dsp-handle" />
            <div className="wn-dsp-pane snapped">
              <span className="wn-dsp-label">Split right</span>
            </div>
          </div>
        </div>
      </figure>
    );
  }

  return (
    <figure className="wn-figure" aria-hidden="true">
      <div className="wn-diagram-layers">
        <div className="wn-dl-row">
          <span>Desktop blur</span>
          <div className="wn-dl-track">
            <span className="wn-dl-fill" />
            <span className="wn-dl-thumb" />
          </div>
          <small>14px</small>
        </div>
        <div className="wn-dl-row">
          <span>Top bar density</span>
          <div className="wn-dl-seg">
            <span>Classic</span>
            <span className="active">Compact</span>
          </div>
        </div>
        <div className="wn-dl-row">
          <span>3D Keyboard Sound</span>
          <div className="wn-dl-zones">
            <span>L</span>
            <span />
            <span className="active" />
            <span />
            <span>R</span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export function WhatsNewPage({ onNavigate, geckoMode = false }: WhatsNewPageProps) {
  const reduced = useReducedMotion();
  const buildInfo = useMemo(() => {
    try {
      return window.cuquiGecko?.buildInfo?.();
    } catch {
      return undefined;
    }
  }, []);

  const [selectedId, setSelectedId] = useState(() => resolveReleaseForVersion(buildInfo?.cuqui).id);
  const [filter, setFilter] = useState<'all' | ChangeCategory>('all');

  const release = useMemo(
    () => WHATS_NEW_RELEASES.find(item => item.id === selectedId) ?? WHATS_NEW_RELEASES[0],
    [selectedId],
  );

  const grouped = useMemo(() => {
    const map: Record<ChangeCategory, typeof release.changes> = {
      added: [],
      changed: [],
      fixed: [],
      removed: [],
    };
    for (const item of release.changes) map[item.category].push(item);
    return map;
  }, [release]);

  const categoriesToShow = filter === 'all'
    ? CATEGORY_ORDER.filter(cat => grouped[cat].length > 0)
    : [filter];

  const versionLabel = buildInfo?.cuqui ? `Version ${buildInfo.cuqui}` : release.version;

  return (
    <div className="wn-page">
      <article className="wn-article">
        <motion.header
          className="wn-header"
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="wn-meta">
            <img src="./cuqui-icon.png" alt="" width={28} height={28} />
            <span>Cuqui Browser</span>
            <span className="wn-dot">·</span>
            <span>{versionLabel}</span>
            <span className="wn-dot">·</span>
            <span>{release.date}</span>
          </div>

          <h1>What’s new</h1>
          <p className="wn-subtitle">{release.title}</p>
          <p className="wn-lead">{release.lead}</p>

          {WHATS_NEW_RELEASES.length > 1 && (
            <div className="wn-releases" role="tablist" aria-label="Release versions">
              {WHATS_NEW_RELEASES.map(rel => (
                <button
                  key={rel.id}
                  type="button"
                  role="tab"
                  aria-selected={rel.id === release.id}
                  onClick={() => {
                    setSelectedId(rel.id);
                    setFilter('all');
                  }}
                >
                  {rel.version}
                </button>
              ))}
            </div>
          )}
        </motion.header>

        <div className="wn-stories">
          {release.sections.map((section, idx) => (
            <motion.section
              key={section.id}
              className="wn-story"
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.36,
                delay: reduced ? 0 : 0.06 + idx * 0.07,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              <span className="wn-story-eyebrow">{section.eyebrow}</span>
              <h2>{section.title}</h2>
              {section.paragraphs.map((text, pIdx) => (
                <p key={pIdx}>{text}</p>
              ))}
              <SectionDiagram id={section.id} />
            </motion.section>
          ))}
        </div>

        <section className="wn-changelog" aria-label="Full changelog">
          <div className="wn-changelog-top">
            <h2>Full changelog</h2>
            <div className="wn-tabs" role="tablist" aria-label="Filter changelog">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All
              </button>
              {CATEGORY_ORDER.map(cat => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={filter === cat}
                  onClick={() => setFilter(cat)}
                >
                  {CATEGORY_LABEL[cat]} ({grouped[cat].length})
                </button>
              ))}
            </div>
          </div>

          <div className="wn-groups">
            {categoriesToShow.map(cat => (
              <div key={cat} className="wn-group">
                <h3 className={`wn-group-title tone-${cat}`}>
                  <span className="wn-group-marker" aria-hidden="true" />
                  {CATEGORY_LABEL[cat]}
                </h3>
                <ul className="wn-list">
                  {grouped[cat].map(item => (
                    <li key={item.title}>
                      <strong>{item.title}</strong> — {item.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <footer className="wn-footer">
          <div className="wn-actions">
            {geckoMode && (
              <button
                type="button"
                className="wn-btn"
                onClick={() => window.cuquiGecko?.openQuickSearch?.()}
              >
                <Search size={15} aria-hidden="true" />
                Try Quick Search
              </button>
            )}
            <button
              type="button"
              className="wn-btn"
              onClick={() => onNavigate?.('cuqui://theme')}
            >
              <Settings size={15} aria-hidden="true" />
              Open Settings
            </button>
            <button
              type="button"
              className="wn-btn primary"
              onClick={() => onNavigate?.('cuqui://start')}
            >
              Continue browsing
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
          <small>Reopen this page anytime from Settings → General &amp; privacy.</small>
        </footer>
      </article>
    </div>
  );
}
