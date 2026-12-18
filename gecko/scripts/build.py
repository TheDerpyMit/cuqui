"""Build and optionally package Cuqui Browser (Firefox/Gecko + native Rust)."""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from bootstrap import bootstrap


def run_mach(src_dir: Path, mach_args: list[str], env: dict[str, str]) -> None:
    cmd = [sys.executable, str(src_dir / "mach"), "--no-interactive", *mach_args]
    print(f"+ {' '.join(cmd)}")
    subprocess.run(cmd, cwd=str(src_dir), env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Cuqui Browser on Firefox/Gecko.")
    parser.add_argument(
        "--mode",
        choices=("artifact", "release"),
        default="artifact",
        help="artifact = precompiled Gecko engine + Cuqui overlay; release = full C++/Rust ThinLTO compile",
    )
    parser.add_argument(
        "--package",
        action="store_true",
        help="Run ./mach package after building to produce distributable archives/installers.",
    )
    parser.add_argument(
        "--skip-fetch",
        action="store_true",
        help="Skip fetching Firefox source if already checked out.",
    )
    parser.add_argument(
        "--skip-webui",
        action="store_true",
        help="Reuse existing webui/dist without rebuilding.",
    )
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent.parent
    gecko_dir = repo_root / "gecko"
    src_dir = bootstrap(skip_fetch=args.skip_fetch, skip_webui=args.skip_webui)

    mozconfig = gecko_dir / (
        "mozconfig.artifact" if args.mode == "artifact" else "mozconfig.release"
    )
    env = os.environ.copy()
    if args.mode == "artifact":
        # Never let mach walk back to an older push for precompiled binaries.
        env["MOZ_ARTIFACT_REVISION"] = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=src_dir, text=True).strip()
        for key in ("MOZ_ARTIFACT_FILE", "MOZ_ARTIFACT_URL"):
            env.pop(key, None)
    env["MOZCONFIG"] = str(mozconfig)
    env["MACH_NO_TELEMETRY"] = "1"
    env.setdefault("MOZ_NOSPAM", "1")

    run_mach(src_dir, ["build"], env)

    obj_dir = gecko_dir / ("obj-artifact" if args.mode == "artifact" else "obj-release")
    dist_dir = obj_dir / "dist"
    if args.package:
        previous = {p: p.stat().st_mtime_ns for p in dist_dir.glob("*.win64.zip")}
        try:
            run_mach(src_dir, ["package"], env)
        except subprocess.CalledProcessError:
            # Windows artifact builds produce the ZIP, then fail on the (unavailable) installer step.
            if sys.platform != "win32" or args.mode != "artifact":
                raise
            print("Checking for a complete Windows ZIP after the installer step failed.")

        if sys.platform == "win32":
            from package_checks import verify_windows_package_preferences
            from windows_branding import brand_package

            packages = [
                p for p in dist_dir.glob("*.win64.zip")
                if p.stat().st_mtime_ns != previous.get(p) and p.stat().st_size >= 50 * 1024**2
            ]
            if not packages:
                raise RuntimeError("No new Windows browser package found")
            package = max(packages, key=lambda p: p.stat().st_size)
            brand_package(package, src_dir / "browser/branding/cuqui/firefox.ico")
            verify_windows_package_preferences(
                package, src_dir / "browser/components/cuqui/cuqui-prefs.js"
            )

    print(f"\nBuild succeeded! Object directory: {obj_dir}")
    if dist_dir.exists():
        print("Dist contents:")
        for p in sorted(dist_dir.iterdir()):
            if p.is_file() or p.name in ("bin", "cuqui", "firefox"):
                print(f"  - {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
