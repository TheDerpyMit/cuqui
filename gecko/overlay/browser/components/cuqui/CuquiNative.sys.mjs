/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ctypes } from "resource://gre/modules/ctypes.sys.mjs";
import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";

// ACCENT_ENABLE_BLURBEHIND leaves color and opacity to the chrome CSS.
// This optional user32 API is unavailable on some Windows versions.
function setAccentBlur(handle, enabled) {
  let user;
  try {
    user = ctypes.open("user32.dll");
    const Accent = ctypes.StructType("ACCENT_POLICY", [
      { state: ctypes.int32_t }, { flags: ctypes.uint32_t },
      { color: ctypes.uint32_t }, { animation: ctypes.uint32_t },
    ]);
    const Data = ctypes.StructType("WINDOWCOMPOSITIONATTRIBDATA", [
      { attribute: ctypes.int32_t }, { policy: Accent.ptr }, { size: ctypes.size_t },
    ]);
    const set = user.declare("SetWindowCompositionAttribute", ctypes.winapi_abi,
      ctypes.int32_t, ctypes.uintptr_t, Data.ptr);
    const policy = new Accent(enabled ? 3 : 0, 0, 0, 0);
    const data = new Data(19, policy.address(), Accent.size);
    return !!set(handle, data.address());
  } catch {
    return false;
  } finally {
    user?.close();
  }
}

const FALLBACK_IDLE_SLEEP_MS = 5 * 60 * 1000;

function getLibraryFileName() {
  if (AppConstants.platform === "win") {
    return "cuqui_ffi.dll";
  }
  if (AppConstants.platform === "macosx") {
    return "libcuqui_ffi.dylib";
  }
  return "libcuqui_ffi.so";
}

function findLibraryPath() {
  const filename = getLibraryFileName();
  for (const key of ["GreBinD", "CurProcD", "GreD"]) {
    try {
      const dir = Services.dirsvc.get(key, Ci.nsIFile);
      const direct = dir.clone();
      direct.append(filename);
      if (direct.exists()) {
        return direct.path;
      }
      const inBrowser = dir.clone();
      inBrowser.append("browser");
      inBrowser.append(filename);
      if (inBrowser.exists()) {
        return inBrowser.path;
      }
    } catch {
      // Directory key unavailable in this context.
    }
  }
  return null;
}

class CuquiNativeBridge {
  applyBackdrop(win, mode) {
    if (AppConstants.platform !== "win") return false;
    let library;
    try {
      const baseWindow = win.docShell.treeOwner.QueryInterface(Ci.nsIBaseWindow);
      const handle = ctypes.uintptr_t(ctypes.UInt64(baseWindow.nativeHandle));
      library = ctypes.open("dwmapi.dll");
      const setAttribute = library.declare("DwmSetWindowAttribute", ctypes.winapi_abi,
        ctypes.int32_t, ctypes.uintptr_t, ctypes.uint32_t, ctypes.int32_t.ptr, ctypes.uint32_t);
      const BlurBehind = ctypes.StructType("DWM_BLURBEHIND", [
        { flags: ctypes.uint32_t }, { enable: ctypes.int32_t },
        { region: ctypes.voidptr_t }, { transition: ctypes.int32_t },
      ]);
      const enableBlurBehind = library.declare("DwmEnableBlurBehindWindow", ctypes.winapi_abi,
        ctypes.int32_t, ctypes.uintptr_t, BlurBehind.ptr);

      // On modern Windows blur-behind enables per-pixel alpha without adding blur.
      // Acrylic is a separate DWM backdrop and must be disabled for clear mode.
      if (mode === "frost") {
        const none = ctypes.int32_t(1);
        setAttribute(handle, 38, none.address(), ctypes.int32_t.size);
        const transparent = new BlurBehind(1, 1, null, 0);
        enableBlurBehind(handle, transparent.address());
        if (setAccentBlur(handle, true)) {
          win.__cuquiAccentBlur = true;
          return true;
        }
      }
      if (win.__cuquiAccentBlur) {
        setAccentBlur(handle, false);
        delete win.__cuquiAccentBlur;
      }
      const alpha = new BlurBehind(1, Number(mode === "clear"), null, 0);
      const alphaStatus = enableBlurBehind(handle, alpha.address());
      const material = ctypes.int32_t(mode === "frost" ? 3 : mode === "clear" ? 1 : 0);
      const materialStatus = setAttribute(handle, 38, material.address(), ctypes.int32_t.size);
      return mode === "clear" ? alphaStatus === 0 : mode === "frost" && materialStatus === 0;
    } catch (err) {
      console.warn("Cuqui window backdrop unavailable", err);
      return false;
    } finally {
      library?.close();
    }
  }

