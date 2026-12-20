"""Install and uninstall a generated Cuqui installer on a disposable Windows CI runner."""

import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import winreg

CLIENT = r"Software\Clients\StartMenuInternet\Cuqui"
CAPABILITIES = CLIENT + r"\Capabilities"
REGISTERED = r"Software\RegisteredApplications"
CLASSES = r"Software\Classes"
EXTENSIONS = (".htm", ".html", ".shtml", ".xht", ".xhtml")


def get_value(key, name=""):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key, 0, winreg.KEY_READ) as handle:
            return winreg.QueryValueEx(handle, name)[0]
    except FileNotFoundError:
        return None


def user_choices():
    keys = [
        rf"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\{scheme}\UserChoice"
        for scheme in ("http", "https")
    ] + [
        rf"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\{ext}\UserChoice"
        for ext in EXTENSIONS
    ]
    return {key: (get_value(key, "ProgId"), get_value(key, "Hash")) for key in keys}


def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or not os.environ.get("RUNNER_TEMP"):
        raise RuntimeError("Run this installer test only on a disposable GitHub Actions runner")
    installer = Path(sys.argv[1]).resolve(strict=True)
    if get_value(REGISTERED, "Cuqui Browser") is not None or get_value(CLIENT) is not None:
        raise RuntimeError("Cuqui is already installed; refusing to overwrite it")
    previous_choices = user_choices()
    with tempfile.TemporaryDirectory(prefix="Cuqui installer test ", dir=os.environ["RUNNER_TEMP"]) as temp:
        directory = Path(temp) / "Cuqui Browser"
        exe = directory / "cuqui.exe"
        arguments = ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"]
        try:
            subprocess.run([str(installer), *arguments, f"/DIR={directory}"], check=True, timeout=240)
            assert exe.is_file(), "Cuqui executable was not installed"
            assert get_value(REGISTERED, "Cuqui Browser") == CAPABILITIES
            assert get_value(CLIENT) == "Cuqui Browser"
            assert get_value(CAPABILITIES, "ApplicationName") == "Cuqui Browser"
            assert get_value(CAPABILITIES, "ApplicationIcon") == f'"{exe}",0'
            for protocol in ("http", "https"):
                assert get_value(CAPABILITIES + r"\URLAssociations", protocol) == "CuquiBrowser.URL"
            for ext in EXTENSIONS:
                assert get_value(CAPABILITIES + r"\FileAssociations", ext) == "CuquiBrowser.HTML"
                assert get_value(CLASSES + "\\" + ext + r"\OpenWithProgids", "CuquiBrowser.HTML") == ""
            for kind in ("URL", "HTML"):
                assert get_value(CLASSES + rf"\CuquiBrowser.{kind}\shell\open\command") == f'"{exe}" -osint -url "%1"'
            assert get_value(CLASSES + r"\CuquiBrowser.URL", "URL Protocol") == ""
            assert user_choices() == previous_choices, "Installer changed the user's defaults"
            if "--verify-reinstall" in sys.argv[2:]:
                # A later installer must retain a manually selected install folder.
                subprocess.run([str(installer), *arguments], check=True, timeout=240)
                assert get_value(CLASSES + r"\CuquiBrowser.URL\shell\open\command") == f'"{exe}" -osint -url "%1"'
                assert user_choices() == previous_choices, "Reinstall changed the user's defaults"
        finally:
            uninstaller = directory / "unins000.exe"
            if uninstaller.is_file():
                subprocess.run([str(uninstaller), *arguments], check=True, timeout=240)
                # Inno may continue cleanup in a temporary child process.
                deadline = time.monotonic() + 60
                while uninstaller.exists() and time.monotonic() < deadline:
                    time.sleep(0.25)
        assert get_value(REGISTERED, "Cuqui Browser") is None
        assert get_value(CLIENT) is None
        for kind in ("URL", "HTML"):
            assert get_value(CLASSES + rf"\CuquiBrowser.{kind}") is None
        for ext in EXTENSIONS:
            assert get_value(CLASSES + "\\" + ext + r"\OpenWithProgids", "CuquiBrowser.HTML") is None
        assert user_choices() == previous_choices, "Uninstaller changed the user's defaults"
    print("Windows installer registered Cuqui correctly and cleaned up on uninstall.")


if __name__ == "__main__":
    main()
