/* Shared single-WebGL2-context optical glass renderer adapted from
 * bilalgursen/liquid-glass (MIT License).
 * Renders all liquid glass switches and sliders through one WebGL2 context
 * and pauses animation completely at rest (0% idle GPU usage). */

import { stepSmooth, type LensState, type SmoothState } from './physics';
import { glassTokens, hexToRgb, type GlassThemeName, type GlassTokens } from './tokens';

export type Box = [number, number, number, number];
type Painter<T> = (ctx: CanvasRenderingContext2D, values: T) => Box;
export type GlassPaint = <T extends object>(painter: Painter<T>, values: T) => void;

export type GlassViewSpec = {
  width: number;
  height: number;
  unit: number;
  step?: (dt: number, reducedMotion: boolean) => boolean;
  draw: (
    bg: CanvasRenderingContext2D,
    fg: CanvasRenderingContext2D,
    tokens: GlassTokens,
    theme: GlassThemeName,
    paint: GlassPaint,
  ) => LensState;
  cursorLight?: boolean;
};

export type GlassViewHandle = {
  invalidate: () => void;
  dispose: () => void;
};

const LIGHT = {
  on: true,
  press: 0.72,
  riseOmega: 26,
  fadeOmega: 20,
  strength: 0.18,
  strengthDark: 0.13,
  size: 0.72,
  sizeMin: 36,
  sizeMax: 130,
};

const GONE_AFTER = 1000;
const SHADER_DPR_REF = 2.27;

type Vec2 = [number, number];
type Vec3 = [number, number, number];
type Vec4 = [number, number, number, number];

type View = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  spec: () => GlassViewSpec;
  onGone: (gone: boolean) => void;
  bgCanvas: HTMLCanvasElement;
  bgTex: WebGLTexture | null;
  painted: unknown[] | null;
  direct: boolean;
  inked: Box | null;
  fresh: Box | null;
  sent: Uint32Array | null;
  low: number;
  lens: Box;
  parts: Box[];
  u: ReturnType<typeof createUniforms>;
  devW: number;
  devH: number;
  dpr: number;
  dirty: boolean;
  visible: boolean;
  surface: string;
  lensX: number;
  lensY: number;
  aim: number;
  lensHx: number;
  lensHy: number;
  light: { glow: SmoothState; x: number; y: number; press: boolean; key: boolean };
};

function createUniforms() {
  return {
    size: [1, 1] as Vec2,
    unit: 1,
    devicePx: 1,
    blurShift: 0,
    center: [0, 0] as Vec2,
    half: [1, 1] as Vec2,
    radius: 1,
    bevel: 1,
    refract: 0,
    mag: 0,
    disp: 0,
    blurC: 0.35,
    blurE: 2.2,
    frost: 0,
    rim: 0.26,
    caustic: 0.06,
    inner: 0.12,
    topRefl: 0.22,
    shOp: 0.14,
    shSoft: 30,
    shOff: 18,
    stretch: [1, 1] as Vec2,
    shift: [0, 0] as Vec2,
    frostCenter: [0.95, 0.96, 0.98] as Vec3,
    frostEdge: [0.85, 0.86, 0.89] as Vec3,
    surface: [0.09, 0.094, 0.11] as Vec3,
    lensOn: 1,
    lightDir: [0, -1] as Vec2,
    lightMix: 0,
    light: [0, 0, 1, 0] as Vec4,
  };
}

const QUAD = new Float32Array([
  -1, 1, 0, 1, -1, -1, 0, 0, 1, 1, 1, 1,
  -1, -1, 0, 0, 1, -1, 1, 0, 1, 1, 1, 1,
]);

const VERTEX = `#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT =
  `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

layout( std140 ) uniform Lens {
  vec2 uSize;
  float uUnit;
  vec2 uCenter;
  vec2 uStretch;
  vec2 uHalf;
  float uRadius;
  float uBevel;
  float uRefract;
  vec2 uShift;
  float uMag;
  float uDisp;
  float uBlurC;
  float uBlurE;
  float uBlurShift;
  vec3 uSurface;
  float uTopRefl;
  vec3 uFrostCenter;
  vec3 uFrostEdge;
  float uFrost;
  float uInner;
  vec2 uLightDir;
  float uLightMix;
  float uDevicePx;
  float uRim;
  float uCaustic;
  vec4 uLight;
  float uLensOn;
  float uFgHide;
  float uShSoft;
  float uShOff;
  float uShOp;
};
uniform sampler2D uBack;
uniform sampler2D uFront;

in vec2 vUv;
out vec4 outColor;

