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
import { registerSpotify } from "moz-src:///browser/components/cuqui/CuquiSpotify.sys.mjs";
import { registerSmoothScroll } from "moz-src:///browser/components/cuqui/CuquiSmoothScroll.sys.mjs";
import { CuquiKeyboard } from "moz-src:///browser/components/cuqui/CuquiKeyboard.sys.mjs";
import { installLiquidGlass } from "moz-src:///browser/components/cuqui/CuquiLiquidGlass.sys.mjs";
import { CuquiResources } from "moz-src:///browser/components/cuqui/CuquiResources.sys.mjs";
import {
  clearSyncedRecentSearches,
  getQuickSearchGlassStatus,
  preloadQuickSearchGlass,
  toggleQuickSearch,
} from "moz-src:///browser/components/cuqui/CuquiSearch.sys.mjs";
import { installTabSnap } from "moz-src:///browser/components/cuqui/CuquiTabSnap.sys.mjs";
import { CuquiSpaces } from "moz-src:///browser/components/cuqui/CuquiSpaces.sys.mjs";
import { initMediaProtection } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";
import { CuquiUpdates } from "moz-src:///browser/components/cuqui/CuquiUpdates.sys.mjs";
import { buildWebsiteThemeCSS } from "moz-src:///browser/components/cuqui/CuquiWebsiteThemes.sys.mjs";

const BUILD = /* CUQUI_BUILD */ {};
// WebCompat 1892073 targets *.snapchat.com. Explicit false opts release
// builds into the Chrome UA intervention. Cuqui defaults to disabled.
const SNAPCHAT_DISABLED = "extensions.webcompat.disabled_interventions.1892073";
const LAST_BUILD_PREF = "cuqui.lastBuild";
const WHATS_NEW_PREF = "cuqui.lastWhatsNewVersion";
const WHATS_NEW_RELEASE_KEY = "2026-12-liquid-spotlight";
const CUQUI_WEBUI_BASE = "chrome://cuqui/content/webui/index.html";
const SIGNATURE_THEMES = new Set(["cerulean-horizon", "ember-satin", "verdant-pulse", "petal-prism", "glacial-current", "solar-fault", "mulberry-dusk", "ultraviolet-fold", "aurora-flutes", "cobalt-reverie"]);
const VALID_THEMES = new Set([
  ...SIGNATURE_THEMES,
  "midnight-atlas",
  "hearth-espresso",
  "morning-cuqui",
  "meadow-collar",
  "violet-night",
  "deep-tide",
  "peach-bloom",
  "blue-mist",
]);
const LIGHT_THEMES = new Set(["morning-cuqui", "meadow-collar", "peach-bloom", "blue-mist", "petal-prism"]);
const VALID_GLASS = new Set(["soft", "crystal", "mist"]);
const VALID_SHADERS = new Set(["calm-mesh", "tactile-grain", "fluid-warp",
  ...Array.from(SIGNATURE_THEMES, id => "signature-" + id)]);
// Migrate removed character presets to the closest remaining regular theme.
const RETIRED_THEMES = new Map([
  ["subaru-ember", "hearth-espresso"],
  ["astolfo-blossom", "peach-bloom"],
  ["astolfo-white", "morning-cuqui"],
  ["alya", "peach-bloom"],
]);

function selectPresetShader(theme) {
  const previous = Services.prefs.getStringPref("cuqui.shader", "calm-mesh");
  if (SIGNATURE_THEMES.has(theme)) {
    Services.prefs.setStringPref("cuqui.shader", "signature-" + theme);
  } else if (previous.startsWith("signature-")) {
    Services.prefs.setStringPref("cuqui.shader", "calm-mesh");
  }
}
const VALID_LAYOUTS = new Set([
  "compact-top-bar",
  "vertical-sidebar",
  "collapsed-sidebar",
]);

const windowTimers = new WeakMap();
let globalObserversInstalled = false;
let smokeStarted = false;

const CURSOR_PREF = "cuqui.cursorPack";
let cursorSheet;
let cursorsLoaded = false;

function cursorCSS(icons) {
  if (!Array.isArray(icons) || icons.length !== 3) throw Error("Invalid cursor pack");
  const [normal, link, text] = icons.map(({ url, x, y }) => {
    if (typeof url !== "string" || url.length > 12000 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(url) ||
        ![x, y].every(n => Number.isInteger(n) && n >= 0 && n < 32)) {
      throw Error("Invalid cursor");
    }
    return `url("${url}") ${x} ${y}`;
  });
  // A rule on the root alone loses to any cursor declared on a descendant.
  // Inherit at user priority so nested icons follow their button or editor.
  return `
    *, *::before, *::after { cursor: inherit !important; }
    :root { cursor: ${normal}, auto !important; }
    :any-link, button:enabled, summary, select:enabled, label[for], toolbarbutton,
    .tabbrowser-tab, menu, menuitem, [onclick], [role="button"], [role="link"],
    [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"],
    input:is([type="button"], [type="submit"], [type="reset"], [type="image"],
      [type="checkbox"], [type="radio"], [type="file"], [type="range"], [type="color"]):enabled {
      cursor: ${link}, pointer !important;
    }
    textarea, input:is(:not([type]), [type="text"], [type="search"], [type="email"],
      [type="password"], [type="tel"], [type="url"], [type="number"]),
    [contenteditable]:not([contenteditable="false"]), [role="textbox"], #urlbar-input {
      cursor: ${text}, text !important;
    }
    :disabled, [aria-disabled="true"] { cursor: ${normal}, default !important; }
    splitter, .split-view-splitter, [role="separator"] { cursor: revert !important; }
  `;
}

function applyCursors(pack) {
  const css = pack.name === "System" ? "" : cursorCSS(pack.icons);
  if (!css && !cursorSheet) return;
  const sheets = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
  const next = css ? Services.io.newURI("data:text/css;charset=utf-8," + encodeURIComponent(css)) : null;
  if (next && cursorSheet?.equals(next)) return;
  if (next) sheets.loadAndRegisterSheet(next, sheets.USER_SHEET);
  if (cursorSheet) sheets.unregisterSheet(cursorSheet, sheets.USER_SHEET);
  cursorSheet = next;
}

function readCursors() {
  return JSON.parse(Services.prefs.getStringPref(CURSOR_PREF, '{"name":"System"}'));
}

function cursorState(pack) {
  return JSON.stringify({ active: pack.name, custom: pack.name === "Custom" ? pack.icons : pack.custom });
}
let transparencyStateTimer;
let buildUpgradeChecked = false;

function checkBuildUpgrade() {
  if (buildUpgradeChecked) return;
  buildUpgradeChecked = true;
  const current = typeof BUILD.cuqui === "string" ? BUILD.cuqui : "";
  if (!current || Services.env.exists("CUQUI_SMOKE_TEST_OUT")) return;
  const previous = Services.prefs.getStringPref(LAST_BUILD_PREF, "");
  if (previous !== current) {
    Services.prefs.setStringPref(LAST_BUILD_PREF, current);
    const isExistingProfile =
      Boolean(previous) || Services.prefs.getBoolPref("cuqui.onboardingCompleted", false);
    if (isExistingProfile) {
      try {
        Services.obs.notifyObservers(null, "startupcache-invalidate");
        Services.appinfo.invalidateCachesOnRestart?.();
      } catch (error) {
        console.warn("Cuqui: could not invalidate startup cache", String(error));
      }
    }
  }
}

function currentWhatsNewVersion() {
  return BUILD.cuqui ? `${BUILD.cuqui}:${WHATS_NEW_RELEASE_KEY}` : WHATS_NEW_RELEASE_KEY;
}

function maybeOpenWhatsNew(win) {
  if (!win || win.closed || Services.env.exists("CUQUI_SMOKE_TEST_OUT")) return;
  if (win.browsingContext?.usePrivateBrowsing) return;
  if (!Services.prefs.getBoolPref("cuqui.onboardingCompleted", false)) return;
  const current = currentWhatsNewVersion();
  const seen = Services.prefs.getStringPref(WHATS_NEW_PREF, "");
  if (seen === current) return;
  Services.prefs.setStringPref(WHATS_NEW_PREF, current);
  setTimeout(() => {
    if (!win.closed && win.gBrowser) {
      openOrFocusWebUIPage(win, "whats-new");
    }
  }, 700);
}

function pageUrl(page) {
  return `${CUQUI_WEBUI_BASE}?page=${page}`;
}

function isCuquiWebUIRoute(uri) {
  return ["start", "theme", "reading", "welcome", "whats-new", "designer", "effects"]
    .some(page => uri?.split("#")[0] === pageUrl(page));
}

function webNavigationURL(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}

function isTrustedNavigationTarget(url) {
  return ["start", "theme", "reading", "welcome", "whats-new"].some(page => url === pageUrl(page)) ||
    ["about:addons", "about:preferences", "about:preferences#privacy", "about:preferences#search"].includes(url);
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
  if (trimmed === "cuqui://whats-new") return pageUrl("whats-new");

  if (["about:addons", "about:preferences", "about:preferences#privacy", "about:preferences#search"].includes(trimmed)) return trimmed;
  if (/^https?:/i.test(trimmed)) return webNavigationURL(trimmed);

  if (
    !trimmed.includes(" ") &&
    /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/.*)?$/i.test(trimmed)
  ) {
    return webNavigationURL(`http://${trimmed}`);
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[^:/\s]+:\d+(?:\/|$)/.test(trimmed)) {
    return null;
  }
  if (!trimmed.includes(" ") && trimmed.includes(".")) {
    return webNavigationURL(`https://${trimmed}`);
  }

  return null;
}

function detectLightweightMode() {
  // Gecko reports physical memory in bytes and logical processor count.
  const read = key => {
    try { return Number(Services.sysinfo.getProperty(key)); }
    catch { return 0; }
  };
  const memory = read("memsize");
  const cores = read("cpucount");
  return (memory > 0 && memory <= 8 * 1024 ** 3) || (cores > 0 && cores <= 4);
}

const lightweightDefault = detectLightweightMode();

const CUSTOM_THEMES_PREF = "cuqui.customThemes";

function validColors(value) {
  return ["frame", "toolbar", "ink", "accent"].every(key =>
    isHexColor(value?.[key]));
}

function customThemes() {
  try {
    const list = JSON.parse(Services.prefs.getStringPref(CUSTOM_THEMES_PREF, "[]"));
    return list.filter(t => validColors(t) && typeof t.name === "string" &&
      typeof t.id === "string" && t.id.startsWith("custom-"));
  } catch {
    return [];
  }
}

function customPalette(win, colors) {
  const frame = parseCssColor(win, colors.frame);
  const toolbar = parseCssColor(win, colors.toolbar);
  const dark = isDarkColor(frame);
  return {
    dark,
    ...buildDynamicNativePalette(win, dark, {
      frame, toolbar, panel: toolbar, ink: parseCssColor(win, colors.ink),
      tabLine: parseCssColor(win, colors.accent),
    }),
  };
}

const EFFECTS_PREF = "cuqui.customEffects";
function savedEffects() {
  try {
    return JSON.parse(Services.prefs.getStringPref(EFFECTS_PREF, "[]")).filter(e =>
      typeof e?.id === "string" && e.id.startsWith("effect-") &&
      typeof e.label === "string" && typeof e.source === "string" && e.source.length <= 8192);
  } catch {
    return [];
  }
}

