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

const BEHIND_THE_OVERLAY = {
  slug: "behind_the_overlay",
  guid: "jid1-Y3WfE7td45aWDw@jetpack",
  name: "Behind The Overlay",
};

const BOOTSTRAP_PREF = "cuqui.addons.bootstrapped";
let installStarted = false;

const CHROMIUM_MIGRATOR_KEYS = new Set([
  "chrome",
  "chrome-beta",
  "chrome-dev",
  "canary",
  "chromium",
  "chromium-edge",
  "chromium-edge-beta",
  "brave",
  "opera",
  "opera-gx",
  "vivaldi",
  "arc",
  "chromium-360se",
]);

export function resolveMappingBrowserKey(migratorKey) {
  return CHROMIUM_MIGRATOR_KEYS.has(migratorKey) ? "chrome" : migratorKey;
}

export function compareExtensionVersions(a, b) {
  const pa = String(a).split(/[._-]/).map(n => Number.parseInt(n, 10) || 0);
  const pb = String(b).split(/[._-]/).map(n => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return String(b).localeCompare(String(a));
}

export async function listChromiumExtensions(
  profileFolder,
  { io = globalThis.IOUtils, path = globalThis.PathUtils } = {}
) {
  if (!profileFolder || !io || !path) {
    return [];
  }
  const extRoot = path.join(profileFolder, "Extensions");
  let children;
  try {
    if (!(await io.exists(extRoot))) {
      return [];
    }
    children = await io.getChildren(extRoot);
  } catch {
    return [];
  }

  const extensions = [];
  for (const child of children) {
    try {
      const info = await io.stat(child);
      if (info.type !== "directory") {
        continue;
      }
      const id = path.filename(child);
      const versions = [];
      for (const entry of await io.getChildren(child)) {
        const entryInfo = await io.stat(entry);
        if (entryInfo.type === "directory") {
          versions.push(path.filename(entry));
        }
      }
      versions.sort(compareExtensionVersions);
      if (!versions.length) {
        continue;
      }
      const manifestPath = path.join(child, versions[0], "manifest.json");
      if (!(await io.exists(manifestPath))) {
        continue;
      }
      const manifest = await io.readJSON(manifestPath);
      if (!manifest || manifest.app || manifest.theme) {
        continue;
      }
      extensions.push({
        id,
        name: typeof manifest.name === "string" ? manifest.name : id,
        description:
          typeof manifest.description === "string" ? manifest.description : "",
      });
    } catch {
      // Skip unreadable or partial extension directories.
    }
  }
  return extensions;
}

export async function importBrowserExtensions(migratorKey, extensionIDs, deps) {
  if (!Array.isArray(extensionIDs) || !extensionIDs.length) {
    return [];
  }
  const {
    AddonManager,
    AMBrowserExtensionsImport,
    AddonRepository,
  } = deps || {
    ...ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs"),
    ...ChromeUtils.importESModule(
      "resource://gre/modules/addons/AddonRepository.sys.mjs"
    ),
  };

  const mappingKey = resolveMappingBrowserKey(migratorKey);

  // Clear any leftover staged import so a subsequent import never fails with
  // "Cannot stage installs because there are pending imported add-ons".
  if (AMBrowserExtensionsImport.canCompleteOrCancelInstalls) {
    try {
      await AMBrowserExtensionsImport.completeInstalls();
    } catch {
      try {
        await AMBrowserExtensionsImport.cancelInstalls();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }

  let stagedIDs = [];
  try {
    const result = await AMBrowserExtensionsImport.stageInstalls(
      mappingKey,
      extensionIDs
    );
    stagedIDs = Array.isArray(result?.importedAddonIDs)
      ? result.importedAddonIDs
      : [];
  } catch (err) {
    console.error(`Cuqui: failed to stage imported extensions`, err);
  }

  // Finalize the staged installs right away so extensions selected in the
  // Import Browser Data wizard are actually installed instead of left pending.
  if (AMBrowserExtensionsImport.canCompleteOrCancelInstalls) {
    try {
      await AMBrowserExtensionsImport.completeInstalls();
    } catch (err) {
      console.error(`Cuqui: failed to complete imported extensions`, err);
    }
  }

  const matched = new Set(stagedIDs);
  if (matched.size < extensionIDs.length && AddonRepository && AddonManager) {
    try {
      const [{ addons = [] }, installed] = await Promise.all([
        AddonRepository.getMappedAddons(mappingKey, extensionIDs),
        AddonManager.getAllAddons(),
      ]);
      const installedIDs = new Set(installed.map(addon => addon.id));
      for (const addon of addons) {
        if (addon?.id && installedIDs.has(addon.id)) {
          matched.add(addon.id);
        }
      }
    } catch {
      // Keep staged IDs if repository lookup fails.
    }
  }

  return [...matched];
}

export const CuquiAddons = {
  defaultAddons: CUQUI_DEFAULT_ADDONS,
  behindTheOverlayAddon: BEHIND_THE_OVERLAY,
  listChromiumExtensions,
  importBrowserExtensions,

  async setBehindTheOverlay(enabled) {
    const { AddonManager } = ChromeUtils.importESModule(
      "resource://gre/modules/AddonManager.sys.mjs"
    );
    try {
      await AddonManager.ready;
    } catch {
      // Ready promise is optional in some builds.
    }

    const existing = await AddonManager.getAddonByID(BEHIND_THE_OVERLAY.guid);
    if (enabled) {
      if (existing) {
        if (existing.userDisabled) {
          await existing.enable();
        }
        return true;
      }
      const url = `https://addons.mozilla.org/firefox/downloads/latest/${BEHIND_THE_OVERLAY.slug}/latest.xpi`;
      const install = await AddonManager.getInstallForURL(url, {
        name: BEHIND_THE_OVERLAY.name,
      });
      await install.install();
      console.info(`Cuqui: installed ${BEHIND_THE_OVERLAY.name}`);
      return true;
    }

    if (existing && !existing.userDisabled) {
      await existing.disable();
    }
    return false;
  },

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
