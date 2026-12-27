/* Compositor-anchored WebGL2 overlay enhancer for bilalgursen/liquid-glass switches
 * and sliders. Anchors canvases directly inside each scrolling content container
 * (.preferences-body / .home-panel / .start-page) so they scroll 1:1 on the GPU
 * compositor with ZERO scroll lag and zero React DOM reparenting. */

import { drawTrack, scaleOptics } from './draw';
import {
  pressedLens,
  saturate,
  sliderOptics,
  SMOOTH_PRESS_OMEGA,
  SMOOTH_SLIDE_OMEGA,
  stepSmooth,
  type SmoothState,
} from './physics';
import { getGlassRuntime, type GlassViewHandle, type GlassViewSpec } from './runtime';

// bilalgursen/liquid-glass Switch proportions (iOS-calibrated).
const SW_TRACK = { w: 137, h: 60 };
const SW_KNOB = { w: 81, h: 51 };
const SW_PAD = (SW_TRACK.h - SW_KNOB.h) / 2;
const SW_MARGIN = { x: 42, top: 32, bottom: 64 };
const SW_HEIGHT_PX = 26;
const SW_LENS_SCALE = 1.34;

// bilalgursen/liquid-glass RangeSlider proportions.
const SL_TRACK = 32;
const SL_LENS = { w: 245, h: 120 };
const SL_REST = { w: 132, h: 68 };
const SL_SCALE = 0.66;
const SL_MARGIN = { x: 52, top: 44, bottom: 88 };
const SL_TRACK_PX = 10;

type ControlBinding = {
  host: HTMLElement;
  syncRect: () => void;
  invalidate: () => void;
  dispose: () => void;
};

function readAccentHex(): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim();
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw) ? raw : '#3291FF';
}

function positionCanvasInAnchor(
  input: HTMLInputElement,
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  offsetLeft: number,
  offsetTop: number,
  canvasW: number,
  canvasH: number,
) {
  const rect = input.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) {
    canvas.style.opacity = '0';
    return rect;
  }
  const hostRect = host.getBoundingClientRect();
  const relLeft = rect.left - hostRect.left + host.scrollLeft - host.clientLeft + offsetLeft;
  const relTop =
    rect.top - hostRect.top + host.scrollTop - host.clientTop + rect.height / 2 + offsetTop;
  canvas.style.transform = `translate3d(${relLeft.toFixed(2)}px, ${relTop.toFixed(2)}px, 0)`;
  canvas.style.width = `${canvasW}px`;
  canvas.style.height = `${canvasH}px`;
  canvas.style.opacity = input.disabled ? '0.45' : '1';
  return rect;
}

