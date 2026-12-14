# Cuqui Browser — Session Handoff

Use this file to pick up seamlessly on a remote build machine or fresh agent session.

## 1. Project Direction
- **Engine**: Brave-style **Chromium Fork (C++ + Rust)** patch-overlay architecture targeting faster real-world page loads and lower RAM than Chrome, Arc, and Brave (`chromium/args.gn` de-Googled ThinLTO/official flags + Rust pre-Blink adblocking + aggressive idle Space/tab sleeping).
- **Repo Structure**:
  - `crates/cuqui-core` — Spaces (`Personal`, `Studio`, `Roam`), idle tab sleeper, appearance & layout state.
  - `crates/cuqui-adblock` — Native Rust request filter engine (ready to expand with `adblock-rust` / EasyList).
  - `crates/cuqui-ffi` — C-ABI `staticlib` + `include/cuqui_ffi.h` wired into Chromium via `chromium/BUILD.gn`.
  - `chromium/` — GN build flags (`args.gn`), GN targets (`BUILD.gn`), patch scripts (`scripts/`), and C++ hooks (`src/cuqui/`).
  - `webui/` — React + TypeScript + Vite + `@paper-design/shaders-react` + `motion/react` browser UI.

## 2. Design & Typography Decisions
- **Palette & Glass**: See [THEME.md](./THEME.md) (4 themes from `cuqui-icon.png`: *Midnight Atlas*, *Hearth Espresso*, *Morning Cuqui*, *Meadow & Collar*; 4-layer frosted glass; Paper Shaders `MeshGradient` / `GrainGradient` / `Warp`).
- **Apple × Zen Setup Language**: See [DESIGN-apple.md](./DESIGN-apple.md).
  - **Fonts (Zen Browser verified only, no slop fonts)**: `Junicode` (display serif) and `Bricolage Grotesque` (UI/body).
  - **Setup Screen (`webui/src/components/OnboardingFlow.tsx`)**: Minimalist opaque frosted glass window with *"Welcome to cuqui browser"*, Light/Dark switcher, Apple radius scale (`8px` / `18px` / `9999px`), `400`/`600` weight ladder, zero inner shadows, `scale(0.95)` press feedback, and no redundant Cuqui logos.
- **3 Chrome Layouts (Default = Top Bar)**:
  1. `compact-top-bar` (**Default**) — Unified `58px` frosted top header.
  2. `vertical-sidebar` — `248px` left rail with Spaces, pinned tiles, and open tabs.
  3. `collapsed-sidebar` — Zen-style `56px` compact icon rail.

## 3. Verified State & Next Steps on Remote Machine
- **Verified locally**:
  - `cargo check --workspace` passes (`0` warnings/errors in code).
  - `npm --prefix webui run build` (`tsc --noEmit && vite build`) passes (`0` errors).
- **Next steps on the remote 32 GB+ machine**:
  1. Run `python chromium/scripts/check_env.py` and `cargo test --workspace` (requires C++ linker / MSVC on Windows or `clang`/`lld` on Linux).
  2. Fetch a pinned Chromium checkout into `chromium/src/third_party/chromium/`, wire `chromium/BUILD.gn` + `chromium/args.gn`, and implement `chromium/patches/` (`cuqui://` WebUI hosts, frameless glass window, and `CuquiNetworkThrottle` adblock hook).
  3. Alternatively, wrap `webui/dist/` in a fast Electron/Chromium `WebContentsView` shell for immediate daily-driver testing.
