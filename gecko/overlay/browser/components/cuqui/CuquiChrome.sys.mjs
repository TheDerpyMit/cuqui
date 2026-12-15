/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
} from "resource://gre/modules/Timer.sys.mjs";
import { CuquiNative } from "moz-src:///browser/components/cuqui/CuquiNative.sys.mjs";
import { CuquiAddons } from "moz-src:///browser/components/cuqui/CuquiAddons.sys.mjs";
import { attachBangs, matchBang } from "moz-src:///browser/components/cuqui/CuquiBangs.sys.mjs";
import { CuquiBrowserEffects } from "moz-src:///browser/components/cuqui/CuquiBrowserEffects.sys.mjs";
import { CuquiKeyboard } from "moz-src:///browser/components/cuqui/CuquiKeyboard.sys.mjs";
import { CuquiResources } from "moz-src:///browser/components/cuqui/CuquiResources.sys.mjs";
import { toggleQuickSearch } from "moz-src:///browser/components/cuqui/CuquiSearch.sys.mjs";
import { CuquiSpaces } from "moz-src:///browser/components/cuqui/CuquiSpaces.sys.mjs";
import { CuquiUpdates } from "moz-src:///browser/components/cuqui/CuquiUpdates.sys.mjs";

const CUQUI_WEBUI_BASE = "chrome://cuqui/content/webui/index.html";
const VALID_THEMES = new Set([
  "midnight-atlas",
  "hearth-espresso",
  "morning-cuqui",
  "meadow-collar",
]);
const LIGHT_THEMES = new Set(["morning-cuqui", "meadow-collar"]);
const VALID_GLASS = new Set(["soft", "crystal", "mist"]);
const VALID_SHADERS = new Set(["calm-mesh", "tactile-grain", "fluid-warp"]);
const VALID_LAYOUTS = new Set([
  "compact-top-bar",
  "vertical-sidebar",
  "collapsed-sidebar",
]);

const windowTimers = new WeakMap();
let globalObserversInstalled = false;
let transparencyStateTimer;

function pageUrl(page) {
  return `${CUQUI_WEBUI_BASE}?page=${page}`;
}

function resolveInputToUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return pageUrl("start");
  }
  if (trimmed === "cuqui://start" || trimmed === "about:home") return pageUrl("start");
  if (trimmed === "cuqui://theme") return pageUrl("theme");
  if (trimmed === "cuqui://reading") return pageUrl("reading");
  if (trimmed === "cuqui://welcome") return pageUrl("welcome");

  if (/^(https?:|about:|chrome:|file:|data:|moz-extension:)/i.test(trimmed)) {
    return trimmed;
  }

  if (
    !trimmed.includes(" ") &&
    /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/.*)?$/i.test(trimmed)
  ) {
    return `http://${trimmed}`;
  }

  if (!trimmed.includes(" ") && trimmed.includes(".")) {
    return `https://${trimmed}`;
  }

  return null;
}

function getAppearanceFromPrefs() {
  const theme = Services.prefs.getStringPref("cuqui.theme", "midnight-atlas");
  const glass = Services.prefs.getStringPref("cuqui.glass", "crystal");
  const shader = Services.prefs.getStringPref("cuqui.shader", "calm-mesh");
  const layout = Services.prefs.getStringPref("cuqui.layout", "compact-top-bar");
  const backdrop = Services.prefs.getStringPref("cuqui.backdrop",
    Services.prefs.getIntPref("widget.windows.mica.toplevel-backdrop", 0) === 2 ? "frost" : "solid");
  const windowTransparency = Services.prefs.getIntPref(
    `cuqui.windowTransparency.${backdrop}`, backdrop === "solid" ? 0 :
      Services.prefs.getIntPref("cuqui.windowTransparency", backdrop === "clear" ? 100 : 84));
  return {
    theme: VALID_THEMES.has(theme) ? theme : "midnight-atlas",
    customThemes: readCustomThemes(),
    customThemeId: Services.prefs.getStringPref("cuqui.customThemeId", ""),
    glass: VALID_GLASS.has(glass) ? glass : "crystal",
    shader: VALID_SHADERS.has(shader) ? shader : "calm-mesh",
    layout: VALID_LAYOUTS.has(layout) ? layout : "compact-top-bar",
    showSpaces: Services.prefs.getBoolPref("cuqui.showSpaces", true),
    frameless: Services.prefs.getBoolPref("cuqui.frameless", false),
    autoHide: Services.prefs.getBoolPref("cuqui.autoHide", false),
    startOptions: Services.prefs.getStringPref("cuqui.startOptions", "{}"),
    backdrop,
    frostClarity: Services.prefs.getBoolPref("cuqui.frostClarity", false),
    frostColor: readFrostColor(),
    frostTint: Math.max(0, Math.min(100, Services.prefs.getIntPref("cuqui.frostTint", 16))),
    windowTransparency: Math.max(0, Math.min(100, windowTransparency)),
    windows: Services.appinfo.OS === "WINNT",
    shaderPaused: Services.prefs.getBoolPref("cuqui.shaderPaused", false),
    onboardingCompleted: Services.prefs.getBoolPref(
      "cuqui.onboardingCompleted",
      false
    ),
  };
}

function normalizeShortcuts(input) {
  const list = Array.isArray(input) ? input : [];
  const used = new Set();
  const shortcuts = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") {
      continue;
    }
    let url = String(raw.url || "").trim();
    if (!url) {
      continue;
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) {
      url = `https://${url.replace(/^\/+/, "")}`;
    }
    const label = String(raw.label || "").trim().slice(0, 28) || url;
    let id =
      String(raw.id || label)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "shortcut";
    let n = 2;
    while (used.has(id)) {
      id = `${id}-${n}`;
      n += 1;
    }
    used.add(id);
    shortcuts.push({ id, label, url, icon: String(raw.icon || "").slice(0, 12) });
    if (shortcuts.length >= 16) {
      break;
    }
  }
  return shortcuts;
}

function getShortcuts() {
  let raw = "[]";
  try {
    raw = Services.prefs.getStringPref("cuqui.shortcuts", "[]");
  } catch {
    raw = "[]";
  }
  try {
    return normalizeShortcuts(JSON.parse(raw));
  } catch {
    return [];
  }
}

function nativePalette(win) {
  if (!win?.document.documentElement.hasAttribute("cuqui-native-theme")) return null;
  const root = win.document.documentElement;
  const style = win.getComputedStyle(root);
  const canvas = win.document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  function color(name) {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = style.getPropertyValue("--cuqui-" + name).trim();
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return "#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join("");
  }
  return {
    scheme: root.dataset.cuquiNativeScheme,
    canvas: color("canvas"),
    middle: color("canvas-mid"),
    ink: color("ink"),
    accent: color("accent"),
    field: color("inset-bg"),
  };
}

function buildStateSnapshot(win) {
  const appearance = getAppearanceFromPrefs();
  return {
    ...appearance,
    nativePalette: nativePalette(win),
    spaces: CuquiSpaces.getSpaces(),
    shortcuts: getShortcuts(),
    activeSpace: win ? CuquiSpaces.getActiveSpace(win) : "personal",
    isDefaultBrowser: isDefaultBrowser(),
    nativeRustLoaded: CuquiNative.isNativeLoaded(),
    rustVersion: CuquiNative.version(),
    idleSleepMs: Services.prefs.getIntPref("cuqui.idleSleepMs", 300000),
  };
}

