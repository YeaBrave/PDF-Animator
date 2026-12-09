<div align="center">
  <img src="docs/assets/brand.svg" alt="PDF Animator" width="760">
  <p><strong>Turn documents into clear, focused motion.</strong></p>
  <p>Turn PDF pages and images into animated explainers with focused annotations and camera moves.</p>
  <p>Web · Native macOS · Native Windows · English by default</p>
  <p><a href="docs/README.zh-CN.md">简体中文</a> · <a href="docs/README.ja.md">日本語</a> · <a href="docs/README.de.md">Deutsch</a> · <a href="docs/README.fr.md">Français</a> · <a href="docs/README.es.md">Español</a></p>
  <p><a href="#download-and-start">Download</a> · <a href="docs/INSTALL.md">Installation</a> · <a href="docs/USER_GUIDE.md">User guide</a> · <a href="docs/BUILD.md">Native builds</a> · <a href="docs/ACKNOWLEDGMENTS.md">Credits</a> · <a href="LICENSE">MIT</a></p>
</div>

## v0.7.1 — what's new

- **Pages 9–15 keep their place.** Adding a ninth page no longer reflows the first eight. The tail now fans behind the deck in the preset's own rhythm, at every aspect ratio.
- **Trackpad gestures.** Two-finger pan and pinch zoom on the composition canvas and the page canvas; Command-scroll and two-finger pan in the web workspace. Double-click returns to fit.
- **Snap to the mark.** An optional switch that places the camera on the annotation at its first frame instead of lifting into it first.
- **A fixed version bar.** The version number is a label on every edition and "Check for updates" is its own button.
- **In-app macOS updates.** The release manifest is checked, the archive verified by SHA-256, then a helper swaps the bundle after the app quits and restores the previous copy if anything fails.
- **A 15-page cap.** A preset arranges at most 15 pages; older drafts are clamped on load instead of failing.
- **The update check answers back.** After a manual check the result — up to date, update available, or unavailable — is shown next to the version, not hidden in a tooltip.

