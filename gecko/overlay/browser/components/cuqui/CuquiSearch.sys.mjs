import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const dialogs = new WeakMap();
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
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
  const input = element("input", dialog);
  input.placeholder = "Search the web, tabs and Cuqui settings";
  input.autocomplete = "off";
  input.setAttribute("aria-label", input.placeholder);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "true");
  const list = element("div", dialog);
  list.id = "cuqui-search-list";
  list.setAttribute("role", "listbox");
  input.setAttribute("aria-controls", list.id);
  element("footer", dialog, "↑ ↓  Navigate     Tab  Complete     Enter  Open     Esc  Close");
  let results = [], index = 0, revision = 0, timer, closing = false, navigated = false;
  let request;
  const suggestions = new lazy.SearchSuggestionController();

  function websiteResult(label, url, hint, icon) {
    return { label, url, hint, icon, run: () => win.openTrustedLinkIn(url, "tab") };
  }

  function googleResult(query, suggestion = false) {
    const url = new URL("https://www.google.com/search");
    url.searchParams.set("q", query);
    return {
      ...websiteResult(suggestion ? query : `Search Google for “${query}”`, url.href, "Google"),
      completion: query,
    };
  }

  async function googleSuggestions(query, ticket) {
    if (query.length < 2 || query.length > 100 || websiteURL(query) ||
        /[/:@]/.test(query) || !Services.prefs.getBoolPref("browser.urlbar.suggest.searches", true) ||
        !Services.prefs.getBoolPref("browser.search.suggest.enabled", true)) return [];

    await lazy.SearchService.init();
    if (ticket !== revision || !dialog.open) return [];
    const engine = lazy.SearchService.getEngineById("google");
    if (!engine) return [];
    const response = await suggestions.fetch({
      searchString: query,
      inPrivateBrowsing: false,
      engine,
      maxLocalResults: 0,
      maxRemoteResults: 3,
      userContextId: win.gBrowser.selectedBrowser.userContextId ?? 0,
    });
    return (response?.remote ?? [])
      .map(item => item.value)
      .filter(value => typeof value === "string" && value.toLowerCase() !== query.toLowerCase())
      .map(value => {
        const url = websiteURL(value);
        return url ? websiteResult(url.hostname, url.href, "Website") : googleResult(value, true);
      });
  }
  const command = id => () => doc.getElementById(id)?.doCommand();
  const actions = [
    ["History", "recent websites", command("History:SearchHistory")],
    ["Clear recent history…", "delete browsing data cookies cache", command("Tools:Sanitize")],
    ["Cuqui settings", "preferences options", () => openSettings("")],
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
    ["Tweaks", "spotify ad block adblock unlockify snapchat web chrome compatibility", () => openSettings("#tweaks")],
    ["Updates", "version update build gecko", () => openSettings("#updates")],
    ["General & privacy", "setup onboarding preferences", () => openSettings("#browser")],
    ["Privacy and security", "settings permissions passwords cookies", () => win.openPreferences("panePrivacy")],
    ["Search settings", "default engine", () => win.openPreferences("paneSearch")],
    ["General settings", "default browser startup", () => win.openPreferences("paneGeneral")],
    ["Downloads", "files", command("Tools:Downloads")],
    ["Extensions and themes", "addons", command("Tools:Addons")],
    ["New window", "", command("cmd_newNavigator")],
    ["New private window", "incognito", command("Tools:PrivateBrowsing")],
    ["Reopen closed tab", "undo restore", command("History:UndoCloseTab")],
    ["Reopen closed window", "undo restore", command("History:UndoCloseWindow")],
  ].map(([label, keywords, run]) => ({ label, keywords, run, hint: "Action" }));

  function select(next) {
    if (!results.length) return;
    index = (next + results.length) % results.length;
    for (const row of list.children) row.setAttribute("aria-selected", String(row === list.children[index]));
    const active = list.children[index];
    input.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  }
  function render(items) {
    const previous = navigated ? results[index] : null;
    results = items;
    list.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    for (const [i, item] of items.entries()) {
      const row = element("div", list);
      row.id = "cuqui-result-" + i;
      row.setAttribute("role", "option");
      const iconSlot = element("div", row);
      iconSlot.className = "cuqui-result-icon";
      iconSlot.setAttribute("aria-hidden", "true");
      iconSlot.dataset.kind = item.completion ? "search" : item.hint === "Action" ? "action" : "site";
      const favicon = item.icon || (!item.completion && item.url && websiteURL(item.url) &&
        !PrivateBrowsingUtils.isWindowPrivate(win) ? `page-icon:${item.url}` : null);
      if (favicon) {
        const icon = element("img", iconSlot);
        icon.alt = "";
        icon.onload = () => iconSlot.dataset.loaded = "true";
        icon.onerror = () => icon.remove();
        icon.src = favicon;
      }
      element("span", row, item.label);
      element("small", row, item.hint);
      row.onmousedown = e => e.preventDefault();
      row.onclick = () => close(item.run);
    }
    if (items.length) {
      const next = items.indexOf(previous);
      select(Math.max(0, next >= 0 || !previous?.url ? next : items.findIndex(item => item.url === previous.url)));
    }
    else element("p", list, "No matching tabs, history or actions");
  }
  function refresh() {
    navigated = false;
    const ticket = ++revision;
    win.clearTimeout(timer);
    request?.abort();
    suggestions.stop();
    const query = input.value.trim();
    const q = query.toLowerCase();
    const direct = websiteURL(SITE_SHORTCUTS.get(q) ?? query);
    const primary = query ? [
      ...(direct ? [websiteResult(direct.hostname, direct.href, direct.hostname)] : []),
      googleResult(query),
    ] : [];
    const privateMode = PrivateBrowsingUtils.isWindowPrivate(win);
    const matches = rankActions(actions, q);
    const tabs = [];
    for (const other of Services.wm.getEnumerator("navigator:browser")) {
      if (other.closed || !other.gBrowser || PrivateBrowsingUtils.isWindowPrivate(other) !== privateMode) continue;
      for (const tab of other.gBrowser.visibleTabs) {
        if (tab.closing || tab === win.gBrowser.selectedTab) continue;
        const url = tab.linkedBrowser.currentURI?.spec || "";
        if (!(tab.label + " " + url).toLowerCase().includes(q)) continue;
        tabs.push({ label: tab.label, url, hint: other === win ? "Tab" : "Other window",
          run: () => {
            if (!other.closed && tab.isConnected) {
              other.gBrowser.selectedTab = tab;
              other.focus();
            }
          } });
      }
    }
    const commands = q ? matches : [];
    const local = q ? tabs.slice(0, 3) : [...tabs.slice(0, 2), ...matches];
    render([...commands, ...primary, ...local]);
    timer = win.setTimeout(async () => {
      const online = !privateMode && !direct && !/\b(passwords?|logins?|credentials?|cuqui)\b/.test(q) && q.length >= 2 && q.length <= 100 &&
        !/[/:@]/.test(q) && Services.prefs.getBoolPref("browser.urlbar.suggest.searches", true) &&
        Services.prefs.getBoolPref("browser.search.suggest.enabled", true);
      const controller = new AbortController();
      request = controller;
      const timeout = win.setTimeout(() => controller.abort(), 4500);
      const remote = online ? webResults(win, query, controller.signal)
        .catch(() => []).finally(() => win.clearTimeout(timeout)) : Promise.resolve([]);
      if (!online) win.clearTimeout(timeout);
      const [visited, popular] = await Promise.allSettled([
        privateMode ? [] : history(q),
        popularSites(q),
      ]);
      if (ticket !== revision || !dialog.open) return;
      const sites = popular.value ?? [];
      const visitedSites = visited.value ?? [];
      const exactHost = host => host.replace(/^www\./, "").split(".")[0] === q;
      const catalogMatch = sites.find(site => exactHost(site.host));
      const historyMatch = visitedSites.find(site => exactHost(site.host));
      const destination = catalogMatch ?? historyMatch;
      const first = primary.slice();
      if (!direct && destination) {
        first.unshift(websiteResult(destination.host, `https://${destination.host}/`, "Open website", destination.icon));
      }

      const known = new Set([...first, ...tabs].map(item => item.url).filter(Boolean));
      const unique = items => items.filter(item => {
        if (known.has(item.url)) return false;
        known.add(item.url);
        return true;
      });
      const links = unique([
        ...visitedSites.map(site => websiteResult(site.label, site.url, site.host)),
        ...sites.map(({ host, icon }) => websiteResult(host, `https://${host}/`, "Website", icon)),
      ]);
      const ranked = q ? [...commands, ...first, ...local, ...links] : [...links.slice(0, 5), ...local];
      render(ranked.slice(0, 12));
      const hits = await remote;
      if (ticket !== revision || !dialog.open || !online) return;
      const web = hits.map(hit => ({
        ...websiteResult(hit.label, hit.url, hit.host, hit.icon),
        run: () => win.openWebLinkIn(hit.url, "tab", { userContextId: win.gBrowser.selectedBrowser.userContextId ?? 0 }),
      }));
      const extra = web.length ? web : await googleSuggestions(query, ticket).catch(() => []);
      if (ticket !== revision || !dialog.open || !extra.length) return;
      const shown = new Set();
      const merged = [...commands, ...first, ...extra, ...local, ...links].filter(item => {
        if (!item.url) return true;
        if (shown.has(item.url)) return false;
        shown.add(item.url);
        return true;
      });
      render(merged.slice(0, 12));
    }, q ? 350 : 0);
  }
  function close(run) {
    if (closing || !dialog.open) return;
    closing = true;
    ++revision;
    win.clearTimeout(timer);
    request?.abort();
    suggestions.stop();
    const finish = () => {
      closing = false;
      dialog.close();
      input.value = "";
      results = [];
      list.replaceChildren();
      run?.();
    };
    if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else dialog.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-6px) scale(.98)" }],
      { duration: 105, easing: "ease-in" }).finished.then(finish, finish);
  }
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onclick = e => { if (e.target === dialog) close(); };
  input.oninput = refresh;
  input.onkeydown = e => {
    if (e.isComposing || closing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      navigated = true;
      select(index + (e.key === "ArrowDown" ? 1 : -1));
    }
    else if (e.key === "Enter" && results[index]) close(results[index].run);
    else if (e.key === "Tab" && results[index]) {
      const item = results[index];
      input.value = item.completion ?? (item.url && /^https?:\/\//.test(item.url) ? item.url : item.label);
      refresh();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return () => {
    if (dialog.open) return close();
    dialog.showModal();
    input.focus();
    refresh();
  };
}

export function toggleQuickSearch(win, openSettings) {
  if (!dialogs.has(win)) dialogs.set(win, createSearch(win, openSettings));
  dialogs.get(win)();
}
