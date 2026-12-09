# Changelog

## 0.7.1 — Unreleased

### Fixed
- The update check now reports its result next to the version on macOS and in the Windows
  status bar, instead of leaving the button looking unchanged.
- The repository no longer carries release-process evidence: the 0.6.0 acceptance records,
  verification logs and generated geometry moved out of the source tree. They contained local
  paths and test output.

## 0.7.0 — Unreleased

### Fixed
- Adding pages 9–15 no longer reflows the first eight. Each preset keeps its eight-sheet
  composition; the extra sheets fan behind the deck at two degrees per sheet around a pivot
  three quarters down the last sheet, so the tail stays on the pile (81px at page 15) while
  every edge separates. The narrow column continues straight down instead of fanning.
- The non-16:9 viewport adapter is frozen at eight sheets, so portrait and 4:3 layouts stay put too.
- Exports now use the same layout as the preview: the offline runtime is rebuilt from the editor
  sources instead of shipping an older copy.
- Removed a duplicate preset implementation that the Remotion composition was still rendering.

### Added
- Trackpad support: two-finger pan and pinch zoom on the composition canvas and the page canvas
  (macOS), Command/Control-wheel zoom and two-finger pan on the web canvas.
- "Snap to the mark": an optional project switch that places the camera on the annotation instead of
  lifting into it first. Available on all four editions.
- In-app macOS update: the release manifest, SHA-256 verification, bundle replacement and relaunch,
  with the previous bundle restored if the swap fails.
- A 15-page cap: a preset arranges at most 15 pages, and older drafts are clamped on load.

### Changed
- The version number is a fixed label on every platform; "Check for updates" is its own button.
- Windows update button keeps a stable caption; availability stays in the startup prompt.
- Release packages are versioned (`PDF-Animator-…-0.7.0.exe/.dmg/.zip`) and shipped with a
  `latest.json` manifest that lists the archive, digest and size for each platform.
- README and the localized README lead with the current version and what changed.

## 0.6.0 — Unreleased

Local candidate for acceptance testing.

### Added
- A visible version number in the web workspace and both native desktop applications.
- An asynchronous GitHub update check on startup, with a manual recheck action and platform-appropriate official download links.
- Select all, invert selection, remove selected pages, and per-card remove actions in the media library.
- Recoverable page removal: source files remain unchanged and undo restores page identities and associated annotations.
- Dedicated compositions for 9–15 pages across all 13 camera presets.

### Improved
- macOS playback uses direct Metal presentation with bounded in-flight work and stable, budgeted document-raster caches.
- macOS static preview and export retain the high-quality rendering path.
- All new controls and update messages are available in the six interface languages.

### Notes
- Opening the app checks for a stable release; downloading/installing an update requires confirmation.
- Offline or rate-limited update checks do not prevent local editing.
- No 0.6.0 release has been published. The candidate must pass manual acceptance before publication.

## 0.5.0 — 2026-11-28

- Public source and platform installers.
- Native macOS Apple silicon/Intel and Windows x64 editions; local web workspace.
- Six interface languages, English by default.
- Magnetic timeline, seven annotation tools, full-canvas soft spotlights, and real alpha-channel exports.
