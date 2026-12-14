"""Apply Cuqui Browser git patches onto an upstream Chromium checkout."""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply Cuqui patches to a Chromium checkout.")
    parser.add_argument(
        "--chromium-dir",
        required=True,
        type=Path,
        help="Path to the upstream Chromium src/ checkout.",
    )
    args = parser.parse_args()

    patches_dir = Path(__file__).resolve().parent.parent / "patches"
    patches = sorted(patches_dir.glob("*.patch"))
    if not patches:
        print(f"No .patch files found in {patches_dir}. Nothing to apply.")
        return 0

    for patch in patches:
        print(f"Applying {patch.name}...")
        result = subprocess.run(
            ["git", "-C", str(args.chromium_dir), "apply", "--check", str(patch)],
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            print(f"Conflict checking {patch.name}:\n{result.stderr}")
            return result.returncode
        subprocess.run(
            ["git", "-C", str(args.chromium_dir), "apply", str(patch)],
            check=True,
        )
    print(f"Applied {len(patches)} patch(es) cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
