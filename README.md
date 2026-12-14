# Cuqui Browser

> **Cozy Glassmorphic Atlas** — A fast, de-Mozilla'd **Firefox / Gecko (C++ + Rust)** browser fork with frosted glass chrome, living Paper Shaders, Spaces, native Firefox Add-ons support, and a calm distraction-free reader.

## Quickstart

### 1. Check Environment Readiness
```bash
python3 gecko/scripts/check_env.py
```

### 2. Build & Package the Native Gecko Browser (Fast Artifact Build)
Fetches pinned Firefox 162.0 (`gecko/VERSION`), builds `crates/cuqui-ffi` + `webui/`, overlays Cuqui branding/chrome/Spaces/Necko Rust adblocker, pulls Mozilla's precompiled Gecko engine binaries, and compiles & packages Cuqui Browser:
```bash
python3 gecko/scripts/build.py --mode artifact --package
```
To verify the compiled browser end-to-end (native Rust `js-ctypes` loading, live Necko adblocking, Cuqui WebUI, Space switching, and idle tab discarding):
```bash
python3 gecko/scripts/smoke_test.py
```

### 3. Full C++ + Rust ThinLTO Release Build (16+ Cores / Codespaces)
Open in a **16-core GitHub Codespace** (`.devcontainer/devcontainer.json` included) or local workstation (16+ GB RAM, ~45 GB free disk):
```bash
python3 gecko/scripts/build.py --mode release --package
```

### 4. Standalone UI & Rust Tests
```bash
# Rust workspace tests (cuqui-core, cuqui-adblock, cuqui-ffi)
cargo test --workspace

# WebUI prototype standalone dev server
cd webui && npm install && npm run dev
```

## Key Documents
- [THEME.md](./THEME.md) — Color tokens, 4-layer glassmorphism, Paper Shaders presets, typography, and Paper artboard blueprint.
- [DESIGN-apple.md](./DESIGN-apple.md) — Onboarding setup language (`Junicode` + `Bricolage Grotesque`).
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Firefox / Gecko patch-overlay layout, speed optimizations, and Rust FFI integration.
- [HANDOFF.md](./HANDOFF.md) — Current verified state and development workflow.
