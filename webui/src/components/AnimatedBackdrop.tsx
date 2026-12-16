import { GrainGradient, MeshGradient, Warp, ShaderMount, getShaderColorFromString } from '@paper-design/shaders-react';
import { getThemeMeta } from '../data/themes';
import type { ShaderBackdropProps } from './ShaderBackdrop';

export default function AnimatedBackdrop({ themeId, mood, colors }: Omit<ShaderBackdropProps, 'paused'>) {
  const meta = getThemeMeta(themeId);
  if (mood === 'aurora-drift' || mood === 'liquid-silk') {
    const [base, mid, light, accent] = (colors ?? meta.meshColors).map(c => getShaderColorFromString(c));
    return <ShaderMount fragmentShader={atmosphere} maxPixelCount={900_000}
      width="100%" height="100%" aria-hidden="true" speed={0.32}
      uniforms={{ base, mid, light, accent, silk: mood === 'liquid-silk' ? 1 : 0 }} />;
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

// Use screen coordinates so folds and ribbons keep their proportions as the window resizes.
const atmosphere = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time, silk;
uniform vec4 base, mid, light, accent;
out vec4 fragColor;

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 p = (uv - .5) * vec2(clamp(u_resolution.x / u_resolution.y, .7, 2.4), 1.);
  float t = u_time;
  vec3 col = mix(base.rgb, mid.rgb, .5 + .35 * sin(p.x * 2. + p.y + t * .3));
  if (silk > .5) {
    // Domain-warped folds with a broad satin reflection and a narrow glint.
    vec2 q = p;
    q.y += .21 * sin(2.8*p.x + .8*t) + .09 * cos(4.*p.y - t);
    q.x += .24 * sin(3.2*q.y + .55*t);
    float phase = 9.*q.y - 4.*q.x + 1.4*sin(3.7*q.x + 1.8*q.y - .6*t);
    float fold = .5 + .5*cos(phase);
    float sheen = .5 + .5*cos(phase - .75);
    col = mix(col, light.rgb, .8*fold*fold);
    col = mix(col, accent.rgb, .48*pow(sheen, 8.) + .18*pow(sheen, 48.));
  } else {
    // Layer soft, asymmetrically lit curtains at independent depths.
    for (int i=0; i<3; i++) {
      float n = float(i);
      float x = p.x + .12*sin(t*.6+n) + .14*p.y;
      float ridge = -.23 + .2*n + .16*sin(3.4*x + t*.65 + n*2.)
                    + .07*cos(6.5*x - t*.5 + n);
      float d = p.y - ridge;
      float ray = .76 + .15*sin(48.*x + 3.*sin(12.*x+t) + n)
                       + .09*sin(83.*x - t);
      float veil = exp(-abs(d)*(d > 0. ? 5. : 24.));
      float edge = exp(-70.*abs(d));
      col = mix(col, light.rgb, .7*veil*ray);
      col = mix(col, accent.rgb, (.28*veil + .22*edge)*(.65+.35*sin(x*4.+t+n)));
    }
  }
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) - .5;
  fragColor = vec4(col + grain/255., 1.);
}`;
