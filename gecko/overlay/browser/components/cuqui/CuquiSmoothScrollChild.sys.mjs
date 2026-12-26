/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. https://mozilla.org/MPL/2.0/ */

// Frame-rate-independent exponential-damped inertia scrolling (Lenis-style feel)
// injected safely when the user opts in via Settings -> Tweaks.

const GLIDE_PRESETS = {
  slow: { damping: 8.5, wheelGain: 1.15 },
  medium: { damping: 4.6, wheelGain: 1.45 },
  long: { damping: 2.4, wheelGain: 1.75 },
};
const DEFAULT_DAMPING = GLIDE_PRESETS.medium.damping;
const STOP_EPSILON = 0.15;
const DEFAULT_WHEEL_GAIN = GLIDE_PRESETS.medium.wheelGain;
const LINE_HEIGHT = 40;
const CANCEL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

export function resolveGlidePreset(glide) {
  return GLIDE_PRESETS[glide] || GLIDE_PRESETS.medium;
}

export function normalizeWheelDelta(delta, deltaMode, lineHeight = LINE_HEIGHT, pageSize = 720, wheelGain = DEFAULT_WHEEL_GAIN) {
  if (!Number.isFinite(delta) || delta === 0) return 0;
  if (deltaMode === 1) return delta * lineHeight * wheelGain; // DOM_DELTA_LINE
  if (deltaMode === 2) return delta * pageSize * 0.9; // DOM_DELTA_PAGE
  return delta * wheelGain; // DOM_DELTA_PIXEL
}

export function stepInertia(current, target, dtSeconds, damping = DEFAULT_DAMPING) {
  const dt = Math.min(Math.max(dtSeconds, 0.001), 0.05);
  const diff = target - current;
  if (Math.abs(diff) <= STOP_EPSILON) {
    return { value: target, done: true };
  }
  const alpha = 1 - Math.exp(-damping * dt);
  const next = current + diff * alpha;
  if (Math.abs(target - next) <= STOP_EPSILON) {
    return { value: target, done: true };
  }
  return { value: next, done: false };
}

function isScrollableOverflow(value) {
  return value === "auto" || value === "scroll" || value === "overlay";
}

export class CuquiSmoothScrollChild extends JSWindowActorChild {
  visible = false;
  enabled = false;
  preset = GLIDE_PRESETS.medium;
  rafId = 0;
  lastTime = 0;
  animations = new Map();

  requested = false;

  handleEvent(event) {
    if (!event.isTrusted) return;
    if (event.type === "pagehide") {
      this.visible = false;
      this.requested = false;
      this.stop();
    } else if (event.type === "pageshow") {
      this.visible = true;
      this.requested = true;
      this.sendAsyncMessage("CuquiSmoothScroll:Read");
    } else if (event.type === "wheel" && !this.requested) {
      // Wake up tabs that were already open before the actor registered.
      this.visible = true;
      this.requested = true;
      this.sendAsyncMessage("CuquiSmoothScroll:Read");
    }
  }

  receiveMessage({ name, data }) {
    if (name !== "CuquiSmoothScroll:State") return;
    const isEnabled = typeof data === "boolean" ? data : data?.enabled === true;
    this.preset = resolveGlidePreset(typeof data === "object" ? data?.glide : "medium");
    this.stop();
    if (!isEnabled) return;
    const win = this.contentWindow;
    if (!win || win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return;
    }
    this.visible = true;
    this.enabled = true;
    win.addEventListener("wheel", this.onWheel, { passive: false, capture: true });
    win.addEventListener("pointerdown", this.onInterrupt, { passive: true, capture: true });
    win.addEventListener("keydown", this.onKeyDown, { passive: true, capture: true });
    win.addEventListener("resize", this.onInterrupt, { passive: true });
  }

  isDocumentScroller(el) {
    const doc = this.document;
    return el === doc?.scrollingElement || el === doc?.documentElement || el === doc?.body;
  }

  canScrollAxis(el, axis, delta) {
    if (!el) return false;
    const isRoot = this.isDocumentScroller(el);
    if (!isRoot) {
      const style = this.contentWindow?.getComputedStyle?.(el);
      if (!style) return false;
      const overflow = axis === "y" ? style.overflowY : style.overflowX;
      if (!isScrollableOverflow(overflow)) return false;
    }
    const max = axis === "y"
      ? el.scrollHeight - (isRoot ? this.contentWindow.innerHeight : el.clientHeight)
      : el.scrollWidth - (isRoot ? this.contentWindow.innerWidth : el.clientWidth);
    if (max <= 1) return false;
    const pos = axis === "y" ? el.scrollTop : el.scrollLeft;
    if (delta < 0 && pos <= 0.5) return false;
    if (delta > 0 && pos >= max - 0.5) return false;
    return true;
  }