function syncSpaceBarPlacement(win, layout) {
  const doc = win?.document;
  if (!doc || win.closed) {
    return;
  }
  const spaceBar = doc.getElementById("cuqui-space-bar");
  const controlsGroup = doc.getElementById("cuqui-controls-group");
  const verticalTabs = doc.getElementById("vertical-tabs");
  if (!spaceBar || !controlsGroup) {
    return;
  }

  if (layout === "vertical-sidebar" && verticalTabs) {
    if (spaceBar.parentElement !== verticalTabs) {
      verticalTabs.prepend(spaceBar);
    }
  } else {
    const themeBtn = doc.getElementById("cuqui-theme-btn");
    if (spaceBar.parentElement !== controlsGroup) {
      if (themeBtn && themeBtn.parentElement === controlsGroup) {
        controlsGroup.insertBefore(spaceBar, themeBtn);
      } else {
        controlsGroup.appendChild(spaceBar);
      }
    }
  }
}

function syncToolbarButtons(win) {
  const doc = win?.document;
  if (!doc || win.closed) {
    return;
  }
  const { layout } = getAppearanceFromPrefs();
  const layoutBtn = doc.getElementById("cuqui-layout-btn");
  if (layoutBtn) {
    const tip =
      layout === "vertical-sidebar"
        ? "Layout: Vertical Glass Sidebar (Ctrl+Shift+L to cycle)"
        : layout === "collapsed-sidebar"
          ? "Layout: Collapsed Icon Rail (Ctrl+Shift+L to cycle)"
          : "Layout: Compact Top Bar (Ctrl+Shift+L to cycle)";
    layoutBtn.setAttribute("tooltiptext", tip);
  }

  const splitBtn = doc.getElementById("cuqui-split-btn");
  if (splitBtn) {
    const isSplit = Boolean(win.gBrowser?.selectedTab?.splitview);
    doc.getElementById("tabbrowser-tabpanels")?.style.setProperty("--cuqui-upper",
      win.gBrowser?.selectedTab?.splitview?.dataset.cuquiRatio || "0.5");
    splitBtn.toggleAttribute("checked", isSplit);
    doc.documentElement.toggleAttribute("cuqui-stacked",
      Boolean(win.gBrowser?.selectedTab?.splitview?.hasAttribute("cuqui-stacked")));
  }
}

const isHexColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

function readFrostColor() {
  const color = Services.prefs.getStringPref("cuqui.frostColor", "#8796ab");
  return isHexColor(color) ? color : "#8796ab";
}

function readCustomThemes() {
  try {
    const saved = JSON.parse(Services.prefs.getStringPref("cuqui.customThemes", "[]"));
    return Array.isArray(saved) ? saved.filter(isCustomTheme).slice(0, 40) : [];
  } catch {
    return [];
  }
}

function isCustomTheme(item) {
  return item && typeof item.id === "string" && /^[0-9a-f-]{36}$/i.test(item.id) &&
    typeof item.name === "string" && item.name.trim() && item.name.length <= 40 &&
    VALID_THEMES.has(item.base) && isHexColor(item.accent) &&
    Array.isArray(item.colors) && item.colors.length === 4 && item.colors.every(isHexColor);
}

function applyCustomThemePatch(patch) {
  let themes = readCustomThemes();
  const item = patch.saveCustomTheme;
  let selection = patch.customThemeId;
  if (isCustomTheme(item)) {
    themes = [item, ...themes.filter(theme => theme.id !== item.id)].slice(0, 40);
    selection = item.id;
  } else if (typeof patch.removeCustomTheme === "string") {
    themes = themes.filter(theme => theme.id !== patch.removeCustomTheme);
    if (Services.prefs.getStringPref("cuqui.customThemeId", "") === patch.removeCustomTheme) {
      selection = "";
    }
  }
  if (isCustomTheme(item) || typeof patch.removeCustomTheme === "string") {
    Services.prefs.setStringPref("cuqui.customThemes", JSON.stringify(themes));
  }
  const selected = themes.find(theme => theme.id === selection);
  if (selected) {
    Services.prefs.setStringPref("cuqui.customThemeId", selected.id);
    Services.prefs.setStringPref("cuqui.theme", selected.base);
  } else if (selection === "") {
    Services.prefs.clearUserPref("cuqui.customThemeId");
  }
}

function applyWindowBackdrop(win, { backdrop, windowTransparency, frostClarity, frostColor, frostTint }) {
  const root = win.document.documentElement;
  const mode = backdrop === "frost" ? (frostClarity ? "clear" : "frost") :
    windowTransparency === 0 ? "solid" : "clear";
  root.style.setProperty("--cuqui-window-tint", `${backdrop === "frost" ? frostTint : 100 - windowTransparency}%`);
  if (backdrop === "frost") root.style.setProperty("--cuqui-window-color", frostColor);
  else root.style.removeProperty("--cuqui-window-color");
  if (root.dataset.cuquiBackdrop === mode) return;

  root.dataset.cuquiBackdrop = mode;
  if (mode === "frost") root.setAttribute("windowsmica", "true");
  else root.removeAttribute("windowsmica");
  root.toggleAttribute("cuqui-dwm", CuquiNative.applyBackdrop(win, mode));
}

function applyAppearanceToWindow(win) {
  if (!win || win.closed) return;
  const doc = win.document;
  const root = doc.documentElement;
  const appearance = getAppearanceFromPrefs();
  const { theme, glass, layout, showSpaces, windows } = appearance;
  const isLight = LIGHT_THEMES.has(theme);

  if (windows) {
    applyWindowBackdrop(win, appearance);
  }
  root.toggleAttribute("cuqui-hide-spaces", !showSpaces);
  root.toggleAttribute("cuqui-frameless", Services.prefs.getBoolPref("cuqui.frameless", false));
  root.toggleAttribute("cuqui-auto-hide", Services.prefs.getBoolPref("cuqui.autoHide", false));
  const custom = appearance.customThemes.find(item => item.id === appearance.customThemeId);
  if (custom && Services.prefs.getStringPref("extensions.activeThemeID", "default-theme@mozilla.org") === "default-theme@mozilla.org") root.style.setProperty("--cuqui-accent", custom.accent, "important");
  else root.style.removeProperty("--cuqui-accent");
  root.dataset.cuquiTheme = theme;
  root.dataset.cuquiGlass = glass;
  root.dataset.cuquiLayout = layout;
  root.dataset.cuquiPolarity = isLight ? "light" : "dark";
  root.dataset.cuquiSpace = CuquiSpaces.getActiveSpace(win);

  // Preserve Firefox's active theme and use its scheme for Cuqui surfaces.
  const nativeTheme = Services.prefs.getStringPref("extensions.activeThemeID", "default-theme@mozilla.org");
  const useNative = nativeTheme !== "default-theme@mozilla.org";
  root.toggleAttribute("cuqui-native-theme", useNative);
  if (useNative) {
    const scheme = Services.prefs.getIntPref("browser.theme.toolbar-theme", 2);
    root.dataset.cuquiNativeScheme = scheme === 0 ? "dark" : scheme === 1 ? "light" :
      win.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } else {
    delete root.dataset.cuquiNativeScheme;
  }

  syncSpaceBarPlacement(win, layout);
  syncToolbarButtons(win);
}

