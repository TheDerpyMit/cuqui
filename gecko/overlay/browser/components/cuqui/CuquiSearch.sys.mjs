/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { matchBang } from "moz-src:///browser/components/cuqui/CuquiBangs.sys.mjs";
import { createSearchGlass } from "moz-src:///browser/components/cuqui/CuquiSearchGlass.sys.mjs";

const dialogs = new WeakMap();
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  FormHistory: "resource://gre/modules/FormHistory.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  SearchSuggestionController: "moz-src:///toolkit/components/search/SearchSuggestionController.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

const TOP_SITES = "chrome://activity-stream/content/data/content/tippytop/top_sites.json";
const SITE_SHORTCUTS = new Map([
  ["discord", "discord.com"],
  ["github", "github.com"],
  ["youtube", "youtube.com"],
  ["reddit", "reddit.com"],
  ["wikipedia", "wikipedia.org"],
  ["instagram", "instagram.com"],
  ["pinterest", "pinterest.com"],
  ["twitch", "twitch.tv"],
]);
let topSites;

const ALL_SOURCES = ["websites", "recent", "suggestions", "ai", "tabs", "actions"];
const AI_PROVIDERS = {
  chatgpt: { label: "ChatGPT", template: "https://chatgpt.com/?q={query}" },
  claude: { label: "Claude", template: "https://claude.ai/new?q={query}" },
  perplexity: { label: "Perplexity", template: "https://www.perplexity.ai/search?q={query}" },
  gemini: { label: "Gemini", template: "https://gemini.google.com/app?q={query}" },
  grok: { label: "Grok", template: "https://grok.com/?q={query}" },
  duckai: { label: "Duck.ai", template: "https://duckduckgo.com/?q={query}&ia=chat" },
};
const DEFAULT_QS_CONFIG = {
  liquidGlass: true,
  glassMaterial: "regular",
  glassBlur: 55,
  glassRefraction: 68,
  glassInvertedReflections: true,
  reactiveGlass: true,
  animation: "spotlight",
  loadingAnimations: true,
  width: "standard",
  position: "upper",
  density: "comfortable",
  backdropDim: 34,
  showFilterChips: true,
  showFooterHints: true,
  showCategoryBadges: true,
  sourceOrder: ["websites", "recent", "suggestions", "ai", "tabs", "actions"],
  enabledSources: {
    websites: true,
    ai: true,
    recent: true,
    suggestions: true,
    tabs: true,
    actions: true,
  },
  emptyFocus: "recent",
  maxResults: 10,
  aiProvider: "chatgpt",
  aiCustomUrl: "",
  aiTrigger: "always",
  syncRecentSearches: true,
  syncAutocompletes: true,
  inlineAutocomplete: true,
  enableBangs: true,
  liveWebResults: true,
  openIn: "tab",
};

const SEARCH_URL_PATTERNS = [
  { host: /(?:^|\.)google\.[a-z.]+$/i, path: /^\/search$/i, param: "q" },
  { host: /(?:^|\.)bing\.com$/i, path: /^\/search$/i, param: "q" },
  { host: /(?:^|\.)duckduckgo\.com$/i, path: /^\/?$/i, param: "q" },
  { host: /^search\.brave\.com$/i, path: /^\/search$/i, param: "q" },
  { host: /(?:^|\.)ecosia\.org$/i, path: /^\/search$/i, param: "q" },
  { host: /(?:^|\.)kagi\.com$/i, path: /^\/search$/i, param: "q" },
  { host: /(?:^|\.)startpage\.com$/i, path: /^\/(?:do\/)?search$/i, param: "q" },
  { host: /(?:^|\.)qwant\.com$/i, path: /^\/?$/i, param: "q" },
  { host: /(?:^|\.)perplexity\.ai$/i, path: /^\/search/i, param: "q" },
  { host: /^search\.yahoo\.com$/i, path: /^\/search/i, param: "p" },
];

const AI_QUESTION_RE =
  /^(?:how|what|why|who|when|where|which|explain|write|fix|compare|summarize|help|can|could|should|would|is|are|do|does|did|make|build|create|translate|define|convert|calculate|give|list|tell)\b|\?$/i;

function clampInt(value, min, max, fallback) {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, n));
}

function readQuickSearchConfig() {
  let obj = {};
  try {
    const raw = Services.prefs.getStringPref("cuqui.quickSearch", "{}");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") obj = parsed;
  } catch {
    obj = {};
  }
  const d = DEFAULT_QS_CONFIG;
  const order = [];
  if (Array.isArray(obj.sourceOrder)) {
    for (const item of obj.sourceOrder) {
      if (ALL_SOURCES.includes(item) && !order.includes(item)) order.push(item);
    }
  }
  for (const id of ALL_SOURCES) {
    if (!order.includes(id)) order.push(id);
  }
  const enabledSources = { ...d.enabledSources };
  if (obj.enabledSources && typeof obj.enabledSources === "object") {
    for (const id of ALL_SOURCES) {
      if (typeof obj.enabledSources[id] === "boolean") enabledSources[id] = obj.enabledSources[id];
    }
  }
  return {
    liquidGlass: typeof obj.liquidGlass === "boolean" ? obj.liquidGlass : d.liquidGlass,
    glassMaterial: ["clear", "regular", "frosted"].includes(obj.glassMaterial) ? obj.glassMaterial : d.glassMaterial,
    glassBlur: clampInt(obj.glassBlur, 0, 100, d.glassBlur),
    glassRefraction: clampInt(obj.glassRefraction, 0, 100, d.glassRefraction),
    glassInvertedReflections: typeof obj.glassInvertedReflections === "boolean" ? obj.glassInvertedReflections : d.glassInvertedReflections,
    reactiveGlass: typeof obj.reactiveGlass === "boolean" ? obj.reactiveGlass : d.reactiveGlass,
    animation: ["spotlight", "pop", "fade", "none"].includes(obj.animation) ? obj.animation : d.animation,
    loadingAnimations: typeof obj.loadingAnimations === "boolean" ? obj.loadingAnimations : d.loadingAnimations,
    width: ["compact", "standard", "wide"].includes(obj.width) ? obj.width : d.width,
    position: ["top", "upper", "center"].includes(obj.position) ? obj.position : d.position,
    density: ["compact", "comfortable", "spacious"].includes(obj.density) ? obj.density : d.density,
    backdropDim: clampInt(obj.backdropDim, 0, 70, d.backdropDim),
    showFilterChips: typeof obj.showFilterChips === "boolean" ? obj.showFilterChips : d.showFilterChips,
    showFooterHints: typeof obj.showFooterHints === "boolean" ? obj.showFooterHints : d.showFooterHints,
    showCategoryBadges: typeof obj.showCategoryBadges === "boolean" ? obj.showCategoryBadges : d.showCategoryBadges,
    sourceOrder: order,
    enabledSources,
    emptyFocus: ["recent", "tabs", "websites", "actions"].includes(obj.emptyFocus) ? obj.emptyFocus : d.emptyFocus,
    maxResults: clampInt(obj.maxResults, 5, 16, d.maxResults),
    aiProvider: [...Object.keys(AI_PROVIDERS), "custom"].includes(obj.aiProvider) ? obj.aiProvider : d.aiProvider,
    aiCustomUrl: typeof obj.aiCustomUrl === "string" ? obj.aiCustomUrl.trim().slice(0, 400) : "",
    aiTrigger: ["always", "questions", "priority"].includes(obj.aiTrigger) ? obj.aiTrigger : d.aiTrigger,
    syncRecentSearches: typeof obj.syncRecentSearches === "boolean" ? obj.syncRecentSearches : d.syncRecentSearches,
    syncAutocompletes: typeof obj.syncAutocompletes === "boolean" ? obj.syncAutocompletes : d.syncAutocompletes,
    inlineAutocomplete: typeof obj.inlineAutocomplete === "boolean" ? obj.inlineAutocomplete : d.inlineAutocomplete,
    enableBangs: typeof obj.enableBangs === "boolean" ? obj.enableBangs : d.enableBangs,
    liveWebResults: typeof obj.liveWebResults === "boolean" ? obj.liveWebResults : d.liveWebResults,
    openIn: ["tab", "current"].includes(obj.openIn) ? obj.openIn : d.openIn,
  };
}