function attachSwitch(
  input: HTMLInputElement,
  host: HTMLElement,
  anchor: HTMLDivElement,
  onLayoutMaybeChanged: () => void,
): ControlBinding {
  const unit = SW_HEIGHT_PX / SW_TRACK.h;
  const w = SW_TRACK.w * unit;
  const h = SW_TRACK.h * unit;
  const travel = SW_TRACK.w - SW_KNOB.w - SW_PAD * 2;
  const canvasW = (SW_TRACK.w + SW_MARGIN.x * 2) * unit;
  const canvasH = (SW_TRACK.h + SW_MARGIN.top + SW_MARGIN.bottom) * unit;

  const canvas = document.createElement('canvas');
  canvas.className = 'lg-webgl-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  anchor.appendChild(canvas);
  input.setAttribute('data-lg-webgl', 'loading');

  const syncRect = () => {
    positionCanvasInAnchor(
      input,
      host,
      canvas,
      -SW_MARGIN.x * unit,
      -(SW_MARGIN.top + SW_TRACK.h / 2) * unit,
      canvasW,
      canvasH,
    );
  };
  syncRect();

  const sim = {
    pos: { x: input.checked ? 1 : 0, v: 0 } as SmoothState,
    press: { x: 0, v: 0 } as SmoothState,
    pressed: false,
  };

  let handle: GlassViewHandle | null = null;
  let disposed = false;

  const spec = (): GlassViewSpec => ({
    width: canvasW,
    height: canvasH,
    unit,
    cursorLight: true,
    step(dt, reduced) {
      const target = input.checked ? 1 : 0;
      if (reduced) {
        sim.pos = { x: target, v: 0 };
        sim.press = { x: sim.pressed ? 1 : 0, v: 0 };
        return false;
      }
      const travelling = Math.abs(sim.pos.x - target) > 0.05;
      const a = stepSmooth(sim.pos, target, SMOOTH_SLIDE_OMEGA, dt);
      const b = stepSmooth(sim.press, sim.pressed || travelling ? 1 : 0, SMOOTH_PRESS_OMEGA, dt);
      return a || b;
    },
    draw(_bg, _fg, tokens, _theme, paint) {
      paint(drawTrack, {
        x: SW_MARGIN.x * unit,
        y: (SW_MARGIN.top + SW_TRACK.h / 2) * unit,
        length: w,
        height: h,
        fillEnd: (SW_MARGIN.x + SW_TRACK.w) * unit,
        track: tokens.track,
        accent: '#30c46c',
        fillOpacity: saturate(sim.pos.x),
      });
      const k = (SW_KNOB.h * SW_LENS_SCALE) / 120;
      const o = { ...scaleOptics(sliderOptics, k), refraction: 24, cornerRadius: 999 };
      const lens = pressedLens(
        sim.press.x,
        SW_KNOB,
        { w: SW_KNOB.w * SW_LENS_SCALE, h: SW_KNOB.h * SW_LENS_SCALE },
        1,
        o,
      );
      return {
        ...lens,
        x: SW_MARGIN.x + SW_PAD + SW_KNOB.w / 2 + sim.pos.x * travel,
        y: SW_MARGIN.top + SW_TRACK.h / 2,
        stretchX: 1,
        stretchY: 1,
        shiftX: 0,
        frostCenter: '#f2f4f8',
        frostEdge: '#dadfe8',
      };
    },
  });

  const onDown = () => {
    if (input.disabled) return;
    sim.pressed = true;
    handle?.invalidate();
  };
  const onUp = () => {
    if (!sim.pressed) return;
    sim.pressed = false;
    handle?.invalidate();
  };
  const onChange = () => {
    syncRect();
    onLayoutMaybeChanged();
    handle?.invalidate();
  };

  input.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  input.addEventListener('change', onChange);

  const attrObs = new MutationObserver(() => {
    syncRect();
    handle?.invalidate();
  });
  attrObs.observe(input, { attributes: true, attributeFilter: ['checked', 'disabled'] });

  void getGlassRuntime(spec())
    .then((rt) =>
      rt.createView(canvas, spec, (gone) => {
        if (disposed) return;
        canvas.style.visibility = gone ? 'hidden' : '';
        input.setAttribute('data-lg-webgl', gone ? 'failed' : 'ready');
      }),
    )
    .then((view) => {
      if (disposed) {
        view.dispose();
        return;
      }
      handle = view;
      input.setAttribute('data-lg-webgl', 'ready');
      syncRect();
    })
    .catch(() => {
      if (!disposed) {
        canvas.style.visibility = 'hidden';
        input.setAttribute('data-lg-webgl', 'failed');
      }
    });

  return {
    host,
    syncRect,
    invalidate: () => handle?.invalidate(),
    dispose: () => {
      disposed = true;
      attrObs.disconnect();
      input.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      input.removeEventListener('change', onChange);
      handle?.dispose();
      canvas.remove();
      input.removeAttribute('data-lg-webgl');
    },
  };
}

