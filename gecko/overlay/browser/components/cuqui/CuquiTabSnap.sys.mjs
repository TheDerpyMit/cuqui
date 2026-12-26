/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const TAB_TYPE = "application/x-moz-tabbrowser-tab";

// Coordinates are relative to the content deck, excluding the sidebar, bookmarks
// and address bar. Use the closest physical edge at the corners.
export function snapEdge(rect, x, y) {
  const dx = x - rect.left, dy = y - rect.top;
  const { width, height } = rect;
  if (!(dx >= 0 && dx < width && dy >= 0 && dy < height)) return null;
  const side = width >= 520 ? Math.min(width * .28, 320) : 0;
  const end = height >= 360 ? Math.min(height * .25, 190) : 0;
  const horizontal = Math.min(dx, width - dx);
  const vertical = Math.min(dy, height - dy);
  if (horizontal < side && (vertical >= end || horizontal <= vertical)) {
    return dx < width / 2 ? "left" : "right";
  }
  if (vertical < end) return dy < height / 2 ? "top" : "bottom";
  return null;
}

export function canSnap(tab, win, space) {
  return Boolean(tab?.isConnected && tab.ownerDocument === win.document &&
    tab.matches?.(".tabbrowser-tab") && !tab.closing && !tab.hidden &&
    !tab.pinned && !tab.splitview && !tab.multiselected && !tab.group?.collapsed &&
    tab.dataset.cuquiSpace === space);
}

export function snapPartner(win, source, previous, space) {
  const eligible = tab => tab !== source && canSnap(tab, win, space) &&
    tab.group === source.group;
  if (previous && previous !== source) return eligible(previous) ? previous : null;
  // Dragging the already active tab pairs it with the last used sibling.
  let partner = null;
  for (const tab of win.gBrowser.tabs) {
    if (eligible(tab) && (!partner || tab.lastAccessed > partner.lastAccessed)) partner = tab;
  }
  return partner;
}

function nativeTab(event) {
  if (!event.isTrusted) return null;
  try {
    const dt = event.dataTransfer;
    if (dt?.mozItemCount !== 1 || dt.mozTypesAt(0)?.[0] !== TAB_TYPE) return null;
    return dt.mozGetDataAt(TAB_TYPE, 0);
  } catch {
    // The platform can revoke the native transfer when a drag is cancelled.
    return null;
  }
}