function applyLayoutToWindow(win, layout) {
  if (!win || win.closed) {
    return;
  }
  try {
    if (layout === "compact-top-bar") {
      Services.prefs.setBoolPref("sidebar.verticalTabs", false);
      Services.prefs.setStringPref("sidebar.visibility", "hide-launcher");
      if (win.SidebarController?._state) {
        win.SidebarController._state.enterVisibilityMode?.("hide-launcher");
        win.SidebarController._state.userLauncherVisible = false;
        win.SidebarController._state.launcherExpanded = false;
        win.SidebarController.updateToolbarButton?.();
      }
    } else if (layout === "vertical-sidebar") {
      Services.prefs.setBoolPref("sidebar.revamp", true);
      Services.prefs.setBoolPref("sidebar.verticalTabs", true);
      Services.prefs.setStringPref("sidebar.visibility", "always-show");
      if (win.SidebarController?._state) {
        win.SidebarController._state.enterVisibilityMode?.("always-show");
        win.SidebarController._state.launcherExpanded = true;
        win.SidebarController.updateToolbarButton?.();
      }
    } else if (layout === "collapsed-sidebar") {
      Services.prefs.setBoolPref("sidebar.revamp", true);
      Services.prefs.setBoolPref("sidebar.verticalTabs", true);
      Services.prefs.setStringPref("sidebar.visibility", "always-show");
      const collapse = () => {
        if (!win.closed && win.SidebarController?._state) {
          win.SidebarController._state.launcherExpanded = false;
          win.SidebarController.updateToolbarButton?.();
        }
      };
      collapse();
      setTimeout(collapse, 80);
    }
  } catch {
    // Ignore sidebar layout errors during early window teardown.
  }
  applyAppearanceToWindow(win);
  setTimeout(() => {
    if (!win.closed) {
      syncSpaceBarPlacement(win, layout);
      syncToolbarButtons(win);
    }
  }, 100);
}

function isDefaultBrowser() {
  try {
    const { ShellService } = ChromeUtils.importESModule(
      "moz-src:///browser/components/shell/ShellService.sys.mjs"
    );
    return Boolean(ShellService.isDefaultBrowser());
  } catch {
    return false;
  }
}

function broadcastState(spaceWindow = null) {
  const windows = spaceWindow ? [spaceWindow] : Services.wm.getEnumerator("navigator:browser");
  for (const win of windows) {
    if (win.closed) {
      continue;
    }
    if (!spaceWindow) {
      applyAppearanceToWindow(win);
    }

    const snapshot = buildStateSnapshot(win);
    for (const tab of Array.from(win.gBrowser?.tabs || [])) {
      try {
        const browser = tab.linkedBrowser;
        const href = browser?.currentURI?.spec || "";
        if (!href.startsWith("chrome://cuqui/content/webui/")) {
          continue;
        }
        const contentWin = browser.contentWindow;
        if (!contentWin) {
          continue;
        }
        const detail = Cu.cloneInto(snapshot, contentWin);
        contentWin.dispatchEvent(
          new contentWin.CustomEvent("cuqui-state-changed", { detail })
        );
      } catch {
        // Ignore cross-compartment or closing tab frames.
      }
    }
  }
}

