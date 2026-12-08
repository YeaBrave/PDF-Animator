# Changelog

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
