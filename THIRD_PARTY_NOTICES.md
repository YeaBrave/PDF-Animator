# Third-party notices

PDF Animator's own source is MIT-licensed. Dependencies, system frameworks, typefaces, and bundled media retain their upstream licenses and notices.

## Important: web renderer

The pinned Remotion 4.0.409 packages use **Remotion's Free/Company license**, not MIT. The upstream text permits free use for eligible individuals, small for-profit organizations with up to three employees, nonprofits, and evaluation; other use may require a company license. This summary is not a substitute for the actual terms.

Read [the preserved license](licenses/Remotion.md) and [Remotion licensing](https://www.remotion.dev/license). Do not describe the full dependency stack as MIT-only. The native macOS and Windows renderer binaries do not run Remotion.

## Source notices

- desktop-native/windows/third-party/SourceHanSans-OFL.txt — Source Han Sans SIL OFL for the local CJK font.
- licenses/Octicons.txt — GitHub mark / Octicons MIT.
- licenses/Astryx.txt — Astryx MIT.
- licenses/Figtree-OFL.txt — Figtree SIL OFL.
- licenses/PDFjs.txt — PDF.js Apache-2.0.
- licenses/React-Timeline-Editor.txt — timeline MIT.
- licenses/CapCap.txt — CapCap reference/copyright notice.
- public/licenses/timeline-components.txt — timeline and transitive dependency texts.
- The generated PDF.js asset directories include font, CMap, OpenJPEG and QCMS notices copied from the pinned PDF.js package.

The lockfile is the exact dependency version record. See docs/ACKNOWLEDGMENTS.md for component roles and upstream links.

## Native Windows binary distribution

The build copies PDFium's complete wheel notices plus FFmpeg LGPL, OpenH264 BSD, LunaSVG/PlutoVG/FreeType, NV codec header, and timeline license texts into Licenses/. Preserve that directory.

The recipe creates a separate archive of the corresponding encoder sources and build script. Provide it with the Windows binary release. FFmpeg licensing depends on configuration; the supplied build is not an x264/GPL configuration. Replacing it with another FFmpeg build can change redistribution obligations.

## Platform APIs

Apple and Microsoft SDKs and operating-system frameworks are governed by their respective platform terms. They are not relicensed by the project MIT file.

## Demo assets

The logo and included sample document are project demonstration assets. Example charts illustrate the UI and must not be represented as verified research results. Documentation screenshots and workflow recordings are produced from this application's own demo workspace.