function getAppearanceFromPrefs() {
  let theme = Services.prefs.getStringPref("cuqui.theme", "midnight-atlas");
  if (RETIRED_THEMES.has(theme)) {
    theme = RETIRED_THEMES.get(theme);
    Services.prefs.setStringPref("cuqui.theme", theme);
  }
  const savedThemes = customThemes();
  const custom = savedThemes.find(t => t.id === theme);
  const glass = Services.prefs.getStringPref("cuqui.glass", "crystal");
  const savedShader = Services.prefs.getStringPref("cuqui.shader", "calm-mesh");
  const effects = savedEffects();
  const shader = ["ripple-rings", "liquid-silk", "aurora-drift"].includes(savedShader)
    ? "fluid-warp" : savedShader;
  const layout = Services.prefs.getStringPref("cuqui.layout", "compact-top-bar");
  // Live Glass is opt-in. Old backdrop preferences must not enable it implicitly.
  const pureTint = Services.prefs.getStringPref("cuqui.pureTint", "#101116");
  const liveGlass = Services.prefs.getBoolPref("cuqui.liveGlass", false);
  return {
    savedThemes,
    customId: custom?.id,
    theme: custom && !isDarkColor({
      r: parseInt(custom.frame.slice(1, 3), 16),
      g: parseInt(custom.frame.slice(3, 5), 16),
      b: parseInt(custom.frame.slice(5), 16),
    }) ? "morning-cuqui" : VALID_THEMES.has(theme) ? theme : "midnight-atlas",
    glass: VALID_GLASS.has(glass) ? glass : "crystal",
    effects,
    shader: VALID_SHADERS.has(shader) || effects.some(e => e.id === shader) ? shader : "calm-mesh",
    layout: VALID_LAYOUTS.has(layout) ? layout : "compact-top-bar",
    compactDensity: Services.prefs.getIntPref("browser.uidensity", 0) === 1,
    tabSnap: Services.prefs.getBoolPref("cuqui.tabSnap", true),
    smoothScroll: Services.prefs.getBoolPref("general.smoothScroll", true),
    showSpaces: Services.prefs.getBoolPref("cuqui.showSpaces", true),
    frameless: Services.prefs.getBoolPref("cuqui.frameless", false),
    startOptions: Services.prefs.getStringPref("cuqui.startOptions", "{}"),
    quickSearchOptions: Services.prefs.getStringPref("cuqui.quickSearch", "{}"),
    liveGlass,
    pureGlass: Services.appinfo.OS === "WINNT" && Services.prefs.getBoolPref("cuqui.pureGlass", false),
    pureTint: isHexColor(pureTint) ? pureTint : "#101116",
    pureFrost: Math.max(0, Math.min(100, Services.prefs.getIntPref("cuqui.pureFrost", 35))),
    pureBlur: Math.max(0, Math.min(45, Services.prefs.getIntPref("cuqui.pureBlur", 14))),
    reactiveGlass: Services.prefs.getBoolPref("cuqui.reactiveGlass", true),
    glassComponents: Services.prefs.getBoolPref("cuqui.glassComponents", true),
    glassFollowTheme: Services.prefs.getBoolPref("cuqui.glassFollowTheme", !Services.prefs.prefHasUserValue("cuqui.frostColor")),
    glassRadius: Math.max(0, Math.min(24, Services.prefs.getIntPref("cuqui.glassRadius", 14))),
    frostColor: readFrostColor(),
    frostTint: Math.max(0, Math.min(100, Services.prefs.getIntPref("cuqui.frostTint", 16))),
    windows: Services.appinfo.OS === "WINNT",
    preferCuquiTheme: Services.prefs.getBoolPref("cuqui.preferCuquiTheme", true),
    themeWebsites: Services.prefs.getBoolPref("cuqui.themeWebsites", true),
    lightweight: Services.prefs.getBoolPref("cuqui.lightweight", lightweightDefault),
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
    // Keep an empty HTTP(S) address as an editable placeholder.
    if (!/^https?:\/\/$/i.test(url) && !webNavigationURL(url)) continue;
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

const DEFAULT_FIREFOX_THEME_ID = "default-theme@mozilla.org";
const FIREFOX_THEME_NAMES = {
  "firefox-compact-light@mozilla.org": "Firefox Light",
  "firefox-compact-dark@mozilla.org": "Firefox Dark",
  "firefox-alpenglow@mozilla.org": "Firefox Alpenglow",
};
const CHROME_NATIVE_VARS = [
  "--cuqui-canvas", "--cuqui-canvas-mid", "--cuqui-canvas-glow",
  "--cuqui-inset-bg", "--cuqui-toolbox-bg", "--cuqui-toolbar-bg",
  "--cuqui-card-bg", "--cuqui-elevated-bg", "--cuqui-hover-bg",
  "--cuqui-border", "--cuqui-border-subtle", "--cuqui-specular-top",
  "--cuqui-ink", "--cuqui-ink-secondary", "--cuqui-ink-muted",
  "--cuqui-accent", "--cuqui-accent-soft", "--cuqui-https", "--cuqui-https-bg",
  "--cuqui-shadow-window", "--cuqui-shadow-elevated", "--cuqui-focus-ring",
];

const NATIVE_DARK = {
  chrome: {
    "--cuqui-canvas": "#0b1120",
    "--cuqui-canvas-mid": "#17223b",
    "--cuqui-canvas-glow": "#303f6a",
    "--cuqui-inset-bg": "rgba(12, 19, 36, 0.54)",
    "--cuqui-toolbox-bg": "rgba(20, 31, 56, 0.66)",
    "--cuqui-toolbar-bg": "rgba(20, 31, 56, 0.58)",
    "--cuqui-card-bg": "rgba(25, 38, 68, 0.72)",
    "--cuqui-elevated-bg": "rgba(24, 36, 66, 0.90)",
    "--cuqui-hover-bg": "rgba(38, 54, 92, 0.74)",
    "--cuqui-border": "rgba(245, 237, 227, 0.14)",
    "--cuqui-border-subtle": "rgba(245, 237, 227, 0.08)",
    "--cuqui-specular-top": "rgba(255, 248, 238, 0.22)",
    "--cuqui-ink": "#f6efe7",
    "--cuqui-ink-secondary": "rgba(246, 239, 231, 0.78)",
    "--cuqui-ink-muted": "rgba(246, 239, 231, 0.54)",
    "--cuqui-accent": "#da9a63",
    "--cuqui-accent-soft": "rgba(218, 154, 99, 0.18)",
    "--cuqui-https": "#889887",
    "--cuqui-https-bg": "rgba(136, 152, 135, 0.16)",
    "--cuqui-shadow-window": "0 22px 54px rgba(4, 8, 18, 0.56), 0 4px 16px rgba(4, 8, 18, 0.34)",
    "--cuqui-shadow-elevated": "0 18px 46px rgba(4, 8, 18, 0.58), 0 2px 10px rgba(4, 8, 18, 0.32)",
    "--cuqui-focus-ring": "0 0 0 2.5px rgba(218, 154, 99, 0.38)",
  },
  webui: {
    "--bg-canvas": "#0b1120",
    "--bg-canvas-mid": "#17223b",
    "--bg-canvas-glow": "#303f6a",
    "--bg-viewport": "rgba(13, 20, 38, 0.72)",
    "--glass-inset": "rgba(12, 19, 36, 0.44)",
    "--glass-shell": "rgba(20, 31, 56, 0.56)",
    "--glass-card": "rgba(25, 38, 68, 0.62)",
    "--glass-elevated": "rgba(28, 41, 72, 0.78)",
    "--glass-hover": "rgba(38, 54, 92, 0.68)",
    "--glass-active": "rgba(218, 154, 99, 0.16)",
    "--border-glass": "rgba(245, 237, 227, 0.14)",
    "--border-glass-subtle": "rgba(245, 237, 227, 0.08)",
    "--border-specular-top": "rgba(255, 248, 238, 0.22)",
    "--ink-primary": "#f6efe7",
    "--ink-secondary": "rgba(246, 239, 231, 0.74)",
    "--ink-muted": "rgba(246, 239, 231, 0.50)",
    "--accent-primary": "#da9a63",
    "--accent-primary-hover": "#e5ae7d",
    "--accent-primary-pressed": "#b4754c",
    "--ink-on-accent": "#1e140e",
    "--accent-secondary": "#889887",
    "--accent-soft": "rgba(218, 154, 99, 0.16)",
    "--status-https": "#889887",
    "--status-https-bg": "rgba(136, 152, 135, 0.16)",
    "--status-warning": "#e5ae7d",
    "--status-danger": "#d97c6c",
    "--collar-dot": "#9c64a5",
    "--shadow-window": "0 28px 72px rgba(4, 8, 18, 0.62), 0 4px 18px rgba(4, 8, 18, 0.36)",
    "--shadow-elevated": "0 18px 46px rgba(4, 8, 18, 0.54), 0 2px 10px rgba(4, 8, 18, 0.30)",
    "--focus-ring": "0 0 0 3px rgba(218, 154, 99, 0.36)",
    "--setup-glass": "rgba(39, 39, 41, 0.74)",
    "--setup-ink": "#ffffff",
    "--setup-ink-muted": "#cccccc",
    "--setup-tile-bg": "rgba(42, 42, 44, 0.62)",
    "--setup-tile-active": "rgba(255, 255, 255, 0.10)",
    "--setup-hairline": "rgba(255, 255, 255, 0.12)",
    "--setup-cta-bg": "#efeae4",
    "--setup-cta-ink": "#1d1d1f",
    "--setup-focus": "#2997ff",
  },
  shaderColors: ["#0B1120", "#17223B", "#303F6A", "#DA9A63"],
};

const NATIVE_LIGHT = {
  chrome: {
    "--cuqui-canvas": "#faf4ec",
    "--cuqui-canvas-mid": "#f1e3d2",
    "--cuqui-canvas-glow": "#e5ceb3",
    "--cuqui-inset-bg": "rgba(242, 232, 219, 0.70)",
    "--cuqui-toolbox-bg": "rgba(255, 251, 245, 0.74)",
    "--cuqui-toolbar-bg": "rgba(255, 251, 245, 0.68)",
    "--cuqui-card-bg": "rgba(255, 253, 249, 0.86)",
    "--cuqui-elevated-bg": "rgba(255, 252, 248, 0.94)",
    "--cuqui-hover-bg": "rgba(255, 255, 255, 0.92)",
    "--cuqui-border": "rgba(48, 63, 106, 0.12)",
    "--cuqui-border-subtle": "rgba(48, 63, 106, 0.07)",
    "--cuqui-specular-top": "rgba(255, 255, 255, 0.82)",
    "--cuqui-ink": "#222e4f",
    "--cuqui-ink-secondary": "rgba(34, 46, 79, 0.78)",
    "--cuqui-ink-muted": "rgba(34, 46, 79, 0.54)",
    "--cuqui-accent": "#b4754c",
    "--cuqui-accent-soft": "rgba(180, 117, 76, 0.15)",
    "--cuqui-https": "#5a745c",
    "--cuqui-https-bg": "rgba(90, 116, 92, 0.14)",
    "--cuqui-shadow-window": "0 20px 48px rgba(48, 63, 106, 0.14), 0 4px 14px rgba(103, 67, 55, 0.08)",
    "--cuqui-shadow-elevated": "0 16px 40px rgba(48, 63, 106, 0.18), 0 2px 8px rgba(48, 63, 106, 0.08)",
    "--cuqui-focus-ring": "0 0 0 2.5px rgba(180, 117, 76, 0.30)",
  },
  webui: {
    "--bg-canvas": "#faf4ec",
    "--bg-canvas-mid": "#f1e3d2",
    "--bg-canvas-glow": "#e5ceb3",
    "--bg-viewport": "rgba(255, 252, 247, 0.72)",
    "--glass-inset": "rgba(242, 232, 219, 0.52)",
    "--glass-shell": "rgba(255, 251, 245, 0.66)",
    "--glass-card": "rgba(255, 252, 248, 0.74)",
    "--glass-elevated": "rgba(255, 252, 248, 0.84)",
    "--glass-hover": "rgba(255, 255, 255, 0.86)",
    "--glass-active": "rgba(180, 117, 76, 0.13)",
    "--border-glass": "rgba(48, 63, 106, 0.10)",
    "--border-glass-subtle": "rgba(48, 63, 106, 0.06)",
    "--border-specular-top": "rgba(255, 255, 255, 0.76)",
    "--ink-primary": "#222e4f",
    "--ink-secondary": "rgba(34, 46, 79, 0.72)",
    "--ink-muted": "rgba(34, 46, 79, 0.48)",
    "--accent-primary": "#b4754c",
    "--accent-primary-hover": "#a1643d",
    "--accent-primary-pressed": "#8c5431",
    "--ink-on-accent": "#fffbf6",
    "--accent-secondary": "#5a745c",
    "--accent-soft": "rgba(180, 117, 76, 0.14)",
    "--status-https": "#5a745c",
    "--status-https-bg": "rgba(90, 116, 92, 0.14)",
    "--status-warning": "#b4754c",
    "--status-danger": "#b54d42",
    "--collar-dot": "#9c64a5",
    "--shadow-window": "0 24px 64px rgba(48, 63, 106, 0.16), 0 4px 16px rgba(103, 67, 55, 0.08)",
    "--shadow-elevated": "0 16px 40px rgba(48, 63, 106, 0.18), 0 2px 8px rgba(48, 63, 106, 0.08)",
    "--focus-ring": "0 0 0 3px rgba(180, 117, 76, 0.28)",
    "--setup-glass": "rgba(245, 245, 247, 0.80)",
    "--setup-ink": "#1d1d1f",
    "--setup-ink-muted": "#7a7a7a",
    "--setup-tile-bg": "#ffffff",
    "--setup-tile-active": "#fafafc",
    "--setup-hairline": "#e0e0e0",
    "--setup-cta-bg": "#1d1d1f",
    "--setup-cta-ink": "#ffffff",
    "--setup-focus": "#0071e3",
  },
  shaderColors: ["#FAF4EC", "#F1E3D2", "#E5CEB3", "#D8E1D7"],
};

const NATIVE_DARK_ANCHOR = {
  canvas: "#0b1120", field: "#0c1324", toolbar: "#141f38", card: "#192644",
  elevated: "#182442", hover: "#26365c", ink: "#f6efe7", accent: "#da9a63",
  secondary: "#889887", https: "#889887", warning: "#e5ae7d", danger: "#d97c6c",
  collar: "#9c64a5",
};

const NATIVE_LIGHT_ANCHOR = {
  canvas: "#faf4ec", field: "#f2e8db", toolbar: "#fffbf5", card: "#fffcf8",
  elevated: "#fffcf8", hover: "#ffffff", ink: "#222e4f", accent: "#b4754c",
  secondary: "#5a745c", https: "#5a745c", warning: "#b4754c", danger: "#b54d42",
  collar: "#9c64a5",
};

function parseCssColor(win, value) {
  if (!value || !win?.InspectorUtils) return null;
  try {
    const color = win.InspectorUtils.colorToRGBA(String(value).trim());
    return color ? { r: color.r, g: color.g, b: color.b, a: color.a } : null;
  } catch {
    return null;
  }
}

function colorString(color, alpha = color.a ?? 1) {
  const channel = value => Math.round(Math.max(0, Math.min(255, value)));
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 1000) / 1000;
  if (a < 0.999) {
    return `rgba(${channel(color.r)}, ${channel(color.g)}, ${channel(color.b)}, ${a})`;
  }
  return `rgb(${channel(color.r)}, ${channel(color.g)}, ${channel(color.b)})`;
}

function hexString(color) {
  const channel = value => Math.round(Math.max(0, Math.min(255, value)))
    .toString(16).padStart(2, "0");
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

function blendColor(foreground, background) {
  const alpha = Math.max(0, Math.min(1, foreground.a ?? 1));
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function mixColor(a, b, weightA) {
  return {
    r: a.r * weightA + b.r * (1 - weightA),
    g: a.g * weightA + b.g * (1 - weightA),
    b: a.b * weightA + b.b * (1 - weightA),
    a: 1,
  };
}

function isDarkColor(color) {
  return 0.2125 * color.r + 0.7154 * color.g + 0.0721 * color.b <= 127;
}

const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

function isFirefoxThemeDark(win, id) {
  if (id === "firefox-compact-light@mozilla.org") return false;
  if (id === "firefox-compact-dark@mozilla.org") return true;
  const root = win.document.documentElement;
  const toolbar = root.getAttribute("lwt-toolbar");
  if (toolbar === "dark") return true;
  if (toolbar === "light") return false;
  if (root.hasAttribute("lwtheme-brighttext")) return true;
  const meta = win.document.getElementById("color-scheme-meta")?.getAttribute("content") || "";
  if (meta === "dark") return true;
  if (meta === "light") return false;
  const style = win.getComputedStyle(root);
  const background = parseCssColor(win, style.getPropertyValue("--lwt-accent-color").trim()) ||
    parseCssColor(win, style.getPropertyValue("--toolbar-background-color").trim());
  if (background) return isDarkColor(background);
  return Boolean(win.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

function readFirefoxThemeSource(win) {
  const style = win.getComputedStyle(win.document.documentElement);
  const read = name => parseCssColor(win, style.getPropertyValue(name).trim());
  return {
    frame: read("--lwt-accent-color"),
    toolbar: read("--toolbar-background-color"),
    ink: read("--lwt-text-color") || read("--toolbar-text-color") || read("--toolbar-field-text-color"),
    field: read("--toolbar-field-background-color"),
    fieldText: read("--toolbar-field-text-color"),
    panel: read("--panel-background-color"),
    panelText: read("--panel-text-color"),
    border: read("--panel-border-color"),
    selectedTab: read("--tab-background-color-selected"),
    tabLine: read("--lwt-tab-line-color"),
    iconAttention: read("--toolbarbutton-icon-fill-attention"),
    focusBorder: read("--toolbar-field-border-color-focus"),
    hover: read("--toolbarbutton-background-color-hover"),
    active: read("--toolbarbutton-background-color-active"),
  };
}

function buildDynamicNativePalette(win, dark, source) {
  const base = dark ? NATIVE_DARK : NATIVE_LIGHT;
  const anchor = dark ? NATIVE_DARK_ANCHOR : NATIVE_LIGHT_ANCHOR;
  const baseColor = key => parseCssColor(win, anchor[key]);
  const canvas = source.frame ? blendColor(source.frame, baseColor("canvas")) : baseColor("canvas");
  const toolbar = source.toolbar ? blendColor(source.toolbar, canvas) :
    (dark ? mixColor(WHITE, canvas, 0.07) : mixColor(WHITE, canvas, 0.45));
  const field = source.field ? blendColor(source.field, canvas) :
    (dark ? mixColor(WHITE, canvas, 0.08) : mixColor(WHITE, canvas, 0.35));
  const panel = source.panel ? blendColor(source.panel, canvas) :
    (dark ? mixColor(WHITE, canvas, 0.09) : mixColor(WHITE, canvas, 0.75));
  const ink = source.ink || source.panelText || source.fieldText || baseColor("ink");
  const card = source.selectedTab ? blendColor(source.selectedTab, canvas) :
    (dark ? mixColor(ink, canvas, 0.14) : mixColor(WHITE, canvas, 0.65));
  const hover = source.hover ? blendColor(source.hover, canvas) :
    mixColor(ink, canvas, dark ? 0.18 : 0.08);
  const accent = source.tabLine || source.iconAttention || source.focusBorder || baseColor("accent");
  const glow = mixColor(accent, canvas, dark ? 0.24 : 0.16);
  const border = source.border || null;
  const borderColor = border ? blendColor(border, canvas) : ink;
  const borderAlpha = border ? Math.max(border.a ?? 1, 0.24) : (dark ? 0.16 : 0.12);
  const https = baseColor("https");
  const secondary = baseColor("secondary");
  const chrome = {
    "--cuqui-canvas": colorString(canvas),
    "--cuqui-canvas-mid": colorString(toolbar),
    "--cuqui-canvas-glow": colorString(glow),
    "--cuqui-inset-bg": colorString(field, dark ? 0.60 : 0.68),
    "--cuqui-toolbox-bg": colorString(toolbar, dark ? 0.74 : 0.76),
    "--cuqui-toolbar-bg": colorString(toolbar, dark ? 0.66 : 0.68),
    "--cuqui-card-bg": colorString(card, dark ? 0.78 : 0.86),
    "--cuqui-elevated-bg": colorString(panel, dark ? 0.93 : 0.94),
    "--cuqui-hover-bg": colorString(hover, dark ? 0.74 : 0.86),
    "--cuqui-border": colorString(borderColor, borderAlpha),
    "--cuqui-border-subtle": colorString(ink, dark ? 0.09 : 0.07),
    "--cuqui-specular-top": dark ? "rgba(255, 244, 232, 0.22)" : "rgba(255, 255, 255, 0.82)",
    "--cuqui-ink": colorString(ink),
    "--cuqui-ink-secondary": colorString(ink, 0.78),
    "--cuqui-ink-muted": colorString(ink, 0.54),
    "--cuqui-accent": colorString(accent),
    "--cuqui-accent-soft": colorString(accent, dark ? 0.18 : 0.15),
    "--cuqui-https": colorString(https),
    "--cuqui-https-bg": colorString(https, 0.16),
    "--cuqui-shadow-window": base.chrome["--cuqui-shadow-window"],
    "--cuqui-shadow-elevated": base.chrome["--cuqui-shadow-elevated"],
    "--cuqui-focus-ring": `0 0 0 2.5px ${colorString(accent, dark ? 0.38 : 0.30)}`,
  };
  const webui = {
    "--bg-canvas": colorString(canvas),
    "--bg-canvas-mid": colorString(toolbar),
    "--bg-canvas-glow": colorString(glow),
    "--bg-viewport": colorString(canvas, 0.72),
    "--glass-inset": colorString(field, dark ? 0.44 : 0.52),
    "--glass-shell": colorString(toolbar, dark ? 0.56 : 0.66),
    "--glass-card": colorString(card, dark ? 0.62 : 0.74),
    "--glass-elevated": colorString(panel, dark ? 0.82 : 0.86),
    "--glass-hover": colorString(hover, dark ? 0.68 : 0.86),
    "--glass-active": colorString(accent, dark ? 0.16 : 0.13),
    "--border-glass": colorString(ink, dark ? 0.14 : 0.10),
    "--border-glass-subtle": colorString(ink, dark ? 0.08 : 0.06),
    "--border-specular-top": dark ? "rgba(255, 248, 238, 0.22)" : "rgba(255, 255, 255, 0.76)",
    "--ink-primary": colorString(ink),
    "--ink-secondary": colorString(ink, 0.74),
    "--ink-muted": colorString(ink, 0.50),
    "--accent-primary": colorString(accent),
    "--accent-primary-hover": colorString(dark ? mixColor(WHITE, accent, 0.14) : mixColor(BLACK, accent, 0.08)),
    "--accent-primary-pressed": colorString(dark ? mixColor(BLACK, accent, 0.15) : mixColor(BLACK, accent, 0.16)),
    "--ink-on-accent": isDarkColor(accent) ? "#fffbf6" : "#1e140e",
    "--accent-secondary": colorString(secondary),
    "--accent-soft": colorString(accent, dark ? 0.16 : 0.14),
    "--status-https": colorString(https),
    "--status-https-bg": colorString(https, 0.16),
    "--status-warning": colorString(baseColor("warning")),
    "--status-danger": colorString(baseColor("danger")),
    "--collar-dot": colorString(baseColor("collar")),
    "--shadow-window": base.webui["--shadow-window"],
    "--shadow-elevated": base.webui["--shadow-elevated"],
    "--focus-ring": `0 0 0 3px ${colorString(accent, 0.34)}`,
    "--setup-glass": colorString(panel, dark ? 0.78 : 0.82),
    "--setup-ink": colorString(ink),
    "--setup-ink-muted": colorString(ink, 0.66),
    "--setup-tile-bg": colorString(card, dark ? 0.58 : 0.78),
    "--setup-tile-active": colorString(ink, 0.10),
    "--setup-hairline": colorString(ink, 0.14),
    "--setup-cta-bg": colorString(ink),
    "--setup-cta-ink": dark ? "#1d1d1f" : "#ffffff",
    "--setup-focus": colorString(accent),
  };
  return {
    chrome,
    webui,
    shaderColors: [hexString(canvas), hexString(toolbar), hexString(glow), hexString(accent)],
  };
}

function effectiveThemeId(win) {
  const root = win?.document?.documentElement;
  // theme.update() can change one window without changing the profile theme.
  const effective = root?.getAttribute("theme-effective-id");
  if (root?.hasAttribute("lwtheme") && effective && effective !== DEFAULT_FIREFOX_THEME_ID) {
    return effective;
  }
  let id = DEFAULT_FIREFOX_THEME_ID;
  try {
    id = Services.prefs.getStringPref("extensions.activeThemeID", DEFAULT_FIREFOX_THEME_ID) ||
      DEFAULT_FIREFOX_THEME_ID;
  } catch {
    id = DEFAULT_FIREFOX_THEME_ID;
  }
  return id;
}

function resolveFirefoxTheme(win, id = effectiveThemeId(win)) {
  if (!win || win.closed || id === DEFAULT_FIREFOX_THEME_ID) {
    return {
      active: false,
      id: DEFAULT_FIREFOX_THEME_ID,
      name: "Firefox Default",
      dark: false,
      chrome: {},
      webui: {},
      shaderColors: NATIVE_DARK.shaderColors,
    };
  }
  const name = FIREFOX_THEME_NAMES[id] || "Firefox theme";
  const root = win.document.documentElement;
  const dark = isFirefoxThemeDark(win, id);
  if (root.hasAttribute("lwtheme")) {
    const source = readFirefoxThemeSource(win);
    if (Object.values(source).some(Boolean)) {
      return { active: true, id, name, dark, ...buildDynamicNativePalette(win, dark, source) };
    }
  }
  const template = dark ? NATIVE_DARK : NATIVE_LIGHT;
  return {
    active: true,
    id,
    name,
    dark,
    chrome: template.chrome,
    webui: template.webui,
    shaderColors: template.shaderColors,
  };
}

function firefoxThemeState(win) {
  const theme = win?.__cuquiResolvedFirefoxTheme || resolveFirefoxTheme(win);
  return {
    active: theme.active,
    id: theme.id,
    name: theme.name,
    dark: theme.dark,
    palette: theme.webui,
    shaderColors: theme.shaderColors,
  };
}

function buildStateSnapshot(win) {
  const appearance = getAppearanceFromPrefs();
  return {
    ...appearance,
    firefoxTheme: firefoxThemeState(win),
    spaces: CuquiSpaces.getSpaces(),
    shortcuts: getShortcuts(),
    activeSpace: win ? CuquiSpaces.getActiveSpace(win) : "personal",
    nativeRustLoaded: CuquiNative.isNativeLoaded(),
    rustVersion: CuquiNative.version(),
    unlockify: !Services.prefs.getBoolPref(SNAPCHAT_DISABLED, true),
    spotifyAdBlock: Services.prefs.getBoolPref("cuqui.spotifyAdBlock", false),
    inertiaScroll: Services.prefs.getBoolPref("cuqui.inertiaScroll", false),
    inertiaGlide: (() => {
      const g = Services.prefs.getStringPref("cuqui.inertiaGlide", "medium");
      return ["slow", "medium", "long"].includes(g) ? g : "medium";
    })(),
    behindTheOverlay: Services.prefs.getBoolPref("cuqui.behindTheOverlay", false),
    idleSleepMs: Services.prefs.getIntPref("cuqui.idleSleepMs", 300000),
  };
}

function syncSpaceBarPlacement(win, layout) {
  const doc = win?.document;
  if (!doc || win.closed) {
    return;
  }
  const spaceBar = doc.getElementById("cuqui-space-bar");
  const slot = doc.getElementById("cuqui-spaces-widget");
  const vertical = doc.getElementById("vertical-tabs");
  if (!slot || !spaceBar) return;
  const inSidebar = layout === "vertical-sidebar" && vertical?.closest("sidebar-main")?.hasAttribute("expanded") &&
    !doc.getElementById("sidebar-container")?.hidden && !doc.documentElement.hasAttribute("customizing") &&
    slot.closest("toolbar")?.id === "nav-bar";
  const destination = inSidebar ? vertical : slot;
  if (spaceBar.parentElement !== destination) destination.prepend(spaceBar);
  slot.toggleAttribute("cuqui-in-sidebar", Boolean(inSidebar));
}

function syncToolbarButtons(win) {
  const doc = win?.document;
  if (!doc || win.closed) {
    return;
  }
  const layout = Services.prefs.getStringPref("cuqui.layout", "compact-top-bar");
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

  const split = win.gBrowser?.selectedTab?.splitview;
  const liveSplit = Boolean(
    split && (split.tabs || []).filter(t => t.isConnected && !t.closing).length >= 2
  );
  doc.getElementById("cuqui-split-btn")?.toggleAttribute("checked", liveSplit);
  doc.getElementById("tabbrowser-tabpanels")?.style.setProperty("--cuqui-upper",
    liveSplit ? (split.dataset.cuquiRatio || "0.5") : "0.5");
  doc.documentElement.toggleAttribute("cuqui-stacked",
    liveSplit && Boolean(split.hasAttribute("cuqui-stacked")));
}

const isHexColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

function readFrostColor() {
  const color = Services.prefs.getStringPref("cuqui.frostColor", "#8796ab");
  return isHexColor(color) ? color : "#8796ab";
}

function applyPageCornerRadius(win, radius) {
  win.document.documentElement.style.setProperty("--cuqui-frame-radius", radius + "px");
}

// Restrict page styling to web documents and the opted-in Cuqui surfaces.
// Only change fill colours. Keep background images, media, dialogs and controls.
let pureSheet;
const originalTransparency = new WeakMap();
function syncGlassBrowser(browser, enabled) {
  if (!browser) return;
  if (enabled) {
    if (!originalTransparency.has(browser)) originalTransparency.set(browser, browser.getAttribute("transparent"));
    if (browser.getAttribute("transparent") !== "true") browser.setAttribute("transparent", "true");
  } else if (originalTransparency.has(browser)) {
    const old = originalTransparency.get(browser);
    originalTransparency.delete(browser);
    if (old === null) browser.removeAttribute("transparent");
    else browser.setAttribute("transparent", old);
  }
}

function syncGlassSheet(enabled) {
  if (!!pureSheet === enabled) return;
  const sheets = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
  if (!enabled) {
    sheets.unregisterSheet(pureSheet, sheets.USER_SHEET);
    pureSheet = null;
    return;
  }
  const css = `
    @-moz-document url-prefix("https://"), url-prefix("http://") {
      @media (forced-colors: none) and (not (prefers-reduced-transparency: reduce)) {
        html:not(:fullscreen) {
          background-color: transparent !important;
        }
        html:not(:fullscreen) > body:not([contenteditable]) {
          /* Light text needs a dark backing and vice versa. */
          --cuqui-mat: rgb(from currentColor clamp(14, (150 - g) * 5, 249) clamp(15, (150 - g) * 5, 249) clamp(19, (150 - g) * 5, 251) / .62);
          background-color: var(--cuqui-mat) !important;
        }
        html:is([dark], [data-theme="dark"], [data-color-mode="dark"], .dark):not(:fullscreen) > body:not([contenteditable]) {
          background-color: rgb(10 12 18 / .34) !important;
        }
        body:not([contenteditable]) > :is(#app, #root, #__next, #__nuxt, #page, #wrapper, main, [role="main"], ytd-app, #react-root, #content, #site-content):not(:fullscreen),
        :is(#root, #app, #__next, #__nuxt, #react-root) > :is(main, [role="main"], .app, .layout),
        ytd-app :is(ytd-page-manager, ytd-browse, #page-manager, #primary, #secondary, ytd-watch-flexy) {
          background-color: transparent !important;
        }
      }
    }
    /* YouTube inherits black body text even in dark mode. Use its explicit
       theme instead of inferring a light backing from that inherited colour. */
    @-moz-document domain("youtube.com") {
      @media (forced-colors: none) and (not (prefers-reduced-transparency: reduce)) {
        html[dark]:not(:fullscreen) > body:not([contenteditable]) {
          background-color: rgb(9 11 16 / .36) !important;
        }
        html:not([dark]):not(:fullscreen) > body:not([contenteditable]) {
          background-color: rgb(250 250 252 / .82) !important;
        }
        html[dark] :is(ytd-masthead, #masthead-container, ytd-mini-guide-renderer, ytd-feed-filter-chip-bar-renderer) {
          background-color: transparent !important;
        }
        html[dark] :is(ytd-masthead, ytd-feed-filter-chip-bar-renderer) #background,
        html[dark] ytd-search-header-renderer {
          background-color: rgb(14 15 20 / .56) !important;
          backdrop-filter: blur(20px) !important;
        }
        html[dark] :is(ytd-search, ytd-two-column-search-results-renderer, ytd-section-list-renderer, ytd-mini-guide-entry-renderer) {
          background-color: transparent !important;
        }
        html[dark] :is(ytd-video-renderer, ytd-rich-grid-media, ytd-channel-renderer) {
          --yt-spec-text-primary: #fafafa !important;
          --yt-spec-text-secondary: #d5d6dc !important;
        }
      }
    }
    @-moz-document url-prefix("chrome://cuqui/content/webui/index.html") {
      @media (forced-colors: none) and (not (prefers-reduced-transparency: reduce)) {
        :root[data-pure-glass], :root[data-pure-glass] :is(body, #root, .start-page, .preferences, .preferences-body, .home-canvas) {
          background: transparent !important;
        }
        :root[data-pure-glass] .home-back { display: none !important; }
        /* Calibrated to bilalgursen/liquid-glass hybrid dark surface (hairline: 0, soft internal sheen, smooth easing) */
        :root[data-pure-glass] :is(
          .settings-sidebar, .start-search, .start-tools,
          .performance-table-card, .perf-metric-card, .perf-controls-card,
          .spaces-card, .spaces-visual-card, .update-card, .preferences-body > label,
          .preferences-body > button, .glass-choice, .typing-test
        ) {
          position: relative;
          background: color-mix(in srgb, var(--pure-tint, #17181c) 24%, rgb(28 30 36 / var(--pure-surface-alpha, .22))) !important;
          backdrop-filter: blur(var(--pure-blur, 18px)) saturate(135%) !important;
          border: 1px solid rgb(255 255 255 / .06) !important;
          box-shadow:
            inset 0 1px 0 rgb(255 255 255 / .08),
            0 10px 26px -8px rgb(0 0 0 / .34) !important;
        }
        :root[data-pure-glass] .start-tools {
          border-radius: 999px !important;
          padding: 4px !important;
        }
        :root[data-pure-glass] .start-tools button {
          border-radius: 999px !important;
          border: none !important;
          box-shadow: none !important;
          transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 150ms cubic-bezier(0.23, 1, 0.32, 1) !important;
        }
        :root[data-pure-glass] .start-tools button:hover {
          background: rgb(255 255 255 / .10) !important;
        }
        :root[data-pure-glass] .settings-sidebar {
          border-radius: 0 !important;
          border: 0 !important;
          border-inline-end: 1px solid rgb(255 255 255 / .055) !important;
          box-shadow: none !important;
        }
        :root[data-pure-glass] :is(.settings-nav-group button[aria-current="page"], .perf-view-tabs button[aria-selected="true"]) {
          background: rgb(255 255 255 / .09) !important;
          border-color: rgb(255 255 255 / .07) !important;
          box-shadow: inset 0 1px 0 rgb(255 255 255 / .09), 0 4px 12px rgb(0 0 0 / .20) !important;
        }
        /* Subtle pointer-following sheen & smooth press (zero spring bounce, no pure-white edge) */
        :root[data-pure-glass][data-reactive-glass] [data-lg-hover="true"] {
          background:
            radial-gradient(170px circle at var(--lg-x, 50%) var(--lg-y, 50%), rgb(255 255 255 / .11), transparent 72%),
            color-mix(in srgb, var(--pure-tint, #17181c) 22%, rgb(38 40 46 / calc(var(--pure-surface-alpha, .22) + .05))) !important;
          border-color: rgb(255 255 255 / .09) !important;
          box-shadow:
            inset 0 1px 0 rgb(255 255 255 / .11),
            0 10px 26px -6px rgb(0 0 0 / .34) !important;
        }
        :root[data-pure-glass][data-reactive-glass] :is(.preferences-body > button, .start-tools, .spaces-add-btn) {
          transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 180ms cubic-bezier(0.23, 1, 0.32, 1) !important;
        }
        :root[data-pure-glass][data-reactive-glass] :is(.preferences-body > button, .start-tools button, .spaces-add-btn):active {
          transform: scale(.96) !important;
        }
      }
    }`;
  const uri = Services.io.newURI("data:text/css;charset=utf-8," + encodeURIComponent(css));
  sheets.loadAndRegisterSheet(uri, sheets.USER_SHEET);
  pureSheet = uri;
}

let websiteThemeSheet = null;

function syncWebsiteThemeSheet(win, enabled, isLight) {
  const sheets = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
  if (!enabled || !win || win.closed) {
    if (websiteThemeSheet) {
      try { sheets.unregisterSheet(websiteThemeSheet, sheets.USER_SHEET); } catch {}
      websiteThemeSheet = null;
    }
    return;
  }
  const cs = win.getComputedStyle(win.document.documentElement);
  const pick = name => cs.getPropertyValue(name).trim();
  const css = buildWebsiteThemeCSS({
    canvas: pick("--cuqui-canvas"),
    canvasMid: pick("--cuqui-canvas-mid"),
    elevated: pick("--cuqui-elevated-bg"),
    hover: pick("--cuqui-hover-bg"),
    border: pick("--cuqui-border"),
    borderSubtle: pick("--cuqui-border-subtle"),
    ink: pick("--cuqui-ink"),
    inkSecondary: pick("--cuqui-ink-secondary"),
    inkMuted: pick("--cuqui-ink-muted"),
    accent: pick("--cuqui-accent"),
  }, isLight);

  const uri = Services.io.newURI("data:text/css;charset=utf-8," + encodeURIComponent(css));
  if (websiteThemeSheet?.equals(uri)) return;
  sheets.loadAndRegisterSheet(uri, sheets.USER_SHEET);
  if (websiteThemeSheet) {
    try { sheets.unregisterSheet(websiteThemeSheet, sheets.USER_SHEET); } catch {}
  }
  websiteThemeSheet = uri;
}

function applyWindowBackdrop(win, { liveGlass, glassFollowTheme, frostColor, frostTint, pureGlass, pureFrost, pureBlur = 14, reactiveGlass = true, lightweight = false, pureTint = "#101116" }) {
  if (pureGlass) {
    liveGlass = true;
    glassFollowTheme = false;
    frostColor = `color-mix(in srgb, ${pureTint} 65%, #0c0e14)`;
    frostTint = Math.round(4 + pureFrost * .56);
  }
  const root = win.document.documentElement;
  root.style.setProperty("--cuqui-window-tint", frostTint + "%");
  root.style.setProperty("--cuqui-window-color", glassFollowTheme ? "var(--cuqui-canvas)" : frostColor);
  if (pureGlass) {
    root.style.setProperty("--cuqui-pure-blur", `${Math.max(0, Math.round(pureBlur))}px`);
  } else {
    root.style.removeProperty?.("--cuqui-pure-blur");
  }
  const mode = liveGlass ? "frost" : "solid";
  const reactive = Boolean(pureGlass && reactiveGlass && !lightweight);
  const key = `${mode}:${pureGlass ? 1 : 0}:${pureBlur}:${reactive ? 1 : 0}`;
  if (root.dataset.cuquiBackdropKey === key) return;
  if (liveGlass && Services.prefs.getIntPref("widget.windows.mica.toplevel-backdrop", 0) === 2) {
    if (!pureGlass) Services.prefs.setBoolPref("cuqui.liveGlass", true);
    Services.prefs.setIntPref("widget.windows.mica.toplevel-backdrop", 0);
  }
  root.removeAttribute("windowsmica");
  const active = CuquiNative.applyBackdrop(win, mode, {
    customBackdrop: pureGlass,
    blurRadius: pureBlur,
    reactive,
  });
  root.toggleAttribute("cuqui-dwm", liveGlass && active);
  root.dataset.cuquiBackdrop = liveGlass && !active ? "unavailable" : mode;
  root.dataset.cuquiBackdropKey = liveGlass && !active ? "unavailable" : key;
}

function applyAppearanceToWindow(win) {
  if (!win || win.closed) return;
  const doc = win.document;
  const root = doc.documentElement;
  const isPrivate =
    root.getAttribute("privatebrowsingmode") === "temporary" ||
    Boolean(win.browsingContext?.usePrivateBrowsing);
  const appearance = getAppearanceFromPrefs();
  const { glass, layout, showSpaces, windows, pureGlass, reactiveGlass, glassComponents, lightweight } = appearance;
  const theme = isPrivate ? "private-monochrome" : pureGlass ? "midnight-atlas" : appearance.theme;
  root.toggleAttribute("cuqui-private-theme", isPrivate);
  root.toggleAttribute("cuqui-pure-glass", pureGlass);
  root.toggleAttribute("cuqui-reactive-glass", pureGlass && reactiveGlass && !lightweight);
  root.toggleAttribute("cuqui-glass-components", pureGlass && glassComponents);
  syncGlassSheet(pureGlass);
  for (const tab of win.gBrowser?.tabs ?? []) syncGlassBrowser(tab.linkedBrowser, pureGlass);
  const isLight = !isPrivate && LIGHT_THEMES.has(theme);

  applyPageCornerRadius(win, appearance.glassRadius);
  if (windows) {
    applyWindowBackdrop(
      win,
      isPrivate
        ? { ...appearance, pureTint: "#101014", frostColor: "#101014", glassFollowTheme: false }
        : appearance
    );
  }
  root.toggleAttribute("cuqui-tab-snap-disabled", !appearance.tabSnap);
  root.toggleAttribute("cuqui-lightweight", appearance.lightweight);
  root.toggleAttribute("cuqui-hide-spaces", !showSpaces);
  root.toggleAttribute("cuqui-frameless", Services.prefs.getBoolPref("cuqui.frameless", false));
  root.removeAttribute("cuqui-auto-hide");
  // Drop preset CSS before sampling computed Firefox colors.
  const themeId = isPrivate || pureGlass || appearance.preferCuquiTheme ? DEFAULT_FIREFOX_THEME_ID : effectiveThemeId(win);
  root.toggleAttribute("cuqui-theme-override", isPrivate || pureGlass || appearance.preferCuquiTheme);
  root.toggleAttribute("cuqui-native-theme", !isPrivate && themeId !== DEFAULT_FIREFOX_THEME_ID);
  const firefoxTheme = isPrivate ? { active: false, dark: true, chrome: {}, webui: {} } : resolveFirefoxTheme(win, themeId);
  const custom = isPrivate ? null : pureGlass ? { frame: "#101116", toolbar: "#23242a", ink: "#f7f7fa", accent: "#c2c9df" } : appearance.savedThemes.find(t => t.id === appearance.customId);
  if (custom && !firefoxTheme.active) {
    Object.assign(firefoxTheme, customPalette(win, custom));
  }
  win.__cuquiResolvedFirefoxTheme = firefoxTheme;
  if (pureGlass && !isPrivate) firefoxTheme.active = true;
  if (!isPrivate && (firefoxTheme.active || custom)) {
    for (const [name, value] of Object.entries(firefoxTheme.chrome)) {
      root.style.setProperty(name, value);
    }
    root.dataset.cuquiNativeScheme = firefoxTheme.dark ? "dark" : "light";
  } else {
    for (const name of CHROME_NATIVE_VARS) {
      root.style.removeProperty(name);
    }
    delete root.dataset.cuquiNativeScheme;
  }
  root.dataset.cuquiTheme = theme;
  root.dataset.cuquiGlass = glass;
  root.dataset.cuquiLayout = layout;
  const effectiveIsLight = !isPrivate && (firefoxTheme.active || custom ? !firefoxTheme.dark : isLight);
  root.dataset.cuquiPolarity = isPrivate
    ? "dark"
    : effectiveIsLight
      ? "light"
      : "dark";
  root.dataset.cuquiSpace = CuquiSpaces.getActiveSpace(win);

  if (!isPrivate) {
    try {
      if (firefoxTheme.active) {
        if (Services.prefs.prefHasUserValue("ui.systemUsesDarkTheme")) {
          Services.prefs.clearUserPref("ui.systemUsesDarkTheme");
        }
        if (Services.prefs.prefHasUserValue("layout.css.prefers-color-scheme.content-override")) {
          Services.prefs.clearUserPref("layout.css.prefers-color-scheme.content-override");
        }
      } else {
        const schemePref = effectiveIsLight ? 0 : 1;
        if (Services.prefs.getIntPref("ui.systemUsesDarkTheme", -1) !== schemePref) {
          Services.prefs.setIntPref("ui.systemUsesDarkTheme", schemePref);
        }
        // Gecko content-override: 0 = dark, 1 = light, 2 = auto. Keep websites
        // synced to the active Cuqui polarity when website theming is enabled so
        // sites that honor prefers-color-scheme (including Google Search) match.
        if (appearance.themeWebsites && !appearance.pureGlass) {
          const contentOverride = effectiveIsLight ? 1 : 0;
          if (Services.prefs.getIntPref("layout.css.prefers-color-scheme.content-override", 2) !== contentOverride) {
            Services.prefs.setIntPref("layout.css.prefers-color-scheme.content-override", contentOverride);
          }
        } else if (Services.prefs.prefHasUserValue("layout.css.prefers-color-scheme.content-override")) {
          Services.prefs.clearUserPref("layout.css.prefers-color-scheme.content-override");
        }
      }
    } catch {
      // Ignore if the pref is locked in test harness.
    }
  }

  themeSidebar(win);
  syncSpaceBarPlacement(win, layout);
  syncToolbarButtons(win);
  if (!isPrivate) {
    syncWebsiteThemeSheet(
      win,
      Boolean(appearance.themeWebsites && !appearance.pureGlass && !firefoxTheme.active),
      effectiveIsLight
    );
  }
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

function broadcastState(spaceWindow = null) {
  const windows = spaceWindow ? [spaceWindow] : Services.wm.getEnumerator("navigator:browser");
  for (const win of windows) {
    if (win.closed) {
      continue;
    }
    if (!spaceWindow) {
      applyAppearanceToWindow(win);
    }

    let snapshot;
    for (const tab of Array.from(win.gBrowser?.tabs || [])) {
      try {
        const browser = tab.linkedBrowser;
        const href = browser?.currentURI?.spec || "";
        if (isInContentPage(href)) {
          applyInContentTheme(browser.contentDocument);
          continue;
        }
        if (!isCuquiWebUIRoute(href) ||
            (href.split("#")[0] === pageUrl("start") && browser.browsingContext?.usePrivateBrowsing !== false)) {
          continue;
        }
        const contentWin = browser.contentWindow;
        if (!contentWin) {
          continue;
        }
        snapshot ??= buildStateSnapshot(win);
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

const editorIds = new WeakMap();
const editorDrafts = new WeakMap();
function attachWebUIBridge(doc) {
  const contentWin = doc?.defaultView;
  if (!contentWin || contentWin.document !== doc || contentWin.__cuquiBridgeAttached ||
      !isCuquiWebUIRoute(doc.documentURI) || !doc.nodePrincipal?.isSystemPrincipal ||
      !contentWin.browsingContext || contentWin.browsingContext.parent) {
    return;
  }

  const getChromeWin = () =>
    ([pageUrl("designer"), pageUrl("effects")].includes(doc.documentURI) ? null : contentWin.browsingContext?.topChromeWindow) ||
    Services.wm.getMostRecentWindow("navigator:browser");

  const homePrivate = () => {
    const context = contentWin.browsingContext;
    return !context || context.usePrivateBrowsing || context.top.usePrivateBrowsing ||
      !doc.documentURI.startsWith(CUQUI_WEBUI_BASE) || contentWin.document !== doc;
  };
  // Bind once to the privileged settings document. Category changes use
  // pushState, and tabs can move between browser windows.
  const settingsDocument = doc.documentURI.split("#")[0] === pageUrl("theme");
  function settingsOwner(requireInput = false) {
    if (!settingsDocument || contentWin.document !== doc || !doc.nodePrincipal.isSystemPrincipal) return null;
    const context = contentWin.browsingContext;
    if (!context || context.parent) return null;
    const win = context.embedderElement?.ownerGlobal ?? getChromeWin();
    const browser = win?.gBrowser?.selectedBrowser;
    if (!browser || win.closed || browser.browsingContext?.id !== context.id ||
        (browser.contentDocument !== doc && browser.contentWindow !== contentWin)) return null;
    if (requireInput && !contentWin.windowUtils.isHandlingUserInput &&
        !contentWin.navigator.userActivation?.isActive) return null;
    return win;
  }

  function closedTabs() {
    const { SessionStore } = ChromeUtils.importESModule("resource:///modules/sessionstore/SessionStore.sys.mjs");
    const win = getChromeWin();
    const tabs = SessionStore.getClosedTabDataForWindow?.(win) ??
      SessionStore.getClosedTabData({ sourceWindow: win, closedTabsFromAllWindows: false });
    return tabs.flatMap(tab => {
      const entries = tab.state?.entries || [];
      const url = entries[(tab.state?.index || entries.length) - 1]?.url;
      return /^https?:\/\//i.test(url) && Number.isInteger(tab.closedId) ?
        [{ title: String(tab.title || url).slice(0, 160), closedId: tab.closedId }] : [];
    }).slice(0, 24);
  }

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
    editingId() {
      return editorIds.get(contentWin) || "";
    },

    editorDraft() {
      return editorDrafts.get(contentWin) || "";
    },

    async saveCustomizationFile(kind, name, raw) {
      // Only the selected, trusted settings tab can invoke the native save picker.
      if (!settingsOwner(true) || homePrivate() ||
          typeof name !== "string" || typeof raw !== "string" ||
          !["theme", "shader", "cursors", "cursor"].includes(kind) ||
          new TextEncoder().encode(raw).length > 65536) {
        return false;
      }
      const cursor = kind === "cursor";
      let bytes;
      if (cursor) {
        if (raw.length > 12064 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return false;
        bytes = Uint8Array.from(contentWin.atob(raw), c => c.charCodeAt(0));
        if (bytes.length < 67 || bytes[0] !== 0 || bytes[1] !== 0 ||
            bytes[2] !== 2 || bytes[3] !== 0 || bytes[4] !== 1 ||
            bytes[5] !== 0 || bytes[6] !== 32 || bytes[7] !== 32) return false;
      } else {
        const value = JSON.parse(raw);
        if (value?.format !== "cuqui-customization" || value.version !== 1 ||
            value.kind !== kind || !value.data || typeof value.data !== "object") return false;
      }
      const stem = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim().slice(0, 64)
        .replace(/[. ]+$/, "") || "Cuqui";
      const extension = cursor ? "cur" : "cuqui.json";
      const picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
      picker.init(contentWin.browsingContext, "Save Cuqui customization", Ci.nsIFilePicker.modeSave);
      picker.defaultString = stem + "." + extension;
      picker.defaultExtension = cursor ? "cur" : "json";
      picker.appendFilter(cursor ? "Windows cursor" : "Cuqui customization", cursor ? "*.cur" : "*.json");
      const result = await new Promise(resolve => picker.open(resolve));
      if (result === Ci.nsIFilePicker.returnCancel || !picker.file) return false;
      if (cursor) await IOUtils.write(picker.file.path, bytes);
      else await IOUtils.writeUTF8(picker.file.path, raw);
      return true;
    },

    deleteCustom(kind, id) {
      if (doc.documentURI.split("#")[0] !== pageUrl("theme") ||
          !["effects", "designer"].includes(kind)) return false;
      const effect = kind === "effects";
      const list = effect ? savedEffects() : customThemes();
      if (!list.some(item => item.id === id)) return false;
      const pref = effect ? "cuqui.shader" : "cuqui.theme";
      Services.prefs.setStringPref(effect ? EFFECTS_PREF : CUSTOM_THEMES_PREF,
        JSON.stringify(list.filter(item => item.id !== id)));
      if (Services.prefs.getStringPref(pref, "") === id) Services.prefs.clearUserPref(pref);
      broadcastState();
      return true;
    },

    getState() {
      return Cu.cloneInto(buildStateSnapshot(getChromeWin()), contentWin);
    },

    saveEffect(label, source, preview) {
      if (doc.documentURI !== pageUrl("effects") || typeof label !== "string" ||
          typeof source !== "string" || !source.trim() || source.length > 8192) return false;
      label = label.trim();
      const effects = savedEffects();
      const edit = editorIds.get(contentWin);
      const index = effects.findIndex(item => item.id === edit);
      if (edit && index < 0) return false;
      if (!label || label.length > 32 || effects.some(e => e.id !== edit && e.label.toLowerCase() === label.toLowerCase())) return false;
      const id = edit || "effect-" + Services.uuid.generateUUID().toString();
      const thumbnail = typeof preview === "string" && preview.length < 24000 &&
        /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(preview) ? preview : undefined;
      effects[index < 0 ? effects.length : index] = { id, label, source, thumbnail };
      Services.prefs.setStringPref(EFFECTS_PREF, JSON.stringify(effects));
      Services.prefs.setStringPref("cuqui.shader", id);
      broadcastState();
      return true;
    },

    openDesigner(kind = "designer", id = "", draft = "") {
      if (doc.documentURI.split("#")[0] !== pageUrl("theme") ||
          !["designer", "effects"].includes(kind) || typeof draft !== "string" ||
          draft.length > 20000 || (draft && id)) return false;
      const owner = getChromeWin();
      const effects = kind === "effects";
      if (!owner) return false;
      if (draft) {
        try {
          const value = JSON.parse(draft);
          if (effects) {
            if (typeof value.label !== "string" || !value.label.trim() || value.label.length > 32 ||
                typeof value.source !== "string" || !value.source.trim() || value.source.length > 8192) return false;
            draft = JSON.stringify({ label: value.label, source: value.source });
          } else {
            if (!validColors(value) || typeof value.name !== "string" ||
                !value.name.trim() || value.name.length > 32) return false;
            const { name, frame, toolbar, ink, accent } = value;
            draft = JSON.stringify({ name, frame, toolbar, ink, accent });
          }
        } catch { return false; }
      }
      const url = pageUrl(effects ? "effects" : "designer");
      const key = effects ? "__cuquiEffects" : "__cuquiDesigner";
      if (id && !(effects ? savedEffects() : customThemes()).some(item => item.id === id)) return false;
      if (owner[key] && !owner[key].closed) {
        owner[key].focus();
        return false;
      }
      const editor = Services.ww.openWindow(owner, url, "_blank",
        "chrome,dialog=no,resizable,centerscreen,width=1140,height=740", null);
      editorIds.set(editor, id);
      if (draft) editorDrafts.set(editor, draft);
      owner[key] = editor;
      editor.addEventListener("DOMContentLoaded", () => {
        if (editor.document.documentURI === url) attachWebUIBridge(editor.document);
      }, { once: true });
      return true;
    },

    previewTheme(colors) {
      if (doc.documentURI !== pageUrl("designer") || !validColors(colors)) return null;
      return Cu.cloneInto(customPalette(getChromeWin(), colors), contentWin);
    },

    saveTheme(draft) {
      if (doc.documentURI !== pageUrl("designer") || !validColors(draft)) return false;
      const name = typeof draft.name === "string" && draft.name.trim();
      const list = customThemes();
      const edit = editorIds.get(contentWin);
      const index = list.findIndex(item => item.id === edit);
      if (edit && index < 0) return false;
      if (!name || name.length > 32 || list.some(t => t.id !== edit && t.name.toLowerCase() === name.toLowerCase())) {
        return false;
      }
      const id = edit || "custom-" + Services.uuid.generateUUID().toString();
      const { frame, toolbar, ink, accent } = draft;
      list[index < 0 ? list.length : index] = { id, name, frame, toolbar, ink, accent };
      Services.prefs.setStringPref(CUSTOM_THEMES_PREF, JSON.stringify(list));
      Services.prefs.setStringPref("cuqui.theme", id);
      selectPresetShader(id);
      if (editorDrafts.has(contentWin)) Services.prefs.setBoolPref("cuqui.preferCuquiTheme", true);
      broadcastState();
      return true;
    },

    setAppearance(patch) {
      if (!patch || typeof patch !== "object") {
        return;
      }
      if (typeof patch.theme === "string" &&
          (VALID_THEMES.has(patch.theme) || customThemes().some(t => t.id === patch.theme))) {
        Services.prefs.setStringPref("cuqui.theme", patch.theme);
        selectPresetShader(patch.theme);
      }
      if (typeof patch.glass === "string" && VALID_GLASS.has(patch.glass)) {
        Services.prefs.setStringPref("cuqui.glass", patch.glass);
      }
      if (typeof patch.shader === "string" && (VALID_SHADERS.has(patch.shader) || savedEffects().some(e => e.id === patch.shader))) {
        Services.prefs.setStringPref("cuqui.shader", patch.shader);
      }
      if (typeof patch.layout === "string" && VALID_LAYOUTS.has(patch.layout)) {
        Services.prefs.setStringPref("cuqui.layout", patch.layout);
        const win = getChromeWin();
        applyLayoutToWindow(win, patch.layout);
      }
      if (typeof patch.compactDensity === "boolean") {
        Services.prefs.setIntPref("browser.uidensity", patch.compactDensity ? 1 : 0);
      }
      if (typeof patch.tabSnap === "boolean") {
        Services.prefs.setBoolPref("cuqui.tabSnap", patch.tabSnap);
      }
      if (typeof patch.smoothScroll === "boolean") {
        Services.prefs.setBoolPref("general.smoothScroll", patch.smoothScroll);
      }
      if (typeof patch.showSpaces === "boolean") {
        Services.prefs.setBoolPref("cuqui.showSpaces", patch.showSpaces);
      }
      if (typeof patch.frameless === "boolean") {
        Services.prefs.setBoolPref("cuqui.frameless", patch.frameless);
      }
      if (Number.isInteger(patch.glassRadius) && patch.glassRadius >= 0 && patch.glassRadius <= 24) {
        Services.prefs.setIntPref("cuqui.glassRadius", patch.glassRadius);
      }
      if (typeof patch.reactiveGlass === "boolean") {
        Services.prefs.setBoolPref("cuqui.reactiveGlass", patch.reactiveGlass);
      }
      if (typeof patch.glassComponents === "boolean") {
        Services.prefs.setBoolPref("cuqui.glassComponents", patch.glassComponents);
      }
      if (Services.appinfo.OS === "WINNT") {
        if (typeof patch.pureGlass === "boolean") Services.prefs.setBoolPref("cuqui.pureGlass", patch.pureGlass);
        if (isHexColor(patch.pureTint)) Services.prefs.setStringPref("cuqui.pureTint", patch.pureTint);
        if (Number.isInteger(patch.pureFrost) && patch.pureFrost >= 0 && patch.pureFrost <= 100) {
          Services.prefs.setIntPref("cuqui.pureFrost", patch.pureFrost);
        }
        if (Number.isInteger(patch.pureBlur) && patch.pureBlur >= 0 && patch.pureBlur <= 45) {
          Services.prefs.setIntPref("cuqui.pureBlur", patch.pureBlur);
        }
        if (typeof patch.liveGlass === "boolean") {
          Services.prefs.setBoolPref("cuqui.liveGlass", patch.liveGlass);
          Services.prefs.setIntPref("widget.windows.mica.toplevel-backdrop", 0);
        }
        if (typeof patch.glassFollowTheme === "boolean") {
          Services.prefs.setBoolPref("cuqui.glassFollowTheme", patch.glassFollowTheme);
        }
        if (isHexColor(patch.frostColor)) {
          Services.prefs.setStringPref("cuqui.frostColor", patch.frostColor);
        }
        if (Number.isInteger(patch.frostTint) && patch.frostTint >= 0 && patch.frostTint <= 100) {
          Services.prefs.setIntPref("cuqui.frostTint", patch.frostTint);
        }
      }
      if (Object.keys(patch).length === 1 &&
          ("pureTint" in patch || "pureFrost" in patch || "pureBlur" in patch || "glassRadius" in patch || "frostTint" in patch || "frostColor" in patch)) {
        const appearance = getAppearanceFromPrefs();
        for (const win of Services.wm.getEnumerator("navigator:browser")) {
          if (win.closed) continue;
          if ("glassRadius" in patch) applyPageCornerRadius(win, appearance.glassRadius);
          else if (appearance.windows) applyWindowBackdrop(win, appearance);
        }
        // Keep sliders responsive without refreshing each Cuqui page on every input.
        clearTimeout(transparencyStateTimer);
        transparencyStateTimer = setTimeout(broadcastState, 150);
        return;
      }
      if (typeof patch.preferCuquiTheme === "boolean") {
        Services.prefs.setBoolPref("cuqui.preferCuquiTheme", patch.preferCuquiTheme);
      }
      if (typeof patch.themeWebsites === "boolean") {
        Services.prefs.setBoolPref("cuqui.themeWebsites", patch.themeWebsites);
      }
      if (typeof patch.lightweight === "boolean") {
        Services.prefs.setBoolPref("cuqui.lightweight", patch.lightweight);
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
      const build = BUILD;
      const gecko = Services.appinfo.platformVersion;
      const verified = build.engine === gecko;
      return Cu.cloneInto({ ...build, gecko, patch: verified ? build.patch : "",
        date: verified ? build.date : "" }, contentWin);
    },

    getUpdateState() {
      return Cu.cloneInto(CuquiUpdates.getState(), contentWin);
    },

    setAutoUpdates(enabled) {
      const win = settingsOwner(true);
      if (typeof enabled !== "boolean" || homePrivate() || !win) {
        return Cu.cloneInto(CuquiUpdates.getState(), contentWin);
      }
      return Cu.cloneInto(CuquiUpdates.setAutomatic(enabled, win, BUILD), contentWin);
    },

    async downloadUpdate(offer) {
      const win = settingsOwner(true);
      if (!win || !["", "#updates"].includes(contentWin.location.hash)) {
        return Cu.cloneInto({ status: "error" }, contentWin);
      }
      return Cu.cloneInto(await CuquiUpdates.download(offer), contentWin);
    },

    async prepareUpdate() {
      if (!settingsOwner()) return Cu.cloneInto({ status: "error" }, contentWin);
      return Cu.cloneInto(await CuquiUpdates.prepare(BUILD), contentWin);
    },

    getCursors() {
      return cursorState(readCursors());
    },

    deleteCustomCursors(expected) {
      if (!settingsOwner(true)) throw Error("Select the settings tab first");
      const stored = readCursors();
      const custom = stored.name === "Custom" ? stored.icons : stored.custom;
      if (!custom || JSON.stringify(custom) !== expected) throw Error("Cursor pack changed");
      const pack = stored.name === "Custom" ? { name: "System", icons: [] } :
        { name: stored.name, icons: stored.icons };
      if (stored.name === "Custom") applyCursors(pack);
      Services.prefs.setStringPref(CURSOR_PREF, JSON.stringify(pack));
      return cursorState(pack);
    },

    setCursors(raw) {
      if (!settingsOwner()) throw Error("Select the settings tab first");
      if (typeof raw !== "string" || raw.length > 38000) throw Error("Invalid pack");
      const { name, icons } = JSON.parse(raw);
      if (!["System", "Ember", "Glacier", "Orchid", "Mint", "Ink", "Custom"].includes(name)) {
        throw Error("Unknown pack");
      }
      const previous = readCursors();
      const pack = { name, icons: name === "System" ? [] : icons };
      if (name !== "Custom") pack.custom = previous.name === "Custom" ? previous.icons : previous.custom;
      applyCursors(pack);
      Services.prefs.setStringPref(CURSOR_PREF, JSON.stringify(pack));
      return cursorState(pack);
    },

    getKeyboardSounds() {
      return Cu.cloneInto(CuquiKeyboard.settings(), contentWin);
    },

    browserSoundNames() {
      return Cu.cloneInto(CuquiBrowserEffects.names(), contentWin);
    },

    async saveBrowserSound(action, file) {
      if (!settingsOwner() ||
          (file !== null && !(file instanceof contentWin.File))) return false;
      return CuquiBrowserEffects.save(action, file);
    },

    async previewBrowserSound(action) {
      const win = settingsOwner(true);
      if (!win) return false;
      if (homePrivate()) return "private";
      return await CuquiBrowserEffects.preview(win, action) || "unavailable";
    },

    setUnlockify(enabled) {
      if (typeof enabled !== "boolean" || !settingsOwner(true)) return;
      Services.prefs.setBoolPref(SNAPCHAT_DISABLED, !enabled);
      broadcastState();
    },

    setSpotifyAdBlock(enabled) {
      if (typeof enabled !== "boolean" || !settingsOwner(true)) return;
      Services.prefs.setBoolPref("cuqui.spotifyAdBlock", enabled);
      broadcastState();
    },

    setInertiaScroll(enabled) {
      if (typeof enabled !== "boolean" || !settingsOwner(true)) return;
      Services.prefs.setBoolPref("cuqui.inertiaScroll", enabled);
      broadcastState();
    },

    setInertiaGlide(glide) {
      if (!["slow", "medium", "long"].includes(glide) || !settingsOwner(true)) return;
      Services.prefs.setStringPref("cuqui.inertiaGlide", glide);
      broadcastState();
    },

    async setBehindTheOverlay(enabled) {
      if (typeof enabled !== "boolean" || !settingsOwner(true)) {
        return Cu.cloneInto({ enabled: Services.prefs.getBoolPref("cuqui.behindTheOverlay", false), ok: false }, contentWin);
      }
      try {
        const active = await CuquiAddons.setBehindTheOverlay(enabled);
        Services.prefs.setBoolPref("cuqui.behindTheOverlay", active);
        broadcastState();
        return Cu.cloneInto({ enabled: active, ok: true }, contentWin);
      } catch (err) {
        console.warn("Cuqui: could not toggle Behind The Overlay", err);
        const fallback = Services.prefs.getBoolPref("cuqui.behindTheOverlay", false);
        broadcastState();
        return Cu.cloneInto({ enabled: fallback, ok: false }, contentWin);
      }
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

    previewKeyboardSound(code, phase) {
      const win = settingsOwner(phase !== "release");
      if (win) void CuquiKeyboard.preview(win, code, phase);
    },

    async installUpdate() {
      const win = settingsOwner(true);
      if (!win || !["", "#updates"].includes(contentWin.location.hash)) {
        return Cu.cloneInto({ status: "error" }, contentWin);
      }
      return Cu.cloneInto(await CuquiUpdates.install(win), contentWin);
    },

    setIdleSleepMs(ms) {
      if (!Number.isInteger(ms) || ms < 0 || ms > 604800000 || (ms > 0 && ms < 1000)) return;
      Services.prefs.setIntPref("cuqui.idleSleepMs", ms);
      broadcastState();
    },

    async performanceProfile() {
      const win = settingsOwner();
      if (!win) {
        throw new Error("Only available in Cuqui Settings");
      }
      try {
        return Cu.cloneInto(await CuquiResources.profile(win), contentWin);
      } catch (error) {
        console.warn("Cuqui could not read performance usage", error);
        throw error;
      }
    },

    async managePerformanceTab(id, action) {
      const win = settingsOwner(true);
      if (!win) {
        return Cu.cloneInto({ status: "protected" }, contentWin);
      }
      return Cu.cloneInto(await CuquiResources.manageTab(win, id, action), contentWin);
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

    homePrivate,
    async homeLinks(kind, folder = "root________") {
      if (homePrivate() || !["bookmarks", "topsites", "recent"].includes(kind)) {
        return Cu.cloneInto([], contentWin);
      }
      if (kind === "recent") {
        return Cu.cloneInto(closedTabs(), contentWin);
      }
      const { PlacesUtils } = ChromeUtils.importESModule("resource://gre/modules/PlacesUtils.sys.mjs");
      const db = await PlacesUtils.promiseDBConnection();
      const bookmarks = kind === "bookmarks";
      if (typeof folder !== "string" || !/^[\w-]{12}$/.test(folder)) {
        return Cu.cloneInto([], contentWin);
      }
      const rows = bookmarks ? await db.execute(
        `SELECT b.title AS title, p.url AS url, CASE WHEN b.type=2 THEN b.guid END AS folder
           FROM moz_bookmarks b JOIN moz_bookmarks parent ON parent.id=b.parent
           LEFT JOIN moz_places p ON p.id=b.fk
          WHERE parent.guid=:folder AND b.guid!='tags________' AND b.type IN (1,2)
          ORDER BY b.position LIMIT 250`, { folder }) :
        await db.execute(
          `SELECT title, url, NULL AS folder FROM moz_places
            WHERE hidden=0 AND visit_count>0 AND frecency>0 AND url LIKE 'http%'
            ORDER BY frecency DESC LIMIT 24`);
      const links = [];
      for (const row of rows) {
        const url = row.getResultByName("url");
        const guid = row.getResultByName("folder");
        if (guid || /^https?:\/\//i.test(url)) {
          const title = String(row.getResultByName("title") || url || "Folder").slice(0, 160);
          links.push(guid ? { title, folder: guid } : { title, url });
        }
      }
      return Cu.cloneInto(homePrivate() ? [] : links, contentWin);
    },
    restoreHomeTab(id) {
      if (homePrivate() || !Number.isInteger(id) || !closedTabs().some(t => t.closedId === id)) {
        return;
      }
      const { SessionStore } = ChromeUtils.importESModule("resource:///modules/sessionstore/SessionStore.sys.mjs");
      SessionStore.undoCloseById(id, false, getChromeWin());
    },

    getStartOptions() {
      return Services.prefs.getStringPref("cuqui.startOptions", "{}");
    },

    async resources(patch) {
      const win = settingsOwner();
      if (!win) throw Error("Select the settings tab first");
      const result = patch ? await CuquiResources.configure(patch, win) : await CuquiResources.read(win);
      return Cu.cloneInto(result, contentWin);
    },

    setStartOptions(json) {
      if (typeof json === "string" && json.length < 16384) {
        Services.prefs.setStringPref("cuqui.startOptions", json);
        broadcastState();
      }
    },

    getQuickSearchOptions() {
      return Services.prefs.getStringPref("cuqui.quickSearch", "{}");
    },

    setQuickSearchOptions(json) {
      if (typeof json === "string" && json.length < 16384) {
        Services.prefs.setStringPref("cuqui.quickSearch", json);
        broadcastState();
      }
    },

    async clearRecentSearches() {
      if (homePrivate()) return false;
      return clearSyncedRecentSearches();
    },

    openQuickSearch() {
      const win = settingsOwner(true);
      if (!win) return false;
      toggleQuickSearch(win, fragment => openOrFocusWebUIPage(win, "theme", fragment));
      return true;
    },

    getQuickSearchGlassStatus() {
      const win = settingsOwner(true);
      return win ? getQuickSearchGlassStatus(win) : "idle";
    },

    async preloadQuickSearchGlass() {
      const win = settingsOwner(true);
      if (!win) return Cu.cloneInto({ status: "idle" }, contentWin);
      const status = await preloadQuickSearchGlass(win, fragment => openOrFocusWebUIPage(win, "theme", fragment));
      return Cu.cloneInto({ status }, contentWin);
    },

    openNewTabCustomize() {
      const win = settingsOwner(true);
      if (!win?.gBrowser || homePrivate()) return false;
      const tab = win.gBrowser.addTrustedTab(pageUrl("start") + "#customize");
      win.gBrowser.selectedTab = tab;
      return true;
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
      const browser = contentWin.browsingContext?.top?.embedderElement;
      const isCurrent = () => browser?.isConnected && browser.contentDocument === doc &&
        !homePrivate();
      if (!isCurrent() || typeof input !== "string") {
        return;
      }
      const targetUrl = matchBang(input)?.target || resolveInputToUrl(input);
      if (!targetUrl) {
        // Do not forward unsupported explicit schemes to the search provider.
        if (/^[a-z][a-z0-9+.-]*:/i.test(input.trim()) && !/\s/.test(input.trim())) return;
        const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
        const engine = await SearchService.getDefault();
        const submission = engine?.getSubmission(input.trim(), null, "newtab");
        if (submission && isCurrent() &&
            (submission.uri.schemeIs("https") || submission.uri.schemeIs("http"))) {
          browser.loadURI(submission.uri, {
            postData: submission.postData,
            triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(browser.browsingContext.originAttributes),
          });
        }
        return;
      }
      const trusted = isTrustedNavigationTarget(targetUrl);
      if (trusted && !contentWin.windowUtils.isHandlingUserInput) return;
      const destination = trusted ? targetUrl : webNavigationURL(targetUrl);
      if (!destination || !isCurrent()) return;
      browser.loadURI(Services.io.newURI(destination), {
        triggeringPrincipal: trusted ? Services.scriptSecurityManager.getSystemPrincipal() :
          Services.scriptSecurityManager.createNullPrincipal(browser.browsingContext.originAttributes),
      });
    },

    async openMigration() {
      const win = getChromeWin();
      if (BUILD.alpha !== false || doc.documentURI !== pageUrl("welcome") || homePrivate() ||
          !contentWin.windowUtils.isHandlingUserInput ||
          win?.gBrowser?.selectedBrowser?.contentDocument !== doc) throw new Error("Import unavailable");
      const { MigrationUtils } = ChromeUtils.importESModule(
        "moz-src:///browser/components/migration/MigrationUtils.sys.mjs"
      );
      await MigrationUtils.showMigrationWizard(win, {
        entrypoint: MigrationUtils.MIGRATION_ENTRYPOINTS.FIRSTRUN,
        tabModal: true,
      });
    },

    completeOnboarding(openSync = false) {
      if (doc.documentURI !== pageUrl("welcome") || homePrivate() ||
          !contentWin.windowUtils.isHandlingUserInput) return;
      Services.prefs.setBoolPref("cuqui.onboardingCompleted", true);
      Services.prefs.setStringPref(WHATS_NEW_PREF, currentWhatsNewVersion());
      const win = getChromeWin();
      if (win?.gBrowser) {
        win.__cuquiSetupTab = null;
        win.document.documentElement.removeAttribute("cuqui-setup");
        const destination = openSync === true && BUILD.alpha === false ? "about:preferences#sync" : pageUrl("start");
        win.gBrowser.loadURI(Services.io.newURI(destination), {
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

  // A private start page needs only search/navigation. Never hand it the
  // profile, personalization or browser history interfaces.
  if (doc.documentURI.split("#")[0] === pageUrl("start") && homePrivate()) {
    contentWin.cuquiGecko = {
      homePrivate: () => true,
      async navigate(input) {
        const browser = contentWin.browsingContext?.top?.embedderElement;
        if (!browser?.browsingContext?.usePrivateBrowsing || typeof input !== "string" ||
            !browser.isConnected || browser.contentDocument !== doc) return;
        const query = input.trim();
        if (!query) return;
        const target = matchBang(query)?.target || resolveInputToUrl(query);
        let uri, postData;
        if (target && /^https?:\/\//i.test(target)) {
          uri = Services.io.newURI(target);
        } else {
          if (/^[a-z][a-z0-9+.-]*:/i.test(query) && !/\s/.test(query)) return;
          const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
          const engine = await SearchService.getDefaultPrivate();
          const submission = engine?.getSubmission(query, null, "newtab");
          if (!submission) return;
          ({ uri, postData } = submission);
        }
        if (browser.isConnected && browser.contentDocument === doc && browser.browsingContext.usePrivateBrowsing &&
            (uri.schemeIs("https") || uri.schemeIs("http"))) {
          browser.loadURI(uri, {
            postData: postData ?? null,
            triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(
              browser.browsingContext.originAttributes
            ),
          });
        }
      },
    };
  } else {
    contentWin.cuquiGecko = api;
  }
  contentWin.__cuquiBridgeAttached = true;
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
        } else if (isInContentPage(href)) {
          applyInContentTheme(subject);
          if (href.startsWith("about:preferences")) {
            hideRemovedSettings(subject);
          }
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
  const uri = browser?.currentURI?.specIgnoringRef;
  const isPrivate = browser?.browsingContext?.usePrivateBrowsing;
  if (uri !== "about:home" &&
      !(isPrivate && (uri === "about:privatebrowsing" || uri === "about:newtab"))) {
    return;
  }
  browser.loadURI(Services.io.newURI(pageUrl("start")), {
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
  });
}

function openOrFocusWebUIPage(win, page, fragment = "") {
  const base = pageUrl(page);
  const target = base + fragment;
  const gBrowser = win?.gBrowser;
  if (!gBrowser) {
    return null;
  }
  const existing = Array.from(gBrowser.tabs).find(
    (tab) => tab.linkedBrowser?.currentURI?.specIgnoringRef === base
  );
  if (existing) {
    gBrowser.showTab(existing);
    gBrowser.selectedTab = existing;
    if (fragment && existing.linkedBrowser.currentURI.spec !== target) {
      existing.linkedBrowser.loadURI(Services.io.newURI(target), {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
    }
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
    (tab) => tab.linkedBrowser?.currentURI?.specIgnoringRef === target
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
    btn.setAttribute("tooltiptext", space.label + " (Ctrl+Alt+" + (spaceBar.childElementCount + 1) + ")");
    btn.setAttribute("crop", "end");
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

function buildSpacesWidget(doc) {
  const win = doc.defaultView;
  const slot = doc.createXULElement("toolbaritem");
  slot.id = "cuqui-spaces-widget";
  slot.className = "chromeclass-toolbar-additional";
  slot.setAttribute("label", "Cuqui Spaces");
  slot.setAttribute("removable", "true");
  slot.setAttribute("overflows", "true");
  slot.setAttribute("align", "center");
  const spaceBar = doc.createXULElement("hbox");
  spaceBar.id = "cuqui-space-bar";
  spaceBar.className = "cuqui-space-bar";
  spaceBar.setAttribute("align", "center");
  let distance = 0, locked = false, timer;
  spaceBar.addEventListener("wheel", event => {
    if (!event.isTrusted || event.ctrlKey || event.metaKey || !event.deltaX ||
        Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
    event.preventDefault();
    event.stopPropagation();
    win.clearTimeout(timer);
    timer = win.setTimeout(() => {
      distance = 0;
      locked = false;
      spaceBar.style.removeProperty("--cuqui-swipe");
    }, 180);
    if (locked) return;
    const spaces = CuquiSpaces.getSpaces();
    const index = spaces.findIndex(s => s.id === CuquiSpaces.getActiveSpace(win));
    const threshold = Math.min(80, Math.max(40, spaceBar.clientWidth / 4));
    distance += event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? threshold : 1);
    const next = spaces[index + Math.sign(distance)];
    if (!next) distance = 0;
    spaceBar.style.setProperty("--cuqui-swipe", (-distance / threshold * 14) + "px");
    if (next && Math.abs(distance) >= threshold) {
      locked = true;
      spaceBar.style.removeProperty("--cuqui-swipe");
      CuquiSpaces.switchSpace(win, next.id);
    }
  }, { passive: false });
  appendSpaceButtons(win, spaceBar);

  slot.appendChild(spaceBar);
  return slot;
}

let widgetsRegistered = false;
function registerCuquiWidgets() {
  if (widgetsRegistered) return;
  const { CustomizableUI } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
  );
  const defaults = { defaultArea: CustomizableUI.AREA_NAVBAR, removable: true };
  const widgetWindow = node => node?.documentGlobal || node?.ownerDocument?.defaultView;
  function button(id, label, tooltiptext, run) {
    CustomizableUI.createWidget({
      ...defaults, id, label, tooltiptext,
      onCreated(node) { node.classList.add("cuqui-icon-btn"); },
      onCommand(event) {
        const win = widgetWindow(event.target) || event.view;
        if (win) run(win);
      },
    });
  }
  button("cuqui-quick-search", "Quick search", "Quick search (Ctrl/⌘ + K)",
    win => toggleQuickSearch(win, fragment => openOrFocusWebUIPage(win, "theme", fragment)));
  button("cuqui-layout-btn", "Cuqui layout", "Cycle Cuqui Layout (Ctrl+Shift+L)", win => cycleLayout(win));
  button("cuqui-split-btn", "Split view", "Split view (Ctrl+Alt+S)", win => {
    CuquiSpaces.toggleSplitView(win);
    syncToolbarButtons(win);
  });
  button("cuqui-group-btn", "Group tab", "Group Current Tab (Ctrl+Shift+G)",
    win => CuquiSpaces.createTabGroup(win));
  CustomizableUI.createWidget({
    ...defaults, id: "cuqui-spaces-widget", type: "custom", label: "Cuqui Spaces", onBuild: buildSpacesWidget,
  });
  button("cuqui-theme-btn", "Cuqui Settings", "Open Cuqui Settings", win => toggleWebUIPage(win, "theme"));
  CustomizableUI.addListener({
    onWidgetBeforeDOMChange(node) {
      if (node?.id === "cuqui-spaces-widget") syncSpaceBarPlacement(widgetWindow(node), "compact-top-bar");
    },
    onWidgetAfterDOMChange(node) {
      if (node?.id !== "cuqui-spaces-widget" || !node.isConnected) return;
      const win = widgetWindow(node);
      if (!win) return;
      refreshSpaceBar(win);
      syncSpaceBarPlacement(win, win.document.documentElement.dataset.cuquiLayout);
    },
  });
  widgetsRegistered = true;
}

function injectToolbarControls(win) {
  const doc = win.document;
  registerCuquiWidgets();
  const restore = () => {
    refreshSpaceBar(win);
    syncSpaceBarPlacement(win, doc.documentElement.dataset.cuquiLayout);
    syncToolbarButtons(win);
  };
  const prepare = () => syncSpaceBarPlacement(win, "compact-top-bar");
  win.addEventListener("beforecustomization", prepare);
  win.addEventListener("aftercustomization", restore);
  win.__cuquiRemoveCustomization = () => {
    win.removeEventListener("beforecustomization", prepare);
    win.removeEventListener("aftercustomization", restore);
  };

  try {
    win.__cuquiRemoveTabSnap = installTabSnap(win, CuquiSpaces, () => syncToolbarButtons(win));
  } catch (error) {
    console.warn("Cuqui tab snapping unavailable", error);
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

const IN_CONTENT_PAGE = /^about:(preferences|addons|config|downloads|profiles|support|networking|debugging|processes|performance|memory|serviceworkers|certificate|logins)(?:[#?/]|$)/;

function isInContentPage(href) {
  return IN_CONTENT_PAGE.test(String(href || ""));
}

function readChromePalette(win) {
  const root = win?.document?.documentElement;
  if (!root) return null;
  const style = win.getComputedStyle(root);
  const value = name => style.getPropertyValue(name).trim();
  const palette = {
    canvas: value("--cuqui-canvas"),
    canvasMid: value("--cuqui-canvas-mid"),
    inset: value("--cuqui-inset-bg"),
    card: value("--cuqui-card-bg"),
    elevated: value("--cuqui-elevated-bg"),
    hover: value("--cuqui-hover-bg"),
    border: value("--cuqui-border"),
    borderSubtle: value("--cuqui-border-subtle"),
    ink: value("--cuqui-ink"),
    inkSecondary: value("--cuqui-ink-secondary"),
    inkMuted: value("--cuqui-ink-muted"),
    accent: value("--cuqui-accent"),
    accentSoft: value("--cuqui-accent-soft"),
    https: value("--cuqui-https"),
    httpsBg: value("--cuqui-https-bg"),
    shadow: value("--cuqui-shadow-elevated"),
    focus: value("--cuqui-focus-ring"),
    dark: root.dataset.cuquiPolarity !== "light",
  };
  return palette.canvas && palette.ink ? palette : null;
}

const SIDEBAR_PAGES = new Set(
  ["history", "bookmarks", "syncedtabs", "opentabs", "customize"].map(
    name => `chrome://browser/content/sidebar/sidebar-${name}.html`
  )
);

function themeSidebar(win) {
  const sidebar = win.document.getElementById("sidebar");
  const pureGlass = win.document.documentElement.hasAttribute("cuqui-pure-glass");
  if (sidebar) {
    if (pureGlass) sidebar.setAttribute("transparent", "true");
    else sidebar.removeAttribute("transparent");
  }
  const doc = sidebar?.contentDocument;
  if (!SIDEBAR_PAGES.has(doc?.documentURI) || !doc.documentElement) return;
  const palette = readChromePalette(win);
  if (!palette) return;

  // The sidebar has its own document. Its shadow DOM controls inherit these tokens.
  const { canvas, canvasMid, ink, inkSecondary, border, accent, hover, dark } = palette;
  const bg = pureGlass ? "transparent" : canvas;
  const boxBg = pureGlass ? "rgb(255 255 255 / .06)" : canvasMid;
  const hoverBg = pureGlass ? "rgb(255 255 255 / .10)" : hover;
  const borderCol = pureGlass ? "rgb(255 255 255 / .09)" : border;
  const colors = {
    "color-scheme": dark ? "dark" : "light",
    color: ink,
    "background-color": bg,
    "--sidebar-text-color": ink,
    "--sidebar-background-color": bg,
    "--sidebar-box-color": ink,
    "--sidebar-box-background": boxBg,
    "--text-color": ink,
    "--text-color-deemphasized": inkSecondary,
    "--background-color-canvas": bg,
    "--background-color-box": boxBg,
    "--background-color-list-item-hover": hoverBg,
    "--input-text-background-color": boxBg,
    "--input-text-color": ink,
    "--input-border-color": borderCol,
    "--border-color-deemphasized": borderCol,
    "--focus-outline-color": accent,
  };
  for (const [name, value] of Object.entries(colors)) {
    doc.documentElement.style.setProperty(name, value, "important");
  }
  if (doc.body) {
    doc.body.style.setProperty("background-color", bg, "important");
  }
}

function updateThemeWarning(doc) {
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", () => updateThemeWarning(doc), { once: true });
    return;
  }
  const existing = doc.getElementById("cuqui-theme-warning");
  if (!Services.prefs.getBoolPref("cuqui.preferCuquiTheme", true)) {
    existing?.remove();
    return;
  }
  const main = doc.getElementById("main");
  if (!main || existing) return;
  const notice = doc.createElement("div");
  notice.id = "cuqui-theme-warning";
  notice.setAttribute("role", "status");
  notice.style.cssText = "margin-block: 12px; padding: 12px 16px; border-radius: 10px; border-inline-start: 4px solid var(--cuqui-warning, #dc994f); background: var(--background-color-warning); line-height: 1.5";
  notice.textContent = "Custom themes may not display correctly while 'Use Cuqui theme throughout' is on. Turn it off in Cuqui Settings to see all custom theme colors.";
  main.before(notice);
}

function applyInContentTheme(doc) {
  if (!doc?.documentElement) return;
  if (doc.location.href.startsWith("about:addons")) updateThemeWarning(doc);
  const win = doc.defaultView?.browsingContext?.topChromeWindow || Services.wm.getMostRecentWindow("navigator:browser");
  const palette = readChromePalette(win);
  if (!palette) return;
  const {
    canvas, canvasMid, inset, card, elevated, hover, border, borderSubtle,
    ink, inkSecondary, inkMuted, accent, accentSoft, https, httpsBg, shadow,
    focus, dark,
  } = palette;
  let style = doc.getElementById("cuqui-in-content-theme");
  if (!style) {
    style = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
    style.id = "cuqui-in-content-theme";
    doc.documentElement.appendChild(style);
  }
  style.textContent = `
    :root {
      color-scheme: ${dark ? "dark" : "light"} !important;
      --background-color-canvas: ${canvas} !important;
      --background-color-box: ${card} !important;
      --background-color-box-info: ${elevated} !important;
      --background-color-list-item-hover: ${hover} !important;
      --background-color-success: ${httpsBg} !important;
      --background-color-warning: ${accentSoft} !important;
      --background-color-critical: ${hover} !important;
      --card-background-color: ${card} !important;
      --card-border-color: ${borderSubtle} !important;
      --card-box-shadow: ${shadow} !important;
      --dialog-background-color: ${elevated} !important;
      --popup-background-color: ${elevated} !important;
      --popup-box-shadow: ${shadow} !important;
      --background-color-overlay: color-mix(in srgb, ${canvas} 72%, transparent) !important;
      --text-color: ${ink} !important;
      --text-color-deemphasized: ${inkSecondary} !important;
      --text-color-disabled: ${inkMuted} !important;
      --text-color-list-item-hover: ${ink} !important;
      --border-color: ${border} !important;
      --border-color-deemphasized: ${borderSubtle} !important;
      --border-color-interactive: ${border} !important;
      --border-color-interactive-hover: ${accent} !important;
      --border-color-interactive-active: ${accent} !important;
      --color-accent-primary: ${accent} !important;
      --color-accent-primary-hover: color-mix(in srgb, ${accent} 86%, ${ink}) !important;
      --color-accent-primary-active: color-mix(in srgb, ${accent} 82%, ${canvas}) !important;
      --color-accent-primary-selected: ${accent} !important;
      --button-background-color: ${inset} !important;
      --button-background-color-hover: ${hover} !important;
      --button-background-color-active: ${accentSoft} !important;
      --button-background-color-ghost: transparent !important;
      --button-background-color-ghost-hover: ${hover} !important;
      --button-background-color-ghost-active: ${accentSoft} !important;
      --button-background-color-menu: transparent !important;
      --button-background-color-menu-hover: ${hover} !important;
      --button-background-color-menu-active: ${accentSoft} !important;
      --button-background-color-primary: ${accent} !important;
      --button-background-color-primary-hover: color-mix(in srgb, ${accent} 86%, ${ink}) !important;
      --button-background-color-primary-active: color-mix(in srgb, ${accent} 82%, ${canvas}) !important;
      --button-text-color: ${ink} !important;
      --button-text-color-hover: ${ink} !important;
      --button-text-color-active: ${ink} !important;
      --button-text-color-ghost: ${inkSecondary} !important;
      --button-text-color-ghost-hover: ${ink} !important;
      --button-text-color-ghost-active: ${ink} !important;
      --button-text-color-menu: ${ink} !important;
      --button-text-color-menu-hover: ${ink} !important;
      --button-text-color-menu-active: ${ink} !important;
      --button-text-color-primary: ${canvas} !important;
      --button-border-color: ${border} !important;
      --button-border-color-hover: ${accent} !important;
      --button-border-color-active: ${accent} !important;
      --input-background-color: ${inset} !important;
      --input-text-color: ${ink} !important;
      --input-border-color: ${border} !important;
      --input-border-color-hover: ${border} !important;
      --link-color: ${accent} !important;
      --link-color-hover: ${accent} !important;
      --link-color-active: ${accent} !important;
      --focus-outline-color: ${accent} !important;
      --panel-background-color: ${elevated} !important;
      --panel-text-color: ${ink} !important;
      --panel-border-color: ${border} !important;
      --panel-separator-color: ${borderSubtle} !important;
      --panel-item-hover-bgcolor: ${hover} !important;
      --panel-item-active-bgcolor: ${accentSoft} !important;
      --panel-item-hover-color: ${ink} !important;
      --panel-item-active-color: ${ink} !important;
      --panel-list-background-color: ${elevated} !important;
      --panel-list-text-color: ${ink} !important;
      --panel-list-border-color: ${border} !important;
      --panel-list-box-shadow: ${shadow} !important;
      --sidebar-background-color: ${canvasMid} !important;
      --sidebar-text-color: ${ink} !important;
      --sidebar-border-color: ${borderSubtle} !important;
      --in-content-page-background: ${canvas} !important;
      --in-content-page-color: ${ink} !important;
      --in-content-box-background: ${card} !important;
      --in-content-box-border-color: ${border} !important;
      --in-content-border-color: ${border} !important;
      --in-content-text-color: ${ink} !important;
      --in-content-link-color: ${accent} !important;
      --in-content-primary-button-background: ${accent} !important;
      --in-content-primary-button-text-color: ${canvas} !important;
      --in-content-focus-outline-color: ${accent} !important;
    }
    panel-list {
      color-scheme: ${dark ? "dark" : "light"} !important;
      --panel-list-background-color: ${elevated} !important;
      --panel-list-text-color: ${ink} !important;
      --panel-list-border-color: ${border} !important;
      --background-color-box: ${elevated} !important;
      --text-color: ${ink} !important;
      --text-color-deemphasized: ${inkSecondary} !important;
      --button-background-color-menu-hover: ${hover} !important;
      --button-background-color-menu-active: ${accentSoft} !important;
      --button-text-color-menu: ${ink} !important;
      --button-text-color-menu-hover: ${ink} !important;
      --button-text-color-menu-active: ${ink} !important;
    }
    html, body { background-color: ${canvas} !important; color: ${ink} !important; }
  `;
}

function injectCuquiSettingsCallout(doc) {
  if (!doc) return;
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", () => injectCuquiSettingsCallout(doc), { once: true });
    return;
  }
  if (doc.getElementById("cuqui-settings-callout")) return;
  const categories = doc.getElementById("categories");
  if (!categories) return;

  const XHTML = "http://www.w3.org/1999/xhtml";
  const callout = doc.createElementNS(XHTML, "div");
  callout.id = "cuqui-settings-callout";
  callout.setAttribute("slot", "subheading");
  callout.setAttribute("role", "button");
  callout.setAttribute("tabindex", "0");
  callout.setAttribute("title", "Open Cuqui Settings");

  const head = doc.createElementNS(XHTML, "span");
  head.className = "cuqui-callout-head";
  const title = doc.createElementNS(XHTML, "span");
  title.className = "cuqui-callout-title";
  title.textContent = "Did you mean Cuqui Settings?";
  const arrow = doc.createElementNS(XHTML, "span");
  arrow.className = "cuqui-callout-arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "\u2192";
  head.append(title, arrow);

  const desc = doc.createElementNS(XHTML, "span");
  desc.className = "cuqui-callout-desc";
  desc.textContent = "Adjust all built-in Cuqui settings like themes, quick search, spaces & more from here.";

  callout.append(head, desc);
  const openCuquiSettings = () => {
    const win =
      doc.defaultView?.browsingContext?.topChromeWindow ||
      Services.wm.getMostRecentWindow("navigator:browser");
    if (win) openOrFocusWebUIPage(win, "theme");
  };
  callout.addEventListener("click", openCuquiSettings);
  callout.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCuquiSettings();
    }
  });

  categories.appendChild(callout);
}

function injectCuquiHomeCustomizeCard(doc) {
  if (!doc) return;
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", () => injectCuquiHomeCustomizeCard(doc), { once: true });
    return;
  }

  const mount = () => {
    const homePane = doc.querySelector('setting-pane[data-category="paneHome"]');
    if (!homePane || doc.getElementById("cuqui-home-widgets-card")) return;

    const XHTML = "http://www.w3.org/1999/xhtml";
    const wrapper = doc.createElementNS(XHTML, "div");
    wrapper.id = "cuqui-home-widgets-card";

    const heading = doc.createElementNS(XHTML, "h2");
    heading.className = "cuqui-home-card-heading";
    heading.textContent = "Cuqui Home";

    const card = doc.createElementNS(XHTML, "div");
    card.id = "cuqui-home-customize-btn";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("title", "Open a new tab in Edit Widgets mode");

    const copy = doc.createElementNS(XHTML, "span");
    copy.className = "cuqui-home-card-copy";
    const title = doc.createElementNS(XHTML, "span");
    title.className = "cuqui-home-card-title";
    title.textContent = "Customize New Tab & Widgets";
    const desc = doc.createElementNS(XHTML, "span");
    desc.className = "cuqui-home-card-desc";
    desc.textContent = "Open a new tab in edit mode to arrange widgets, shortcuts, and your start page background.";
    copy.append(title, desc);

    const action = doc.createElementNS(XHTML, "span");
    action.className = "cuqui-home-card-action";
    action.textContent = "Edit widgets \u2197";

    card.append(copy, action);
    const openCustomizeTab = () => {
      const win =
        doc.defaultView?.browsingContext?.topChromeWindow ||
        Services.wm.getMostRecentWindow("navigator:browser");
      if (win?.gBrowser) {
        const tab = win.gBrowser.addTrustedTab(pageUrl("start") + "#customize");
        win.gBrowser.selectedTab = tab;
      }
    };
    card.addEventListener("click", openCustomizeTab);
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCustomizeTab();
      }
    });

    wrapper.append(heading, card);
    homePane.appendChild(wrapper);
  };

  mount();
  if (!doc.__cuquiHomeCardBound) {
    doc.__cuquiHomeCardBound = true;
    doc.addEventListener("paneshown", event => {
      if (event.detail?.category === "paneHome") mount();
    });
  }
}

function hideRemovedSettings(doc) {
  if (!doc) return;
  injectCuquiSettingsCallout(doc);
  injectCuquiHomeCustomizeCard(doc);
  if (doc.getElementById("cuqui-pruned-settings")) {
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
    :root #categories {
      font: 14px system-ui, sans-serif;
      --page-nav-margin-inline-start: 0px;
      box-sizing: border-box;
      width: var(--size-sidebar);
      margin-inline-start: 0;
      padding: 0 12px 12px;
      min-height: 0;
      background: color-mix(in srgb, currentColor 4%, transparent);
      border-inline-end: 1px solid color-mix(in srgb, currentColor 10%, transparent);
    }
    #cuqui-settings-callout {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      flex-shrink: 0;
      gap: 4px;
      box-sizing: border-box;
      margin: -4px 6px -4px 0;
      padding: 11px 13px;
      border-radius: 12px;
      border: 1px solid color-mix(in srgb, var(--color-accent-primary, currentColor) 36%, transparent);
      background: color-mix(in srgb, var(--color-accent-primary, currentColor) 13%, var(--background-color-box, transparent));
      color: var(--text-color, inherit);
      font-family: inherit;
      text-align: start;
      user-select: none;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, transform 140ms ease;
    }
    #cuqui-settings-callout:hover {
      background: color-mix(in srgb, var(--color-accent-primary, currentColor) 21%, var(--background-color-box, transparent));
      border-color: color-mix(in srgb, var(--color-accent-primary, currentColor) 55%, transparent);
      transform: translateY(-1px);
    }
    #cuqui-settings-callout:active {
      transform: translateY(0);
    }
    #cuqui-settings-callout:focus-visible {
      outline: 2px solid var(--focus-outline-color, var(--color-accent-primary, currentColor));
      outline-offset: 2px;
    }
    #cuqui-settings-callout .cuqui-callout-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    #cuqui-settings-callout .cuqui-callout-title {
      font-size: 13px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--text-color, inherit);
    }
    #cuqui-settings-callout .cuqui-callout-arrow {
      font-size: 13px;
      font-weight: 600;
      line-height: 1;
      flex-shrink: 0;
      color: var(--color-accent-primary, currentColor);
      transition: transform 140ms ease;
    }
    #cuqui-settings-callout:hover .cuqui-callout-arrow {
      transform: translateX(2px);
    }
    #cuqui-settings-callout .cuqui-callout-desc {
      font-size: 12px;
      line-height: 1.45;
      color: var(--text-color-deemphasized, inherit);
    }
    @media (max-width: 950px) {
      :root #categories { width: auto; padding-inline: 8px; }
      #cuqui-settings-callout { display: none; }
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
    setting-pane[onsearchpane] #cuqui-home-widgets-card { display: none !important; }
    #cuqui-home-widgets-card {
      margin-block: 4px 22px;
    }
    #cuqui-home-widgets-card .cuqui-home-card-heading {
      margin: 0 0 10px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--text-color, inherit);
    }
    #cuqui-home-customize-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid var(--border-color-deemphasized, color-mix(in srgb, currentColor 12%, transparent));
      background: var(--background-color-box, color-mix(in srgb, currentColor 5%, transparent));
      color: var(--text-color, inherit);
      cursor: pointer;
      user-select: none;
      transition: background 140ms ease, border-color 140ms ease;
    }
    #cuqui-home-customize-btn:hover {
      background: var(--background-color-list-item-hover, color-mix(in srgb, currentColor 8%, transparent));
      border-color: color-mix(in srgb, var(--color-accent-primary, currentColor) 45%, transparent);
    }
    #cuqui-home-customize-btn:focus-visible {
      outline: 2px solid var(--focus-outline-color, var(--color-accent-primary, currentColor));
      outline-offset: 2px;
    }
    #cuqui-home-customize-btn .cuqui-home-card-copy {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    #cuqui-home-customize-btn .cuqui-home-card-title {
      font-size: 14px;
      font-weight: 600;
      line-height: 1.35;
      color: var(--text-color, inherit);
    }
    #cuqui-home-customize-btn .cuqui-home-card-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: var(--text-color-deemphasized, inherit);
    }
    #cuqui-home-customize-btn .cuqui-home-card-action {
      flex-shrink: 0;
      padding: 7px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1;
      color: var(--text-color, inherit);
      background: color-mix(in srgb, var(--color-accent-primary, currentColor) 18%, transparent);
      border: 1px solid color-mix(in srgb, var(--color-accent-primary, currentColor) 42%, transparent);
      transition: background 140ms ease, border-color 140ms ease;
    }
    #cuqui-home-customize-btn:hover .cuqui-home-card-action {
      background: color-mix(in srgb, var(--color-accent-primary, currentColor) 28%, transparent);
      border-color: color-mix(in srgb, var(--color-accent-primary, currentColor) 62%, transparent);
    }
    setting-group[groupid="home"],
    #homeContentsGroup,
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
  if (Services.env.exists("CUQUI_SMOKE_TEST_OUT")) return;
  const { gBrowser, document } = win;
  const root = document.documentElement;
  const setup = win.__cuquiSetupTab;
  if (setup?.isConnected && !setup.closing) {
    root.toggleAttribute("cuqui-setup", setup.linkedBrowser.currentURI?.spec === pageUrl("welcome"));
    if (gBrowser.selectedTab !== setup) {
      gBrowser.showTab(setup);
      gBrowser.selectedTab = setup;
    }
    return;
  }
  const active = gBrowser.selectedBrowser?.currentURI?.spec === pageUrl("welcome");
  win.__cuquiSetupTab = active ? gBrowser.selectedTab : null;
  root.toggleAttribute("cuqui-setup", active);
  if (active && !document.getElementById("cuqui-setup-drag")) {
    const strip = document.createXULElement("box");
    strip.id = "cuqui-setup-drag";
    document.body.appendChild(strip);
  }
}

