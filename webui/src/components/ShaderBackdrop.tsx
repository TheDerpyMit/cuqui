import React, { Component, useEffect, useState } from 'react';
import { GrainGradient, MeshGradient, Warp } from '@paper-design/shaders-react';
import { getThemeMeta, ShaderMood, ThemeId } from '../data/themes';

interface ShaderBackdropProps {
  themeId: ThemeId;
  mood: ShaderMood;
  paused: boolean;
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

export function ShaderBackdrop({ themeId, mood, paused, colors }: ShaderBackdropProps) {
  const [reducedMotion, setReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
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

  const meta = getThemeMeta(themeId);
  const frozen = paused || reducedMotion || documentHidden;
  const shaderKey = `${themeId}-${mood}`;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 0 }}>
      <div
        className="cuqui-ambient-fallback cuqui-theme-transition"
        style={{
          position: 'fixed', inset: 0,
          background: colors && `linear-gradient(145deg, ${colors.join(', ')})`,
        }}
      />
      <WebGLErrorBoundary fallback={null}>
        {!frozen && mood === 'calm-mesh' && (
          <MeshGradient
            maxPixelCount={1_000_000}
            key={shaderKey}
            style={{ position: 'relative', width: '100%', height: '100%' }}
            colors={colors ?? meta.meshColors}
            distortion={0.75}
            swirl={0.25}
            speed={0.22}
          />
        )}
        {!frozen && mood === 'tactile-grain' && (
          <GrainGradient
            maxPixelCount={1_000_000}
            key={shaderKey}
            style={{ position: 'relative', width: '100%', height: '100%' }}
            colorBack={colors?.[0] ?? meta.grainBack}
            colors={colors?.slice(1) ?? meta.grainColors}
            softness={0.62}
            intensity={0.45}
            noise={0.35}
            shape="corners"
            speed={0.28}
          />
        )}
        {!frozen && mood === 'fluid-warp' && (
          <Warp
            maxPixelCount={1_000_000}
            key={shaderKey}
            style={{ position: 'relative', width: '100%', height: '100%' }}
            colors={colors ?? meta.warpColors}
            proportion={0.45}
            softness={0.85}
            distortion={0.32}
            swirl={0.55}
            scale={1.15}
            speed={0.24}
          />
        )}
      </WebGLErrorBoundary>
      <div className="cuqui-micro-grain" />
    </div>
  );
}
