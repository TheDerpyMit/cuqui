import { AnimatePresence, motion } from 'motion/react';

export type TourTarget = 'layout' | 'theme' | 'shader' | 'address';

interface TourStep {
  target: TourTarget;
  title: string;
  body: string;
  position: { left?: number; right?: number; top?: number; bottom?: number };
}

const TOUR_STEPS: TourStep[] = [
  {
    target: 'layout',
    title: 'Switch Chrome Anytime',
    body: 'Jump between Vertical Glass Sidebar and Compact Top Bar without losing a single tab.',
    position: { left: 268, top: 20 },
  },
  {
    target: 'theme',
    title: 'Icon-Crafted Palettes',
    body: 'Swap between Midnight Atlas, Hearth Espresso, Morning Cuqui, and Meadow & Collar.',
    position: { left: 268, bottom: 20 },
  },
  {
    target: 'shader',
    title: 'Living Shader Backdrop',
    body: 'Switch between Calm Mesh, Tactile Grain, and Fluid Warp or pause motion anytime.',
    position: { left: 268, bottom: 72 },
  },
  {
    target: 'address',
    title: '⌘K Glass Spotlight',
    body: 'Jump tabs, search the web, or change themes straight from your address bar.',
    position: { left: 268, top: 68 },
  },
];

interface TourPopupsProps {
  stepIndex: number | null;
  onNext: () => void;
  onClose: () => void;
  onTryToggleLayout: () => void;
}

export function TourPopups({ stepIndex, onNext, onClose, onTryToggleLayout }: TourPopupsProps) {
  if (stepIndex === null || stepIndex < 0 || stepIndex >= TOUR_STEPS.length) {
    return null;
  }

  const current = TOUR_STEPS[stepIndex];
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={current.target}
        initial={{ opacity: 0, scale: 0.94, x: 10 }}
        animate={{ opacity: 1, scale: 1, x: 0 }}
        exit={{ opacity: 0, scale: 0.96, x: -6 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26, mass: 0.85 }}
        className="cuqui-elevated"
        style={{
          position: 'absolute',
          ...current.position,
          width: '284px',
          padding: '14px 16px',
          borderRadius: 'var(--radius-popover)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          zIndex: 30,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '14px', fontWeight: 600 }}>{current.title}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--accent-primary)' }}>
            {stepIndex + 1} / {TOUR_STEPS.length}
          </span>
        </div>
        <p style={{ fontSize: '12px', lineHeight: '18px', color: 'var(--ink-secondary)' }}>
          {current.body}
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '2px' }}>
          {current.target === 'layout' ? (
            <button
              type="button"
              onClick={onTryToggleLayout}
              style={{
                padding: '5px 11px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--accent-primary)',
              }}
            >
              Try toggling
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              style={{ fontSize: '11px', color: 'var(--ink-muted)' }}
            >
              Dismiss
            </button>
          )}
          <button
            type="button"
            onClick={isLast ? onClose : onNext}
            style={{
              padding: '5px 13px',
              borderRadius: 'var(--radius-pill)',
              background: isLast ? 'var(--accent-primary)' : 'var(--glass-inset)',
              color: isLast ? 'var(--ink-on-accent)' : 'var(--ink-primary)',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            {isLast ? 'Done' : 'Next →'}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export function getActiveTourTarget(stepIndex: number | null): TourTarget | null {
  if (stepIndex === null || stepIndex < 0 || stepIndex >= TOUR_STEPS.length) {
    return null;
  }
  return TOUR_STEPS[stepIndex].target;
}
