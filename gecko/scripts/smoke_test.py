"""End-to-end automated smoke test for the compiled Cuqui Browser (Gecko + Rust FFI)."""

from __future__ import annotations

import argparse
import http.server
import json
import os
import platform
import shutil
import socketserver
import subprocess
import tempfile
import threading
from pathlib import Path


EXPECTED_SCREENSHOTS = (
    "01-topbar-midnight-atlas.png",
    "02-sidebar-splitview-tabgroups.png",
    "03-rail-morning-cuqui.png",
    "04-welcome-onboarding.png",
)


def find_browser_binary(obj_dir: Path) -> Path:
    candidates = [
        obj_dir / "dist" / "bin" / "cuqui",
        obj_dir / "dist" / "bin" / "firefox",
        obj_dir / "dist" / "bin" / "cuqui.exe",
        obj_dir / "dist" / "bin" / "firefox.exe",
        obj_dir / "dist" / "cuqui" / "cuqui",
        obj_dir / "dist" / "cuqui" / "firefox",
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    raise FileNotFoundError(f"Could not locate built Cuqui/Firefox binary under {obj_dir / 'dist'}")


def start_test_server() -> tuple[socketserver.TCPServer, dict[str, int], int]:
    counts = {"index_hits": 0, "ok_hits": 0}
    lock = threading.Lock()

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            return

        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/" or path == "/index.html":
                with lock:
                    counts["index_hits"] += 1
                body = (
                    b"<!doctype html><html><head><title>Cuqui Smoke Test</title></head>"
                    b"<body><h1>Cuqui Gecko Test</h1>"
                    b'<style>* { cursor: crosshair !important }</style>'
                    b'<a href="#test"><span>Link</span></a><button><b>Button</b></button>'
                    b'<input type="text"><iframe srcdoc="<p style=cursor:wait!important>Frame</p>"></iframe>'
                    b'<script src="/ok.js"></script>'
                    b"</body></html>"
                )
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if path == "/ok.js":
                with lock:
                    counts["ok_hits"] += 1
                body = b"""
                  window.__cuquiOk = true;
                  function checkCursor() {
                    const frame = document.querySelector("iframe").contentDocument?.querySelector("p");
                    if (!frame || document.hidden) return;
                    const cursors = ["h1", "a span", "button b", "input"].map(
                      selector => getComputedStyle(document.querySelector(selector)).cursor
                    );
                    cursors.push(frame.ownerDocument.defaultView.getComputedStyle(frame).cursor);
                    const [normal, link, button, text, nested] = cursors;
                    let result = "pending";
                    if (cursors.slice(0, 4).every(c => c === "crosshair") && nested === "wait") {
                      result = "system";
                    } else if (cursors.every(c => c.includes("data:image/png")) &&
                               nested === normal && button === link && link.endsWith("pointer") &&
                               text.endsWith("text") && normal.endsWith("auto")) {
                      result = normal.includes(" 6 8,") ? "custom" : "preset";
                    }
                    const title = "Cuqui cursor " + result;
                    if (document.title !== title) document.title = title;
                  }
                  setInterval(checkCursor, 100);
                """
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            self.send_response(404)
            self.end_headers()

    class ThreadingServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
        daemon_threads = True

    server = ThreadingServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, counts, port


def verify_screenshots(shots_dir: Path) -> None:
    png_sig = b"\x89PNG\r\n\x1a\n"
    for name in EXPECTED_SCREENSHOTS:
        shot = shots_dir / name
        assert shot.exists(), f"Missing screenshot: {shot}"
        data = shot.read_bytes()
        assert len(data) > 1000, f"Screenshot too small ({len(data)} bytes): {shot}"
        assert data[:8] == png_sig, f"Invalid PNG header in {shot}"
    print(f"Verified {len(EXPECTED_SCREENSHOTS)} PNG screenshots in {shots_dir}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Cuqui Browser Gecko + Rust smoke test.")
    parser.add_argument(
        "--binary",
        type=Path,
        default=None,
        help="Optional path to compiled/extracted Cuqui Browser binary.",
    )
    parser.add_argument(
        "--obj-dir",
        type=Path,
        default=None,
        help="Object directory containing dist/bin/ (defaults to gecko/obj-artifact).",
    )
    parser.add_argument(
        "--screenshots-dir",
        type=Path,
        default=None,
        help="Optional directory to capture live Cuqui UI PNG screenshots.",
    )
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent.parent
    obj_dir = args.obj_dir or (repo_root / "gecko" / "obj-artifact")
    binary = args.binary or find_browser_binary(obj_dir)
    if not binary.exists():
        raise FileNotFoundError(f"Browser binary not found: {binary}")

    if args.screenshots_dir:
        args.screenshots_dir.mkdir(parents=True, exist_ok=True)

    server, counts, port = start_test_server()
    test_url = f"http://127.0.0.1:{port}/index.html"

    with tempfile.TemporaryDirectory(prefix="cuqui-smoke-") as tmp_dir:
        tmp_path = Path(tmp_dir)
        profile_dir = tmp_path / "profile"
        profile_dir.mkdir()
        report_path = tmp_path / "report.json"

        env = os.environ.copy()
        env["CUQUI_SMOKE_TEST_URL"] = test_url
        env["CUQUI_SMOKE_TEST_OUT"] = str(report_path)
        if args.screenshots_dir:
            env["CUQUI_SCREENSHOTS_DIR"] = str(args.screenshots_dir.resolve())
        env["MOZ_CRASHREPORTER_DISABLE"] = "1"
        env["MOZ_DISABLE_AUTO_SAFE_MODE"] = "1"
        if platform.system() == "Windows":
            env.setdefault("MOZ_LOG", "ChildProcessLifecycle:3,SandboxBroker:2")

        cmd = [str(binary), "--no-remote", "--profile", str(profile_dir)]
        if platform.system() == "Linux" and not env.get("DISPLAY"):
            xvfb = shutil.which("xvfb-run")
            if xvfb:
                cmd = [xvfb, "-a", "-s", "-screen 0 1280x800x24", *cmd]
            else:
                env["MOZ_HEADLESS"] = "1"

        print(f"Launching Cuqui Browser smoke test: {' '.join(cmd)}")
        try:
            proc = subprocess.run(cmd, env=env, timeout=120, capture_output=True, text=True)
        finally:
            server.shutdown()
            server.server_close()

        print(f"Exit code: {proc.returncode}")
        if proc.stdout.strip():
            print("STDOUT (tail):", "\n".join(proc.stdout.strip().splitlines()[-20:]))
        if proc.stderr.strip():
            print("STDERR (tail):", "\n".join(proc.stderr.strip().splitlines()[-20:]))

        if not report_path.exists():
            status = f"exit {proc.returncode}"
            if platform.system() == "Windows":
                code = proc.returncode & 0xFFFFFFFF
                status += f" (0x{code:08X})"
                if code == 0xC0000005:
                    status += " - native access violation"
            try:
                checkpoints = json.loads((profile_dir / "sessionCheckpoints.json").read_text(encoding="utf-8"))
                if isinstance(checkpoints, dict):
                    status += f", completed startup checkpoints: {list(checkpoints)}"
            except (OSError, ValueError):
                pass
            raise RuntimeError(f"Cuqui exited before writing the smoke report: {status}")

        report = json.loads(report_path.read_text(encoding="utf-8"))
        print("\nSmoke test report:", json.dumps(report, indent=2))
        print("Local HTTP server hits:", counts)

        assert proc.returncode == 0, f"Non-zero exit code: {proc.returncode}"
        assert report.get("error") is None, f"Browser reported error: {report.get('error')}"
        assert report.get("nativeLoaded") is True, (
            f"Native Rust library not loaded: {report.get('nativeLoadError')}"
        )
        assert str(report.get("rustVersion", "")).startswith("cuqui-core"), (
            f"Unexpected Rust version: {report.get('rustVersion')}"
        )
        assert report.get("webuiLoaded") is True, "Cuqui WebUI failed to render #root[data-cuqui-ready=true]"
        assert report.get("webuiHasBridge") is True, "window.cuquiGecko bridge missing on WebUI page"
        assert report.get("wallpaperPersists") is True, "Custom wallpaper vanished in a new tab"
        assert report.get("wallpaperWordmarkTransparent") is True, "Custom wallpaper has an opaque wordmark backing"
        assert report.get("privacyPrefsDisabled") is True, (
            "Telemetry or icon preferences are not locked off: "
            f"{report.get('privacyPrefDetails')}"
        )
        assert 0 < report.get("compactNavHeight", 0) < report.get("standardNavHeight", 0), (
            f"Compact toolbar did not shrink: {report.get('standardNavHeight')} -> {report.get('compactNavHeight')}"
        )
        assert report.get("geckoSettingsCleaned") is True, "Gecko Settings name or duplicate controls regressed"
        assert report.get("updateSettingsLinkWorks") is True, "Cuqui Updates settings anchor or tab reuse failed"
        assert report.get("performanceProfilerWorks") is True, "Performance profiler did not return live process data"
        assert report.get("tweaksSettingsWork") is True, "Tweaks navigation or Unlockify switch failed"
        assert report.get("signatureThemesWork") is True, "Signature Themes did not apply the matching shader"
        assert report.get("testPageLoaded") is True, "Failed to load local HTTP test page"
        assert counts["ok_hits"] >= 1, f"Expected /ok.js to load, got {counts}"
        assert report.get("spacesSwitched") is True, "Space switching failed"
        assert report.get("tabGroupCreated") is True, "Tab group creation failed"
        assert report.get("splitViewCreated") is True, "Split View creation failed"
        assert report.get("tabSnapWorks") is True, "Tab snap layout or cleanup failed"
        assert report.get("tabDiscarded") is True, "Idle/background tab discarding failed"
        assert report.get("chromeCssLoaded") is True, "cuqui-chrome.css not loaded (--cuqui-accent missing)"
        assert report.get("controlsVisible") is True, "Cuqui toolbar controls not visible in #nav-bar"
        assert report.get("toolbarButtonsWork") is True, "Cuqui toolbar buttons did not execute commands"

        if args.screenshots_dir:
            assert 0 < report.get("railCollapsedWidth", 999) < 110, (
                f"Expected collapsed rail width in (0, 110), got {report.get('railCollapsedWidth')}"
            )
            assert report.get("topbarSidebarHidden") is True, (
                "Sidebar still visible when switched back to compact-top-bar"
            )
            assert report.get("welcomeWindowVisible") is True, (
                "Welcome onboarding window did not settle before screenshot"
            )
            verify_screenshots(args.screenshots_dir.resolve())

    print("\nALL CUQUI GECKO + RUST SMOKE ASSERTIONS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
