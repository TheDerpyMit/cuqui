import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiResources.sys.mjs", import.meta.url), "utf8");
function fixture() {
  const context = {
    PrivateBrowsingUtils: { isWindowPrivate: win => !!win.private },
    isIdleCandidate: tab => !tab.selected && !tab.pinned && !tab.media,
    hasProtectedMedia: tab => !!tab.media,
    canSafelyDiscard: async tab => !tab.media && !tab.mutedMedia,
    sleepTab: async tab => !tab.media && !tab.mutedMedia && !tab.selected,
    Services: { prefs: { getIntPref: () => 0, setIntPref() {} }, appinfo: { OS: "Linux" },
      sysinfo: { getProperty: () => 4 } },
    ChromeUtils: { requestProcInfo: async () => ({ pid: 1, type: "browser", memory: 100 * 1048576, cpuTime: 1, children: [
      { pid: 2, childID: 1, type: "web", memory: 200 * 1048576, cpuTime: 1 },
    ] }) },
    console, Date, clearInterval, setInterval, clearTimeout, setTimeout,
  };
  const value = vm.runInNewContext(
    source.replace(/^import .*;$/gm, "").replace(/export (function|const) /g, "$1 ") +
      "\n({ attributeTabs, processCounters, CuquiResources, windows })",context);
  const tab = (label, {media=false, mutedMedia=false, selected=false, pending=false} = {}) => ({
    label, media, mutedMedia, selected, linkedPanel: pending ? null : "panel", dataset: {},
    hasAttribute: name => pending && name === "pending",
    linkedBrowser: { isRemoteBrowser: true, currentURI: { schemeIs: scheme => scheme === "https", host: label },
      browsingContext: { currentWindowGlobal: { osPid: 2 }, children: [] } },
  });
  const win = (tabs, privateMode=false) => ({ ChromeUtils: context.ChromeUtils, private: privateMode, gBrowser: {
    tabs, selectedTab: tabs.find(tab => tab.selected), removeTab(target) { target.closing = true; tabs.splice(tabs.indexOf(target), 1); },
  } });
  return { ...value, tab, win };
}

test("shared process estimates conserve RAM and CPU rather than double-counting", () => {
  const { attributeTabs } = fixture();
  const rows = attributeTabs([{pid: 2, ram: 300, cpu: 12}], [new Map([[2, 2]]), new Map([[2, 1]]), new Map()]);
  assert.equal(rows[0].ram, 200);
  assert.equal(rows[1].ram, 100);
  assert.equal(rows[0].cpu + rows[1].cpu, 12);
  assert.equal(rows[0].shared, true);
  assert.equal(rows[2].ram, null);
});

test("CPU rate uses delta nanoseconds over total system capacity; first and reused PIDs are unknown", () => {
  const { processCounters } = fixture();
  const p = { pid: 2, childID: 3, type: "web", memory: 1048576, cpuTime: 400000000 };
  assert.equal(processCounters([p], null, 1000, 4)[0].cpu, null);
  const earlier = { now: 0, times: new Map([[2, { childID: 3, cpuTime: 0 }]]) };
  const row = processCounters([p], earlier, 1000, 4)[0];
  assert.equal(row.cpu, 10);
  assert.equal(row.ram, 1);
  assert.equal(processCounters([{...p, childID: 4}], earlier, 1000, 4)[0].cpu, null);
});

test("private tab titles never leave their browsing privacy mode; allocations include all tabs", async () => {
  const { CuquiResources, windows, tab, win } = fixture();
  const normal = win([tab("public"), tab("settings", { selected: true })]);
  const privateWin = win([tab("private")], true);
  windows.add(normal); windows.add(privateWin);
  const normalProfile = await CuquiResources.profile(normal);
  const privateProfile = await CuquiResources.profile(privateWin);
  assert.equal(normalProfile.tabs.length, 2);
  assert.equal(privateProfile.tabs.length, 1);
  assert.ok(normalProfile.tabs.every(row => row.title !== "private"));
  assert.equal((await CuquiResources.manageTab(normal, privateProfile.tabs[0].id, "terminate")).status, "missing");
});

test("terminate is scoped to one tab, respects media including muted playback, and protects settings", async () => {
  const { CuquiResources, windows, tab, win } = fixture();
  const w = win([tab("settings", { selected: true }), tab("music", { media: true }),
    tab("muted", { mutedMedia: true }), tab("idle"), tab("sleeping", { pending: true })]);
  windows.add(w);
  const profile = await CuquiResources.profile(w);
  const id = title => profile.tabs.find(row => row.title === title).id;
  assert.equal((await CuquiResources.manageTab(w, id("settings"), "terminate")).status, "protected");
  assert.equal((await CuquiResources.manageTab(w, id("music"), "terminate")).status, "protected");
  assert.equal((await CuquiResources.manageTab(w, id("muted"), "terminate")).status, "protected");
  assert.equal((await CuquiResources.manageTab(w, id("idle"), "sleep")).status, "slept");
  assert.equal((await CuquiResources.manageTab(w, id("idle"), "terminate")).status, "closed");
  assert.equal((await CuquiResources.manageTab(w, id("sleeping"), "terminate")).status, "closed");
  assert.equal(w.gBrowser.tabs.length, 3);
});
