"""Verify Cuqui-specific files survive Gecko's desktop packaging."""

from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path


def include_cuqui_package_files(manifest: str) -> str:
    """Register files installed by moz.build in the installer allowlist."""
    for anchor, entry in (
        ("@BINPATH@/@DLL_PREFIX@xul@DLL_SUFFIX@",
         "@BINPATH@/@DLL_PREFIX@cuqui_ffi@DLL_SUFFIX@"),
        ("@RESPATH@/browser/@PREF_DIR@/firefox-branding.js",
         "@RESPATH@/browser/@PREF_DIR@/cuqui-prefs.js"),
    ):
        lines = manifest.splitlines()
        if lines.count(entry) == 1:
            continue
        if lines.count(entry) or lines.count(anchor) != 1:
            raise RuntimeError(f"Unexpected Gecko package manifest entry or anchor: {entry} / {anchor}")
        # Keep the preferences alongside the other application defaults, so
        # packaged builds load the same defaults as the unpackaged obj/dist/bin.
        lines.insert(lines.index(anchor) + 1, entry)
        manifest = "\n".join(lines) + ("\n" if manifest.endswith("\n") else "")
    return manifest


# Preference sources are declarative. Ignore formatting/comments since Gecko
# can optimize files when packing omni.ja.
PREF_DECLARATION = re.compile(
    r'\bpref\s*\(\s*("(?:\\.|[^"\\])*")\s*,\s*'
    r'("(?:\\.|[^"\\])*"|true|false|-?\d+)\s*(?:,\s*(locked))?\s*\)\s*;?'
)


def verify_windows_package_preferences(package: Path, source: Path) -> None:
    """Fail before upload if the final branded ZIP lost its application prefs."""
    pref_paths = ("defaults/preferences/cuqui-prefs.js", "defaults/pref/cuqui-prefs.js")
    candidates = []
    with zipfile.ZipFile(package) as archive:
        for entry in archive.infolist():
            if entry.filename in {"cuqui/browser/" + path for path in pref_paths}:
                candidates.append(archive.read(entry))
            elif entry.filename == "cuqui/browser/omni.ja":
                with zipfile.ZipFile(io.BytesIO(archive.read(entry))) as omni:
                    for inner in omni.infolist():
                        if inner.filename in pref_paths:
                            candidates.append(omni.read(inner))

    if len(candidates) != 1:
        raise RuntimeError(
            f"{package.name}: expected exactly one packaged browser cuqui-prefs.js, "
            f"found {len(candidates)}"
        )
    expected = PREF_DECLARATION.findall(source.read_text(encoding="utf-8"))
    actual = PREF_DECLARATION.findall(candidates[0].decode("utf-8"))
    if not expected or actual != expected:
        raise RuntimeError(f"{package.name}: packaged Cuqui preference declarations differ from source")
    print(f"Verified {len(expected)} Cuqui preference declarations in {package.name}")
