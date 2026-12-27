import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiUpdates.sys.mjs", import.meta.url), "utf8");
const findUpdate = vm.runInNewContext(
  source.slice(source.indexOf("const REPOSITORY"), source.indexOf("async function fetchReleases")) + "\nfindUpdate",
  { Services: { vc: { compare(a, b) {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const difference = (x[i] ?? 0) - (y[i] ?? 0);
      if (difference) return difference;
    }
    return 0;
  } } } },
);
const tag = "v0.1.0-alpha";
const release = (version, run, attempt, patch = {}) => {
  const name = `Cuqui-Setup-win64-${version}-${run}.${attempt}.exe`;
  return { tag_name: tag, prerelease: true, draft: false, assets: [{
    name, digest: "sha256:" + "a".repeat(64), state: "uploaded", size: 90 * 1024 * 1024,
    browser_download_url: `https://github.com/TheDerpyMit/cuqui/releases/download/${tag}/${name}`,
    ...patch,
  }] };
};
const installed = {version:"162.0.1",run:10,attempt:1};

test("Windows alpha updater orders by Gecko version, build run and attempt", () => {
  const result = findUpdate([
    release("161.9.0", 1000, 1), release("162.0.1", 11, 1),
    release("162.0.1", 11, 2), release("162.0.2", 1, 1),
  ], installed);
  assert.equal(result.version, "162.0.2");
  assert.equal(findUpdate([release("162.0.1", 11, 1), release("162.0.1", 11, 2)], installed).attempt, 2);
});

test("Windows alpha updater rejects equal or older builds", () => {
  assert.equal(findUpdate([release("162.0.1", 10, 1), release("162.0", 999, 1)], installed), null);
});

test("Windows alpha updater rejects invalid, incomplete or foreign installer metadata", () => {
  for (const patch of [
    {digest:null}, {digest:"sha256:bad"}, {state:"new"}, {size:0},
    {size:513*1024*1024}, {name:"other.exe"},
    {browser_download_url:"https://example.invalid/setup.exe"},
  ]) {
    assert.equal(findUpdate([release("162.0.2", 12, 1, patch)], installed), null);
  }
  assert.equal(findUpdate([{...release("162.0.2",12,1),draft:true}],installed),null);
});


