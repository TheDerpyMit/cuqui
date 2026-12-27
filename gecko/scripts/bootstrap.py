"""Fetch the selected Firefox/Gecko revision source and apply Cuqui's Rust FFI, WebUI, branding, and chrome overlay."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import base64
import platform
import re
import shutil
import subprocess
from pathlib import Path
from package_checks import include_cuqui_package_files


CUQUI_CHROME_MODULE = re.compile(r"\bCuquiChrome(?:-[0-9a-f]{16}|[0-9a-f]{16})?\.sys\.mjs\b")
CUQUI_MODULE_REF = re.compile(
    r"\b(Cuqui[A-Za-z][A-Za-z0-9_]*?)(?:-[0-9a-f]{16}|[0-9a-f]{16})?\.sys\.mjs\b"
)
UPSTREAM_CUQUI_MODULE_FILES = (
    "browser/components/preferences/config/about-firefox.mjs",
    "browser/components/shell/ShellService.sys.mjs",
    "browser/components/tabbrowser/Tabbrowser.sys.mjs",
    "browser/components/tabbrowser/TabUnloader.sys.mjs",
    "browser/components/extensions/parent/ext-browserAction.js",
    "browser/components/migration/ChromeProfileMigrator.sys.mjs",
)


def parse_version_file(path: Path) -> dict[str, str]:
    info: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        info[k.strip()] = v.strip()
    return info


def run(cmd: list[str], cwd: Path) -> None:
    print(f"+ {' '.join(cmd)}")
    subprocess.run(cmd, cwd=str(cwd), check=True)


def npm_executable() -> str:
    return shutil.which("npm.cmd") or shutil.which("npm") or "npm"


def cargo_executable() -> str:
    return shutil.which("cargo") or "cargo"


def native_lib_name() -> str:
    system = platform.system()
    if system == "Windows":
        return "cuqui_ffi.dll"
    if system == "Darwin":
        return "libcuqui_ffi.dylib"
    return "libcuqui_ffi.so"


def ensure_firefox_checkout(src_dir: Path, repo_url: str, commit: str, skip_fetch: bool) -> None:
    if not (src_dir / ".git").exists():
        if skip_fetch:
            raise RuntimeError(f"Firefox checkout missing at {src_dir} and --skip-fetch was passed.")
        src_dir.mkdir(parents=True, exist_ok=True)
        run(["git", "init", "-q"], cwd=src_dir)
        run(["git", "remote", "add", "origin", repo_url], cwd=src_dir)

    head = subprocess.run(
        ["git", "rev-parse", "--verify", "HEAD"],
        cwd=str(src_dir),
        capture_output=True,
        text=True,
    )
    current = head.stdout.strip() if head.returncode == 0 else ""
    if current != commit:
        if skip_fetch:
            raise RuntimeError(
                f"Firefox HEAD is {current or 'none'}, expected {commit} (--skip-fetch)."
            )
        run(["git", "fetch", "--depth", "1", "origin", commit], cwd=src_dir)
        run(["git", "checkout", "-f", "FETCH_HEAD"], cwd=src_dir)

    # Restore upstream files touched by surgical wiring before re-applying cleanly.
    surgical_files = [
        "browser/base/content/browser.xhtml",
        "browser/modules/BrowserWindowTracker.sys.mjs",
        "browser/components/moz.build",
        "browser/components/BrowserComponents.manifest",
        "browser/themes/shared/browser-shared.css",
        "browser/installer/package-manifest.in",
    ]
    run(["git", "checkout", "--", *surgical_files], cwd=src_dir)


def build_rust_ffi(repo_root: Path, native_stage_dir: Path) -> Path:
    run([cargo_executable(), "build", "--release", "-p", "cuqui-ffi"], cwd=repo_root)
    lib_name = native_lib_name()
    built_lib = repo_root / "target" / "release" / lib_name
    if not built_lib.exists():
        raise FileNotFoundError(f"Expected Rust FFI library at {built_lib}")
    native_stage_dir.mkdir(parents=True, exist_ok=True)
    staged_lib = native_stage_dir / lib_name
    shutil.copy2(built_lib, staged_lib)
    print(f"Staged Rust FFI library -> {staged_lib}")
    return staged_lib


def build_and_stage_webui(repo_root: Path, webui_stage_dir: Path, skip_webui: bool) -> None:
    webui_dir = repo_root / "webui"
    dist_dir = webui_dir / "dist"
    if not skip_webui or not dist_dir.exists():
        if not (webui_dir / "node_modules").exists():
            run([npm_executable(), "install"], cwd=webui_dir)
        run([npm_executable(), "run", "build"], cwd=webui_dir)

    if webui_stage_dir.exists():
        shutil.rmtree(webui_stage_dir)
    shutil.copytree(dist_dir, webui_stage_dir)
    print(f"Staged WebUI bundle -> {webui_stage_dir}")


def generate_branding_icons(icon_src: Path, branding_dest: Path) -> None:
    from PIL import Image

    img = Image.open(icon_src).convert("RGBA")
    for size in (16, 32, 48, 64, 128):
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(branding_dest / f"default{size}.png", format="PNG")

    content_dir = branding_dest / "content"
    content_dir.mkdir(parents=True, exist_ok=True)
    img.resize((128, 128), Image.Resampling.LANCZOS).save(content_dir / "about.png", format="PNG")
    img.resize((128, 128), Image.Resampling.LANCZOS).save(content_dir / "about-logo.png", format="PNG")
    img.resize((256, 256), Image.Resampling.LANCZOS).save(content_dir / "about-logo@2x.png", format="PNG")
    img.resize((128, 128), Image.Resampling.LANCZOS).save(content_dir / "about-logo-private.png", format="PNG")
    img.resize((256, 256), Image.Resampling.LANCZOS).save(content_dir / "about-logo-private@2x.png", format="PNG")

    png = base64.b64encode((content_dir / "about-logo@2x.png").read_bytes()).decode("ascii")
    (content_dir / "about-logo.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
        f'<image width="256" height="256" href="data:image/png;base64,{png}"/></svg>',
        encoding="utf-8",
    )
    wordmark = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 99">'
        '<text x="2" y="75" font-family="system-ui,sans-serif" font-weight="600" '
        'font-size="85" fill="context-fill #8c7461">Cuqui</text></svg>'
    )
    for name in ("about-wordmark.svg", "firefox-wordmark.svg"):
        (content_dir / name).write_text(wordmark, encoding="utf-8")

    img.resize((70, 70), Image.Resampling.LANCZOS).save(branding_dest / "VisualElements_70.png", format="PNG")
    img.resize((150, 150), Image.Resampling.LANCZOS).save(branding_dest / "VisualElements_150.png", format="PNG")
    png = base64.b64encode((content_dir / "about-logo@2x.png").read_bytes()).decode("ascii")
    (content_dir / "about-logo.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
        f'<image width="256" height="256" href="data:image/png;base64,{png}"/></svg>',
        encoding="utf-8",
    )
    wordmark = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 99">'
        '<text x="2" y="75" font-family="system-ui,sans-serif" font-weight="600" '
        'font-size="85" fill="context-fill #8c7461">Cuqui</text></svg>'
    )
    for name in ("about-wordmark.svg", "firefox-wordmark.svg"):
        (content_dir / name).write_text(wordmark, encoding="utf-8")

    img.resize((70, 70), Image.Resampling.LANCZOS).save(branding_dest / "PrivateBrowsing_70.png", format="PNG")
    img.resize((150, 150), Image.Resampling.LANCZOS).save(branding_dest / "PrivateBrowsing_150.png", format="PNG")

    ico_sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    img.save(branding_dest / "firefox.ico", format="ICO", sizes=ico_sizes)
    for name in ("document", "newwindow", "newtab", "pbmode", "document_pdf"):
        shutil.copyfile(branding_dest / "firefox.ico", branding_dest / f"{name}.ico")
    if platform.system() == "Darwin":
        img.save(branding_dest / "firefox.icns", format="ICNS")


def apply_branding_overlay(repo_root: Path, src_dir: Path) -> None:
    unofficial_dir = src_dir / "browser" / "branding" / "unofficial"
    dest_dir = src_dir / "browser" / "branding" / "cuqui"
    overlay_branding = repo_root / "gecko" / "overlay" / "browser" / "branding" / "cuqui"

    if dest_dir.exists():
        shutil.rmtree(dest_dir)
    shutil.copytree(unofficial_dir, dest_dir)

    for src_file in overlay_branding.rglob("*"):
        if src_file.is_file():
            rel = src_file.relative_to(overlay_branding)
            target = dest_dir / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_file, target)

    icon_src = repo_root / "cuqui-icon.png"
    generate_branding_icons(icon_src, dest_dir)
    print(f"Applied Cuqui branding -> {dest_dir}")


def apply_cuqui_component_overlay(repo_root: Path, src_dir: Path) -> None:
    overlay_comp = repo_root / "gecko" / "overlay" / "browser" / "components" / "cuqui"
    dest_comp = src_dir / "browser" / "components" / "cuqui"

    if dest_comp.exists():
        shutil.rmtree(dest_comp)
    shutil.copytree(overlay_comp, dest_comp)

    # Dynamically append all SVG chrome icons and built WebUI files into jar.mn.
    jar_path = dest_comp / "jar.mn"
    lines = jar_path.read_text(encoding="utf-8").splitlines()
    icons_root = dest_comp / "content" / "icons"
    if icons_root.exists():
        for icon in sorted(icons_root.glob("*.svg")):
            rel = icon.name
            lines.append(f"  content/cuqui/icons/{rel:<38} (content/icons/{rel})")
    webui_root = dest_comp / "webui"
    for asset in sorted(webui_root.rglob("*")):
        if asset.is_file():
            rel = asset.relative_to(webui_root).as_posix()
            lines.append(f"  content/cuqui/webui/{rel:<38} (webui/{rel})")
    jar_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Applied Cuqui component overlay -> {dest_comp}")


def apply_browser_labels(src_dir: Path) -> None:
    # Keep the Fluent keys stable and preserve names of external Mozilla services.
    features = src_dir / "toolkit/locales/en-US/toolkit/branding/brandings.ftl"
    labels = features.read_text(encoding="utf-8")
    for feature in ("Screenshots", "Translations", "Suggest", "Home", "View", "Labs"):
        labels = labels.replace(f"= Firefox {feature}", f"= Cuqui {feature}")
    features.write_text(labels, encoding="utf-8")

    bookmarks = src_dir / "browser/locales/en-US/browser/profile/default-bookmarks.ftl"
    labels = bookmarks.read_text(encoding="utf-8")
    labels = labels.replace("= Mozilla Firefox", "= Cuqui Browser")
    labels = labels.replace("= Customize Firefox", "= Customize Cuqui")
    bookmarks.write_text(labels, encoding="utf-8")


def apply_illustration_overrides(src_dir: Path) -> None:
    extensions = Path("toolkit/mozapps/extensions/content/components")
    puzzle_dog = "chrome://cuqui/content/cuqui-extensions.webp"
    default_dog = "chrome://cuqui/content/cuqui-default-browser.webp"
    overrides = {
        extensions / name: {"chrome://mozapps/skin/extensions/kit-addons.svg": puzzle_dog}
        for name in ("addon-list.mjs", "recommended-extensions-footer.mjs", "recommended-footer.mjs")
    }
    overrides[extensions / "recommended-themes-footer.mjs"] = {
        "chrome://mozapps/skin/extensions/kit-themes.svg":
            "chrome://branding/content/about-logo@2x.png",
    }
    overrides[Path("browser/components/asrouter/modules/OnboardingMessageProvider.sys.mjs")] = {
        "chrome://browser/content/asrouter/assets/kit-checkmark.svg": default_dog,
        "chrome://browser/content/asrouter/assets/kit-checkmark-flipped.svg": default_dog,
        "imageVerticalBottomOffset: -12,": "imageVerticalBottomOffset: 0,",
    }
    overrides[Path("browser/components/preferences/config/default-browser.mjs")] = {
        f"chrome://global/skin/illustrations/{name}.svg": default_dog
        for name in ("kit-happy", "kit-concerned")
    }
    overrides[Path("browser/components/preferences/config/browser-icon.mjs")] = {
        f"chrome://global/skin/illustrations/{name}.svg": default_dog
        for name in ("kit-holding-lock", "kit-confetti")
    }
    overrides[Path("browser/components/shell/CustomIconManager.sys.mjs")] = {
        "chrome://branding/content/icon64.png": default_dog,
    }
    overrides[Path("browser/components/privatebrowsing/content/aboutPrivateBrowsing.html")] = {
        "chrome://browser/skin/privatebrowsing/favicon.svg": "chrome://branding/content/icon64.png",
    }
    overrides[Path("browser/themes/shared/privatebrowsing/aboutPrivateBrowsing.css")] = {
        "chrome://browser/skin/privatebrowsing/pbm-logo.svg": "chrome://branding/content/about-logo-private.png",
    }
    private_icon = "chrome://branding/content/about-logo-private.png"
    overrides[Path("browser/components/privatebrowsing/content/private-browsing-mask-intro.css")] = {
        "chrome://browser/skin/privatebrowsing/kit-pbw.svg": private_icon,
        "chrome://browser/skin/privatebrowsing/pbm-logo.svg": private_icon,
    }
    overrides[Path("browser/themes/shared/browser-shared.css")] = {
        "chrome://browser/skin/privatebrowsing/pbm-logo.svg": "chrome://branding/content/icon64.png",
    }
    overrides[Path("browser/locales/en-US/browser/browser.ftl")] = {
        "{ -brand-full-name } Private Browsing": "Cuqui Browser Private Browsing",
        "{ -brand-shortcut-name } Private Browsing": "Cuqui Browser Private Browsing",
    }
    for relative_path, replacements in overrides.items():
        path = src_dir / relative_path
        original = path.read_text(encoding="utf-8")
        updated = original
        for upstream, cuqui in replacements.items():
            if upstream not in original and cuqui not in original:
                raise RuntimeError(f"Could not find illustration {upstream!r} in {path}")
            updated = updated.replace(upstream, cuqui)
        if updated != original:
            path.write_text(updated, encoding="utf-8")


def replace_setting_once(src_dir: Path, relative_path: str, old: str, new: str) -> None:
    path = src_dir / relative_path
    source = path.read_text(encoding="utf-8")
    if new and new in source and old not in source:
        return
    if source.count(old) != 1:
        raise RuntimeError(f"Settings patch anchor missing or ambiguous in {path}: {old!r}")
    path.write_text(source.replace(old, new, 1), encoding="utf-8")


def apply_cuqui_guard_art(src_dir: Path) -> None:
    panel = "browser/themes/shared/controlcenter/panel.css"
    replace_setting_once(
        src_dir, panel,
        "--trustpanel-image-legacy: url(chrome://browser/skin/trustpanel-graphic-enabled.svg);",
        "--trustpanel-image-legacy: url(chrome://cuqui/content/cuqui-guard.png);",
    )
    replace_setting_once(
        src_dir, panel,
        "--trustpanel-image-nova: url(chrome://browser/content/controlcenter/assets/breach-alert-shield-check.svg);",
        "--trustpanel-image-nova: url(chrome://cuqui/content/cuqui-guard.png);",
    )


def apply_cuqui_menu_branding(src_dir: Path) -> None:
    menu = "browser/components/asrouter/modules/MenuMessage.sys.mjs"
    replace_setting_once(
        src_dir, menu,
        "if (!message || lazy.AppMenuNotifications.activeNotification) {",
        "if (!message || type === this.MESSAGE_TYPES.FXA_CTA ||\n"
        "        lazy.AppMenuNotifications.activeNotification) {",
    )
    replace_setting_once(
        src_dir, menu,
        "const msgContainer = this.hidePxiMenuMessage(browser);\n\n"
        "    // Respect message type signed-in render rules",
        "const msgContainer = this.hidePxiMenuMessage(browser);\n"
        "    if (message?.content?.messageType === this.MESSAGE_TYPES.FXA_CTA) return;\n\n"
        "    // Respect message type signed-in render rules",
    )
    replace_setting_once(
        src_dir, "browser/components/preferences/config/aiFeatures.mjs",
        'src: "chrome://browser/skin/preferences/fox-ai.svg",',
        'src: "chrome://branding/content/icon64.png",\n'
        '              width: "64",\n'
        '              height: "64",',
    )


def apply_gecko_settings_cleanup(src_dir: Path) -> None:
    """Keep Cuqui-exclusive controls out of native Settings and its search."""
    preferences = "browser/components/preferences/"
    localization = "browser/locales/en-US/browser/"
    changes = [
        (preferences + "preferences.js",
         'groupIds: ["defaultBrowserHome", "startupHome", "homepage", "home"],',
         'groupIds: ["defaultBrowserHome", "startupHome", "homepage"],'),
        (preferences + "preferences.js",
         '      "browserLayout",\n      "tabs",', '      "tabs",'),
        # The legacy General pane also declares the browser layout group.
        (preferences + "main.inc.xhtml",
         '<!-- Browser layout -->\n'
         '<html:setting-group groupid="browserLayout" data-category="paneGeneral" '
         'data-subcategory="layout" data-srd-migrated="" hidden="true"></html:setting-group>',
         '<!-- Browser layout is managed in Cuqui Settings. -->'),
        (preferences + "main.js",
         '    initSettingGroup("browserLayout");\n    initSettingGroup("appearance");',
         '    initSettingGroup("appearance");'),
        (localization + "preferences/preferences.ftl",
         "settings-page-title = Settings", "settings-page-title = Gecko Settings"),
        (localization + "preferences/preferences.ftl",
         "category-nav-heading =\n    .heading = Settings",
         "category-nav-heading =\n    .heading = Gecko Settings"),
        (localization + "preferences/preferences.ftl",
         "search-input-box2 =\n    .style = width: 15.4em\n    .placeholder = Find in Settings",
         "search-input-box2 =\n    .style = width: 19em\n    .placeholder = Find in Gecko Settings"),
        (localization + "appmenu.ftl",
         "appmenuitem-settings =\n    .label = Settings",
         "appmenuitem-settings =\n    .label = Gecko Settings"),
        (localization + "menubar.ftl",
         "menu-settings =\n    .label = Settings",
         "menu-settings =\n    .label = Gecko Settings"),
    ]
    for relative_path, old, new in changes:
        replace_setting_once(src_dir, relative_path, old, new)


def apply_startup_compatibility(src_dir: Path) -> None:
    """Align precompiled Gecko startup observers with the disabled Cuqui services."""
    # Windows artifacts have native profile-after-change registrations even
    # when the local build omits both services. Ship the matching entry points,
    # but never initialize a disabled crash reporter or Firefox updater.
    crash = "toolkit/components/crashes/CrashService.sys.mjs"
    replace_setting_once(
        src_dir, crash,
        '    if (processType === Ci.nsIXULRuntime.PROCESS_TYPE_IPDLUNITTEST) {',
        '    if (!AppConstants.MOZ_CRASHREPORTER ||\n'
        '        processType === Ci.nsIXULRuntime.PROCESS_TYPE_IPDLUNITTEST) {',
    )
    replace_setting_once(
        src_dir, crash,
        '        // Side-effect is the singleton is instantiated.\n        Services.crashmanager;',
        '        if (AppConstants.MOZ_CRASHREPORTER) {\n          Services.crashmanager;\n        }',
    )
    replace_setting_once(
        src_dir, "toolkit/mozapps/update/UpdateServiceStub.sys.mjs",
        '  get updateDisabled() {\n    return (',
        '  get updateDisabled() {\n    if (!AppConstants.MOZ_UPDATER) return true;\n    return (',
    )
    # Cuqui's Inno installer does not consume Firefox's pinning experiment.
    # Avoid creating a registry key or registering a listener just for it.
    replace_setting_once(
        src_dir, "browser/components/installerprefs/InstallerPrefs.sys.mjs",
        'const INSTALLER_PREFS_LIST = ["installer.taskbarpin.win10.enabled"];',
        'const INSTALLER_PREFS_LIST = [];',
    )


def apply_native_settings_overrides(src_dir: Path) -> None:
    """Keep native settings consistent with Cuqui's supported features."""
    def replace_once(relative_path: str, old: str, new: str) -> None:
        replace_setting_once(src_dir, relative_path, old, new)

    apply_gecko_settings_cleanup(src_dir)

    # Windows artifact builds use our per-user Inno installer, not Firefox's
    # uninstall/helper.exe. Let Windows apply the user's choice through Settings.
    replace_once(
        "browser/components/shell/ShellService.sys.mjs",
        "    // On Windows, our best chance is to set UserChoice, so try that first.",
        """    if (AppConstants.platform == "win") {
      const { requestWindowsDefaultBrowser } = ChromeUtils.importESModule(
        "moz-src:///browser/components/cuqui/CuquiWindowsDefault.sys.mjs"
      );
      try {
        requestWindowsDefaultBrowser();
      } catch (error) {
        Services.prompt.alert(null, "Cuqui Browser",
          "Could not register Cuqui or open Windows Default Apps. Reinstall Cuqui, then try Settings > Apps > Default apps.");
        throw error;
      }
      return;
    }

    // Non-Windows platforms retain the upstream shell path.""",
    )

    preferences = "browser/components/preferences/preferences.js"
    # Omit these groups at registration time so they do not render or appear
    # in settings search. The icon feature and data reporting prefs are also
    # disabled in cuqui-prefs.js for profiles with older saved values.
    replace_once(
        preferences,
        '      "browserTheme",\n      "browserIconEntry",\n      "windowDensity",',
        '      "browserTheme",\n      "windowDensity",',
    )
    replace_once(
        preferences,
        'groupIds: ["notificationsEntry", "permissions", "dataCollection"],',
        'groupIds: ["notificationsEntry", "permissions"],',
    )

    replace_once(
        preferences,
        'l10nId: "about-firefox-header",\n    iconSrc: "chrome://browser/skin/sidebar/firefox.svg",',
        'l10nId: "about-firefox-header",\n    iconSrc: "chrome://branding/content/about-logo.png",',
    )
    replace_once(
        "browser/components/preferences/preferences.xhtml",
        'iconsrc="chrome://browser/skin/sidebar/firefox.svg"\n        data-l10n-id="pane-about-firefox-title"',
        'iconsrc="chrome://branding/content/about-logo.png"\n        data-l10n-id="pane-about-firefox-title"',
    )

    about = src_dir / "browser/components/preferences/config/about-firefox.mjs"
    source = about.read_text(encoding="utf-8")
    url = "chrome://cuqui/content/webui/index.html?page=theme#updates"
    marker = 'id: "cuquiOpenUpdates",'
    legacy_control = f'''        control: "moz-box-link",
        l10nId: "cuqui-open-updates",
        controlAttrs: {{
          href: "{url}",
        }},'''
    control = '''        control: "moz-box-button",
        l10nId: "cuqui-open-updates",'''
    legacy_handler = f'''  onUserClick: event => {{
    event.preventDefault();
    window.browsingContext.topChromeWindow.switchToTabHavingURI(
      "{url}",
      true,
      {{ ignoreFragment: "whenComparingAndReplace" }}
    );
  }},'''
    handler = '''  onUserClick: () => {
    const { CuquiChrome } = ChromeUtils.importESModule(
      "moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs"
    );
    CuquiChrome.openUpdates(window.browsingContext.topChromeWindow);
  },'''
    original = source
    if marker not in source:
        group_start = source.index("  updates: {", source.index("SettingGroupManager.registerGroups({"))
        group_end = source.index("  support: {", group_start)
        group = f'''  updates: {{
    l10nId: "update-application-heading",
    iconSrc: "chrome://browser/skin/update-badge.svg",
    subcategory: "update-state",
    headingLevel: 2,
    items: [
      {{
        id: "cuquiOpenUpdates",
{control}
      }},
    ],
  }},
'''
        setting = f'''Preferences.addSetting({{
  id: "cuquiOpenUpdates",
{handler}
}});

'''
        source = source[:group_start] + group + source[group_end:]
        source = source.replace("SettingGroupManager.registerGroups({", setting + "SettingGroupManager.registerGroups({", 1)
    else:
        # Migrate existing Gecko checkouts containing the old moz-box-link.
        source = source.replace(legacy_control, control).replace(legacy_handler, handler)
    if source != original:
        about.write_text(source, encoding="utf-8")

    localization = src_dir / "browser/locales/en-US/browser/preferences/preferences.ftl"
    source = localization.read_text(encoding="utf-8")
    if "cuqui-open-updates =" not in source:
        source = source.rstrip() + "\n\ncuqui-open-updates =\n    .label = Open Cuqui Settings for updates\n    .description = Check for the latest Cuqui release.\n"
        localization.write_text(source, encoding="utf-8")

