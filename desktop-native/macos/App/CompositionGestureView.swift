import AppKit
import SwiftUI

/// A transparent layer over the composition canvas. AppKit is the only place two-finger scrolling
/// arrives, so the view forwards it instead of SwiftUI gestures guessing at it.
struct CompositionGestureLayer: NSViewRepresentable {
    var onPan: (CGFloat, CGFloat) -> Void
    var onZoom: (CGFloat, CGPoint) -> Void
    var onReset: () -> Void

    func makeNSView(context: Context) -> Catcher {
        let view = Catcher()
        view.onPan = onPan
        view.onZoom = onZoom
        view.onReset = onReset
        return view
    }

    func updateNSView(_ view: Catcher, context: Context) {
        view.onPan = onPan
        view.onZoom = onZoom
        view.onReset = onReset
    }

    final class Catcher: NSView {
        var onPan: ((CGFloat, CGFloat) -> Void)?
        var onZoom: ((CGFloat, CGPoint) -> Void)?
        var onReset: (() -> Void)?
        private var lastMagnification: CGFloat = 1

        override var acceptsFirstResponder: Bool { true }

        // The canvas below is a renderer with no mouse work of its own; keep events here.
        override func hitTest(_ point: NSPoint) -> NSView? {
            bounds.contains(convert(point, from: superview)) ? self : nil
        }

        override func scrollWheel(with event: NSEvent) {
            let point = convert(event.locationInWindow, from: nil)
            let command = event.modifierFlags.contains(.command) || event.modifierFlags.contains(.option)
            if command || !event.hasPreciseScrollingDeltas {
                // Command-scroll and a mouse wheel zoom; a bare trackpad swipe pans.
                let delta = event.hasPreciseScrollingDeltas ? event.scrollingDeltaY * 0.01 : event.scrollingDeltaY * 0.06
                onZoom?(exp(min(0.25, max(-0.25, delta))), point)
            } else {
                onPan?(event.scrollingDeltaX, event.scrollingDeltaY)
            }
        }

        override func magnify(with event: NSEvent) {
            let point = convert(event.locationInWindow, from: nil)
            onZoom?(1 + min(0.2, max(-0.2, event.magnification)), point)
        }

        override func smartMagnify(with event: NSEvent) { onReset?() }

        override func mouseDown(with event: NSEvent) {
            if event.clickCount == 2 { onReset?() } else { window?.makeFirstResponder(self) }
        }
    }
}
