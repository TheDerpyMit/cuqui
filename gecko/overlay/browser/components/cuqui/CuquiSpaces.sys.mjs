/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CuquiBrowserEffects } from "moz-src:///browser/components/cuqui/CuquiBrowserEffects.sys.mjs";

import { canSnap } from "moz-src:///browser/components/cuqui/CuquiTabSnap.sys.mjs";
import { sleepTab } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";

const sleepInProgress = new WeakMap();

export const CUQUI_SPACES = [
  { id: "personal", label: "1" },
  { id: "studio", label: "2" },
  { id: "roam", label: "3" },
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
    if (prevSpace !== valid) {
      const nextIndex = spaces.findIndex(s => s.id === valid);
      const prevIndex = spaces.findIndex(s => s.id === prevSpace);
      const direction = nextIndex > prevIndex ? 1 : -1;
      CuquiBrowserEffects.space(
        win,
        direction,
        spaces[nextIndex]?.label ?? valid,
        nextIndex,
        spaces.length
      );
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

  toggleSplitView(win) {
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

    let partner = Array.from(gBrowser.tabs).find(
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

    return this.createSplit(win, primary, partner, "right");
  },

  snapTabs(win, primary, partner, edge) {
    const space = this.getActiveSpace(win);
    if (!["left", "right", "top", "bottom"].includes(edge) || primary === partner ||
        ![primary, partner].every(tab => canSnap(tab, win, space)) ||
        primary.group !== partner.group) return { active: false };
    return this.createSplit(win, primary, partner, edge);
  },

  createSplit(win, primary, partner, edge) {
    const { gBrowser } = win;
    const activeSpace = this.getActiveSpace(win);
    const stacked = edge === "top" || edge === "bottom";
    const first = stacked ? edge === "top" : (edge === "left") !== Boolean(win.RTL_UI);
    const tabs = first ? [partner, primary] : [primary, partner];
    const splitview = gBrowser.addTabSplitView(tabs, {
      insertBefore: primary,
    });
    if (splitview) {
      splitview.toggleAttribute("cuqui-stacked", stacked);
      win.document.documentElement.toggleAttribute("cuqui-stacked", stacked);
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
    if (!thresholdMs || thresholdMs <= 0) return Promise.resolve(0);
    return this.sleepBackgroundTabsNow(win, thresholdMs);
  },

  async sleepBackgroundTabsNow(win, minIdleMs = 0, report) {
    const tabbrowser = win?.gBrowser;
    if (!tabbrowser) return 0;
    if (sleepInProgress.has(win)) return sleepInProgress.get(win);
    const task = (async () => {
      let count = 0;
      for (const tab of Array.from(tabbrowser.tabs)) {
        if (await sleepTab(tab, tabbrowser, minIdleMs, report && ((reason, detail) => report(tab, reason, detail)))) count++;
      }
      return count;
    })();
    sleepInProgress.set(win, task);
    try {
      return await task;
    } finally {
      sleepInProgress.delete(win);
    }
  },
};