def apply_media_protection(src_dir: Path) -> None:
    """Protect playback from Gecko's low-memory unloader as well as Cuqui's sleeper."""
    changes = {
        "browser/components/tabbrowser/Tabbrowser.sys.mjs": (
            'import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";',
            'import { hasProtectedMedia } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";',
            '    if (!this.#mayDiscardBrowser(aTab, forceDiscard)) {',
            '    if (hasProtectedMedia(aTab) || !this.#mayDiscardBrowser(aTab, forceDiscard)) {',
        ),
        "browser/components/tabbrowser/TabUnloader.sys.mjs": (
            'import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";',
            'import { canSafelyDiscard } from "moz-src:///browser/components/cuqui/CuquiMedia.sys.mjs";',
            '      if (tabInfo.gBrowser.discardBrowser(tabInfo.tab)) {',
            '      if (await canSafelyDiscard(tabInfo.tab) && tabInfo.gBrowser.discardBrowser(tabInfo.tab)) {',
        ),
    }
    for filename, (anchor, import_line, old, new) in changes.items():
        path = src_dir / filename
        source = path.read_text(encoding="utf-8")
        if import_line not in source:
            if source.count(anchor) != 1:
                raise RuntimeError(f"Media protection import anchor missing in {path}")
            source = source.replace(anchor, anchor + "\n" + import_line, 1)
        if new not in source:
            if source.count(old) != 1:
                raise RuntimeError(f"Media protection discard anchor missing in {path}")
            source = source.replace(old, new, 1)
        path.write_text(source, encoding="utf-8")


