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
