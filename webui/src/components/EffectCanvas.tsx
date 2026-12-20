import { useEffect, useRef } from 'react';

export type Palette = [string, string, string, string];

const vertex = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// User input is compiled only as fragment GLSL. No scripting, external
// textures, preprocessor directives or unbounded loops.
function fragment(source: string) {
  const clean = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
  if (!clean.trim() || source.length > 8192) throw Error('Enter up to 8,192 characters of GLSL.');
  if (/[#\\]|\b(for|while|do|discard|uniform|layout|main)\b/.test(clean))
    throw Error('Use a loop-free effect function without directives or extra uniforms.');
  return `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform float clockTime;
uniform vec3 base, mid, light, accent;
out vec4 pixel;
#line 1
${source}
void main() {
  pixel = vec4(effect(gl_FragCoord.xy / resolution, clockTime), 1.0);
}`;
}

export function EffectCanvas({
  source,
  colors,
  paused = false,
  onResult,
}: {
  source: string;
  colors: Palette;
  paused?: boolean;
  onResult?: (error: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = colors.join(',');
  useEffect(() => {
    const canvas = ref.current!;
    // Keep the theme visible if WebGL is unavailable or compilation fails.
    canvas.style.visibility = 'hidden';
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      preserveDrawingBuffer: !!onResult,
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
    });
    if (!gl) {
      onResult?.('WebGL 2 is unavailable. Enable hardware acceleration to preview effects.');
      return;
    }
    const program = gl.createProgram();
    if (!program) {
      onResult?.('Could not start the shader.');
      return;
    }
    let frame = 0;
    let observer: ResizeObserver | undefined;
    function compile(type: number, code: string) {
      const shader = gl!.createShader(type);
      if (!shader) throw Error('Shader creation failed.');
      gl!.shaderSource(shader, code);
      gl!.compileShader(shader);
      const ok = gl!.getShaderParameter(shader, gl!.COMPILE_STATUS);
      if (ok) gl!.attachShader(program!, shader);
      const error = ok ? '' : gl!.getShaderInfoLog(shader);
      gl!.deleteShader(shader);
      if (!ok) throw Error(error || 'Compilation failed.');
    }
    try {
      compile(gl.VERTEX_SHADER, vertex);
      compile(gl.FRAGMENT_SHADER, fragment(source));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program) || 'Link failed.');
      gl.useProgram(program);
      const pos = gl.getUniformLocation(program, 'resolution'),
        time = gl.getUniformLocation(program, 'clockTime');
      key.split(',').forEach((hex, i) => {
        const n = parseInt(hex.slice(1), 16);
        gl.uniform3f(
          gl.getUniformLocation(program, ['base', 'mid', 'light', 'accent'][i]),
          ((n >> 16) & 255) / 255,
          ((n >> 8) & 255) / 255,
          (n & 255) / 255,
        );
      });
      const start = performance.now();
      let last = -100;
      const draw = (now: number) => {
        if (now - last < 32) return;
        last = now;
        gl.uniform1f(time, paused ? 0 : (now - start) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const resize = () => {
        const w = Math.max(1, canvas.clientWidth),
          h = Math.max(1, canvas.clientHeight);
        const scale = Math.min(1, Math.sqrt(800000 / (w * h)));
        const width = Math.max(1, Math.round(w * scale));
        const height = Math.max(1, Math.round(h * scale));
        if (canvas.width === width && canvas.height === height && last !== -100) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(pos, canvas.width, canvas.height);
        last = -100;
        draw(performance.now());
      };
      observer = new ResizeObserver(resize);
      observer.observe(canvas);
      resize();
      canvas.style.visibility = 'visible';
      const tick = (now: number) => {
        draw(now);
        frame = requestAnimationFrame(tick);
      };
      if (!paused) frame = requestAnimationFrame(tick);
      onResult?.('');
    } catch (e) {
      onResult?.(e instanceof Error ? e.message : 'Invalid shader.');
    }
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      gl.useProgram(null);
      gl.deleteProgram(program);
    };
  }, [source, key, paused, onResult]);
  return <canvas ref={ref} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%' }} />;
}