  #lib = null;
  #fns = null;
  #loaded = false;
  #initAttempted = false;
  #loadError = null;
  #cachedVersion = "cuqui-core 0.1.0";

  init() {
    if (this.#initAttempted) {
      return this.#loaded;
    }
    this.#initAttempted = true;

    const libPath = findLibraryPath();
    if (!libPath) {
      this.#loadError = `Could not locate ${getLibraryFileName()} in GreBinD/CurProcD`;
      return false;
    }

    try {
      this.#lib = ctypes.open(libPath);
      this.#fns = {
        version: this.#lib.declare(
          "cuqui_version",
          ctypes.default_abi,
          ctypes.char.ptr
        ),
        defaultIdleSleepMs: this.#lib.declare(
          "cuqui_default_idle_sleep_ms",
          ctypes.default_abi,
          ctypes.uint64_t
        ),
        shouldBlockRequest: this.#lib.declare(
          "cuqui_should_block_request",
          ctypes.default_abi,
          ctypes.bool,
          ctypes.char.ptr,
          ctypes.char.ptr
        ),
        blockedCount: this.#lib.declare(
          "cuqui_adblock_blocked_count",
          ctypes.default_abi,
          ctypes.uint64_t
        ),
        setEnabled: this.#lib.declare(
          "cuqui_adblock_set_enabled",
          ctypes.default_abi,
          ctypes.void_t,
          ctypes.bool
        ),
        isEnabled: this.#lib.declare(
          "cuqui_adblock_is_enabled",
          ctypes.default_abi,
          ctypes.bool
        ),
        setSiteAllowed: this.#lib.declare(
          "cuqui_adblock_set_site_allowed",
          ctypes.default_abi,
          ctypes.void_t,
          ctypes.char.ptr,
          ctypes.bool
        ),
        isSiteAllowed: this.#lib.declare(
          "cuqui_adblock_is_site_allowed",
          ctypes.default_abi,
          ctypes.bool,
          ctypes.char.ptr
        ),
        addCustomHost: this.#lib.declare(
          "cuqui_adblock_add_custom_host",
          ctypes.default_abi,
          ctypes.bool,
          ctypes.char.ptr
        ),
      };

      const verPtr = this.#fns.version();
      if (verPtr && !verPtr.isNull()) {
        this.#cachedVersion = verPtr.readString();
      }
      this.#loaded = true;
      return true;
    } catch (err) {
      this.#loadError = String(err);
      this.#loaded = false;
      return false;
    }
  }

  isNativeLoaded() {
    this.init();
    return this.#loaded;
  }

  loadError() {
    return this.#loadError;
  }

  version() {
    this.init();
    return this.#cachedVersion;
  }

  defaultIdleSleepMs() {
    this.init();
    if (!this.#loaded) {
      return FALLBACK_IDLE_SLEEP_MS;
    }
    return Number(this.#fns.defaultIdleSleepMs());
  }

  shouldBlockRequest(url, firstPartyHost = "") {
    this.init();
    if (!this.#loaded || !url) {
      return false;
    }
    return Boolean(this.#fns.shouldBlockRequest(String(url), String(firstPartyHost || "")));
  }

  blockedCount() {
    this.init();
    if (!this.#loaded) {
      return 0;
    }
    return Number(this.#fns.blockedCount());
  }

  setAdblockEnabled(enabled) {
    this.init();
    if (this.#loaded) {
      this.#fns.setEnabled(Boolean(enabled));
    }
  }

  isAdblockEnabled() {
    this.init();
    if (!this.#loaded) {
      return true;
    }
    return Boolean(this.#fns.isEnabled());
  }

  setSiteAllowed(host, allowed) {
    this.init();
    if (this.#loaded && host) {
      this.#fns.setSiteAllowed(String(host), Boolean(allowed));
    }
  }

  isSiteAllowed(host) {
    this.init();
    if (!this.#loaded || !host) {
      return false;
    }
    return Boolean(this.#fns.isSiteAllowed(String(host)));
  }

  addCustomHost(host) {
    this.init();
    if (!this.#loaded || !host) {
      return false;
    }
    return Boolean(this.#fns.addCustomHost(String(host)));
  }
}

export const CuquiNative = new CuquiNativeBridge();
