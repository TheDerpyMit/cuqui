import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiResources.sys.mjs", import.meta.url), "utf8");
const code = source.replace(/^import .*?;\r?\n/gm, "").replace(/\bexport /g, "");

function harness() {
  let calls = 0;
  const tab = { label: "Settings", selected: true, linkedPanel: "panel", dataset: {},
    hasAttribute: () => false, linkedBrowser: { isRemoteBrowser: false } };
  const content = { label: "Website", linkedPanel: "panel-2", dataset: {}, hasAttribute: () => false,
    linkedBrowser: { isRemoteBrowser: true, browsingContext: {
      currentWindowGlobal: { osPid: 200 }, children: [],
    }, currentURI: { schemeIs: scheme => scheme === "https", host: "example.org" } } };
  const win = { gBrowser: { tabs: [tab, content], selectedTab: tab }, ChromeUtils: {
    async requestProcInfo() {
      calls++;
      return { pid: 100, memory: 100 * 1048576, cpuTime: calls * 1000000,
        children: [{ pid: 200, childID: 8, memory: 200 * 1048576, cpuTime: calls * 2000000, type: "web" }] };
    },
    currentProcessMemoryUsage: 100 * 1048576,
    cpuTimeSinceProcessStart: 12,
  } };
  const context = {
    // Reproduce the actual Gecko module-global environment: the window-only
    // requestProcInfo is intentionally absent here.
    ChromeUtils: {},
    Services: { prefs: { getIntPref: (_, fallback) => fallback, setIntPref() {} },
      sysinfo: { getProperty: () => 4 }, appinfo: { OS: "WINNT", processID: 100 } },
    PrivateBrowsingUtils: { isWindowPrivate: w => !!w.private },
    hasProtectedMedia: () => false, isIdleCandidate: tab => !tab.selected,
    sleepTab: async () => false, canSafelyDiscard: async () => false,
    setInterval, clearInterval, setTimeout, clearTimeout, console: { warn() {}, error() {} },
  };
  const { CuquiResources, processCounters } = vm.runInNewContext(code + "\n({CuquiResources, processCounters})", context);
  return { CuquiResources, processCounters, win, content, tab, context, calls: () => calls };
}

test("profile samples via privileged window, reports actual totals and tab estimates", async () => {
  const h = harness();
  const profile = await h.CuquiResources.profile(h.win);
  assert.equal(h.calls(), 1);
  assert.equal(profile.ram, 300);
  assert.equal(profile.partial, false);
  assert.equal(profile.processes.length, 2);
  assert.equal(profile.processes[0].type, "browser");
  assert.equal(profile.tabs.find(tab => tab.site === "example.org").ram, 200);
  assert.equal(profile.tabs.find(tab => tab.title === "Settings").canTerminate, false);
  assert.equal(profile.tabs.find(tab => tab.site === "example.org").canSleep, true);
});

test("process sampling failure retains real parent memory and tab list, marked partial", async () => {
  const h = harness();
  h.win.ChromeUtils.requestProcInfo = async () => { throw Error("process exited"); };
  const profile = await h.CuquiResources.profile(h.win);
  assert.equal(profile.partial, true);
  assert.equal(profile.ram, 100);
  assert.equal(profile.processes.length, 1);
  assert.equal(profile.tabs.length, 2);
  assert.equal(profile.tabs.find(tab => tab.site === "example.org").ram, null);
});

test("closed/private windows do not expose their tabs, even when one tab is malformed", async () => {
  const h = harness();
  const privateWin = { private: true, gBrowser: { tabs: [{ ...h.content, label: "Private" }] } };
  h.CuquiResources.init(privateWin);
  h.win.gBrowser.tabs.push({ get linkedPanel() { throw Error("closing"); }, get label() { throw Error("closing"); } });
  const profile = await h.CuquiResources.profile(h.win);
  assert.equal(profile.tabs.length, 2);
  assert.ok(!profile.tabs.some(tab => tab.title === "Private"));
  h.CuquiResources.uninit(privateWin);
});

