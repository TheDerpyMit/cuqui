import type { CSSProperties } from 'react';
import { GrainGradient, MeshGradient, Warp } from '@paper-design/shaders-react';
import { getThemeMeta } from '../data/themes';
import type { ShaderBackdropProps } from './ShaderBackdrop';

export default function AnimatedBackdrop({ themeId, mood, colors }: Omit<ShaderBackdropProps, 'paused'>) {
  const meta = getThemeMeta(themeId);
  if (mood === 'aurora-drift' || mood === 'ripple-rings') {
    const [base, middle, glow, accent] = colors ?? meta.meshColors;
    const palette = {
      '--motion-base': base,
      '--motion-middle': middle,
      '--motion-glow': glow,
      '--motion-accent': accent,
    } as CSSProperties;
    return <div className={`ambient-motion ${mood}`} style={palette} aria-hidden="true" />;
  }

  return <>
    {mood === 'calm-mesh' && (
      <MeshGradient
        maxPixelCount={1_000_000}
        style={{ position: 'relative', width: '100%', height: '100%' }}
        colors={colors ?? meta.meshColors}
        distortion={0.75}
        swirl={0.25}
        speed={0.22}
      />
    )}
    {mood === 'tactile-grain' && (
      <GrainGradient
        maxPixelCount={1_000_000}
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
    {mood === 'fluid-warp' && (
      <Warp
        maxPixelCount={1_000_000}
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
  </>;
}
