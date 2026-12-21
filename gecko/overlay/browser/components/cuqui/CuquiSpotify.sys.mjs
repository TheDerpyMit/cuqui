/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. https://mozilla.org/MPL/2.0/ */

const PREF = "cuqui.spotifyAdBlock";
let registered = false;

export function registerSpotify() {
  if (registered) return;
  ChromeUtils.registerWindowActor("CuquiSpotify", {
    parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiSpotify.sys.mjs" },
    child: {
      esModuleURI: "moz-src:///browser/components/cuqui/CuquiSpotifyChild.sys.mjs",
      events: { pageshow: { mozSystemGroup: true }, pagehide: { mozSystemGroup: true } },
    },
    allFrames: false,
    matches: ["https://open.spotify.com/*"],
    safeForUntrustedWebProcess: true,
  });
  registered = true;
}

// A web page can only request the current setting. It cannot set preferences
// or ask the parent to mute a different tab.
export class CuquiSpotifyParent extends JSWindowActorParent {
  receiveMessage({name}) {
    if (name !== "CuquiSpotify:Read" || !this.browsingContext || this.browsingContext.parent ||
        this.manager.documentPrincipal.originNoSuffix !== "https://open.spotify.com") return;
    if (!this.listening) {
      Services.prefs.addObserver(PREF, this);
      this.listening = true;
    }
    this.observe();
  }
  observe() {
    if (this.listening && !this.manager.isClosed)
      this.sendAsyncMessage("CuquiSpotify:State", Services.prefs.getBoolPref(PREF, false));
  }
  didDestroy() {
    if (this.listening) Services.prefs.removeObserver(PREF, this);
    this.listening = false;
  }
}
