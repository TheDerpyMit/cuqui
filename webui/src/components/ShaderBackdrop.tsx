import React, { Component, useEffect, useState } from 'react';

import { EffectCanvas } from './EffectCanvas';
import { signatureForShader, signatureSource } from '../data/signatureThemes';
import { getThemeMeta } from '../data/themes';
import type { ShaderMood, ThemeId } from '../data/themes';

const AnimatedBackdrop = React.lazy(() => import('./AnimatedBackdrop'));

export interface ShaderBackdropProps {
  themeId: ThemeId;
  mood: ShaderMood;
  paused: boolean;
  source?: string;
  colors?: [string, string, string, string];
}

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function ShaderBackdrop({ themeId, mood, paused, colors, source }: ShaderBackdropProps) {
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [documentHidden, setDocumentHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener('change', handler);

    const onVisibility = () => setDocumentHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mq.removeEventListener('change', handler);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const frozen = paused || reducedMotion || documentHidden;
  const signature = signatureForShader(mood);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
      <div
        className="cuqui-ambient-fallback cuqui-theme-transition"
        style={{
          position: 'fixed',
          inset: 0,
          background: signature
            ? `radial-gradient(ellipse at 50% 50%, ${signature.frame} 0%, ${signature.frame}A6 22%, transparent 66%), ${signature.preview}`
            : colors && `linear-gradient(145deg, ${colors.join(', ')})`,
        }}
      />
      <WebGLErrorBoundary key={source ? 'custom' : mood} fallback={null}>
        {documentHidden ? null : source ? (
          <div style={{ position: 'absolute', inset: 0 }}>
            <EffectCanvas
              source={source}
              colors={colors ?? getThemeMeta(themeId).meshColors}
              paused={frozen}
            />
          </div>
        ) : signature ? (
          !frozen && <div style={{ position: 'absolute', inset: 0 }}>
            <EffectCanvas source={signatureSource(signature)} colors={signature.colors.slice(0, 4) as [string, string, string, string]} />
          </div>
        ) : (
          !frozen && (
            <React.Suspense fallback={null}>
              <AnimatedBackdrop themeId={themeId} mood={mood} colors={colors} />
            </React.Suspense>
          )
        )}
      </WebGLErrorBoundary>
      <div className="cuqui-micro-grain" />
    </div>
  );
}
