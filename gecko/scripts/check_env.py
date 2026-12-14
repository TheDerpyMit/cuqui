"""Cross-platform readiness checker for Cuqui Browser (Firefox/Gecko + Rust)."""

from __future__ import annotations

import os
import platform
import shutil
from pathlib import Path


def get_ram_gb() -> float | None:
    system = platform.system()
    if system == "Linux" and Path("/proc/meminfo").exists():
        for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
            if line.startswith("MemTotal:"):
                kb = int(line.split()[1])
                return kb / (1024**2)
    if system == "Windows":
        import ctypes

        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]

        stat = MEMORYSTATUSEX()
        stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
            return stat.ullTotalPhys / (1024**3)
    return None


def check_tool(name: str) -> str:
    found = shutil.which(name)
    return found if found else "MISSING"


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent.parent
    usage = shutil.disk_usage(repo_root)
    free_gb = usage.free / (1024**3)
    ram_gb = get_ram_gb()

    print("=== Cuqui Browser — Firefox/Gecko + Rust Build Readiness ===")
    print(f"OS      : {platform.platform()}")
    print(f"Repo    : {repo_root}")
    if ram_gb is not None:
        artifact_ram = "OK" if ram_gb >= 4 else "LOW"
        release_ram = "OK" if ram_gb >= 16 else "ARTIFACT-ONLY (16+ GB needed for full C++/LTO)"
        print(f"RAM     : {ram_gb:.1f} GB [Artifact: {artifact_ram} | Full Release: {release_ram}]")
    print(
        f"Disk    : {free_gb:.1f} GB free "
        f"[Artifact: {'OK' if free_gb >= 12 else 'LOW (~12 GB)'} | "
        f"Full Release: {'OK' if free_gb >= 45 else 'TIGHT (~45 GB)'}]"
    )

    print("\nCore Toolchain:")
    for tool in ("git", "python3", "rustc", "cargo", "node", "npm", "tar", "xz", "zip", "unzip"):
        print(f"  {tool:10s}: {check_tool(tool)}")

    print("\nOptional Full-Build / Headless Test Tools:")
    for tool in ("clang", "clang++", "lld", "m4", "nasm", "cbindgen", "xvfb-run"):
        print(f"  {tool:10s}: {check_tool(tool)}")

    try:
        import PIL  # noqa: F401
        pil_status = "OK"
    except ImportError:
        pil_status = "MISSING (pip install pillow recommended for multi-size branding icons)"
    print(f"  {'pillow':10s}: {pil_status}")

    if os.environ.get("CODESPACES") == "true":
        print("\nEnvironment: GitHub Codespaces detected.")


if __name__ == "__main__":
    main()