vec2 px;
vec2 p;
vec2 st;
vec2 stBack;
vec4 baseTexel;
vec4 base;
vec2 local;
vec2 q;
float dist;
vec2 qH;
float h;
vec2 qHx;
vec2 qHy;
vec3 normal;
float depth;
float edge;
vec2 qDx;
vec2 qDy;
vec2 sdfSlope;
vec2 sdfDir;
vec2 refr;
vec2 origin;
vec2 magnified;
vec2 atG;
vec2 uvG;
float disp;
vec2 atR;
vec2 uvR;
vec2 stR;
float lod;
vec4 texelR;
vec2 uvGreen;
vec2 stG;
vec4 texelG;
vec2 atB;
vec2 uvB;
vec2 stB;
vec4 texelB;
vec3 glass;
float nx;
float up;
float left;
float right;
float down;
float lightCos;
float facing;
vec3 rimCol;
float away;
float lean;
float rimW;
float aa;
float mask;
vec2 stFg;
vec2 stFront;
vec4 fgTexel;
vec4 fg;
vec2 qNear;
vec2 qFar;
float keep;
vec4 col;

void main() {
  px = ( vec2( vUv.x, ( 1.0 - vUv.y ) ) * uSize );
  p = ( px / vec2( uUnit ) );
  st = vec2( vUv.x, vUv.y );
  stBack = st;
  baseTexel = texture( uBack, stBack );
  base = baseTexel;

  local = ( ( p - uCenter ) / uStretch );
  q = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  dist = ( ( length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) ) - uRadius );

  qH = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  h = sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qH, 0.0 ) ) + min( max( qH.x, qH.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) );
  qHx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qHy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  normal = normalize( vec3( ( - ( ( vec2( ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHx, 0.0 ) ) + min( max( qHx.x, qHx.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ), ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHy, 0.0 ) ) + min( max( qHy.x, qHy.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ) ) / vec2( 1.25 ) ) * vec2( 42.0 ) ) ), 1.0 ) );
  depth = clamp( ( 1.0 - h ), 0.0, 1.0 );
  edge = smoothstep( ( uBevel * 0.35 ), 0.0, ( - dist ) );
  qDx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qDy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  sdfSlope = vec2( ( ( ( length( max( qDx, 0.0 ) ) + min( max( qDx.x, qDx.y ), 0.0 ) ) - uRadius ) - dist ), ( ( ( length( max( qDy, 0.0 ) ) + min( max( qDy.x, qDy.y ), 0.0 ) ) - uRadius ) - dist ) );
  sdfDir = ( dot( sdfSlope, sdfSlope ) > 0.0 ) ? normalize( sdfSlope ) : vec2( 0.0 );

  refr = ( - ( ( sdfDir * vec2( uRefract ) ) * vec2( pow( edge, 1.6 ) ) ) );
  origin = ( uCenter + uShift );
  magnified = ( local * vec2( ( 1.0 / ( ( uMag * h ) + 1.0 ) ) ) );
  atG = ( ( ( origin + magnified ) + refr ) * vec2( uUnit ) );
  uvG = clamp( vec2( ( atG.x / uSize.x ), ( 1.0 - ( atG.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  disp = ( uDisp * 0.35 );
  atR = ( ( ( origin + magnified ) + ( refr * vec2( ( disp + 1.0 ) ) ) ) * vec2( uUnit ) );
  uvR = clamp( vec2( ( atR.x / uSize.x ), ( 1.0 - ( atR.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stR = uvR;
  lod = max( ( mix( uBlurC, uBlurE, pow( edge, 1.3 ) ) + uBlurShift ), 0.0 );
  texelR = textureLod( uBack, stR, lod );
  uvGreen = uvG;
  stG = uvGreen;
  texelG = textureLod( uBack, stG, lod );
  atB = ( ( ( origin + magnified ) + ( refr * vec2( ( 1.0 - disp ) ) ) ) * vec2( uUnit ) );
  uvB = clamp( vec2( ( atB.x / uSize.x ), ( 1.0 - ( atB.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stB = uvB;
  texelB = textureLod( uBack, stB, lod );
  glass = vec3( ( texelR.xyz + ( vec3( ( 1.0 - texelR.w ) ) * uSurface ) ).x, ( texelG.xyz + ( vec3( ( 1.0 - texelG.w ) ) * uSurface ) ).y, ( texelB.xyz + ( vec3( ( 1.0 - texelB.w ) ) * uSurface ) ).z );

  nx = ( local.x / uHalf.x );
  glass = ( glass * pow( clamp( ( vec3( 1.0 ) - ( vec3( 1.0, 1.0, 0.72 ) * vec3( ( ( ( ( smoothstep( 0.75, -0.05, ( local.y / uHalf.y ) ) * ( ( nx * -0.12 ) + 1.0 ) ) * uTopRefl ) * 0.6 ) + 0.02 ) ) ) ), vec3( 0.0 ), vec3( 1.0 ) ), vec3( 0.45454545454545453 ) ) );

  glass = mix( glass, mix( uFrostCenter, uFrostEdge, pow( depth, 1.6 ) ), uFrost );

  up = clamp( ( - sdfDir.y ), 0.0, 1.0 );
  left = clamp( ( - sdfDir.x ), 0.0, 1.0 );
  right = clamp( sdfDir.x, 0.0, 1.0 );
  down = clamp( sdfDir.y, 0.0, 1.0 );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.19 ), ( uBevel * -0.024 ), dist ) * ( ( ( up + ( left * 0.6 ) ) + ( right * 0.3 ) ) + ( down * 0.15 ) ) ) * uInner ) * 2.2 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.73 ), ( uBevel * -0.13 ), dist ) * left ) * uInner ) * 2.0 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( exp( ( - pow( abs( ( ( dist + ( uBevel * 0.45 ) ) / ( uBevel * 0.26 ) ) ), 2.0 ) ) ) * ( ( ( ( right * 0.9 ) + ( up * 0.5 ) ) + ( left * 0.4 ) ) + ( down * 0.3 ) ) ) * uInner ) * 1.5 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );

  lightCos = dot( sdfDir, uLightDir );
  facing = clamp( lightCos, 0.0, 1.0 );
  rimCol = mix( vec3( 0.90, 0.93, 0.98 ), mix( vec3( 0.78, 0.86, 1.02 ), vec3( 1.06, 0.90, 0.78 ), smoothstep( 0.1, -0.5, nx ) ), ( down * 0.6 ) );
  away = clamp( ( - lightCos ), 0.0, 1.0 );
  lean = ( uLightMix * 0.4 );
  rimCol = mix( rimCol, vec3( 0.18, 0.56, 1.08 ), ( mix( left, away, lean ) * 0.72 ) );
  rimW = max( ( uDevicePx * 1.1 ), 1.0 );
  glass = ( glass + ( rimCol * vec3( ( ( ( smoothstep( ( rimW * 1.6 ), 0.0, abs( ( dist + ( rimW * 1.8 ) ) ) ) * mix( ( ( ( ( pow( right, 2.0 ) * exp( ( - pow( abs( ( local.y / 30.0 ) ), 2.0 ) ) ) ) * 0.85 ) + ( pow( down, 2.0 ) * 0.18 ) ) + ( pow( left, 2.0 ) * 0.48 ) ), ( ( pow( facing, 2.0 ) * 0.85 ) + ( pow( away, 2.0 ) * 0.48 ) ), lean ) ) * uRim ) + ( ( pow( clamp( ( 1.0 - normal.z ), 0.0, 1.0 ), 6.0 ) * mix( right, facing, lean ) ) * 0.015 ) ) ) ) );

  glass = ( glass + ( vec3( 1.0, 0.92, 0.86 ) * vec3( ( ( smoothstep( 0.72, 0.98, depth ) * down ) * uCaustic ) ) ) );

  glass = mix( glass, vec3( 1.0, 1.0, 1.0 ), ( uLight.w * max( ( 1.0 - ( length( ( ( p - uCenter ) - uLight.xy ) ) / max( uLight.z, 0.001 ) ) ), 0.0 ) ) );

  aa = max( fwidth( dist ), 0.0001 );
  mask = ( smoothstep( aa, ( - aa ), dist ) * uLensOn );

  stFg = vec2( vUv.x, vUv.y );
  stFront = stFg;
  fgTexel = texture( uFront, stFront );
  fg = ( fgTexel * vec4( ( 1.0 - ( ( mask * ( 1.0 - uFrost ) ) * uFgHide ) ) ) );

  qNear = ( ( abs( ( local - vec2( 0.0, uShOff ) ) ) - uHalf ) + vec2( uRadius ) );
  qFar = ( ( abs( ( local - vec2( 0.0, ( uShOff * 1.6 ) ) ) ) - uHalf ) + vec2( uRadius ) );
  keep = pow( clamp( ( 1.0 - ( ( clamp( ( ( ( ( ( 1.0 - smoothstep( -6.0, uShSoft, ( ( length( max( qNear, 0.0 ) ) + min( max( qNear.x, qNear.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) + ( ( 1.0 - smoothstep( -10.0, ( uShSoft * 1.5 ), ( ( length( max( qFar, 0.0 ) ) + min( max( qFar.x, qFar.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) ) * ( ( smoothstep( -0.1, 0.9, ( local.y / uHalf.y ) ) * 0.92 ) + 0.08 ) ) * smoothstep( -4.0, 14.0, dist ) ), 0.0, 0.85 ) * smoothstep( 0.0, 14.0, min( min( px.x, px.y ), min( ( uSize.x - px.x ), ( uSize.y - px.y ) ) ) ) ) * uLensOn ) ), 0.0, 1.0 ), 0.45454545454545453 );

  col = ( fg + ( mix( vec4( ( base.xyz * vec3( keep ) ), ( base.w + ( ( 1.0 - base.w ) * ( 1.0 - keep ) ) ) ), vec4( clamp( glass, vec3( 0.0 ), vec3( 1.0 ) ), 1.0 ), mask ) * vec4( ( 1.0 - fg.w ) ) ) );
  outColor = max( vec4( col.xyz, col.w ), 0.0 );
}
`;

const UNIFORMS = [
  'uSize', 'uUnit', 'uCenter', 'uStretch', 'uHalf', 'uRadius', 'uBevel',
  'uRefract', 'uShift', 'uMag', 'uDisp', 'uBlurC', 'uBlurE', 'uBlurShift',
  'uSurface', 'uTopRefl', 'uFrostCenter', 'uFrostEdge', 'uFrost', 'uInner',
  'uLightDir', 'uLightMix', 'uDevicePx', 'uRim', 'uCaustic', 'uLight',
  'uLensOn', 'uFgHide', 'uShSoft', 'uShOff', 'uShOp',
] as const;

const LASTING = /^(#[\da-f]+|rgba?\([\d\s.,/%]+\))$/i;
const around = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];
const area = ([left, top, right, bottom]: Box) => (right - left) * (bottom - top);

function makeLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  return canvas;
}

function themeOf(): GlassThemeName {
  const root = document.documentElement;
  if (root.hasAttribute('data-pure-glass')) return 'dark';
  const scheme = getComputedStyle(root).colorScheme;
  return scheme.includes('light') && !scheme.includes('dark') ? 'light' : 'dark';
}

function setVec3(u: Vec3, hex: string) {
  const [r, g, b] = hexToRgb(hex);
  u[0] = r;
  u[1] = g;
  u[2] = b;
}

const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

async function createRuntime(first?: GlassViewSpec) {
  const glCanvas = document.createElement('canvas');
  const wide = Math.round((first?.width ?? 1) * pixelRatio());
  const tall = Math.round((first?.height ?? 1) * pixelRatio());
  glCanvas.width = Math.max(wide, 256);
  glCanvas.height = wide > 256 ? tall : Math.max(tall, 256);
  const context = glCanvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!context) throw new Error('WebGL2 is not available');
  const gl = context;

  let glH = 0;
  let aside: WebGLFramebuffer;
  let asideW = 0;
  let asideH = 0;
  let program: WebGLProgram;
  let shaders: WebGLShader[];
  let linked = false;
  let at: Record<(typeof UNIFORMS)[number], number>;
  let block = new Float32Array(0);
  let alive = false;

  function setUp() {
    gl.getExtension('KHR_parallel_shader_compile');
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    shaders = [compile(gl.VERTEX_SHADER, VERTEX), compile(gl.FRAGMENT_SHADER, FRAGMENT)];
    program = gl.createProgram()!;
    for (const sh of shaders) gl.attachShader(program, sh);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.bindAttribLocation(program, 1, 'aUv');
    gl.linkProgram(program);
    gl.flush();
    linked = false;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.activeTexture(gl.TEXTURE0);
    aside = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, aside);
    const store = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    asideW = asideH = 0;
  }
  setUp();
  alive = true;

  function ready() {
    if (linked) return true;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return false;
      alive = false;
      setGone(true);
      return false;
    }
    linked = true;
    gl.useProgram(program);
    const lens = gl.getUniformBlockIndex(program, 'Lens');
    gl.uniformBlockBinding(program, lens, 0);
    const offsets: number[] = gl.getActiveUniforms(
      program,
      gl.getUniformIndices(program, [...UNIFORMS])!,
      gl.UNIFORM_OFFSET,
    );
    at = Object.fromEntries(UNIFORMS.map((name, i) => [name, offsets[i] / 4])) as typeof at;
    block = new Float32Array(gl.getActiveUniformBlockParameter(program, lens, gl.UNIFORM_BLOCK_DATA_SIZE) / 4);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
    gl.bufferData(gl.UNIFORM_BUFFER, block.byteLength, gl.DYNAMIC_DRAW);
    gl.uniform1i(gl.getUniformLocation(program, 'uBack'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'uFront'), 1);
    return true;
  }

  function upload(tex: WebGLTexture | null, layer: HTMLCanvasElement) {
    if (!tex) {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, tex);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, layer);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  function pxOf(v: View, left: number, top: number, right: number, bottom: number): Box {
    if (!Number.isFinite(left + top + right + bottom)) return [0, 0, v.devW, v.devH];
    const clampX = (val: number) => Math.min(Math.max(val, 0), v.devW);
    const clampY = (val: number) => Math.min(Math.max(val, 0), v.devH);
    return [clampX(Math.floor(left) - 3), clampY(Math.floor(top) - 3), clampX(Math.ceil(right) + 3), clampY(Math.ceil(bottom) + 3)];
  }

  function reach(v: View): Box {
    const { center, half, stretch, unit, shOp, shSoft: soft, shOff: off } = v.u;
    if (!block.every(Number.isFinite) || (shOp !== 0 && !(soft > 0))) return [0, 0, v.devW, v.devH];
    const out = (down: number) => (shOp === 0 ? 0 : Math.max(0, soft + down * off, 1.5 * soft + down * 1.6 * off));
    const wideReach = (half[0] + out(0)) * stretch[0];
    return pxOf(
      v,
      (center[0] - wideReach) * unit,
      (center[1] - (half[1] + out(-1)) * stretch[1]) * unit,
      (center[0] + wideReach) * unit,
      (center[1] + (half[1] + out(1)) * stretch[1]) * unit,
    );
  }

  function cleared(v: View) {
    const bg = v.bgCanvas.getContext('2d')!;
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, v.devW, v.devH);
    bg.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    return bg;
  }

  function paint<T extends object>(v: View, painter: Painter<T>, values: T) {
    if (!alive) return;
    const from: unknown[] = [painter, ...Object.values(values)];
    const last = v.painted;
    if (last && from.every((x, i) => Object.is(x, last[i]) && (typeof x !== 'string' || LASTING.test(x)))) return;
    v.painted = from;
    const [left, top, right, bottom] = painter(cleared(v), values);
    v.bgTex = upload(v.bgTex, v.bgCanvas);
    const inked = pxOf(v, left * v.dpr, top * v.dpr, right * v.dpr, bottom * v.dpr);
    v.fresh = around(v.inked ?? inked, inked);
    v.inked = inked;
  }

  const views = new Set<View>();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let raf = 0;
  const wake = () => {
    if (!raf && views.size > 0) raf = requestAnimationFrame(tick);
  };

  let gone = false;
  let goneTimer = 0;
  const setGone = (next: boolean) => {
    clearTimeout(goneTimer);
    if (gone === next) return;
    gone = next;
    for (const v of views) v.onGone(gone);
  };
  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    alive = false;
    clearTimeout(goneTimer);
    goneTimer = window.setTimeout(() => setGone(true), GONE_AFTER);
  });
  glCanvas.addEventListener('webglcontextrestored', () => {
    for (const v of views) {
      v.bgTex = v.painted = v.sent = null;
      v.dirty = true;
    }
    setUp();
    alive = ready();
    if (alive) setGone(false);
    wake();
  });

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        for (const v of views) {
          if (v.canvas === entry.target) {
            v.visible = entry.isIntersecting;
            if (v.visible) v.dirty = true;
          }
        }
      }
      wake();
    },
    { rootMargin: '250px 0px' },
  );

  const themeChanged = () => {
    views.forEach((v) => {
      v.dirty = true;
    });
    wake();
  };
  new MutationObserver(themeChanged).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-pure-glass', 'style'],
  });

  function resizeLayers(v: View, spec: GlassViewSpec) {
    const dpr = pixelRatio();
    const devW = Math.max(2, Math.round(spec.width * dpr));
    const devH = Math.max(2, Math.round(spec.height * dpr));
    if (devW === v.devW && devH === v.devH && dpr === v.dpr) return;
    v.devW = devW;
    v.devH = devH;
    v.dpr = dpr;
    v.canvas.width = devW;
    v.canvas.height = devH;
    v.bgCanvas.width = devW;
    v.bgCanvas.height = devH;
    v.painted = v.sent = null;
  }

  const pointer = { x: 0, y: 0, active: false, moved: false, mix: 0 };
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      pointer.moved = true;
      wake();
    },
    { passive: true },
  );
  window.addEventListener(
    'scroll',
    () => {
      pointer.moved = true;
      wake();
    },
    { passive: true, capture: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.active = false;
    pointer.moved = true;
    wake();
  });
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'pointerout'] as const) {
    window.addEventListener(type, wake, { passive: true, capture: true });
  }

  const beam = { x: 0, y: 0, over: null as EventTarget | null, id: -1 };
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!LIGHT.on || e.pointerId !== beam.id) return;
      beam.x = e.clientX;
      beam.y = e.clientY;
      beam.over = e.target;
    },
    { passive: true, capture: true },
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!LIGHT.on || e.button !== 0) return;
      beam.x = e.clientX;
      beam.y = e.clientY;
      beam.over = e.target;
      beam.id = e.pointerId;
    },
    { passive: true, capture: true },
  );
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== beam.id) return;
    beam.id = -1;
    for (const v of views) v.light.press = false;
  };
  window.addEventListener('pointerup', lift, { passive: true, capture: true });
  window.addEventListener('pointercancel', lift, { passive: true, capture: true });

  function pointerLight(v: View, spec: GlassViewSpec, dt: number, still: boolean) {
    const l = v.light;
    const u = v.u.light;
    if (!LIGHT.on && l.glow.x === 0 && u[3] === 0) return { changed: false, moving: false };
    if (LIGHT.on && v.lensHx > 0 && beam.id !== -1 && !l.press) {
      const rect = v.canvas.getBoundingClientRect();
      const cx = rect.left + v.lensX * spec.unit;
      const cy = rect.top + v.lensY * spec.unit;
      const host = v.canvas.parentElement?.classList.contains('lg-webgl-anchor')
        ? v.canvas.parentElement.parentElement
        : v.canvas.parentElement;
      const over =
        Math.abs(beam.x - cx) <= v.lensHx * spec.unit * 1.25 &&
        Math.abs(beam.y - cy) <= v.lensHy * spec.unit * 1.25 &&
        !!host &&
        beam.over instanceof Node &&
        host.contains(beam.over);
      if (over) {
        l.press = true;
        l.x = beam.x - cx;
        l.y = beam.y - cy;
      }
    }
    const held = l.press || l.key;
    const target = LIGHT.on && held ? LIGHT.press : 0;
    let moving = false;
    if (still) {
      l.glow.x = target;
      l.glow.v = 0;
    } else {
      moving = stepSmooth(l.glow, target, held ? LIGHT.riseOmega : LIGHT.fadeOmega, dt);
    }
    const shine = Math.min(1, Math.max(0, l.glow.x));
    const strength = themeOf() === 'dark' ? LIGHT.strengthDark : LIGHT.strength;
    const span = Math.min(
      Math.max(LIGHT.sizeMin, LIGHT.sizeMax),
      Math.max(LIGHT.sizeMin, LIGHT.size * 2 * Math.max(v.lensHx, v.lensHy) * spec.unit),
    );
    const next =
      shine > 0
        ? [l.x / spec.unit, l.y / spec.unit, span / spec.unit, shine * strength]
        : [0, 0, 1, 0];
    const changed = next[0] !== u[0] || next[1] !== u[1] || next[2] !== u[2] || next[3] !== u[3];
    if (changed) for (let i = 0; i < 4; i++) u[i] = next[i];
    return { changed, moving };
  }

  function aimLight(v: View, spec: GlassViewSpec) {
    const rect = v.canvas.getBoundingClientRect();
    const dx = pointer.x - (rect.left + v.lensX * spec.unit);
    const dy = pointer.y - (rect.top + v.lensY * spec.unit);
    const d = Math.hypot(dx, dy);
    const aim = d > 0.5 ? Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) : v.aim;
    const mix = spec.cursorLight ? pointer.mix : 0;
    const same = mix === v.u.lightMix && (mix === 0 || aim === v.aim);
    if (aim !== v.aim) {
      v.aim = aim;
      v.u.lightDir[0] = Math.cos((aim * Math.PI) / 360);
      v.u.lightDir[1] = Math.sin((aim * Math.PI) / 360);
    }
    v.u.lightMix = mix;
    return !same;
  }

  const due: View[] = [];

  function present(v: View) {
    if (!alive || !v.bgTex || !ready()) return;
    glH = Math.max(glH, v.devH);
    if (glCanvas.width < v.devW) glCanvas.width = v.devW;
    if (glCanvas.height < glH) glCanvas.height = glH;
    const u = v.u;
    block.set(u.size, at.uSize);
    block[at.uUnit] = u.unit;
    block[at.uDevicePx] = u.devicePx;
    block[at.uBlurShift] = u.blurShift;
    block.set(u.center, at.uCenter);
    block.set(u.half, at.uHalf);
    block[at.uRadius] = u.radius;
    block[at.uBevel] = u.bevel;
    block[at.uRefract] = u.refract;
    block[at.uMag] = u.mag;
    block[at.uDisp] = u.disp;
    block[at.uBlurC] = u.blurC;
    block[at.uBlurE] = u.blurE;
    block[at.uFrost] = u.frost;
    block[at.uRim] = u.rim;
    block[at.uCaustic] = u.caustic;
    block[at.uInner] = u.inner;
    block[at.uTopRefl] = u.topRefl;
    block[at.uShOp] = u.shOp;
    block[at.uShSoft] = u.shSoft;
    block[at.uShOff] = u.shOff;
    block.set(u.stretch, at.uStretch);
    block.set(u.shift, at.uShift);
    block.set(u.frostCenter, at.uFrostCenter);
    block.set(u.frostEdge, at.uFrostEdge);
    block.set(u.surface, at.uSurface);
    block[at.uLensOn] = u.lensOn;
    block.set(u.lightDir, at.uLightDir);
    block[at.uLightMix] = u.lightMix;
    block.set(u.light, at.uLight);

    const low = glH - v.devH;
    const now = new Uint32Array(block.buffer);
    const last = low === v.low ? v.sent : null;
    if (!v.fresh && last?.every((x, i) => x === now[i])) return;
    const lens = reach(v);
    const all: Box = [0, 0, v.devW, v.devH];
    let parts = [all];
    if (last) {
      const moved = around(v.lens, lens);
      const both = around(moved, v.fresh ?? moved);
      const some = v.fresh && area(both) > area(moved) + area(v.fresh) ? [moved, v.fresh] : [both];
      if (some.reduce((px, part) => px + area(part), 0) < area(all) / 2) parts = some;
    }
    v.sent = now.slice();
    v.low = low;
    v.lens = lens;
    v.fresh = null;
    v.parts = parts;
    due.push(v);
  }

  function drawDue() {
    const many = due.length > 1;
    if (many && (asideW !== glCanvas.width || asideH !== glCanvas.height)) {
      asideW = glCanvas.width;
      asideH = glCanvas.height;
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, asideW, asideH);
    }
    const placed: { v: View; part: Box; x: number; y: number }[] = [];
    const copyOut = () => {
      for (const { v, part, x, y } of placed.splice(0)) {
        const [left, top, right, bottom] = part;
        const w = right - left;
        const h = bottom - top;
        v.ctx.clearRect(left, top, w, h);
        v.ctx.drawImage(glCanvas, x, glCanvas.height - y - h, w, h, left, top, w, h);
      }
    };
    let x = 0;
    let y = 0;
    let row = 0;
    for (const v of due) {
      const high = v.low + v.devH;
      if (many) gl.bindFramebuffer(gl.FRAMEBUFFER, aside);
      gl.viewport(0, v.low, v.devW, v.devH);
      gl.bindTexture(gl.TEXTURE_2D, v.bgTex);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, v.sent!);
      for (const [left, top, right, bottom] of v.parts) {
        gl.scissor(left, high - bottom, right - left, bottom - top);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      if (many) gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      for (const part of v.parts) {
        const [left, top, right, bottom] = part;
        const w = right - left;
        const h = bottom - top;
        if (!many) {
          placed.push({ v, part, x: left, y: high - bottom });
          continue;
        }
        if (x + w > glCanvas.width) {
          y += row;
          x = row = 0;
        }
        if (y + h > glCanvas.height) {
          copyOut();
          x = y = row = 0;
        }
        gl.scissor(x, y, w, h);
        if (!placed.length) gl.clear(gl.COLOR_BUFFER_BIT);
        gl.blitFramebuffer(left, high - bottom, right, high - top, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        placed.push({ v, part, x, y });
        x += w;
        row = Math.max(row, h);
      }
    }
    copyOut();
    if (many) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    due.length = 0;
  }

  let unseen: CanvasRenderingContext2D | null = null;

  function render(v: View, refresh: boolean) {
    const spec = v.spec();
    resizeLayers(v, spec);
    const theme = themeOf();
    const tokens = glassTokens[theme];

    let direct = true;
    const bg = v.direct ? cleared(v) : v.bgCanvas.getContext('2d')!;
    const lens = spec.draw(bg, (unseen ??= makeLayer().getContext('2d')!), tokens, theme, (painter, values) => {
      direct = false;
      paint(v, painter, values);
    });
    v.direct = direct;
    if (direct && alive) {
      v.bgTex = upload(v.bgTex, v.bgCanvas);
      v.fresh = [0, 0, v.devW, v.devH];
    }

    const u = v.u;
    u.size[0] = v.devW;
    u.size[1] = v.devH;
    u.unit = spec.unit * v.dpr;
    u.devicePx = 1 / (spec.unit * v.dpr);
    u.blurShift = Math.log2(Math.max((spec.unit * v.dpr) / SHADER_DPR_REF, 1e-3));
    u.center[0] = lens.x;
    u.center[1] = lens.y;
    u.half[0] = Math.max(lens.hx, 0.5);
    u.half[1] = Math.max(lens.hy, 0.5);
    u.radius = Math.max(0, Math.min(lens.radius, Math.min(lens.hx, lens.hy) - 0.5));
    u.bevel = Math.max(lens.bevel, 1);
    u.refract = lens.refract;
    u.mag = lens.mag;
    u.disp = lens.disp;
    u.blurC = lens.blurCenter;
    u.blurE = lens.blurEdge;
    u.frost = lens.frost;
    u.rim = lens.rim;
    u.caustic = lens.caustic;
    u.inner = lens.inner;
    u.topRefl = lens.topRefl;
    u.shOp = lens.shadowOpacity;
    u.shSoft = lens.shadowSoftness;
    u.shOff = lens.shadowOffset;
    u.stretch[0] = lens.stretchX;
    u.stretch[1] = lens.stretchY;
    u.shift[0] = lens.shiftX;
    u.shift[1] = 0;
    setVec3(u.frostCenter, lens.frostCenter ?? tokens.frostCenter);
    setVec3(u.frostEdge, lens.frostEdge ?? tokens.frostEdge);
    if (refresh || !v.surface) {
      const pureTint = getComputedStyle(document.documentElement).getPropertyValue('--pure-tint').trim();
      v.surface = pureTint.startsWith('#') ? pureTint : tokens.surface;
    }
    setVec3(u.surface, v.surface.startsWith('#') ? v.surface : tokens.surface);
    u.lensOn = lens.visible === false ? 0 : 1;
    v.lensX = lens.x;
    v.lensY = lens.y;
    v.lensHx = lens.visible === false ? 0 : lens.hx * lens.stretchX;
    v.lensHy = lens.visible === false ? 0 : lens.hy * lens.stretchY;
    aimLight(v, spec);
    present(v);
  }

  let last = 0;
  function tick(now: number) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    const mixTarget = pointer.active ? 1 : 0;
    const mixBefore = pointer.mix;
    pointer.mix = reducedMotion.matches ? mixTarget : pointer.mix + (mixTarget - pointer.mix) * Math.min(1, dt * 6);
    if (Math.abs(pointer.mix - mixTarget) < 0.002) pointer.mix = mixTarget;
    const relight = pointer.moved || pointer.mix !== mixBefore;
    pointer.moved = false;
    let running = pointer.mix !== mixTarget;
    for (const v of views) {
      const spec = v.spec();
      const moving = spec.step?.(dt, reducedMotion.matches) ?? false;
      if (moving) running = true;
      if (!v.visible) continue;
      const lit = pointerLight(v, spec, dt, reducedMotion.matches);
      if (lit.moving) running = true;
      if (moving || v.dirty) {
        const refresh = v.dirty;
        v.dirty = false;
        render(v, refresh);
      } else if (relight && v.devW > 0) {
        if ((spec.cursorLight && aimLight(v, spec)) || lit.changed) present(v);
      } else if (lit.changed && v.devW > 0) {
        present(v);
      }
    }
    if (due.length) drawDue();
    if (running && views.size > 0) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  wake();

  return {
    async createView(
      canvas: HTMLCanvasElement,
      spec: () => GlassViewSpec,
      onGone: (gone: boolean) => void,
    ): Promise<GlassViewHandle> {
      const view: View = {
        canvas,
        ctx: canvas.getContext('2d', { willReadFrequently: false })!,
        spec,
        onGone,
        bgCanvas: makeLayer(),
        bgTex: null,
        painted: null,
        direct: true,
        inked: null,
        fresh: null,
        sent: null,
        low: 0,
        lens: [0, 0, 0, 0],
        parts: [],
        u: createUniforms(),
        devW: 0,
        devH: 0,
        dpr: 0,
        dirty: true,
        visible: true,
        surface: '',
        lensX: 0,
        lensY: 0,
        aim: 9999,
        lensHx: 0,
        lensHy: 0,
        light: { glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false },
      };
      views.add(view);
      for (const c of [canvas, view.bgCanvas]) {
        c.addEventListener('contextrestored', () => {
          view.painted = view.sent = null;
        });
      }
      if (gone) onGone(true);
      io.observe(canvas);
      resizeLayers(view, spec());
      wake();
      return {
        invalidate: () => {
          view.dirty = true;
          wake();
        },
        dispose: () => {
          views.delete(view);
          io.unobserve(canvas);
          if (view.bgTex) gl.deleteTexture(view.bgTex);
        },
      };
    },
  };
}

let runtime: ReturnType<typeof createRuntime> | null = null;

export function getGlassRuntime(first?: GlassViewSpec) {
  runtime ??= createRuntime(first);
  return runtime;
}
