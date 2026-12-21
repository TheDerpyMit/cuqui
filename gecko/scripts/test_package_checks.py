"""Regression coverage for the packaged Windows browser defaults."""

import io
import tempfile
import unittest
import zipfile
from pathlib import Path

from bootstrap import build_metadata, version_cuqui_chrome
from firefox_release import patch_level
from package_checks import include_cuqui_package_files, verify_windows_package_preferences


class PackageChecksTest(unittest.TestCase):
    def test_release_identity(self):
        info = {"FIREFOX_VERSION": "162.0.2", "SECURITY_VERSION": "162.0.1",
                "SECURITY_DATE": "2026-12-10"}
        env = {"GITHUB_RUN_NUMBER": "27", "GITHUB_RUN_ATTEMPT": "2"}
        self.assertEqual(build_metadata(info, env)["releaseRun"], 0)
        env["CUQUI_RELEASE_TAG"] = "v0.2.4-alpha"
        build = build_metadata(info, env)
        self.assertEqual(build["cuqui"], "v0.2.4-alpha (build 27.2)")
        self.assertEqual((build["releaseRun"], build["attempt"]), (27, 2))
        self.assertEqual((build["engine"], build["patch"], build["date"]),
                         ("162.0.2", "162.0.1", "2026-12-10"))
        env["CUQUI_RELEASE_TAG"] = "main"
        with self.assertRaises(ValueError):
            build_metadata(info, env)

    def test_latest_included_security_release(self):
        notices = "Fixed in Firefox 162.0.3< Fixed in Firefox 162.0.1< Fixed in Firefox 162<"
        releases = {"firefox-162.0.1": {"date": "2026-12-10"}}
        self.assertEqual(patch_level("162.0.2", notices, releases), ("162.0.1", "2026-12-10"))
        self.assertEqual(patch_level("162.0.2", "", releases), ("", ""))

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

    def test_chrome_module_versioning_updates_native_settings_and_startup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            chrome = root / "browser/components/cuqui/CuquiChrome.sys.mjs"
            manifest = root / "browser/components/BrowserComponents.manifest"
            mozbuild = chrome.with_name("moz.build")
            about = root / "browser/components/preferences/config/about-firefox.mjs"
            chrome.parent.mkdir(parents=True)
            about.parent.mkdir(parents=True)
            chrome.write_text("export const CuquiChrome = {};", encoding="utf-8")
            mozbuild.write_text('"CuquiChrome.sys.mjs"\n', encoding="utf-8")
            manifest.write_text(
                "category browser-window-delayed-startup moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs CuquiChrome.init\n"
                "category browser-window-unload-delayed-startup moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs CuquiChrome.uninit\n",
                encoding="utf-8",
            )
            about.write_text(
                'ChromeUtils.importESModule("moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs");\n',
                encoding="utf-8",
            )
            first = version_cuqui_chrome(root)
            self.assertTrue(first.is_file())
            self.assertFalse(chrome.exists())
            self.assertNotEqual(first.name, chrome.name)
            for path in (mozbuild, manifest, about):
                self.assertIn(first.name, path.read_text(encoding="utf-8"))
                self.assertNotIn(chrome.name, path.read_text(encoding="utf-8"))
            # Reused checkouts keep the previous native settings and startup paths.
            first.unlink()
            chrome.write_text("export const CuquiChrome = { changed: true };", encoding="utf-8")
            mozbuild.write_text('"CuquiChrome.sys.mjs"\n', encoding="utf-8")
            second = version_cuqui_chrome(root)
            self.assertTrue(second.is_file())
            self.assertNotEqual(first.name, second.name)
            for path in (mozbuild, manifest, about):
                self.assertIn(second.name, path.read_text(encoding="utf-8"))
                self.assertNotIn(first.name, path.read_text(encoding="utf-8"))
            self.assertEqual(manifest.read_text(encoding="utf-8").count(second.name), 2)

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
