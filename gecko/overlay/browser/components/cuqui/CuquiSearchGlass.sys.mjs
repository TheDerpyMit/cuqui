/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// WebGL2 Liquid Glass renderer for Cuqui Quick Search, ported from MasterKPG/rust-glass
// (MIT / Apache-2.0): continuous superellipse squircle SDF, 5-level tent blur pyramid
// with bicubic B-spline sampling, quarter-circle bevel refraction with R/G/B chromatic
// dispersion, iOS 27 face tone mapping, edge_sides specular rim, and analytic damped springs.

const TUNING_SNAP = { response: 0.11, damping: 1.0 };
const TUNING_PILL = { response: 0.17, damping: 0.88 };
const TUNING_PRESS = { response: 0.30, damping: 0.68 };

class Spring {
  constructor(initial = 0) {
    this.value = initial;
    this.velocity = 0;
  }
  reset(val) {
    this.value = val;
    this.velocity = 0;
  }
  step(target, tuning, dt) {
    if (this.value === target && this.velocity === 0) return false;
    const w = (Math.PI * 2) / Math.max(tuning.response, 0.01);
    const z = Math.min(1.0, Math.max(0.05, tuning.damping));
    const x0 = this.value - target;
    const v0 = this.velocity;
    let x;
    let v;
    let reach;
    if (z > 0.999) {
      const c = v0 + w * x0;
      const e = Math.exp(-w * dt);
      x = (x0 + c * dt) * e;
      v = (v0 - w * c * dt) * e;
      reach = Math.abs(x) + Math.abs(v + w * x) / (Math.E * w);
    } else {
      const wd = w * Math.sqrt(1 - z * z);
      const e = Math.exp(-z * w * dt);
      const s = Math.sin(wd * dt);
      const c = Math.cos(wd * dt);
      const b = (v0 + z * w * x0) / wd;
      x = e * (x0 * c + b * s);
      v = e * (v0 * c - (x0 * wd + z * w * b) * s);
      reach = Math.hypot(x, (v + z * w * x) / wd);
    }
    this.value = target + x;
    this.velocity = v;
    if (reach < 0.0015) {
      this.value = target;
      this.velocity = 0;
      return false;
    }
    return true;
  }
}

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 c = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = c;
  gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0);
}`;

const DOWNSAMPLE_FS = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * 4.0;
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  fragColor = vec4(c * 0.125, 1.0);
}`;