function attachWebUIBridge(doc) {
  const contentWin = doc?.defaultView;
  if (!contentWin || contentWin.__cuquiBridgeAttached) {
    return;
  }
  contentWin.__cuquiBridgeAttached = true;

  const getChromeWin = () =>
    contentWin.browsingContext?.topChromeWindow ||
    Services.wm.getMostRecentWindow("navigator:browser");

  const listeners = new Set();
  const handleStateChanged = (ev) => {
    const state = ev?.detail || buildStateSnapshot(getChromeWin());
    for (const cb of listeners) {
      try {
        cb(state);
      } catch {
        // Ignore stale listener.
      }
    }
  };
  contentWin.addEventListener("cuqui-state-changed", handleStateChanged);

  const api = {
    getState() {
      return Cu.cloneInto(buildStateSnapshot(getChromeWin()), contentWin);
    },

    setAppearance(patch) {
      if (!patch || typeof patch !== "object") {
        return;
      }
      if (typeof patch.theme === "string" && VALID_THEMES.has(patch.theme)) {
        Services.prefs.setStringPref("cuqui.theme", patch.theme);
        Services.prefs.clearUserPref("cuqui.customThemeId");
      }
      if ("saveCustomTheme" in patch || "removeCustomTheme" in patch || "customThemeId" in patch) {
        applyCustomThemePatch(patch);
      }
      if (typeof patch.glass === "string" && VALID_GLASS.has(patch.glass)) {
        Services.prefs.setStringPref("cuqui.glass", patch.glass);
      }
      if (typeof patch.shader === "string" && VALID_SHADERS.has(patch.shader)) {
        Services.prefs.setStringPref("cuqui.shader", patch.shader);
      }
      if (typeof patch.layout === "string" && VALID_LAYOUTS.has(patch.layout)) {
        Services.prefs.setStringPref("cuqui.layout", patch.layout);
        const win = getChromeWin();
        applyLayoutToWindow(win, patch.layout);
      }
      if (typeof patch.showSpaces === "boolean") {
        Services.prefs.setBoolPref("cuqui.showSpaces", patch.showSpaces);
      }
      for (const key of ["frameless", "autoHide"]) {
        if (typeof patch[key] === "boolean") Services.prefs.setBoolPref("cuqui." + key, patch[key]);
      }
      if (["solid", "frost", "clear"].includes(patch.backdrop) && Services.appinfo.OS === "WINNT") {
        Services.prefs.setStringPref("cuqui.backdrop", patch.backdrop);
        Services.prefs.setIntPref("widget.windows.mica.toplevel-backdrop", patch.backdrop === "frost" ? 2 : 0);
      }
      if (Services.appinfo.OS === "WINNT") {
        if (typeof patch.frostClarity === "boolean") {
          Services.prefs.setBoolPref("cuqui.frostClarity", patch.frostClarity);
        }
        if (isHexColor(patch.frostColor)) {
          Services.prefs.setStringPref("cuqui.frostColor", patch.frostColor);
        }
        if (Number.isInteger(patch.frostTint) && patch.frostTint >= 0 && patch.frostTint <= 100) {
          Services.prefs.setIntPref("cuqui.frostTint", patch.frostTint);
        }
      }
      if (Services.appinfo.OS === "WINNT" && Number.isInteger(patch.windowTransparency) &&
          patch.windowTransparency >= 0 && patch.windowTransparency <= 100) {
        const { backdrop } = getAppearanceFromPrefs();
        Services.prefs.setIntPref(`cuqui.windowTransparency.${backdrop}`, patch.windowTransparency);
      }
      if (Object.keys(patch).length === 1 &&
          ("windowTransparency" in patch || "frostTint" in patch || "frostColor" in patch)) {
        const appearance = getAppearanceFromPrefs();
        for (const win of Services.wm.getEnumerator("navigator:browser")) {
          if (!win.closed && appearance.windows) applyWindowBackdrop(win, appearance);
        }
        // Keep sliders responsive without refreshing each Cuqui page on every input.
        clearTimeout(transparencyStateTimer);
        transparencyStateTimer = setTimeout(broadcastState, 150);
        return;
      }
      if (typeof patch.shaderPaused === "boolean") {
        Services.prefs.setBoolPref("cuqui.shaderPaused", patch.shaderPaused);
      }
      if (typeof patch.onboardingCompleted === "boolean") {
        Services.prefs.setBoolPref(
          "cuqui.onboardingCompleted",
          patch.onboardingCompleted
        );
      }
      broadcastState();
    },

    async setDefaultBrowser() {
      try {
        const { ShellService } = ChromeUtils.importESModule(
          "moz-src:///browser/components/shell/ShellService.sys.mjs"
        );
        await ShellService.setDefaultBrowser();
      } catch (err) {
        console.warn("Cuqui: could not set default browser", err);
      }
      broadcastState();
    },

    buildInfo() {
      const build = /* CUQUI_BUILD */ {};
      return Cu.cloneInto({ ...build, gecko: Services.appinfo.platformVersion }, contentWin);
    },

    async prepareUpdate() {
      return Cu.cloneInto(await CuquiUpdates.prepare(), contentWin);
    },

    getKeyboardSounds() {
      return Cu.cloneInto(CuquiKeyboard.settings(), contentWin);
    },

    getBrowserSounds() {
      return CuquiBrowserEffects.enabled();
    },

    setBrowserSounds(enabled) {
      return CuquiBrowserEffects.configure(enabled);
    },

    setKeyboardSounds(patch) {
      return Cu.cloneInto(CuquiKeyboard.configure(patch), contentWin);
    },

    previewKeyboardSound() {
      const win = getChromeWin();
      if (win?.gBrowser?.selectedBrowser?.contentWindow === contentWin &&
          contentWin.windowUtils.isHandlingUserInput) {
        void CuquiKeyboard.preview(win);
      }
    },

    async installUpdate() {
      const win = getChromeWin();
      if (win?.gBrowser.selectedBrowser.contentWindow !== contentWin ||
          contentWin.location.href !== pageUrl("theme") ||
          !contentWin.windowUtils.isHandlingUserInput) {
        return Cu.cloneInto({ status: "error" }, contentWin);
      }
      return Cu.cloneInto(await CuquiUpdates.install(win), contentWin);
    },

    setIdleSleepMs(ms) {
      const value = Math.max(0, Number(ms) || 0);
      Services.prefs.setIntPref("cuqui.idleSleepMs", value);
      broadcastState();
    },

    sleepBackgroundTabsNow() {
      const win = getChromeWin();
      return CuquiSpaces.sleepBackgroundTabsNow(win);
    },

    switchSpace(spaceId) {
      const win = getChromeWin();
      CuquiSpaces.switchSpace(win, spaceId);
    },

    setSpaces(spaces) {
      CuquiSpaces.setSpaces(spaces);
      for (const win of Services.wm.getEnumerator("navigator:browser")) {
        if (!win.closed) {
          refreshSpaceBar(win);
        }
      }
      broadcastState();
    },

    getStartOptions() {
      return Services.prefs.getStringPref("cuqui.startOptions", "{}");
    },

    async resources(patch) {
      const result = patch ? await CuquiResources.configure(patch) : await CuquiResources.read();
      return Cu.cloneInto(result, contentWin);
    },

    setStartOptions(json) {
      if (typeof json === "string" && json.length < 16384) {
        Services.prefs.setStringPref("cuqui.startOptions", json);
        broadcastState();
      }
    },

    setShortcuts(shortcuts) {
      const normalized = normalizeShortcuts(shortcuts);
      Services.prefs.setStringPref(
        "cuqui.shortcuts",
        JSON.stringify(normalized)
      );
      broadcastState();
    },

    bangHint(input) {
      return Cu.cloneInto(matchBang(input), contentWin);
    },

    async searchEngines() {
      const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
      const engines = await SearchService.getVisibleEngines();
      const current = await SearchService.getDefault();
      return Cu.cloneInto({ names: engines.map(engine => engine.name), current: current?.name }, contentWin);
    },

    async chooseSearchEngine(name) {
      if (contentWin.location.href !== pageUrl("welcome")) return false;
      const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
      const engine = (await SearchService.getVisibleEngines()).find(item => item.name === name);
      if (!engine) return false;
      await SearchService.setDefault(engine, SearchService.CHANGE_REASON.USER);
      return true;
    },

    async navigate(input) {
      const win = getChromeWin();
      if (!win?.gBrowser) {
        return;
      }
      const targetUrl = matchBang(input)?.target || resolveInputToUrl(input);
      if (!targetUrl) {
        const browser = win.gBrowser.selectedBrowser;
        const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
        const engine = await SearchService.getDefault();
        const submission = engine?.getSubmission(input.trim(), null, "newtab");
        if (submission && browser.isConnected) {
          browser.loadURI(submission.uri, {
            postData: submission.postData,
            triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
          });
        }
        return;
      }
      win.gBrowser.loadURI(Services.io.newURI(targetUrl), {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
    },

    completeOnboarding() {
      Services.prefs.setBoolPref("cuqui.onboardingCompleted", true);
      const win = getChromeWin();
      if (win?.gBrowser) {
        syncSetup(win);
        win.gBrowser.loadURI(Services.io.newURI(pageUrl("start")), {
          loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
          triggeringPrincipal:
            Services.scriptSecurityManager.getSystemPrincipal(),
        });
      }
      broadcastState();
    },

    onStateChange(cb) {
      if (typeof cb !== "function") {
        return () => {};
      }
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };

  contentWin.cuquiGecko = api;
  contentWin.dispatchEvent(new contentWin.CustomEvent("cuqui-gecko-ready"));
}

function ensureGlobalObservers() {
  if (globalObserversInstalled) {
    return;
  }
  globalObserversInstalled = true;

  const observer = {
    observe(subject, topic) {
      if (topic === "document-element-inserted") {
        const href = subject?.location?.href || "";
        if (href.startsWith("chrome://cuqui/content/webui/")) {
          attachWebUIBridge(subject);
        } else if (href.startsWith("about:preferences")) {
          hideRemovedSettings(subject);
        }
      } else if (topic === "cuqui-state-dirty") {
        broadcastState(subject);
      }
    },
  };

  Services.obs.addObserver(observer, "document-element-inserted");
  Services.obs.addObserver(observer, "cuqui-state-dirty");
}

function setLayout(win, layout) {
  if (!VALID_LAYOUTS.has(layout)) {
    return;
  }
  Services.prefs.setStringPref("cuqui.layout", layout);
  applyLayoutToWindow(win, layout);
  broadcastState();
}

function cycleLayout(win) {
  const order = ["compact-top-bar", "vertical-sidebar", "collapsed-sidebar"];
  const current = Services.prefs.getStringPref(
    "cuqui.layout",
    "compact-top-bar"
  );
  const next = order[(order.indexOf(current) + 1) % order.length];
  setLayout(win, next);
}

function routeHome(browser) {
  if (browser?.currentURI?.spec !== "about:home" ||
      browser.browsingContext?.usePrivateBrowsing) {
    return;
  }
  browser.loadURI(Services.io.newURI(pageUrl("start")), {
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
  });
}

function openOrFocusWebUIPage(win, page) {
  const target = pageUrl(page);
  const gBrowser = win?.gBrowser;
  if (!gBrowser) {
    return null;
  }
  const existing = Array.from(gBrowser.tabs).find(
    (tab) => tab.linkedBrowser?.currentURI?.spec === target
  );
  if (existing) {
    gBrowser.showTab(existing);
    gBrowser.selectedTab = existing;
    return existing;
  }
  const tab = gBrowser.addTrustedTab(target);
  gBrowser.selectedTab = tab;
  return tab;
}

/**
 * Toggle a Cuqui WebUI page: close its tab when it is already open.
 */
function toggleWebUIPage(win, page) {
  const target = pageUrl(page);
  const gBrowser = win?.gBrowser;
  if (!gBrowser) {
    return null;
  }
  const existing = Array.from(gBrowser.tabs).find(
    (tab) => tab.linkedBrowser?.currentURI?.spec === target
  );
  if (existing) {
    gBrowser.removeTab(existing);
    return null;
  }
  return openOrFocusWebUIPage(win, page);
}

function appendSpaceButtons(win, spaceBar) {
  const doc = win.document;
  for (const space of CuquiSpaces.getSpaces()) {
    const btn = doc.createXULElement("toolbarbutton");
    btn.className = "cuqui-space-btn";
    btn.dataset.space = space.id;
    btn.setAttribute("label", space.label);
    if (space.id === CuquiSpaces.getActiveSpace(win)) {
      btn.setAttribute("checked", "true");
    }
    btn.addEventListener("command", () => {
      CuquiSpaces.switchSpace(win, space.id);
    });
    spaceBar.appendChild(btn);
  }
}

function refreshSpaceBar(win) {
  const doc = win?.document;
  const spaceBar = doc?.getElementById("cuqui-space-bar");
  if (!spaceBar) {
    return;
  }
  while (spaceBar.firstChild) {
    spaceBar.firstChild.remove();
  }
  appendSpaceButtons(win, spaceBar);
}

function injectToolbarControls(win) {
  const doc = win.document;
  if (doc.getElementById("cuqui-controls-group")) {
    return;
  }

  const navBar = doc.getElementById("nav-bar");
  if (!navBar) {
    return;
  }

  const group = doc.createXULElement("hbox");
  group.id = "cuqui-controls-group";
  group.className = "cuqui-toolbar-group";
  group.setAttribute("align", "center");

  const layoutBtn = doc.createXULElement("toolbarbutton");
  layoutBtn.id = "cuqui-layout-btn";
  layoutBtn.className = "cuqui-icon-btn";
  layoutBtn.setAttribute(
    "tooltiptext",
    "Cycle Cuqui Layout (Ctrl+Shift+L)"
  );
  layoutBtn.addEventListener("command", () => cycleLayout(win));

  const splitBtn = doc.createXULElement("toolbarbutton");
  splitBtn.id = "cuqui-split-btn";
  splitBtn.className = "cuqui-icon-btn";
  splitBtn.setAttribute(
    "tooltiptext",
    "Split view (Ctrl+Alt+S) or drop a tab here"
  );
  splitBtn.addEventListener("command", () => {
    CuquiSpaces.toggleSplitView(win);
    syncToolbarButtons(win);
  });

  const targets = [];
  const deck = doc.getElementById("tabbrowser-tabpanels");
  let dragged;
  let partner;
  function clearTargets() {
    for (const box of targets) box.remove();
    targets.length = 0;
    splitBtn.removeAttribute("drop-target");
    dragged = partner = null;
  }

  function splitDrop(event) {
    if (!event.isTrusted || !dragged || !partner) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    const target = event.currentTarget;
    if (event.type !== "drop") {
      target.setAttribute(target === splitBtn ? "drop-target" : "active", "true");
      return;
    }
    commitSnap(target.dataset.edge || "right");
  }

  function commitSnap(edge) {
    const tab = dragged;
    const base = partner;
    clearTargets();
    // Let Gecko finish cleaning up its drag state before moving tabs into a split.
    win.setTimeout(() => {
      if (win.closed || ![tab, base].every(eligibleTab)) return;
      win.gBrowser.selectedTab = base;
      CuquiSpaces.toggleSplitView(win, tab, edge);
      syncToolbarButtons(win);
    }, 0);
  }

  function eligibleTab(tab) {
    if (tab?.ownerGlobal !== win || tab.localName !== "tab" || !tab.isConnected ||
        tab.pinned || tab.closing || tab.hidden || tab.splitview) {
      return false;
    }
    CuquiSpaces.ensureTabTagged(win, tab);
    return tab.dataset.cuquiSpace === CuquiSpaces.getActiveSpace(win);
  }

  function showTargets(tab) {
    clearTargets();
    if (!deck || !eligibleTab(tab)) return;
    const current = win.gBrowser.selectedTab;
    const base = current !== tab && eligibleTab(current) ? current : win.gBrowser.visibleTabs
      .filter(candidate => candidate !== tab && eligibleTab(candidate))
      .sort((a, b) => b.lastAccessed - a.lastAccessed)[0];
    if (!eligibleTab(base)) return;
    dragged = tab;
    partner = base;
    const rect = deck.getBoundingClientRect();
    const width = Math.min(104, rect.width / 4);
    for (const edge of ["left", "right", "top", "bottom"]) {
      const box = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
      box.className = "cuqui-snap";
      box.dataset.edge = edge;
      box.textContent = "Split " + edge;
      const horizontal = edge === "bottom" || edge === "top";
      const x = horizontal ? rect.left + rect.width * 0.3 :
        edge === "left" ? rect.left + 10 : rect.right - width - 10;
      Object.assign(box.style, {
        left: x + "px", top: (edge === "top" ? rect.top + 10 : edge === "bottom" ? rect.bottom - 78 : rect.top + rect.height * 0.2) + "px",
        width: (horizontal ? rect.width * 0.4 : width) + "px",
        height: (horizontal ? 68 : rect.height * 0.6) + "px",
      });
      box.addEventListener("dragover", splitDrop);
      box.addEventListener("drop", splitDrop);
      box.addEventListener("dragleave", () => box.removeAttribute("active"));
      doc.body.appendChild(box);
      targets.push(box);
    }
  }
  function finishSnapDrag(event, tab) {
    if (!deck || tab?.ownerGlobal !== win || tab.localName !== "tab") return false;
    const x = event.screenX - win.mozInnerScreenX;
    const y = event.screenY - win.mozInnerScreenY;
    const containsPoint = element => {
      const bounds = element.getBoundingClientRect();
      return x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
    };
    if (!containsPoint(deck)) return false;

    // Content can consume drag events before chrome sees a drop. Gecko still
    // reports the release position at dragend, so use it before detaching.
    const target = dragged === tab && targets.find(containsPoint);
    if (target) commitSnap(target.dataset.edge);
    return true;
  }

  function resizeStack(event) {
    const split = win.gBrowser.selectedTab?.splitview;
    if (!split?.hasAttribute("cuqui-stacked") || event.button !== 0 ||
        !event.target.closest?.(".split-view-splitter")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const divider = event.target.closest(".split-view-splitter");
    const rect = deck.getBoundingClientRect();
    divider.setPointerCapture(event.pointerId);
    function move(e) {
      const fraction = Math.max(.15, Math.min(.85, (e.clientY - rect.top) / rect.height));
      split.dataset.cuquiRatio = String(fraction);
      deck.style.setProperty("--cuqui-upper", String(fraction));
    }
    divider.addEventListener("pointermove", move);
    divider.addEventListener("lostpointercapture", () => {
      divider.removeEventListener("pointermove", move);
    }, { once: true });
  }
  deck?.addEventListener("pointerdown", resizeStack, true);
  function queueSnapCleanup() {
    win.setTimeout(clearTargets, 0);
  }
  win.__cuquiShowSnapTargets = showTargets;
  win.__cuquiFinishSnapDrag = finishSnapDrag;
  win.addEventListener("dragend", queueSnapCleanup, true);
  win.__cuquiRemoveSnap = () => {
    clearTargets();
    delete win.__cuquiShowSnapTargets;
    delete win.__cuquiFinishSnapDrag;
    deck?.removeEventListener("pointerdown", resizeStack, true);
    win.removeEventListener("dragend", queueSnapCleanup, true);
  };
  splitBtn.addEventListener("dragover", splitDrop);
  splitBtn.addEventListener("drop", splitDrop);
  splitBtn.addEventListener("dragleave", () => splitBtn.removeAttribute("drop-target"));

  const groupBtn = doc.createXULElement("toolbarbutton");
  groupBtn.id = "cuqui-group-btn";
  groupBtn.className = "cuqui-icon-btn";
  groupBtn.setAttribute(
    "tooltiptext",
    "Group Current Tab (Ctrl+Shift+G)"
  );
  groupBtn.addEventListener("command", () => {
    CuquiSpaces.createTabGroup(win);
  });

  const spaceBar = doc.createXULElement("hbox");
  spaceBar.id = "cuqui-space-bar";
  spaceBar.className = "cuqui-space-bar";
  spaceBar.setAttribute("align", "center");
  appendSpaceButtons(win, spaceBar);

  const themeBtn = doc.createXULElement("toolbarbutton");
  themeBtn.id = "cuqui-theme-btn";
  themeBtn.className = "cuqui-icon-btn";
  themeBtn.setAttribute("tooltiptext", "Toggle Cuqui Theme & Glass Studio");
  themeBtn.addEventListener("command", () => toggleWebUIPage(win, "theme"));

  const quick = doc.createXULElement("toolbarbutton");
  quick.id = "cuqui-quick-search";
  quick.className = "cuqui-icon-btn";
  quick.setAttribute("tooltiptext", "Quick search (Ctrl/⌘ + K)");
  quick.setAttribute("aria-label", "Quick search");
  quick.addEventListener("command", () => toggleQuickSearch(win, () => openOrFocusWebUIPage(win, "theme")));
  group.appendChild(quick);
  group.appendChild(layoutBtn);
  group.appendChild(splitBtn);
  group.appendChild(groupBtn);
  group.appendChild(spaceBar);
  group.appendChild(themeBtn);

  const anchor =
    doc.getElementById("nav-bar-overflow-button") ||
    doc.getElementById("PanelUI-button");
  if (anchor && anchor.parentElement === navBar) {
    navBar.insertBefore(group, anchor);
  } else {
    navBar.appendChild(group);
  }

  for (const iconName of ["layout-top.svg", "layout-sidebar.svg", "layout-rail.svg"]) {
    const preloader = new win.Image();
    preloader.src = `chrome://cuqui/content/icons/${iconName}`;
  }

  injectTabBarLogo(win);
}

function injectTabBarLogo(win) {
  const doc = win?.document;
  if (!doc || doc.getElementById("cuqui-tabbar-logo")) {
    return;
  }
  const tabsToolbar = doc.getElementById("TabsToolbar");
  if (!tabsToolbar) {
    return;
  }
  const logo = doc.createXULElement("image");
  logo.id = "cuqui-tabbar-logo";
  logo.className = "cuqui-tabbar-logo";
  logo.setAttribute("src", "chrome://branding/content/about-logo.png");
  logo.setAttribute("aria-hidden", "true");
  tabsToolbar.prepend(logo);
}

function hideRemovedSettings(doc) {
  if (!doc || doc.getElementById("cuqui-pruned-settings")) {
    return;
  }
  const style = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
  style.id = "cuqui-pruned-settings";
  style.textContent = `
    :root {
      font-family: system-ui, sans-serif;
      --border-radius-medium: 10px;
      --border-radius-large: 12px;
    }
    #categories {
      font: 14px system-ui, sans-serif;
      padding-block: 16px;
      background: color-mix(in srgb, currentColor 4%, transparent);
      border-inline-end: 1px solid color-mix(in srgb, currentColor 10%, transparent);
    }
    #categories moz-page-nav-button { margin-block: 2px; }
    .main-content .pane-container {
      max-width: 760px;
      width: 100%;
      margin-inline: auto;
      box-sizing: border-box;
      padding-inline: clamp(12px, 3vw, 36px);
    }
    #mainPrefPane { font: 14px/1.5 system-ui, sans-serif; }
    #mainPrefPane :is(h1, h2, h3) { font-family: inherit; font-weight: 600; }
    #mainPrefPane setting-group { margin-block-end: 22px; }
    #category-experimental,
    #category-more-from-mozilla,
    #helpButton,
    setting-group:has(#supportLinksGroup),
    setting-group:has(#newsletterSignUp) {
      display: none !important;
    }
  `;
  doc.documentElement.appendChild(style);
}

function syncSetup(win) {
  const root = win.document.documentElement;
  const active = win.gBrowser.selectedBrowser?.currentURI?.spec === pageUrl("welcome") &&
    !Services.prefs.getBoolPref("cuqui.onboardingCompleted", false) &&
    !Services.env.exists("CUQUI_SMOKE_TEST_OUT");
  root.toggleAttribute("cuqui-setup", active);
}

function attachShortcuts(win) {
  const onKeyDown = (ev) => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (win.document.documentElement.hasAttribute("cuqui-setup")) {
      // Keep navigation shortcuts out of setup while preserving window exit.
      if (ev.key === "F11" || (mod && /^(t|n|l|k|tab|[1-9]| )$/i.test(ev.key))) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
      return;
    }
    if (!mod) {
      return;
    }
    const key = ev.key?.toLowerCase();
    if (!ev.altKey && ((ev.shiftKey && ev.code === "Space") || (!ev.shiftKey && key === "k"))) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!ev.repeat) toggleQuickSearch(win, () => openOrFocusWebUIPage(win, "theme"));
    } else if (ev.altKey && key === "f" && !ev.repeat) {
        ev.preventDefault();
        Services.prefs.setBoolPref("cuqui.frameless", !Services.prefs.getBoolPref("cuqui.frameless", false));
        broadcastState();
      } else if (ev.shiftKey && key === "l") {
      ev.preventDefault();
      cycleLayout(win);
    } else if (ev.altKey && key === "s") {
      ev.preventDefault();
      CuquiSpaces.toggleSplitView(win);
      syncToolbarButtons(win);
    } else if (ev.shiftKey && key === "g") {
      ev.preventDefault();
      CuquiSpaces.createTabGroup(win);
    }
  };
  win.addEventListener("keydown", onKeyDown, true);
  win.__cuquiKeyHandler = onKeyDown;
}

function waitForTabReady(tab, predicate, timeoutMs = 15000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const poll = () => {
      try {
        if (predicate(tab)) {
          resolve(true);
          return;
        }
      } catch {
        // Retry until timeout.
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(poll, 100);
    };
    poll();
  });
}

