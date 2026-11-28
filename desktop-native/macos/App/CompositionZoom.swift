import CoreGraphics

/// One transform for the displayed composition; never modifies project coordinates or the clock.
struct CompositionZoom {
    let factor: CGFloat
    let x: CGFloat
    let y: CGFloat

    init(region: CGRect) {
        let size = max(region.width, region.height)
        factor = min(3.2, max(1, 0.72 / max(0.001, size)))
        if factor > 1 {
            // Keep the marked region near center, without exposing anything beyond the actual frame.
            x = min(1, max(0, (region.midX * factor - 0.5) / (factor - 1)))
            y = min(1, max(0, (region.midY * factor - 0.5) / (factor - 1)))
        } else {
            x = 0.5
            y = 0.5
        }
    }
}