def wire_upstream_hooks(src_dir: Path) -> None:
    # Ctrl+Shift+P has its own first-window URL, independent of Ctrl+T.
    tracker = src_dir / "browser/modules/BrowserWindowTracker.sys.mjs"
    text = tracker.read_text(encoding="utf-8")
    original = 'loadURIString = "about:privatebrowsing";'
    private_start = 'loadURIString = "chrome://cuqui/content/webui/index.html?page=start";'
    if private_start not in text:
        if text.count(original) != 1:
            raise RuntimeError("Private window startup route changed")
        tracker.write_text(text.replace(original, private_start), encoding="utf-8")

    # Resolve ordinary new tabs before delayed startup, including Ctrl+T.
    utility = src_dir / "browser/base/content/utilityOverlay.js"
    source = utility.read_text(encoding="utf-8")
    # Only replace Gecko's built-in private destinations, keeping extension
    # permission checks and explicit new-tab overrides intact.
    anchor = "    return AboutNewTab.newTabURL;"
    begin = source.find('"BROWSER_NEW_TAB_URL"')
    end = source.find(anchor, begin)
    if 0 <= begin < end:
        private_routes = source[begin:end].replace(
            'return "about:privatebrowsing";',
            'return "chrome://cuqui/content/webui/index.html?page=start";',
        )
        if private_routes != source[begin:end]:
            source = source[:begin] + private_routes + source[end:]
            utility.write_text(source, encoding="utf-8")
    route = """    if (AboutNewTab.newTabURL === "about:newtab" &&
        !AboutNewTab.newTabURLOverridden &&
        !PrivateBrowsingUtils.isWindowPrivate(window) &&
        Services.prefs.getBoolPref("browser.newtabpage.enabled", true)) {
      return "chrome://cuqui/content/webui/index.html?page=start";
    }
"""
    if route not in source:
        if source.count(anchor) != 1:
            raise RuntimeError(f"New tab route missing in {utility}")
        utility.write_text(source.replace(anchor, route + anchor), encoding="utf-8")

    # Use Gecko's initial-page URL bar behavior for the two trusted Cuqui pages.
    # Keep the query in the comparison because several pages share index.html.
    browser = src_dir / "browser/base/content/browser.js"
    source = browser.read_text(encoding="utf-8")
    anchor = "  let nonQuery = url.prePath + url.filePath;"
    # The settings Updates anchor is still the same trusted Cuqui settings page.
    legacy_theme_check = 'url.spec === "chrome://cuqui/content/webui/index.html?page=theme"'
    theme_check = 'url.specIgnoringRef === "chrome://cuqui/content/webui/index.html?page=theme"'
    if legacy_theme_check in source:
        source = source.replace(legacy_theme_check, theme_check, 1)
        browser.write_text(source, encoding="utf-8")
    blank_cuqui_pages = """  if (
    url.spec === "chrome://cuqui/content/webui/index.html?page=start" ||
    url.specIgnoringRef === "chrome://cuqui/content/webui/index.html?page=theme"
  ) {
    return true;
  }

"""
    if blank_cuqui_pages not in source:
        if source.count(anchor) != 1:
            raise RuntimeError(f"Initial-page URL check missing in {browser}")
        browser.write_text(source.replace(anchor, blank_cuqui_pages + anchor), encoding="utf-8")

    # Default bundled actions to the Extensions menu while Gecko preserves saved placements.
    browser_action = src_dir / "browser/components/extensions/parent/ext-browserAction.js"
    source = browser_action.read_text(encoding="utf-8")
    anchor = "      defaultArea: browserAreas[this.action.getDefaultArea()],"
    unpinned_default = """      defaultArea: CuquiAddons.defaultAddons.some(addon => addon.guid === extension.id)
        ? CustomizableUI.AREA_ADDONS
        : browserAreas[this.action.getDefaultArea()],"""
    if unpinned_default not in source:
        import_anchor = '  BrowserUsageTelemetry: "resource:///modules/BrowserUsageTelemetry.sys.mjs",'
        if source.count(anchor) != 1 or source.count(import_anchor) != 1:
            raise RuntimeError(f"Extension toolbar placement hooks missing in {browser_action}")
        source = source.replace(
            import_anchor,
            import_anchor + '\n  CuquiAddons: "moz-src:///browser/components/cuqui/CuquiAddons.sys.mjs",',
        )
        browser_action.write_text(source.replace(anchor, unpinned_default), encoding="utf-8")

    # Import extensions from any Chromium-based browser profile folder and
    # complete staged installs immediately instead of leaving them pending.
    chrome_migrator = src_dir / "browser/components/migration/ChromeProfileMigrator.sys.mjs"
    source = chrome_migrator.read_text(encoding="utf-8")
    cuqui_addons_import = '  CuquiAddons: "moz-src:///browser/components/cuqui/CuquiAddons.sys.mjs",'
    if cuqui_addons_import not in source:
        import_anchor = '  FileUtils: "resource://gre/modules/FileUtils.sys.mjs",'
        if source.count(import_anchor) != 1:
            raise RuntimeError(f"Migration import anchor missing in {chrome_migrator}")
        source = source.replace(import_anchor, import_anchor + "\n" + cuqui_addons_import, 1)
    old_call = "          GetExtensionsResource(aProfile.id, this.constructor.key),"
    new_call = "          GetExtensionsResource(profileFolder, this.constructor.key),"
    if new_call not in source:
        if source.count(old_call) != 1:
            raise RuntimeError(f"GetExtensionsResource call missing in {chrome_migrator}")
        source = source.replace(old_call, new_call, 1)
    old_fn = """async function GetExtensionsResource(aProfileId, aBrowserKey = "chrome") {
  if (
    !Services.prefs.getBoolPref(
      "browser.migrate.chrome.extensions.enabled",
      false
    )
  ) {
    return null;
  }
  let extensions = await lazy.ChromeMigrationUtils.getExtensionList(aProfileId);
  if (!extensions.length || aBrowserKey !== "chrome") {
    return null;
  }"""
    new_fn = """async function GetExtensionsResource(aProfileFolder, aBrowserKey = "chrome") {
  if (
    !Services.prefs.getBoolPref(
      "browser.migrate.chrome.extensions.enabled",
      false
    )
  ) {
    return null;
  }
  let extensions = await lazy.CuquiAddons.listChromiumExtensions(aProfileFolder);
  if (!extensions.length) {
    return null;
  }"""
    if new_fn not in source:
        if source.count(old_fn) != 1:
            raise RuntimeError(f"GetExtensionsResource implementation missing in {chrome_migrator}")
        source = source.replace(old_fn, new_fn, 1)
    chrome_migrator.write_text(source, encoding="utf-8")

    migration_utils = src_dir / "browser/components/migration/MigrationUtils.sys.mjs"
    source = migration_utils.read_text(encoding="utf-8")
    if cuqui_addons_import not in source:
        import_anchor = '  AMBrowserExtensionsImport: "resource://gre/modules/AddonManager.sys.mjs",'
        if source.count(import_anchor) != 1:
            raise RuntimeError(f"MigrationUtils import anchor missing in {migration_utils}")
        source = source.replace(import_anchor, import_anchor + "\n" + cuqui_addons_import, 1)
    old_stage = """    try {
      const result = await lazy.AMBrowserExtensionsImport.stageInstalls(
        migratorKey,
        extensionIDs
      );
      importedAddonIDs = result.importedAddonIDs;
    } catch (e) {
      console.error(`Failed to import extensions: ${e}`);
    }"""
    new_stage = """    try {
      importedAddonIDs = await lazy.CuquiAddons.importBrowserExtensions(
        migratorKey,
        extensionIDs
      );
    } catch (e) {
      console.error(`Failed to import extensions: ${e}`);
    }"""
    if new_stage not in source:
        if source.count(old_stage) != 1:
            raise RuntimeError(f"installExtensionsWrapper hook missing in {migration_utils}")
        source = source.replace(old_stage, new_stage, 1)
    migration_utils.write_text(source, encoding="utf-8")

    # Pick a single Cuqui startup page before Gecko creates any tabs.
    handler = src_dir / "browser/components/BrowserContentHandler.sys.mjs"
    source = handler.read_text(encoding="utf-8")
    anchor = "    var startPage = this.getNewWindowArgs(skipStartPage && !willRestoreSession);"
    startup = """
    const cuquiHome = "chrome://cuqui/content/webui/index.html?page=start";
    const cuquiWelcome = "chrome://cuqui/content/webui/index.html?page=welcome";
    const homePages = new Set(["about:home", cuquiHome]);
    if (startPage.split("|").every(url => homePages.has(url))) {
      startPage = cuquiHome;
      if (homePages.has(overridePage) || overridePage === cuquiWelcome) {
        overridePage = "";
      }
      if (!willRestoreSession && !prefb.getBoolPref("cuqui.onboardingCompleted", false) &&
          !Services.env.exists("CUQUI_SMOKE_TEST_OUT")) {
        // Cuqui owns the first-run flow. Ignore any inherited Mozilla welcome tabs.
        overridePage = "";
        startPage = cuquiWelcome;
      }
    }
"""
    # Update the previous injected startup hook in existing Gecko checkouts.
    legacy_startup = startup.replace(
        '        // Cuqui owns the first-run flow. Ignore any inherited Mozilla welcome tabs.\n'
        '        overridePage = "";\n',
        "",
    )
    if legacy_startup in source:
        handler.write_text(source.replace(legacy_startup, startup, 1), encoding="utf-8")
    elif startup not in source:
        if source.count(anchor) != 1:
            raise RuntimeError(f"Startup route missing in {handler}")
        handler.write_text(source.replace(anchor, anchor + startup), encoding="utf-8")

    # 1. browser/components/moz.build
    moz_build = src_dir / "browser" / "components" / "moz.build"
    text = moz_build.read_text(encoding="utf-8")
    if '"cuqui",' not in text:
        anchor = '    "contextualidentity",'
        if anchor not in text:
            raise RuntimeError(f"Could not find {anchor!r} in {moz_build}")
        text = text.replace(anchor, f'{anchor}\n    "cuqui",', 1)
        moz_build.write_text(text, encoding="utf-8")

    # 2. browser/components/BrowserComponents.manifest
    manifest = src_dir / "browser" / "components" / "BrowserComponents.manifest"
    m_text = manifest.read_text(encoding="utf-8")
    if not CUQUI_CHROME_MODULE.search(m_text):
        m_text = (
            m_text.rstrip()
            + "\n\n# Cuqui Browser components\n"
            + "category browser-window-delayed-startup moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs CuquiChrome.init\n"
            + "category browser-window-unload-delayed-startup moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs CuquiChrome.uninit\n"
        )
        manifest.write_text(m_text, encoding="utf-8")

    # 3. browser/base/content/browser.xhtml
    browser_xhtml = src_dir / "browser" / "base" / "content" / "browser.xhtml"
    xhtml_text = browser_xhtml.read_text(encoding="utf-8")
    cuqui_link = '<link rel="stylesheet" href="chrome://cuqui/content/cuqui-chrome.css" />'
    if cuqui_link not in xhtml_text:
        anchor = (
            '  <link\n'
            '    rel="stylesheet"\n'
            '    href="chrome://global/content/resistfingerprinting/letterboxing.css"\n'
            '  />'
        )
        if anchor not in xhtml_text:
            raise RuntimeError(f"Could not find letterboxing.css anchor in {browser_xhtml}")
        xhtml_text = xhtml_text.replace(anchor, f"{anchor}\n  {cuqui_link}", 1)
        browser_xhtml.write_text(xhtml_text, encoding="utf-8")

    # 4. browser/installer/package-manifest.in
    pkg_manifest = src_dir / "browser" / "installer" / "package-manifest.in"
    pkg_text = pkg_manifest.read_text(encoding="utf-8")
    pkg_manifest.write_text(include_cuqui_package_files(pkg_text), encoding="utf-8")

    print("Wired Cuqui hooks into Firefox source tree cleanly.")