function harness({
  failDigest = false,
  sourceText = source,
  disk = new Map(),
  automatic = false,
  bindPref = false,
  appDir = "/mock/GreBinD",
  profileDir = "/mock/ProfD",
  profileService = null,
  smokeTest = false,
} = {}) {
  let download, completeDownload, verifyDownload, exitInstaller;
  const removed = [], launched = [], clearedPrefs = [], releases = [release("162.0.2", 12, 1)];
  const verify = new Promise(resolve => { verifyDownload = resolve; });
  const context = {
    console: { error() {}, warn() {} }, AbortController, setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => releases }),
    Services: {
      appinfo: { OS: "WINNT", XPCOMABI: "x86_64-msvc", version: "162.0.1", processID: 42 },
      env: { exists: name => smokeTest && name === "CUQUI_SMOKE_TEST_OUT" },
      vc: { compare: (a,b) => a.localeCompare(b, undefined, { numeric: true }) },
      dirsvc: {
        get: name => ({
          path: name === "GreBinD" ? appDir : name === "ProfD" ? profileDir : "/mock/" + name,
        }),
      },
      prefs: {
        getBoolPref: (name, fallback = false) => {
          if (name === "cuqui.autoUpdates") return automatic;
          if (name === "cuqui.bindInstallProfile") return bindPref;
          return fallback;
        },
        setBoolPref: (name, value) => {
          if (name === "cuqui.autoUpdates") automatic = value;
          else {
            if (name === "cuqui.bindInstallProfile") bindPref = value;
            launched.push([name, value]);
          }
        },
        clearUserPref: name => {
          if (name === "cuqui.bindInstallProfile") bindPref = false;
          clearedPrefs.push(name);
        },
      },
      startup: { quit: () => launched.push("quit") },
    },
    Ci: { nsIFile: {}, nsIProcess: {}, nsIToolkitProfileService: {}, nsIAppStartup: {eAttemptQuit: 1} },
    Cc: {
      "@mozilla.org/file/local;1": { createInstance: () => ({ initWithPath() {} }) },
      "@mozilla.org/process/util;1": { createInstance: () => ({
        init() {}, runwAsync(args, length, observer) { launched.push([...args]); exitInstaller = observer; },
      }) },
      "@mozilla.org/toolkit/profile-service;1": { getService: () => profileService },
    },
    PathUtils: { tempDir: "/tmp", join: (...parts) => parts.join("/") },
    IOUtils: {
      exists: async path => path.endsWith("cuqui-release.json") || disk.has(path),
      readJSON: async path => path.endsWith("cuqui-release.json") ? installed : disk.get(path),
      readUTF8: async path => String(disk.get(path) ?? ""),
      makeDirectory: async () => {},
      writeJSON: async (path, record) => { disk.set(path, record); },
      stat: async () => ({ size: releases[0].assets[0].size }),
      computeHexDigest: () => verify,
      remove: async (path) => { if (disk.delete(path)) removed.push(path); },
    },
    ChromeUtils: { defineESModuleGetters(lazy) {
      lazy.Downloads = { async createDownload({source, target}) {
        assert.ok(source.startsWith("https://github.com/"));
        assert.ok(target.endsWith("Cuqui-Setup.exe"));
        download = { cancel: async () => { context.cancelled = true; completeDownload(); }, source: {}, currentBytes: 0, speed: 0, onchange: null,
          start: () => new Promise(resolve => { completeDownload = () => {
            disk.set(target, true);
            resolve();
          }; }) };
        return download;
      } };
    } },
  };
  const code = sourceText.replace(/^import .*?;\r?\n/m, "").replace("export const CuquiUpdates", "const CuquiUpdates");
  const api = vm.runInNewContext(code + "\nCuquiUpdates", context);
  const waitUntil = async status => {
    for (let i = 0; i < 50; i++) {
      if (api.getState().status === status) return;
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.fail("Expected " + status + ", got " + api.getState().status);
  };
  return { context, api, waitUntil, removed, launched, clearedPrefs, releases, disk,
    isBindPrefSet: () => bindPref,
    progress(bytes, speed) {
      assert.equal(download.source.isPrivate, true);
      download.currentBytes = bytes;
      download.speed = speed;
      download.onchange();
    },
    finishDownload() { completeDownload(); },
    finishVerification() { verifyDownload((failDigest ? "b" : "a").repeat(64)); },
    finishInstaller() { exitInstaller(); },
  };
}

test("updater harness loads source with both LF and CRLF line endings", () => {
  for (const ending of ["\n", "\r\n"]) {
    const h = harness({ sourceText: source.replace(/\r?\n/g, ending) });
    assert.equal(h.api.getState().status, "idle");
  }
});

test("download status reflects real byte counts, persists across callers, and verifies before becoming ready", async () => {
  const h = harness();
  assert.equal(h.api.getState().status, "idle");
  const check = h.api.prepare();
  assert.equal(h.api.getState().status, "checking");
  const result = await check;
  assert.equal(result.status, "available");
  const promise = h.api.download(result.offer);
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await h.api.prepare()).status, "busy");
  h.progress(45 * 1024 * 1024, 3 * 1024 * 1024);
  const snapshot = h.api.getState();
  assert.equal(snapshot.status, "downloading");
  assert.equal(snapshot.downloadedBytes, 45 * 1024 * 1024);
  assert.equal(snapshot.totalBytes, 90 * 1024 * 1024);
  assert.equal(snapshot.bytesPerSecond, 3 * 1024 * 1024);
  snapshot.downloadedBytes = 0;
  assert.equal(h.api.getState().downloadedBytes, 45 * 1024 * 1024);
  assert.ok(!("url" in snapshot) && !("installer" in snapshot) && !("digest" in snapshot));
  h.finishDownload();
  await h.waitUntil("verifying");
  assert.equal((await h.api.install({ canQuitApplication: () => true })).status, "busy");
  h.finishVerification();
  assert.equal((await promise).status, "ready");
  assert.equal((await h.api.prepare()).status, "ready");
  assert.equal((await h.api.install({ canQuitApplication: () => false })).status, "ready");
  const install = h.api.install({ canQuitApplication: () => true });
  assert.equal(h.api.getState().status, "rechecking");
  assert.equal((await install).status, "installing");
  assert.equal(h.api.getState().status, "installing");
  assert.ok(h.launched[0].includes("/SILENT"));
  assert.ok(h.launched.includes("quit"));
  h.finishInstaller();
  assert.equal(h.api.getState().status, "error");
});

