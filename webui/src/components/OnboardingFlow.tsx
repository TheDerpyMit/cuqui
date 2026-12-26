import { KeyboardSoundSettings } from './KeyboardSoundSettings';
import { SetupTour } from './SetupTour';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, TriangleAlert, Moon, Sun } from 'lucide-react';
import {
  ChromeLayout,
  getThemeMeta,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  ThemeId,
} from '../data/themes';

interface OnboardingFlowProps {
  themeId: ThemeId;
  effects?: import('../data/themes').SavedEffect[];
  shader: ShaderMood;
  layout: ChromeLayout;
  onSelectTheme: (id: ThemeId) => void;
  onSelectShader: (s: ShaderMood) => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onComplete: (openSync?: boolean) => void;
}

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export function OnboardingFlow({
  themeId,
  shader, effects = [],
  layout,
  onSelectTheme,
  onSelectShader,
  onSelectLayout,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState(1);
  const alpha = window.cuquiGecko?.buildInfo?.().alpha !== false;
  const [alphaAcknowledged, setAlphaAcknowledged] = useState(!alpha);
  const [sync, setSync] = useState(false);
  const [importError, setImportError] = useState(false);
  const [direction, setDirection] = useState(1);

  const pageSize = 4;
  const pageCount = Math.ceil(THEMES.length / pageSize);
  const pageOf = (id: ThemeId) => Math.max(0, Math.floor(THEMES.findIndex(theme => theme.id === id) / pageSize));
  const [page, setPage] = useState(() => pageOf(themeId));
  const turn = (delta: number) => setPage(current => (current + delta + pageCount) % pageCount);

  const isLight = getThemeMeta(themeId).mode === 'Light';

  const goTo = (next: number) => {
    if (next > 2 && !alphaAcknowledged) return;
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const finishSetup = () => {
    if (alphaAcknowledged && step > 2) onComplete(!alpha && sync);
  };

  const togglePolarity = () => {
    const next = isLight ? 'midnight-atlas' : 'morning-cuqui';
    setPage(pageOf(next));
    onSelectTheme(next);
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 10,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        padding: '0',
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.56, ease: APPLE_EASE }}
        className="cuqui-setup-window cuqui-theme-transition"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '100%',
          height: '100%',
          padding: '64px clamp(16px, 5vw, 64px) 30px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          overflow: 'auto',
        }}
      >
        {/* Optional controls unlock only after the alpha agreement. */}
        {step > 2 && alphaAcknowledged && <div
          style={{
            position: 'absolute',
            top: '20px',
            right: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            zIndex: 20,
          }}
        >
          <button
            type="button"
            onClick={togglePolarity}
            title={isLight ? 'Switch to Dark appearance' : 'Switch to Light appearance'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: 'var(--rounded-pill)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--setup-ink)',
              background: 'var(--setup-tile-bg)',
              border: '1px solid var(--setup-hairline)',
            }}
          >
            {isLight ? <Moon size={15} strokeWidth={1.6} /> : <Sun size={15} strokeWidth={1.6} />}
          </button>
          <button
            type="button"
            onClick={finishSetup}
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '12px',
              fontWeight: 400,
              lineHeight: 1.0,
              letterSpacing: '-0.12px',
              color: 'var(--setup-ink-muted)',
              padding: '8px 10px',
            }}
          >
            Skip
          </button>
        </div>}

        <div style={{ height: '16px' }} />

        <AnimatePresence initial={false} mode="wait" custom={direction}>
          {step === 1 && (
            <motion.div
              key="zen-step-1"
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.34, ease: APPLE_EASE }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '48px',
                width: '100%',
              }}
            >
              <img className="setup-mascot" src="./cuqui-icon.png" alt="" />
              <h1
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '56px',
                  fontWeight: 400,
                  lineHeight: 1.07,
                  letterSpacing: '-0.28px',
                  textAlign: 'center',
                  color: 'var(--setup-ink)',
                }}
              >
                Welcome to
                <br />
                <em style={{ color: '#ee883c', marginInlineEnd: '0.12em' }}>Cuqui</em> browser
              </h1>

              <button
                type="button"
                aria-label="Continue setup"
                onClick={() => goTo(2)}
                style={{
                  width: '84px',
                  height: '38px',
                  borderRadius: 'var(--rounded-sm)',
                  background: 'var(--setup-cta-bg)',
                  color: 'var(--setup-cta-ink)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ArrowRight size={16} strokeWidth={1.6} />
              </button>
            </motion.div>
          )}

          {step === 2 && !alpha && (
            <motion.section key="setup-import" className="setup-agreement" aria-labelledby="setup-import-title"
              initial={{ opacity: 0, x: direction * 20 }} animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -direction * 20 }} transition={{ duration: 0.34, ease: APPLE_EASE }}>
              <h2 id="setup-import-title">Bring your data to Cuqui</h2>
              <p className="setup-agreement-intro">Choose a browser or an exported file, or continue without importing.</p>
              <div className="setup-agreement-card">
                <p>Import bookmarks, history and saved passwords where available. Cookies stay in your old browser, so you’ll need to sign in to sites again.</p>
                <button type="button" className="setup-agreement-continue" style={{ minHeight: 40, borderRadius: 10 }} onClick={async () => {
                  setImportError(false);
                  try { await window.cuquiGecko!.openMigration(); }
                  catch { setImportError(true); }
                }}>Choose what to import</button>
                {importError && <p role="alert">Couldn’t open the importer. Try Import Browser Data in Settings after setup.</p>}
                <label className="setup-acknowledgment">
                  <input type="checkbox" checked={sync} onChange={e => setSync(e.target.checked)} />
                  <span>Open Firefox Sync after setup to bring data from my Mozilla account.</span>
                </label>
              </div>
              <div className="setup-agreement-actions">
                <button type="button" className="setup-agreement-back" aria-label="Back" onClick={() => goTo(1)}>
                  <ArrowLeft size={15} />
                </button>
                <button type="button" className="setup-agreement-continue" onClick={() => goTo(3)}>
                  Continue <ArrowRight size={15} />
                </button>
              </div>
            </motion.section>
          )}

          {step === 2 && alpha && (
            <motion.section
              key="setup-alpha-agreement"
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.34, ease: APPLE_EASE }}
              className="setup-agreement"
              aria-labelledby="setup-agreement-title"
            >
              <div className="setup-agreement-icon">
                <TriangleAlert size={26} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h2 id="setup-agreement-title">Before you begin</h2>
              <p className="setup-agreement-intro">
                Cuqui is currently in alpha development.
              </p>
              <div className="setup-agreement-card">
                <p>This is an early development build. Bugs, crashes, and unfinished features are expected.
                  Please keep your regular browser for daily use and avoid relying on Cuqui for important work.</p>
                <label className="setup-acknowledgment">
                  <input
                    type="checkbox"
                    checked={alphaAcknowledged}
                    onChange={event => setAlphaAcknowledged(event.target.checked)}
                  />
                  <span>I acknowledge that this build is not intended to be my primary browser and is provided solely for testing and feedback.</span>
                </label>
              </div>
              <div className="setup-agreement-actions">
                <button type="button" className="setup-agreement-back" aria-label="Back" onClick={() => goTo(1)}>
                  <ArrowLeft size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  className="setup-agreement-continue"
                  disabled={!alphaAcknowledged}
                  onClick={() => goTo(3)}
                >
                  Continue <ArrowRight size={15} strokeWidth={1.6} />
                </button>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.div
              key="setup-theme"
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.34, ease: APPLE_EASE }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
                maxWidth: '680px',
                gap: '24px',
              }}
            >
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '40px',
                    fontWeight: 400,
                    lineHeight: 1.1,
                    letterSpacing: '0px',
                    color: 'var(--setup-ink)',
                  }}
                >
                  Choose your atmosphere
                </h2>
              </div>

              <div className="setup-picker" role="group" aria-label={THEMES[page * pageSize]?.signature ? "Signature Themes" : "Cuqui themes"}>
                <button type="button" className="setup-turn" aria-label="Previous themes" onClick={() => turn(-1)}>
                  <ChevronLeft size={19} />
                </button>
                <div className="setup-cards" key={page} aria-live="polite">
                  {THEMES.slice(page * pageSize, (page + 1) * pageSize).map(t =>
                    <button type="button" key={t.id} aria-pressed={themeId === t.id}
                      onClick={() => onSelectTheme(t.id)}>
                      <span className="setup-swatch" style={{
                        background: t.signature ? t.previewBg : `radial-gradient(ellipse at 90% 110%, ${t.meshColors[3]}, transparent 58%),
                          linear-gradient(125deg, ${t.meshColors.slice(0, 3).join(', ')})`,
                      }} />
                      <strong>{t.name}</strong>
                      <small>{t.signature ? "Signature · " : ""}{t.mode}</small>
                    </button>)}
                </div>
                <button type="button" className="setup-turn" aria-label="Next themes" onClick={() => turn(1)}>
                  <ChevronRight size={19} />
                </button>
              </div>
              <div className="setup-effects" role="group" aria-label="Animated backdrop">
                {[...SHADER_MOODS.filter(m => !m.id.startsWith("signature-") || m.id === shader || m.id === "signature-" + themeId), ...effects].map(m =>
                  <button type="button" key={m.id} aria-pressed={shader === m.id}
                    onClick={() => onSelectShader(m.id)}>{m.id.startsWith('effect-') || m.id.startsWith('signature-') ? m.label : m.label.split(' ').at(-1)}</button>)}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => goTo(2)}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-tile-bg)',
                    border: '1px solid var(--setup-hairline)',
                    color: 'var(--setup-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ArrowLeft size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  aria-label="Next step"
                  onClick={() => goTo(4)}
                  style={{
                    width: '84px',
                    height: '38px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-cta-bg)',
                    color: 'var(--setup-cta-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ArrowRight size={16} strokeWidth={1.6} />
                </button>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="setup-layout"
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.34, ease: APPLE_EASE }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
                maxWidth: '720px',
                gap: '24px',
              }}
            >
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '40px',
                    fontWeight: 400,
                    lineHeight: 1.1,
                    letterSpacing: '0px',
                    color: 'var(--setup-ink)',
                  }}
                >
                  How your tabs live
                </h2>
                <p
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: '17px',
                    fontWeight: 400,
                    lineHeight: 1.47,
                    letterSpacing: '-0.374px',
                    color: 'var(--setup-ink-muted)',
                  }}
                >
                  Top bar by default, or switch to a sidebar or collapsed rail anytime.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '14px', width: '100%' }}>
                <button
                  type="button"
                  onClick={() => onSelectLayout('compact-top-bar')}
                  style={{
                    flex: 1,
                    padding: '18px',
                    borderRadius: 'var(--rounded-lg)',
                    background:
                      layout === 'compact-top-bar' ? 'var(--setup-tile-active)' : 'var(--setup-tile-bg)',
                    border:
                      layout === 'compact-top-bar'
                        ? '2px solid var(--setup-ink)'
                        : '1px solid var(--setup-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      height: '100px',
                      padding: '8px',
                      borderRadius: 'var(--rounded-sm)',
                      border: '1px solid var(--setup-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    <div
                      style={{
                        height: '20px',
                        borderRadius: 'var(--rounded-sm)',
                        background: 'var(--setup-tile-active)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                    <div
                      style={{
                        flex: 1,
                        borderRadius: 'var(--rounded-sm)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        lineHeight: 1.29,
                        letterSpacing: '-0.224px',
                        color: 'var(--setup-ink)',
                      }}
                    >
                      Top Bar
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 400,
                        lineHeight: 1.3,
                        letterSpacing: '-0.12px',
                        color: 'var(--setup-ink-muted)',
                      }}
                    >
                      Unified header, full-width canvas
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectLayout('vertical-sidebar')}
                  style={{
                    flex: 1,
                    padding: '18px',
                    borderRadius: 'var(--rounded-lg)',
                    background:
                      layout === 'vertical-sidebar' ? 'var(--setup-tile-active)' : 'var(--setup-tile-bg)',
                    border:
                      layout === 'vertical-sidebar'
                        ? '2px solid var(--setup-ink)'
                        : '1px solid var(--setup-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      height: '100px',
                      padding: '8px',
                      borderRadius: 'var(--rounded-sm)',
                      border: '1px solid var(--setup-hairline)',
                      display: 'flex',
                      gap: '7px',
                    }}
                  >
                    <div
                      style={{
                        width: '54px',
                        borderRadius: 'var(--rounded-sm)',
                        background: 'var(--setup-tile-active)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                    <div
                      style={{
                        flex: 1,
                        borderRadius: 'var(--rounded-sm)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        lineHeight: 1.29,
                        letterSpacing: '-0.224px',
                        color: 'var(--setup-ink)',
                      }}
                    >
                      Sidebar
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 400,
                        lineHeight: 1.3,
                        letterSpacing: '-0.12px',
                        color: 'var(--setup-ink-muted)',
                      }}
                    >
                      Spaces and tabs on the left
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectLayout('collapsed-sidebar')}
                  style={{
                    flex: 1,
                    padding: '18px',
                    borderRadius: 'var(--rounded-lg)',
                    background:
                      layout === 'collapsed-sidebar' ? 'var(--setup-tile-active)' : 'var(--setup-tile-bg)',
                    border:
                      layout === 'collapsed-sidebar'
                        ? '2px solid var(--setup-ink)'
                        : '1px solid var(--setup-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      height: '100px',
                      padding: '8px',
                      borderRadius: 'var(--rounded-sm)',
                      border: '1px solid var(--setup-hairline)',
                      display: 'flex',
                      gap: '7px',
                    }}
                  >
                    <div
                      style={{
                        width: '20px',
                        borderRadius: 'var(--rounded-sm)',
                        background: 'var(--setup-tile-active)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                    <div
                      style={{
                        flex: 1,
                        borderRadius: 'var(--rounded-sm)',
                        border: '1px solid var(--setup-hairline)',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        lineHeight: 1.29,
                        letterSpacing: '-0.224px',
                        color: 'var(--setup-ink)',
                      }}
                    >
                      Collapsed
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 400,
                        lineHeight: 1.3,
                        letterSpacing: '-0.12px',
                        color: 'var(--setup-ink-muted)',
                      }}
                    >
                      Compact icon rail, like Zen
                    </div>
                  </div>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => goTo(3)}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-tile-bg)',
                    border: '1px solid var(--setup-hairline)',
                    color: 'var(--setup-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ArrowLeft size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={() => goTo(5)}
                  style={{
                    height: '38px',
                    padding: '0 22px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-cta-bg)',
                    color: 'var(--setup-cta-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '14px',
                    fontWeight: 400,
                    letterSpacing: '-0.224px',
                  }}
                >
                  Continue <ArrowRight size={15} strokeWidth={1.6} />
                </button>
              </div>
            </motion.div>
          )}
          {step >= 5 && step <= 8 && <SetupTour key={step} lesson={step - 5} onBack={() => goTo(step - 1)} onNext={() => goTo(step + 1)} />}
          {step === 9 && (
            <motion.div
              key="setup-finish"
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.34, ease: APPLE_EASE }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
                maxWidth: '620px',
                gap: '32px',
              }}
            >
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '40px',
                    fontWeight: 400,
                    lineHeight: 1.1,
                    color: 'var(--setup-ink)',
                  }}
                >
                  You're ready to {alpha ? 'test' : 'use'} Cuqui
                </h2>
                <p
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: '17px',
                    fontWeight: 400,
                    lineHeight: 1.47,
                    letterSpacing: '-0.374px',
                    color: 'var(--setup-ink-muted)',
                  }}
                >
                  {alpha ? 'Try the features and share feedback about anything that needs improvement.'
                    : sync ? 'Sign in to Firefox Sync next to choose what to sync.' : 'You can change these preferences anytime in Cuqui Settings.'}
                </p>
              </div>

              {window.cuquiGecko && (
                <section className="setup-sound-options" aria-label="Sound preferences">
                  <KeyboardSoundSettings compact />
                </section>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => goTo(8)}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-tile-bg)',
                    border: '1px solid var(--setup-hairline)',
                    color: 'var(--setup-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ArrowLeft size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={finishSetup}
                  style={{
                    height: '38px',
                    padding: '0 22px',
                    borderRadius: 'var(--rounded-sm)',
                    background: 'var(--setup-cta-bg)',
                    color: 'var(--setup-cta-ink)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '14px',
                    fontWeight: 400,
                  }}
                >
                  {alpha ? 'Test Cuqui' : 'Use Cuqui'} <ArrowRight size={15} strokeWidth={1.6} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quiet progress dots */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Step ${idx}`}
              aria-current={step === idx ? 'step' : undefined}
              disabled={idx > 2 && !alphaAcknowledged}
              onClick={() => goTo(idx)}
              style={{
                width: '5px',
                height: '5px',
                borderRadius: 'var(--rounded-pill)',
                backgroundColor: 'var(--setup-ink)',
                opacity: step === idx ? 0.9 : 0.22,
              }}
            />
          ))}
        </div>
      </motion.div>
    </div>
  );
}