export function installTabSnap(win, spaces, refresh) {
  const { document: doc, gBrowser } = win;
  const tabs = gBrowser?.tabContainer;
  const deck = doc.getElementById("tabbrowser-tabpanels");
  if (!deck || !tabs) return () => {};
  const root = doc.documentElement;
  const controller = new win.AbortController();
  const { signal } = controller;
  const panel = doc.createXULElement("vbox");
  panel.id = "cuqui-tab-snap";
  panel.setAttribute("aria-hidden", "true");
  const preview = doc.createXULElement("vbox");
  preview.className = "cuqui-snap-preview";
  const hint = doc.createXULElement("label");
  hint.className = "cuqui-snap-hint";
  panel.append(preview, hint);
  let press, drag, timer, acceptedDrop, pending, refreshFrame;
  function cancelPending() {
    acceptedDrop = null;
    if (pending !== undefined) win.clearTimeout(pending);
    pending = undefined;
  }
  const blocked = () => root.hasAttribute("inDOMFullscreen") ||
    root.hasAttribute("cuqui-setup") || root.hasAttribute("cuqui-tab-snap-disabled") || tabs._isCustomizing;
  const valid = ({ source, partner, space }) => !win.closed && !controller.signal.aborted && !blocked() &&
    spaces.getActiveSpace(win) === space && canSnap(source, win, space) &&
    canSnap(partner, win, space) && source !== partner && source.group === partner.group;
  function clear() {
    press = drag = null;
    if (timer !== undefined) win.clearInterval(timer);
    timer = undefined;
    panel.remove();
    panel.removeAttribute("data-edge");
  }
  function position() {
    const { left, top, width, height } = deck.getBoundingClientRect();
    panel.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
  }
  function remember(event) {
    if (!event.isTrusted) return;
    cancelPending();
    if (drag) clear();
    press = null;
    if (event.button !== 0 || blocked()) return;
    const source = event.target.closest?.(".tabbrowser-tab");
    if (source && tabs.contains(source)) press = { source, previous: gBrowser.selectedTab };
  }
  function start(event) {
    // Firefox populates its private drag data on the tab container and stops
    // bubbling there. This listener runs on that same node, after Firefox.
    const source = nativeTab(event);
    const previous = press?.previous;
    const matchesPress = source && source === press?.source;
    clear();
    const space = spaces.getActiveSpace(win);
    if (!matchesPress || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        !canSnap(source, win, space) || blocked()) return;
    const partner = snapPartner(win, source, previous, space);
    if (!partner) return;
    const rect = deck.getBoundingClientRect();
    if (rect.width < 520 && rect.height < 360) return;
    drag = { source, partner, space };
    position();
    root.append(panel);
    // A chrome drop target keeps remote content from taking the drag. Firefox
    // owns the strip and external windows for the entire session.
    timer = win.setInterval(() => {
      if (!drag || !tabs.hasAttribute("movingtab") || !valid(drag)) clear();
    }, 600);
  }
  function over(event) {
    if (!drag || !event.isTrusted) return;
    if (nativeTab(event) !== drag.source || !valid(drag)) {
      clear();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    const edge = snapEdge(panel.getBoundingClientRect(), event.clientX, event.clientY);
    if (panel.dataset.edge !== (edge ?? "center")) {
      panel.dataset.edge = edge ?? "center";
      hint.value = edge ? `Split ${edge} · ${drag.partner.label}` : "Drag to an edge to split";
    }
    if (event.type !== "drop") return;
    const pair = drag;
    clear();
    if (edge) acceptedDrop = { pair, edge };
  }
  function end(event) {
    if (!event.isTrusted) return;
    clear();
    const accepted = acceptedDrop;
    acceptedDrop = null;
    if (!accepted || event.target !== accepted.pair.source || event.dataTransfer?.mozUserCancelled) return;
    // Native dragend resets movingtab and tab transforms later in this event.
    const { pair, edge } = accepted;
    pending = win.setTimeout(() => {
      pending = undefined;
      if (!valid(pair) || gBrowser.selectedTab !== pair.source ||
          tabs.hasAttribute("movingtab")) return;
      try {
        const result = spaces.snapTabs(win, pair.partner, pair.source, edge);
        if (result.active) refresh();
      } catch (error) {
        console.warn("Cuqui could not complete the split", error);
      }
    }, 0);
  }
  const on = (target, name, fn, capture = false) =>
    target.addEventListener(name, fn, { signal, capture });
  let endResize;
  function resizeStack(event) {
    const split = win.gBrowser?.selectedTab?.splitview;
    const divider = event.target.closest?.(".split-view-splitter");
    if (!split?.hasAttribute("cuqui-stacked") || event.button !== 0 || !divider) return;
    endResize?.();
    const { pointerId } = event;
    try {
      divider.setPointerCapture(pointerId);
    } catch {
      // The splitter may have been removed between pointerdown and capture.
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    const controller = new win.AbortController();
    const { signal } = controller;
    endResize = () => {
      controller.abort();
      endResize = null;
      if (divider.hasPointerCapture(pointerId)) divider.releasePointerCapture(pointerId);
    };
    const finish = e => {
      if (e.pointerId === pointerId) endResize?.();
    };
    function move(e) {
      if (e.pointerId !== pointerId) return;
      if (!divider.isConnected || win.gBrowser?.selectedTab?.splitview !== split) {
        endResize?.();
        return;
      }
      const rect = deck.getBoundingClientRect();
      if (!rect.height) return;
      const fraction = Math.max(.15, Math.min(.85, (e.clientY - rect.top) / rect.height));
      split.dataset.cuquiRatio = String(fraction);
      deck.style.setProperty("--cuqui-upper", String(fraction));
    }
    divider.addEventListener("pointermove", move, { signal });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      divider.addEventListener(name, finish, { signal });
    }
    win.addEventListener("SplitViewRemoved", endResize, { signal });
    win.addEventListener("blur", endResize, { signal });
  }
  on(deck, "pointerdown", resizeStack, true);
  on(win, "mousedown", remember, true);
  on(win, "mouseup", () => { press = null; }, true);
  on(tabs, "dragstart", start);
  on(panel, "dragover", over);
  on(panel, "drop", over);
  on(panel, "dragleave", () => panel.removeAttribute("data-edge"));
  on(win, "dragend", end, true);
  on(win, "drop", event => { if (event.target !== panel) clear(); }, true);
  on(win, "resize", () => { if (drag) position(); });
  on(win, "keydown", event => {
    if (event.key === "Escape") {
      cancelPending();
      clear();
    }
  }, true);
  on(tabs, "TabClose", event => {
    const pair = drag ?? acceptedDrop?.pair;
    if (pair && (event.target === pair.source || event.target === pair.partner)) {
      clear();
      cancelPending();
    }
    if (event.target?.splitview) queueRefresh();
  });
  function queueRefresh() {
    if (refreshFrame !== undefined) return;
    refreshFrame = win.requestAnimationFrame(() => {
      refreshFrame = undefined;
      if (!win.closed && !signal.aborted) refresh();
    });
  }
  for (const name of ["TabSplitViewActivate", "TabSplitViewDeactivate", "SplitViewRemoved"]) on(win, name, queueRefresh);
  return () => {
    controller.abort();
    endResize?.();
    clear();
    cancelPending();
    if (refreshFrame !== undefined) win.cancelAnimationFrame(refreshFrame);
  };
}
