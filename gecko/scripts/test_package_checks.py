"""Regression coverage for the packaged Windows browser defaults."""

import io
import tempfile
import unittest
import zipfile
from pathlib import Path

from package_checks import include_cuqui_package_files, verify_windows_package_preferences


class PackageChecksTest(unittest.TestCase):
    def test_manifest_includes_cuqui_files_idempotently(self):
        original = (
            "@BINPATH@/@DLL_PREFIX@xul@DLL_SUFFIX@\n"
            "; [Default Preferences]\n"
            "@RESPATH@/browser/@PREF_DIR@/firefox.js\n"
            "@RESPATH@/browser/@PREF_DIR@/firefox-branding.js\n"
            "@RESPATH@/greprefs.js\n"
        )
        patched = include_cuqui_package_files(original)
        self.assertIn("@BINPATH@/@DLL_PREFIX@cuqui_ffi@DLL_SUFFIX@\n", patched)
        self.assertIn("@RESPATH@/browser/@PREF_DIR@/cuqui-prefs.js\n", patched)
        self.assertEqual(include_cuqui_package_files(patched), patched)
        with self.assertRaisesRegex(RuntimeError, "firefox-branding.js"):
            include_cuqui_package_files(original.replace("firefox-branding.js", "renamed.js"))

    def test_package_contains_current_preferences(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "cuqui-prefs.js"
            source.write_text('pref("telemetry.example", false, locked);\n', encoding="utf-8")
            package = Path(directory) / "cuqui.win64.zip"
            inner_path = "defaults/preferences/cuqui-prefs.js"
            contents = source.read_bytes()

            def write_package(inner=None, loose=None):
                omni = io.BytesIO()
                with zipfile.ZipFile(omni, "w") as jar:
                    if inner is not None:
                        jar.writestr(inner_path, inner)
                with zipfile.ZipFile(package, "w") as archive:
                    archive.writestr("cuqui/browser/omni.ja", omni.getvalue())
                    if loose is not None:
                        archive.writestr("cuqui/browser/" + inner_path, loose)

            write_package(inner=contents)
            verify_windows_package_preferences(package, source)
            write_package(loose=b'pref("telemetry.example",false,locked);')
            verify_windows_package_preferences(package, source)
            write_package()
            with self.assertRaisesRegex(RuntimeError, "found 0"):
                verify_windows_package_preferences(package, source)
            write_package(inner=contents, loose=contents)
            with self.assertRaisesRegex(RuntimeError, "found 2"):
                verify_windows_package_preferences(package, source)
            write_package(inner=b'pref("telemetry.example",true);')
            with self.assertRaisesRegex(RuntimeError, "differ from source"):
                verify_windows_package_preferences(package, source)


if __name__ == "__main__":
    unittest.main()
