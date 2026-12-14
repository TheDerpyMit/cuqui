# Cuqui Browser — Firefox / Gecko (C++ + Rust) Architecture

Cuqui Browser uses a **Zen-style Firefox / Gecko patch-overlay architecture**: upstream Firefox (`gecko/VERSION` pinned to `162.0`) is fetched outside git into `gecko/src/firefox/`, while Cuqui owns its native Rust crates, Gecko chrome/Necko modules, branding, de-Mozilla'd preferences, and React/Paper Shaders WebUI inside this repository.

---

## Repository Layout

```text
cuqui/
├── Cargo.toml                  # Rust workspace (core, adblock, FFI — zero external deps)
├── THEME.md                    # Cozy Glassmorphic Atlas design system
├── DESIGN-apple.md             # Apple × Zen onboarding design system
├── ARCHITECTURE.md             # This document
├── crates/
│   ├── cuqui-core/             # Spaces, idle tab sleeping, JSON serializer, theme tokens
│   ├── cuqui-adblock/          # Zero-alloc host & path ad/tracker filter engine
│   └── cuqui-ffi/              # C-ABI staticlib + cdylib + cuqui_ffi.h
├── gecko/
│   ├── VERSION                 # Pinned upstream Firefox 162.0 commit
│   ├── mozconfig.artifact      # Fast precompiled Gecko engine + Cuqui overlay build
│   ├── mozconfig.release       # Full C++ + Rust ThinLTO release build
│   ├── overlay/
│   │   └── browser/
│   │       ├── branding/cuqui/ # Cuqui Browser icons, Fluent brand strings, branding prefs
│   │       └── components/cuqui/
│   │           ├── CuquiNative.sys.mjs   # js-ctypes loader for libcuqui_ffi
│   │           ├── CuquiAdblock.sys.mjs  # Necko http-on-modify-request blocker
│   │           ├── CuquiSpaces.sys.mjs   # Personal / Studio / Roam & gBrowser.discardBrowser
│   │           ├── CuquiChrome.sys.mjs   # Layouts, CSS tokens & window.cuquiGecko bridge
│   │           ├── content/cuqui-chrome.css
│   │           └── cuqui-prefs.js        # Telemetry removal & WebRender/HTTP3 tuning
│   └── scripts/
│       ├── check_env.py        # Cross-platform readiness checker
│       ├── bootstrap.py        # Checkout, Rust/WebUI build, icon gen & surgical wiring
│       ├── build.py            # ./mach build & ./mach package runner
│       └── smoke_test.py       # Headless/Xvfb end-to-end verification against live Gecko
└── webui/                      # React + Paper Shaders + Motion UI (chrome://cuqui/content/webui/)
```

---

## How Cuqui Targets Fast Real-World Speed & Lower RAM

1. **Native Gecko + WebRender + HTTP/3 (`cuqui-prefs.js` & `mozconfig.release`)**
   - Enables GPU-accelerated Rust WebRender (`gfx.webrender.all = true`), HTTP/3, and full ThinLTO (`--enable-lto=thin`) in release builds.
   - Strips Mozilla telemetry pings, Pocket, Normandy studies, and sponsored Activity Stream bloat.
2. **Pre-DOM Rust Necko Ad & Tracker Blocking (`CuquiAdblock.sys.mjs` → `cuqui-adblock`)**
   - Intercepts requests on Gecko's `http-on-modify-request` observer and evaluates them in native Rust (`cuqui_should_block_request`) *before* third-party trackers execute scripts or touch the DOM.
3. **Aggressive Idle Tab & Space Sleeping (`CuquiSpaces.sys.mjs`)**
   - Organizes tabs across **Personal**, **Studio**, and **Roam** Spaces and calls Gecko's `gBrowser.discardBrowser` on idle unpinned background tabs to release content-process memory while keeping URL, title, and session history intact.
4. **Full Native Firefox Add-ons & Glass Chrome**
   - Supports standard Firefox extensions (AMO, Manifest V2 uBlock Origin, password managers), native Windows Mica (`widget.windows.mica = true`), macOS vibrancy, and instant switching between `compact-top-bar`, `vertical-sidebar`, and `collapsed-sidebar`.
