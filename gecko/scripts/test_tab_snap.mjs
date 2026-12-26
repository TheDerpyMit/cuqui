import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { canSnap, installTabSnap, snapEdge, snapPartner } from "../overlay/browser/components/cuqui/CuquiTabSnap.sys.mjs";

const src = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiSpaces.sys.mjs", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "").replaceAll("export const ", "const ");
const spaces = vm.runInNewContext(src + "\nCuquiSpaces", { canSnap });
const rect = { left: 192, top: 115, width: 1040, height: 700 };
const points = { left: [205, 410], right: [1212, 500], top: [720, 140], bottom: [740, 790] };

test("edge zones use the actual viewport, leave a neutral center and respect minimum sizes", () => {
  for (const [edge, point] of Object.entries(points)) assert.equal(snapEdge(rect, ...point), edge);
  assert.equal(snapEdge(rect, 193, 145), "left");
  assert.equal(snapEdge(rect, 212, 116), "top");
  for (const point of [[700, 500], [190, 620], [300, 100], [1232, 600], [440, 815]]) {
    assert.equal(snapEdge(rect, ...point), null);
  }
  assert.equal(snapEdge({ ...rect, width: 450 }, 195, 410), null);
  assert.equal(snapEdge({ ...rect, height: 300 }, 700, 119), null);
});

function node() {
  const listeners = new Map(), attrs = new Set();
  return {
    dataset: {}, style: {}, attrs, getBoundingClientRect: () => rect,
    hasAttribute: key => attrs.has(key),
    setAttribute: key => attrs.add(key),
    removeAttribute(key) { attrs.delete(key); if (key === "data-edge") delete this.dataset.edge; },
    toggleAttribute(key, value) { if (value) attrs.add(key); else attrs.delete(key); },
    append(...nodes) { this.children = nodes; for (const n of nodes) n.isConnected = true; },
    remove() { this.isConnected = false; },
    addEventListener(name, fn, { signal }) { listeners.set(name, { fn, signal }); },
    fire(name, data = {}) {
      const handler = listeners.get(name);
      const event = { type: name, target: this, isTrusted: true, button: 0,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this.stopped = true; }, ...data };
      if (handler && !handler.signal.aborted) handler.fn(event);
      return event;
    },
  };
}

function setup() {
  const root = node(), strip = node(), panel = node(), deck = node(), jobs = [], splits = [];
  const doc = { documentElement: root, getElementById: () => deck,
    createXULElement: name => name === "vbox" ? panel : node() };
  const tab = (label, lastAccessed) => ({ ...node(), label, lastAccessed, ownerDocument: doc,
    matches: selector => selector === ".tabbrowser-tab", closest() { return this; },
    dataset: { cuquiSpace: "personal" }, isConnected: true });
  const a = tab("First", 100), b = tab("Dragged", 200), c = tab("Third", 300);
  strip.contains = t => [a,b,c].includes(t);
  strip.attrs.add("movingtab");
  const gBrowser = {
    tabs: [a,b,c], selectedTab: a, tabContainer: strip,
    addTabSplitView(tabs, options) {
      const split = { ...node(), tabs: Array.from(tabs), options };
      for (const t of tabs) t.splitview = split;
      splits.push(split);
      return split;
    },
  };
  const win = { ...node(), document: doc, gBrowser, AbortController,
    setTimeout(fn) { jobs.push(fn); return jobs.length; }, clearTimeout(id) { if (id) jobs[id-1] = null; },
    setInterval(fn) { this.tick = fn; }, clearInterval() { this.tick = null; } };
  const cleanup = installTabSnap(win, spaces, () => {});
  const dt = { mozItemCount: 1, mozTypesAt: () => ["application/x-moz-tabbrowser-tab"], mozGetDataAt: () => b };
  function start(props = {}) {
    win.fire("mousedown", { target: b });
    gBrowser.selectedTab = b; // Native tab.mjs selects on mousedown.
    return strip.fire("dragstart", { target: b, dataTransfer: dt, ...props });
  }
  function drop(point, beforeCommit = () => {}) {
    const data = { dataTransfer: dt, clientX: point[0], clientY: point[1] };
    const hover = panel.fire("dragover", data);
    const result = panel.fire("drop", data);
    assert.equal(splits.length, 0, "native dragend must run before reparenting");
    assert.equal(jobs.length, 0, "drop alone cannot schedule a split");
    win.fire("dragend", { target: b, dataTransfer: dt });
    strip.attrs.delete("movingtab");
    beforeCommit();
    jobs.forEach(job => job?.());
    return { hover, result };
  }
  return { a,b,c,win,strip,root,panel,deck,splits,dt,start,drop,cleanup };
}