def normalize_cuqui_module_refs(src_dir: Path) -> None:
    """Restore canonical Cuqui module names in reused Firefox checkouts before patching."""
    for rel in ("browser/components/BrowserComponents.manifest", *UPSTREAM_CUQUI_MODULE_FILES):
        path = src_dir / rel
        if not path.is_file():
            continue
        source = path.read_text(encoding="utf-8")
        normalized = CUQUI_MODULE_REF.sub(r"\1.sys.mjs", source)
        if normalized != source:
            path.write_text(normalized, encoding="utf-8")


def version_cuqui_chrome(src_dir: Path) -> Path:
    # Artifact builds share Gecko's precompiled build ID across Cuqui updates,
    # so Firefox's startupCache/scriptCache.bin is not invalidated automatically.
    # Give every Cuqui .sys.mjs module a shared content-hashed URL so cached
    # bytecode from an earlier release can never shadow or break module linking.
    cuqui_dir = src_dir / "browser/components/cuqui"
    chrome = cuqui_dir / "CuquiChrome.sys.mjs"
    if not chrome.is_file():
        raise RuntimeError(f"Cuqui chrome module missing at {chrome}")

    modules = sorted(cuqui_dir.glob("Cuqui*.sys.mjs"), key=lambda path: path.name)
    hasher = hashlib.sha256()
    stems: dict[str, Path] = {}
    for module_path in modules:
        match = CUQUI_MODULE_REF.fullmatch(module_path.name)
        if not match:
            continue
        stem = match.group(1)
        stems[stem] = module_path
        hasher.update(stem.encode("utf-8"))
        hasher.update(b"\0")
        hasher.update(module_path.read_bytes())
        hasher.update(b"\0")
    digest = hasher.hexdigest()[:16]
    versioned_names = {stem: f"{stem}-{digest}.sys.mjs" for stem in stems}

    def rewrite_refs(text: str) -> tuple[str, int]:
        replacements = 0

        def replace(match: re.Match[str]) -> str:
            nonlocal replacements
            target = versioned_names.get(match.group(1))
            if target is None:
                return match.group(0)
            replacements += 1
            return target

        return CUQUI_MODULE_REF.sub(replace, text), replacements

    # Rewrite inter-module imports and JSWindowActor esModuleURI references.
    for module_path in modules:
        source = module_path.read_text(encoding="utf-8")
        updated, count = rewrite_refs(source)
        if count:
            module_path.write_text(updated, encoding="utf-8")

    # Native settings and browser startup must reference the exact same
    # packaged modules. Match prior versioned names when reusing a checkout.
    for path in (
        cuqui_dir / "moz.build",
        cuqui_dir.parent / "BrowserComponents.manifest",
        src_dir / UPSTREAM_CUQUI_MODULE_FILES[0],
    ):
        source = path.read_text(encoding="utf-8")
        updated, count = rewrite_refs(source)
        if not count:
            raise RuntimeError(f"Cuqui module reference missing in {path}")
        path.write_text(updated, encoding="utf-8")

    for rel in UPSTREAM_CUQUI_MODULE_FILES[1:]:
        path = src_dir / rel
        if not path.is_file():
            continue
        source = path.read_text(encoding="utf-8")
        updated, count = rewrite_refs(source)
        if count:
            path.write_text(updated, encoding="utf-8")

    for stem, module_path in stems.items():
        target = cuqui_dir / versioned_names[stem]
        if module_path != target:
            module_path.rename(target)

    return cuqui_dir / versioned_names["CuquiChrome"]


