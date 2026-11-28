import SwiftUI

/// Only the hovered card rasterizes frames; the caller supplies the static pose used by every idle card.
struct PresetHoverPreview<Still: View>: View {
    let document: NativeDocument
    let pages: [Int]
    let preset: Int
    let ratio: NativeRatio
    let still: Still
    let hovering: Bool
    @State private var frame: CGImage?
    @Environment(\.accessibilityReduceMotion) private var reducedMotion

    var body: some View {
        ZStack {
            if hovering, let frame, !reducedMotion {
                Image(decorative: frame, scale: 1)
                    .resizable().scaledToFit()
            } else { still }
        }
        .task(id: Token(document: ObjectIdentifier(document), pages: pages, preset: preset, ratio: ratio, playing: hovering && !reducedMotion)) {
            frame = nil
            guard hovering, !reducedMotion else { return }
            var preview = NativeProject()
            preview.pages = pages
            preview.preset = preset
            preview.ratio = ratio
            preview.background = .transparent
            let source = document
            let project = preview
            let last = max(1, preview.frameCount)
            let start = DispatchTime.now().uptimeNanoseconds
            while !Task.isCancelled {
                let delta = DispatchTime.now().uptimeNanoseconds - start
                let frameNumber = Int((delta / 16_666_666) % UInt64(last))
                let image = await Task.detached(priority: .utility) {
                    NativeRenderer.preview(document: source, project: project, frame: frameNumber, width: 180)
                }.value
                guard !Task.isCancelled, hovering, !reducedMotion else { return }
                if let image { frame = image }
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
        }
    }

    private struct Token: Equatable {
        let document: ObjectIdentifier
        let pages: [Int]
        let preset: Int
        let ratio: NativeRatio
        let playing: Bool
    }
}