  findScroller(event, dx, dy) {
    const doc = this.document;
    const root = doc?.scrollingElement || doc?.documentElement;
    if (!root) return null;
    const path = event.composedPath?.() || [];
    for (const node of path) {
      if (!node || node.nodeType !== 1) continue;
      const tag = node.localName;
      if (tag === "select" || tag === "option") return null;
      if (tag === "input" && node.type === "number") return null;
      if (node === doc.documentElement || node === doc.body) break;
      const canY = dy !== 0 && this.canScrollAxis(node, "y", dy);
      const canX = dx !== 0 && this.canScrollAxis(node, "x", dx);
      if (canY || canX) return node;
    }
    const rootCanY = dy !== 0 && this.canScrollAxis(root, "y", dy);
    const rootCanX = dx !== 0 && this.canScrollAxis(root, "x", dx);
    return rootCanY || rootCanX ? root : null;
  }

  onWheel = (event) => {
    if (!this.enabled || !event.isTrusted || event.defaultPrevented || !event.cancelable) {
      return;
    }
    // Preserve zoom (Ctrl/Meta+wheel) and browser history gestures (Alt+wheel).
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const win = this.contentWindow;
    if (!win) return;

    let rawX = event.deltaX;
    let rawY = event.deltaY;
    if (event.shiftKey && rawX === 0 && rawY !== 0) {
      rawX = rawY;
      rawY = 0;
    }

    const dx = normalizeWheelDelta(rawX, event.deltaMode, LINE_HEIGHT, win.innerWidth, this.preset.wheelGain);
    const dy = normalizeWheelDelta(rawY, event.deltaMode, LINE_HEIGHT, win.innerHeight, this.preset.wheelGain);
    if (dx === 0 && dy === 0) return;

    const scroller = this.findScroller(event, dx, dy);
    if (!scroller) return;

    event.preventDefault();

    const isRoot = this.isDocumentScroller(scroller);
    const maxX = Math.max(0, scroller.scrollWidth - (isRoot ? win.innerWidth : scroller.clientWidth));
    const maxY = Math.max(0, scroller.scrollHeight - (isRoot ? win.innerHeight : scroller.clientHeight));

    let state = this.animations.get(scroller);
    if (!state) {
      const startX = isRoot ? win.scrollX : scroller.scrollLeft;
      const startY = isRoot ? win.scrollY : scroller.scrollTop;
      state = {
        curX: startX,
        curY: startY,
        targetX: startX,
        targetY: startY,
        maxX,
        maxY,
        isRoot,
      };
      this.animations.set(scroller, state);
    } else {
      state.maxX = maxX;
      state.maxY = maxY;
      // If user dragged the scrollbar or site scrolled programmatically, resync
      const actualX = isRoot ? win.scrollX : scroller.scrollLeft;
      const actualY = isRoot ? win.scrollY : scroller.scrollTop;
      if (Math.abs(actualX - state.curX) > 48) {
        state.curX = actualX;
        state.targetX = actualX;
      }
      if (Math.abs(actualY - state.curY) > 48) {
        state.curY = actualY;
        state.targetY = actualY;
      }
    }

    state.targetX = Math.max(0, Math.min(maxX, state.targetX + dx));
    state.targetY = Math.max(0, Math.min(maxY, state.targetY + dy));

    if (!this.rafId) {
      this.lastTime = win.performance.now();
      this.rafId = win.requestAnimationFrame(this.tick);
    }
  };

  tick = (now) => {
    this.rafId = 0;
    const win = this.contentWindow;
    if (!this.enabled || !win || this.animations.size === 0) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    for (const [el, state] of this.animations) {
      if (!el.isConnected) {
        this.animations.delete(el);
        continue;
      }
      const nextX = stepInertia(state.curX, state.targetX, dt, this.preset.damping);
      const nextY = stepInertia(state.curY, state.targetY, dt, this.preset.damping);
      state.curX = nextX.value;
      state.curY = nextY.value;

      if (state.isRoot) {
        win.scrollTo({ left: nextX.value, top: nextY.value, behavior: "instant" });
      } else {
        el.scrollTo({ left: nextX.value, top: nextY.value, behavior: "instant" });
      }

      if (nextX.done && nextY.done) {
        this.animations.delete(el);
      }
    }

    if (this.animations.size > 0 && this.enabled) {
      this.rafId = win.requestAnimationFrame(this.tick);
    }
  };

  onKeyDown = (event) => {
    if (CANCEL_KEYS.has(event.key)) {
      this.onInterrupt();
    }
  };

  onInterrupt = () => {
    this.animations.clear();
    if (this.rafId && this.contentWindow) {
      this.contentWindow.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  };

  stop() {
    this.enabled = false;
    this.onInterrupt();
    const win = this.contentWindow;
    if (win) {
      try {
        win.removeEventListener("wheel", this.onWheel, true);
        win.removeEventListener("pointerdown", this.onInterrupt, true);
        win.removeEventListener("keydown", this.onKeyDown, true);
        win.removeEventListener("resize", this.onInterrupt);
      } catch {}
    }
  }

  didDestroy() {
    this.stop();
  }
}