def build_metadata(info, env):
    tag = env.get("CUQUI_RELEASE_TAG", "")
    if tag and not re.fullmatch(r"v[0-9]+(?:\.[0-9]+){1,3}(?:-[A-Za-z0-9.-]+)?", tag):
        raise ValueError("Invalid Cuqui release tag")
    run = int(env.get("GITHUB_RUN_NUMBER", "0"))
    attempt = int(env.get("GITHUB_RUN_ATTEMPT", "1"))
    version = tag or ("Development" if run else "Local build")
    if run:
        version += f" (build {run}.{attempt})"
    return dict(alpha=env.get("CUQUI_ALPHA", "1") != "0", cuqui=version,
                releaseRun=run if tag else 0, attempt=attempt, engine=info["FIREFOX_VERSION"],
                patch=info.get("SECURITY_VERSION", ""), date=info.get("SECURITY_DATE", ""))


def bootstrap(skip_fetch: bool = False, skip_webui: bool = False) -> Path:
    repo_root = Path(__file__).resolve().parent.parent.parent
    gecko_dir = repo_root / "gecko"
    version_info = parse_version_file(gecko_dir / "VERSION")
    src_dir = gecko_dir / "src" / "firefox"

    ensure_firefox_checkout(
        src_dir=src_dir,
        repo_url=version_info["FIREFOX_REPO"],
        commit=version_info["FIREFOX_COMMIT"],
        skip_fetch=skip_fetch,
    )

    actual = (src_dir / "browser/config/version.txt").read_text().strip()
    if actual != version_info["FIREFOX_VERSION"]:
        raise RuntimeError(f"Firefox checkout version mismatch: {actual}")

    overlay_comp = gecko_dir / "overlay" / "browser" / "components" / "cuqui"
    build_rust_ffi(repo_root, overlay_comp / "native")
    build_and_stage_webui(repo_root, overlay_comp / "webui", skip_webui=skip_webui)
    apply_branding_overlay(repo_root, src_dir)
    apply_browser_labels(src_dir)
    normalize_cuqui_module_refs(src_dir)
    apply_cuqui_component_overlay(repo_root, src_dir)
    metadata = build_metadata(version_info, os.environ)
    chrome = src_dir / "browser/components/cuqui/CuquiChrome.sys.mjs"
    marker = "/* CUQUI_BUILD */ {}"
    source = chrome.read_text(encoding="utf-8")
    if source.count(marker) != 1:
        raise RuntimeError("Missing Cuqui build metadata marker")
    chrome.write_text(source.replace(marker, json.dumps(metadata)), encoding="utf-8")
    apply_illustration_overrides(src_dir)
    apply_startup_compatibility(src_dir)
    apply_cuqui_guard_art(src_dir)
    apply_native_settings_overrides(src_dir)
    apply_cuqui_menu_branding(src_dir)
    apply_media_protection(src_dir)
    wire_upstream_hooks(src_dir)

    version_cuqui_chrome(src_dir)
    return src_dir


def main() -> int:
    parser = argparse.ArgumentParser(description="Bootstrap Cuqui Browser on Firefox/Gecko.")
    parser.add_argument("--skip-fetch", action="store_true", help="Do not fetch from GitHub.")
    parser.add_argument("--skip-webui", action="store_true", help="Reuse existing webui/dist.")
    parser.add_argument("--checkout-only", action="store_true", help="Prepare Firefox before building Cuqui.")
    args = parser.parse_args()

    if args.checkout_only:
        gecko = Path(__file__).resolve().parents[1]
        version = parse_version_file(gecko / "VERSION")
        ensure_firefox_checkout(gecko / "src/firefox", version["FIREFOX_REPO"],
                                version["FIREFOX_COMMIT"], args.skip_fetch)
        return 0

    src_dir = bootstrap(skip_fetch=args.skip_fetch, skip_webui=args.skip_webui)
    print(f"\nBootstrap complete. Firefox + Cuqui tree ready at: {src_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
