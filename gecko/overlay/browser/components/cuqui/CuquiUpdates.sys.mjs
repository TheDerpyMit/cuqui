/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
});

const REPOSITORY = "TheDerpyMit/cuqui";
const ASSET_NAME = /^Cuqui-Setup-win64-(\d+(?:\.\d+){1,3})-(\d+)\.(\d+)\.exe$/;
const SHA256 = /^sha256:([a-f0-9]{64})$/i;

// Installer names contain dotted numeric Gecko versions only.
function compareVersions(left, right) {
  if (!/^\d+(?:\.\d+){1,3}$/.test(right)) return Services.vc.compare(left, right);
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const delta = (a[i] ?? 0) - (b[i] ?? 0);
    if (delta) return delta;
  }
  return 0;
}

function compareUpdates(a, b) {
  return compareVersions(a.version, b.version) || a.run - b.run || a.attempt - b.attempt;
}

function findUpdate(releases, installed) {
  let latest = null;
  for (const release of releases) {
    if (release.draft || typeof release.tag_name !== "string" || !Array.isArray(release.assets)) {
      continue;
    }
    for (const asset of release.assets) {
      const match = ASSET_NAME.exec(asset.name);
      const digest = SHA256.exec(asset.digest)?.[1].toLowerCase();
      if (!match || !digest || asset.state !== "uploaded" ||
          !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 * 1024) {
        continue;
      }
      const [, version, run, attempt] = match;
      const url = `https://github.com/${REPOSITORY}/releases/download/${encodeURIComponent(release.tag_name)}/${asset.name}`;
      if (asset.browser_download_url !== url) continue;
      const update = { version, run: Number(run), attempt: Number(attempt), url, digest,
        size: asset.size, tag: release.tag_name };
      if (Number.isSafeInteger(update.run) && Number.isSafeInteger(update.attempt) &&
          compareUpdates(update, installed) > 0 && (!latest || compareUpdates(update, latest) > 0)) {
        latest = update;
      }
    }
  }
  return latest;
}