[Full changelog](CHANGELOG.md) · [All releases](https://github.com/YeaBrave/PDF-Animator/releases)

## Download and start

Choose your device. **Desktop downloads are ready to use—no Node.js, Python, browser, or separate FFmpeg installation.**

| Your device | Download | Start using it |
|---|---|---|
| **Windows 10/11 · 64-bit** | **[Download Windows installer (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-Windows-x64-Setup-0.7.1.exe)** | Run the installer, then open PDF Animator from the Start menu. |
| **Mac · Apple silicon (M1, M2, M3, M4, M5…)** | **[Download Apple silicon (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-macOS-Apple-Silicon-0.7.1.dmg)** | Open the disk image, drag the app to Applications, then open it. |
| **Mac · Intel** | **[Download Intel (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/download/v0.7.1/PDF-Animator-macOS-Intel-0.7.1.dmg)** | Open the disk image, drag the app to Applications, then open it. |
| **Web · run on your computer** | **[Set up the local web version](docs/INSTALL.md#web)** | Install once, or ask your coding agent to do it. |

Not sure which Mac? Open **Apple menu → About This Mac**: “Chip: Apple M…” means Apple silicon; “Processor: Intel…” means Intel. [Installation details](docs/INSTALL.md) · [All release downloads](https://github.com/YeaBrave/PDF-Animator/releases/latest)

If PDF Animator helps your work, **[give the project a Star ⭐](https://github.com/YeaBrave/PDF-Animator/stargazers)** to support it.

[![PDF Animator animated product overview](docs/assets/product-overview.gif)](docs/assets/product-demo.mp4)

<p align="center"><a href="docs/assets/product-demo.mp4">Watch the full product film · 64 seconds</a></p>

## See it in motion

| Camera motion | Focused annotation | Document composition |
|---|---|---|
| ![Camera motion demonstration](docs/assets/demo-camera.gif) | ![Focused annotation demonstration](docs/assets/demo-highlight.gif) | ![Document composition demonstration](docs/assets/demo-layout.gif) |

## The workspace

**English**

![English PDF Animator workbench](docs/assets/workbench.png)

**简体中文**

![中文完整工作台](docs/assets/workbench-zh.png)

Choose your language at the top of the app. The document itself stays in its original language.

## Make the evidence the subject

A document is useful evidence, but a full page is rarely a clear video shot. PDF Animator lets you pick the pages, mark the important words, and sequence complete camera moves—without turning every edit into a manual keyframe exercise.

Use it for research explainers, teaching, reports, product walkthroughs, and document-based storytelling.

### What you can do

- **Mix your sources.** Import or append PDF, JPEG, PNG, and self-contained static SVG. Reorder the page stack without changing the original files. Images have no fixed source-pixel cap; available memory, file size, and output duration still apply.
- **Direct the camera.** Choose from 13 camera presets, then add focused shots anchored to the actual page.
- **Annotate with intent.** Highlight, underline, box, arrow, text, global spotlight, and numbered badges. Move existing marks directly; adjust color, opacity, line width, text scale, outline, and feathering.
- **Edit a magnetic sequence.** Drag clip edges to retime a complete move; subsequent shots stay connected. Drag the body to reorder. Page-stack order and shot order are independent.
- **Work without losing your place.** Tool and property controls stay together. The canvas, shot timeline, and right-hand annotation list share selection and deletion.
- **Export real video.** 1080 or 4K at 60 fps, four aspect ratios, H.264 MP4 for solid backgrounds, or ProRes 4444 MOV with a real alpha channel.
- **Keep documents local.** The web service binds to loopback. Native applications render locally; no account or upload service is required.
- **Choose your language.** English, Simplified Chinese, Japanese, German, French, and Spanish. New installations start in English.

![Real workbench interaction](docs/assets/workflow.gif)

The workbench screenshots and workflow capture come from the running application using the included demonstration PDF; they are not mock interfaces. The product montage and alpha demonstration are supplied product media. Example documents and figures illustrate the workflow, not research findings.

### Native applications

| macOS | Windows |
|---|---|
| ![Native macOS workbench](docs/assets/macOS-workbench.png) | ![Native Windows workbench](docs/assets/windows-workbench.png) |
| SwiftUI/AppKit + Metal | Win32 + Direct2D/D3D11 |

### Transparent output, ready to composite

| Paper stack | Document wall |
|---|---|
| ![Transparent paper-stack animation](docs/assets/alpha-stack.gif) | ![Transparent document-wall animation](docs/assets/alpha-wall.gif) |
| **Journal layout** | **Portrait composition** |
| ![Transparent journal animation](docs/assets/alpha-journal.gif) | ![Transparent portrait animation](docs/assets/alpha-portrait.gif) |

These examples use the exported alpha channel over different backgrounds—not a green-screen key or a baked checkerboard. They are GIF previews for this page; transparent export is **ProRes 4444 MOV** for compositing in your video editor.

## Platform details

| Version | Interface and rendering | To run |
|---|---|---|
| Local web | Vue + React, PDF.js, Remotion, local browser renderer | Node.js 22.22.3+, Chrome/Edge, FFmpeg + ffprobe |
| macOS | SwiftUI/AppKit, Core Graphics/Core Text, Metal, AVFoundation/VideoToolbox | macOS 13+, Apple silicon or Intel |
| Windows | Win32, PDFium/WIC/LunaSVG, Direct2D/D3D11, native encoding pipeline | Windows 10/11 x64 |

Native applications are not WebView wrappers and do not need Node.js or Chrome installed. GPU paths depend on the platform, driver, and codec. Windows H.264 prefers NVENC or Media Foundation when available, with a software fallback; installing CUDA Toolkit is not required. ProRes compression uses the CPU.

## Local web setup (optional)

Prefer the desktop app? Use the [installers above](#download-and-start); no build steps are needed. The following is only for running the web version locally.

### 1. Install prerequisites

Install **Node.js 22.22.3 or newer in the 22.x line**, a current Chrome/Edge, and FFmpeg including ffprobe. On macOS, for example:

~~~sh
brew install node@22 ffmpeg
export PATH="$(brew --prefix node@22)/bin:$PATH"
~~~

On Windows, install Node.js 22 and Chrome/Edge, then install FFmpeg with your preferred package manager or its official download links. Make sure both ffmpeg and ffprobe are on PATH.

### 2. Install and build

Open a terminal inside the extracted or cloned source folder:

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Open **http://127.0.0.1:5201/**.

The asset-preparation and runtime-build steps produce the PDF resources and offline composition from source. Generated bundles are deliberately not committed. npm start uses a cross-platform Node launcher; it works in PowerShell as well as a POSIX shell.

For development, run npm run dev after preparing the assets and runtime. Its default port is 5198; the terminal prints the actual address.

### Ask your coding agent to install it

Copy this prompt into an agent with access to your local checkout:

~~~text
Install and run PDF Animator from this source folder.
Read README.md, docs/BUILD.md, and THIRD_PARTY_NOTICES.md first.
Use Node.js 22.22.3 in the 22.x line. Check Chrome or Edge, ffmpeg, and ffprobe.
Run npm ci, npm run prepare:assets, npm run build:runtime, npm run build,
then npm start. Open the loopback URL printed by the app.
Keep the server on 127.0.0.1; do not expose it on the network.
Do not delete or copy existing .literature-final-data or other user data.
If a prerequisite is missing, explain the exact installation step before proceeding.
Report the actual URL, commands run, and any unresolved setup issue.
~~~

## Your first video

1. Import PDF or images using the single **Import PDF / JPEG / PNG / SVG** button.
2. Select the pages and drag their cards to set the stack order.
3. Click a page or a tool to enter source-page editing. Use the wheel to zoom and middle-drag to pan.
4. Add a mark over the actual content. Drag a mark to move it; hold Shift to draw over an existing mark.
5. Select a shot from the timeline or the right-hand list. Adjust its properties at the top.
6. Drag a clip edge to change duration; drag its body to change shot order. The sequence closes gaps automatically.
7. Preview, choose quality and aspect ratio, select an output path, then export.

**Delete / Backspace** removes the selected mark. **Cmd/Ctrl+Z** undoes; **Cmd+Shift+Z**, **Ctrl+Shift+Z**, or **Ctrl+Y** redoes. Text fields retain normal text-editing shortcuts. History is per current editing session; web import/append starts a new history.

See the [full guide](docs/USER_GUIDE.md) for canvas navigation, spotlight behavior, transparency, and export settings.

## Build from source (developers)

Desktop users can install the ready-made app from [Releases](https://github.com/YeaBrave/PDF-Animator/releases/latest). The commands below are for compiling your own native binaries.

<details>
<summary>Show native build commands</summary>

~~~sh
# macOS: run on a Mac with Xcode Command Line Tools
bash desktop-native/tools/build-macos.sh ./release/mac-arm64 arm64
bash desktop-native/tools/build-macos.sh ./release/mac-intel x86_64

# Windows x64: the supplied, pinned cross-build recipe runs on macOS
bash desktop-native/windows/build.sh ./release/windows
~~~

See [Build from source](docs/BUILD.md) for toolchain requirements and packaging. The Windows recipe downloads and verifies its build dependencies; those tools are not shipped inside the application.

</details>

## Project layout

~~~text
web/                  Workbench UI, localization, and web motion engine
server/               Local file, project, and export services
runtime/              Offline renderer worker; payloads are generated
desktop-native/core/  Shared native scene and camera implementation
desktop-native/macos/ Native macOS UI and renderer
desktop-native/windows/ Native Windows UI and renderer
scripts/              Build and local-launch helpers
public/               App icons and demonstration document
docs/                 Guides, translations, and real UI media
licenses/             Third-party license texts
~~~

## Scope

This is a document-motion workspace, not a general-purpose NLE. The output limit is five minutes per sequence. There is no audio timeline. Transparent export uses ProRes 4444 and produces larger files than H.264. Linux is not a native release target; the system destination picker in the local web edition targets macOS and Windows.

Native packages built with the default script are locally signed, not Apple-notarized. Physical Intel Mac and discrete Windows GPU behavior depend on the target machine; please include OS and GPU details when reporting a problem.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Use non-sensitive sample files in reports. Do not commit your documents, local projects, generated videos, build output, credentials, or machine-specific paths.

## License and acknowledgments

PDF Animator's project source is provided under the **[MIT License](LICENSE)**. Third-party dependencies retain their own licenses; MIT does not relicense them.

In particular, **Remotion uses its own Free/Company license**, not MIT. Review [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the upstream license before using the web renderer in an organization. Native rendering uses platform APIs and does not run Remotion.

Thanks to the projects and maintainers listed in [Acknowledgments](docs/ACKNOWLEDGMENTS.md), including PDF.js, Remotion, Astryx, React Timeline Editor, PDFium, LunaSVG, FFmpeg, OpenH264, and CapCap.

Maintained by [YeaBrave](https://github.com/YeaBrave).

## Version and updates

The workspace shows its installed version as a fixed label, next to a **Check for updates** button. The check runs asynchronously on startup; an offline or rate-limited check never blocks editing.

On macOS the app reads the release manifest, downloads the archive for its own architecture, verifies the SHA-256 digest, and hands the bundle swap to a helper that waits for the app to quit and restores the previous bundle if the copy fails. On Windows the button opens the official installer for the current release; the installer is never run silently. The local web edition updates from the documented source-installation procedure.

Only HTTPS hosts on the project's own repository are accepted for manifests and archives, and an unexpected digest blocks the install.

See [CHANGELOG.md](CHANGELOG.md) for release history.
