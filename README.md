# Cuqui Browser

> **Cozy Glassmorphic Atlas** — A fast, de-Googled Chromium (C++ + Rust) fork with frosted glass chrome, living Paper Shaders, Spaces, and a calm distraction-free reader.

## Quickstart

### 1. Run the Cuqui WebUI Prototype (Welcome, Themes, Shaders, Browser Chrome)
```powershell
cd webui
npm install
npm run dev
```

### 2. Run the Rust Core & FFI Tests
```powershell
cargo test --workspace
```

### 3. Check Windows Chromium Build Readiness
```powershell
python chromium/scripts/check_env.py
```

## Key Documents
- [THEME.md](./THEME.md) — Color tokens, 4-layer glassmorphism, Paper Shaders presets, typography, and Paper artboard blueprint.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Chromium patch-overlay layout, speed optimizations, and C++/Rust FFI integration.
