# User guide

[Home](../README.md) · [中文](README.zh-CN.md) · [Build](BUILD.md)

## 1. Import and arrange

Use the single import button to choose one or more PDF, JPEG, PNG, or static SVG files. You can append more sources later. PDF pages become individual page cards; each image becomes one card. Original files are not rewritten.

Use Select all or Invert selection for the available page library. The selection may be empty; export stays disabled until at least one page is selected. Remove selected pages or use a card’s × button to remove it from the project library. This removes its linked shots, not the original file; Undo restores both.

Select pages to include them in the stack. The circular number is their entrance order. Drag selected cards to change that order; this does not change page identities or move marks onto another page.

SVG must be self-contained and static: no script, external linked image, or network font. Existing WebP projects remain supported. Image dimensions are preserved; display-resolution caches keep working memory bounded.

## 2. Navigate the page and canvas

- Click a page card to inspect its source page.
- Click a tool while previewing to inspect the page currently in the shot.
- Wheel: zoom around the pointer.
- Middle-button drag: pan.
- Drag an existing mark: move it. Release to commit.
- Shift-drag: draw over an existing mark instead of moving it.
- Selecting a different tool keeps the current source page, zoom, pan, and playhead.
- Click the same tool again, Preview, Play, First frame, or scrub the playhead to return to the arranged composition.

The canvas framing controls at the top are separated from annotation tools. Panels and timeline height can be resized; a wide center preview is usually easiest to work with.

## 3. Mark the actual content

| Tool | Use | Properties |
|---|---|---|
| Highlight | Draw over a passage | Color, opacity; fixed multiply blend |
| Underline | Drag a straight line under text | Color, opacity, line width |
| Box | Outline an area | Color, opacity, line width |
| Arrow | Point in any direction | Color, opacity, line width |
| Text | Add your own label | Text, color, opacity, scale, outline color/width |
| Spotlight | Keep an area bright, dim the full canvas | Shared page dimming, per-window feather |
| Number | Add an automatically numbered circular badge | Automatic sequence, color, opacity |

Properties and shot timing stay at the top. The right-hand current-page list is another way to select or delete a mark; the same selection is reflected on the canvas and timeline.

Spotlights are a full-frame overlay, not a tint applied to just one sheet. The first target stays bright while the surroundings fade in. Additional windows on the same page open without re-darkening earlier windows. The overlay fades out when that page's shot ends. Transparent output contains a real semi-transparent overlay in otherwise empty areas and returns to clear alpha after the spotlight exits.

## 4. Edit the magnetic timeline

- **Clip body:** select a mark or drag to insert the shot elsewhere.
- **Clip edge:** adjust the complete shot's duration.
- **Magnetic placement:** following shots move with the edit and remain adjacent.
- **Snap:** edges align to frame positions and nearby useful boundaries.
- **Ruler or playhead:** seek the preview.
- **Horizontal scroll:** reach a long sequence; drag near the edge to auto-scroll.

Changing a duration retimes the move and hold; it does not cut away the document or annotation. Entrance and exit have adjustable durations. They are fixed sequence bookends, not deletable annotation tools.

Page-card order controls the initial stack. Shot order controls the later story and can cross page boundaries independently.

## 5. Delete, undo, and redo

| Action | macOS | Windows / web |
|---|---|---|
| Delete selected mark | Delete or Backspace | Delete or Backspace |
| Undo | Cmd+Z | Ctrl+Z |
| Redo | Cmd+Shift+Z | Ctrl+Shift+Z or Ctrl+Y |
| Preview/play | Space outside an input | Space outside an input |

Selecting a timeline annotation clip is enough to delete it with the keyboard. Deletion and undo update the right-hand list, canvas, and timeline together. One drag or slider gesture creates one history step. In text fields the shortcuts edit text, not the entire project.

History is session-based. Web imports or appends start a new history; save your project before switching source sets.

## 6. Export

Choose the aspect ratio in the frame controls and quality in the output panel.

| Aspect | 1080 | 4K |
|---|---|---|
| 16:9 | 1920 × 1080 | 3840 × 2160 |
| 9:16 | 1080 × 1920 | 2160 × 3840 |
| 4:3 | 1440 × 1080 | 2880 × 2160 |
| 3:4 | 1080 × 1440 | 2160 × 2880 |

All are 60 fps. Light/dark backgrounds export H.264 MP4. Transparent backgrounds export ProRes 4444 MOV.

Export first asks for a new destination, then renders. Existing output files are not overwritten. Cancelling the destination picker does not start a render. Progress is shown over the canvas; the result appears at the bottom of the output panel.

GPU rendering/encoding is selected where supported. On Windows check the reported actual route rather than assuming every driver supports the preferred encoder. No CUDA Toolkit is required. ProRes compression is CPU-based even when composition is GPU-accelerated.

## 7. Language, appearance, and local data

Choose English, 简体中文, 日本語, Deutsch, Français, or Español in the language control. English is the fresh-install default. Saved choices are retained. Switch light/dark appearance with the bulb button.

The local web edition stores projects in .literature-final-data under the checkout. Keep that folder private and backed up. It is excluded from Git. Native draft locations use platform application-data folders. Avoid deleting those folders when updating the program.

## Troubleshooting

- **Web export unavailable:** check Chrome/Edge, ffmpeg, ffprobe, then rerun npm run prepare:assets and npm run build:runtime.
- **Missing browser:** set PDF2VIDEO_CHROME to the browser executable; see BUILD.md.
- **Wrong image orientation:** re-export the source with its intended orientation and retry.
- **Large transparent files:** expected for ProRes 4444. Choose solid-background MP4 when alpha is unnecessary.
- **Slow export:** record OS, GPU, driver, output size, codec, and the app's actual backend; compare 1080 MP4 first.
- **macOS opening prompt:** local builds are not notarized. Inspect the source/build provenance before allowing the application in system settings.
