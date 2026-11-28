# Acknowledgments

PDF Animator builds on the work of these projects and maintainers. Thank you for making reusable tools, source, documentation, and design systems available.

## Runtime and UI

| Project | Contribution | License |
|---|---|---|
| [Vue](https://github.com/vuejs/core) / [Vue Router](https://github.com/vuejs/router) | Local workbench and navigation | MIT |
| [React](https://github.com/facebook/react) | Preview and timeline integration | MIT |
| [PDF.js](https://github.com/mozilla/pdf.js) | Web PDF parsing, page rendering, fonts and character maps | Apache-2.0; bundled components retain notices |
| [React-PDF](https://github.com/wojtekmaj/react-pdf) | PDF.js integration in compositions | MIT |
| [Remotion](https://github.com/remotion-dev/remotion) | Web composition, playback and video rendering | Remotion Free/Company license |
| [Astryx](https://github.com/meta/astryx) | Neutral theme, typography and semantic UI foundation | MIT |
| [Octicons](https://github.com/primer/octicons) | GitHub mark in the open-source link | MIT |
| [Source Han Sans](https://github.com/adobe-fonts/source-han-sans) | Locally loaded CJK UI font on Windows | SIL Open Font License 1.1 |
| [Figtree](https://github.com/erikdkennedy/figtree) | Locally served Latin typeface via Astryx | SIL Open Font License 1.1 |
| [React Timeline Editor](https://github.com/xzdarcy/react-timeline-editor) | Actual web timeline, drag/resize/cursor/snapping; MIT interaction adaptation in Windows | MIT |
| [saxes](https://github.com/lddubeau/saxes) | Static SVG validation | ISC |

## Native document and video pipeline

| Project / platform | Contribution | License / terms |
|---|---|---|
| [PDFium](https://pdfium.googlesource.com/pdfium/) / [pypdfium2](https://github.com/pypdfium2-team/pypdfium2) | Windows native PDF rendering and packaged library source | BSD-style plus third-party notices |
| [LunaSVG](https://github.com/sammycage/lunasvg) / [PlutoVG](https://github.com/sammycage/plutovg) | Windows SVG rasterization | MIT plus included third-party notices |
| [FFmpeg](https://ffmpeg.org/) | Video encoding and format inspection | Configuration-dependent; supplied Windows recipe uses LGPL build |
| [OpenH264](https://github.com/cisco/openh264) | Software H.264 fallback | BSD-2-Clause |
| [NVIDIA codec headers](https://github.com/FFmpeg/nv-codec-headers) | Optional NVENC interface | MIT |
| Apple graphics/video frameworks | Native macOS UI, document rendering, Metal preview and video export | Apple platform terms |
| Microsoft graphics/media APIs | Native Windows UI, Direct2D/D3D11 and Media Foundation | Microsoft platform terms |

## Feature and documentation references

- [CapCap](https://github.com/realskyrin/capcap) (MIT): annotation behavior reference for boxes, arrows, text, spotlights, and numbered badges. Its UI is not embedded.
- [Shotcut](https://github.com/mltframework/shotcut) (GPL-3.0): behavior reference for edge trimming, snapping, ripple editing, and history. No Shotcut GPL implementation is bundled into this project.
- [YeaBrave](https://github.com/YeaBrave): original document-motion foundation and application integration.
- [Motion Canvas](https://github.com/motion-canvas/motion-canvas), [Remotion](https://github.com/remotion-dev/remotion), and [Shotcut](https://github.com/mltframework/shotcut): reviewed for clear product README organization—preview first, concrete features, quick start, platform build information, and credits. Their promotional images, logos, copy, and videos were not reused.

Development tools include Vite, TypeScript, esbuild and their contributors. Full dependency versions remain pinned in package-lock.json.

Please read [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md); the project's MIT license does not replace any dependency's license.
