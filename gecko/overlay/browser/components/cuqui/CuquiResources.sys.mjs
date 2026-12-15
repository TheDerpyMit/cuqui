import { ctypes } from "resource://gre/modules/ctypes.sys.mjs";
import { setInterval, clearInterval } from "resource://gre/modules/Timer.sys.mjs";

let job;
let timer;
let pending;
let previous;
let lastTrim = 0;
let cpuStatus = "";
const windows = new Set();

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

function trimIdleTab(now) {
  const candidates = [];
  for (const win of windows) {
    if (win.closed) continue;
    for (const tab of win.gBrowser.tabs) {
      if (tab.selected || tab.pinned || tab.closing || tab.splitview || !tab.linkedPanel ||
          tab.soundPlaying || tab.hasAttribute("sharing") || tab.hasAttribute("busy") ||
          tab.hasAttribute("pending") || now - tab.lastAccessed < 60000) continue;
      candidates.push(tab);
    }
  }
  for (const tab of candidates.sort((a, b) => a.lastAccessed - b.lastAccessed)) {
    if (tab.ownerGlobal.gBrowser.discardBrowser(tab)) {
      tab.dataset.cuquiSleeping = "true";
      break;
    }
  }
}

function limits() {
  return {
    cpuLimit: Services.prefs.getIntPref("cuqui.cpuLimit", 0),
    ramLimit: Services.prefs.getIntPref("cuqui.ramLimit", 0),
  };
}

async function measure() {
  const info = await ChromeUtils.requestProcInfo();
  const now = Date.now();
  const processes = [info, ...info.children];
  const times = new Map(processes.map(p => [p.pid, p.cpuTime]));
  let elapsed = 0;
  for (const [pid, time] of times) elapsed += Math.max(0, time - (previous?.times.get(pid) ?? time));
  const cores = Services.sysinfo.getProperty("cpucount") || 1;
  const cpu = previous && now > previous.now ? Math.min(100, elapsed / ((now - previous.now) * 10000 * cores)) : 0;
  previous = { now, times };
  const ram = processes.reduce((sum, p) => sum + p.memory, 0) / 1048576;
  const settings = limits();
  if (settings.ramLimit && ram > settings.ramLimit && now - lastTrim > 10000) {
    lastTrim = now;
    trimIdleTab(now);
  }
  return { ...settings, ram: Math.round(ram), cpu: Math.round(cpu), cpuStatus };
}

export const CuquiResources = {
  init(win) {
    windows.add(win);
    if (windows.size === 1) this.configure(limits()).catch(console.error);
  },
  uninit(win) {
    windows.delete(win);
    if (!windows.size) {
      clearInterval(timer);
      timer = null;
    }
  },
  read() {
    pending ??= measure().finally(() => { pending = null; });
    return pending;
  },
  async configure({ ramLimit, cpuLimit }) {
    if (Number.isInteger(ramLimit) && (ramLimit === 0 || (ramLimit >= 512 && ramLimit <= 65536))) {
      Services.prefs.setIntPref("cuqui.ramLimit", ramLimit);
      clearInterval(timer);
      timer = ramLimit ? setInterval(() => this.read().catch(console.error), 3000) : null;
    }
    if (Services.appinfo.OS === "WINNT" && Number.isInteger(cpuLimit) &&
        (cpuLimit === 0 || (cpuLimit >= 10 && cpuLimit <= 100))) {
      cpuStatus = "";
      try {
        if (cpuLimit || job) setCpuRate(cpuLimit, (await ChromeUtils.requestProcInfo()).children);
        Services.prefs.setIntPref("cuqui.cpuLimit", cpuLimit);
      } catch (error) { cpuStatus = error.message; }
    }
    return { ...limits(), cpuStatus };
  },
};
