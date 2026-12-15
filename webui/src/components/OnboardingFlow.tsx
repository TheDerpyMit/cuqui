import { KeyboardSoundSettings } from './KeyboardSoundSettings';
import { SetupTour } from './SetupTour';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Moon, Sun } from 'lucide-react';
import {
  ChromeLayout,
  getThemeMeta,
  GLASS_DENSITIES,
  GlassDensity,
  SHADER_MOODS,
  ShaderMood,
  THEMES,
  ThemeId,
} from '../data/themes';

interface OnboardingFlowProps {
  themeId: ThemeId;
  glass: GlassDensity;
  shader: ShaderMood;
  layout: ChromeLayout;
  onSelectTheme: (id: ThemeId) => void;
  onSelectGlass: (g: GlassDensity) => void;
  onSelectShader: (s: ShaderMood) => void;
  onSelectLayout: (l: ChromeLayout) => void;
  onComplete: () => void;
  isDefaultBrowser?: boolean;
  onSetDefaultBrowser?: () => void;
}

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export function OnboardingFlow({
  themeId,
  glass,
  shader,
  layout,
  onSelectTheme,
  onSelectGlass,
  onSelectShader,
  onSelectLayout,
  onComplete,
  isDefaultBrowser = false,
  onSetDefaultBrowser,
}: OnboardingFlowProps) {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);

  const isLight = getThemeMeta(themeId).mode === 'Light';

  const goTo = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const togglePolarity = () => {
    onSelectTheme(isLight ? 'midnight-atlas' : 'morning-cuqui');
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
        {/* Quiet top-right Light/Dark & Skip controls */}
        <div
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
            onClick={onComplete}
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
        </div>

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
                <em style={{ color: '#ee883c' }}>Cuqui</em> browser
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

          {step === 2 && (
            <motion.div
              key="zen-step-2"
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
                  Light or dark, crafted in quiet frosted glass.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                {THEMES.map((t) => {
                  const active = themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTheme(t.id)}
                      style={{
                        flex: 1,
                        padding: '20px 16px',
                        borderRadius: 'var(--rounded-lg)',
                        background: active ? 'var(--setup-tile-active)' : 'var(--setup-tile-bg)',
                        border: active
                          ? '2px solid var(--setup-ink)'
                          : '1px solid var(--setup-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '12px',
                        textAlign: 'center',
                      }}
                    >
                      <span
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: 'var(--rounded-pill)',
                          background: `linear-gradient(145deg, ${t.swatches[0]} 0%, ${t.swatches[1]} 52%, ${t.swatches[2]} 100%)`,
                          border: '1px solid var(--setup-hairline)',
                        }}
                      />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-sans)',
                            fontSize: '14px',
                            fontWeight: 600,
                            lineHeight: 1.29,
                            letterSpacing: '-0.224px',
                            color: 'var(--setup-ink)',
                          }}
                        >
                          {t.name}
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-sans)',
                            fontSize: '12px',
                            fontWeight: 400,
                            lineHeight: 1.0,
                            letterSpacing: '-0.12px',
                            color: 'var(--setup-ink-muted)',
                          }}
                        >
                          {t.mode}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  width: '100%',
                  paddingTop: '16px',
                  borderTop: '1px solid var(--setup-hairline)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 400,
                      letterSpacing: '-0.12px',
                      color: 'var(--setup-ink-muted)',
                    }}
                  >
                    Glass
                  </span>
                  {GLASS_DENSITIES.map((d) => {
                    const active = glass === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onSelectGlass(d.id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 'var(--rounded-pill)',
                          fontSize: '14px',
                          fontWeight: active ? 600 : 400,
                          lineHeight: 1.29,
                          letterSpacing: '-0.224px',
                          color: active ? 'var(--setup-ink)' : 'var(--setup-ink-muted)',
                          background: active ? 'var(--setup-tile-active)' : 'transparent',
                          border: active ? '1px solid var(--setup-hairline)' : '1px solid transparent',
                        }}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 400,
                      letterSpacing: '-0.12px',
                      color: 'var(--setup-ink-muted)',
                    }}
                  >
                    Backdrop
                  </span>
                  {SHADER_MOODS.map((m) => {
                    const active = shader === m.id;
                    const shortLabel = m.label.split(' ')[1];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectShader(m.id)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 'var(--rounded-pill)',
                          fontSize: '14px',
                          fontWeight: active ? 600 : 400,
                          lineHeight: 1.29,
                          letterSpacing: '-0.224px',
                          color: active ? 'var(--setup-ink)' : 'var(--setup-ink-muted)',
                          background: active ? 'var(--setup-tile-active)' : 'transparent',
                          border: active ? '1px solid var(--setup-hairline)' : '1px solid transparent',
                        }}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => goTo(1)}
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
                  onClick={() => goTo(3)}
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

          {step === 3 && (
            <motion.div
              key="zen-step-3"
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
                  onClick={() => goTo(4)}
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
          {step >= 4 && step <= 8 && <SetupTour key={step} lesson={step - 4} goTo={goTo} />}
          {step === 9 && (
            <motion.div
              key="zen-step-4"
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
                  Make Cuqui your default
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
                  Links from other apps open in Cuqui, with your Spaces and glass theme.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSetDefaultBrowser?.()}
                style={{
                  height: '46px',
                  padding: '0 28px',
                  borderRadius: 'var(--rounded-pill)',
                  background: isDefaultBrowser ? 'var(--setup-tile-active)' : 'var(--setup-cta-bg)',
                  color: isDefaultBrowser ? 'var(--setup-ink)' : 'var(--setup-cta-ink)',
                  border: isDefaultBrowser ? '1px solid var(--setup-hairline)' : '1px solid transparent',
                  fontSize: '15px',
                  fontWeight: 500,
                }}
              >
                {isDefaultBrowser ? 'Cuqui is your default browser' : 'Set Cuqui as default browser'}
              </button>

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
                  onClick={onComplete}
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
                  Enter <ArrowRight size={15} strokeWidth={1.6} />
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