async function waitFrames(win, extraMs = 250) {
  const raf = (targetWin) =>
    new Promise((resolve) => {
      const id = setTimeout(resolve, 60);
      try {
        targetWin.requestAnimationFrame(() => {
          clearTimeout(id);
          resolve();
        });
      } catch {
        clearTimeout(id);
        resolve();
      }
    });
  for (let i = 0; i < 4; i++) {
    await raf(win);
    const contentWin = win.gBrowser?.selectedBrowser?.contentWindow;
    if (contentWin && !contentWin.closed) {
      try {
        await raf(contentWin);
      } catch {
        // Ignore cross-compartment or closing content frames.
      }
    }
  }
  if (extraMs > 0) {
    await new Promise((r) => setTimeout(r, extraMs));
  }
}

async function captureWindowPng(win, outFile) {
  const doc = win.document;
  const width = Math.max(win.innerWidth || 1280, 960);
  const height = Math.max(win.innerHeight || 800, 640);
  const canvas = doc.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const { theme } = getAppearanceFromPrefs();
  const clearColor =
    theme === "morning-cuqui"
      ? "rgb(250, 244, 236)"
      : theme === "meadow-collar"
        ? "rgb(237, 243, 237)"
        : theme === "hearth-espresso"
          ? "rgb(20, 13, 10)"
          : "rgb(11, 17, 32)";

  const snapshot = await win.browsingContext.currentWindowGlobal.drawSnapshot(
    new win.DOMRect(0, 0, width, height),
    1,
    clearColor
  );
  ctx.drawImage(snapshot, 0, 0);
  snapshot.close();

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  const buffer = await blob.arrayBuffer();
  await IOUtils.write(outFile, new Uint8Array(buffer));
}

