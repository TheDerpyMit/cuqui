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

Open [Releases](https://github.com/TheDerpyMit/cuqui/releases) and expand **Assets** to find the latest alpha for your platform. On Windows, extract the entire ZIP before launching Cuqui.

### Update Cuqui on Windows

Open **Cuqui Settings → Updates → Check for updates**. When the download is ready, choose **Restart and update**. Cuqui checks the installer against the SHA-256 digest on its published GitHub release before running it.

The first update from a portable ZIP installs Cuqui for your Windows account and reopens your current browser profile. Older builds need a one-time manual install to get the update button.

For a more recent build, open a successful [desktop workflow run](https://github.com/TheDerpyMit/cuqui/actions/workflows/build-gecko.yml) and scroll to **Artifacts**. Builds target Windows, macOS, and Linux.

The [Windows release workflow](https://github.com/TheDerpyMit/cuqui/actions/workflows/release-windows.yml) publishes the installer alongside the portable ZIP.

> [!NOTE]
> Cuqui is in alpha. If something breaks, please include your operating system, build version, and steps to reproduce it in your [bug report](https://github.com/TheDerpyMit/cuqui/issues/new).

## Build from source

Run these commands from the repository root. The artifact build uses precompiled Gecko binaries for the [pinned Firefox version](./gecko/VERSION) and builds Cuqui’s Rust components and web UI locally.

```bash
python3 gecko/scripts/check_env.py
python3 -m pip install Pillow
python3 gecko/scripts/build.py --mode artifact --package
```

Find the package in `gecko/obj-artifact/dist/`. Run `python3 gecko/scripts/smoke_test.py` to check the packaged browser.

<details>
<summary><strong>Compile Gecko from source</strong></summary>

For engine changes, use the [development container](./.devcontainer/devcontainer.json) or a workstation with at least 16 GB of RAM and roughly 45 GB of free disk space.

```bash
python3 gecko/scripts/build.py --mode release --package
```

The release package lands in `gecko/obj-release/dist/`.

</details>

<details>
<summary><strong>Test Rust or preview the web UI</strong></summary>

Run the Rust workspace tests with `cargo test --workspace`. To preview the web UI independently, run the following commands.

```bash
npm --prefix webui ci
npm --prefix webui run dev
```

</details>

---

<p align="center">
  <a href="./ARCHITECTURE.md">Architecture</a> &nbsp; · &nbsp;
  <a href="./THEME.md">Theme guide</a> &nbsp; · &nbsp;
  <a href="./DESIGN-apple.md">Onboarding design</a> &nbsp; · &nbsp;
  <a href="./HANDOFF.md">Developer notes</a>
</p>
