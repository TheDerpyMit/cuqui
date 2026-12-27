/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CuquiNative } from "moz-src:///browser/components/cuqui/CuquiNative.sys.mjs";

const CHROME_BUTTON_SELECTOR =
  ".cuqui-icon-btn, .cuqui-space-bar, .tabbrowser-tab";
const GLASS_COMPONENT_SELECTOR =
  ".cuqui-icon-btn, .cuqui-space-bar, .tabbrowser-tab, #nav-bar .toolbarbutton-1, #TabsToolbar .toolbarbutton-1";

export function installLiquidGlass(win) {
  const doc = win.document;
  const root = doc.documentElement;
  const controller = new win.AbortController();
  const { signal } = controller;

  let rafId = 0;
  let pendingEvent = null;
  let activeEl = null;

  const isReactive = () =>
    root.hasAttribute("cuqui-pure-glass") &&
    root.hasAttribute("cuqui-reactive-glass") &&
    !root.hasAttribute("cuqui-lightweight") &&
    !root.hasAttribute("inFullscreen") &&
    !root.hasAttribute("inDOMFullscreen");

  function clearActiveEl() {
    if (activeEl) {
      activeEl.removeAttribute("data-lg-hover");
      activeEl.style.removeProperty("--lg-x");
      activeEl.style.removeProperty("--lg-y");
      activeEl.style.removeProperty("--lg-nx");
      activeEl.style.removeProperty("--lg-ny");
      activeEl = null;
    }
  }

  function clearAll() {
    if (rafId) {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    pendingEvent = null;
    clearActiveEl();
    CuquiNative.setBackdropPointer(win, 0, 0, false);
  }

  function flush() {
    rafId = 0;
    const ev = pendingEvent;
    pendingEvent = null;
    if (!ev || win.closed || !isReactive()) {
      clearAll();
      return;
    }

    const selector = root.hasAttribute("cuqui-glass-components")
      ? GLASS_COMPONENT_SELECTOR
      : CHROME_BUTTON_SELECTOR;
    const target = ev.target?.closest?.(selector) || null;
    if (target !== activeEl) {
      clearActiveEl();
      activeEl = target;
      if (activeEl) activeEl.setAttribute("data-lg-hover", "true");
    }
    if (activeEl) {
      const rect = activeEl.getBoundingClientRect();
      const lx = ev.clientX - rect.left;
      const ly = ev.clientY - rect.top;
      const nx = rect.width ? Math.max(-1, Math.min(1, (lx / rect.width) * 2 - 1)) : 0;
      const ny = rect.height ? Math.max(-1, Math.min(1, (ly / rect.height) * 2 - 1)) : 0;
      activeEl.style.setProperty("--lg-x", `${lx.toFixed(1)}px`);
      activeEl.style.setProperty("--lg-y", `${ly.toFixed(1)}px`);
      activeEl.style.setProperty("--lg-nx", nx.toFixed(3));
      activeEl.style.setProperty("--lg-ny", ny.toFixed(3));
    }
  }

  win.addEventListener(
    "pointermove",
    event => {
      if (!isReactive()) {
        if (activeEl) clearAll();
        return;
      }
      pendingEvent = event;
      if (!rafId) rafId = win.requestAnimationFrame(flush);
    },
    { signal, passive: true }
  );

  for (const name of ["pointerleave", "blur"]) {
    win.addEventListener(name, clearAll, { signal, passive: true });
  }

  return () => {
    controller.abort();
    clearAll();
  };
}