function resolveAiDestination(query, config) {
  const encoded = encodeURIComponent(query);
  if (config.aiProvider === "custom" && config.aiCustomUrl) {
    const raw = config.aiCustomUrl.includes("{query}")
      ? config.aiCustomUrl.replaceAll("{query}", encoded)
      : config.aiCustomUrl + encoded;
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" && !url.username && !url.password) {
        return { label: url.hostname.replace(/^www\./, ""), url: url.href };
      }
    } catch {}
  }
  const provider = AI_PROVIDERS[config.aiProvider] || AI_PROVIDERS.chatgpt;
  return {
    label: provider.label,
    url: provider.template.replaceAll("{query}", encoded),
  };
}

function shouldShowAi(query, config, filter) {
  if (!query) return false;
  if (filter === "ai") return true;
  if (filter !== "all") return false;
  if (!config.enabledSources.ai) return false;
  if (config.aiTrigger === "always") return true;
  if (config.aiTrigger === "priority") {
    return config.sourceOrder.find(id => config.enabledSources[id]) === "ai";
  }
  const words = query.trim().split(/\s+/).filter(Boolean);
  return words.length >= 3 || AI_QUESTION_RE.test(query.trim());
}

function extractQueryFromSearchURL(rawUrl) {
  try {
    const url = new URL(rawUrl);
    for (const pattern of SEARCH_URL_PATTERNS) {
      if (pattern.host.test(url.hostname) && pattern.path.test(url.pathname)) {
        const term = (url.searchParams.get(pattern.param) || "").trim();
        if (term && term.length >= 2 && term.length <= 160) return term;
      }
    }
  } catch {}
  return null;
}