test("failed digest reports the verification phase and removes the untrusted installer", async () => {
  const h = harness({ failDigest: true });
  const check = h.api.prepare();
  assert.equal(h.api.getState().status, "checking");
  const result = await check;
  assert.equal(result.status, "available");
  const promise = h.api.download(result.offer);
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  h.finishDownload();
  await h.waitUntil("verifying");
  h.finishVerification();
  assert.equal((await promise).status, "error");
  assert.equal(h.api.getState().phase, "verifying");
  assert.equal(h.removed.length, 1);
  assert.equal((await h.api.install({ canQuitApplication: () => true })).status, "error");
});

test("no available upgrade finishes the check without a download", async () => {
  const h = harness();
  h.releases.length = 0;
  assert.equal((await h.api.prepare()).status, "current");
  assert.equal(h.api.getState().status, "current");
});

test("matching Windows release uses the Gecko platform version and skips download", async () => {
  const h = harness();
  h.context.Services.appinfo.platformVersion = "162.0.1";
  h.context.Services.appinfo.version = "0.1.0";
  delete h.context.Services.vc;
  h.releases[0] = release("162.0.1", 10, 1);
  h.context.IOUtils.makeDirectory = () => assert.fail("unexpected download");
  assert.equal((await h.api.prepare()).status, "current");
});

test("portable release compares its embedded run even without an installer marker", async () => {
  const h = harness();
  h.context.IOUtils.exists = async () => false;
  h.releases[0] = release("162.0.1", 27, 2);
  const result = await h.api.prepare({ engine: "162.0.1", releaseRun: 27, attempt: 2 });
  assert.equal(result.status, "current");
});

test("failed checks never confirm the installed release and can be retried", async () => {
  const h = harness();
  const fetch = h.context.fetch;
  h.context.fetch = async () => ({ ok: false, status: 429 });
  const result = await h.api.prepare();
  assert.equal(result.status, "error");
  assert.equal(result.phase, "checking");
  assert.equal(result.httpStatus, 429);
  h.context.fetch = fetch;
  h.releases[0] = release("162.0.1", 10, 1);
  assert.equal((await h.api.prepare()).status, "current");
});

test("checking and stale approvals never stage or launch an installer", async () => {
  const h = harness();
  let staged = 0;
  h.context.IOUtils.makeDirectory = async () => { staged++; };
  const first = await h.api.prepare();
  const second = await h.api.prepare();
  assert.equal(second.status, "available");
  assert.notEqual(first.offer, second.offer);
  await h.api.download(first.offer);
  assert.equal(staged, 0);
  assert.equal(h.launched.length, 0);
  assert.equal(h.api.getState().status, "available");
});

async function completeAutomaticDownload(h) {
  const win = { closed: false, canQuitApplication: () => true };
  const pending = h.api.checkAutomatically(win, {}, false);
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  h.finishDownload();
  await h.waitUntil("verifying");
  h.finishVerification();
  await pending;
  return win;
}

test("automatic mode stages a verified release, then installs only on a new startup", async () => {
  const h = harness({ automatic: true });
  const win = await completeAutomaticDownload(h);
  assert.equal(h.api.getState().status, "ready");
  assert.equal(h.launched.length, 0);
  assert.ok([...h.disk.keys()].some(path => path.endsWith("release.json")));
  await h.api.checkAutomatically(win, {}, true);
  assert.equal(h.launched.length, 0, "a same-process download must not auto-restart");

  // The next process has no in-memory preparedUpdate. It revalidates the
  // cached record against GitHub and hashes the existing installer.
  const next = harness({ automatic: true, disk: h.disk });
  next.finishVerification();
  await next.api.checkAutomatically(win, {}, true);
  assert.equal(next.api.getState().status, "installing");
  assert.ok(next.launched.includes("quit"));
  assert.ok(next.launched[0].includes("/SILENT"));
  assert.ok(![...next.disk.keys()].some(path => path.endsWith("release.json")));
});

test("disabled automatic updates and background checks never install a cached release", async () => {
  const first = harness({ automatic: true });
  const win = await completeAutomaticDownload(first);
  const off = harness({ automatic: false, disk: first.disk });
  await off.api.checkAutomatically(win, {}, true);
  assert.equal(off.api.getState().status, "idle");
  assert.equal(off.launched.length, 0);
  const later = harness({ automatic: true, disk: first.disk });
  later.finishVerification();
  await later.api.checkAutomatically(win, {}, false);
  assert.equal(later.api.getState().status, "ready");
  assert.equal(later.launched.length, 0);
});

