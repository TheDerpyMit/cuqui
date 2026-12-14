# Cuqui Browser — Chromium (C++ + Rust) Architecture

Cuqui Browser uses a **Brave-style patch-overlay architecture**: upstream Chromium lives outside git under `chromium/src/third_party/chromium/`, while Cuqui owns its C++ browser overrides, Rust crates, minimal git patches, and React/Paper Shaders WebUI inside this repository.

---

## Repository Layout

```text
cuqui/
├── Cargo.toml                  # Rust workspace (core, adblock, FFI)
├── THEME.md                    # Cozy Glassmorphic Atlas design system
├── ARCHITECTURE.md             # This document
├── crates/
│   ├── cuqui-core/             # Spaces, idle tab sleeping, theme/layout state
│   ├── cuqui-adblock/          # Network-layer ad & tracker filter engine
│   └── cuqui-ffi/              # C-ABI staticlib + header linked into Chromium
├── chromium/
│   ├── args.gn                 # Speed-focused de-Googled GN build flags
│   ├── BUILD.gn                # GN targets wiring cuqui_ffi + C++ hooks
│   ├── patches/                # Minimal git patches applied to upstream Chromium
│   ├── scripts/
│   │   ├── check_env.py        # Windows build-readiness checker
│   │   └── apply_patches.py    # Patch applier for pinned Chromium tags
│   └── src/cuqui/
│       ├── browser/            # Startup hooks & URLLoaderThrottle adblocker
│       └── ui/                 # cuqui:// WebUI host registration
└── webui/                      # Runnable React + Paper Shaders + Motion UI
```

---

## How Cuqui Targets Faster Performance Than Chrome, Arc & Brave

1. **Compile-Time Bloat Stripping (`chromium/args.gn`)**
   - `is_official_build = true`, `use_thin_lto = true`, and `chrome_pgo_phase = 2` (when PGO profile is supplied) optimize hot Blink/V8/Skia paths.
   - Disables Google telemetry, SafeBrowsing bloat (`safe_browsing_mode = 0`), background reporting (`enable_reporting = false`), and unused Google APIs.
2. **Pre-Blink Rust Ad & Tracker Blocking (`cuqui-adblock`)**
   - Requests are evaluated inside Chromium's network loader (`URLLoaderThrottle` → `cuqui_should_block_url`) *before* third-party scripts reach Blink or V8, cutting page load times and memory footprint.
3. **Aggressive Idle Tab & Space Sleeping (`cuqui-core`)**
   - Background Spaces freeze/discard inactive tabs after a configurable idle threshold (`cuqui_default_idle_sleep_ms`) while preserving URL, title, and scroll state.
4. **GPU-Composited Glass & Motion-Aware Shaders**
   - Frosted glass (`backdrop-filter`) and `@paper-design/shaders-react` stay on compositor layers and drop to `speed={0}` when unfocused or when `prefers-reduced-motion: reduce` is active.

---

## Windows Chromium Build Prerequisites

Before fetching and compiling full upstream Chromium:
- **Disk**: ~100 GB free on NVMe SSD
- **RAM**: 32 GB+ recommended (16 GB works with large pagefile and slower LTO links)
- **Toolchain**: Visual Studio 2022 (*Desktop development with C++* + Windows 11 SDK)
- **Chromium Tools**: `depot_tools` (`gclient`, `gn`, `ninja`, `autoninja`) on `PATH`

Run `python chromium/scripts/check_env.py` to inspect your machine's readiness.
