/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { setTimeout, clearTimeout } from "resource://gre/modules/Timer.sys.mjs";

let registered = false;

export class CuquiMediaParent extends JSWindowActorParent {}

export function hasProtectedMedia(tab) {
  if (!tab) return true;
  if (tab.soundPlaying || tab.pictureinpicture ||
      ["soundplaying", "pictureinpicture", "sharing", "activemedia-blocked"]
        .some(attribute => tab.hasAttribute(attribute))) return true;
  try {
    const context = tab.linkedBrowser?.browsingContext;
    const controller = context?.mediaController;
    return !!(controller?.isPlaying || controller?.isAudible ||
      controller?.playbackState === "playing" ||
      context?.currentWindowGlobal?.hasActivePeerConnections());
  } catch {
    // If the browser is transitioning, do not unload it.
    return true;
  }
}

function ensureActor() {
  if (registered) return;
  ChromeUtils.registerWindowActor("CuquiMedia", {
    parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs" },
    child: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMediaChild.sys.mjs" },
    allFrames: true,
  });
  registered = true;
}

function deadline(promise, timeout = 1000) {
  let timer;
  return Promise.race([
    promise,
    new Promise(resolve => { timer = setTimeout(() => resolve(true), timeout); }),
  ]).finally(() => clearTimeout(timer));
}

// Check every current frame, including muted/silent videos that don't show a
// speaker icon. Missing, navigating, or unresponsive frames are protected.
export async function canSafelyDiscard(tab) {
  if (hasProtectedMedia(tab)) return false;
  const browser = tab.linkedBrowser;
  const context = browser?.browsingContext;
  if (!context || !browser.isRemoteBrowser) return false;
  const globals = [];
  function collect(frame) {
    globals.push([frame, frame.currentWindowGlobal]);
    for (const child of frame.children) collect(child);
  }
  try {
    ensureActor();
    collect(context);
    const playing = await deadline(Promise.all(globals.map(([, global]) =>
      global ? global.getActor("CuquiMedia").sendQuery("CuquiMedia:IsPlaying") : true
    )).then(values => values.some(Boolean)));
    const currentFrames = [];
    function collectCurrent(frame) {
      currentFrames.push(frame);
      for (const child of frame.children) collectCurrent(child);
    }
    collectCurrent(context);
    return !playing && !hasProtectedMedia(tab) &&
      browser === tab.linkedBrowser && context === browser.browsingContext &&
      currentFrames.length === globals.length &&
      globals.every(([frame, global], i) =>
        currentFrames[i] === frame && frame.currentWindowGlobal === global);
  } catch {
    return false;
  }
}

export function isIdleCandidate(tab) {
  return !!tab && !tab.selected && !tab.pinned && !tab.closing && !tab.splitview && !tab.undiscardable &&
    !!tab.linkedPanel && !["discarded", "pending", "busy", "undiscardable"]
      .some(attribute => tab.hasAttribute(attribute)) && !hasProtectedMedia(tab);
}

export async function sleepTab(tab, minIdleMs = 0) {
  if (!isIdleCandidate(tab) || Date.now() - tab.lastAccessed < minIdleMs) return false;
  const browser = tab.ownerGlobal?.gBrowser;
  if (!browser) return false;
  try {
    // Flush session state before the final playback probe. Do not force unload
    // pages with unsaved changes or active dialogs.
    if (await deadline(browser.prepareDiscardBrowser(tab).then(() => false))) return false;
    if (!isIdleCandidate(tab) || !await canSafelyDiscard(tab) ||
        !isIdleCandidate(tab) || Date.now() - tab.lastAccessed < minIdleMs) return false;
    if (browser.discardBrowser(tab, { renderDiscarded: true, skipOnClose: true })) {
      tab.dataset.cuquiSleeping = "true";
      return true;
    }
  } catch { /* A tab can close during the asynchronous check. */ }
  return false;
}
