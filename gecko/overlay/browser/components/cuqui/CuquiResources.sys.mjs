import { ctypes } from "resource://gre/modules/ctypes.sys.mjs";
import { setInterval, clearInterval, setTimeout, clearTimeout } from "resource://gre/modules/Timer.sys.mjs";

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { canSafelyDiscard, hasProtectedMedia, isIdleCandidate, sleepTab } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";

let job;
let timer;
let pending;
let processRequest;
let previous;
let lastTrim = 0;
let cpuStatus = "";
const windows = new Set();
const tabIds = new WeakMap();
const tabActions = new WeakSet();
let nextTabId = 0;

function tabId(tab) {
  if (!tabIds.has(tab)) tabIds.set(tab, String(++nextTabId));
  return tabIds.get(tab);
}

function sleeping(tab) {
  return !tab.linkedPanel || tab.hasAttribute("pending") || tab.hasAttribute("discarded");
}

function samePrivacy(a, b) {
  try {
    return PrivateBrowsingUtils.isWindowPrivate(a) === PrivateBrowsingUtils.isWindowPrivate(b);
  } catch {
    // An already-closing or inaccessible window must not expose tab data.
    return false;
  }
}

function allTabs(caller) {
  return Array.from(new Set([...(caller ? [caller] : []), ...windows])).flatMap(win => {
    try {
      return !win.closed && win.gBrowser ?
        Array.from(win.gBrowser.tabs).filter(tab => !tab.closing).map(tab => ({ win, tab })) : [];
    } catch {
      return [];
    }
  });
}

// Walk the whole browsing-context tree, including isolated cross-origin frames.
// Parent/chrome windows report a negative OS PID and stay in the system total.
function frameWeights(tab) {
  const weights = new Map();
  function visit(context, weight) {
    if (!context) return;
    const pid = context.currentWindowGlobal?.osPid;
    if (Number.isInteger(pid) && pid > 0) weights.set(pid, (weights.get(pid) ?? 0) + weight);
    for (const child of context.children) visit(child, 1);
  }
  try {
    if (!sleeping(tab)) visit(tab.linkedBrowser?.browsingContext, 2);
  } catch { return new Map(); }
  return weights;
}

// OS counters describe entire processes. Divide each shared process once,
// proportionally to root/subframe weights; never assign its full size to every tab.
export function attributeTabs(processes, weightsByTab) {
  const totals = new Map();
  for (const weights of weightsByTab) {
    for (const [pid, weight] of weights) totals.set(pid, (totals.get(pid) ?? 0) + weight);
  }
  const byPid = new Map(processes.map(row => [row.pid, row]));
  return weightsByTab.map(weights => {
    let ram = 0, cpu = 0, found = false, cpuKnown = true, shared = false;
    for (const [pid, weight] of weights) {
      const process = byPid.get(pid);
      if (!process) continue;
      found = true;
      const totalWeight = totals.get(pid);
      const fraction = weight / totalWeight;
      shared ||= fraction < 1;
      ram += process.ram * fraction;
      if (process.cpu === null) cpuKnown = false;
      else cpu += process.cpu * fraction;
    }
    return { ram: found ? ram : null, cpu: found && cpuKnown ? cpu : null, shared };
  });
}

function tabState(tab) {
  if (sleeping(tab)) return "sleeping";
  if (hasProtectedMedia(tab)) return "protected";
  if (tab.selected) return "active";
  if (tab.pinned) return "pinned";
  if (!isIdleCandidate(tab) || !tab.linkedBrowser?.isRemoteBrowser) return "unavailable";
  return "idle";
}

function describeTabs(caller, processes) {
  const entries = allTabs(caller);
  const estimates = attributeTabs(processes, entries.map(({ tab }) => frameWeights(tab)));
  return entries.flatMap(({ win, tab }, index) => {
    // Scope page titles and tab actions to the caller's browsing privacy mode.
    if (!samePrivacy(win, caller)) return [];
    let state = "unavailable";
    try { state = tabState(tab); } catch {}
    let site = "Cuqui page";
    try {
      const uri = tab.linkedBrowser?.currentURI;
      if (uri?.schemeIs("http") || uri?.schemeIs("https")) site = uri.host;
      else if (uri?.schemeIs("file")) site = "Local file";
      else if (uri?.schemeIs("about")) site = uri.spec.split("?")[0].split("#")[0];
    } catch {}
    try {
      const currentSettings = win === caller && tab === caller.gBrowser.selectedTab;
      return [{
        id: tabId(tab), title: tab.label || "New tab", site, state,
        otherWindow: win !== caller, space: tab.dataset?.cuquiSpace || "",
        ...estimates[index],
        canSleep: state === "idle",
        canTerminate: !currentSettings && state !== "protected" &&
          (state === "sleeping" || !!tab.linkedBrowser?.isRemoteBrowser),
      }];
    } catch { return []; }
  });
}

