# Download and install

[Home](../README.md) · [使用说明（中文）](README.zh-CN.md) · [Full user guide](USER_GUIDE.md)

## Choose your version

| Version | Direct download | Requirements |
|---|---|---|
| Windows | [Windows installer (.exe)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-Windows-x64-Setup.exe) | Windows 10/11, 64-bit |
| Mac — Apple silicon | [Apple silicon (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Apple-Silicon.dmg) | macOS 13+, Apple M-series chip |
| Mac — Intel | [Intel (.dmg)](https://github.com/YeaBrave/PDF-Animator/releases/latest/download/PDF-Animator-macOS-Intel.dmg) | macOS 13+, Intel processor |
| Local web | [Web setup](#web) | Node.js 22, Chrome/Edge, FFmpeg + ffprobe |

**The native desktop applications include their runtime components. You do not need to install Node.js, Python, Chrome, or FFmpeg separately.**

All downloads are also listed on the [latest release page](https://github.com/YeaBrave/PDF-Animator/releases/latest). Choose the application for your device, not GitHub’s automatic “Source code” download.

## Windows

1. Download **PDF-Animator-Windows-x64-Setup.exe**.
2. Run it and choose the installation folder.
3. Open **PDF Animator / 文献动效工作台** from the Start menu.
4. Import a document or image and start editing.

Windows may show an unknown-publisher confirmation for an unsigned installer. Review the release source before allowing it. A separate CUDA Toolkit is not required.

## macOS Apple silicon

1. Open **Apple menu → About This Mac**. If the chip is Apple M1, M2, M3, M4, M5 or later, choose Apple silicon.
2. Download **PDF-Animator-macOS-Apple-Silicon.dmg** and open it.
3. Drag **PDF Animator** into **Applications**.
4. Open the app from Applications, then eject the disk image.

## macOS Intel

1. Open **Apple menu → About This Mac**. If the processor is Intel, choose the Intel download.
2. Download **PDF-Animator-macOS-Intel.dmg** and open it.
3. Drag **PDF Animator** into **Applications**.
4. Open the app from Applications, then eject the disk image.

The macOS packages are locally signed, not Apple-notarized. macOS may ask for confirmation in **System Settings → Privacy & Security** after the first opening attempt. Review the release source before proceeding. Minimum macOS version: **13**.

## Web

The web version runs **locally on your computer**; this is not a hosted online service. Desktop users who want to start immediately should choose an installer above.

### Have a coding agent install it

Give your agent this prompt:

~~~text
Install PDF Animator from https://github.com/YeaBrave/PDF-Animator.
Read README.md, docs/BUILD.md, and THIRD_PARTY_NOTICES.md.
Use Node.js 22.22.3 in the 22.x line; check Chrome/Edge, ffmpeg, and ffprobe.
Clone the repository into a new folder without overwriting an existing project.
Run npm ci, npm run prepare:assets, npm run build:runtime, npm run build,
then npm start. Open the local URL printed by the application.
Keep the server on 127.0.0.1 and preserve existing user documents and projects.
If a prerequisite is missing, explain the installation step before proceeding.
~~~

### Install manually

Install Node.js 22.22.3 (22.x), Chrome or Edge, and FFmpeg with ffprobe on PATH. Then:

~~~sh
git clone https://github.com/YeaBrave/PDF-Animator.git
cd PDF-Animator
npm ci
npm run prepare:assets
npm run build:runtime
npm run build
npm start
~~~

Open **http://127.0.0.1:5201/**. After the initial setup, run **npm start** from the same folder to reopen the workspace. Do not expose the local document service publicly.

## First steps

1. Import a PDF or images.
2. Select and arrange pages.
3. Add a highlight, underline, box, arrow, text, spotlight, or numbered badge.
4. Preview, choose the aspect ratio and output quality, then export to a new path.

Switch between English, 简体中文, 日本語, Deutsch, Français, and Español at the top of the application. The document text does not change.

[Full user guide](USER_GUIDE.md) · [Build your own binaries](BUILD.md) · [Support the project with a Star ⭐](https://github.com/YeaBrave/PDF-Animator/stargazers)
