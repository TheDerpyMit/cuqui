/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CuquiNative } from "moz-src:///browser/components/cuqui/CuquiNative.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
});

const CUQUI_START_URL = "chrome://cuqui/content/webui/index.html?page=start";
const INTERNAL_PREFIXES = [
  "chrome://",
  "about:",
  "resource://",
  "moz-src://",
  "moz-extension://",
  "data:",
  "blob:",
  "file://",
];

class CuquiAdblockService {
  #initialized = false;

  init() {
    if (this.#initialized) {
      return;
    }
    this.#initialized = true;

    CuquiNative.init();

    const enabled = Services.prefs.getBoolPref("cuqui.adblock.enabled", true);
    CuquiNative.setAdblockEnabled(enabled);

    try {
      const rawAllowed = Services.prefs.getStringPref("cuqui.adblock.allowedSites", "[]");
      const allowedList = JSON.parse(rawAllowed);
      if (Array.isArray(allowedList)) {
        for (const host of allowedList) {
          if (typeof host === "string" && host) {
            CuquiNative.setSiteAllowed(host, true);
          }
        }
      }
    } catch {
      // Ignore malformed allowlist JSON.
    }

    try {
      lazy.AboutNewTab.newTabURL = CUQUI_START_URL;
    } catch {
      // AboutNewTab may not be active in all test harnesses.
    }

    Services.obs.addObserver(this, "http-on-modify-request");
    Services.prefs.addObserver("cuqui.adblock.", this);
  }

  setEnabled(enabled) {
    Services.prefs.setBoolPref("cuqui.adblock.enabled", Boolean(enabled));
    CuquiNative.setAdblockEnabled(Boolean(enabled));
    Services.obs.notifyObservers(null, "cuqui-state-dirty", "");
  }

  isEnabled() {
    return CuquiNative.isAdblockEnabled();
  }

  blockedCount() {
    return CuquiNative.blockedCount();
  }

  isSiteAllowed(host) {
    return CuquiNative.isSiteAllowed(host);
  }

  toggleSiteAllowed(host) {
    if (!host) {
      return false;
    }
    const next = !CuquiNative.isSiteAllowed(host);
    CuquiNative.setSiteAllowed(host, next);
    this.#persistAllowedSite(host, next);
    Services.obs.notifyObservers(null, "cuqui-state-dirty", "");
    return next;
  }

  addCustomHost(host) {
    return CuquiNative.addCustomHost(host);
  }

  #persistAllowedSite(host, allowed) {
    let list = [];
    try {
      const parsed = JSON.parse(
        Services.prefs.getStringPref("cuqui.adblock.allowedSites", "[]")
      );
      if (Array.isArray(parsed)) {
        list = parsed.filter((x) => typeof x === "string");
      }
    } catch {
      list = [];
    }
    const normalized = host.trim().toLowerCase();
    if (allowed) {
      if (!list.includes(normalized)) {
        list.push(normalized);
      }
    } else {
      list = list.filter((x) => x !== normalized);
    }
    Services.prefs.setStringPref("cuqui.adblock.allowedSites", JSON.stringify(list));
  }

  observe(subject, topic, data) {
    if (topic === "nsPref:changed") {
      if (data === "cuqui.adblock.enabled") {
        CuquiNative.setAdblockEnabled(
          Services.prefs.getBoolPref("cuqui.adblock.enabled", true)
        );
      }
      return;
    }

    if (topic !== "http-on-modify-request") {
      return;
    }

    let channel;
    try {
      channel = subject.QueryInterface(Ci.nsIHttpChannel);
    } catch {
      return;
    }

    const url = channel.URI?.spec || "";
    if (!url || INTERNAL_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      return;
    }

    let firstPartyHost = "";
    try {
      firstPartyHost =
        channel.loadInfo?.loadingPrincipal?.host ||
        channel.loadInfo?.triggeringPrincipal?.host ||
        channel.referrerInfo?.originalReferrer?.host ||
        "";
    } catch {
      firstPartyHost = "";
    }

    if (CuquiNative.shouldBlockRequest(url, firstPartyHost)) {
      channel.cancel(Cr.NS_BINDING_ABORTED);
      Services.obs.notifyObservers(null, "cuqui-adblock-blocked", url);
    }
  }
}

export const CuquiAdblock = new CuquiAdblockService();
