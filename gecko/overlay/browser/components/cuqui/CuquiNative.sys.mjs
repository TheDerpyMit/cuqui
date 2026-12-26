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
  #nativeHandle(win) {
    const baseWindow = win.docShell.treeOwner.QueryInterface(Ci.nsIBaseWindow);
    return ctypes.uintptr_t(ctypes.UInt64(baseWindow.nativeHandle));
  }

  applyBackdrop(win, mode, options = {}) {
    if (AppConstants.platform !== "win") return false;
    this.init();
    let library;
    try {
      const handle = this.#nativeHandle(win);
      const customBackdrop = Boolean(options.customBackdrop);
      const blurRadius = Number.isFinite(options.blurRadius) ? options.blurRadius : 14;
      const reactive = Boolean(options.reactive);

      // Prefer our native Windows.UI.Composition HostBackdropBrush engine when
      // Pure Glass is active so blur radius (0-45px) and reactive desktop
      // lensing run natively on the GPU without Windows 11's milky Acrylic wash.
      if (mode === "frost" && customBackdrop && this.#fns?.backdropSet) {
        if (win.__cuquiAccentBlur) {
          setAccentBlur(handle, false);
          delete win.__cuquiAccentBlur;
        }
        if (this.#fns.backdropSet(handle, true, blurRadius, reactive)) {
          win.__cuquiCustomBackdrop = true;
          return true;
        }
      }

      if (win.__cuquiCustomBackdrop && this.#fns?.backdropDestroy) {
        this.#fns.backdropDestroy(handle);
        delete win.__cuquiCustomBackdrop;
      }

      library = ctypes.open("dwmapi.dll");
      const setAttribute = library.declare("DwmSetWindowAttribute", ctypes.winapi_abi,
        ctypes.int32_t, ctypes.uintptr_t, ctypes.uint32_t, ctypes.int32_t.ptr, ctypes.uint32_t);
      const BlurBehind = ctypes.StructType("DWM_BLURBEHIND", [
        { flags: ctypes.uint32_t }, { enable: ctypes.int32_t },
        { region: ctypes.voidptr_t }, { transition: ctypes.int32_t },
      ]);
      const enableBlurBehind = library.declare("DwmEnableBlurBehindWindow", ctypes.winapi_abi,
        ctypes.int32_t, ctypes.uintptr_t, BlurBehind.ptr);

      // Prefer Desktop Acrylic (DWMWA_SYSTEMBACKDROP_TYPE, DWMSBT_TRANSIENTWINDOW).
      // Older Windows builds can use the existing accent blur path.
      if (win.__cuquiAccentBlur) {
        setAccentBlur(handle, false);
        delete win.__cuquiAccentBlur;
      }
      const reset = new BlurBehind(1, 0, null, 0);
      enableBlurBehind(handle, reset.address());
      const material = ctypes.int32_t(mode === "frost" ? 3 : 1);
      const status = setAttribute(handle, 38, material.address(), ctypes.int32_t.size);
      if (mode !== "frost") return false;
      if (status === 0) return true;
      const transparent = new BlurBehind(1, 1, null, 0);
      if (enableBlurBehind(handle, transparent.address()) === 0 && setAccentBlur(handle, true)) {
        win.__cuquiAccentBlur = true;
        return true;
      }
      enableBlurBehind(handle, reset.address());
      return false;
    } catch (err) {
      console.warn("Cuqui window backdrop unavailable", err);
      return false;
    } finally {
      library?.close();
    }
  }

  setBackdropPointer(win, x, y, active) {
    if (AppConstants.platform !== "win" || !win?.__cuquiCustomBackdrop || !this.#fns?.backdropSetPointer) {
      return;
    }
    try {
      this.#fns.backdropSetPointer(this.#nativeHandle(win), x, y, Boolean(active));
    } catch {
      // Ignore pointer updates during teardown.
    }
  }

  destroyBackdrop(win) {
    if (AppConstants.platform !== "win" || !win?.__cuquiCustomBackdrop || !this.#fns?.backdropDestroy) {
      return;
    }
    try {
      this.#fns.backdropDestroy(this.#nativeHandle(win));
    } catch {
      // Ignore teardown errors.
    } finally {
      delete win.__cuquiCustomBackdrop;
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
      };
      try {
        this.#fns.backdropSet = this.#lib.declare(
          "cuqui_backdrop_set",
          ctypes.default_abi,
          ctypes.bool,
          ctypes.uintptr_t,
          ctypes.bool,
          ctypes.float,
          ctypes.bool
        );
        this.#fns.backdropSetPointer = this.#lib.declare(
          "cuqui_backdrop_set_pointer",
          ctypes.default_abi,
          ctypes.void_t,
          ctypes.uintptr_t,
          ctypes.float,
          ctypes.float,
          ctypes.bool
        );
        this.#fns.backdropDestroy = this.#lib.declare(
          "cuqui_backdrop_destroy",
          ctypes.default_abi,
          ctypes.void_t,
          ctypes.uintptr_t
        );
      } catch {
        // Older DLL without custom backdrop exports falls back cleanly.
      }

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
}

export const CuquiNative = new CuquiNativeBridge();
