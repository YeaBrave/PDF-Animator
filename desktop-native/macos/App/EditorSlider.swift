import AppKit
import SwiftUI

/// A native AppKit slider with a branded, tick-free cell, retaining native pointer and keyboard tracking.
struct EditorSlider: NSViewRepresentable {
    @Binding var value: Double
    let range: ClosedRange<Double>
    let step: Double
    let label: String
    let accent: Color
    let track: Color
    var valueDescription: String? = nil
    var onTracking: ((Bool) -> Void)? = nil
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.layoutDirection) private var direction

    func makeNSView(context: Context) -> TrackedEditorSlider {
        let view = TrackedEditorSlider(frame: .zero)
        view.cell = EditorSliderCell()
        view.isContinuous = true
        view.target = view
        view.action = #selector(TrackedEditorSlider.slide)
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        return view
    }

    func updateNSView(_ view: TrackedEditorSlider, context: Context) {
        view.configure(value: value, range: range, step: step, label: label, enabled: isEnabled, direction: direction,
                       accent: NSColor(accent), track: NSColor(track), write: { value = $0 }, onTracking: onTracking)
        view.setAccessibilityValueDescription(valueDescription)
    }

    func sizeThatFits(_ proposal: ProposedViewSize, nsView: TrackedEditorSlider, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 95, height: 25)
    }

    static func dismantleNSView(_ view: TrackedEditorSlider, coordinator: ()) { view.endInteraction() }
}

@MainActor
final class TrackedEditorSlider: NSSlider {
    private var step: Double = 1
    private var writer: ((Double) -> Void)?
    private var trackingCallback: ((Bool) -> Void)?
    private var startValue: Double?
    private var inverted = false

    func configure(value: Double, range: ClosedRange<Double>, step: Double, label: String, enabled: Bool,
                   direction: LayoutDirection, accent: NSColor, track: NSColor,
                   write: @escaping (Double) -> Void, onTracking: ((Bool) -> Void)?) {
        minValue = range.lowerBound
        maxValue = range.upperBound
        self.step = step
        if startValue == nil { doubleValue = value }
        if !enabled { endInteraction() }
        isEnabled = enabled
        inverted = direction == .rightToLeft
        writer = write
        trackingCallback = onTracking
        setAccessibilityLabel(label)
        if let cell = cell as? EditorSliderCell {
            cell.accent = accent
            cell.track = track
            cell.inverted = inverted
        }
        needsDisplay = true
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func viewDidMoveToWindow() {
        NotificationCenter.default.removeObserver(self, name: NSWindow.didResignKeyNotification, object: nil)
        super.viewDidMoveToWindow()
        guard let window else { endInteraction(); return }
        NotificationCenter.default.addObserver(self, selector: #selector(windowBlurred), name: NSWindow.didResignKeyNotification, object: window)
    }

    @objc private func windowBlurred() { endInteraction() }
    @objc func slide() { assign(doubleValue) }

    private func assign(_ value: Double) {
        let quantized = minValue + ((value - minValue) / step).rounded() * step
        let value = min(maxValue, max(minValue, quantized))
        doubleValue = value
        writer?(value)
    }

    func endInteraction() {
        guard startValue != nil else { return }
        startValue = nil
        trackingCallback?(false)
    }

    override func mouseDown(with event: NSEvent) {
        guard isEnabled, startValue == nil else { return }
        window?.makeFirstResponder(self)
        startValue = doubleValue
        trackingCallback?(true)
        move(to: event)
    }

    override func mouseDragged(with event: NSEvent) {
        if startValue != nil { move(to: event) }
    }

    override func mouseUp(with event: NSEvent) {
        guard startValue != nil else { return }
        move(to: event)
        endInteraction()
    }

    private func move(to event: NSEvent) {
        guard bounds.width > 12 else { return }
        let point = convert(event.locationInWindow, from: nil)
        let fraction = Double(min(1, max(0, (point.x - bounds.minX - 6) / (bounds.width - 12))))
        assign(minValue + (inverted ? 1 - fraction : fraction) * (maxValue - minValue))
    }

    override func keyDown(with event: NSEvent) {
        guard isEnabled else { return }
        switch event.keyCode {
        case 53 where startValue != nil: endInteraction()
        case 123, 124, 125, 126:
            let positive = event.keyCode == 124 || event.keyCode == 126
            let sign = (event.keyCode < 125 && inverted) ? !positive : positive
            assign(doubleValue + (sign ? step : -step))
        case 115: assign(minValue)
        case 119: assign(maxValue)
        default: super.keyDown(with: event)
        }
    }

    override func accessibilityPerformIncrement() -> Bool {
        guard isEnabled else { return false }
        assign(doubleValue + step)
        return true
    }

    override func accessibilityPerformDecrement() -> Bool {
        guard isEnabled else { return false }
        assign(doubleValue - step)
        return true
    }
}

@MainActor
private final class EditorSliderCell: NSSliderCell {
    var accent = NSColor.controlAccentColor
    var track = NSColor.separatorColor
    var inverted = false

    override func draw(withFrame cellFrame: NSRect, in controlView: NSView) {
        let width = max(1, cellFrame.width - 12)
        let fraction = CGFloat((doubleValue - minValue) / max(0.0001, maxValue - minValue))
        let x = cellFrame.minX + 6
        let mid = cellFrame.midY
        let offset = width * min(1, max(0, fraction))
        let fill = NSBezierPath(roundedRect: CGRect(x: x, y: mid - 2.5, width: width, height: 5), xRadius: 2.5, yRadius: 2.5)
        track.setFill()
        fill.fill()
        accent.withAlphaComponent(isEnabled ? 1 : 0.45).setFill()
        if offset > 0 {
            let start = inverted ? x + width - offset : x
            NSBezierPath(roundedRect: CGRect(x: start, y: mid - 2.5, width: offset, height: 5), xRadius: 2.5, yRadius: 2.5).fill()
        }
        let knobX = x + (inverted ? width - offset : offset)
        NSBezierPath(ovalIn: CGRect(x: knobX - 6, y: mid - 6, width: 12, height: 12)).fill()
    }
}