test("startup refuses altered records, corrupt installers and unavailable release metadata", async () => {
  const first = harness({ automatic: true });
  const win = await completeAutomaticDownload(first);
  const offline = harness({ automatic: true, disk: new Map(first.disk) });
  offline.context.fetch = async () => { throw Error("offline"); };
  await offline.api.checkAutomatically(win, {}, true);
  assert.equal(offline.api.getState().status, "error");
  assert.equal(offline.launched.length, 0);
  assert.equal(offline.disk.size, first.disk.size);
  const badRecord = new Map(first.disk);
  const marker = [...badRecord.keys()].find(path => path.endsWith("release.json"));
  badRecord.set(marker, { ...badRecord.get(marker), digest: "b".repeat(64), installer: "/outside.exe" });
  const bad = harness({ automatic: true, disk: badRecord });
  assert.equal((await bad.api.prepare()).status, "available");
  assert.equal(bad.launched.length, 0);
  assert.ok(!bad.disk.has(marker));
  const corrupt = harness({ automatic: true, disk: new Map(first.disk), failDigest: true });
  corrupt.finishVerification();
  assert.equal((await corrupt.api.prepare()).status, "available");
  assert.equal(corrupt.launched.length, 0);
});

test("periodic checks replace a staged update if a newer release appears", async () => {
  const h = harness({ automatic: true });
  const win = await completeAutomaticDownload(h);
  h.releases[0] = release("162.0.3", 13, 1);
  const check = h.api.checkAutomatically(win, {}, false);
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  h.finishDownload();
  await check;
  assert.equal(h.api.getState().version, "162.0.3");
  assert.equal(h.api.getState().status, "ready");
  assert.equal(h.launched.length, 0);
});

test("an opt-out during startup verification prevents installation", async () => {
  const first = harness({ automatic: true });
  const win = await completeAutomaticDownload(first);
  const next = harness({ automatic: true, disk: first.disk });
  const check = next.api.checkAutomatically(win, {}, true);
  await new Promise(resolve => setImmediate(resolve));
  next.context.Services.prefs.setBoolPref("cuqui.autoUpdates", false);
  next.finishVerification();
  await check;
  assert.equal(next.launched.length, 0);
  assert.equal(next.api.getState().automatic, false);
});

test("startup retries a busy check and installs a prior-session download", async () => {
  const first = harness({ automatic: true });
  const win = await completeAutomaticDownload(first);
  const h = harness({ automatic: true, disk: first.disk });
  const timers = new Map();
  h.context.setTimeout = (fn, delay) => { timers.set(delay, fn); return delay; };
  h.context.clearTimeout = id => timers.delete(id);
  Object.assign(win, { gBrowser: {}, browsingContext: { usePrivateBrowsing: false } });
  h.api.init(win, {});
  const manual = h.api.prepare();
  await timers.get(2000)();
  h.finishVerification();
  await manual;
  await timers.get(1000)();
  assert.ok(h.launched.includes("quit"));
  h.api.uninit(win);
});

test("opting out cancels background transfer and keeps manual approval available", async () => {
  const h = harness({ automatic: true });
  const win = { closed: false };
  const pending = h.api.checkAutomatically(win, {});
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  h.api.setAutomatic(false, win, {});
  await pending;
  assert.equal(h.context.cancelled, true);
  assert.equal(h.api.getState().status, "available");
  assert.equal(h.disk.size, 0);
});

test("install marks the profile for binding on next startup", async () => {
  const h = harness();
  const available = await h.api.prepare();
  const download = h.api.download(available.offer);
  await h.waitUntil("downloading");
  await new Promise(resolve => setImmediate(resolve));
  h.finishDownload();
  await h.waitUntil("verifying");
  h.finishVerification();
  await download;
  assert.equal((await h.api.install({ canQuitApplication: () => true })).status, "installing");
  assert.equal(h.isBindPrefSet(), true);
  assert.ok(h.launched.some(entry => Array.isArray(entry) && entry[0] === "cuqui.bindInstallProfile" && entry[1] === true));
});