function attachShortcuts(win) {
  const onKeyDown = (ev) => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (win.document.documentElement.hasAttribute("cuqui-setup")) {
      // Keep navigation shortcuts out of setup while preserving window exit.
      const navigation = mod && /^(t|n|l|k|tab|[1-9]| |w|r|h|j|o|b|p|u|f|g|s|pageup|pagedown|,|\[|\])$/i.test(ev.key);
      const history = ev.altKey && ["ArrowLeft", "ArrowRight", "Home"].includes(ev.key);
      if (navigation || history || ["F5", "F6", "F11", "BrowserBack", "BrowserForward", "BrowserHome"].includes(ev.key)) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
      return;
    }
    if (!mod) {
      return;
    }
    // Firefox reports AltGraph for ordinary Ctrl+Alt on Windows. Match only
    // actual arrow/digit key values so AltGr-produced symbols remain untouched.
    if (ev.ctrlKey && ev.altKey && !ev.metaKey && !ev.shiftKey &&
        Services.prefs.getBoolPref("cuqui.showSpaces", true) &&
        /^(ArrowLeft|ArrowRight|[1-6])$/.test(ev.key)) {
      const arrow = ev.key.startsWith("Arrow");
      const spaces = CuquiSpaces.getSpaces();
      const index = spaces.findIndex(s => s.id === CuquiSpaces.getActiveSpace(win));
      const target = arrow ? index + (ev.key === "ArrowRight" ? 1 : -1) : Number(ev.key) - 1;
      // Reserve the shortcut even at the first/last Space, without stealing
      // ordinary Ctrl+Arrow text movement or Ctrl+number tab selection.
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (!ev.repeat && spaces[target] && target !== index) {
        CuquiSpaces.switchSpace(win, spaces[target].id);
      }
      return;
    }
    const key = ev.key?.toLowerCase();
    if (!ev.altKey && ((ev.shiftKey && ev.code === "Space") || (!ev.shiftKey && key === "k"))) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!ev.repeat) toggleQuickSearch(win, fragment => openOrFocusWebUIPage(win, "theme", fragment));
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

  const clearColor = win.getComputedStyle(doc.documentElement)
    .getPropertyValue("--cuqui-canvas").trim() || "#0b1120";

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

