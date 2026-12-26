/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. https://mozilla.org/MPL/2.0/ */

const ENABLED_PREF = "cuqui.inertiaScroll";
const GLIDE_PREF = "cuqui.inertiaGlide";
const VALID_GLIDES = new Set(["slow", "medium", "long"]);
let registered = false;

export function registerSmoothScroll() {
  if (registered) return;
  ChromeUtils.registerWindowActor("CuquiSmoothScroll", {
    parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiSmoothScroll.sys.mjs" },
    child: {
      esModuleURI: "moz-src:///browser/components/cuqui/CuquiSmoothScrollChild.sys.mjs",
      events: {
        pageshow: { mozSystemGroup: true },
        pagehide: { mozSystemGroup: true },
        wheel: { capture: true, mozSystemGroup: true },
      },
    },
    allFrames: true,
    matches: ["http://*/*", "https://*/*"],
    safeForUntrustedWebProcess: true,
  });
  registered = true;
}

// A web page can only read the current scroll settings. It cannot write
// preferences or affect other tabs.
export class CuquiSmoothScrollParent extends JSWindowActorParent {
  receiveMessage({ name }) {
    if (name !== "CuquiSmoothScroll:Read" || !this.browsingContext) return;
    if (!this.listening) {
      Services.prefs.addObserver(ENABLED_PREF, this);
      Services.prefs.addObserver(GLIDE_PREF, this);
      this.listening = true;
    }
    this.observe();
  }

  observe() {
    if (this.listening && !this.manager.isClosed) {
      const rawGlide = Services.prefs.getStringPref(GLIDE_PREF, "medium");
      this.sendAsyncMessage("CuquiSmoothScroll:State", {
        enabled: Services.prefs.getBoolPref(ENABLED_PREF, false),
        glide: VALID_GLIDES.has(rawGlide) ? rawGlide : "medium",
      });
    }
  }

  didDestroy() {
    if (this.listening) {
      Services.prefs.removeObserver(ENABLED_PREF, this);
      Services.prefs.removeObserver(GLIDE_PREF, this);
    }
    this.listening = false;
  }
}