test("settings controls follow the live document across categories and window moves", async () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8").replaceAll("\r", "");
  const helper = chrome.slice(chrome.indexOf("  const settingsDocument ="), chrome.indexOf("  function closedTabs()"));
  const methods = ["setAutoUpdates", "async previewBrowserSound", "async performanceProfile"].map(name => {
    const start = chrome.indexOf("    " + name + "(");
    return chrome.slice(start, chrome.indexOf("\n    },", start) + 7);
  });
  const doc = { documentURI: "settings#appearance", nodePrincipal: { isSystemPrincipal: true } };
  const context = { id: 7 };
  const contentWin = { browsingContext: context, document: doc, windowUtils: {}, navigator: { userActivation: { isActive: true } } };
  const browser = { browsingContext: context, contentDocument: doc };
  const win = { gBrowser: { selectedBrowser: browser } };
  context.embedderElement = { ownerGlobal: win };
  let automatic = false;
  const api = vm.runInNewContext(helper + "\n({" + methods.join("\n") + "})", {
    doc, contentWin, pageUrl: () => "settings", getChromeWin: () => null, homePrivate: () => false,
    Cu: { cloneInto: x => x }, BUILD: {}, CuquiResources: { profile: w => w === win },
    CuquiBrowserEffects: { preview: (w, key) => w === win && key === "click" },
    CuquiUpdates: { getState: () => ({ automatic }), setAutomatic(value) { automatic = value; return this.getState(); } },
  });
  doc.documentURI = "settings#performance";
  assert.equal(await api.performanceProfile(), true);
  doc.documentURI = "settings#updates";
  assert.equal(api.setAutoUpdates(true).automatic, true);
  doc.documentURI = "settings#sounds";
  assert.equal(await api.previewBrowserSound("click"), true);
  contentWin.navigator.userActivation.isActive = false;
  assert.equal(api.setAutoUpdates(false).automatic, true);
  assert.equal(await api.previewBrowserSound("click"), false);
  win.gBrowser.selectedBrowser = {};
  await assert.rejects(api.performanceProfile());
  context.embedderElement.ownerGlobal = { gBrowser: { selectedBrowser: browser } };
  contentWin.navigator.userActivation.isActive = true;
  assert.equal(api.setAutoUpdates(false).automatic, false);
  contentWin.document = {};
  await assert.rejects(api.performanceProfile());
});

test("a timed-out process request cannot poison future samples", async () => {
  const h = harness();
  h.context.setTimeout = callback => setTimeout(callback, 5);
  const original = h.win.ChromeUtils.requestProcInfo;
  h.win.ChromeUtils.requestProcInfo = () => new Promise(() => {});
  assert.equal((await h.CuquiResources.profile(h.win)).partial, true);
  h.win.ChromeUtils.requestProcInfo = original;
  assert.equal((await h.CuquiResources.profile(h.win)).partial, false);
  assert.equal(h.calls(), 1);
});

test("Pure Glass restores tab attributes, removes its shared sheet and keeps Live Glass independent", () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const registered = new Set();
  const sheets = {
    loadAndRegisterSheet(uri) { registered.add(uri); },
    unregisterSheet(uri) { registered.delete(uri); },
  };
  const api = vm.runInNewContext(chrome.slice(chrome.indexOf("let pureSheet;"), chrome.indexOf("function applyAppearanceToWindow")) +
    "\n({syncGlassBrowser, syncGlassSheet, applyWindowBackdrop})", {
    Cc: { "@mozilla.org/content/style-sheet-service;1": { getService: () => sheets } }, Ci: {},
    Services: { io: { newURI: value => value }, prefs: { getIntPref: () => 0 } },
    CuquiNative: { applyBackdrop: (_, mode) => mode === "frost" },
  });
  for (const initial of [null, "true", "false"]) {
    let attr = initial;
    const browser = { getAttribute: () => attr, setAttribute: (_, value) => { attr = value; },
      removeAttribute: () => { attr = null; } };
    api.syncGlassBrowser(browser, true);
    api.syncGlassBrowser(browser, true);
    assert.equal(attr, "true");
    api.syncGlassBrowser(browser, false);
    assert.equal(attr, initial);
  }
  api.syncGlassSheet(true);
  api.syncGlassSheet(true);
  assert.equal(registered.size, 1);
  api.syncGlassSheet(false);
  assert.equal(registered.size, 0);
  const values = {};
  const root = { dataset: {}, style: { setProperty(k,v) { values[k] = v; } }, toggleAttribute() {}, removeAttribute() {} };
  const win = { document: { documentElement: root } };
  for (const pureFrost of [0, 100]) {
    api.applyWindowBackdrop(win, { pureGlass: true, liveGlass: false, pureFrost });
    assert.equal(values["--cuqui-window-tint"], pureFrost ? "60%" : "4%");
    assert.equal(root.dataset.cuquiBackdrop, "frost");
  }
  api.applyWindowBackdrop(win, { pureGlass: true, pureFrost: 100, pureTint: "#536985" });
  assert.equal(values["--cuqui-window-color"], "color-mix(in srgb, #536985 65%, #0c0e14)");
  assert.equal(values["--cuqui-window-tint"], "60%");
  api.applyWindowBackdrop(win, { pureGlass: false, liveGlass: false, frostTint: 16 });
  assert.equal(root.dataset.cuquiBackdrop, "solid");
  assert.equal(values["--cuqui-window-tint"], "16%");
});