// Only invoked by benchmark.py in an isolated smoke-test process.
async function runBenchmark(win) {
  const report = { metrics: {}, gecko: Services.appinfo.platformVersion, build: BUILD.cuqui };
  const { metrics } = report;
  const browser = win.gBrowser;
  const now = () => win.performance.now();
  const frame = () => new Promise(resolve => win.requestAnimationFrame(resolve));
  async function ready(name, start, check) {
    const deadline = now() + 20000;
    while (!check()) {
      if (now() > deadline) throw new Error(name + " timed out");
      await frame();
    }
    // Allow a paint opportunity after the ready condition, even for synchronous UI.
    await frame();
    await frame();
    metrics[name] = Math.round((now() - start) * 10) / 10;
  }
  const visible = element => element && element.getClientRects().length > 0;
  const searchReady = () => visible(browser.selectedBrowser.contentDocument?.querySelector(".start-search input"));
  try {
    const processStart = Services.startup.getStartupInfo().process.getTime() - win.performance.timeOrigin;
    await ready("startupMs", processStart, searchReady);
    await new Promise(resolve => setTimeout(resolve, 1000));
    const memory = Cc["@mozilla.org/memory-reporter-manager;1"].getService(Ci.nsIMemoryReporterManager);
    metrics.parentResidentMiB = Math.round(memory.resident / 1048576);
    const start = now();
    const tab = browser.addTrustedTab(pageUrl("start"));
    browser.selectedTab = tab;
    await ready("newTabMs", start, () => browser.selectedTab === tab && searchReady());
    const quick = now();
    toggleQuickSearch(win, fragment => openOrFocusWebUIPage(win, "theme", fragment));
    await ready("quickSearchMs", quick, () => {
      const dialog = win.document.getElementById("cuqui-search");
      return dialog?.open && dialog.contains(win.document.activeElement);
    });
    toggleQuickSearch(win, () => {});
    while (win.document.getElementById("cuqui-search").open) await frame();
    const settings = now();
    const settingsTab = openOrFocusWebUIPage(win, "theme", "#updates");
    await ready("settingsMs", settings, () => browser.selectedTab === settingsTab &&
      visible(settingsTab.linkedBrowser.contentDocument?.querySelector(".update-card")));
    const original = CuquiSpaces.getActiveSpace(win);
    const other = CuquiSpaces.getSpaces().find(space => space.id !== original);
    const switching = now();
    CuquiSpaces.switchSpace(win, other.id);
    await ready("spaceSwitchMs", switching, () => CuquiSpaces.getActiveSpace(win) === other.id &&
      browser.selectedTab !== settingsTab && !browser.selectedTab.hidden);
    CuquiSpaces.switchSpace(win, original);
    browser.removeTab(settingsTab);
    browser.removeTab(tab);
  } catch (err) {
    report.error = String(err);
  } finally {
    try {
      await IOUtils.writeUTF8(Services.env.get("CUQUI_SMOKE_TEST_OUT"), JSON.stringify(report));
    } finally {
      Services.startup.quit(Ci.nsIAppStartup.eForceQuit);
    }
  }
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
    toolbarButtonsWork: false,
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
    report.controlsVisible = ["cuqui-quick-search", "cuqui-layout-btn", "cuqui-split-btn",
      "cuqui-group-btn", "cuqui-spaces-widget", "cuqui-theme-btn"].every(id => {
      const item = win.document.getElementById(id);
      return item?.getAttribute("removable") === "true" && item.getBoundingClientRect().width > 0;
    });
    const triggerButton = id => win.document.getElementById(id)?.doCommand();
    const initialLayout = Services.prefs.getStringPref("cuqui.layout", "compact-top-bar");
    triggerButton("cuqui-quick-search");
    const quickSearchOpened = Boolean(win.document.getElementById("cuqui-search")?.open);
    triggerButton("cuqui-quick-search");
    await waitFrames(win, 200);
    const quickSearchClosed = !win.document.getElementById("cuqui-search")?.open;
    triggerButton("cuqui-layout-btn");
    const layoutCycled = Services.prefs.getStringPref("cuqui.layout", "compact-top-bar") !== initialLayout;
    setLayout(win, initialLayout);
    const tabsBeforeTheme = win.gBrowser.tabs.length;
    triggerButton("cuqui-theme-btn");
    const themeBtnOpened = win.gBrowser.tabs.length === tabsBeforeTheme + 1;
    if (themeBtnOpened) {
      win.gBrowser.removeTab(win.gBrowser.selectedTab);
    }
    report.toolbarButtonsWork = quickSearchOpened && quickSearchClosed && layoutCycled && themeBtnOpened;

    // The middle-click autoscroll indicator uses Gecko's own arrow artwork.
    // GTK disables rounded popups when the display has no alpha support (as in Xvfb).
    const squareNativePopups = win.matchMedia(
      "(-moz-platform: linux) and (not (-moz-gtk-csd-transparency-available))"
    ).matches;
    const expectedScrollRadius = squareNativePopups ? "0px" : "100%";
    const scrollIndicator = win.document.createXULElement("panel");
    scrollIndicator.id = "autoscroller";
    scrollIndicator.className = "autoscroller";
    win.document.documentElement.appendChild(scrollIndicator);
    try {
      for (const [direction, icon] of [
        ["NSEW", "autoscroll.svg"],
        ["NS", "autoscroll-vertical.svg"],
        ["EW", "autoscroll-horizontal.svg"],
      ]) {
        scrollIndicator.setAttribute("scrolldir", direction);
        const style = win.getComputedStyle(scrollIndicator);
        const background = style.getPropertyValue("--panel-background-color");
        const radius = style.getPropertyValue("--panel-border-radius").trim();
        if (!background.includes(icon)) {
          throw new Error(`Cuqui popup styles obscured the ${direction} autoscroll icon: ${background}`);
        }
        if (radius !== expectedScrollRadius) {
          throw new Error(
            `Unexpected ${direction} autoscroll border radius: ${radius}; expected ${expectedScrollRadius}`
          );
        }
      }
    } finally {
      scrollIndicator.remove();
    }

    // Verify the effective privacy defaults, including the independent daily ping.
    const privatePrefs = [
      "datareporting.healthreport.uploadEnabled",
      "datareporting.policy.dataSubmissionEnabled",
      "datareporting.usage.uploadEnabled",
      "toolkit.telemetry.enabled",
      "browser.discovery.enabled",
      "app.shield.optoutstudies.enabled",
      "nimbus.rollouts.enabled",
      "browser.crashReports.unsubmittedCheck.autoSubmit2",
      "browser.shell.customIcon.enabled",
    ];
    report.privacyPrefDetails = Object.fromEntries(privatePrefs.map(pref => [pref, {
      locked: Services.prefs.prefIsLocked(pref),
      value: Services.prefs.getBoolPref(pref, true),
    }]));
    report.privacyPrefsDisabled = Object.values(report.privacyPrefDetails).every(
      ({ locked, value }) => locked && value === false
    );

    // Exercise the same density preference that the native Settings radios use.
    const densityPref = "browser.uidensity";
    const previousDensity = Services.prefs.prefHasUserValue(densityPref)
      ? Services.prefs.getIntPref(densityPref)
      : null;
    const navBar = win.document.getElementById("nav-bar");
    try {
      Services.prefs.setIntPref(densityPref, win.gUIDensity.MODE_NORMAL);
      await waitFrames(win, 150);
      report.standardNavHeight = navBar.getBoundingClientRect().height;
      Services.prefs.setIntPref(densityPref, win.gUIDensity.MODE_COMPACT);
      await waitFrames(win, 150);
      report.compactNavHeight = navBar.getBoundingClientRect().height;
    } finally {
      if (previousDensity === null) {
        Services.prefs.clearUserPref(densityPref);
      } else {
        Services.prefs.setIntPref(densityPref, previousDensity);
      }
      await waitFrames(win, 150);
    }

    // 1. Open Cuqui Start Page (Compact Top Bar + Midnight Atlas)
    if (win.BROWSER_NEW_TAB_URL !== pageUrl("start")) {
      throw new Error("Unexpected new tab route: " + win.BROWSER_NEW_TAB_URL);
    }
    const homeTabs = Array.from(win.gBrowser.tabs).filter(tab =>
      tab.linkedBrowser.currentURI?.spec === pageUrl("start"));
    if (homeTabs.length > 1) throw new Error("Duplicate home tabs at startup");
    if (homeTabs.length && !await waitForTabReady(homeTabs[0], tab =>
      tab.linkedBrowser.contentDocument?.querySelector(".start-search input"))) {
      throw new Error("Initial Cuqui tab did not render search");
    }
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

    // A real upload should survive opening another native Cuqui new tab,
    // and the logo must remain unbacked on the custom wallpaper.
    const homeWindow = webuiDoc.defaultView;
    const customizeSelector = ".start-tools button[aria-expanded]:enabled";
    if (!await waitForTabReady(webuiTab, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(customizeSelector))) {
      throw new Error("New tab profile did not become editable");
    }
    await waitFrames(win, 300);
    const normalSearch = webuiDoc.querySelector(".start-content .start-search").getBoundingClientRect();
    webuiDoc.querySelector(customizeSelector).click();
    const wallpaperSelector = 'input[aria-label="Upload wallpaper"]';
    if (!await waitForTabReady(webuiTab, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(wallpaperSelector) &&
      tab.linkedBrowser.contentDocument?.querySelector(".home-preset-overlay .home-resize"))) {
      throw new Error("Customize wallpaper input or preset resize handles are missing");
    }
    await waitFrames(win, 300);
    const editorSearch = webuiDoc.querySelector(".home-preset-overlay .start-search").getBoundingClientRect();
    if (["x", "y", "width", "height"].some(k => Math.abs(normalSearch[k] - editorSearch[k]) > 1)) {
      throw new Error("Opening Customize changed the default search position or dimensions");
    }
    const dots = webuiDoc.querySelector(".home-grid-dots")?.getBoundingClientRect();
    const page = webuiDoc.querySelector(".start-page");
    if (!dots || dots.width + 1 < page.clientWidth || dots.height + 1 < page.clientHeight) {
      throw new Error("Customize dots do not cover the viewport");
    }
    const canvas = webuiDoc.createElement("canvas");
    canvas.width = canvas.height = 16;
    const context = canvas.getContext("2d");
    context.fillStyle = "#895cb0";
    context.fillRect(0, 0, 16, 16);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const input = webuiDoc.querySelector(wallpaperSelector);
    const transfer = new homeWindow.DataTransfer();
    transfer.items.add(new homeWindow.File([blob], "smoke-wallpaper.png", { type: "image/png" }));
    input.files = transfer.files;
    input.dispatchEvent(new homeWindow.Event("change", { bubbles: true }));
    if (!await waitForTabReady(webuiTab, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(".start-page[data-custom-wallpaper]"))) {
      throw new Error("Custom wallpaper was not saved");
    }
    const nextHome = win.gBrowser.addTrustedTab(win.BROWSER_NEW_TAB_URL);
    win.gBrowser.selectedTab = nextHome;
    report.wallpaperPersists = Boolean(await waitForTabReady(nextHome, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(".start-page[data-custom-wallpaper]")));
    const nextDoc = nextHome.linkedBrowser.contentDocument;
    const wordmark = nextDoc?.querySelector(".start-content h1");
    report.wallpaperWordmarkTransparent = !!wordmark &&
      nextDoc.defaultView.getComputedStyle(wordmark).backgroundColor === "rgba(0, 0, 0, 0)";
    win.gBrowser.removeTab(nextHome);
    win.gBrowser.selectedTab = webuiTab;
    const restore = webuiDoc.querySelector('select[aria-label="Background source"]');
    restore.value = "theme";
    restore.dispatchEvent(new homeWindow.Event("change", { bubbles: true }));
    if (!await waitForTabReady(webuiTab, tab =>
      !tab.linkedBrowser.contentDocument?.querySelector(".start-page[data-custom-wallpaper]"))) {
      throw new Error("Could not restore the theme background");
    }
    // The first deliberate move must convert the measured preset to the
    // normal GridStack layout. Check the real engine handles as before.
    const moveSearch = webuiDoc.querySelector('.home-preset-overlay button[aria-label="Move Search"]');
    if (!moveSearch) {
      throw new Error("Preset move control is missing");
    }
    moveSearch.dispatchEvent(new homeWindow.KeyboardEvent("keydown", {
      key: "ArrowDown", shiftKey: true, bubbles: true, cancelable: true,
    }));
    if (!await waitForTabReady(webuiTab, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(".home-grid .ui-resizable-se"))) {
      throw new Error("GridStack resize handles are missing after the first move");
    }
    const resetLayout = () => Array.from(webuiDoc.querySelectorAll(".home-panel button"))
      .find(button => /^(Confirm )?reset to default$/i.test(button.textContent?.trim()));
    resetLayout()?.click();
    await waitFrames(win, 100);
    resetLayout()?.click();
    if (!await waitForTabReady(webuiTab, tab =>
      tab.linkedBrowser.contentDocument?.querySelector(".home-preset-overlay .home-resize"))) {
      throw new Error("Reset did not restore the flowing preset");
    }
    webuiDoc.querySelector(customizeSelector).click();

    if (shotsDir) {
      await waitFrames(win, 300);
      const p1 = PathUtils.join(shotsDir, "01-topbar-midnight-atlas.png");
      await captureWindowPng(win, p1);
      report.screenshots.push(p1);
    }

    // 2. Load local HTTP test page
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

    // Exercise the actual About Cuqui button instead of opening its URL directly.
    Services.prefs.setBoolPref("browser.settings-redesign.enabled", true);
    const prefsTab = win.gBrowser.addTrustedTab("about:preferences#about");
    win.gBrowser.selectedTab = prefsTab;
    const findUpdateButton = root => {
      if (!root) return null;
      const match = root.querySelector('moz-box-button[data-l10n-id="cuqui-open-updates"], moz-box-button#cuquiOpenUpdates, moz-box-button[label="Open Cuqui Settings for updates"]');
      if (match) return match;
      for (const element of root.querySelectorAll("*")) {
        if (!element.shadowRoot) continue;
        const found = findUpdateButton(element.shadowRoot);
        if (found) return found;
      }
      return null;
    };
    if (!await waitForTabReady(prefsTab, tab => {
      const doc = tab.linkedBrowser.contentDocument;
      if (doc?.readyState !== "complete" || tab.hasAttribute("busy")) return false;
      const link = findUpdateButton(doc);
      const button = link?.shadowRoot?.querySelector("button");
      return button && !button.disabled && button.getClientRects().length > 0;
    })) throw new Error("Native Cuqui Updates button did not render");

    // Verify the actual native preferences UI and pane declarations, which are
    // also consumed by the native settings search.
    if (!await waitForTabReady(prefsTab, tab => {
      const doc = tab.linkedBrowser.contentDocument;
      return doc.title === "Gecko Settings" &&
        doc.getElementById("categories")?.heading === "Gecko Settings";
    })) throw new Error("Native preferences was not renamed to Gecko Settings");
    const nativePrefsDoc = prefsTab.linkedBrowser.contentDocument;
    const paneManager = nativePrefsDoc.defaultView.SettingPaneManager;
    const homeGroups = paneManager.get("home").groupIds;
    const tabGroups = paneManager.get("tabsBrowsing").groupIds;
    if (homeGroups.includes("home") || !homeGroups.includes("homepage") ||
        tabGroups.includes("browserLayout") || !tabGroups.includes("tabs") ||
        nativePrefsDoc.querySelector('setting-group[groupid="browserLayout"]')) {
      throw new Error("Gecko Settings still exposes duplicate Cuqui controls or lost native settings");
    }
    report.geckoSettingsCleaned = true;

    // Preferences lazily binds controls during initial rendering.
    await waitFrames(win, 250);
    const clickUpdates = () => {
      const control = findUpdateButton(prefsTab.linkedBrowser.contentDocument);
      control.shadowRoot.querySelector("button").click();
    };
    clickUpdates();
    const updatesReady = tab => {
      const doc = tab?.linkedBrowser?.contentDocument;
      return tab !== prefsTab &&
        tab?.linkedBrowser?.currentURI?.spec === pageUrl("theme") + "#updates" &&
        doc?.querySelector('[data-settings-category="updates"][aria-current="page"]') &&
        doc.querySelector(".update-card");
    };
    if (!await waitForTabReady(prefsTab, () => updatesReady(win.gBrowser.selectedTab))) {
      const browser = win.gBrowser.selectedBrowser;
      const doc = browser?.contentDocument;
      throw new Error("Native Cuqui Updates button did not open the update settings " +
        JSON.stringify({ uri: browser.currentURI?.spec, bridge: Boolean(doc?.defaultView?.cuquiGecko),
          page: doc?.getElementById("root")?.dataset.cuquiPage,
          status: doc?.querySelector(".route-status")?.textContent }));
    }
    const themeTab = win.gBrowser.selectedTab;
    if (win.gURLBar.value !== "" || openOrFocusWebUIPage(win, "theme") !== themeTab) {
      throw new Error("Cuqui settings should reuse its tab and have an empty address bar");
    }

    const updateDoc = themeTab.linkedBrowser.contentDocument;
    const updateToggle = updateDoc.querySelector('input[role="switch"]');
    const isWindows = Services.appinfo.OS === "WINNT";
    if (Boolean(updateToggle) !== isWindows || updateToggle?.checked ||
        updateDoc.defaultView.cuquiGecko.getUpdateState().automatic !== false) {
      throw new Error("Unexpected automatic update control or default on " + Services.appinfo.OS);
    }
    if (isWindows) {
      // Exercise the React control and native preference synchronously, before
      // the one-second background check can start any network activity.
      const activation = updateDoc.defaultView.windowUtils.setHandlingUserInput(true);
      try {
        for (const enabled of [true, false]) {
          updateToggle.click();
          if (updateToggle.checked !== enabled || CuquiUpdates.getState().automatic !== enabled) {
            throw new Error("Automatic update switch did not persist " + enabled);
          }
        }
      } finally {
        activation.destruct();
        if (CuquiUpdates.getState().automatic) CuquiUpdates.setAutomatic(false, win, BUILD);
      }
    }
    updateDoc.querySelector('[data-settings-category="performance"]').click();
    const rendered = await waitForTabReady(themeTab, tab => {
      const doc = tab.linkedBrowser.contentDocument;
      return doc.querySelector(".performance-profiler") && doc.querySelector('.resource-grid[data-sample="full"]');
    });
    // Probe the same bridge even on a render timeout so CI captures native errors.
    const snapshot = await updateDoc.defaultView.cuquiGecko.performanceProfile();
    if (snapshot.partial || !snapshot.processes.length || snapshot.ram <= 0 || !snapshot.tabs.length) {
      throw new Error("Incomplete profile " + JSON.stringify({ partial: snapshot.partial,
        processes: snapshot.processes.length, tabs: snapshot.tabs.length, ram: snapshot.ram }));
    }
    if (!rendered) throw new Error("Performance UI did not render a full sample, visibility=" + updateDoc.visibilityState);
    report.performanceProfilerWorks = true;

    updateDoc.querySelector('[data-settings-category="tweaks"]').click();
    if (!await waitForTabReady(themeTab, tab => Boolean(
      tab.linkedBrowser.contentDocument.querySelector('input[aria-label="Unlockify"]') &&
      tab.linkedBrowser.contentDocument.querySelector('input[aria-label="Spotify AD-Block"]')
    ))) {
      throw new Error("Tweaks settings did not render both switches");
    }
    const unlockToggle = updateDoc.querySelector('input[aria-label="Unlockify"]');
    if (unlockToggle.checked || !Services.prefs.getBoolPref(SNAPCHAT_DISABLED, true)) {
      throw new Error("Unlockify must be disabled by default");
    }
    const tweaksActivation = updateDoc.defaultView.windowUtils.setHandlingUserInput(true);
    try {
      for (const enabled of [true, false]) {
        unlockToggle.click();
        if (unlockToggle.checked !== enabled ||
            Services.prefs.getBoolPref(SNAPCHAT_DISABLED) !== !enabled) {
          throw new Error("Unlockify switch did not persist " + enabled);
        }
      }
    } finally {
      tweaksActivation.destruct();
      Services.prefs.clearUserPref(SNAPCHAT_DISABLED);
    }
    report.tweaksSettingsWork = true;

    const appearanceLink = themeTab.linkedBrowser.contentDocument.querySelector('[data-settings-category="appearance"]');
    if (!appearanceLink) throw new Error("Settings category navigation missing");
    appearanceLink.click();
    if (!await waitForTabReady(themeTab, tab => Boolean(
      tab.linkedBrowser.contentDocument.querySelector(".theme-create") &&
      tab.linkedBrowser.contentDocument.querySelector('[data-settings-category="appearance"][aria-current="page"]') &&
      tab.linkedBrowser.currentURI?.spec === pageUrl("theme") + "#appearance"
    ))) {
      throw new Error("Appearance settings did not open from the sidebar");
    }
    const appearanceDoc = themeTab.linkedBrowser.contentDocument;
    const beforeSignature = getAppearanceFromPrefs();
    const signatureButtons = appearanceDoc.querySelectorAll(".signature-options button");
    if (signatureButtons.length !== 10) throw new Error("Signature Themes collection missing");
    const sampleSignature = appearanceDoc.querySelector('.signature-options button[aria-label="Cerulean Horizon"]');
    if (!sampleSignature) throw new Error("Signature theme card missing");
    try {
      sampleSignature.click();
      if (!await waitForTabReady(themeTab, () => {
        const state = getAppearanceFromPrefs();
        return state.theme === "cerulean-horizon" &&
          state.shader === "signature-cerulean-horizon" &&
          win.document.documentElement.getAttribute("data-cuqui-theme") === "cerulean-horizon" &&
          sampleSignature.getAttribute("aria-pressed") === "true";
      })) throw new Error("Signature theme did not apply its matching shader to browser chrome");
    } finally {
      Services.prefs.setStringPref("cuqui.theme", beforeSignature.customId ?? beforeSignature.theme);
      Services.prefs.setStringPref("cuqui.shader", beforeSignature.shader);
      broadcastState();
    }
    report.signatureThemesWork = true;
    const cursorDoc = themeTab.linkedBrowser.contentDocument;
    const checkWebCursor = async expected => {
      if (!httpTab) throw new Error("Missing HTTP cursor test page");
      win.gBrowser.selectedTab = httpTab;
      try {
        if (!await waitForTabReady(httpTab, tab =>
          tab.linkedBrowser.contentTitle === "Cuqui cursor " + expected
        )) throw new Error("HTTP cursor check failed for " + expected + ": " + httpTab.linkedBrowser.contentTitle);
      } finally {
        win.gBrowser.selectedTab = themeTab;
      }
    };
    const cursorBefore = win.getComputedStyle(win.document.documentElement).cursor;
    cursorDoc.querySelector('[data-cursor="Ember"]').click();
    if (!await waitForTabReady(themeTab, () =>
      win.getComputedStyle(win.document.documentElement).cursor.includes("data:image/png") &&
      cursorDoc.defaultView.getComputedStyle(cursorDoc.querySelector('[data-cursor="Ember"]')).cursor.includes("data:image/png")
    )) throw new Error("Custom cursor did not reach browser chrome and settings");
    await checkWebCursor("preset");
    // Build a PNG-backed Windows CUR with a known hotspot from the wallpaper fixture.
    const cursorWin = cursorDoc.defaultView;
    const header = new Uint8Array([0, 0, 2, 0, 1, 0, 16, 16, 0, 0, 3, 0, 4, 0,
      0, 0, 0, 0, 22, 0, 0, 0]);
    new DataView(header.buffer).setUint32(14, blob.size, true);
    const cursorTransfer = new cursorWin.DataTransfer();
    cursorTransfer.items.add(new cursorWin.File([header, blob], "pointer.cur"));
    const cursorInput = cursorDoc.querySelector('.cursor-settings input[data-cursor-file="normal"]');
    cursorInput.closest("details").open = true;
    cursorInput.files = cursorTransfer.files;
    const cursorPreview = cursorInput.parentElement.querySelector("img");
    const originalIcon = cursorPreview.src;
    cursorInput.dispatchEvent(new cursorWin.Event("change", { bubbles: true }));
    if (!await waitForTabReady(themeTab, () => cursorPreview.src !== originalIcon)) {
      throw new Error("Windows cursor import failed");
    }
    cursorDoc.querySelector("[data-cursor-save]").click();
    if (!await waitForTabReady(themeTab, () => {
      const icon = readCursors().icons[0];
      return icon.x === 6 && icon.y === 8 && icon.url === cursorPreview.src;
    })) throw new Error("Cursor hotspot was not scaled with the image");
    await checkWebCursor("custom");
    if (cursorDoc.querySelectorAll('.cursor-editor-controls input[type="color"]').length !== 2 ||
        !cursorDoc.querySelector(".cursor-export") ||
        !cursorDoc.querySelector(".cursor-settings .customization-file-actions")) {
      throw new Error("Cursor color and sharing controls are missing");
    }
    cursorDoc.querySelector('[data-cursor="System"]').click();
    if (!await waitForTabReady(themeTab, () =>
      win.getComputedStyle(win.document.documentElement).cursor === cursorBefore
    )) throw new Error("System cursor was not restored");
    await checkWebCursor("system");
    win.gBrowser.selectedTab = prefsTab;
    const tabCount = win.gBrowser.tabs.length;
    clickUpdates();
    if (!await waitForTabReady(themeTab, tab => win.gBrowser.selectedTab === tab && updatesReady(tab)) ||
        win.gBrowser.tabs.length !== tabCount) {
      throw new Error("Native Updates button did not reuse settings at the Updates category");
    }
    report.updateSettingsLinkWorks = true;
    win.gBrowser.removeTab(prefsTab);
    themeTab.linkedBrowser.contentDocument.querySelector('[data-settings-category="appearance"]').click();
    if (!await waitForTabReady(themeTab, tab =>
      tab.linkedBrowser.contentDocument.querySelector(".theme-create"))) {
      throw new Error("Appearance could not be reopened after Updates");
    }
    const designerButton = themeTab.linkedBrowser.contentDocument.querySelector(".theme-create")?.closest("button");
    if (!designerButton) throw new Error("Theme designer launcher missing");
    designerButton.click();
    try {
      if (!await waitForTabReady(themeTab, () =>
        win.__cuquiDesigner?.document.querySelector(".designer .browser-model .start-search input") &&
        win.__cuquiDesigner.document.querySelectorAll('input[type="color"]').length === 4)) {
        throw new Error("Theme designer did not open with a live preview");
      }
    } finally {
      win.__cuquiDesigner?.close();
    }

    const privateWin = win.OpenBrowserWindow({ private: true });
    try {
      if (!await waitForTabReady(themeTab, () => {
        const browser = privateWin.gBrowser?.selectedBrowser;
        const doc = browser?.contentDocument;
        return browser?.browsingContext?.usePrivateBrowsing &&
          doc?.querySelector(".private-start input") && !doc.querySelector(".start-tools") &&
          !doc.defaultView.cuquiGecko.getState;
      })) throw new Error("Private window did not open with isolated Cuqui search");
      const privatePage = privateWin.gBrowser.selectedBrowser.contentWindow;
      let receivedProfileState = false;
      const captureState = () => { receivedProfileState = true; };
      privatePage.addEventListener("cuqui-state-changed", captureState);
      try {
        broadcastState(privateWin);
        if (receivedProfileState) throw new Error("Private new tab received a profile state broadcast");
        report.privateStateIsolated = true;
      } finally {
        privatePage.removeEventListener("cuqui-state-changed", captureState);
      }
    } finally {
      privateWin.close();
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

    // Exercise the actual tab wrappers and panel geometry in Gecko. The Node
    // tests separately cover the drag events and edge hit testing.
    const originalTab = win.gBrowser.selectedTab;
    const snapAnchor = win.gBrowser.addTrustedTab("about:blank");
    const snapSource = win.gBrowser.addTrustedTab("about:blank");
    try {
      win.gBrowser.selectedTab = snapSource;
      const snapped = CuquiSpaces.snapTabs(win, snapAnchor, snapSource, "top");
      if (!snapped.active || snapped.splitview.tabs[0] !== snapSource ||
          snapped.splitview.tabs[1] !== snapAnchor) {
        throw new Error("Tab snapping lost the source or the original tab");
      }
      syncToolbarButtons(win);
      await waitFrames(win, 300);
      const upper = win.document.getElementById(snapSource.linkedPanel).getBoundingClientRect();
      const lower = win.document.getElementById(snapAnchor.linkedPanel).getBoundingClientRect();
      if (upper.height <= 0 || lower.height <= 0 || upper.bottom > lower.top + 1) {
        throw new Error("Stacked split did not position the source above the original tab");
      }
      CuquiSpaces.toggleSplitView(win);
      syncToolbarButtons(win);
      if (snapAnchor.splitview || snapSource.splitview ||
          win.document.documentElement.hasAttribute("cuqui-stacked")) {
        throw new Error("Unsplit did not restore the two original tabs");
      }
      report.tabSnapWorks = true;
    } finally {
      win.gBrowser.selectedTab = originalTab;
      for (const tab of [snapSource, snapAnchor]) {
        if (tab.isConnected && !tab.closing) win.gBrowser.removeTab(tab, { animate: false });
      }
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

    // 6. Test space switching and safe unloading of a dedicated remote tab.
    // Do not reuse a tab involved in the preceding group/split-view exercise.
    if (!testUrl || !httpTab) {
      throw new Error("The tab discard smoke test requires a local HTTP test page");
    }
    const discardTab = win.gBrowser.addTrustedTab(testUrl);
    CuquiSpaces.ensureTabTagged(win, discardTab);
    win.gBrowser.selectedTab = discardTab;
    const discardReady = await waitForTabReady(discardTab, tab =>
      tab.linkedBrowser?.isRemoteBrowser &&
      tab.linkedBrowser.currentURI?.spec === testUrl &&
      tab.linkedBrowser.browsingContext?.currentWindowGlobal &&
      !tab.hasAttribute("busy")
    );
    if (!discardReady) {
      throw new Error("Dedicated discard test tab did not finish loading");
    }

    const studioActive = CuquiSpaces.switchSpace(win, "studio");
    let discardedCount = 0;
    const discardRejections = [];
    // The media protection probe intentionally fails closed while frames
    // navigate or are busy. Give the headless runner a bounded settling window
    // rather than disabling protection or treating a missed discard as success.
    const deadline = Date.now() + 15000;
    while (!discardTab.hasAttribute("discarded") && Date.now() < deadline) {
      await waitFrames(win, 350);
      discardedCount += await CuquiSpaces.sleepBackgroundTabsNow(win, 0, (tab, reason, detail) => {
        if (tab === discardTab) {
          const entry = { reason, detail };
          const last = discardRejections.at(-1);
          if (!last || last.reason !== reason || last.detail !== detail) {
            discardRejections.push(entry);
          }
        }
      });
    }
    report.tabDiscarded = discardTab.dataset.cuquiSleeping === "true" &&
      discardTab.hasAttribute("discarded") && !discardTab.linkedPanel;
    report.discardedCount = discardedCount;
    report.discardRejections = discardRejections;
    report.discardTarget = {
      selected: discardTab.selected,
      pinned: discardTab.pinned,
      splitview: Boolean(discardTab.splitview),
      undiscardable: discardTab.undiscardable,
      linkedPanel: Boolean(discardTab.linkedPanel),
      sleeping: discardTab.dataset.cuquiSleeping === "true",
      discarded: discardTab.hasAttribute("discarded"),
      busy: discardTab.hasAttribute("busy"),
      pending: discardTab.hasAttribute("pending"),
    };
    const personalActive = CuquiSpaces.switchSpace(win, "personal");
    report.spacesSwitched =
      studioActive === "studio" && personalActive === "personal";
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

// Extend only the native close control nearest a screen corner if any theme or
// DPI rounding still leaves a gap. Measure the parent .titlebar-buttonbox so
// adjusting the close button's margin/padding never triggers a layout loop.
function trackCloseCorner(win) {
  const doc = win.document;
  const toolbox = doc.getElementById("navigator-toolbox");
  if (!toolbox) return;
  const buttons = toolbox.querySelectorAll(".titlebar-close");
  const update = () => {
    const disabled = win.fullScreen || doc.documentElement.hasAttribute("cuqui-setup");
    for (const button of buttons) {
      const box = button.parentElement;
      const rect = button.getBoundingClientRect();
      const boxRect = box ? box.getBoundingClientRect() : rect;
      if (disabled || !rect.width || !rect.height || !boxRect.width || !boxRect.height) {
        button.removeAttribute("cuqui-corner");
        button.style.removeProperty("--cuqui-edge-x");
        button.style.removeProperty("--cuqui-edge-y");
        continue;
      }
      const rightGap = Math.max(0, Math.ceil(win.innerWidth - boxRect.right));
      const leftGap = Math.max(0, Math.ceil(boxRect.left));
      const topGap = Math.max(0, Math.ceil(boxRect.top));
      const edge = rightGap <= leftGap ? "right" : "left";
      const xGap = edge === "right" ? rightGap : leftGap;
      if (topGap > 28 || xGap > 32 || (xGap === 0 && topGap === 0)) {
        button.removeAttribute("cuqui-corner");
        button.style.removeProperty("--cuqui-edge-x");
        button.style.removeProperty("--cuqui-edge-y");
        continue;
      }
      button.setAttribute("cuqui-corner", edge);
      button.style.setProperty("--cuqui-edge-x", xGap + "px");
      button.style.setProperty("--cuqui-edge-y", topGap + "px");
    }
  };
  const observer = new win.ResizeObserver(update);
  observer.observe(toolbox);
  for (const button of buttons) {
    if (button.parentElement) observer.observe(button.parentElement);
  }
  const attrObserver = new win.MutationObserver(update);
  attrObserver.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["sizemode", "data-cuqui-layout", "uidensity", "cuqui-setup"],
  });
  attrObserver.observe(toolbox, {
    attributes: true,
    attributeFilter: ["tabs-hidden"],
  });
  win.addEventListener("resize", update);
  win.addEventListener("sizemodechange", update);
  update();
  win.__cuquiClearCorner = () => {
    observer.disconnect();
    attrObserver.disconnect();
    win.removeEventListener("resize", update);
    win.removeEventListener("sizemodechange", update);
  };
}

function hideUnwantedMenuItems(win) {
  const doc = win?.document;
  if (!doc) return;
  // Hiding the Help menuitems on #menu_HelpPopup also keeps PanelUI's Help
  // subview from cloning them, inserting extra separators, or creating the
  // Nova switch-device promo card.
  for (const id of [
    "feedbackPage",
    "helpSwitchDevice",
    "aboutSeparator",
    "aboutName",
    "PanelUI-fxa-menu-get-firefox-mobile",
    "PanelUI-fxa-menu-relay-button",
    "PanelUI-fxa-menu-vpn-button",
  ]) {
    const el = doc.getElementById(id);
    if (el) el.hidden = true;
  }
}

export const CuquiChrome = {
  openUpdates(win) {
    return openOrFocusWebUIPage(win, "theme", "#updates");
  },

  init(win) {
    if (!win || win.closed) {
      return;
    }

    hideUnwantedMenuItems(win);
    checkBuildUpgrade();
    void CuquiUpdates.bindUpdatedInstallProfile().catch(error =>
      console.warn("Cuqui: could not bind updated install profile", String(error))
    );
    ensureGlobalObservers();

    // Register the media actor before a remote page is loaded or probed.
    try {
      initMediaProtection();
    } catch (error) {
      console.warn("Cuqui: could not register media protection actor", String(error));
    }
    // Cover documents created before the global observer and still loading
    // during delayed startup. Only attach to the current trusted document.
    const connectPage = event => {
      const doc = event.target;
      if (doc?.documentURI?.startsWith(CUQUI_WEBUI_BASE)) attachWebUIBridge(doc);
    };
    const connectSelectedPage = () => {
      const doc = win.gBrowser.selectedBrowser?.contentDocument;
      if (doc?.documentURI?.startsWith(CUQUI_WEBUI_BASE)) attachWebUIBridge(doc);
    };
    win.gBrowser.addEventListener("DOMContentLoaded", connectPage, true);
    win.gBrowser.addEventListener("pageshow", connectPage, true);
    win.gBrowser.tabContainer.addEventListener("TabSelect", connectSelectedPage);
    win.__cuquiRemovePageListener = () => {
      win.gBrowser.removeEventListener("DOMContentLoaded", connectPage, true);
      win.gBrowser.removeEventListener("pageshow", connectPage, true);
      win.gBrowser.tabContainer.removeEventListener("TabSelect", connectSelectedPage);
    };
    // The home page may have loaded before delayed startup installed the observer.
    for (const browser of win.gBrowser.browsers) {
      routeHome(browser);
      if (browser.contentDocument?.documentURI.startsWith(CUQUI_WEBUI_BASE)) {
        attachWebUIBridge(browser.contentDocument);
      }
    }
    setTimeout(() => CuquiAddons.ensureDefaultAddons(), 3000);
    try {
      maybeOpenWhatsNew(win);
    } catch (error) {
      console.warn("Cuqui What's New unavailable", error);
    }

    const layout = Services.prefs.getStringPref(
      "cuqui.layout",
      "compact-top-bar"
    );
    const sidebar = win.document.getElementById("sidebar");
    const refreshSidebar = () => themeSidebar(win);
    sidebar?.addEventListener("load", refreshSidebar, true);
    win.__cuquiRemoveSidebarTheme = () => sidebar?.removeEventListener("load", refreshSidebar, true);
    injectToolbarControls(win);
    const spaceSidebar = win.document.querySelector("sidebar-main");
    const sidebarContainer = win.document.getElementById("sidebar-container");
    const spacePlacement = new win.MutationObserver(() => {
      syncSpaceBarPlacement(win, win.document.documentElement.dataset.cuquiLayout);
    });
    if (spaceSidebar) spacePlacement.observe(spaceSidebar, { attributeFilter: ["expanded"] });
    if (sidebarContainer) spacePlacement.observe(sidebarContainer, { attributeFilter: ["hidden"] });
    win.__cuquiSpacePlacement = spacePlacement;
    applyLayoutToWindow(win, layout);
    const syncTheme = () => {
      applyAppearanceToWindow(win);
      broadcastState(win);
    };
    win.addEventListener("windowlwthemeupdate", syncTheme);
    win.__cuquiRemoveThemeSync = () => win.removeEventListener("windowlwthemeupdate", syncTheme);
    attachShortcuts(win);
    const preventSetupNavigation = event => {
      if (!win.__cuquiSetupTab) return;
      if (event.type === "command" && !/^(cmd_(newNavigatorTab|newNavigator|openFile|close|preferences)|Browser:(Back|Forward|Home|Reload|NextTab|PrevTab))$/.test(event.target.id)) return;
      if (event.type === "mousedown" && ![3, 4].includes(event.button)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const guardedEvents = ["command", "mousedown", "drop", "contextmenu"];
    for (const type of guardedEvents) win.addEventListener(type, preventSetupNavigation, true);
    win.__cuquiRemoveSetupGuard = () => {
      for (const type of guardedEvents) win.removeEventListener(type, preventSetupNavigation, true);
    };
    syncSetup(win);
    win.__cuquiRemoveBangs = attachBangs(win);
    trackCloseCorner(win);
    if (!cursorsLoaded) {
      try {
        applyCursors(readCursors());
      } catch (error) {
        console.warn("Cuqui cursor pack unavailable", error);
        Services.prefs.clearUserPref(CURSOR_PREF);
      }
      cursorsLoaded = true;
    }
    try { registerSpotify(); } catch (error) { console.warn("Cuqui Spotify unavailable", error); }
    try { registerSmoothScroll(); } catch (error) { console.warn("Cuqui SmoothScroll unavailable", error); }
    CuquiKeyboard.init(win);
    win.__cuquiRemoveLiquidGlass = installLiquidGlass(win);
    CuquiResources.init(win);
    CuquiUpdates.init(win, BUILD);
    CuquiBrowserEffects.init(win);

    const gBrowser = win.gBrowser;
    if (gBrowser) {
      for (const tab of Array.from(gBrowser.tabs)) {
        CuquiSpaces.ensureTabTagged(win, tab);
      }

      const tabContainer = gBrowser.tabContainer;
      tabContainer.addEventListener("TabBrowserInserted", event => {
        if (win.document.documentElement.hasAttribute("cuqui-pure-glass")) syncGlassBrowser(event.target.linkedBrowser, true);
      });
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
          if (progress?.isTopLevel && win.document.documentElement.hasAttribute("cuqui-pure-glass")) syncGlassBrowser(browser, true);
          if (progress?.isTopLevel && win.__cuquiSetupTab?.linkedBrowser === browser &&
              location?.spec !== pageUrl("welcome")) {
            // Never display a different document with the address bar hidden.
            win.document.documentElement.removeAttribute("cuqui-setup");
            win.setTimeout(() => {
              if (win.closed || win.__cuquiSetupTab?.linkedBrowser !== browser ||
                  browser.currentURI?.spec === pageUrl("welcome")) return;
              browser.loadURI(Services.io.newURI(pageUrl("welcome")), {
                loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
                triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
              });
            }, 0);
            return;
          }
          if (progress?.isTopLevel && ["about:home", "about:privatebrowsing", "about:newtab"].includes(location?.specIgnoringRef)) {
            win.setTimeout(() => routeHome(browser), 0);
          }
          if (progress?.isTopLevel && browser === gBrowser.selectedBrowser) {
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
      if (thresholdMs > 0 && win.gBrowser.tabs.length > 1) {
        void CuquiSpaces.sleepIdleTabs(win, thresholdMs).catch(console.error);
      }
    }, 30000);
    windowTimers.set(win, timerId);

    if (Services.env.exists("CUQUI_SMOKE_TEST_OUT") && !smokeStarted) {
      smokeStarted = true;
      if (Services.env.get("CUQUI_BENCHMARK") === "1") void runBenchmark(win);
      else runSmokeTest(win);
    }
  },

  uninit(win) {
    win.__cuquiRemovePageListener?.();
    win.__cuquiRemoveBangs?.();
    CuquiResources.uninit(win);
    CuquiUpdates.uninit(win);
    CuquiBrowserEffects.uninit(win);
    win.__cuquiClearCorner?.();
    win.__cuquiRemoveLiquidGlass?.();
    CuquiNative.destroyBackdrop(win);
    CuquiKeyboard.uninit(win);
    win.__cuquiRemoveThemeSync?.();
    win.__cuquiRemoveSetupGuard?.();
    win.__cuquiRemoveSidebarTheme?.();
    win.__cuquiSpacePlacement?.disconnect();
    win.__cuquiRemoveCustomization?.();
    win.__cuquiRemoveTabSnap?.();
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
