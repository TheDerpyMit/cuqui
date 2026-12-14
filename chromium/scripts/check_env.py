"""Check Windows readiness for fetching and compiling the Cuqui Chromium (C++ + Rust) fork."""

from __future__ import annotations

import ctypes
import os
import platform
import shutil
from pathlib import Path


def get_ram_gb() -> float | None:
    if platform.system() != "Windows":
        return None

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


def find_vswhere() -> Path | None:
    candidates = [
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"))
        / "Microsoft Visual Studio"
        / "Installer"
        / "vswhere.exe",
        Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
        / "Microsoft Visual Studio"
        / "Installer"
        / "vswhere.exe",
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return None


def check_tool(name: str) -> str:
    found = shutil.which(name)
    return found if found else "MISSING"


def main() -> None:
    print("=== Cuqui Browser — Chromium Fork Readiness Check ===")
    print(f"OS: {platform.platform()}")

    ram = get_ram_gb()
    if ram is not None:
        status = "OK" if ram >= 30 else ("TIGHT (swap needed)" if ram >= 15 else "LOW")
        print(f"RAM: {ram:.1f} GB [{status}] (recommended: 32+ GB)")

    for drive in ("D:\\", "C:\\"):
        if Path(drive).exists():
            usage = shutil.disk_usage(drive)
            free_gb = usage.free / (1024**3)
            status = "OK" if free_gb >= 100 else "LOW (need ~100 GB)"
            print(f"Disk {drive} free: {free_gb:.1f} GB [{status}]")

    print("\nToolchain:")
    for tool in ("git", "python", "rustc", "cargo", "node", "npm", "gclient", "gn", "ninja"):
        print(f"  {tool:10s}: {check_tool(tool)}")

    vswhere = find_vswhere()
    print(f"  {'vswhere':10s}: {vswhere if vswhere else 'MISSING (Visual Studio 2022 C++ Desktop needed)'}")


if __name__ == "__main__":
    main()