const GLASS_FS = `#version 300 es
precision highp float;

uniform sampler2D uMip0;
uniform sampler2D uMip1;
uniform sampler2D uMip2;
uniform sampler2D uMip3;
uniform sampler2D uMip4;
uniform vec2 uSize;
uniform float uPpp;
uniform float uDark;
uniform vec2 uLight;
uniform vec3 uTint;       // subtle theme tint RGB (0..1)
uniform float uTintMix;   // 0..0.38 depending on material
uniform float uBlurScale; // 0..1.6
uniform float uRefract;   // 0..1.5
uniform float uInvertReflect; // 0=clean frosted edges, 1=inverted bevel reflections
uniform float uMatMode;   // 0=clear, 1=regular, 2=frosted
uniform float uOpacity;   // animated dialog opacity (0..1)

uniform vec4 uPanelRect;  // cx, cy, hw, hh (physical px)
uniform vec3 uPanelCorner;// rx, ry, power

uniform int uHasPill;
uniform vec4 uPillRect;   // cx, cy, hw, hh (physical px)
uniform vec3 uPillCorner; // rx, ry, power
uniform vec4 uPillGlow;   // pointerX, pointerY, glowAmount, accentMix
uniform vec3 uAccent;     // active accent RGB

in vec2 vUv;
out vec4 fragColor;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 vibrance(vec3 c, float s) {
  return max(mix(vec3(luma(c)), c, s), vec3(0.0));
}

// Continuous superellipse rounded rectangle SDF (rust-glass common.wgsl)
vec3 sd_squircle(vec2 p, vec2 halfSize, vec2 rIn, float n) {
  vec2 r = max(min(rIn, halfSize), vec2(0.001));
  vec2 s = mix(vec2(-1.0), vec2(1.0), step(vec2(0.0), p));
  vec2 q = abs(p) - (halfSize - r);
  if (q.x > 0.0 && q.y > 0.0) {
    vec2 u = q / r;
    float l = pow(pow(u.x, n) + pow(u.y, n), 1.0 / n);
    float k = pow(l, 1.0 - n);
    vec2 g = vec2(pow(u.x, n - 1.0), pow(u.y, n - 1.0)) * k / r;
    float gl = max(length(g), 1e-5);
    return vec3((l - 1.0) / gl, s * g / gl);
  }
  vec2 e = q - r;
  if (e.x > e.y) return vec3(e.x, s.x, 0.0);
  return vec3(e.y, 0.0, s.y);
}

float edge_aa(float d) {
  return smoothstep(0.75, -0.75, d);
}

float bevel(float t) {
  float u = 1.0 - clamp(t, 0.0, 1.0);
  return 1.0 - sqrt(max(1.0 - u * u, 0.0));
}

float gauss(float x) {
  return exp(-x * x);
}

vec3 bicubicSample(sampler2D tex, vec2 uv) {
  vec2 dim = vec2(textureSize(tex, 0));
  vec2 x = uv * dim - 0.5;
  vec2 f = fract(x);
  vec2 i = floor(x);
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / dim;
  vec2 h1 = (i + 1.5 + w3 / g1) / dim;
  vec3 a = texture(tex, vec2(h0.x, h0.y)).rgb;
  vec3 b = texture(tex, vec2(h1.x, h0.y)).rgb;
  vec3 c = texture(tex, vec2(h0.x, h1.y)).rgb;
  vec3 d = texture(tex, vec2(h1.x, h1.y)).rgb;
  return mix(mix(d, c, g0.x), mix(b, a, g0.x), g0.y);
}

vec3 sampleMip(int level, vec2 uv) {
  if (level <= 0) return texture(uMip0, uv).rgb;
  if (level == 1) return bicubicSample(uMip1, uv);
  if (level == 2) return bicubicSample(uMip2, uv);
  if (level == 3) return bicubicSample(uMip3, uv);
  return bicubicSample(uMip4, uv);
}

vec3 sample_bg(vec2 p, float r) {
  vec2 q = clamp(p, vec2(0.5), uSize - 0.5);
  vec2 uv = vec2(q.x / uSize.x, 1.0 - q.y / uSize.y);
  if (r < 0.35) return texture(uMip0, uv).rgb;
  float lod = clamp(log2(1.0 + r * 0.85), 0.0, 4.0);
  int l0 = int(floor(lod));
  float frac = lod - float(l0);
  vec3 a = sampleMip(l0, uv);
  if (frac < 0.02 || l0 >= 4) return a;
  return mix(a, sampleMip(l0 + 1, uv), frac);
}

float tone(float l, float lo, float hi, float slope) {
  float range = max(hi - lo, 0.001);
  if (slope < range) {
    return lo + slope * l + (range - slope) * l * l;
  }
  float r = slope / range;
  return lo + slope * l / pow(1.0 + (r * r * r - 1.0) * l * l * l, 1.0 / 3.0);
}

vec4 shadePanel(vec2 p) {
  float ppp = uPpp;
  vec2 center = uPanelRect.xy;
  vec2 halfSize = uPanelRect.zw;
  vec2 radii = uPanelCorner.xy;
  float power = uPanelCorner.z;

  vec3 f = sd_squircle(p - center, halfSize, radii, power);
  float d = f.x;
  vec2 n = f.yz;

  float maxMargin = 46.0 * ppp;
  if (d > maxMargin) return vec4(0.0);

  float cov = edge_aa(d);

  // Material calibration from rust-glass: Clear / Regular / Frosted
  float isClear = 1.0 - clamp(uMatMode, 0.0, 1.0);
  float isFrosted = clamp(uMatMode - 1.0, 0.0, 1.0);

  float innerAmount = mix(24.0, 16.0, isFrosted) * uRefract * uInvertReflect * ppp;
  float innerHeight = mix(22.0, 15.0, isFrosted) * ppp;
  float outerAmount = 3.8 * uRefract * uInvertReflect * ppp;
  float outerHeight = 4.5 * ppp;
  float baseDisp = mix(0.16, 0.08, isFrosted) * uRefract * uInvertReflect;
  float baseBlur = mix(mix(3.2, 8.2, 1.0 - isClear), 14.0, isFrosted) * uBlurScale * ppp;

  float faceLo = mix(mix(0.72, 0.82, isFrosted), mix(0.085, 0.135, isFrosted), uDark);
  float faceHi = mix(mix(0.995, 0.985, isFrosted), mix(0.48, 0.36, isFrosted), uDark);
  float faceSlope = mix(0.28, mix(0.76, 0.62, isFrosted), uDark);
  float sat = mix(mix(1.36, 1.18, isFrosted), mix(1.28, 1.12, isFrosted), uDark);
  float rim = mix(0.56, 0.38, isFrosted);
  float rimWidth = 0.95 * ppp;
  float darkEdge = 0.68;
  float innerGlow = mix(0.46, 0.28, isFrosted);
  float innerShadow = 0.032;
  float shadowOpacity = mix(0.18, 0.32, uDark);
  float shadowRadius = 32.0 * ppp;
  float shadowY = 14.0 * ppp;

  vec4 under = vec4(0.0);
  if (cov < 1.0) {
    float ds = sd_squircle(p - vec2(0.0, shadowY) - center, halfSize, radii, power).x;
    float soft = 1.0 / (1.0 + exp(ds / max(shadowRadius * 0.36, 1.0)));
    float a = clamp(shadowOpacity * soft, 0.0, 1.0);
    under = vec4(0.0, 0.0, 0.0, a);

    // Subtle dark hairline only over bright content (vanishes on dark backgrounds)
    float line = exp(-pow(max(d, 0.0) / max(0.6 * ppp, 1.0), 2.5));
    float sides = mix(0.35 * (1.0 - uDark), 1.0, n.x * n.x);
    float amount = darkEdge * mix(0.42, 0.14, uDark) * sides * line;
    if (amount > 0.002) {
      vec3 behind = sample_bg(p - n * (max(d, 0.0) + 2.0 * ppp), 2.0 * ppp);
      float behindLum = luma(behind);
      float k = min(amount / max(behindLum, 0.04), 0.72) * smoothstep(0.16, 0.50, behindLum);
      under = vec4(under.rgb * (1.0 - k), 1.0 - (1.0 - under.a) * (1.0 - k));
    }
  }

  vec4 outCol = under;
  if (cov > 0.0) {
    float depth = max(-d, 0.0);
    float facing = dot(n, uLight);
    float nearL = max(facing, 0.0);
    float farL = max(-facing, 0.0);

    // Quarter-circle bevel refraction + opposite outer ring
    float even = mix(1.0, -0.55, smoothstep(0.0, 0.5, farL));
    float disp = baseDisp * even;
    float shift = outerAmount * bevel(depth / max(outerHeight, 1.0))
                - innerAmount * bevel(depth / max(innerHeight, 1.0));

    // Clearer refracted rim, frosted center (rust-glass signature); uniform blur when inverted reflections are off
    float blur = baseBlur * mix(1.0, mix(0.34, 1.0, smoothstep(0.0, innerHeight, depth)), uInvertReflect);

    vec3 c;
    if (abs(shift * disp) > 0.22) {
      c.r = sample_bg(p + n * shift * (1.0 + disp), blur).r;
      c.g = sample_bg(p + n * shift, blur).g;
      c.b = sample_bg(p + n * shift * (1.0 - disp), blur).b;
    } else {
      c = sample_bg(p + n * shift, blur);
    }

    float lum = luma(c);
    c = clamp(vec3(tone(lum, faceLo, faceHi, faceSlope)) + (c - vec3(lum)) * sat, 0.0, 1.0);

    // Subtle theme tint infusion for text readability (stronger bright lift on light themes)
    float effectiveTint = mix(uTintMix * 2.15, uTintMix, uDark);
    c = mix(c, uTint, clamp(effectiveTint, 0.0, 0.68));

    // Directional inner depth shading & opposite-side refracted bounce
    float body = max(min(min(halfSize.x, halfSize.y) * 0.9, 44.0 * ppp), 1.0);
    float e = 1.0 - smoothstep(0.0, body, depth);
    c *= 1.0 - innerShadow * e * e * nearL;
    c = mix(c, vec3(1.0), innerGlow * mix(0.24, 0.14, uDark) * e * e * farL * uInvertReflect);

    // iOS 27 edge_sides specular rim: crisp top/bottom light, soft corners, clean sides
    float line = gauss(depth / max(rimWidth, 0.9));
    float level = mix(0.18, 1.0, n.y * n.y);
    float topBias = mix(0.62, 1.15, clamp(-n.y * 0.5 + 0.5, 0.0, 1.0));
    float byLevel = level * topBias * (line + innerGlow * 0.52 * exp(-depth / max(3.2 * ppp, 1.0)));
    float added = rim * byLevel * mix(0.72, 0.64, uDark);
    vec3 rimTint = mix(vec3(1.0), min(vibrance(c, 1.5) * 1.4 + 0.14, vec3(1.0)), 0.32);
    c = min(c + rimTint * added, vec3(1.0));

    // Active/hovered result liquid glass pill composited inside the panel
    if (uHasPill > 0 && d < 0.0) {
      vec3 pf = sd_squircle(p - uPillRect.xy, uPillRect.zw, uPillCorner.xy, uPillCorner.z);
      float pd = pf.x;
      vec2 pn = pf.yz;
      float pcov = edge_aa(pd);
      if (pcov > 0.0) {
        float pdepth = max(-pd, 0.0);
        float pshift = -9.5 * uRefract * uInvertReflect * ppp * bevel(pdepth / max(9.0 * ppp, 1.0));
        float pblur = uBlurScale > 0.001 ? max(blur * 0.55, 1.2 * ppp) : 0.0;
        vec3 pc = sample_bg(p + pn * pshift, pblur);
        float plum = luma(pc);
        pc = clamp(vec3(tone(plum, mix(0.80, 0.16, uDark), mix(1.0, 0.62, uDark), mix(0.24, 0.88, uDark)))
             + (pc - vec3(plum)) * 1.25, 0.0, 1.0);
        pc = mix(pc, mix(uTint, uAccent, mix(0.28, 0.42, uDark)), uPillGlow.w);

        // Specular top/bottom rim on the active pill
        float pline = gauss(pdepth / max(0.85 * ppp, 0.8));
        float plevel = mix(0.15, 1.0, pn.y * pn.y);
        pc = min(pc + vec3(1.0) * (0.34 * plevel * pline * mix(0.45, 0.72, uDark)), vec3(1.0));

        // Reactive pointer exposure glow strictly inside the active pill
        if (uPillGlow.z > 0.004) {
          float gr = max(max(uPillRect.z, uPillRect.w) * 1.25, 42.0 * ppp);
          vec2 gq = (p - uPillGlow.xy) / gr;
          float gw = uPillGlow.z * (0.24 + 0.76 * exp(-dot(gq, gq) * 1.8));
          pc = clamp((1.0 + gw * 0.48) * (pc + 0.28 * gw * (pc - vec3(luma(pc)))), 0.0, 1.0);
        }
        c = mix(c, pc, pcov * 0.56);
      }
    }

    outCol = vec4(clamp(c, 0.0, 1.0) * cov, cov) + under * (1.0 - cov);
  }
  return outCol * uOpacity;
}

void main() {
  vec2 p = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
  fragColor = shadePanel(p);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function parseCssColor(raw, fallback) {
  const value = (raw || "").trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const h = hex[1].length === 3
      ? hex[1].split("").map(ch => ch + ch).join("")
      : hex[1];
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(value);
  if (rgb) {
    return [
      Math.min(1, Number(rgb[1]) / 255),
      Math.min(1, Number(rgb[2]) / 255),
      Math.min(1, Number(rgb[3]) / 255),
    ];
  }
  return fallback;
}

function resolveCorner(radiusCss, width, height, dpr) {
  const minSide = Math.min(width, height);
  if (radiusCss >= minSide * 0.45) {
    const half = minSide * 0.5;
    const k = Math.min(1, Math.max(0, Math.max(width, height) / Math.max(minSide, 1) - 1) / 0.3);
    return [
      (half + (Math.min(half * 1.16, width * 0.5) - half) * k) * dpr,
      half * dpr,
      2.0 + 0.18 * k,
    ];
  }
  const r = Math.min(radiusCss, minSide * 0.5);
  const want = r * 1.32;
  const k = Math.min(1, Math.max(0, (minSide * 0.5 - r) / Math.max(want - r, 0.01)));
  const ext = (r + (want - r) * k) * dpr;
  return [ext, ext, 2.0 + 0.83 * k];
}

export function createSearchGlass(win, canvas, panelEl, getActiveRow) {
  let gl = null;
  let downProg = null;
  let glassProg = null;
  let vao = null;
  let mips = [];
  let fbos = [];
  let locs = null;
  let mipDims = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let hasBackdrop = false;
  let warmed = false;
  let preloading = null;
  let running = false;
  let rafId = 0;
  let lastTime = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerInsidePill = false;

  const panelCx = new Spring(0);
  const panelCy = new Spring(0);
  const panelHw = new Spring(0);
  const panelHh = new Spring(0);
  const pillCx = new Spring(0);
  const pillCy = new Spring(0);
  const pillHw = new Spring(0);
  const pillHh = new Spring(0);
  const pillGlow = new Spring(0);
  let pillInitialized = false;

  let config = {
    glassMaterial: "regular",
    glassBlur: 55,
    glassRefraction: 68,
    glassInvertedReflections: true,
    reactiveGlass: true,
  };
  let darkScheme = true;
  let tintRgb = [0.09, 0.12, 0.2];
  let accentRgb = [0.85, 0.6, 0.39];

  function ensureGL() {
    if (gl) return true;
    gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return false;

    downProg = linkProgram(gl, FULLSCREEN_VS, DOWNSAMPLE_FS);
    glassProg = linkProgram(gl, FULLSCREEN_VS, GLASS_FS);
    if (!downProg || !glassProg) {
      gl = null;
      return false;
    }

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    mips = [];
    fbos = [null];
    for (let i = 0; i < 5; i++) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      mips.push(tex);
      if (i > 0) {
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        fbos.push(fbo);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    locs = {
      downSrc: gl.getUniformLocation(downProg, "uSrc"),
      downTexel: gl.getUniformLocation(downProg, "uTexel"),
      mips: [0, 1, 2, 3, 4].map(i => gl.getUniformLocation(glassProg, `uMip${i}`)),
      size: gl.getUniformLocation(glassProg, "uSize"),
      ppp: gl.getUniformLocation(glassProg, "uPpp"),
      dark: gl.getUniformLocation(glassProg, "uDark"),
      light: gl.getUniformLocation(glassProg, "uLight"),
      tint: gl.getUniformLocation(glassProg, "uTint"),
      tintMix: gl.getUniformLocation(glassProg, "uTintMix"),
      blurScale: gl.getUniformLocation(glassProg, "uBlurScale"),
      refract: gl.getUniformLocation(glassProg, "uRefract"),
      invertReflect: gl.getUniformLocation(glassProg, "uInvertReflect"),
      matMode: gl.getUniformLocation(glassProg, "uMatMode"),
      opacity: gl.getUniformLocation(glassProg, "uOpacity"),
      panelRect: gl.getUniformLocation(glassProg, "uPanelRect"),
      panelCorner: gl.getUniformLocation(glassProg, "uPanelCorner"),
      hasPill: gl.getUniformLocation(glassProg, "uHasPill"),
      pillRect: gl.getUniformLocation(glassProg, "uPillRect"),
      pillCorner: gl.getUniformLocation(glassProg, "uPillCorner"),
      pillGlow: gl.getUniformLocation(glassProg, "uPillGlow"),
      accent: gl.getUniformLocation(glassProg, "uAccent"),
    };
    return true;
  }

  function resize(force = false) {
    if (!gl) return;
    dpr = Math.min(win.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round((win.innerWidth || 1280) * dpr));
    const h = Math.max(2, Math.round((win.innerHeight || 800) * dpr));
    if (!force && w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    mipDims = [];
    let mw = w;
    let mh = h;
    for (let i = 0; i < 5; i++) {
      mipDims.push([mw, mh]);
      gl.bindTexture(gl.TEXTURE_2D, mips[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
    }
  }

  function syncThemeTokens() {
    const cs = win.getComputedStyle(win.document.documentElement);
    const scheme = cs.colorScheme || "";
    const canvasRgb = parseCssColor(cs.getPropertyValue("--cuqui-canvas"), null);
    if (canvasRgb) {
      const lum = canvasRgb[0] * 0.299 + canvasRgb[1] * 0.587 + canvasRgb[2] * 0.114;
      darkScheme = lum < 0.5;
    } else {
      darkScheme = !scheme.includes("light") || scheme.includes("dark");
    }
    tintRgb = parseCssColor(
      cs.getPropertyValue("--cuqui-elevated-bg") || cs.getPropertyValue("--cuqui-canvas-mid"),
      darkScheme ? [0.09, 0.12, 0.19] : [0.98, 0.98, 0.99]
    );
    accentRgb = parseCssColor(
      cs.getPropertyValue("--cuqui-accent"),
      [0.85, 0.60, 0.39]
    );
  }

  function buildPyramid(bitmap) {
    if (!gl || !bitmap) return false;
    resize();
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mips[0]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);

    // Run 5-level tent-filter blur pyramid once per snapshot!
    gl.useProgram(downProg);
    gl.uniform1i(locs.downSrc, 0);
    for (let i = 1; i < 5; i++) {
      const [pw, ph] = mipDims[i - 1];
      const [cw, ch] = mipDims[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[i]);
      gl.viewport(0, 0, cw, ch);
      gl.bindTexture(gl.TEXTURE_2D, mips[i - 1]);
      gl.uniform2f(locs.downTexel, 1 / pw, 1 / ph);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    hasBackdrop = true;
    return true;
  }

  async function captureBackdrop() {
    if (!ensureGL()) return false;
    syncThemeTokens();
    const w = Math.max(2, Math.round(win.innerWidth || 1280));
    const h = Math.max(2, Math.round(win.innerHeight || 800));
    const clearColor = win.getComputedStyle(win.document.documentElement)
      .getPropertyValue("--cuqui-canvas").trim() || "#0b1120";
    const scale = Math.min(win.devicePixelRatio || 1, 1.5);
    let snapshot = null;
    try {
      const global = win.browsingContext?.currentWindowGlobal;
      if (!global?.drawSnapshot) return false;
      snapshot = await global.drawSnapshot(new win.DOMRect(0, 0, w, h), scale, clearColor);
      if (!snapshot || win.closed) return false;
      return buildPyramid(snapshot);
    } catch {
      return false;
    } finally {
      try { snapshot?.close?.(); } catch {}
    }
  }

  let panelRadius = 22;
  let animUntil = 0;

  function renderFrame(now) {
    if (!running || !gl || !hasBackdrop || win.closed) {
      rafId = 0;
      return;
    }
    rafId = win.requestAnimationFrame(renderFrame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const rect = panelEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    let opacity = 1;
    if (now < animUntil || panelEl.parentElement?.hasAttribute("data-closing")) {
      const parsedOpacity = parseFloat(win.getComputedStyle(panelEl).opacity);
      opacity = Number.isFinite(parsedOpacity) ? Math.max(0, Math.min(1, parsedOpacity)) : 1;
    }

    const targetCx = (rect.left + rect.width * 0.5) * dpr;
    const targetCy = (rect.top + rect.height * 0.5) * dpr;
    const targetHw = rect.width * 0.5 * dpr;
    const targetHh = rect.height * 0.5 * dpr;

    if (panelHw.value < 1) {
      panelCx.reset(targetCx);
      panelCy.reset(targetCy);
      panelHw.reset(targetHw);
      panelHh.reset(targetHh);
    } else {
      panelCx.step(targetCx, TUNING_SNAP, dt);
      panelCy.step(targetCy, TUNING_SNAP, dt);
      panelHw.step(targetHw, TUNING_SNAP, dt);
      panelHh.step(targetHh, TUNING_SNAP, dt);
    }

    const [prx, pry, ppow] = resolveCorner(panelRadius, (panelHw.value * 2) / dpr, (panelHh.value * 2) / dpr, dpr);

    // Optional reactive liquid glass pill behind the active result row
    const activeRow = config.reactiveGlass ? getActiveRow?.() : null;
    let hasPill = 0;
    let rrx = 12, rry = 12, rpow = 2.4;
    if (activeRow) {
      const rr = activeRow.getBoundingClientRect();
      const clipped = rr.height > 4 && rr.top >= rect.top + 38 && rr.bottom <= rect.bottom - 8;
      if (clipped) {
        hasPill = 1;
        const rcx = (rr.left + rr.width * 0.5) * dpr;
        const rcy = (rr.top + rr.height * 0.5) * dpr;
        const rhw = rr.width * 0.5 * dpr;
        const rhh = rr.height * 0.5 * dpr;
        if (!pillInitialized) {
          pillCx.reset(rcx);
          pillCy.reset(rcy);
          pillHw.reset(rhw);
          pillHh.reset(rhh);
          pillInitialized = true;
        } else {
          pillCx.step(rcx, TUNING_PILL, dt);
          pillCy.step(rcy, TUNING_PILL, dt);
          pillHw.step(rhw, TUNING_PILL, dt);
          pillHh.step(rhh, TUNING_PILL, dt);
        }
        [rrx, rry, rpow] = resolveCorner(12, (pillHw.value * 2) / dpr, (pillHh.value * 2) / dpr, dpr);
        pillGlow.step(pointerInsidePill ? 1 : 0.25, TUNING_PRESS, dt);
      } else {
        pillGlow.step(0, TUNING_PRESS, dt);
      }
    } else {
      pillInitialized = false;
      pillGlow.step(0, TUNING_PRESS, dt);
    }

    const matMode = config.glassMaterial === "clear" ? 0 : config.glassMaterial === "frosted" ? 2 : 1;
    const tintMix = matMode === 0 ? 0.08 : matMode === 2 ? 0.34 : 0.18;
    const blurScale = Math.max(0, (config.glassBlur ?? 55) / 55);
    const refractScale = Math.max(0, (config.glassRefraction ?? 68) / 68);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(glassProg);
    gl.bindVertexArray(vao);
    for (let i = 0; i < 5; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, mips[i]);
      gl.uniform1i(locs.mips[i], i);
    }
    gl.uniform2f(locs.size, width, height);
    gl.uniform1f(locs.ppp, dpr);
    gl.uniform1f(locs.dark, darkScheme ? 1.0 : 0.0);
    gl.uniform2f(locs.light, -0.45, -0.89);
    gl.uniform3f(locs.tint, tintRgb[0], tintRgb[1], tintRgb[2]);
    gl.uniform1f(locs.tintMix, tintMix);
    gl.uniform1f(locs.blurScale, blurScale);
    gl.uniform1f(locs.refract, refractScale);
    gl.uniform1f(locs.invertReflect, config.glassInvertedReflections === false ? 0.0 : 1.0);
    gl.uniform1f(locs.matMode, matMode);
    gl.uniform1f(locs.opacity, opacity);
    gl.uniform4f(locs.panelRect, panelCx.value, panelCy.value, panelHw.value, panelHh.value);
    gl.uniform3f(locs.panelCorner, prx, pry, ppow);
    gl.uniform1i(locs.hasPill, hasPill);
    gl.uniform4f(locs.pillRect, pillCx.value, pillCy.value, pillHw.value, pillHh.value);
    gl.uniform3f(locs.pillCorner, rrx, rry, rpow);
    gl.uniform4f(locs.pillGlow, pointerX * dpr, pointerY * dpr, pillGlow.value, darkScheme ? 0.32 : 0.24);
    gl.uniform3f(locs.accent, accentRgb[0], accentRgb[1], accentRgb[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    setConfig(next) {
      config = { ...config, ...next };
      syncThemeTokens();
    },
    setPointer(clientX, clientY, insideRow) {
      pointerX = clientX;
      pointerY = clientY;
      pointerInsidePill = Boolean(insideRow);
    },
    getStatus() {
      if (warmed && gl) return "ready";
      if (preloading) return "preloading";
      return "idle";
    },
    preload() {
      if (warmed && gl) return Promise.resolve("ready");
      if (preloading) return preloading;
      preloading = new Promise(resolve => {
        win.requestAnimationFrame(() => {
          win.setTimeout(() => {
            try {
              if (win.closed || !ensureGL()) {
                preloading = null;
                resolve("unsupported");
                return;
              }
              syncThemeTokens();
              // Allocate minimal scratch mips and run a 1-frame warm-up draw so
              // ANGLE / D3D11 compiles & caches both shader programs up front.
              if (width === 0 || height === 0) {
                canvas.width = 16;
                canvas.height = 16;
                for (let i = 0; i < 5; i++) {
                  const s = Math.max(2, 16 >> i);
                  gl.bindTexture(gl.TEXTURE_2D, mips[i]);
                  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, s, s, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                }
              }
              gl.bindVertexArray(vao);
              gl.useProgram(downProg);
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, mips[0]);
              gl.uniform1i(locs.downSrc, 0);
              gl.uniform2f(locs.downTexel, 1 / 16, 1 / 16);
              gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[1]);
              gl.viewport(0, 0, 8, 8);
              gl.drawArrays(gl.TRIANGLES, 0, 3);

              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              gl.viewport(0, 0, canvas.width || 16, canvas.height || 16);
              gl.useProgram(glassProg);
              for (let i = 0; i < 5; i++) {
                gl.activeTexture(gl.TEXTURE0 + i);
                gl.bindTexture(gl.TEXTURE_2D, mips[i]);
                gl.uniform1i(locs.mips[i], i);
              }
              gl.uniform2f(locs.size, canvas.width || 16, canvas.height || 16);
              gl.uniform1f(locs.ppp, 1);
              gl.uniform1f(locs.dark, 1);
              gl.uniform2f(locs.light, -0.45, -0.89);
              gl.uniform3f(locs.tint, 0.1, 0.12, 0.18);
              gl.uniform1f(locs.tintMix, 0.18);
              gl.uniform1f(locs.blurScale, 1);
              gl.uniform1f(locs.refract, 1);
              gl.uniform1f(locs.invertReflect, 1);
              gl.uniform1f(locs.matMode, 1);
              gl.uniform1f(locs.opacity, 0);
              gl.uniform4f(locs.panelRect, 8, 8, 4, 4);
              gl.uniform3f(locs.panelCorner, 2, 2, 2.4);
              gl.uniform1i(locs.hasPill, 0);
              gl.uniform4f(locs.pillRect, 0, 0, 1, 1);
              gl.uniform3f(locs.pillCorner, 1, 1, 2);
              gl.uniform4f(locs.pillGlow, 0, 0, 0, 0);
              gl.uniform3f(locs.accent, 0.85, 0.6, 0.39);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
              gl.clearColor(0, 0, 0, 0);
              gl.clear(gl.COLOR_BUFFER_BIT);
              gl.flush();
              // Reset dimensions so first real open resizes cleanly to viewport
              width = 0;
              height = 0;
              warmed = true;
              preloading = null;
              resolve("ready");
            } catch {
              preloading = null;
              resolve("unsupported");
            }
          }, 16);
        });
      });
      return preloading;
    },
    async prepare() {
      panelHw.reset(0);
      pillInitialized = false;
      const ok = await captureBackdrop();
      if (ok) warmed = true;
      return ok;
    },
    start() {
      if (!hasBackdrop || !gl) return false;
      panelRadius = parseFloat(win.getComputedStyle(panelEl).borderTopLeftRadius) || 22;
      animUntil = win.performance.now() + 340;
      running = true;
      lastTime = win.performance.now();
      if (!rafId) rafId = win.requestAnimationFrame(renderFrame);
      return true;
    },
    stop() {
      running = false;
      if (rafId) {
        win.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      hasBackdrop = false;
      panelHw.reset(0);
      pillInitialized = false;
      if (gl) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width || 2, height || 2);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
  };
}