export function processCounters(processes, earlier, now, cores) {
  const elapsed = earlier && now > earlier.now ? (now - earlier.now) * 10000 * Math.max(1, cores) : 0;
  return processes.map(p => {
    const old = earlier?.times.get(p.pid);
    const cpu = elapsed && old && old.childID === p.childID && Number.isFinite(p.cpuTime) && Number.isFinite(old.cpuTime) && p.cpuTime >= old.cpuTime ?
      Math.min(100, (p.cpuTime - old.cpuTime) / elapsed) : null;
    return { pid: p.pid, type: p.type || "unknown", ram: Math.max(0, p.memory) / 1048576, cpu };
  });
}

// Keep one job for the browser lifetime. New child processes inherit membership.
function setCpuRate(percent, children) {
  if (!job && !percent) return;
  const kernel = ctypes.open("kernel32.dll");
  const ptr = ctypes.voidptr_t, uint = ctypes.uint32_t, bool = ctypes.int32_t;
  const api = (name, ...types) => kernel.declare(name, ctypes.winapi_abi, ...types);
  try {
    const assign = api("AssignProcessToJobObject", bool, ptr, ptr);
    const close = api("CloseHandle", bool, ptr);
    if (!job) {
      const handle = api("CreateJobObjectW", ptr, ptr, ptr)(null, null);
      if (handle.isNull()) throw new Error("Windows could not create a CPU job.");
      if (!assign(handle, api("GetCurrentProcess", ptr)())) {
        close(handle);
        throw new Error("Windows blocked the CPU limit.");
      }
      job = handle;
    }
    // JobObjectCpuRateControlInformation, ENABLE | HARD_CAP, hundredths of a percent.
    const Policy = ctypes.ArrayType(uint, 2);
    const policy = Policy([percent ? 5 : 0, percent * 100]);
    const apply = api("SetInformationJobObject", bool, ptr, uint, ptr, uint);
    if (!apply(job, 15, policy.address(), Policy.size)) {
      throw new Error("Windows rejected the CPU rate change.");
    }
    if (!percent) return;
    const open = api("OpenProcess", ptr, uint, bool, uint);
    const member = api("IsProcessInJob", bool, ptr, ptr, bool.ptr);
    for (const child of children) {
      const handle = open(0x1101, 0, child.pid);
      if (handle.isNull()) {
        cpuStatus = "Some child processes could not be limited.";
        continue;
      }
      try {
        const inside = bool();
        if (!member(handle, job, inside.address()) || (!inside.value && !assign(job, handle))) {
          cpuStatus = "Some child processes could not be limited.";
        }
      } finally { close(handle); }
    }
  } finally { kernel.close(); }
}

async function trimIdleTab(now) {
  const candidates = [];
  for (const win of windows) {
    if (win.closed) continue;
    for (const tab of win.gBrowser.tabs) {
      if (!isIdleCandidate(tab) || now - tab.lastAccessed < 60000) continue;
      candidates.push({ tab, tabbrowser: win.gBrowser });
    }
  }
  for (const { tab, tabbrowser } of candidates.sort((a, b) => a.tab.lastAccessed - b.tab.lastAccessed)) {
    if (await sleepTab(tab, tabbrowser, 60000)) break;
  }
}

function limits() {
  return {
    cpuLimit: Services.prefs.getIntPref("cuqui.cpuLimit", 0),
    ramLimit: Services.prefs.getIntPref("cuqui.ramLimit", 0),
  };
}

function measurementWindow(preferred) {
  // requestProcInfo is exposed to Window, not all Gecko module globals.
  return [preferred, ...windows].find(win => {
    try {
      return win && !win.closed && win.gBrowser &&
        typeof win.ChromeUtils?.requestProcInfo === "function";
    } catch { return false; }
  });
}

async function requestProcessInfo(preferred) {
  const win = measurementWindow(preferred);
  if (!win) throw new Error("No live browser window for process information");
  // If the OS process query stalls, share that single request instead of
  // launching another query every time the settings page refreshes.
  if (!processRequest) {
    let deadline;
    processRequest = Promise.race([
      Promise.resolve().then(() => win.ChromeUtils.requestProcInfo()),
      new Promise((_, reject) => {
        deadline = setTimeout(() => reject(new Error("Gecko process information timed out")), 5000);
      }),
    ]).finally(() => {
      clearTimeout(deadline);
      processRequest = null;
    });
  }
  return processRequest;
}