function websiteURL(input) {
  if (!input || /\s/.test(input)) return null;
  const explicit = /^https?:\/\//i.test(input);
  // A bare domain must look like a host before we treat it as navigation.
  if (!explicit && !/^(?:[^:/?#@.]+\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)(?=[:/?#]|$)/i.test(input)) {
    return null;
  }
  const url = URL.parse(explicit ? input : `https://${input}`);
  return url && !url.username && !url.password ? url : null;
}

async function popularSites(query) {
  if (query.length < 2 || !/^[a-z0-9.-]+$/.test(query)) return [];
  topSites ||= fetch(TOP_SITES, { credentials: "omit" })
    .then(response => response.json())
    .then(sites => sites.flatMap(site => site.domains.map(host => ({
      host, icon: site.favicon_url ? new URL(site.favicon_url, TOP_SITES).href : null,
    }))))
    .catch(() => []);
  const matches = (await topSites).filter(({ host }) => host.replace(/^www\./, "").startsWith(query));
  return matches.sort((a, b) => a.host.length - b.host.length || a.host.localeCompare(b.host)).slice(0, 4);
}

async function history(query) {
  const db = await lazy.PlacesUtils.promiseDBConnection();
  // Places maintains frequency and recency scores as the user visits sites.
  const rows = await db.executeCached(`
    SELECT url, title FROM moz_places
    WHERE hidden = 0 AND visit_count > 0 AND last_visit_date IS NOT NULL
      AND (url LIKE 'https://%' OR url LIKE 'http://%')
      AND (:q = '' OR instr(lower(url), :q) OR instr(lower(title), :q))
    ORDER BY CASE WHEN :q = '' THEN last_visit_date ELSE 0 END DESC,
      CASE WHEN instr(lower(url), '://' || :q) OR instr(lower(url), '://www.' || :q) THEN 1 ELSE 0 END DESC,
      frecency DESC, last_visit_date DESC LIMIT 8`, { q: query });
  return rows.map(row => {
    const url = row.getResultByName("url");
    const host = new URL(url).hostname;
    return { url, label: row.getResultByName("title") || host, host };
  });
}

async function syncedRecentSearches(query, limit = 8) {
  const q = (query || "").toLowerCase();
  const seen = new Map();

  // 1. Read Firefox's native searchbar-history from FormHistory
  try {
    const entries = await lazy.FormHistory.search(
      ["value", "timesUsed", "lastUsed"],
      { fieldname: "searchbar-history" }
    );
    for (const entry of entries || []) {
      const value = typeof entry.value === "string" ? entry.value.trim() : "";
      if (!value || value.length > 160) continue;
      if (q && !value.toLowerCase().includes(q)) continue;
      const key = value.toLowerCase();
      const score = (entry.lastUsed || 0) + (value.toLowerCase().startsWith(q) && q ? 1e14 : 0);
      const prev = seen.get(key);
      if (!prev || score > prev.score) {
        seen.set(key, { value, score, fromFormHistory: true });
      }
    }
  } catch {}

  // 2. Also harvest recent search queries from Places URLs (address bar searches)
  try {
    const db = await lazy.PlacesUtils.promiseDBConnection();
    const rows = await db.executeCached(`
      SELECT url, last_visit_date FROM moz_places
      WHERE hidden = 0 AND visit_count > 0 AND last_visit_date IS NOT NULL
        AND (url LIKE '%?q=%' OR url LIKE '%&q=%' OR url LIKE '%?p=%')
      ORDER BY last_visit_date DESC LIMIT 45`);
    for (const row of rows) {
      const term = extractQueryFromSearchURL(row.getResultByName("url"));
      if (!term) continue;
      if (q && !term.toLowerCase().includes(q)) continue;
      const key = term.toLowerCase();
      const last = row.getResultByName("last_visit_date") || 0;
      const score = last + (term.toLowerCase().startsWith(q) && q ? 1e14 : 0);
      const prev = seen.get(key);
      if (!prev || score > prev.score) {
        seen.set(key, { value: term, score, fromFormHistory: prev?.fromFormHistory || false });
      }
    }
  } catch {}

  return Array.from(seen.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

async function recordSearchHistory(query) {
  const term = (query || "").trim();
  if (!term || term.length < 2 || term.length > 160 || websiteURL(term)) return;
  try {
    await lazy.FormHistory.update({
      op: "bump",
      fieldname: "searchbar-history",
      value: term,
    });
  } catch {}
}

async function removeRecentSearchEntry(term) {
  if (!term) return;
  try {
    await lazy.FormHistory.update({
      op: "remove",
      fieldname: "searchbar-history",
      value: term,
    });
  } catch {}
}

export async function clearSyncedRecentSearches() {
  try {
    await lazy.FormHistory.update({
      op: "remove",
      fieldname: "searchbar-history",
    });
    return true;
  } catch {
    return false;
  }
}

function rankActions(actions, query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return actions.slice(0, 3);
  if (query.length < 2) return [];
  const words = terms.filter(word => !["cuqui", "settings", "setting", "open"].includes(word));
  const keys = words.length ? words : terms;
  return actions.map(action => {
    const title = action.label.toLowerCase();
    const tokens = (title + " " + action.keywords).split(/[^a-z0-9]+/);
    if (!keys.every(key => tokens.some(token => token.startsWith(key)))) return null;
    const score = (title === query ? 100 : 0) + (title.startsWith(keys.join(" ")) ? 30 : 0) +
      keys.reduce((n, key) => n + (title.split(/\s+/).some(t => t.startsWith(key)) ? 5 : 0) +
        (tokens.includes(key) ? 2 : 0), 0);
    return { action, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 4).map(hit => hit.action);
}

function resultURL(raw) {
  if (!raw || !/^(?:https?:\/\/|\/url\?)/i.test(raw)) return null;
  let url = URL.parse(raw, "https://www.google.com/");
  if (url?.hostname === "www.google.com" && url.pathname === "/url") {
    url = URL.parse(url.searchParams.get("q") || url.searchParams.get("url") || "");
  }
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password ||
      (url.hostname === "www.google.com" && ["/search", "/url", "/sorry", "/"].includes(url.pathname))) return null;
  return url;
}

function extractResults(doc) {
  const rows = [], seen = new Set();
  for (const heading of doc.querySelectorAll("a h3, a [role=heading], a .BNeawe.vvjwJb, h3 > a")) {
    const anchor = heading.closest("a");
    const url = resultURL(anchor?.getAttribute("href"));
    const label = heading.textContent.replace(/\s+/g, " ").trim().slice(0, 180);
    if (!url || !label || seen.has(url.href)) continue;
    seen.add(url.href);
    const src = anchor.querySelector("img")?.getAttribute("src") || "";
    // Only inline raster icons. Never load arbitrary third-party images into chrome.
    const icon = src.length < 32768 && /^data:image\/(?:png|webp|gif|jpeg|x-icon);base64,[a-z0-9+/=]+$/i.test(src) ? src : null;
    rows.push({ label, url: url.href, host: url.hostname.replace(/^www\./, ""), icon });
    if (rows.length === 5) break;
  }
  return rows;
}

async function webResults(win, query, signal) {
  const url = new URL("https://www.google.com/search");
  url.searchParams.set("q", query);
  url.searchParams.set("udm", "14");
  const response = await fetch(url.href, {
    signal, credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return [];
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "", bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2000000) break;
      html += decoder.decode(value, { stream: true });
    }
  } finally { await reader.cancel().catch(() => {}); }
  if (signal.aborted) return [];
  // Template contents stay inert. Only plain titles, validated links and icons leave the parser.
  const parsed = new win.DOMParser().parseFromString("<template>" + html.replace(/<\/?template\b[^>]*>/gi, "") + "</template>", "text/html");
  return extractResults(parsed.querySelector("template").content);
}

function computeGhostSuffix(typed, items) {
  if (!typed || typed.length < 2) return "";
  const lower = typed.toLowerCase();
  for (const item of items) {
    const candidates = [item.completion, item.ghost, item.host, item.label].filter(Boolean);
    for (const raw of candidates) {
      const candidate = String(raw).replace(/^www\./i, "");
      if (candidate.length > typed.length && candidate.toLowerCase().startsWith(lower)) {
        return candidate.slice(typed.length);
      }
    }
  }
  return "";
}

function createSearch(win, openSettings) {
  const doc = win.document;
  function element(tag, parent, text) {
    const node = doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  const dialog = element("dialog", doc.body);
  dialog.id = "cuqui-search";
  dialog.setAttribute("aria-label", "Cuqui quick search");

  const scrim = element("div", dialog);
  scrim.className = "cuqui-search-scrim";

  const glassCanvas = element("canvas", dialog);
  glassCanvas.className = "cuqui-search-glass";
  glassCanvas.setAttribute("aria-hidden", "true");

  const panel = element("div", dialog);
  panel.className = "cuqui-search-panel";

  const warmup = element("div", panel);
  warmup.className = "cuqui-search-warmup";
  warmup.hidden = true;
  element("span", warmup).className = "cuqui-warmup-spinner";
  const warmupCopy = element("div", warmup);
  warmupCopy.className = "cuqui-warmup-copy";
  element("strong", warmupCopy, "Preparing Liquid Glass");
  element("small", warmupCopy, "Loading optical shader for this session…");

  const inputWrap = element("div", panel);
  inputWrap.className = "cuqui-search-input-wrap";

  const leadIcon = element("div", inputWrap);
  leadIcon.className = "cuqui-search-lead";
  leadIcon.setAttribute("aria-hidden", "true");
  const spinner = element("span", leadIcon);
  spinner.className = "cuqui-search-spinner";

  const fieldShell = element("div", inputWrap);
  fieldShell.className = "cuqui-search-field-shell";

  const ghostWrap = element("div", fieldShell);
  ghostWrap.className = "cuqui-search-ghost";
  ghostWrap.setAttribute("aria-hidden", "true");
  const ghostPrefix = element("span", ghostWrap);
  ghostPrefix.className = "cuqui-search-ghost-prefix";
  const ghostSuffix = element("span", ghostWrap);
  ghostSuffix.className = "cuqui-search-ghost-suffix";

  const input = element("input", fieldShell);
  input.placeholder = "Search the web, Ask AI, tabs and Cuqui settings";
  input.autocomplete = "off";
  input.setAttribute("aria-label", input.placeholder);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "both");
  input.setAttribute("aria-expanded", "true");

  const statusTag = element("span", inputWrap);
  statusTag.className = "cuqui-search-status";
  statusTag.hidden = true;

  const progressTrack = element("div", panel);
  progressTrack.className = "cuqui-search-progress";
  progressTrack.setAttribute("aria-hidden", "true");
  element("span", progressTrack);

  const chipsBar = element("div", panel);
  chipsBar.className = "cuqui-search-chips";
  chipsBar.setAttribute("role", "tablist");
  chipsBar.setAttribute("aria-label", "Filter Quick Search results");

  const FILTER_CHIPS = [
    { id: "all", label: "All" },
    { id: "ai", label: "Ask AI" },
    { id: "websites", label: "Websites" },
    { id: "recent", label: "Recent" },
    { id: "tabs", label: "Tabs" },
  ];
  let activeFilter = "all";
  const chipButtons = new Map();
  for (const chip of FILTER_CHIPS) {
    const btn = element("button", chipsBar, chip.label);
    btn.type = "button";
    btn.className = "cuqui-search-chip";
    btn.dataset.filter = chip.id;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(chip.id === "all"));
    btn.onmousedown = e => e.preventDefault();
    btn.onclick = () => {
      setFilter(chip.id);
      input.focus();
    };
    chipButtons.set(chip.id, btn);
  }

  const list = element("div", panel);
  list.id = "cuqui-search-list";
  list.setAttribute("role", "listbox");
  input.setAttribute("aria-controls", list.id);

  const footer = element("footer", panel);
  const footerHints = element("span", footer, "↑ ↓ Navigate   Tab Complete   Enter Open   Esc Close");
  footerHints.className = "cuqui-search-hints";
  const settingsBtn = element("button", footer, "Customize");
  settingsBtn.type = "button";
  settingsBtn.className = "cuqui-search-settings-btn";
  settingsBtn.title = "Quick Search settings";
  settingsBtn.onmousedown = e => e.preventDefault();
  settingsBtn.onclick = () => close(() => openSettings("#quick-search"));

  let results = [], index = 0, revision = 0, timer, loadingTimer, closing = false, opening = false, navigated = false;
  let initialOpenRender = false;
  let request;
  let currentConfig = readQuickSearchConfig();
  let defaultEngine = null;
  let currentGhost = "";
  let loadingCount = 0;
  let openAnim = null;
  let closeAnim = null;
  let scrimAnim = null;
  let openedAt = 0;
  const suggestions = new lazy.SearchSuggestionController();

  const glass = createSearchGlass(win, glassCanvas, panel, () => {
    if (!dialog.open || !results.length) return null;
    return list.children[index] || null;
  });

  function setFilter(next) {
    activeFilter = next;
    for (const [id, btn] of chipButtons.entries()) {
      btn.setAttribute("aria-selected", String(id === activeFilter));
    }
    refresh();
  }

  function setLoading(active, label = "") {
    if (active) loadingCount++;
    else loadingCount = Math.max(0, loadingCount - 1);
    const busy = loadingCount > 0 && currentConfig.loadingAnimations;
    dialog.toggleAttribute("data-loading", busy);
    if (busy && label) {
      statusTag.textContent = label;
      statusTag.hidden = false;
    } else if (!busy) {
      statusTag.hidden = true;
    }
  }

  function clearLoading() {
    win.clearTimeout(loadingTimer);
    loadingCount = 0;
    dialog.removeAttribute("data-loading");
    statusTag.hidden = true;
  }

  function openTarget() {
    return currentConfig.openIn === "current" ? "current" : "tab";
  }

  function openURL(url, trusted = true) {
    const where = openTarget();
    if (trusted) {
      win.openTrustedLinkIn(url, where);
    } else {
      win.openWebLinkIn(url, where, {
        userContextId: win.gBrowser.selectedBrowser.userContextId ?? 0,
      });
    }
  }

  function websiteResult(label, url, hint, icon, extra = {}) {
    return {
      label,
      url,
      hint,
      icon,
      kind: "site",
      source: "websites",
      ...extra,
      run: () => openURL(url, true),
    };
  }

  async function ensureDefaultEngine() {
    if (defaultEngine) return defaultEngine;
    try {
      await lazy.SearchService.init();
      defaultEngine = (await lazy.SearchService.getDefault()) || lazy.SearchService.getEngineById("google");
    } catch {
      defaultEngine = null;
    }
    return defaultEngine;
  }

  function buildSearchURL(query, engine) {
    try {
      const submission = engine?.getSubmission?.(query);
      if (submission?.uri?.spec) return submission.uri.spec;
    } catch {}
    const url = new URL("https://www.google.com/search");
    url.searchParams.set("q", query);
    return url.href;
  }

  function searchResult(query, { suggestion = false, recent = false, engine = defaultEngine } = {}) {
    const engineName = engine?.name || "Google";
    const url = buildSearchURL(query, engine);
    const privateMode = PrivateBrowsingUtils.isWindowPrivate(win);
    return {
      label: suggestion || recent ? query : `Search ${engineName} for “${query}”`,
      url,
      hint: recent ? "Recent" : engineName,
      kind: recent ? "recent" : "search",
      source: recent ? "recent" : "suggestions",
      completion: query,
      recentTerm: recent ? query : null,
      run: () => {
        if (!privateMode && currentConfig.syncRecentSearches) {
          recordSearchHistory(query);
        }
        openURL(url, true);
      },
    };
  }

  function aiResult(query) {
    const dest = resolveAiDestination(query, currentConfig);
    return {
      label: `Ask ${dest.label}: “${query}”`,
      url: dest.url,
      hint: `AI · ${dest.label}`,
      kind: "ai",
      source: "ai",
      completion: query,
      run: () => {
        if (!PrivateBrowsingUtils.isWindowPrivate(win) && currentConfig.syncRecentSearches) {
          recordSearchHistory(query);
        }
        openURL(dest.url, true);
      },
    };
  }

  function bangResult(query) {
    if (!currentConfig.enableBangs || !query.startsWith("!")) return null;
    const hit = matchBang(query);
    if (!hit) return null;
    const url = hit.target || `https://${hit.host}/`;
    return {
      label: hit.target ? `${hit.name}: ${query.replace(/^!\S+\s*/, "") || hit.host}` : `!${hit.tag} · ${hit.name}`,
      url,
      hint: `Bang · !${hit.tag}`,
      kind: "bang",
      source: "websites",
      completion: hit.completion,
      run: () => openURL(url, false),
    };
  }

  async function engineSuggestions(query, ticket) {
    if (!currentConfig.syncAutocompletes) return [];
    if (query.length < 2 || query.length > 100 || websiteURL(query) ||
        /[/:@]/.test(query) || !Services.prefs.getBoolPref("browser.urlbar.suggest.searches", true) ||
        !Services.prefs.getBoolPref("browser.search.suggest.enabled", true)) return [];

    const engine = await ensureDefaultEngine();
    if (ticket !== revision || !dialog.open || !engine) return [];
    const privateMode = PrivateBrowsingUtils.isWindowPrivate(win);
    const response = await suggestions.fetch({
      searchString: query,
      inPrivateBrowsing: privateMode,
      engine,
      maxLocalResults: privateMode || !currentConfig.syncRecentSearches ? 0 : 4,
      maxRemoteResults: 5,
      userContextId: win.gBrowser.selectedBrowser.userContextId ?? 0,
    });
    const out = [];
    const seen = new Set([query.toLowerCase()]);
    for (const item of response?.local ?? []) {
      const val = typeof item?.value === "string" ? item.value.trim() : "";
      if (!val || seen.has(val.toLowerCase())) continue;
      seen.add(val.toLowerCase());
      out.push(searchResult(val, { recent: true, engine }));
    }
    for (const item of response?.remote ?? []) {
      const val = typeof item?.value === "string" ? item.value.trim() : "";
      if (!val || seen.has(val.toLowerCase())) continue;
      seen.add(val.toLowerCase());
      const url = websiteURL(val);
      out.push(url ? websiteResult(url.hostname, url.href, "Website") : searchResult(val, { suggestion: true, engine }));
    }
    return out;
  }

  const command = id => () => doc.getElementById(id)?.doCommand();
  const actions = [
    ["History", "recent websites", command("History:SearchHistory")],
    ["Clear recent history…", "delete browsing data cookies cache", command("Tools:Sanitize")],
    ["Cuqui settings", "preferences options", () => openSettings("")],
    ["Quick search", "spotlight liquid glass ai recent autocomplete priority", () => openSettings("#quick-search")],
    ["Themes", "appearance colors colours palette theme designer customization wallpaper", () => openSettings("#appearance")],
    ["Mouse cursors", "pointer cursor packs mouse import custom", () => openSettings("#cursors")],
    ["Import browser data", "migrate migration bookmarks history passwords chrome firefox edge safari", () => {
      const { MigrationUtils } = ChromeUtils.importESModule("moz-src:///browser/components/migration/MigrationUtils.sys.mjs");
      return MigrationUtils.showMigrationWizard(win, { entrypoint: MigrationUtils.MIGRATION_ENTRYPOINTS.PREFERENCES });
    }],
    ["Passwords", "saved logins credentials password manager autofill", () => win.openTrustedLinkIn("about:logins", "tab")],
    ["Layout & window", "sidebar vertical tabs frameless glass transparency scrolling smooth corner radius", () => openSettings("#layout")],
    ["New tab", "home homepage background widgets shader wallpaper", () => openSettings("#new-tab")],
    ["Spaces", "workspace workspaces tab groups", () => openSettings("#spaces")],
    ["Sounds", "keyboard typing browser audio volume effects", () => openSettings("#sounds")],
    ["Performance", "ram cpu memory profiler sleep inactive tabs lightweight", () => openSettings("#performance")],
    ["Tweaks", "spotify ad block adblock unlockify snapchat web chrome compatibility behind the overlay popup inertia smooth scroll", () => openSettings("#tweaks")],
    ["Updates", "version update build gecko", () => openSettings("#updates")],
    ["What’s new", "release notes changelog updates changes fixes added removed", () => win.openTrustedLinkIn("chrome://cuqui/content/webui/index.html?page=whats-new", "tab")],
    ["General & privacy", "setup onboarding preferences attribution licenses", () => openSettings("#browser")],
    ["Privacy and security", "settings permissions passwords cookies", () => win.openPreferences("panePrivacy")],
    ["Search settings", "default engine", () => win.openPreferences("paneSearch")],
    ["General settings", "default browser startup", () => win.openPreferences("paneGeneral")],
    ["Downloads", "files", command("Tools:Downloads")],
    ["Extensions and themes", "addons", command("Tools:Addons")],
    ["New window", "", command("cmd_newNavigator")],
    ["New private window", "incognito", command("Tools:PrivateBrowsing")],
    ["Reopen closed tab", "undo restore", command("History:UndoCloseTab")],
    ["Reopen closed window", "undo restore", command("History:UndoCloseWindow")],
  ].map(([label, keywords, run]) => ({ label, keywords, run, hint: "Action", kind: "action", source: "actions" }));

  function select(next, scroll = false) {
    if (!results.length) return;
    index = (next + results.length) % results.length;
    for (const row of list.children) {
      if (row.getAttribute("role") === "option") {
        row.setAttribute("aria-selected", String(row === list.children[index]));
      }
    }
    const active = list.children[index];
    if (active && active.getAttribute("role") === "option") {
      input.setAttribute("aria-activedescendant", active.id);
      if (scroll) active.scrollIntoView({ block: "nearest" });
    }
  }

  function updateGhost(items) {
    if (!currentConfig.inlineAutocomplete || !input.value || input.selectionStart !== input.value.length) {
      currentGhost = "";
      ghostPrefix.textContent = "";
      ghostSuffix.textContent = "";
      return;
    }
    const suffix = computeGhostSuffix(input.value, items);
    currentGhost = suffix;
    ghostPrefix.textContent = suffix ? input.value : "";
    ghostSuffix.textContent = suffix;
  }

  function render(items, { showSkeleton = false } = {}) {
    const animateEntrance = initialOpenRender && items.length > 0;
    if (items.length > 0) initialOpenRender = false;
    const previous = navigated ? results[index] : null;
    results = items;
    list.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    for (const [i, item] of items.entries()) {
      const row = element("div", list);
      row.id = "cuqui-result-" + i;
      row.setAttribute("role", "option");
      row.dataset.kind = item.kind || "site";
      if (animateEntrance) {
        row.className = "cuqui-row-enter";
        row.style.setProperty("--row-i", String(Math.min(i, 10)));
      }

      const iconSlot = element("div", row);
      iconSlot.className = "cuqui-result-icon";
      iconSlot.setAttribute("aria-hidden", "true");
      iconSlot.dataset.kind = item.kind || (item.completion ? "search" : item.hint === "Action" ? "action" : "site");
      const favicon = item.icon || (item.kind === "site" && item.url && websiteURL(item.url) &&
        !PrivateBrowsingUtils.isWindowPrivate(win) ? `page-icon:${item.url}` : null);
      if (favicon) {
        const icon = element("img", iconSlot);
        icon.alt = "";
        icon.onload = () => iconSlot.dataset.loaded = "true";
        icon.onerror = () => icon.remove();
        icon.src = favicon;
      }

      const labelEl = element("span", row, item.label);
      labelEl.className = "cuqui-result-label";

      if (item.recentTerm && !PrivateBrowsingUtils.isWindowPrivate(win)) {
        const del = element("button", row, "×");
        del.type = "button";
        del.className = "cuqui-result-remove";
        del.title = "Remove recent search (Shift+Delete)";
        del.setAttribute("aria-label", `Remove ${item.recentTerm} from recent searches`);
        del.onmousedown = e => e.preventDefault();
        del.onclick = async e => {
          e.stopPropagation();
          await removeRecentSearchEntry(item.recentTerm);
          refresh();
        };
      }

      if (currentConfig.showCategoryBadges && item.hint) {
        element("small", row, item.hint);
      }

      row.onmousedown = e => e.preventDefault();
      row.onpointerenter = () => {
        if (index !== i) select(i);
      };
      row.onclick = () => close(item.run);
    }

    if (showSkeleton && currentConfig.loadingAnimations) {
      for (let s = 0; s < 2; s++) {
        const skel = element("div", list);
        skel.className = "cuqui-search-skeleton";
        skel.setAttribute("aria-hidden", "true");
        element("span", skel).className = "skel-dot";
        element("span", skel).className = "skel-line";
        element("span", skel).className = "skel-tag";
      }
    }

    if (items.length) {
      const next = items.indexOf(previous);
      select(Math.max(0, next >= 0 || !previous?.url ? next : items.findIndex(item => item.url === previous.url)), false);
    } else if (!showSkeleton) {
      element("p", list, activeFilter === "recent"
        ? "No recent searches yet — searches you make sync here automatically."
        : "No matching tabs, history, recent searches or actions");
    }
    updateGhost(items);
  }

  function mergeBuckets(buckets, query, filter) {
    const order = filter !== "all"
      ? [filter]
      : query
        ? currentConfig.sourceOrder.filter(id => currentConfig.enabledSources[id])
        : [
            currentConfig.emptyFocus,
            ...currentConfig.sourceOrder.filter(id => id !== currentConfig.emptyFocus),
          ].filter(id => currentConfig.enabledSources[id]);

    const merged = [];
    const seenKeys = new Set();
    const pushUnique = item => {
      if (!item) return;
      const key = item.kind === "ai"
        ? `ai:${item.url}`
        : item.kind === "recent"
          ? `recent:${(item.recentTerm || item.label).toLowerCase()}`
          : item.url
            ? `url:${item.url}`
            : `lbl:${item.kind}:${item.label}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      merged.push(item);
    };

    // Always put an explicit !bang right at #1 when active
    if (buckets.bang?.length) {
      for (const item of buckets.bang) pushUnique(item);
    }

    for (const sourceId of order) {
      const items = buckets[sourceId] || [];
      for (const item of items) pushUnique(item);
    }

    return merged.slice(0, currentConfig.maxResults);
  }

  function applyConfigAttributes() {
    currentConfig = readQuickSearchConfig();
    const lightweight = doc.documentElement.hasAttribute("cuqui-lightweight");
    const reducedTransparency = win.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    const useGlass = currentConfig.liquidGlass && !lightweight && !reducedTransparency;

    dialog.toggleAttribute("data-liquid-glass", useGlass);
    dialog.dataset.glassMaterial = currentConfig.glassMaterial;
    dialog.dataset.animation = currentConfig.animation;
    dialog.dataset.width = currentConfig.width;
    dialog.dataset.position = currentConfig.position;
    dialog.dataset.density = currentConfig.density;
    dialog.style.setProperty("--qs-backdrop-dim", `${currentConfig.backdropDim}%`);
    dialog.style.setProperty("--qs-blur-px", `${Math.round(8 + currentConfig.glassBlur * 0.34)}px`);

    chipsBar.hidden = !currentConfig.showFilterChips;
    footerHints.hidden = !currentConfig.showFooterHints;
    footer.hidden = !currentConfig.showFooterHints && !currentConfig.showFilterChips;

    const firstSource = currentConfig.sourceOrder.find(id => currentConfig.enabledSources[id]) || "websites";
    if (firstSource === "ai") {
      const aiLabel = resolveAiDestination("", currentConfig).label;
      input.placeholder = `Ask ${aiLabel}, search websites, tabs or settings`;
    } else if (firstSource === "recent") {
      input.placeholder = "Search recent searches, the web, Ask AI or tabs";
    } else {
      input.placeholder = "Search the web, Ask AI, tabs and Cuqui settings";
    }

    glass.setConfig(currentConfig);
    return useGlass;
  }

  function refresh() {
    navigated = false;
    const ticket = ++revision;
    win.clearTimeout(timer);
    win.clearTimeout(loadingTimer);
    request?.abort();
    suggestions.stop();

    const query = input.value.trim();
    const q = query.toLowerCase();
    const privateMode = PrivateBrowsingUtils.isWindowPrivate(win);
    const direct = websiteURL(SITE_SHORTCUTS.get(q) ?? query);
    const bang = bangResult(query);

    const matches = rankActions(actions, q);
    const tabs = [];
    for (const other of Services.wm.getEnumerator("navigator:browser")) {
      if (other.closed || !other.gBrowser || PrivateBrowsingUtils.isWindowPrivate(other) !== privateMode) continue;
      for (const tab of other.gBrowser.visibleTabs) {
        if (tab.closing || tab === win.gBrowser.selectedTab) continue;
        const url = tab.linkedBrowser.currentURI?.spec || "";
        if (q && !(tab.label + " " + url).toLowerCase().includes(q)) continue;
        tabs.push({
          label: tab.label,
          url,
          hint: other === win ? "Tab" : "Other window",
          kind: "tab",
          source: "tabs",
          run: () => {
            if (!other.closed && tab.isConnected) {
              other.gBrowser.selectedTab = tab;
              other.focus();
            }
          },
        });
      }
    }

    const aiList = shouldShowAi(query, currentConfig, activeFilter) ? [aiResult(query)] : [];
    const primaryWebsites = direct
      ? [websiteResult(direct.hostname, direct.href, direct.hostname, null, { host: direct.hostname })]
      : [];
    const primarySearch = query ? [searchResult(query)] : [];

    const initialBuckets = {
      bang: bang ? [bang] : [],
      websites: primaryWebsites,
      ai: aiList,
      recent: [],
      suggestions: primarySearch,
      tabs: tabs.slice(0, q ? 4 : 5),
      actions: q ? matches : matches.slice(0, 3),
    };

    const canGoOnline = !privateMode && !direct && !bang &&
      !/\b(passwords?|logins?|credentials?|cuqui)\b/.test(q) &&
      q.length >= 2 && q.length <= 100 && !/[/:@]/.test(q) &&
      Services.prefs.getBoolPref("browser.urlbar.suggest.searches", true) &&
      Services.prefs.getBoolPref("browser.search.suggest.enabled", true);

    const willFetchRemote = canGoOnline && (
      (currentConfig.liveWebResults && (activeFilter === "all" || activeFilter === "websites") && currentConfig.enabledSources.websites) ||
      (currentConfig.syncAutocompletes && (activeFilter === "all" || activeFilter === "websites") && currentConfig.enabledSources.suggestions)
    );

    const immediate = mergeBuckets(initialBuckets, query, activeFilter);
    render(immediate, {
      showSkeleton: Boolean(q && willFetchRemote && immediate.length <= 2),
    });

    if (!q || !willFetchRemote) {
      clearLoading();
    } else if (currentConfig.loadingAnimations) {
      // Keep loading indicator steady without blinking off/on between keystrokes
      if (loadingCount === 0) {
        loadingTimer = win.setTimeout(() => {
          if (ticket === revision && dialog.open) setLoading(true, "Searching…");
        }, 120);
      }
    }

    timer = win.setTimeout(async () => {
      await ensureDefaultEngine();
      if (ticket !== revision || !dialog.open) return;

      const controller = new AbortController();
      request = controller;
      const timeout = win.setTimeout(() => controller.abort(), 4500);

      const fetchWeb = canGoOnline && currentConfig.liveWebResults &&
        (activeFilter === "all" || activeFilter === "websites") && currentConfig.enabledSources.websites
        ? webResults(win, query, controller.signal).catch(() => []).finally(() => win.clearTimeout(timeout))
        : (win.clearTimeout(timeout), Promise.resolve([]));

      const fetchSuggest = canGoOnline && currentConfig.syncAutocompletes &&
        (activeFilter === "all" || activeFilter === "websites") && currentConfig.enabledSources.suggestions
        ? engineSuggestions(query, ticket).catch(() => [])
        : Promise.resolve([]);

      const [visitedRes, popularRes, recentRes] = await Promise.allSettled([
        privateMode ? [] : history(q),
        popularSites(q),
        !privateMode && currentConfig.syncRecentSearches ? syncedRecentSearches(q, q ? 5 : 6) : [],
      ]);
      if (ticket !== revision || !dialog.open) return;

      const visitedSites = visitedRes.status === "fulfilled" ? visitedRes.value : [];
      const popSites = popularRes.status === "fulfilled" ? popularRes.value : [];
      const recentEntries = recentRes.status === "fulfilled" ? recentRes.value : [];

      const exactHost = host => host.replace(/^www\./, "").split(".")[0] === q;
      const destination = popSites.find(site => exactHost(site.host)) ?? visitedSites.find(site => exactHost(site.host));
      const websiteItems = primaryWebsites.slice();
      if (!direct && destination) {
        websiteItems.unshift(websiteResult(destination.host, `https://${destination.host}/`, "Open website", destination.icon, { host: destination.host }));
      }
      for (const site of visitedSites) {
        websiteItems.push(websiteResult(site.label, site.url, site.host, null, { host: site.host }));
      }
      for (const { host, icon } of popSites) {
        websiteItems.push(websiteResult(host, `https://${host}/`, "Website", icon, { host }));
      }

      const recentItems = recentEntries.map(entry => searchResult(entry.value, { recent: true }));
      const midBuckets = {
        ...initialBuckets,
        websites: websiteItems.slice(0, q ? 6 : 6),
        recent: recentItems,
        suggestions: query ? [searchResult(query)] : [],
      };
      const midMerged = mergeBuckets(midBuckets, query, activeFilter);
      render(midMerged, {
        showSkeleton: Boolean(q && willFetchRemote && midMerged.length <= 2),
      });

      const [webHits, suggestHits] = await Promise.all([fetchWeb, fetchSuggest]);
      if (ticket !== revision || !dialog.open) return;
      clearLoading();

      const webItems = webHits.map(hit => ({
        ...websiteResult(hit.label, hit.url, hit.host, hit.icon, { host: hit.host }),
        run: () => openURL(hit.url, false),
      }));

      const extraRecent = suggestHits.filter(item => item.kind === "recent");
      const extraSuggestions = suggestHits.filter(item => item.kind !== "recent");

      const finalBuckets = {
        ...midBuckets,
        websites: [...primaryWebsites, ...(!direct && destination ? [websiteItems[0]] : []), ...webItems, ...websiteItems.slice(primaryWebsites.length)],
        recent: [...recentItems, ...extraRecent],
        suggestions: [...(query ? [searchResult(query)] : []), ...extraSuggestions],
      };
      render(mergeBuckets(finalBuckets, query, activeFilter), { showSkeleton: false });
    }, q ? 200 : 0);
  }

  function close(run) {
    if (closing || !dialog.open) return;
    closing = true;
    ++revision;
    win.clearTimeout(timer);
    request?.abort();
    suggestions.stop();
    clearLoading();
    openAnim?.cancel();
    openAnim = null;

    const finish = () => {
      closing = false;
      glass.stop();
      dialog.close();
      closeAnim?.cancel();
      closeAnim = null;
      scrimAnim?.cancel();
      scrimAnim = null;
      warmup.hidden = true;
      dialog.removeAttribute("data-warming");
      dialog.removeAttribute("data-glass-fallback");
      dialog.removeAttribute("data-closing");
      dialog.style.visibility = "";
      input.value = "";
      currentGhost = "";
      ghostPrefix.textContent = "";
      ghostSuffix.textContent = "";
      activeFilter = "all";
      for (const [id, btn] of chipButtons.entries()) {
        btn.setAttribute("aria-selected", String(id === "all"));
      }
      results = [];
      list.replaceChildren();
      run?.();
    };

    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches || currentConfig.animation === "none";
    if (reduced) {
      finish();
    } else {
      dialog.setAttribute("data-closing", "true");
      closeAnim = panel.animate(
        [
          { opacity: 1, transform: "translateY(0) scale(1)" },
          { opacity: 0, transform: "translateY(-10px) scale(0.96)" },
        ],
        { duration: 130, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }
      );
      scrimAnim = scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: "ease-in", fill: "forwards" });
      closeAnim.finished.then(finish, finish);
    }
  }

  dialog.oncancel = e => { e.preventDefault(); close(); };
  scrim.onmousedown = e => {
    if (e.button === 0 && win.performance.now() - openedAt > 140) close();
  };
  dialog.onmousedown = e => {
    if (e.target === dialog && e.button === 0 && win.performance.now() - openedAt > 140) close();
  };

  panel.addEventListener("pointermove", e => {
    const row = e.target?.closest?.('[role="option"]');
    glass.setPointer(e.clientX, e.clientY, Boolean(row));
  }, { passive: true });
  panel.addEventListener("pointerleave", () => {
    glass.setPointer(0, 0, false);
  }, { passive: true });

  input.oninput = refresh;
  input.onkeydown = async e => {
    if (e.isComposing || closing) return;

    // Alt+1..5 switches filter chips quickly
    if (e.altKey && !e.ctrlKey && !e.metaKey && ["1", "2", "3", "4", "5"].includes(e.key)) {
      const chip = FILTER_CHIPS[Number(e.key) - 1];
      if (chip) {
        setFilter(chip.id);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      navigated = true;
      select(index + (e.key === "ArrowDown" ? 1 : -1), true);
    } else if (e.key === "Enter" && results[index]) {
      close(results[index].run);
    } else if (e.key === "ArrowRight" && currentGhost && input.selectionStart === input.value.length && input.selectionEnd === input.value.length) {
      input.value = input.value + currentGhost;
      refresh();
    } else if (e.key === "Tab") {
      if (currentGhost && !navigated) {
        input.value = input.value + currentGhost;
        refresh();
      } else if (results[index]) {
        const item = results[index];
        input.value = item.completion ?? (item.url && /^https?:\/\//.test(item.url) ? item.url : item.label);
        refresh();
      }
    } else if (e.key === "Delete" && e.shiftKey && results[index]?.recentTerm && !PrivateBrowsingUtils.isWindowPrivate(win)) {
      await removeRecentSearchEntry(results[index].recentTerm);
      refresh();
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const toggle = async () => {
    if (opening) {
      if (dialog.hasAttribute("data-warming")) {
        dialog.removeAttribute("data-warming");
        warmup.hidden = true;
        if (dialog.open) dialog.close();
      }
      return;
    }
    if (dialog.open) return close();
    opening = true;
    try {
      closeAnim?.cancel();
      closeAnim = null;
      scrimAnim?.cancel();
      scrimAnim = null;
      warmup.hidden = true;
      dialog.removeAttribute("data-warming");
      dialog.style.visibility = "";

      const useGlass = applyConfigAttributes();
      let glassReady = false;

      if (useGlass && glass.getStatus() !== "ready") {
        // First time in this window: show a lightweight loading card immediately,
        // let it paint & spin, compile the WebGL2 shader, then capture a clean backdrop.
        dialog.setAttribute("data-warming", "true");
        dialog.setAttribute("data-glass-fallback", "true");
        warmup.hidden = false;
        openedAt = win.performance.now();
        dialog.showModal();

        const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches || currentConfig.animation === "none";
        if (!reduced) {
          panel.animate(
            [
              { opacity: 0, transform: "translateY(-10px) scale(0.95)" },
              { opacity: 1, transform: "translateY(0) scale(1)" },
            ],
            { duration: 150, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
          );
          scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
        }

        // Wait two frames so the loading card is painted on screen before shader compile
        await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
        if (win.closed || !dialog.open || !dialog.hasAttribute("data-warming")) return;

        await glass.preload();
        if (win.closed || !dialog.open || !dialog.hasAttribute("data-warming")) return;

        // Briefly hide the dialog for 1 frame so drawSnapshot captures a spotless webpage
        dialog.style.visibility = "hidden";
        await new Promise(resolve => win.requestAnimationFrame(resolve));
        if (win.closed || !dialog.open) return;

        glassReady = await Promise.race([
          glass.prepare(),
          new Promise(resolve => win.setTimeout(() => resolve(false), 120)),
        ]);
        if (win.closed || !dialog.open) return;

        warmup.hidden = true;
        dialog.removeAttribute("data-warming");
        dialog.toggleAttribute("data-glass-fallback", !glassReady);
        dialog.style.visibility = "";
        openedAt = win.performance.now();
      } else {
        if (useGlass) {
          // Shader is already warm: capture clean backdrop right before opening
          glassReady = await Promise.race([
            glass.prepare(),
            new Promise(resolve => win.setTimeout(() => resolve(false), 80)),
          ]);
        }
        if (win.closed) return;
        dialog.toggleAttribute("data-glass-fallback", useGlass && !glassReady);
        openedAt = win.performance.now();
        dialog.showModal();
      }

      if (useGlass && glassReady) {
        if (!glass.start()) dialog.setAttribute("data-glass-fallback", "true");
      }

      // Spotlight entrance animation
      const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches || currentConfig.animation === "none";
      if (!reduced) {
        const keyframes = currentConfig.animation === "pop"
          ? [
              { opacity: 0, transform: "scale(0.88)" },
              { opacity: 1, transform: "scale(1)" },
            ]
          : currentConfig.animation === "fade"
            ? [
                { opacity: 0, transform: "translateY(-4px)" },
                { opacity: 1, transform: "translateY(0)" },
              ]
            : [
                // Spotlight spring entrance
                { opacity: 0, transform: "translateY(-22px) scale(0.935)" },
                { opacity: 1, transform: "translateY(2px) scale(1.006)", offset: 0.72 },
                { opacity: 1, transform: "translateY(0) scale(1)" },
              ];
        const duration = currentConfig.animation === "fade" ? 160 : 260;
        const easing = currentConfig.animation === "spotlight"
          ? "cubic-bezier(0.16, 1, 0.3, 1)"
          : "cubic-bezier(0.22, 1, 0.36, 1)";
        openAnim = panel.animate(keyframes, { duration, easing });
        scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 190, easing: "ease-out" });
      }

      input.focus();
      initialOpenRender = true;
      refresh();
    } finally {
      opening = false;
      dialog.style.visibility = "";
    }
  };

  return {
    toggle,
    preload() {
      const cfg = readQuickSearchConfig();
      const lightweight = doc.documentElement.hasAttribute("cuqui-lightweight");
      const reducedTransparency = win.matchMedia("(prefers-reduced-transparency: reduce)").matches;
      if (!cfg.liquidGlass || lightweight || reducedTransparency) {
        return Promise.resolve("disabled");
      }
      glass.setConfig(cfg);
      return glass.preload();
    },
    getStatus() {
      const cfg = readQuickSearchConfig();
      const lightweight = doc.documentElement.hasAttribute("cuqui-lightweight");
      const reducedTransparency = win.matchMedia("(prefers-reduced-transparency: reduce)").matches;
      if (!cfg.liquidGlass || lightweight || reducedTransparency) return "disabled";
      return glass.getStatus();
    },
  };
}

function getSearchInstance(win, openSettings) {
  if (!dialogs.has(win)) dialogs.set(win, createSearch(win, openSettings));
  return dialogs.get(win);
}

export function toggleQuickSearch(win, openSettings) {
  return getSearchInstance(win, openSettings).toggle();
}

export function preloadQuickSearchGlass(win, openSettings) {
  if (!win || win.closed) return Promise.resolve("disabled");
  return getSearchInstance(win, openSettings).preload();
}

export function getQuickSearchGlassStatus(win) {
  if (!win || win.closed || !dialogs.has(win)) return "idle";
  return dialogs.get(win).getStatus();
}
