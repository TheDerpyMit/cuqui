/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const PREF = "cuqui.browserSounds.enabled";
const SOUNDS = {
  click: ["click-soft", 0.22, 0],
  open: ["card-slide-4", 0.20, 1],
  close: ["card-slide-1", 0.20, 1],
  split: ["card-slide-6", 0.22, 2],
  space: ["card-slide-6", 0.19, 2],
};
const windows = new WeakMap();

function pulse(win, element, frames, duration) {
  const state = windows.get(win);
  if (!state || !element?.isConnected || win.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  state.animations.get(element)?.cancel();
  state.animations.set(element, element.animate(frames, { duration, easing: "ease-out" }));
}

const saving = new Set();
const soundPath = action => PathUtils.join(PathUtils.profileDir, "cuqui-sound-" + action);
const soundPref = action => "cuqui.browserSounds.custom." + action;

function release(entry) {
  entry.audio?.pause();
  if (entry.url) entry.win.URL.revokeObjectURL(entry.url);
}

async function sound(win, action) {
  const state = windows.get(win);
  const name = Services.prefs.getStringPref(soundPref(action), "");
  let entry = state.audio.get(action);
  if (entry?.name !== name) {
    if (entry) release(entry);
    entry = { name, win };
    state.audio.set(action, entry);
    const fallback = "chrome://cuqui/content/webui/browser-sounds/" + SOUNDS[action][0] + ".mp3";
    entry.ready = (async () => {
      if (name) {
        try {
          const bytes = await IOUtils.read(soundPath(action));
          if (state.audio.get(action) !== entry || win.closed) return;
          const type = /[.]ogg$/i.test(name) ? "audio/ogg" : "audio/mpeg";
          entry.url = win.URL.createObjectURL(new win.Blob([bytes], { type }));
        } catch (error) {
          console.warn("Could not read custom Cuqui sound", error);
        }
      }
      if (state.audio.get(action) !== entry || win.closed) return;
      entry.audio = new win.Audio(entry.url || fallback);
      entry.audio.volume = SOUNDS[action][1];
    })();
  }
  await entry.ready;
  return state.audio.get(action) === entry ? entry.audio : null;
}

function play(win, action) {
  const state = windows.get(win);
  if (!state?.interacted || !CuquiBrowserEffects.enabled() || PrivateBrowsingUtils.isWindowPrivate(win)) return;
  if (state.pending && SOUNDS[state.pending][2] > SOUNDS[action][2]) return;
  state.pending = action;
  if (state.timer !== undefined) return;
  // A toolbar click can also open a tab or switch Spaces. Play only the specific sound.
  state.timer = win.setTimeout(() => {
    state.timer = undefined;
    const event = state.pending;
    state.pending = null;
    if (!CuquiBrowserEffects.enabled() || win.closed) return;
    void sound(win, event).then(audio => {
      if (!audio || win.closed || !CuquiBrowserEffects.enabled()) return;
      audio.currentTime = 0;
      return audio.play();
    }).catch(() => {});
  }, 65);
}

export const CuquiBrowserEffects = {
  names() {
    return Object.fromEntries(Object.keys(SOUNDS).map(key =>
      [key, Services.prefs.getStringPref(soundPref(key), "")]));
  },

  async save(action, file) {
    if (!Object.hasOwn(SOUNDS, action) || saving.has(action)) return false;
    saving.add(action);
    try {
      const path = soundPath(action);
      if (file === null) {
        await IOUtils.remove(path, { ignoreAbsent: true });
        Services.prefs.clearUserPref(soundPref(action));
      } else {
        const name = file.name;
        if (typeof name !== "string" || !/\.(mp3|ogg)$/i.test(name) ||
            !file.size || file.size > 5 * 1024 * 1024) return false;
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.length !== file.size) return false;
        await IOUtils.write(path, bytes, { tmpPath: path + ".tmp" });
        Services.prefs.setStringPref(soundPref(action), name);
      }
      for (const win of Services.wm.getEnumerator("navigator:browser")) {
        const cache = windows.get(win)?.audio;
        if (cache?.has(action)) {
          release(cache.get(action));
          cache.delete(action);
        }
      }
      return true;
    } finally {
      saving.delete(action);
    }
  },

  async preview(win, action) {
    if (!Object.hasOwn(SOUNDS, action) || !windows.has(win) ||
        PrivateBrowsingUtils.isWindowPrivate(win)) return false;
    const state = windows.get(win);
    state.preview?.pause();
    const audio = await sound(win, action);
    if (!audio) return false;
    state.preview = audio;
    audio.currentTime = 0;
    await audio.play();
    return true;
  },

  enabled() {
    return Services.prefs.getBoolPref(PREF, false);
  },

  configure(enabled) {
    if (typeof enabled === "boolean") Services.prefs.setBoolPref(PREF, enabled);
    if (enabled === false) {
      for (const win of Services.wm.getEnumerator("navigator:browser")) {
        for (const entry of windows.get(win)?.audio.values() ?? []) entry.audio?.pause();
      }
    }
    return this.enabled();
  },

  init(win) {
    const tabs = win.gBrowser?.tabContainer;
    if (!tabs || windows.has(win)) return;

    const state = {
      interacted: false,
      pending: null,
      audio: new Map(),
      animations: new WeakMap(),
    };
    const onInput = event => {
      if (event.isTrusted) state.interacted = true;
    };
    const onClick = event => {
      if (!event.isTrusted) return;
      const target = event.composedPath()[0];
      const document = target?.ownerDocument;
      if (document !== win.document && !document?.documentURI.startsWith("chrome://cuqui/content/webui/")) return;
      const button = target.closest?.('button, toolbarbutton, [role="button"]');
      if (!button || button.closest(".browser-clips") || button.disabled || button.getAttribute("aria-disabled") === "true") return;
      state.interacted = true;
      pulse(win, button, [{ opacity: 0.76 }, { opacity: 1 }], 105);
      play(win, "click");
    };
    const onTab = event => {
      if (!state.interacted) return;
      const closing = event.type === "TabClose";
      const background = event.target.querySelector?.(".tab-background");
      const frames = closing ? [{ opacity: 1 }, { opacity: 0.35 }]
        : [{ opacity: 0.45, scale: 0.97 }, { opacity: 1, scale: 1 }];
      pulse(win, background, frames, closing ? 95 : 135);
      play(win, closing ? "close" : "open");
    };
    const onSelect = event => {
      if (!state.interacted || tabs.hasAttribute("movingtab") ||
          win.document.documentElement.hasAttribute("cuqui-lightweight")) return;
      pulse(win, event.target.querySelector?.(".tab-background"), [
        { opacity: .68, scale: .97 },
        { opacity: 1, scale: 1.005, offset: .72 },
        { opacity: 1, scale: 1 },
      ], 205);
    };
    const onSplit = event => {
      if (state.interacted && event.target.ownerDocument === win.document) this.split(win);
    };

    win.addEventListener("pointerdown", onInput, true);
    win.addEventListener("keydown", onInput, true);
    win.addEventListener("click", onClick, true);
    tabs.addEventListener("TabSelect", onSelect);
    tabs.addEventListener("TabOpen", onTab);
    tabs.addEventListener("TabClose", onTab);
    win.addEventListener("TabSplitViewActivate", onSplit);
    win.addEventListener("SplitViewRemoved", onSplit);
    state.cleanup = () => {
      win.removeEventListener("pointerdown", onInput, true);
      win.removeEventListener("keydown", onInput, true);
      win.removeEventListener("click", onClick, true);
      tabs.removeEventListener("TabSelect", onSelect);
      tabs.removeEventListener("TabOpen", onTab);
      tabs.removeEventListener("TabClose", onTab);
      win.removeEventListener("TabSplitViewActivate", onSplit);
      win.removeEventListener("SplitViewRemoved", onSplit);
      if (state.timer !== undefined) win.clearTimeout(state.timer);
      if (state.splitFrame !== undefined) win.cancelAnimationFrame(state.splitFrame);
      win.clearTimeout(state.toastTimer);
      state.toast?.remove();
      for (const entry of state.audio.values()) release(entry);
      state.audio.clear();
    };
    windows.set(win, state);
  },

  split(win) {
    const state = windows.get(win);
    if (!state || win.closed) return;
    play(win, "split");
    if (state.splitFrame !== undefined) win.cancelAnimationFrame(state.splitFrame);
    state.splitFrame = win.requestAnimationFrame(() => {
      state.splitFrame = undefined;
      if (win.closed || windows.get(win) !== state) return;
      pulse(win, win.document.getElementById("cuqui-split-btn"),
        [{ opacity: 0.55, scale: 0.9 }, { opacity: 1, scale: 1 }], 145);
      const root = win.document.documentElement;
      if (!root.hasAttribute("cuqui-lightweight")) {
        for (const pane of win.document.querySelectorAll("#tabbrowser-tabpanels[splitview] > .split-view-panel-active")) {
          const offset = pane.getAttribute("column") === "0" ? -9 : 9;
          const translate = root.hasAttribute("cuqui-stacked") ? `0 ${offset}px` : `${offset}px 0`;
          pulse(win, pane, [{ opacity: .8, translate }, { opacity: 1, translate: "0 0" }], 210);
        }
      }
      pulse(win, win.document.querySelector("#tabbrowser-tabpanels[splitview] .split-view-splitter"),
        [{ opacity: 0.3 }, { opacity: 1 }], 145);
    });
  },

  space(win, direction, label, index = -1, total = 0) {
    play(win, "space");
    const state = windows.get(win);
    if (!state) return;
    const doc = win.document;
    const indicator = doc.querySelector("#cuqui-space-bar .cuqui-space-btn[checked]");
    const slide = [{ opacity: .4, translate: direction * 24 + "px 0" },
      { opacity: 1, translate: "0px 0" }];
    pulse(win, indicator, slide, 210);
    pulse(win, doc.getElementById("tabbrowser-tabpanels"),
      [{ opacity: .78, translate: direction * 28 + "px 0" }, slide[1]], 230);
    const ns = "http://www.w3.org/1999/xhtml";
    if (!state.toast) {
      const toast = doc.createElementNS(ns, "div");
      toast.id = "cuqui-space-toast";
      toast.setAttribute("role", "status");
      const badge = doc.createElementNS(ns, "span");
      badge.className = "cuqui-space-toast-index";
      const title = doc.createElementNS(ns, "span");
      title.className = "cuqui-space-toast-label";
      const dots = doc.createElementNS(ns, "span");
      dots.className = "cuqui-space-toast-dots";
      dots.setAttribute("aria-hidden", "true");
      toast.append(badge, title, dots);
      doc.body.appendChild(toast);
      state.toast = toast;
      state.toastBadge = badge;
      state.toastTitle = title;
      state.toastDots = dots;
    }
    const toast = state.toast;
    const cleanLabel = String(label || "").trim();
    const num = index >= 0 ? index + 1 : 0;
    state.toastBadge.textContent = num ? String(num) : "•";
    state.toastBadge.hidden = !num;
    state.toastTitle.textContent =
      num && cleanLabel === String(num) ? `Space ${num}` : (cleanLabel || `Space ${num || 1}`);
    const dotCount = Math.max(0, Math.min(6, Number(total) || 0));
    state.toastDots.replaceChildren();
    state.toastDots.hidden = dotCount <= 1;
    for (let i = 0; i < dotCount; i++) {
      const dot = doc.createElementNS(ns, "span");
      dot.className = "cuqui-space-toast-dot";
      if (i === index) dot.setAttribute("data-active", "true");
      state.toastDots.appendChild(dot);
    }
    toast.hidden = false;
    pulse(
      win,
      toast,
      [
        { opacity: 0, transform: `translate3d(${direction * 14}px, 6px, 0) scale(0.96)` },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
      ],
      220
    );
    win.clearTimeout(state.toastTimer);
    state.toastTimer = win.setTimeout(() => {
      pulse(
        win,
        toast,
        [
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
          { opacity: 0, transform: "translate3d(0, 6px, 0) scale(0.97)" },
        ],
        160
      );
      state.toastTimer = win.setTimeout(() => { toast.hidden = true; }, 165);
    }, 1550);
  },

  uninit(win) {
    windows.get(win)?.cleanup();
    windows.delete(win);
  },
};
