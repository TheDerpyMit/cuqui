/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Installs Cuqui's default add-ons (uBlock Origin and SponsorBlock) from
 * addons.mozilla.org on first run. The XPIs are signed by Mozilla, so they
 * install cleanly in a release build without any signature prefs.
 */

const CUQUI_DEFAULT_ADDONS = [
  {
    slug: "ublock-origin",
    guid: "uBlock0@raymondhill.net",
    name: "uBlock Origin",
  },
  {
    slug: "sponsorblock",
    guid: "sponsorBlocker@ajay.app",
    name: "SponsorBlock for YouTube",
  },
];

const BOOTSTRAP_PREF = "cuqui.addons.bootstrapped";
let installStarted = false;

export const CuquiAddons = {
  defaultAddons: CUQUI_DEFAULT_ADDONS,

  /**
   * Install the missing default add-ons once per profile.
   * Safe to call from every window: only the first call does work.
   */
  async ensureDefaultAddons() {
    if (installStarted) {
      return;
    }
    installStarted = true;

    const done = (() => {
      try {
        return Services.prefs.getBoolPref(BOOTSTRAP_PREF, false);
      } catch {
        return false;
      }
    })();
    if (done) {
      return;
    }

    const { AddonManager } = ChromeUtils.importESModule(
      "resource://gre/modules/AddonManager.sys.mjs"
    );
    try {
      await AddonManager.ready;
    } catch {
      // Ready promise is optional in some builds.
    }

    for (const entry of CUQUI_DEFAULT_ADDONS) {
      try {
        const existing = await AddonManager.getAddonByID(entry.guid);
        if (existing) {
          continue;
        }
        const url = `https://addons.mozilla.org/firefox/downloads/latest/${entry.slug}/latest.xpi`;
        const install = await AddonManager.getInstallForURL(url, {
          name: entry.name,
        });
        await install.install();
        console.info(`Cuqui: installed ${entry.name}`);
      } catch (err) {
        console.warn(`Cuqui: could not install ${entry.slug}`, err);
      }
    }

    try {
      Services.prefs.setBoolPref(BOOTSTRAP_PREF, true);
    } catch {
      // Ignore locked profiles.
    }
  },
};