async function runSmokeTest(win) {
  const outPath = Services.env.get("CUQUI_SMOKE_TEST_OUT");
  const testUrl = Services.env.get("CUQUI_SMOKE_TEST_URL");
  const shotsDir = Services.env.exists("CUQUI_SCREENSHOTS_DIR")
    ? Services.env.get("CUQUI_SCREENSHOTS_DIR")
    : "";

  const report = {
    nativeLoaded: CuquiNative.isNativeLoaded(),
    nativeLoadError: CuquiNative.loadError(),
    rustVersion: CuquiNative.version(),
    chromeCssLoaded: false,
    controlsVisible: false,
    railCollapsedWidth: 0,
    topbarSidebarHidden: false,
    welcomeWindowVisible: false,
    webuiLoaded: false,
    webuiHasBridge: false,
    webuiPageAttr: "",
    testPageLoaded: false,
    testPageUrl: testUrl || "",
    spacesSwitched: false,
    tabGroupCreated: false,
    splitViewCreated: false,
    tabDiscarded: false,
    discardedCount: 0,
    adblockBlockedCount: 0,
    screenshots: [],
    error: null,
  };

  try {
    if (shotsDir) {
      await IOUtils.makeDirectory(shotsDir, { ignoreExisting: true });
      win.resizeTo(1280, 800);
    }
    await waitFrames(win, 300);

    report.chromeCssLoaded = Boolean(
      win
        .getComputedStyle(win.document.documentElement)
        .getPropertyValue("--cuqui-accent")
        .trim()
    );
    report.controlsVisible = Boolean(
      (win.document.getElementById("cuqui-controls-group")?.getBoundingClientRect()
        .width || 0) > 120
    );

    // 1. Open Cuqui Start Page (Compact Top Bar + Midnight Atlas)
    if (win.BROWSER_NEW_TAB_URL !== pageUrl("start")) {
      throw new Error("Unexpected new tab route: " + win.BROWSER_NEW_TAB_URL);
    }
    const homeTabs = Array.from(win.gBrowser.tabs).filter(tab =>
      tab.linkedBrowser.currentURI?.spec === pageUrl("start"));
    if (homeTabs.length > 1) throw new Error("Duplicate home tabs at startup");
    const webuiTab = win.gBrowser.addTrustedTab("about:home");
    win.gBrowser.selectedTab = webuiTab;
    const webuiOk = await waitForTabReady(webuiTab, (tab) => {
      const doc = tab.linkedBrowser?.contentDocument;
      const root = doc?.getElementById("root");
      return (
        doc?.readyState === "complete" &&
        root?.getAttribute("data-cuqui-ready") === "true"
      );
    });
    const webuiDoc = webuiTab.linkedBrowser?.contentDocument;
    if (webuiOk && win.gURLBar.value !== "") {
      throw new Error("Cuqui home should have an empty address bar");
    }
    report.webuiLoaded = Boolean(webuiOk);
    report.webuiHasBridge = Boolean(
      webuiTab.linkedBrowser?.contentWindow?.cuquiGecko
    );
    report.webuiPageAttr =
      webuiDoc?.getElementById("root")?.getAttribute("data-cuqui-page") || "";

    if (shotsDir) {
      await waitFrames(win, 300);
      const p1 = PathUtils.join(shotsDir, "01-topbar-midnight-atlas.png");
      await captureWindowPng(win, p1);
      report.screenshots.push(p1);
    }

    // 2. Load local HTTP test page & exercise live Rust Necko adblocking
    let httpTab = null;
    if (testUrl) {
      httpTab = win.gBrowser.addTrustedTab(testUrl);
      win.gBrowser.selectedTab = httpTab;
      const httpOk = await waitForTabReady(httpTab, (tab) => {
        const uri = tab.linkedBrowser?.currentURI?.spec || "";
        return uri.startsWith(testUrl) && !tab.hasAttribute("busy");
      });
      await waitFrames(win, 700);
      if (httpOk && !win.gURLBar.value) {
        throw new Error("Address bar should show the URL of a regular webpage");
      }
      report.testPageLoaded = Boolean(httpOk);
    }

    // 3. Switch to Vertical Glass Sidebar + create Tab Group + toggle Split View
    setLayout(win, "vertical-sidebar");
    await waitFrames(win, 250);

    const themeTab = openOrFocusWebUIPage(win, "theme");
    await waitForTabReady(themeTab, (tab) => {
      const doc = tab.linkedBrowser?.contentDocument;
      return (
        doc?.getElementById("root")?.getAttribute("data-cuqui-ready") === "true"
      );
    });

    if (themeTab.linkedBrowser.currentURI?.spec !== pageUrl("theme") || win.gURLBar.value !== "") {
      throw new Error("Cuqui settings should have an empty address bar");
    }

    const createdGroup = CuquiSpaces.createTabGroup(win, "Design", "orange");
    report.tabGroupCreated = Boolean(createdGroup && createdGroup.tabs?.length >= 1);

    const splitResult = CuquiSpaces.toggleSplitView(win);
    syncToolbarButtons(win);
    report.splitViewCreated = Boolean(
      splitResult.active && win.gBrowser.splitViews?.length >= 1
    );

    if (shotsDir) {
      await waitFrames(win, 350);
      const p2 = PathUtils.join(shotsDir, "02-sidebar-splitview-tabgroups.png");
      await captureWindowPng(win, p2);
      report.screenshots.push(p2);
    }

    // Dissolve split view cleanly before testing Rail + Morning Cuqui
    if (win.gBrowser.selectedTab?.splitview) {
      CuquiSpaces.toggleSplitView(win);
      syncToolbarButtons(win);
    }

    // 4. Switch to Collapsed Icon Rail + Morning Cuqui (Apple Light Glass)
    Services.prefs.setStringPref("cuqui.theme", "morning-cuqui");
    setLayout(win, "collapsed-sidebar");
    broadcastState();
    await waitFrames(win, 400);
    report.railCollapsedWidth = Math.round(
      win.document.getElementById("sidebar-container")?.getBoundingClientRect()
        .width || 0
    );
    if (shotsDir) {
      const p3 = PathUtils.join(shotsDir, "03-rail-morning-cuqui.png");
      await captureWindowPng(win, p3);
      report.screenshots.push(p3);
    }

    // 5. Switch to Welcome Onboarding + Compact Top Bar + Midnight Atlas
    if (shotsDir) {
      Services.prefs.setStringPref("cuqui.theme", "midnight-atlas");
      setLayout(win, "compact-top-bar");
      broadcastState();
      const welcomeTab = openOrFocusWebUIPage(win, "welcome");
      await waitForTabReady(welcomeTab, (tab) => {
        const doc = tab.linkedBrowser?.contentDocument;
        const cWin = tab.linkedBrowser?.contentWindow;
        const ready =
          doc?.getElementById("root")?.getAttribute("data-cuqui-ready") === "true";
        const setupEl = doc?.querySelector(".cuqui-setup-window");
        if (!ready || !setupEl || !cWin) {
          return false;
        }
        const rect = setupEl.getBoundingClientRect();
        const op = parseFloat(cWin.getComputedStyle(setupEl).opacity || "0");
        return rect.height > 300 && op >= 0.9;
      });
      await waitFrames(win, 300);
      const sc = win.document.getElementById("sidebar-container");
      report.topbarSidebarHidden = Boolean(
        sc?.hidden || (sc?.getBoundingClientRect().width || 0) === 0
      );
      const wDoc = welcomeTab.linkedBrowser?.contentDocument;
      const wWin = welcomeTab.linkedBrowser?.contentWindow;
      const wSetup = wDoc?.querySelector(".cuqui-setup-window");
      report.welcomeWindowVisible = Boolean(
        wSetup &&
          wWin &&
          wSetup.getBoundingClientRect().height > 300 &&
          parseFloat(wWin.getComputedStyle(wSetup).opacity || "0") >= 0.9
      );
      const p4 = PathUtils.join(shotsDir, "04-welcome-onboarding.png");
      await captureWindowPng(win, p4);
      report.screenshots.push(p4);
    }

    // 6. Test Space switching & background remote tab discarding
    const studioActive = CuquiSpaces.switchSpace(win, "studio");
    const discardedCount = CuquiSpaces.sleepBackgroundTabsNow(win);
    const personalActive = CuquiSpaces.switchSpace(win, "personal");
    report.spacesSwitched =
      studioActive === "studio" && personalActive === "personal";
    report.discardedCount = discardedCount;
    report.tabDiscarded = discardedCount >= 1 || !httpTab;
  } catch (err) {
    report.error = String(err);
  } finally {
    try {
      await IOUtils.writeUTF8(outPath, JSON.stringify(report, null, 2));
    } catch {
      // Ignore write failures on exit.
    }
    setTimeout(() => {
      Services.startup.quit(Ci.nsIAppStartup.eForceQuit);
    }, 100);
  }
}

