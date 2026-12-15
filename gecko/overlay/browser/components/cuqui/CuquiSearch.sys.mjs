import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";

const dialogs = new WeakMap();
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
});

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
  input.placeholder = "Search history, tabs and browser actions";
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
  const command = id => () => doc.getElementById(id)?.doCommand();
  const actions = [
    ["History", "recent websites", command("History:SearchHistory")],
    ["Clear recent history…", "delete browsing data cookies cache", command("Tools:Sanitize")],
    ["Cuqui settings", "appearance performance ram cpu widgets sounds spaces", openSettings],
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
      element("span", row, item.label);
      element("small", row, item.hint);
      row.onmousedown = e => e.preventDefault();
      row.onclick = () => close(item.run);
    }
    if (items.length) select(Math.max(0, items.indexOf(previous)));
    else element("p", list, "No matching tabs, history or actions");
  }
  function refresh() {
    navigated = false;
    const ticket = ++revision;
    win.clearTimeout(timer);
    const q = input.value.trim().toLowerCase();
    const privateMode = PrivateBrowsingUtils.isWindowPrivate(win);
    const matches = actions.filter(a => q.split(/\s+/).every(word =>
      (a.label + " " + a.keywords).toLowerCase().includes(word)));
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
    const local = q ? [...matches, ...tabs] : [...tabs.slice(0, 2), ...matches.slice(0, 3)];
    render(local.slice(0, 12));
    if (privateMode || local.length >= 12) return;
    timer = win.setTimeout(async () => {
      try {
        const sites = await history(q);
        if (ticket !== revision || !dialog.open) return;
        const links = sites.filter(site => !tabs.some(tab => tab.url === site.url)).map(site => ({
          label: site.label, hint: site.host, url: site.url,
          run: () => win.openTrustedLinkIn(site.url, "tab"),
        }));
        render((q ? [...local, ...links] : [...links.slice(0, 5), ...local]).slice(0, 12));
      } catch (err) { console.warn("Cuqui history search unavailable", err); }
    }, q ? 85 : 0);
  }
  function close(run) {
    if (closing || !dialog.open) return;
    closing = true;
    ++revision;
    win.clearTimeout(timer);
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
      input.value = item.url && /^https?:\/\//.test(item.url) ? item.url : item.label;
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
