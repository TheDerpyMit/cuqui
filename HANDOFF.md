# Cuqui Browser — Session Handoff

Use this file to pick up seamlessly on a remote build machine, Codespace, or fresh agent session.

## 1. Project Direction
- **Engine**: **Firefox / Gecko 162.0 (C++ + Rust)** Zen-style patch-overlay browser (`gecko/VERSION` pinned to `3b3517624c5bab67b528f761ad4f6b2320c0454c`).
  - **Artifact Mode (`gecko/mozconfig.artifact`)**: Pulls precompiled Gecko binaries from Mozilla Taskcluster + compiles/bundles Cuqui's native Rust `libcuqui_ffi`, `webui/`, branding, and chrome/Necko overlay in minutes on any machine (8 GB+ RAM, ~12 GB free disk).
  - **Full Release Mode (`gecko/mozconfig.release`)**: Full C++ + Rust `--enable-lto=thin` compilation on 16+ core machines (`.devcontainer/devcontainer.json` configured for GitHub Codespaces).
- **Repo Structure**:
  - `crates/cuqui-core` — Spaces (`Personal`, `Studio`, `Roam`), idle tab sleeping, JSON serializer, theme/layout state (zero external Cargo dependencies).
  - `crates/cuqui-adblock` — Zero-allocation host & fragment ad/tracker blocker with global toggle, custom hosts, and per-site allowlist.
  - `crates/cuqui-ffi` — C-ABI `staticlib` + `cdylib` + `include/cuqui_ffi.h` loaded via Gecko `ctypes.sys.mjs`.
  - `gecko/` — Pinned Firefox 162.0 overlay (`branding/cuqui`, `components/cuqui`, `cuqui-prefs.js`) + automated `bootstrap.py`, `build.py`, and `smoke_test.py`.
  - `webui/` — React + TypeScript + Vite + `@paper-design/shaders-react` + `motion/react` packaged into `chrome://cuqui/content/webui/index.html` (`?page=welcome|start|theme|reading`) and bridged live to Firefox via `window.cuquiGecko`.

## 2. Design & Typography Decisions
- **Palette & Glass**: See [THEME.md](./THEME.md) (4 themes from `cuqui-icon.png`: *Midnight Atlas*, *Hearth Espresso*, *Morning Cuqui*, *Meadow & Collar*; 4-layer frosted glass; Paper Shaders `MeshGradient` / `GrainGradient` / `Warp`).
- **Apple × Zen Setup Language**: See [DESIGN-apple.md](./DESIGN-apple.md) (`Junicode` + `Bricolage Grotesque`).
- **3 Chrome Layouts (Default = Top Bar)**:
  1. `compact-top-bar` (**Default**) — Horizontal frosted top chrome.
  2. `vertical-sidebar` — Expanded left vertical tabs sidebar (`sidebar.verticalTabs = true`).
  3. `collapsed-sidebar` — Zen-style compact left icon rail.

## 3. Build, Test & Packaging Commands
```bash
# 1. Rust unit & FFI tests (zero warnings)
cargo test --workspace

# 2. Build WebUI production bundle
npm --prefix webui run build

# 3. Bootstrap, build & package real Gecko Cuqui Browser
python3 gecko/scripts/build.py --mode artifact --package

# 4. Run live Xvfb/headless Gecko + Rust FFI + Necko adblock smoke test
python3 gecko/scripts/smoke_test.py
```