function attachSlider(
  input: HTMLInputElement,
  host: HTMLElement,
  anchor: HTMLDivElement,
): ControlBinding {
  const unit = SL_TRACK_PX / SL_TRACK;
  const held = { w: SL_LENS.w * SL_SCALE, h: SL_LENS.h * SL_SCALE };
  const optics = scaleOptics(sliderOptics, SL_SCALE);

  const readFraction = () => {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const val = Number(input.value || 0);
    return max > min ? saturate((val - min) / (max - min)) : 0;
  };

  const canvas = document.createElement('canvas');
  canvas.className = 'lg-webgl-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  anchor.appendChild(canvas);
  input.setAttribute('data-lg-webgl', 'loading');

  let handle: GlassViewHandle | null = null;
  let disposed = false;

  let areaW = Math.max(64, input.getBoundingClientRect().width || 120);
  const syncRect = () => {
    const measured = input.getBoundingClientRect().width;
    let widthChanged = false;
    if (measured > 20 && Math.abs(measured - areaW) > 0.5) {
      areaW = measured;
      widthChanged = true;
    }
    const canvasW = areaW + SL_MARGIN.x * 2 * unit;
    const canvasH = (SL_MARGIN.top + SL_MARGIN.bottom) * unit;
    positionCanvasInAnchor(
      input,
      host,
      canvas,
      -SL_MARGIN.x * unit,
      -SL_MARGIN.top * unit,
      canvasW,
      canvasH,
    );
    if (widthChanged) handle?.invalidate();
  };
  syncRect();

  const sim = {
    value: { x: readFraction(), v: 0 } as SmoothState,
    press: { x: 0, v: 0 } as SmoothState,
    stretch: 0,
    pressed: false,
  };

  const spec = (): GlassViewSpec => {
    const length = Math.max(areaW / unit, 1);
    const fraction = readFraction();
    return {
      width: areaW + SL_MARGIN.x * 2 * unit,
      height: (SL_MARGIN.top + SL_MARGIN.bottom) * unit,
      unit,
      cursorLight: true,
      step(dt, reduced) {
        const pressTarget = sim.pressed ? 1 : 0;
        if (reduced) {
          sim.value = { x: fraction, v: 0 };
          sim.press = { x: pressTarget, v: 0 };
          sim.stretch = 0;
          return false;
        }
        const moving = stepSmooth(sim.value, fraction, 28, dt);
        const speed = sim.value.v * length;
        const targetStretch = Math.max(-0.032, Math.min(0.032, speed * 2.2e-5));
        sim.stretch += (targetStretch - sim.stretch) * Math.min(1, dt * 16);
        const pressing = stepSmooth(sim.press, pressTarget, SMOOTH_PRESS_OMEGA, dt);
        return moving || pressing || Math.abs(sim.stretch) > 1e-4;
      },
      draw(_bg, _fg, tokens, _theme, paint) {
        const accent = readAccentHex();
        paint(drawTrack, {
          x: SL_MARGIN.x * unit,
          y: SL_MARGIN.top * unit,
          length: areaW,
          height: SL_TRACK * unit,
          fillEnd: (SL_MARGIN.x + sim.value.x * length) * unit,
          track: tokens.track,
          accent,
        });
        const lens = pressedLens(sim.press.x, SL_REST, held, 1, optics);
        const pc = saturate(sim.press.x);
        const inset = lens.hx * (1 - 0.36 * pc);
        const x = Math.min(length - inset, Math.max(inset, sim.value.x * length));
        return {
          ...lens,
          x: SL_MARGIN.x + x,
          y: SL_MARGIN.top,
          stretchX: 1 + Math.abs(sim.stretch),
          stretchY: 1 - Math.abs(sim.stretch) * 0.38,
          shiftX: sim.stretch * -42,
          frostCenter: '#f2f4f8',
          frostEdge: '#dadfe8',
        };
      },
    };
  };

  const onDown = () => {
    if (input.disabled) return;
    sim.pressed = true;
    handle?.invalidate();
  };
  const onUp = () => {
    if (!sim.pressed) return;
    sim.pressed = false;
    handle?.invalidate();
  };
  const onInput = () => {
    const pct = readFraction() * 100;
    input.style.setProperty('--slider-pct', `${pct.toFixed(2)}%`);
    handle?.invalidate();
  };

  const ro = new ResizeObserver(() => {
    syncRect();
    handle?.invalidate();
  });
  ro.observe(input);

  input.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  input.addEventListener('input', onInput);
  input.addEventListener('change', onInput);

  void getGlassRuntime(spec())
    .then((rt) =>
      rt.createView(canvas, spec, (gone) => {
        if (disposed) return;
        canvas.style.visibility = gone ? 'hidden' : '';
        input.setAttribute('data-lg-webgl', gone ? 'failed' : 'ready');
      }),
    )
    .then((view) => {
      if (disposed) {
        view.dispose();
        return;
      }
      handle = view;
      input.setAttribute('data-lg-webgl', 'ready');
      syncRect();
    })
    .catch(() => {
      if (!disposed) {
        canvas.style.visibility = 'hidden';
        input.setAttribute('data-lg-webgl', 'failed');
      }
    });

  return {
    host,
    syncRect,
    invalidate: () => handle?.invalidate(),
    dispose: () => {
      disposed = true;
      ro.disconnect();
      input.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      input.removeEventListener('input', onInput);
      input.removeEventListener('change', onInput);
      handle?.dispose();
      canvas.remove();
      input.removeAttribute('data-lg-webgl');
    },
  };
}