async function fetchReleases() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=100`, {
      credentials: "omit",
      redirect: "error",
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = new Error(`GitHub returned HTTP ${response.status}`);
      error.httpStatus = response.status;
      throw error;
    }
    const releases = await response.json();
    if (!Array.isArray(releases)) throw new Error("Invalid release list");
    return releases;
  } finally {
    clearTimeout(timer);
  }
}

let offeredUpdate;
let offerId = 0;
let preparedUpdate;
let busy = false;
let updateState = { status: "idle" };
const AUTO_PREF = "cuqui.autoUpdates";
const BIND_PROFILE_PREF = "cuqui.bindInstallProfile";
const BIND_PROFILE_MARKER = ".cuqui-bind-install";
const AUTO_INTERVAL_MS = 30 * 60 * 1000;
const autoWindows = new Set();
let autoStarted = false;
let profileBindChecked = false;
let autoTimer;
let automaticTransfer;
let autoBuild = {};

function normalizeDirPath(value) {
  if (typeof value !== "string") return "";
  let normalized = value.replace(/^\uFEFF/, "").trim().replace(/[\\/]+/g, "/");
  if (normalized.length > 1 && !/^[A-Za-z]:\/$/.test(normalized)) {
    normalized = normalized.replace(/\/+$/, "");
  }
  return Services.appinfo.OS === "WINNT" ? normalized.toLowerCase() : normalized;
}

function sameDirPath(left, right) {
  const a = normalizeDirPath(left);
  const b = normalizeDirPath(right);
  return Boolean(a) && a === b;
}

function findCurrentToolkitProfile(profileSvc, profD) {
  if (profileSvc.currentProfile) return profileSvc.currentProfile;
  if (typeof profileSvc.getProfileByDir === "function") {
    try {
      const matched = profileSvc.getProfileByDir(profD);
      if (matched) return matched;
    } catch {}
  }
  if (profileSvc.profiles) {
    for (const candidate of profileSvc.profiles) {
      if (sameDirPath(candidate?.rootDir?.path, profD.path)) {
        return candidate;
      }
    }
  }
  return null;
}

function automaticEnabled() {
  return Services.prefs.getBoolPref(AUTO_PREF, false);
}

function supported() {
  return Services.appinfo.OS === "WINNT" && Services.appinfo.XPCOMABI.startsWith("x86_64-");
}

function stagingPaths() {
  const workingDir = PathUtils.join(Services.dirsvc.get("ProfLD", Ci.nsIFile).path, "cuqui-pending-update");
  return {
    workingDir,
    installer: PathUtils.join(workingDir, "Cuqui-Setup.exe"),
    record: PathUtils.join(workingDir, "release.json"),
  };
}

async function clearStaging(paths = stagingPaths()) {
  // Only remove our fixed, profile-local filenames. Never trust a path in
  // release metadata or a saved record.
  await IOUtils.remove(paths.record, { ignoreAbsent: true }).catch(() => {});
  await IOUtils.remove(paths.installer, { ignoreAbsent: true }).catch(() => {});
}

function sameRelease(record, update) {
  return record?.version === update.version && record.run === update.run &&
    record.attempt === update.attempt && record.tag === update.tag &&
    record.size === update.size && record.digest === update.digest;
}

async function verifyInstaller(update) {
  const file = await IOUtils.stat(update.installer);
  if (file.size !== update.size ||
      (await IOUtils.computeHexDigest(update.installer, "sha256")).toLowerCase() !== update.digest) {
    throw new Error("The installer did not match the GitHub release checksum");
  }
}

async function restoreStaged(update, portable) {
  const paths = stagingPaths();
  if (!await IOUtils.exists(paths.record)) return null;
  try {
    // The record is just a cache hint. Revalidate against a fresh GitHub
    // response before treating a prior-session installer as executable.
    if (!sameRelease(await IOUtils.readJSON(paths.record), update)) {
      await clearStaging(paths);
      return null;
    }
    const staged = { ...update, ...paths, portable, restored: true };
    await verifyInstaller(staged);
    return staged;
  } catch (error) {
    console.warn("Cuqui discarded an invalid staged update", error);
    await clearStaging(paths);
    return null;
  }
}

function scheduleAutomatic(delay, startup = false, retries = 10) {
  clearTimeout(autoTimer);
  autoTimer = undefined;
  if (!supported() || !automaticEnabled() || !autoWindows.size) return;
  autoTimer = setTimeout(async () => {
    const win = Array.from(autoWindows).find(candidate => !candidate.closed);
    if (!win || !automaticEnabled()) return;
    // Only retry during startup. Never restart an established browsing session.
    if (startup && busy && retries > 0) {
      scheduleAutomatic(1000, true, retries - 1);
      return;
    }
    try {
      await CuquiUpdates.checkAutomatically(win, autoBuild, startup);
    } catch (error) {
      console.warn("Cuqui automatic update check failed", error);
    } finally {
      scheduleAutomatic(AUTO_INTERVAL_MS);
    }
  }, delay);
}

function publish(status, details = {}) {
  updateState = { status, ...details };
  return { ...updateState };
}

function metadata(update) {
  return { tag: update.tag, version: update.version, totalBytes: update.size };
}

function ready(update) {
  return publish("ready", {
    ...metadata(update), downloadedBytes: update.size, portable: update.portable,
  });
}

export const CuquiUpdates = {
  // A process-wide snapshot survives closing the settings tab or selecting
  // another category. Only display metadata is shared with the settings page.
  getState() {
    return { ...updateState, automatic: supported() && automaticEnabled() };
  },

  async bindUpdatedInstallProfile() {
    if (profileBindChecked || Services.env?.exists("CUQUI_SMOKE_TEST_OUT")) {
      return false;
    }
    profileBindChecked = true;
    const profD = Services.dirsvc.get("ProfD", Ci.nsIFile);
    const appDir = Services.dirsvc.get("GreBinD", Ci.nsIFile).path;
    const markerPath = PathUtils.join(profD.path, BIND_PROFILE_MARKER);
    const hasMarker = await IOUtils.exists(markerPath);
    const prefFlag = Services.prefs.getBoolPref(BIND_PROFILE_PREF, false);
    if (!hasMarker && !prefFlag) {
      return false;
    }
    if (hasMarker) {
      const markerTarget = (await IOUtils.readUTF8(markerPath)).replace(/^\uFEFF/, "").trim();
      // Leave the marker and pref intact if another installation opened this
      // profile before the newly updated installation launched.
      if (markerTarget && !sameDirPath(markerTarget, appDir)) {
        return false;
      }
    }
    const cleanup = async () => {
      if (prefFlag) {
        try {
          Services.prefs.clearUserPref(BIND_PROFILE_PREF);
        } catch {}
      }
      if (hasMarker) {
        await IOUtils.remove(markerPath, { ignoreAbsent: true }).catch(() => {});
      }
    };
    const profileSvc = Cc["@mozilla.org/toolkit/profile-service;1"]?.getService(
      Ci.nsIToolkitProfileService
    );
    const targetProfile = profileSvc ? findCurrentToolkitProfile(profileSvc, profD) : null;
    if (!targetProfile) {
      await cleanup();
      return false;
    }
    let currentDefault = null;
    try {
      currentDefault = profileSvc.defaultProfile;
    } catch {}
    const alreadyDefault = Boolean(
      currentDefault &&
      (currentDefault === targetProfile ||
        sameDirPath(currentDefault.rootDir?.path, targetProfile.rootDir?.path))
    );
    if (!alreadyDefault) {
      // Launching an updated install with -profile bypasses Gecko's dedicated
      // profile binding in profiles.ini/installs.ini. Persist the default now
      // so later launches (including -purgecaches) keep this profile.
      profileSvc.defaultProfile = targetProfile;
      if (typeof profileSvc.asyncFlush === "function") {
        await profileSvc.asyncFlush();
      } else {
        profileSvc.flush();
      }
    }
    await cleanup();
    return !alreadyDefault;
  },

  init(win, build) {
    if (!supported() || !win.gBrowser ||
        (win.browsingContext?.usePrivateBrowsing ??
          win.gBrowser.selectedBrowser?.browsingContext?.usePrivateBrowsing) !== false) return;
    autoWindows.add(win);
    autoBuild = build;
    if (!autoStarted) {
      autoStarted = true;
      // Only a completely new browser process may install a restored update
      // automatically. A download completed by this process waits for restart.
      scheduleAutomatic(2000, true);
    } else if (!autoTimer) {
      scheduleAutomatic(2000);
    }
  },

  uninit(win) {
    autoWindows.delete(win);
    if (!autoWindows.size) {
      clearTimeout(autoTimer);
      autoTimer = undefined;
    }
  },

  setAutomatic(enabled, win, build) {
    if (typeof enabled !== "boolean" || !supported()) return this.getState();
    Services.prefs.setBoolPref(AUTO_PREF, enabled);
    if (!enabled && automaticTransfer) {
      automaticTransfer.cancelled = true;
      automaticTransfer.download?.cancel().catch(error => console.warn("Update cancellation failed", error));
    }
    this.init(win, build);
    // Enabling while browsing must never launch an installer immediately.
    scheduleAutomatic(1000);
    return this.getState();
  },

  async checkAutomatically(win, build, startup = false) {
    if (!supported() || !automaticEnabled() || win.closed || busy) return;
    const result = await this.prepare(build, !startup);
    if (!automaticEnabled() || win.closed) return;
    if (startup && result.status === "ready" && preparedUpdate?.restored) {
      await this.install(win, true);
    } else if (result.status === "available") {
      await this.download(result.offer, true);
    }
  },

  async prepare(build = {}, refreshReady = false) {
    if (!supported()) {
      return publish("unsupported");
    }
    if (busy) return { status: "busy" };
    if (preparedUpdate && !refreshReady) return ready(preparedUpdate);
    const previousReady = preparedUpdate;

    busy = true;
    offeredUpdate = null;
    publish("checking");
    try {
      const appDir = Services.dirsvc.get("GreBinD", Ci.nsIFile).path;
      const marker = PathUtils.join(appDir, "cuqui-release.json");
      const installed = { version: Services.appinfo.platformVersion ?? Services.appinfo.version, run: 0, attempt: 0 };
      if (await IOUtils.exists(marker)) {
        const stamp = await IOUtils.readJSON(marker);
        if (/^\d+(?:\.\d+){1,3}$/.test(stamp?.version) && compareVersions(stamp.version, installed.version) === 0 &&
            Number.isSafeInteger(stamp.run) &&
            Number.isSafeInteger(stamp.attempt) && stamp.run > 0 && stamp.attempt > 0) {
          installed.run = stamp.run;
          installed.attempt = stamp.attempt;
        }
      }
      const portable = installed.run === 0;
      // Portable ZIPs have no installer marker. Only release workflow runs
      // share the sequence used by published Windows installer names.
      if (build.engine === installed.version && build.releaseRun > 0) {
        installed.run = build.releaseRun;
        installed.attempt = build.attempt;
      }
      const update = findUpdate(await fetchReleases(), installed);
      if (!update) {
        preparedUpdate = null;
        await clearStaging();
        return publish("current");
      }

      if (previousReady && sameRelease(previousReady, update)) return ready(previousReady);
      preparedUpdate = null;
      preparedUpdate = await restoreStaged(update, portable);
      if (preparedUpdate) return ready(preparedUpdate);

      offeredUpdate = { ...update, portable };
      return publish("available", { ...metadata(update), offer: ++offerId, portable });
    } catch (error) {
      if (preparedUpdate && previousReady === preparedUpdate) return ready(preparedUpdate);
      return publish("error", { phase: "checking", httpStatus: error?.httpStatus });
    } finally {
      busy = false;
    }
  },

  async download(offer, automatic = false) {
    if (busy) return { status: "busy" };
    if (!offeredUpdate || offer !== offerId) return { ...updateState };
    const update = offeredUpdate;
    offeredUpdate = null;
    busy = true;
    publish("downloading", { ...metadata(update), downloadedBytes: 0 });
    const transfer = automatic ? (automaticTransfer = { cancelled: false }) : null;
    const checkCancelled = () => {
      if (transfer?.cancelled) throw new Error("Automatic download cancelled");
    };
    let paths;
    try {
      paths = stagingPaths();
      await IOUtils.makeDirectory(paths.workingDir, { ignoreExisting: true });
      await clearStaging(paths);
      const installer = paths.installer;
      // Use the same private download as Downloads.fetch, with access to its
      // byte counters. Do not add it to the user's downloads list or history.
      const download = await lazy.Downloads.createDownload({ source: update.url, target: installer });
      if (transfer) transfer.download = download;
      checkCancelled();
      download.source.isPrivate = true;
      const progress = () => {
        const downloadedBytes = Math.max(0, Math.min(update.size, Number(download.currentBytes) || 0));
        const bytesPerSecond = Math.max(0, Number(download.speed) || 0);
        publish("downloading", { ...metadata(update), downloadedBytes, bytesPerSecond });
      };
      download.onchange = progress;
      progress();
      try {
        await download.start();
      } finally {
        download.onchange = null;
      }

      checkCancelled();
      publish("verifying", { ...metadata(update), downloadedBytes: update.size });
      await verifyInstaller({ ...update, installer });
      checkCancelled();
      // Commit the record last. An interrupted or unverified download is
      // never considered ready on a later launch.
      await IOUtils.writeJSON(paths.record, {
        version: update.version, run: update.run, attempt: update.attempt,
        tag: update.tag, size: update.size, digest: update.digest,
      });
      checkCancelled();
      preparedUpdate = { ...update, ...paths, restored: false };
      return ready(preparedUpdate);
    } catch (error) {
      const phase = updateState.status;
      if (transfer?.cancelled) {
        if (paths) await clearStaging(paths);
        offeredUpdate = update;
        return publish("available", { ...metadata(update), offer: ++offerId, portable: update.portable });
      }
      console.error("Cuqui update download failed", error);
      if (paths) await clearStaging(paths);
      return publish("error", { phase, httpStatus: error?.httpStatus });
    } finally {
      if (transfer) automaticTransfer = null;
      busy = false;
    }
  },

  async install(win, automatic = false) {
    if (!preparedUpdate || busy) return { status: busy ? "busy" : "error" };
    if (automatic && (!automaticEnabled() || !preparedUpdate.restored)) return ready(preparedUpdate);
    if (!win?.canQuitApplication("restart", "menuitem")) {
      return ready(preparedUpdate);
    }

    const update = preparedUpdate;
    busy = true;
    publish("rechecking", { ...metadata(update), downloadedBytes: update.size });
    try {
      // Verify again before handing off to Windows in case the staged file changed.
      await verifyInstaller(update);
      if (automatic && !automaticEnabled()) {
        busy = false;
        return ready(update);
      }
      const file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      file.initWithPath(update.installer);
      const process = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
      process.init(file);
      const args = ["/SP-", "/SILENT", "/NORESTART", `/CUQUIUPDATEPID=${Services.appinfo.processID}`,
        `/CUQUIPROFILE=${Services.dirsvc.get("ProfD", Ci.nsIFile).path}`];
      // Consume the pending record before launching so a failed installer
      // cannot create an endless automatic restart loop.
      await IOUtils.remove(update.record, { ignoreAbsent: true });
      if (automatic && !automaticEnabled()) {
        await IOUtils.writeJSON(update.record, {
          version: update.version, run: update.run, attempt: update.attempt,
          tag: update.tag, size: update.size, digest: update.digest,
        });
        busy = false;
        return ready(update);
      }
      // Inno Setup owns the real installation progress after Cuqui exits.
      const state = publish("installing", metadata(update));
      process.runwAsync(args, args.length, () => {
        busy = false;
        clearStaging(update).catch(() => {});
        // This callback only runs if this browser process has not shut down.
        if (updateState.status === "installing") publish("error", { phase: "installing" });
      });
      preparedUpdate = null;
      Services.prefs.setBoolPref("browser.sessionstore.resume_session_once", true);
      Services.prefs.setBoolPref(BIND_PROFILE_PREF, true);
      Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit);
      return state;
    } catch (error) {
      const phase = updateState.status;
      console.error("Cuqui could not launch the installer", error);
      preparedUpdate = null;
      busy = false;
      await clearStaging(update);
      return publish("error", { phase });
    }
  },
};
