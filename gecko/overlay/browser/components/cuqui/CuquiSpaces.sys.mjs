/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const CUQUI_SPACES = [
  { id: "personal", label: "Personal" },
  { id: "studio", label: "Studio" },
  { id: "roam", label: "Roam" },
];

export const CUQUI_MAX_SPACES = 6;
const CUQUI_SPACES_PREF = "cuqui.spaces";

function spaceSlug(value, fallback = "space") {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function sanitizeSpaces(input) {
  const list = Array.isArray(input) ? input : [];
  const used = new Set();
  const spaces = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") {
      continue;
    }
    const label = String(raw.label || "")
      .trim()
      .slice(0, 24);
    if (!label) {
      continue;
    }
    let id = spaceSlug(raw.id || label);
    let n = 2;
    while (used.has(id)) {
      id = `${spaceSlug(raw.id || label)}-${n}`;
      n += 1;
    }
    used.add(id);
    spaces.push({ id, label });
    if (spaces.length >= CUQUI_MAX_SPACES) {
      break;
    }
  }
  return spaces.length > 0 ? spaces : CUQUI_SPACES.map(s => ({ ...s }));
}

const CUQUI_START_URL = "chrome://cuqui/content/webui/index.html?page=start";
const CUQUI_THEME_URL = "chrome://cuqui/content/webui/index.html?page=theme";

const windowState = new WeakMap();

function getWinState(win) {
  let state = windowState.get(win);
  if (!state) {
    state = {
      activeSpace: "personal",
      lastTabBySpace: new Map(),
    };
    windowState.set(win, state);
  }
  return state;
}