export function mountLiquidGlassControls(): () => void {
  const anchors = new Map<HTMLElement, HTMLDivElement>();
  const bindings = new Map<HTMLInputElement, ControlBinding>();
  const hostObservers = new Map<HTMLElement, ResizeObserver>();

  const syncAllRects = () => {
    for (const binding of bindings.values()) binding.syncRect();
  };

  const getAnchor = (host: HTMLElement): HTMLDivElement => {
    let anchor = anchors.get(host);
    if (anchor && anchor.isConnected) return anchor;
    anchor = document.createElement('div');
    anchor.className = 'lg-webgl-anchor';
    anchor.setAttribute('aria-hidden', 'true');
    host.appendChild(anchor);
    anchors.set(host, anchor);
    const ro = new ResizeObserver(scheduleRects);
    ro.observe(host);
    hostObservers.set(host, ro);
    return anchor;
  };

  const pruneAnchors = () => {
    const activeHosts = new Set<HTMLElement>();
    for (const binding of bindings.values()) activeHosts.add(binding.host);
    for (const [host, anchor] of anchors) {
      if (!host.isConnected || !activeHosts.has(host)) {
        hostObservers.get(host)?.disconnect();
        hostObservers.delete(host);
        anchor.remove();
        anchors.delete(host);
      }
    }
  };

  const scan = () => {
    const present = new Set<HTMLInputElement>();
    const inputs = document.querySelectorAll<HTMLInputElement>(
      ':is(.preferences, .home-panel, .qs-settings) input[type="checkbox"][role="switch"], input[type="range"]',
    );
    inputs.forEach((input) => {
      if (!input.isConnected) return;
      present.add(input);
      const existing = bindings.get(input);
      const host =
        input.closest<HTMLElement>('.preferences-body, .home-panel, .start-page') ?? document.body;
      if (existing && existing.host === host) {
        existing.syncRect();
        return;
      }
      if (existing) {
        existing.dispose();
        bindings.delete(input);
      }
      const anchor = getAnchor(host);
      const binding =
        input.type === 'range'
          ? attachSlider(input, host, anchor)
          : attachSwitch(input, host, anchor, scheduleRects);
      bindings.set(input, binding);
    });
    for (const [input, binding] of bindings) {
      if (!present.has(input) || !input.isConnected) {
        binding.dispose();
        bindings.delete(input);
      }
    }
    pruneAnchors();
  };

  let scanQueued = 0;
  const scheduleScan = () => {
    if (scanQueued) return;
    scanQueued = requestAnimationFrame(() => {
      scanQueued = 0;
      scan();
    });
  };

  let rectQueued = 0;
  const scheduleRects = () => {
    if (rectQueued) return;
    rectQueued = requestAnimationFrame(() => {
      rectQueued = 0;
      syncAllRects();
    });
  };

  scan();
  const observer = new MutationObserver((mutations) => {
    // Ignore mutations from our own anchor insertions/removals.
    const relevant = mutations.some((m) => {
      const target = m.target as HTMLElement | null;
      return !target?.closest?.('.lg-webgl-anchor');
    });
    if (relevant) scheduleScan();
  });
  const rootTarget = document.getElementById('root') ?? document.body;
  observer.observe(rootTarget, { childList: true, subtree: true });

  window.addEventListener('resize', scheduleRects, { passive: true });
  document.addEventListener('toggle', scheduleRects, true);
  document.addEventListener('transitionend', scheduleRects, true);
  let active = true;
  void document.fonts?.ready?.then(() => {
    if (active) scheduleRects();
  });

  return () => {
    active = false;
    if (scanQueued) cancelAnimationFrame(scanQueued);
    if (rectQueued) cancelAnimationFrame(rectQueued);
    observer.disconnect();
    window.removeEventListener('resize', scheduleRects);
    document.removeEventListener('toggle', scheduleRects, true);
    document.removeEventListener('transitionend', scheduleRects, true);
    for (const binding of bindings.values()) binding.dispose();
    bindings.clear();
    for (const ro of hostObservers.values()) ro.disconnect();
    hostObservers.clear();
    for (const anchor of anchors.values()) anchor.remove();
    anchors.clear();
  };
}
