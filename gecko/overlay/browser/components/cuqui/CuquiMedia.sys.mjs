/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { setTimeout, clearTimeout } from "resource://gre/modules/Timer.sys.mjs";

let registered = false;
const PROBE_TIMEOUT_MS = 3000;
const FLUSH_TIMEOUT_MS = 5000;

// Intentionally no receiveMessage handler: the web process cannot invoke
// privileged parent operations. The parent only issues a read-only playback query.
export class CuquiMediaParent extends JSWindowActorParent {}

function reject(report, reason, error) {
  report?.(reason, error === undefined ? undefined : String(error));
  return false;
}

export function hasProtectedMedia(tab, report) {
  if (!tab) {
    report?.("missing-tab");
    return true;
  }
  try {
    if (tab.soundPlaying || tab.pictureinpicture ||
        ["soundplaying", "pictureinpicture", "sharing", "activemedia-blocked"]
          .some(attribute => tab.hasAttribute(attribute))) {
      report?.("active-media-attribute");
      return true;
    }
    const context = tab.linkedBrowser?.browsingContext;
    const controller = context?.mediaController;
    if (controller?.isPlaying || controller?.isAudible ||
        controller?.playbackState === "playing") {
      report?.("active-media-controller");
      return true;
    }
    if (context?.currentWindowGlobal?.hasActivePeerConnections()) {
      report?.("active-peer-connection");
      return true;
    }
    return false;
  } catch (error) {
    // If the browser is transitioning, do not unload it.
    report?.("media-state-error", String(error));
    return true;
  }
}

export function initMediaProtection() {
  if (registered) return;
  ChromeUtils.registerWindowActor("CuquiMedia", {
    parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs" },
    child: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMediaChild.sys.mjs" },
    allFrames: true,
    // Required by Gecko for actors in untrusted web/file content processes.
    // The child only inspects playback state and returns a boolean.
    safeForUntrustedWebProcess: true,
  });
  registered = true;
}

function withDeadline(promise, timeout, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), timeout);
    }),
  ]).finally(() => clearTimeout(timer));
}

function collectFrames(context) {
  const frames = [];
  function collect(frame) {
    frames.push([frame, frame.currentWindowGlobal]);
    for (const child of frame.children) collect(child);
  }
  collect(context);
  return frames;
}

// Check every current frame, including muted/silent videos that don't show a
// speaker icon. Missing, navigating, or unresponsive frames are protected.
export async function canSafelyDiscard(tab, report) {
  if (hasProtectedMedia(tab, report)) return false;
  try {
    const browser = tab.linkedBrowser;
    const context = browser?.browsingContext;
    if (!context || !browser.isRemoteBrowser) return reject(report, "non-remote-browser");

    initMediaProtection();
    const frames = collectFrames(context);
    if (frames.some(([, global]) => !global || global.isClosed || global.isCurrentGlobal === false)) {
      return reject(report, "missing-or-stale-window-global");
    }
    const replies = await withDeadline(Promise.all(frames.map(([, global]) =>
      global.getActor("CuquiMedia").sendQuery("CuquiMedia:IsPlaying")
    )), PROBE_TIMEOUT_MS, "media actor response timed out");
    if (replies.some(value => value !== false)) {
      return reject(report, "media-probe-protected");
    }
    if (hasProtectedMedia(tab, report)) return false;
    const currentFrames = collectFrames(context);
    if (browser !== tab.linkedBrowser || context !== browser.browsingContext ||
        currentFrames.length !== frames.length ||
        !frames.every(([frame, global], i) =>
          currentFrames[i][0] === frame && currentFrames[i][1] === global)) {
      return reject(report, "frame-changed-during-probe");
    }
    return true;
  } catch (error) {
    return reject(report, "media-probe-error", error);
  }
}

export function isIdleCandidate(tab, report) {
  if (!tab || tab.selected || tab.pinned || tab.closing || tab.splitview || tab.undiscardable ||
      !tab.linkedPanel || ["discarded", "pending", "busy", "undiscardable"]
        .some(attribute => tab.hasAttribute(attribute))) {
    return reject(report, "tab-ineligible");
  }
  return !hasProtectedMedia(tab, report);
}

export async function sleepTab(tab, tabbrowser, minIdleMs = 0, report) {
  if (!isIdleCandidate(tab, report)) return false;
  if (Date.now() - tab.lastAccessed < minIdleMs) return reject(report, "idle-threshold");
  if (!tabbrowser) return reject(report, "missing-tabbrowser");
  if (!tab.linkedBrowser?.isRemoteBrowser) return reject(report, "non-remote-browser");
  // Flush session state before the final playback probe. A busy content
  // process can take several seconds; a timeout still prevents discarding it.
  try {
    await withDeadline(tabbrowser.prepareDiscardBrowser(tab), FLUSH_TIMEOUT_MS,
      "session state flush timed out");
  } catch (error) {
    return reject(report, "session-flush-error", error);
  }
  try {
    if (!isIdleCandidate(tab, report) || !await canSafelyDiscard(tab, report) ||
        !isIdleCandidate(tab, report)) return false;
    if (Date.now() - tab.lastAccessed < minIdleMs) return reject(report, "idle-threshold");
    if (!tabbrowser.discardBrowser(tab, { renderDiscarded: true, skipOnClose: true })) {
      return reject(report, "gecko-refused-discard");
    }
    tab.dataset.cuquiSleeping = "true";
    return true;
  } catch (error) {
    return reject(report, "discard-error", error);
  }
}
