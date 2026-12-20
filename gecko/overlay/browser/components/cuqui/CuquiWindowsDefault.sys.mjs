/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The Inno installer registers the same per-user identity at install time.
// The browser can repair that registration when asked to be the default,
// including in portable builds. Never write the user's selected defaults.
const NAME = "Cuqui Browser";
const CLIENT = "Software\\Clients\\StartMenuInternet\\Cuqui";
const CLASSES = "Software\\Classes";
const CAPABILITIES = CLIENT + "\\Capabilities";
const URL_ID = "CuquiBrowser.URL";
const HTML_ID = "CuquiBrowser.HTML";
const EXTENSIONS = [".htm", ".html", ".shtml", ".xht", ".xhtml"];

export function registrationEntries(path) {
  if (typeof path !== "string" || !/^(?:[a-z]:\\|\\\\)[^"\x00-\x1f]*$/i.test(path) ||
      !/\\cuqui\.exe$/i.test(path)) {
    throw new Error("Expected the absolute Cuqui executable path");
  }
  const binary = '"' + path + '"';
  const icon = binary + ",0";
  const command = binary + ' -osint -url "%1"';
  const entries = [
    [CLIENT, "", NAME],
    [CLIENT + "\\DefaultIcon", "", icon],
    [CLIENT + "\\shell\\open\\command", "", binary],
    [CAPABILITIES, "ApplicationName", NAME],
    [CAPABILITIES, "ApplicationDescription", "Browse the web with Cuqui Browser"],
    [CAPABILITIES, "ApplicationIcon", icon],
    [CAPABILITIES + "\\Startmenu", "StartMenuInternet", "Cuqui"],
    [CAPABILITIES + "\\URLAssociations", "http", URL_ID],
    [CAPABILITIES + "\\URLAssociations", "https", URL_ID],
    ...EXTENSIONS.map(ext => [CAPABILITIES + "\\FileAssociations", ext, HTML_ID]),
    [CLASSES + "\\" + URL_ID, "", "Cuqui URL"],
    [CLASSES + "\\" + URL_ID, "URL Protocol", ""],
    [CLASSES + "\\" + URL_ID + "\\DefaultIcon", "", icon],
    [CLASSES + "\\" + URL_ID + "\\shell\\open\\command", "", command],
    [CLASSES + "\\" + HTML_ID, "", "Cuqui HTML Document"],
    [CLASSES + "\\" + HTML_ID + "\\DefaultIcon", "", icon],
    [CLASSES + "\\" + HTML_ID + "\\shell\\open\\command", "", command],
    ...EXTENSIONS.map(ext => [CLASSES + "\\" + ext + "\\OpenWithProgids", HTML_ID, ""]),
    // Publish the capabilities only once the handlers have been written.
    ["Software\\RegisteredApplications", NAME, CAPABILITIES],
  ];
  return entries;
}

export function defaultAppsTargets(isWindows11) {
  const page = "ms-settings:defaultapps";
  return isWindows11 ? [page + "?registeredAppUser=" + encodeURIComponent(NAME), page] : [page];
}

export function requestWindowsDefaultBrowser() {
  if (Services.appinfo.OS !== "WINNT" ||
      !Services.policies.isAllowed("setDefaultBrowser")) {
    throw new Error("Default browser registration is unavailable");
  }
  const executable = Services.dirsvc.get("XREExeF", Ci.nsIFile);
  if (!executable.isFile()) throw new Error("Cuqui executable missing");

  // These are application-owned entries in HKCU. No administrator permissions
  // or unsupported UserChoice hash manipulation is necessary.
  for (const [key, name, value] of registrationEntries(executable.path)) {
    const reg = Cc["@mozilla.org/windows-registry-key;1"].createInstance(Ci.nsIWindowsRegKey);
    try {
      reg.create(Ci.nsIWindowsRegKey.ROOT_KEY_CURRENT_USER, key, Ci.nsIWindowsRegKey.ACCESS_WRITE);
      reg.writeStringValue(name, value);
    } finally {
      reg.close();
    }
  }

  // Announce the updated handler candidates, then ask Windows to present the
  // user's normal Default Apps settings. The older Firefox helper is not used.
  const { ctypes } = ChromeUtils.importESModule("resource://gre/modules/ctypes.sys.mjs");
  const shell = ctypes.open("shell32.dll");
  try {
    const notify = shell.declare("SHChangeNotify", ctypes.winapi_abi,
      ctypes.void_t, ctypes.int32_t, ctypes.uint32_t, ctypes.voidptr_t, ctypes.voidptr_t);
    notify(0x08000000, 0, null, null); // SHCNE_ASSOCCHANGED, SHCNF_IDLIST
    const execute = shell.declare("ShellExecuteW", ctypes.winapi_abi,
      ctypes.intptr_t, ctypes.voidptr_t, ctypes.jschar.ptr, ctypes.jschar.ptr,
      ctypes.jschar.ptr, ctypes.jschar.ptr, ctypes.int32_t);
    const targets = defaultAppsTargets(Services.sysinfo.isWindows10BuildOrLater(22000));
    for (const target of targets) {
      const result = execute(null, "open", target, null, null, 1);
      if (Number(String(result.value)) > 32) return;
    }
    throw new Error("Could not open Windows Default Apps");
  } finally {
    shell.close();
  }
}
