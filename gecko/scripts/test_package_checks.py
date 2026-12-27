"""Regression coverage for the packaged Windows browser defaults."""

import io
import tempfile
import unittest
import zipfile
from pathlib import Path

from bootstrap import (
    apply_startup_compatibility,
    apply_cuqui_guard_art,
    apply_cuqui_menu_branding,
    apply_gecko_settings_cleanup,
    build_metadata,
    normalize_cuqui_module_refs,
    version_cuqui_chrome,
)
from firefox_release import patch_level
from package_checks import include_cuqui_package_files, verify_windows_package_preferences


class PackageChecksTest(unittest.TestCase):
    def test_startup_observers_respect_disabled_services_on_repeated_builds(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            crash = root / "toolkit/components/crashes/CrashService.sys.mjs"
            update = root / "toolkit/mozapps/update/UpdateServiceStub.sys.mjs"
            installer = root / "browser/components/installerprefs/InstallerPrefs.sys.mjs"
            for path in (crash, update, installer):
                path.parent.mkdir(parents=True)
            crash.write_text(
                '    if (processType === Ci.nsIXULRuntime.PROCESS_TYPE_IPDLUNITTEST) {\n'
                '        // Side-effect is the singleton is instantiated.\n        Services.crashmanager;',
                encoding="utf-8")
            update.write_text('  get updateDisabled() {\n    return (', encoding="utf-8")
            installer.write_text('const INSTALLER_PREFS_LIST = ["installer.taskbarpin.win10.enabled"];',
                                 encoding="utf-8")
            for _ in range(2):
                apply_startup_compatibility(root)
            self.assertEqual(crash.read_text().count("AppConstants.MOZ_CRASHREPORTER"), 2)
            self.assertEqual(update.read_text().count("if (!AppConstants.MOZ_UPDATER) return true;"), 1)
            self.assertIn("INSTALLER_PREFS_LIST = [];", installer.read_text())

    def test_guard_art_rebrands_only_the_protected_state(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            panel = root / "browser/themes/shared/controlcenter/panel.css"
            panel.parent.mkdir(parents=True)
            panel.write_text(
                '--trustpanel-image-legacy: url(chrome://browser/skin/trustpanel-graphic-enabled.svg);\n'
                '--trustpanel-image-nova: url(chrome://browser/content/controlcenter/assets/breach-alert-shield-check.svg);\n'
                '--trustpanel-image-legacy: url(chrome://browser/skin/trustpanel-graphic-warning.svg);\n'
                '--trustpanel-image-nova: url(chrome://browser/content/controlcenter/assets/breach-alert-shield-cross.svg);\n',
                encoding="utf-8",
            )
            apply_cuqui_guard_art(root)
            patched = panel.read_text(encoding="utf-8")
            apply_cuqui_guard_art(root)
            self.assertEqual(patched, panel.read_text(encoding="utf-8"))
            self.assertEqual(patched.count("chrome://cuqui/content/cuqui-guard.png"), 2)
            self.assertIn("trustpanel-graphic-warning.svg", patched)
            self.assertIn("breach-alert-shield-cross.svg", patched)

    def test_cuqui_menu_branding(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            menu = root / "browser/components/asrouter/modules/MenuMessage.sys.mjs"
            ai = root / "browser/components/preferences/config/aiFeatures.mjs"
            menu.parent.mkdir(parents=True)
            ai.parent.mkdir(parents=True)
            menu.write_text(
                "if (!message || lazy.AppMenuNotifications.activeNotification) {\n"
                "const msgContainer = this.hidePxiMenuMessage(browser);\n\n"
                "    // Respect message type signed-in render rules (fxa_cta suppresses by default)\n",
                encoding="utf-8",
            )
            ai.write_text('src: "chrome://browser/skin/preferences/fox-ai.svg",\n', encoding="utf-8")
            apply_cuqui_menu_branding(root)
            before = menu.read_text(), ai.read_text()
            apply_cuqui_menu_branding(root)
            self.assertEqual(before, (menu.read_text(), ai.read_text()))
            self.assertEqual(before[0].count("this.MESSAGE_TYPES.FXA_CTA"), 2)
            self.assertIn("lazy.AppMenuNotifications.activeNotification", before[0])
            self.assertIn("chrome://branding/content/icon64.png", before[1])
            self.assertNotIn("fox-ai.svg", before[1])

    def test_gecko_settings_cleanup(self):
        preferences = "browser/components/preferences/"
        localization = "browser/locales/en-US/browser/"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            files = {
                preferences + "preferences.js": (
                    '  home: {\n'
                    '    groupIds: ["defaultBrowserHome", "startupHome", "homepage", "home"],\n'
                    '  },\n  tabsBrowsing: {\n    groupIds: [\n'
                    '      "browserLayout",\n      "tabs",\n      "performance",\n'
                    '    ],\n  },\n'
                ),
                preferences + "main.inc.xhtml": (
                    '<!-- Browser layout -->\n'
                    '<html:setting-group groupid="browserLayout" data-category="paneGeneral" '
                    'data-subcategory="layout" data-srd-migrated="" hidden="true"></html:setting-group>\n'
                    '<html:setting-group groupid="appearance" />\n'
                ),
                preferences + "main.js": (
                    '    initSettingGroup("browserLayout");\n'
                    '    initSettingGroup("appearance");\n'
                    '    initSettingGroup("tabs");\n'
                ),
                localization + "preferences/preferences.ftl": (
                    'settings-page-title = Settings\n\n'
                    'category-nav-heading =\n    .heading = Settings\n\n'
                    'search-input-box2 =\n    .style = width: 15.4em\n'
                    '    .placeholder = Find in Settings\n'
                    'unrelated-settings = Settings\n'
                ),
                localization + "appmenu.ftl": 'appmenuitem-settings =\n    .label = Settings\n',
                localization + "menubar.ftl": 'menu-settings =\n    .label = Settings\n    .accesskey = S\n',
            }
            for name, content in files.items():
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(content, encoding="utf-8")

            apply_gecko_settings_cleanup(root)
            patched = {name: (root / name).read_text(encoding="utf-8") for name in files}
            pane_config = patched[preferences + "preferences.js"]
            self.assertIn('groupIds: ["defaultBrowserHome", "startupHome", "homepage"],', pane_config)
            self.assertIn('      "tabs",\n      "performance",', pane_config)
            self.assertNotIn('"home"', pane_config)
            self.assertNotIn('"browserLayout"', pane_config)
            self.assertNotIn('groupid="browserLayout"', patched[preferences + "main.inc.xhtml"])
            self.assertIn('groupid="appearance"', patched[preferences + "main.inc.xhtml"])
            self.assertNotIn('initSettingGroup("browserLayout")', patched[preferences + "main.js"])
            self.assertIn('initSettingGroup("tabs")', patched[preferences + "main.js"])
            ftl = patched[localization + "preferences/preferences.ftl"]
            self.assertIn("settings-page-title = Gecko Settings", ftl)
            self.assertIn(".heading = Gecko Settings", ftl)
            self.assertIn(".placeholder = Find in Gecko Settings", ftl)
            self.assertIn("unrelated-settings = Settings", ftl)
            self.assertIn(".label = Gecko Settings", patched[localization + "appmenu.ftl"])
            self.assertIn(".label = Gecko Settings", patched[localization + "menubar.ftl"])
            self.assertIn(".accesskey = S", patched[localization + "menubar.ftl"])
            # Local rebuilds of a previously patched checkout must be safe.
            apply_gecko_settings_cleanup(root)
            self.assertEqual(
                {name: (root / name).read_text(encoding="utf-8") for name in files}, patched
            )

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

    def test_all_cuqui_modules_version_together_and_rewrite_upstream_refs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cuqui = root / "browser/components/cuqui"
            cuqui.mkdir(parents=True)
            manifest = root / "browser/components/BrowserComponents.manifest"
            mozbuild = cuqui / "moz.build"
            about = root / "browser/components/preferences/config/about-firefox.mjs"
            tabbrowser = root / "browser/components/tabbrowser/Tabbrowser.sys.mjs"
            shell = root / "browser/components/shell/ShellService.sys.mjs"
            migrator = root / "browser/components/migration/ChromeProfileMigrator.sys.mjs"
            for path in (about, tabbrowser, shell, migrator):
                path.parent.mkdir(parents=True, exist_ok=True)

            (cuqui / "CuquiChrome.sys.mjs").write_text(
                'import { toggleQuickSearch } from "moz-src:///browser/components/cuqui/CuquiSearch.sys.mjs";\n'
                "export const CuquiChrome = { toggleQuickSearch };\n",
                encoding="utf-8",
            )
            (cuqui / "CuquiSearch.sys.mjs").write_text(
                'import { mount } from "moz-src:///browser/components/cuqui/CuquiSearchGlass.sys.mjs";\n'
                "export function toggleQuickSearch() { return mount(); }\n",
                encoding="utf-8",
            )
            (cuqui / "CuquiSearchGlass.sys.mjs").write_text(
                "export function mount() { return 1; }\n",
                encoding="utf-8",
            )
            (cuqui / "CuquiMedia.sys.mjs").write_text(
                'ChromeUtils.registerWindowActor("CuquiMedia", {\n'
                '  parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs" },\n'
                '  child: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiMediaChild.sys.mjs" },\n'
                "});\n",
                encoding="utf-8",
            )
            (cuqui / "CuquiMediaChild.sys.mjs").write_text("export class CuquiMediaChild {}\n", encoding="utf-8")
            (cuqui / "CuquiAddons.sys.mjs").write_text("export const CuquiAddons = {};\n", encoding="utf-8")
            (cuqui / "CuquiWindowsDefault.sys.mjs").write_text("export function requestWindowsDefaultBrowser() {}\n", encoding="utf-8")
            mozbuild.write_text(
                '"CuquiAddons.sys.mjs",\n"CuquiChrome.sys.mjs",\n"CuquiMedia.sys.mjs",\n'
                '"CuquiMediaChild.sys.mjs",\n"CuquiSearch.sys.mjs",\n"CuquiSearchGlass.sys.mjs",\n'
                '"CuquiWindowsDefault.sys.mjs",\n',
                encoding="utf-8",
            )
            manifest.write_text(
                "category browser-window-delayed-startup moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs CuquiChrome.init\n",
                encoding="utf-8",
            )
            about.write_text(
                'ChromeUtils.importESModule("moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs");\n',
                encoding="utf-8",
            )
            tabbrowser.write_text(
                'import { hasProtectedMedia } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";\n',
                encoding="utf-8",
            )
            shell.write_text(
                'ChromeUtils.importESModule("moz-src:///browser/components/cuqui/CuquiWindowsDefault.sys.mjs");\n',
                encoding="utf-8",
            )
            migrator.write_text(
                'CuquiAddons: "moz-src:///browser/components/cuqui/CuquiAddons.sys.mjs",\n',
                encoding="utf-8",
            )

            first_chrome = version_cuqui_chrome(root)
            digest1 = first_chrome.name.removesuffix(".sys.mjs").split("-", 1)[1]
            for stem in ("CuquiChrome", "CuquiSearch", "CuquiSearchGlass", "CuquiMedia", "CuquiMediaChild", "CuquiAddons", "CuquiWindowsDefault"):
                self.assertTrue((cuqui / f"{stem}-{digest1}.sys.mjs").is_file())
                self.assertFalse((cuqui / f"{stem}.sys.mjs").exists())
                self.assertIn(f"{stem}-{digest1}.sys.mjs", mozbuild.read_text(encoding="utf-8"))
            self.assertIn(f"CuquiSearch-{digest1}.sys.mjs", first_chrome.read_text(encoding="utf-8"))
            self.assertIn(f"CuquiSearchGlass-{digest1}.sys.mjs", (cuqui / f"CuquiSearch-{digest1}.sys.mjs").read_text(encoding="utf-8"))
            media_text = (cuqui / f"CuquiMedia-{digest1}.sys.mjs").read_text(encoding="utf-8")
            self.assertIn(f"CuquiMedia-{digest1}.sys.mjs", media_text)
            self.assertIn(f"CuquiMediaChild-{digest1}.sys.mjs", media_text)
            self.assertIn(f"CuquiMedia-{digest1}.sys.mjs", tabbrowser.read_text(encoding="utf-8"))
            self.assertIn(f"CuquiWindowsDefault-{digest1}.sys.mjs", shell.read_text(encoding="utf-8"))
            self.assertIn(f"CuquiAddons-{digest1}.sys.mjs", migrator.read_text(encoding="utf-8"))

            # Modifying ONLY a leaf module must rotate the digest for every module,
            # and normalizing upstream refs must make reused checkouts idempotent.
            normalize_cuqui_module_refs(root)
            self.assertIn("CuquiMedia.sys.mjs", tabbrowser.read_text(encoding="utf-8"))
            self.assertIn("CuquiWindowsDefault.sys.mjs", shell.read_text(encoding="utf-8"))
            self.assertIn("CuquiAddons.sys.mjs", migrator.read_text(encoding="utf-8"))
            for path in list(cuqui.glob("Cuqui*.sys.mjs")):
                stem = path.name.removesuffix(".sys.mjs").split("-", 1)[0]
                path.rename(cuqui / f"{stem}.sys.mjs")
            for path in cuqui.glob("Cuqui*.sys.mjs"):
                path.write_text(path.read_text(encoding="utf-8").replace(f"-{digest1}", ""), encoding="utf-8")
            mozbuild.write_text(mozbuild.read_text(encoding="utf-8").replace(f"-{digest1}", ""), encoding="utf-8")
            (cuqui / "CuquiSearchGlass.sys.mjs").write_text("export function mount() { return 2; }\n", encoding="utf-8")

            second_chrome = version_cuqui_chrome(root)
            digest2 = second_chrome.name.removesuffix(".sys.mjs").split("-", 1)[1]
            self.assertNotEqual(digest1, digest2)
            self.assertTrue((cuqui / f"CuquiSearch-{digest2}.sys.mjs").is_file())
            self.assertIn(f"CuquiSearch-{digest2}.sys.mjs", second_chrome.read_text(encoding="utf-8"))

    def test_windows_installer_purges_startup_caches_on_update(self):
        scripts_dir = Path(__file__).resolve().parent
        script = (scripts_dir / "cuqui-windows.iss").read_text(encoding="utf-8")
        self.assertIn("-purgecaches", script)
        self.assertIn("PurgeCuquiStartupCaches", script)
        self.assertIn("LastPlatformDir=", script)
        self.assertIn("ProfileHasCuquiPrefs", script)
        self.assertIn('user_pref("cuqui.', script)
        self.assertIn("WritePurgeCachesMarker", script)
        self.assertIn(r"\.purgecaches", script)
        self.assertIn('[UninstallDelete]', script)
        self.assertIn(r'Name: "{app}\browser\.purgecaches"', script)
        self.assertIn("MarkUpdatedProfileForBinding", script)
        self.assertIn(".cuqui-bind-install", script)
        self.assertIn("SaveStringsToUTF8FileWithoutBOM", script)

        branding = (scripts_dir / "windows_branding.py").read_text(encoding="utf-8")
        self.assertIn("cuqui/browser/.purgecaches", branding)

        chrome = (
            scripts_dir.parent / "overlay/browser/components/cuqui/CuquiChrome.sys.mjs"
        ).read_text(encoding="utf-8")
        self.assertIn('Services.prefs.getBoolPref("cuqui.onboardingCompleted", false)', chrome)
        self.assertIn("invalidateCachesOnRestart", chrome)
        self.assertIn("CuquiUpdates.bindUpdatedInstallProfile()", chrome)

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