export const CuquiSpaces = {
  getSpaces() {
    let raw = "[]";
    try {
      raw = Services.prefs.getStringPref(CUQUI_SPACES_PREF, "[]");
    } catch {
      raw = "[]";
    }
    let parsed = [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = [];
    }
    return sanitizeSpaces(parsed);
  },

  setSpaces(input) {
    const spaces = sanitizeSpaces(input);
    Services.prefs.setStringPref(CUQUI_SPACES_PREF, JSON.stringify(spaces));
    for (const win of Services.wm.getEnumerator("navigator:browser")) {
      if (win.closed) {
        continue;
      }
      const state = getWinState(win);
      if (!spaces.some(s => s.id === state.activeSpace)) {
        state.activeSpace = spaces[0].id;
        win.document?.documentElement?.setAttribute(
          "data-cuqui-space",
          state.activeSpace
        );
      }
    }
    return spaces;
  },

  getActiveSpace(win) {
    return getWinState(win).activeSpace;
  },

  ensureTabTagged(win, tab) {
    if (!tab) {
      return;
    }
    if (!tab.dataset.cuquiSpace) {
      const inherited =
        tab.group?.tabs?.find((t) => t.dataset?.cuquiSpace)?.dataset
          ?.cuquiSpace ||
        tab.splitview?.tabs?.find((t) => t.dataset?.cuquiSpace)?.dataset
          ?.cuquiSpace;
      tab.dataset.cuquiSpace = inherited || getWinState(win).activeSpace;
    }
  },

  syncGroupAndSplitVisibility(win, activeSpace) {
    const gBrowser = win?.gBrowser;
    if (!gBrowser) {
      return;
    }

    for (const group of gBrowser.tabGroups || []) {
      const hasMatch = (group.tabs || []).some(
        (t) => !t.closing && t.dataset.cuquiSpace === activeSpace
      );
      group.toggleAttribute("hidden", !hasMatch);
    }

    for (const sv of gBrowser.splitViews || []) {
      const hasMatch = (sv.tabs || []).some(
        (t) => !t.closing && t.dataset.cuquiSpace === activeSpace
      );
      sv.toggleAttribute("hidden", !hasMatch);
    }
  },

  switchSpace(win, spaceId) {
    const spaces = this.getSpaces();
    const valid = spaces.some(s => s.id === spaceId)
      ? spaceId
      : spaces[0].id;
    const gBrowser = win?.gBrowser;
    if (!gBrowser) {
      return valid;
    }

    const state = getWinState(win);
    const prevSpace = state.activeSpace;
    const currentSelected = gBrowser.selectedTab;
    if (currentSelected && !currentSelected.pinned) {
      this.ensureTabTagged(win, currentSelected);
      state.lastTabBySpace.set(prevSpace, currentSelected);
    }

    state.activeSpace = valid;

    const allTabs = Array.from(gBrowser.tabs);
    for (const tab of allTabs) {
      this.ensureTabTagged(win, tab);
    }

    const spaceTabs = allTabs.filter(
      (tab) => !tab.pinned && tab.dataset.cuquiSpace === valid && !tab.closing
    );

    let targetTab = state.lastTabBySpace.get(valid);
    if (
      !targetTab ||
      targetTab.closing ||
      !targetTab.parentNode ||
      targetTab.dataset.cuquiSpace !== valid
    ) {
      targetTab = spaceTabs[0] || null;
    }

    if (!targetTab) {
      targetTab = gBrowser.addTrustedTab(CUQUI_START_URL);
      targetTab.dataset.cuquiSpace = valid;
    }

    for (const tab of spaceTabs) {
      if (tab.hidden) gBrowser.showTab(tab);
    }

    if (targetTab.hidden) gBrowser.showTab(targetTab);
    gBrowser.selectedTab = targetTab;
    state.lastTabBySpace.set(valid, targetTab);

    for (const tab of allTabs) {
      if (!tab.hidden && !tab.pinned && tab !== targetTab && tab.dataset.cuquiSpace !== valid) {
        gBrowser.hideTab(tab, "cuqui-spaces");
      }
    }

    this.syncGroupAndSplitVisibility(win, valid);

    if (prevSpace !== valid && !win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const direction = spaces.findIndex(s => s.id === valid) >
        spaces.findIndex(s => s.id === prevSpace) ? 1 : -1;
      win.document.getElementById("tabbrowser-tabpanels")?.animate(
        [{ opacity: 0.8, transform: `translateX(${direction * 10}px)` },
         { opacity: 1, transform: "none" }],
        { duration: 145, easing: "ease-out" }
      );
    }
    win.document.documentElement.dataset.cuquiSpace = valid;
    const spaceButtons = win.document.querySelectorAll(
      "#cuqui-space-bar .cuqui-space-btn"
    );
    for (const btn of spaceButtons) {
      if (btn.dataset.space === valid) {
        btn.setAttribute("checked", "true");
      } else {
        btn.removeAttribute("checked");
      }
    }
    Services.obs.notifyObservers(win, "cuqui-state-dirty", "");
    return valid;
  },

  createTabGroup(win, label = "Atlas Group", color = "orange") {
    const gBrowser = win?.gBrowser;
    if (!gBrowser) {
      return null;
    }

    const activeSpace = this.getActiveSpace(win);
    let target = gBrowser.selectedTab;
    if (!target || target.pinned || target.group) {
      target = gBrowser.addTrustedTab(CUQUI_START_URL);
      target.dataset.cuquiSpace = activeSpace;
      gBrowser.selectedTab = target;
    } else {
      this.ensureTabTagged(win, target);
    }

    const itemToGroup = target.splitview || target;
    const group = gBrowser.addTabGroup([itemToGroup], {
      label,
      color,
      insertBefore: itemToGroup,
    });

    if (group) {
      for (const t of group.tabs || []) {
        t.dataset.cuquiSpace = activeSpace;
      }
      this.syncGroupAndSplitVisibility(win, activeSpace);
    }
    return group;
  },

  toggleSplitView(win, droppedTab = null, edge = "right") {
    const gBrowser = win?.gBrowser;
    if (!gBrowser) {
      return { active: false };
    }

    const selected = gBrowser.selectedTab;
    if (selected?.splitview) {
      selected.splitview.unsplitTabs("cuqui_toolbar");
      return { active: false };
    }

    const activeSpace = this.getActiveSpace(win);
    let primary = selected;
    if (!primary || primary.pinned) {
      primary = gBrowser.addTrustedTab(CUQUI_START_URL);
      primary.dataset.cuquiSpace = activeSpace;
    } else {
      this.ensureTabTagged(win, primary);
    }

    let partner = droppedTab ?? Array.from(gBrowser.tabs).find(
      (t) =>
        t !== primary &&
        !t.pinned &&
        !t.closing &&
        !t.hidden &&
        !t.splitview &&
        t.dataset.cuquiSpace === activeSpace
    );

    if (!partner) {
      partner = gBrowser.addTrustedTab(CUQUI_THEME_URL);
      partner.dataset.cuquiSpace = activeSpace;
    }

    const tabs = edge === "left" ? [partner, primary] : [primary, partner];
    const splitview = gBrowser.addTabSplitView(tabs, {
      insertBefore: primary,
    });
    if (splitview) {
      splitview.toggleAttribute("cuqui-stacked", edge === "bottom");
      win.document.documentElement.toggleAttribute("cuqui-stacked", edge === "bottom");
      for (const t of splitview.tabs || []) {
        t.dataset.cuquiSpace = activeSpace;
      }
      gBrowser.selectedTab = primary;
      this.syncGroupAndSplitVisibility(win, activeSpace);
      return { active: true, splitview };
    }
    return { active: false };
  },

  sleepIdleTabs(win, thresholdMs) {
    const gBrowser = win?.gBrowser;
    if (!gBrowser || !thresholdMs || thresholdMs <= 0) {
      return 0;
    }

    const now = Date.now();
    let count = 0;
    for (const tab of Array.from(gBrowser.tabs)) {
      if (
        tab.selected ||
        tab.pinned ||
        tab.closing ||
        !tab.linkedPanel ||
        tab.hasAttribute("discarded")
      ) {
        continue;
      }
      const lastAccessed = tab.lastAccessed || now;
      if (now - lastAccessed >= thresholdMs) {
        if (gBrowser.discardBrowser(tab, { forceDiscard: true })) {
          tab.dataset.cuquiSleeping = "true";
          count += 1;
        }
      }
    }
    return count;
  },

  sleepBackgroundTabsNow(win) {
    const gBrowser = win?.gBrowser;
    if (!gBrowser) {
      return 0;
    }

    let count = 0;
    for (const tab of Array.from(gBrowser.tabs)) {
      if (
        tab.selected ||
        tab.pinned ||
        tab.closing ||
        !tab.linkedPanel ||
        tab.hasAttribute("discarded")
      ) {
        continue;
      }
      if (gBrowser.discardBrowser(tab, { forceDiscard: true })) {
        tab.dataset.cuquiSleeping = "true";
        count += 1;
      }
    }
    return count;
  },
};
