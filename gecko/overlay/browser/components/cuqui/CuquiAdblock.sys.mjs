/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CuquiNative } from "moz-src:///browser/components/cuqui/CuquiNative.sys.mjs";

// Pre-DOM ad & tracker blocking: Gecko dispatches http-on-modify-request
// before a channel touches the network, so cancelling here stops trackers
// from executing scripts or reaching the server at all. Matching happens in
// the native Rust engine (cuqui-adblock), which also honors the per-site
// allowlist.
const REQUEST_TOPIC = "http-on-modify-request";
const ENABLED_PREF = "cuqui.adblock.enabled";

const windows = new Set();
let observing = false;

function firstPartyHost(channel) {
  const loadInfo = channel.loadInfo;
  const topUri = loadInfo?.browsingContext?.top?.currentURI;
  if (topUri?.host) {
    return topUri.host;
  }
  const principalUri = loadInfo?.loadingPrincipal?.URI ?? loadInfo?.principal?.URI;
  return principalUri?.host || "";
}

function onModifyRequest(subject) {
  let channel;
  try {
    channel = subject.QueryInterface(Ci.nsIHttpChannel);
  } catch {
    return;
  }
  try {
    // Never block a top-level document the user navigated to.
    if (
      channel.loadInfo?.externalContentPolicyType ===
      Ci.nsIContentPolicy.TYPE_DOCUMENT
    ) {
      return;
    }
    const url = channel.URI?.spec || "";
    if (!/^https?:/i.test(url)) {
      return;
    }
    if (CuquiNative.shouldBlockRequest(url, firstPartyHost(channel))) {
      channel.cancel(Cr.NS_ERROR_ABORT);
    }
  } catch {
    // A filter failure must never break networking.
  }
}

const requestObserver = {
  observe: onModifyRequest,
};

function syncEnabled() {
  CuquiNative.setAdblockEnabled(
    Services.prefs.getBoolPref(ENABLED_PREF, true)
  );
}

const prefObserver = {
  observe() {
    syncEnabled();
  },
};

export const CuquiAdblock = {
  init(win) {
    windows.add(win);
    if (windows.size > 1) {
      return;
    }
    if (!observing) {
      observing = true;
      Services.obs.addObserver(requestObserver, REQUEST_TOPIC);
    }
    Services.prefs.addObserver(ENABLED_PREF, prefObserver);
    syncEnabled();
  },

  uninit(win) {
    windows.delete(win);
    if (windows.size) {
      return;
    }
    if (observing) {
      observing = false;
      Services.obs.removeObserver(requestObserver, REQUEST_TOPIC);
    }
    Services.prefs.removeObserver(ENABLED_PREF, prefObserver);
  },

  shouldBlock(url, firstPartyHost = "") {
    return CuquiNative.shouldBlockRequest(url, firstPartyHost);
  },
};