for (const [edge, point] of Object.entries(points)) {
  test("native tab drag snaps " + edge + " without detaching, cloning, or reparenting before cleanup", () => {
    const { a,b,win,root,panel,splits,dt,start,drop,cleanup } = setup();
    const group = {};
    a.group = b.group = group;
    assert.ok(!start().defaultPrevented);
    assert.ok(panel.isConnected);
    const { hover, result } = drop(point);
    assert.ok(hover.defaultPrevented && result.defaultPrevented);
    assert.equal(dt.dropEffect, "move");
    assert.equal(splits.length, 1);
    assert.deepEqual(splits[0].tabs, ["left","top"].includes(edge) ? [b,a] : [a,b]);
    assert.equal(splits[0].options.insertBefore, a);
    assert.equal(root.hasAttribute("cuqui-stacked"), ["top","bottom"].includes(edge));
    assert.equal(win.gBrowser.selectedTab, a);
    assert.equal(panel.isConnected, false);
    cleanup();
  });
}
test("active-tab drags pick the most recent eligible sibling and respect RTL", () => {
  const { a,b,c,win,start,drop,splits } = setup();
  win.gBrowser.selectedTab = b;
  win.RTL_UI = true;
  assert.equal(snapPartner(win,b,b,"personal"), c);
  c.hidden = true;
  start();
  drop(points.left);
  assert.deepEqual(splits[0].tabs, [a,b]);
});
test("pinned, grouped across boundaries, multiselected, split, stale and foreign tabs stay native", () => {
  for (const props of [{ pinned: true }, { splitview: {} }, { closing: true }, { group: {} },
    { multiselected: true }, { ownerDocument: {} }, { isConnected: false },
    { dataset: { cuquiSpace: "studio" } }, { hidden: true }]) {
    const { a,start,panel } = setup();
    Object.assign(a, props);
    assert.ok(!start().defaultPrevented);
    assert.ok(!panel.isConnected);
  }
  for (const props of [{ isTrusted: false }, { ctrlKey: true }, { defaultPrevented: true },
    { dataTransfer: { mozItemCount: 2 } }, { dataTransfer: { mozItemCount: 1, mozTypesAt: () => ["text/plain"] } }]) {
    const { start,panel } = setup();
    start(props);
    assert.ok(!panel.isConnected);
  }
});
test("center cancels, external dragend and stale sessions clean up, invalidated pairs never split", () => {
  const middle = setup();
  middle.start();
  assert.ok(middle.drop([710,410]).result.defaultPrevented);
  assert.equal(middle.splits.length, 0);
  for (const action of ["dragend","stale","escape","close","cleanup"]) {
    const { start,win,strip,panel,cleanup,splits,a } = setup();
    start();
    if (action === "dragend") assert.ok(!win.fire("dragend").defaultPrevented);
    if (action === "stale") { strip.attrs.clear(); win.tick(); }
    if (action === "escape") win.fire("keydown", { key: "Escape" });
    if (action === "close") strip.fire("TabClose", { target: a });
    if (action === "cleanup") cleanup();
    assert.equal(panel.isConnected, false, action);
    assert.equal(splits.length, 0);
  }
  const changed = setup();
  changed.start();
  changed.a.splitview = {};
  changed.drop(points.right);
  assert.equal(changed.splits.length, 0);
});

test("turning snap off leaves the entire drag under native control", () => {
  const { start, root, panel } = setup();
  root.attrs.add("cuqui-tab-snap-disabled");
  assert.ok(!start().defaultPrevented);
  assert.ok(!panel.isConnected);
});

test("revoked transfers cannot leave the drop surface over the page", () => {
  const { start, dt, panel, splits } = setup();
  start();
  dt.mozGetDataAt = () => { throw new Error("expired drag session"); };
  assert.ok(!panel.fire("dragover", { dataTransfer: dt }).defaultPrevented);
  assert.equal(panel.isConnected, false);
  assert.equal(splits.length, 0);
});

test("cancel, window teardown, a new drag or closing either tab invalidates a queued snap", () => {
  for (const invalidate of [
    h => h.cleanup(), h => { h.win.closed = true; }, h => { h.a.closing = true; },
    h => { h.b.isConnected = false; }, h => { h.strip.attrs.add("movingtab"); },
    h => h.win.fire("mousedown", { target: h.c }), h => h.win.fire("keydown", { key: "Escape" }),
    h => { h.win.gBrowser.selectedTab = h.c; }, h => { h.a.dataset.cuquiSpace = "studio"; },
  ]) {
    const h = setup();
    h.start();
    h.drop(points.right, () => invalidate(h));
    assert.equal(h.splits.length, 0);
    assert.equal(h.panel.isConnected, false);
  }
  const h = setup();
  h.start();
  h.dt.mozUserCancelled = true;
  h.drop(points.left);
  assert.equal(h.splits.length, 0);
});

test("stack resizing releases the pointer and stops updating a stale split", () => {
  for (const stop of ["pointercancel", "lostpointercapture", "blur", "SplitViewRemoved", "switch", "cleanup"]) {
    const { a, win, deck, cleanup } = setup();
    const split = a.splitview = node();
    split.attrs.add("cuqui-stacked");
    const divider = node();
    divider.isConnected = true;
    divider.closest = () => divider;
    let captured;
    divider.setPointerCapture = id => { captured = id; };
    divider.hasPointerCapture = id => captured === id;
    divider.releasePointerCapture = () => { captured = null; };
    deck.style.setProperty = (name, value) => { deck.style[name] = value; };
    deck.fire("pointerdown", { target: divider, pointerId: 7, stopImmediatePropagation() {} });
    assert.equal(captured, 7);
    divider.fire("pointermove", { pointerId: 8, clientY: 300 });
    assert.equal(split.dataset.cuquiRatio, undefined);
    divider.fire("pointermove", { pointerId: 7, clientY: rect.top + rect.height / 2 });
    assert.equal(deck.style["--cuqui-upper"], "0.5");
    if (stop === "cleanup") cleanup();
    else if (stop === "switch") a.splitview = null;
    else if (stop === "blur" || stop === "SplitViewRemoved") win.fire(stop);
    else divider.fire(stop, { pointerId: 7 });
    divider.fire("pointermove", { pointerId: 7, clientY: 240 });
    assert.equal(captured, null, stop);
    assert.equal(split.dataset.cuquiRatio, "0.5", stop);
    cleanup();
  }
});
