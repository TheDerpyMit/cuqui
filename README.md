<p align="center">
  <img src="./cuqui-icon.png" width="156" alt="Cuqui curled up asleep around the globe">
</p>

<h1 align="center">Cuqui Browser</h1>

<p align="center">
  <em>A quieter place for your tabs.</em>
</p>

<p align="center">
  <a href="https://github.com/TheDerpyMit/cuqui/releases"><strong>Download the alpha</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/TheDerpyMit/cuqui/actions/workflows/build-gecko.yml">Browse builds</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/TheDerpyMit/cuqui/issues/new">Report a bug</a>
</p>

<p align="center">
  <a href="https://github.com/TheDerpyMit/cuqui/actions/workflows/build-gecko.yml"><img src="https://github.com/TheDerpyMit/cuqui/actions/workflows/build-gecko.yml/badge.svg?branch=main" alt="Desktop build status"></a>
</p>

Cuqui is a desktop browser built on Firefox’s Gecko engine. Keep school, work, and weekend tabs in separate Spaces, open two pages side by side, and bring your favorite Firefox extensions along.

## Make it yours

Type `!yt jazz`, `!gh cuqui`, or `!w astronomy` in the address bar or start page to search a site directly. Press Tab to complete a suggested shortcut. Cuqui bundles the HTTPS search entries from [Helium’s bang catalog](https://helium.computer/bangs).

| Feature | What you can do |
| :--- | :--- |
| **Start page** | Pin your favorite sites, drag tiles into place, and choose what appears around the search bar. |
| **Spaces** | Switch between sets of tabs and pick up where you left off in each one. |
| **Split view** | Keep a reference open beside your notes without juggling windows. |
| **Quick search** | Press Ctrl+K or Ctrl+Shift+Space (⌘+Shift+Space on Mac) to find websites, history, open tabs and browser actions. Press Enter to open a typed address or Google a query. Use the arrow keys to choose another result. |
| **Appearance** | Choose a tab layout and theme, or try frosted window frames on Windows. |
| **Keyboard sounds** | Turn on optional typing sounds, choose a pack, and adjust the volume in Cuqui Settings. [Sound credits](./webui/public/keyboard-sounds/SOURCE.md) |
| **Browser effects** | Add soft sounds to clicks, tab actions, and Space switches under Cuqui Settings → Sound effects. [Sound credits](./webui/public/browser-sounds/SOURCE.md) |

## Try Cuqui

Open [Releases](https://github.com/TheDerpyMit/cuqui/releases) and expand **Assets** to find the latest build for your platform. On Windows, run the Cuqui Setup executable for a guided install, or extract the entire portable ZIP before launching Cuqui.

### Update Cuqui on Windows

Open **Cuqui Settings → Updates → Check for updates**. Choose **Download update** or **Not now**. After verification, choose **Restart and update**. Cuqui checks the installer against the SHA-256 digest on its published GitHub release before running it.

The first update from a portable ZIP installs Cuqui for your Windows account and reopens your current browser profile. Older builds need a one-time manual install to get the update button.

For a more recent build, open a successful [desktop workflow run](https://github.com/TheDerpyMit/cuqui/actions/workflows/build-gecko.yml) and scroll to **Artifacts**. Builds target Windows, macOS, and Linux. Windows alpha runs also provide a branded `cuqui-alpha-setup-win64` installer artifact.

The [Windows release workflow](https://github.com/TheDerpyMit/cuqui/actions/workflows/release-windows.yml) publishes the installer alongside the portable ZIP.

To compile the Windows installer locally, install Inno Setup 6.7.1 or newer and Python Pillow. After extracting a Cuqui Windows build, run:

```powershell
python -m pip install pillow
python gecko/scripts/build_windows_installer.py --package-folder "C:\path\to\cuqui" --output-folder "C:\path\to\output" --version 1.0.0 --asset-name Cuqui-Setup-win64
```

Use the Gecko version from `gecko/VERSION` in place of `1.0.0`. Add `--alpha` for a development installer. The compiler generates the branded assets from Cuqui's existing mascot and setup font; no WebView or extra runtime is required at installation time.


> [!NOTE]
> Cuqui is in alpha. If something breaks, please include your operating system, build version, and steps to reproduce it in your [bug report](https://github.com/TheDerpyMit/cuqui/issues/new).

## Build from source

Cuqui supports two build modes:

| Mode | Description |
| :--- | :--- |
| Artifact (recommended) | Downloads precompiled Gecko binaries for the selected Firefox revision and builds Cuqui's Rust components and WebUI locally. |
| Release | Compiles Gecko's C++ and Rust engine from source with ThinLTO. Use this for engine changes. |

### Prerequisites

Install Git, Python 3.12, Node.js 22 (including npm), and the stable Rust toolchain (including Cargo). These versions match the desktop CI environment. Install the platform-specific Firefox build dependencies as described in the [Mozilla build documentation](https://firefox-source-docs.mozilla.org/setup/index.html).

Clone the repository and run subsequent commands from its root:

```bash
git clone https://github.com/TheDerpyMit/cuqui.git
cd cuqui
```

### Windows (PowerShell)

Install [MozillaBuild](https://ftp.mozilla.org/pub/mozilla/libraries/win32/) to its default location, `C:\mozilla-build`. Open PowerShell in the repository root:

```powershell
$env:MOZILLABUILD = 'C:\mozilla-build'
$env:PATH = "C:\mozilla-build\msys2\usr\bin;C:\mozilla-build\bin;$env:USERPROFILE\.cargo\bin;" + $env:PATH
python -m pip install Pillow
python gecko/scripts/build.py --mode artifact --package
```

The portable browser ZIP is in `gecko/obj-artifact/dist/`. Extract the entire main `*.win64.zip` archive (not a symbols or tests archive), then launch `cuqui/cuqui.exe`. Keep the accompanying browser files together.

### Linux and macOS (terminal)

Install the platform build dependencies linked above. On macOS, install Xcode Command Line Tools; on Linux, ensure the GTK and other Firefox runtime libraries are available.

```bash
python3 gecko/scripts/check_env.py
python3 -m pip install Pillow
python3 gecko/scripts/build.py --mode artifact --package
```

If your system Python prohibits global pip installs, create and activate a virtual environment first. Packages are written to `gecko/obj-artifact/dist/`.

### Validate your build

Run the package regression tests and the live browser smoke test before distributing a build:

```bash
python3 -m unittest discover -s gecko/scripts -p test_package_checks.py
cargo test --workspace
python3 gecko/scripts/smoke_test.py
```

On Windows, use `python` instead of `python3` and test the extracted portable package itself, as CI does:

```powershell
python -m unittest discover -s gecko/scripts -p test_package_checks.py
python gecko/scripts/smoke_test.py --binary "C:\path\to\extracted\cuqui\cuqui.exe"
```

Replace the example path with your actual extracted executable. The smoke test checks the running browser, including its privacy preferences. Do not distribute a package that fails validation.

### Compile Gecko from source

Use the [development container](./.devcontainer/devcontainer.json) or a workstation with at least 16 GB RAM and roughly 45 GB of free disk space (allow additional space for build caches). Install the full platform-specific Firefox compiler and SDK prerequisites first.

```bash
python3 gecko/scripts/build.py --mode release --package
python3 gecko/scripts/smoke_test.py --obj-dir gecko/obj-release
```

Use `python` on Windows. The release output is in `gecko/obj-release/dist/`.

### Firefox revision and incremental builds

The local build uses the selected Firefox revision recorded in [gecko/VERSION](./gecko/VERSION). CI resolves the stable Firefox release and security fixes before building. To resolve and apply the current stable revision locally, run:

```bash
python3 gecko/scripts/firefox_release.py --apply
```

For subsequent builds, `--skip-fetch` reuses an existing checkout only if it matches the expected revision. `--skip-webui` reuses the existing WebUI output; omit it after changing frontend code.

### Preview the WebUI

```bash
npm --prefix webui ci
npm --prefix webui run dev
```

This previews the frontend independently; it is not a substitute for testing the compiled browser or its native integrations.

## Benchmark a packaged build

Run from the repository root with a Cuqui binary built from this revision or later.

```sh
python gecko/scripts/benchmark.py --binary "/path/to/cuqui" --runs 3
```

The runner launches six browser sessions in three disposable profiles, skipping onboarding. Each pair measures a fresh profile and a second launch with the same profile. The OS disk cache stays intact. Keep the benchmark window visible and avoid interacting with it.

`cuqui-benchmark.json` contains raw samples and separate medians. Startup runs from Gecko process creation to visible search. New tab measures visible search, Settings measures the Updates card, Quick Search measures dialog focus, and Spaces measures tab selection. Each includes two animation frames after readiness. These are UI readiness estimates. Parent resident memory is sampled one second after startup and excludes child processes.

Compare runs on the same machine with the same display settings. Windows and Linux CI publish `cuqui-performance-*` artifacts for trend analysis. Timings have no pass threshold. Normal browsing does not collect these measurements.

---

<p align="center">
  <a href="./ARCHITECTURE.md">Architecture</a> &nbsp; · &nbsp;
  <a href="./THEME.md">Theme guide</a> &nbsp; · &nbsp;
  <a href="./DESIGN-apple.md">Onboarding design</a>
</p>
