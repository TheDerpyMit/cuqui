# Cuqui Chromium Patch Overlay

Minimal patches applied onto a pinned upstream Chromium release tag (never commit upstream Chromium source files into `cuqui/`).

## Intended Patch Groups
1. `0001-cuqui-chrome-frameless-glass.patch` — Enables native Windows Mica/Acrylic backdrop and frameless custom window shell for Vertical Glass Sidebar & Compact Top Bar.
2. `0002-cuqui-network-adblock-hook.patch` — Wires `cuqui::CuquiNetworkThrottle` into `ChromeContentBrowserClient::CreateURLLoaderThrottles`.
3. `0003-cuqui-webui-hosts.patch` — Registers `cuqui://` internal scheme (`start`, `theme`, `reading`, `welcome`).
4. `0004-cuqui-degoogle-telemetry.patch` — Disables background Google telemetry pings and updater daemons.

## Applying Patches
```powershell
python chromium/scripts/apply_patches.py --chromium-dir "D:\chromium\src"
```
