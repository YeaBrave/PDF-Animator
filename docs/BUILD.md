# Build from source

**Just want to use PDF Animator? [Download a ready-made installer](INSTALL.md).** Building from source is optional and intended for developers. Native desktop downloads do not require Node.js, Python, or an external FFmpeg installation.

## Local web

Requirements: Node.js 22.22.3 in the 22.x line, npm, Chrome/Edge, FFmpeg and ffprobe. The OS save dialog supports macOS and Windows.

~~~sh
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Open http://127.0.0.1:5201/. For UI development use npm run dev (default 5198).

All generated assets stay outside version control. If you change the motion engine or worker, run build:runtime again: it regenerates the contract, composition, and matching resource hashes. Do not edit the hashes by hand.

Optional environment variables:

| Variable | Purpose |
|---|---|
| PORT | Local server port |
| PDF2VIDEO_CHROME | Absolute Chrome/Edge executable path |
| PDF2VIDEO_FFMPEG | ffmpeg executable |
| PDF2VIDEO_FFPROBE | ffprobe executable |

macOS Chrome example: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome.
Windows Edge example: C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe.

In PowerShell:

~~~powershell
$env:PDF2VIDEO_CHROME = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm start
~~~

Do not use a reverse proxy to expose the local document service publicly.

## Native macOS

Requirements: macOS, Xcode Command Line Tools (xcode-select --install), Swift, clang++, iconutil, sips, codesign.

~~~sh
bash desktop-native/tools/build-macos.sh ./release/mac-arm64 arm64
bash desktop-native/tools/build-macos.sh ./release/mac-intel x86_64
# Or a universal binary:
bash desktop-native/tools/build-macos.sh ./release/mac-universal universal
~~~

Each destination must be new; the builder will not overwrite an existing app. Minimum runtime OS is macOS 13. The result is PDF Animator.app.

No JavaScript runtime is embedded. Rendering uses the shared C++ scene and Apple's native graphics/video frameworks. The default signature is ad-hoc. For your own distribution certificate set PDF_ANIMATOR_SIGN_ID; notarization is a separate release step.

The optional package-macos.sh helper requires dmgbuild. A ZIP of the complete app can instead be created with ditto.

## Native Windows x64

The supplied script is a **macOS-hosted cross-build recipe**, not a PowerShell script. It uses a pinned LLVM-MinGW toolchain and builds the required renderer/encoder dependencies from verified downloads.

Host prerequisites: Xcode Command Line Tools, bash, curl, tar/xz, make, pkg-config, unzip, zip, and Python 3. To produce the optional installer, also install NSIS/makensis.

~~~sh
bash desktop-native/windows/build.sh ./release/windows
~~~

The recipe pins and checks hashes for PDFium, LunaSVG/PlutoVG, FFmpeg, OpenH264, and NVIDIA codec headers. Its reusable build cache is controlled by NATIVE_WINDOWS_CACHE. JOBS controls build parallelism; WIN_CROSS_BIN can point to an existing compatible toolchain.

The portable package has one top-level application executable; helper binaries live in runtime/. Keep the complete folder together. The build also emits corresponding encoder source and license information. Ship those alongside any binary distribution.

Windows rendering uses Win32, Direct2D/D3D11, PDFium/WIC/LunaSVG and prefers supported hardware H.264 encoders, falling back when necessary. It does not require a separately installed CUDA Toolkit. Transparent ProRes remains CPU-encoded.

The executable sources can also be integrated into a Windows-native toolchain, but no untested native-host build command is presented here as a supported recipe.

## Source tree and exclusions

This repository intentionally excludes user projects, recordings of development sessions, research material, benchmark outputs, test-generated videos, machine-specific caches, node_modules, dist, and offline bundled payloads.

Runtime camera data in preset_poses.inc is part of the application and remains in source. Build it as supplied; removing it would remove native camera motion. 

Third-party license files are not disposable build output. Keep them when redistributing.

See THIRD_PARTY_NOTICES.md before building or distributing the web renderer.