async function measure(preferred) {
  let processes, partial = false;
  try {
    const info = await requestProcessInfo(preferred);
    processes = [{ ...info, type: "browser", childID: 0 }, ...(info.children ?? [])];
  } catch (error) {
    // Keep a real parent-process reading and the tab list if Gecko cannot
    // collect child-process information. Never report it as the browser total.
    const counters = measurementWindow(preferred)?.ChromeUtils ?? ChromeUtils;
    console.warn("Cuqui process sample failed; using parent counters", error);
    const memory = Number(counters.currentProcessMemoryUsage);
    let cpuTime;
    try { cpuTime = Number(counters.cpuTimeSinceProcessStart) * 1000000; } catch {}
    if (!Number.isFinite(memory) || memory <= 0) throw error;
    processes = [{
      pid: Services.appinfo.processID, type: "browser", childID: 0,
      memory, cpuTime,
    }];
    partial = true;
  }
  const now = Date.now();
  const times = new Map(processes.map(p => [p.pid, { cpuTime: p.cpuTime, childID: p.childID }]));
  let cores = 1;
  try { cores = Math.max(1, Number(Services.sysinfo.getProperty("cpucount")) || 1); } catch {}
  const rows = processCounters(processes, previous?.partial === partial ? previous : null, now, cores);
  const ram = rows.reduce((sum, row) => sum + row.ram, 0);
  const cpu = Math.min(100, rows.reduce((sum, row) => sum + (row.cpu ?? 0), 0));
  previous = { now, times, partial };
  const settings = limits();
  if (!partial && settings.ramLimit && ram > settings.ramLimit && now - lastTrim > 10000) {
    lastTrim = now;
    // Sleeping a tab should not delay or reject the performance reading.
    void trimIdleTab(now).catch(error => console.warn("Cuqui idle trim failed", error));
  }
  return { ...settings, ram: Math.round(ram), cpu: Math.round(cpu), cpuStatus, processes: rows, partial };
}

export const CuquiResources = {
  init(win) {
    windows.add(win);
    if (windows.size === 1) this.configure(limits(), win).catch(console.error);
  },
  uninit(win) {
    windows.delete(win);
    if (!windows.size) {
      clearInterval(timer);
      timer = null;
    }
  },
  read(win) {
    pending ??= measure(win).finally(() => { pending = null; });
    return pending;
  },
  async profile(win) {
    const usage = await this.read(win);
    return { ...usage, tabs: describeTabs(win, usage.processes) };
  },
  async manageTab(caller, id, action) {
    if (typeof id !== "string" || !["sleep", "terminate"].includes(action)) return { status: "invalid" };
    const entry = allTabs(caller).find(({ win, tab }) => samePrivacy(win, caller) && tabIds.get(tab) === id);
    if (!entry) return { status: "missing" };
    const { win, tab } = entry;
    const tabbrowser = win.gBrowser;
    if (tab === caller.gBrowser.selectedTab && win === caller) return { status: "protected" };
    if (tabActions.has(tab)) return { status: "busy" };
    tabActions.add(tab);
    try {
      if (action === "sleep") {
        return { status: await sleepTab(tab, tabbrowser, 0) ? "slept" : "protected" };
      }
      // Terminate closes only this tab, never its shared Gecko process. Probe
      // muted playback and child frames too; leave beforeunload prompts intact.
      if (hasProtectedMedia(tab)) return { status: "protected" };
      if (!sleeping(tab) && !await canSafelyDiscard(tab)) return { status: "protected" };
      if (win.closed || tab.closing || !Array.from(tabbrowser.tabs).includes(tab)) return { status: "missing" };
      if (hasProtectedMedia(tab) || (win === caller && tab === caller.gBrowser.selectedTab)) return { status: "protected" };
      tabbrowser.removeTab(tab, { animate: true, closeWindowWithLastTab: false });
      return { status: tab.closing || !Array.from(tabbrowser.tabs).includes(tab) ? "closed" : "close-requested" };
    } catch (error) {
      console.warn("Cuqui tab action failed", error);
      return { status: "error" };
    } finally {
      tabActions.delete(tab);
    }
  },
  async configure({ ramLimit, cpuLimit }, win) {
    if (Number.isInteger(ramLimit) && (ramLimit === 0 || (ramLimit >= 512 && ramLimit <= 65536))) {
      Services.prefs.setIntPref("cuqui.ramLimit", ramLimit);
      clearInterval(timer);
      timer = ramLimit ? setInterval(() => this.read().catch(console.error), 3000) : null;
    }
    if (Services.appinfo.OS === "WINNT" && Number.isInteger(cpuLimit) &&
        (cpuLimit === 0 || (cpuLimit >= 10 && cpuLimit <= 100))) {
      cpuStatus = "";
      try {
        if (cpuLimit || job) setCpuRate(cpuLimit, (await requestProcessInfo(win)).children);
        Services.prefs.setIntPref("cuqui.cpuLimit", cpuLimit);
      } catch (error) { cpuStatus = error.message; }
    }
    return { ...limits(), cpuStatus };
  },
};
