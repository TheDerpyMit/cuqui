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
    return { ...updateState };
  },

  async prepare(build = {}) {
    if (Services.appinfo.OS !== "WINNT" || !Services.appinfo.XPCOMABI.startsWith("x86_64-")) {
      return publish("unsupported");
    }
    if (busy) return { status: "busy" };
    if (preparedUpdate) return ready(preparedUpdate);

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
      if (!update) return publish("current");

      offeredUpdate = { ...update, portable };
      return publish("available", { ...metadata(update), offer: ++offerId, portable });
    } catch (error) {
      return publish("error", { phase: "checking", httpStatus: error?.httpStatus });
    } finally {
      busy = false;
    }
  },

  async download(offer) {
    if (busy) return { status: "busy" };
    if (!offeredUpdate || offer !== offerId) return { ...updateState };
    const update = offeredUpdate;
    offeredUpdate = null;
    busy = true;
    publish("downloading", { ...metadata(update), downloadedBytes: 0 });
    let workingDir;
    try {
      workingDir = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "cuqui-update");
      const installer = PathUtils.join(workingDir, "Cuqui-Setup.exe");
      // Use the same private download as Downloads.fetch, with access to its
      // byte counters. Do not add it to the user's downloads list or history.
      const download = await lazy.Downloads.createDownload({ source: update.url, target: installer });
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

      publish("verifying", { ...metadata(update), downloadedBytes: update.size });
      const file = await IOUtils.stat(installer);
      if (file.size !== update.size ||
          (await IOUtils.computeHexDigest(installer, "sha256")).toLowerCase() !== update.digest) {
        throw new Error("The installer did not match the GitHub release checksum");
      }
      preparedUpdate = { ...update, installer, workingDir };
      return ready(preparedUpdate);
    } catch (error) {
      const phase = updateState.status;
      console.error("Cuqui update download failed", error);
      if (workingDir) await IOUtils.remove(workingDir, { recursive: true }).catch(() => {});
      return publish("error", { phase, httpStatus: error?.httpStatus });
    } finally {
      busy = false;
    }
  },

  async install(win) {
    if (!preparedUpdate || busy) return { status: busy ? "busy" : "error" };
    if (!win?.canQuitApplication("restart", "menuitem")) {
      return ready(preparedUpdate);
    }

    const update = preparedUpdate;
    busy = true;
    publish("rechecking", { ...metadata(update), downloadedBytes: update.size });
    try {
      // Verify again before handing off to Windows in case the staged file changed.
      if ((await IOUtils.computeHexDigest(update.installer, "sha256")).toLowerCase() !== update.digest) {
        throw new Error("The staged installer failed verification");
      }
      const file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      file.initWithPath(update.installer);
      const process = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
      process.init(file);
      const args = ["/SP-", "/SILENT", "/NORESTART", `/CUQUIUPDATEPID=${Services.appinfo.processID}`,
        `/CUQUIPROFILE=${Services.dirsvc.get("ProfD", Ci.nsIFile).path}`];
      // Inno Setup owns the real installation progress after Cuqui exits.
      const state = publish("installing", metadata(update));
      process.runwAsync(args, args.length, () => {
        busy = false;
        IOUtils.remove(update.workingDir, { recursive: true }).catch(() => {});
        // This callback only runs if this browser process has not shut down.
        if (updateState.status === "installing") publish("error", { phase: "installing" });
      });
      preparedUpdate = null;
      Services.prefs.setBoolPref("browser.sessionstore.resume_session_once", true);
      Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit);
      return state;
    } catch (error) {
      const phase = updateState.status;
      console.error("Cuqui could not launch the installer", error);
      preparedUpdate = null;
      busy = false;
      await IOUtils.remove(update.workingDir, { recursive: true }).catch(() => {});
      return publish("error", { phase });
    }
  },
};
