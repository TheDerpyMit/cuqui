"""Compile the branded, per-user Cuqui Windows installer with Inno Setup 6.7.1+."""

from __future__ import annotations

import argparse
import os
from pathlib import Path
import re
import subprocess
import tempfile

from installer_brand import generate

SCRIPT = Path(__file__).resolve().with_name("cuqui-windows.iss")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package-folder", required=True, type=Path)
    parser.add_argument("--output-folder", required=True, type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--asset-name", required=True)
    parser.add_argument("--alpha", action="store_true")
    parser.add_argument(
        "--iscc", type=Path,
        default=Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "Inno Setup 6" / "ISCC.exe",
    )
    args = parser.parse_args()
    package = args.package_folder.resolve(strict=True)
    if not (package / "cuqui.exe").is_file():
        parser.error("The package must be an extracted Cuqui browser containing cuqui.exe")
    if not re.fullmatch(r"\d+(?:\.\d+){1,3}", args.version):
        parser.error("Invalid numeric browser version")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", args.asset_name):
        parser.error("Invalid installer asset name")
    compiler = args.iscc.resolve(strict=True)
    output = args.output_folder.resolve()
    output.mkdir(parents=True, exist_ok=True)

    # A small temporary branding bundle, never an extra dependency at install time.
    with tempfile.TemporaryDirectory(prefix="cuqui-installer-brand-") as brand:
        generate(Path(brand))
        subprocess.run(
            [
                str(compiler),
                f"/DCuquiVersion={args.version}",
                f"/DPackageFolder={package}",
                f"/DOutputFolder={output}",
                f"/DAssetName={args.asset_name}",
                f"/DBrandFolder={brand}",
                *(["/DCuquiAlpha"] if args.alpha else []),
                str(SCRIPT),
            ],
            check=True,
        )

    installer = output / (args.asset_name + ".exe")
    if not installer.is_file() or not installer.stat().st_size:
        raise RuntimeError("Inno Setup did not produce the expected installer")
    print(f"Created {installer}")


if __name__ == "__main__":
    main()