test("Glass Components toggle is gated behind Pure Glass in prefs, chrome, and WebUI", () => {
  const prefs = readFileSync(new URL("../overlay/browser/components/cuqui/cuqui-prefs.js", import.meta.url), "utf8");
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const chromeCss = readFileSync(new URL("../overlay/browser/components/cuqui/content/cuqui-chrome.css", import.meta.url), "utf8");
  const webuiCss = readFileSync(new URL("../../webui/src/styles/liquid-components.css", import.meta.url), "utf8");
  assert.match(prefs, /pref\("cuqui\.glassComponents",\s*true\)/);
  assert.match(chrome, /toggleAttribute\("cuqui-glass-components",\s*pureGlass && glassComponents\)/);
  assert.match(chromeCss, /#main-window\[cuqui-pure-glass\]\[cuqui-dwm\]\[cuqui-glass-components\]/);
  assert.match(webuiCss, /:root\[data-pure-glass\]\[data-glass-components\]/);
  assert.match(webuiCss, /input\[type="checkbox"\]\[role="switch"\]/);
  assert.match(webuiCss, /input\[type="range"\]/);
  assert.match(webuiCss, /select/);
  assert.doesNotMatch(webuiCss, /--lg-spring|cubic-bezier\(\.34,\s*1\.56/);
  assert.doesNotMatch(chromeCss, /--lg-spring/);
  assert.match(chromeCss, /#appMenu-popup/);
  assert.match(chromeCss, /#contentAreaContextMenu/);
  assert.match(chromeCss, /#unified-extensions-panel/);
  assert.match(chromeCss, /panel-list/);
});

test("Private Browsing windows force monochrome black and grey chrome", () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const chromeCss = readFileSync(new URL("../overlay/browser/components/cuqui/content/cuqui-chrome.css", import.meta.url), "utf8");
  assert.match(chrome, /toggleAttribute\("cuqui-private-theme",\s*isPrivate\)/);
  assert.match(chromeCss, /:root\[privatebrowsingmode="temporary"\],\s*:root\[cuqui-private-theme\]/);
  assert.match(chromeCss, /--cuqui-canvas:\s*#0c0c0f !important/);
});

test("Glass controls anchor inside scrolling hosts without fixed scroll-lag overlays", () => {
  const enhancer = readFileSync(new URL("../../webui/src/lib/liquid-glass/enhanceControls.ts", import.meta.url), "utf8");
  const webuiCss = readFileSync(new URL("../../webui/src/styles/liquid-components.css", import.meta.url), "utf8");
  assert.match(enhancer, /lg-webgl-anchor/);
  assert.doesNotMatch(enhancer, /lg-webgl-stage/);
  assert.doesNotMatch(enhancer, /addEventListener\(['"]scroll['"]/);
  assert.match(webuiCss, /\.lg-webgl-anchor\s*\{[\s\S]*position:\s*absolute/);
  assert.doesNotMatch(webuiCss, /\.lg-webgl-stage\s*\{[\s\S]*position:\s*fixed/);
});

test("Unwanted Account and Help menu promos and items are hidden", () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const chromeCss = readFileSync(new URL("../overlay/browser/components/cuqui/content/cuqui-chrome.css", import.meta.url), "utf8");
  for (const id of [
    "PanelUI-fxa-menu-get-firefox-mobile",
    "PanelUI-fxa-menu-relay-button",
    "PanelUI-fxa-menu-vpn-button",
    "feedbackPage",
    "appMenu_feedbackPage",
    "helpSwitchDevice",
    "appMenu_helpSwitchDevice",
    "appMenu-nova-switch-device-promo",
    "aboutSeparator",
    "appMenu_aboutSeparator",
    "aboutName",
    "appMenu_aboutName",
  ]) {
    assert.ok(chromeCss.includes("#" + id), `cuqui-chrome.css should hide #${id}`);
  }
  assert.match(chrome, /function hideUnwantedMenuItems\(win\)/);
  assert.match(chrome, /hideUnwantedMenuItems\(win\);/);
});

test("Window close button sits flush at the screen corner with crisp white hover contrast", () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const chromeCss = readFileSync(new URL("../overlay/browser/components/cuqui/content/cuqui-chrome.css", import.meta.url), "utf8");
  assert.match(chromeCss, /#navigator-toolbox\s*\{[^}]*padding-inline:\s*0;/);
  assert.doesNotMatch(chromeCss, /#navigator-toolbox\s*\{[^}]*padding-inline:\s*4px;/);
  assert.match(chromeCss, /#navigator-toolbox\[tabs-hidden\]\s*>\s*#nav-bar\s*\{[^}]*margin:\s*0 0 4px 0 !important;/);
  assert.match(chromeCss, /#navigator-toolbox \.titlebar-button\.titlebar-close:hover\s*\{[^}]*color:\s*#ffffff !important;/);
  assert.doesNotMatch(chromeCss, /\.titlebar-close\[cuqui-corner\]::after/);
  assert.match(chrome, /win\.addEventListener\("sizemodechange", update\)/);
});

test("Theme, Effect, and Widget studios avoid native chrome <select> popups and provide visual builders", async () => {
  const themeStudio = readFileSync(new URL("../../webui/src/components/ThemeDesigner.tsx", import.meta.url), "utf8");
  const effectStudio = readFileSync(new URL("../../webui/src/components/Effects.tsx", import.meta.url), "utf8");
  const widgetStudio = readFileSync(new URL("../../webui/src/home/WidgetStudio.tsx", import.meta.url), "utf8");
  const { validateShaderSource } = await import(new URL("../../webui/src/data/customizationFiles.ts", import.meta.url));
  const { parseWidget } = await import(new URL("../../webui/src/home/widgetKit.ts", import.meta.url));
  assert.doesNotMatch(themeStudio, /<select\b/);
  assert.match(themeStudio, /design-hex-input/);
  assert.match(themeStudio, /contrast-pill/);
  assert.match(effectStudio, /VISUAL_PRESETS/);
  assert.match(effectStudio, /buildVisualShader/);
  assert.match(effectStudio, /effect-uniform-bar/);
  const shaderBodies = [...effectStudio.matchAll(/return `(vec3 effect[\s\S]*?)`;/g)].map(m =>
    m[1].replace(/\$\{[^}]+\}/g, "1.0")
  );
  assert.equal(shaderBodies.length, 6);
  for (const body of shaderBodies) validateShaderSource(body);
  assert.match(widgetStudio, /BLOCK_CATALOG/);
  assert.match(widgetStudio, /WIDGET_TEMPLATES/);
  assert.match(widgetStudio, /kit-mode-tabs/);
  parseWidget(JSON.stringify({
    version: 1,
    title: "Daily Focus",
    accent: "#7ee0a8",
    blocks: [
      { type: "metric", text: "{{time}}" },
      { type: "text", text: "{{date}}" },
      { type: "divider" },
      { type: "counter", text: "Deep work blocks" },
    ],
  }));
});

test("Gecko Settings sidebar includes a Cuqui Settings callout in the subheading slot", () => {
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  assert.match(chrome, /function injectCuquiSettingsCallout\(doc\)/);
  assert.match(chrome, /callout\.id = "cuqui-settings-callout"/);
  assert.match(chrome, /callout\.setAttribute\("slot", "subheading"\)/);
  assert.match(chrome, /Did you mean Cuqui Settings\?/);
  assert.match(chrome, /Adjust all built-in Cuqui settings like themes, quick search, spaces & more from here\./);
  assert.match(chrome, /openOrFocusWebUIPage\(win, "theme"\)/);
  assert.match(chrome, /function injectCuquiHomeCustomizeCard\(doc\)/);
  assert.match(chrome, /setting-group\[groupid="home"\]/);
  assert.match(chrome, /pageUrl\("start"\) \+ "#customize"/);
});

test("Quick Search Liquid Glass supports toggling inverted edge reflections", () => {
  const search = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiSearch.sys.mjs", import.meta.url), "utf8");
  const glass = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiSearchGlass.sys.mjs", import.meta.url), "utf8");
  const settings = readFileSync(new URL("../../webui/src/components/QuickSearchSettings.tsx", import.meta.url), "utf8");
  const chrome = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
  const chromeCss = readFileSync(new URL("../overlay/browser/components/cuqui/content/cuqui-chrome.css", import.meta.url), "utf8");
  assert.match(search, /glassInvertedReflections/);
  assert.match(glass, /uniform float uInvertReflect/);
  assert.match(glass, /config\.glassInvertedReflections === false \? 0\.0 : 1\.0/);
  assert.match(settings, /Inverted edge reflections/);
  assert.match(glass, /Math\.max\(0,\s*\(config\.glassBlur \?\? 55\) \/ 55\)/);
  assert.match(chrome, /--cuqui-pure-blur/);
  assert.match(chromeCss, /blur\(var\(--cuqui-pure-blur,/);
});
