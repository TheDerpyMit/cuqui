/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const CUQUI_SPACES = [
  { id: "personal", label: "Personal" },
  { id: "studio", label: "Studio" },
  { id: "roam", label: "Roam" },
];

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
    const valid = CUQUI_SPACES.some((s) => s.id === spaceId)
      ? spaceId
      : "personal";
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
      gBrowser.showTab(tab);
    }

    gBrowser.showTab(targetTab);
    gBrowser.selectedTab = targetTab;
    state.lastTabBySpace.set(valid, targetTab);

    for (const tab of Array.from(gBrowser.tabs)) {
      if (!tab.pinned && tab !== targetTab && tab.dataset.cuquiSpace !== valid) {
        gBrowser.hideTab(tab, "cuqui-spaces");
      }
    }

    this.syncGroupAndSplitVisibility(win, valid);

    win.document.documentElement.dataset.cuquiSpace = valid;
    const spaceButtons = win.document.querySelectorAll(
      "#cuqui-space-bar .cuqui-space-btn"
    );
    for (const btn of spaceButtons) {
      btn.toggleAttribute("checked", btn.dataset.space === valid);
    }
    Services.obs.notifyObservers(null, "cuqui-state-dirty", "");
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

    const splitview = gBrowser.addTabSplitView([primary, partner], {
      insertBefore: primary,
    });
    if (splitview) {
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