test("bindUpdatedInstallProfile binds the current profile from the installer marker and cleans up", async () => {
  const appDir = "C:\\Users\\Mit\\AppData\\Local\\Programs\\Cuqui Browser";
  const profileDir = "C:\\Users\\Mit\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\abc.default-release";
  const markerPath = `${profileDir}/.cuqui-bind-install`;
  const disk = new Map([[markerPath, "\uFEFFc:/Users/Mit/AppData/Local/Programs/Cuqui Browser\\\r\n"]]);
  const profile = { rootDir: { path: profileDir } };
  let flushed = 0;
  const profileService = {
    currentProfile: profile,
    defaultProfile: null,
    async asyncFlush() { flushed++; },
  };
  const h = harness({ disk, appDir, profileDir, profileService });
  assert.equal(await h.api.bindUpdatedInstallProfile(), true);
  assert.equal(profileService.defaultProfile, profile);
  assert.equal(flushed, 1);
  assert.equal(disk.has(markerPath), false);
  assert.equal(await h.api.bindUpdatedInstallProfile(), false);
  assert.equal(flushed, 1);
});

test("bindUpdatedInstallProfile binds from pref fallback and resolves via getProfileByDir", async () => {
  const profileDir = "C:\\Users\\Mit\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\abc.default-release";
  const profile = { rootDir: { path: profileDir } };
  const other = { rootDir: { path: "C:\\Users\\Mit\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\blank.default-release" } };
  let flushed = 0;
  const profileService = {
    currentProfile: null,
    defaultProfile: other,
    getProfileByDir(dir) { return dir.path === profileDir ? profile : null; },
    flush() { flushed++; },
  };
  const h = harness({ bindPref: true, profileDir, profileService });
  assert.equal(await h.api.bindUpdatedInstallProfile(), true);
  assert.equal(profileService.defaultProfile, profile);
  assert.equal(flushed, 1);
  assert.equal(h.isBindPrefSet(), false);
  assert.deepEqual(h.clearedPrefs, ["cuqui.bindInstallProfile"]);
});

test("bindUpdatedInstallProfile leaves marker and pref intact when launched from a different install folder", async () => {
  const profileDir = "C:\\Users\\Mit\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\abc.default-release";
  const markerPath = `${profileDir}/.cuqui-bind-install`;
  const disk = new Map([[markerPath, "C:\\Users\\Mit\\AppData\\Local\\Programs\\Cuqui Browser\r\n"]]);
  const profile = { rootDir: { path: profileDir } };
  let flushed = 0;
  const profileService = {
    currentProfile: profile,
    defaultProfile: null,
    async asyncFlush() { flushed++; },
  };
  const h = harness({
    disk,
    bindPref: true,
    appDir: "D:\\Downloads\\Cuqui-Browser-win64\\cuqui",
    profileDir,
    profileService,
  });
  assert.equal(await h.api.bindUpdatedInstallProfile(), false);
  assert.equal(profileService.defaultProfile, null);
  assert.equal(flushed, 0);
  assert.equal(disk.has(markerPath), true);
  assert.equal(h.isBindPrefSet(), true);
});

test("bindUpdatedInstallProfile skips flushing when already default and skips during smoke tests", async () => {
  const appDir = "C:\\Users\\Mit\\AppData\\Local\\Programs\\Cuqui Browser";
  const profileDir = "C:\\Users\\Mit\\AppData\\Roaming\\Mozilla\\Firefox\\Profiles\\abc.default-release";
  const markerPath = `${profileDir}/.cuqui-bind-install`;
  const disk = new Map([[markerPath, appDir]]);
  const profile = { rootDir: { path: profileDir } };
  let flushed = 0;
  const profileService = {
    currentProfile: profile,
    defaultProfile: { rootDir: { path: profileDir.toUpperCase() } },
    async asyncFlush() { flushed++; },
  };
  const h = harness({ disk, bindPref: true, appDir, profileDir, profileService });
  assert.equal(await h.api.bindUpdatedInstallProfile(), false);
  assert.equal(flushed, 0);
  assert.equal(disk.has(markerPath), false);
  assert.equal(h.isBindPrefSet(), false);

  const smokeDisk = new Map([[markerPath, appDir]]);
  const smoke = harness({
    disk: smokeDisk,
    bindPref: true,
    smokeTest: true,
    appDir,
    profileDir,
    profileService: { currentProfile: profile, defaultProfile: null, async asyncFlush() { flushed++; } },
  });
  assert.equal(await smoke.api.bindUpdatedInstallProfile(), false);
  assert.equal(flushed, 0);
  assert.equal(smokeDisk.has(markerPath), true);
});