export const CuquiChrome = {
  init(win) {
    if (!win || win.closed) {
      return;
    }

    ensureGlobalObservers();
    // The home page may have loaded before delayed startup installed the observer.
    for (const browser of win.gBrowser.browsers) {
      routeHome(browser);
      if (browser.currentURI?.spec.startsWith(CUQUI_WEBUI_BASE) &&
          browser.contentDocument?.documentURI.startsWith(CUQUI_WEBUI_BASE)) {
        attachWebUIBridge(browser.contentDocument);
      }
    }
    setTimeout(() => CuquiAddons.ensureDefaultAddons(), 3000);

    const layout = Services.prefs.getStringPref(
      "cuqui.layout",
      "compact-top-bar"
    );
    injectToolbarControls(win);
    applyLayoutToWindow(win, layout);
    const syncTheme = () => {
      applyAppearanceToWindow(win);
      broadcastState(win);
    };
    win.addEventListener("windowlwthemeupdate", syncTheme);
    win.__cuquiRemoveThemeSync = () => win.removeEventListener("windowlwthemeupdate", syncTheme);
    attachShortcuts(win);
    syncSetup(win);
    win.__cuquiRemoveBangs = attachBangs(win);
    CuquiKeyboard.init(win);
    CuquiResources.init(win);
    CuquiBrowserEffects.init(win);

    const gBrowser = win.gBrowser;
    if (gBrowser) {
      for (const tab of Array.from(gBrowser.tabs)) {
        CuquiSpaces.ensureTabTagged(win, tab);
      }

      const tabContainer = gBrowser.tabContainer;
      tabContainer.addEventListener("TabOpen", (ev) => {
        CuquiSpaces.ensureTabTagged(win, ev.target);
      });
      tabContainer.addEventListener("TabSelect", (ev) => {
        syncSetup(win);
        const tab = ev.target;
        if (tab?.dataset?.cuquiSleeping) {
          delete tab.dataset.cuquiSleeping;
        }
        CuquiSpaces.ensureTabTagged(win, tab);
        syncToolbarButtons(win);
      });

      const progressListener = {
        onLocationChange(browser, progress, request, location) {
          if (progress?.isTopLevel && location?.spec === "about:home") {
            win.setTimeout(() => routeHome(browser), 0);
          }
          if (browser === gBrowser.selectedBrowser) {
            syncSetup(win);
            syncToolbarButtons(win);
          }
        },
      };
      gBrowser.addTabsProgressListener(progressListener);
      win.__cuquiProgressListener = progressListener;
    }

    const timerId = setInterval(() => {
      const thresholdMs = Services.prefs.getIntPref("cuqui.idleSleepMs", 300000);
      CuquiSpaces.sleepIdleTabs(win, thresholdMs);
    }, 30000);
    windowTimers.set(win, timerId);

    if (Services.env.exists("CUQUI_SMOKE_TEST_OUT")) {
      runSmokeTest(win);
    }
  },

  uninit(win) {
    win.__cuquiRemoveBangs?.();
    CuquiResources.uninit(win);
    CuquiBrowserEffects.uninit(win);
    CuquiKeyboard.uninit(win);
    win.__cuquiRemoveThemeSync?.();
    win.__cuquiRemoveSnap?.();
    const timerId = windowTimers.get(win);
    if (timerId) {
      clearInterval(timerId);
      windowTimers.delete(win);
    }
    if (win?.__cuquiKeyHandler) {
      try {
        win.removeEventListener("keydown", win.__cuquiKeyHandler, true);
      } catch {
        // Ignore teardown errors.
      }
      delete win.__cuquiKeyHandler;
    }
    if (win?.__cuquiProgressListener && win.gBrowser) {
      try {
        win.gBrowser.removeTabsProgressListener(win.__cuquiProgressListener);
      } catch {
        // Ignore teardown errors.
      }
      delete win.__cuquiProgressListener;
    }
  },
};
