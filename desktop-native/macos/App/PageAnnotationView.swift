import AppKit
import SwiftUI

/// The editor viewport owns transform state; the project only receives normalized source-page geometry.
struct PageAnnotationGeometry {
    var viewport = CGSize.zero
    var ratio: CGFloat = 1
    private(set) var scale: CGFloat = 1
    private(set) var pan = CGPoint.zero
    private(set) var fitting = true

    private var paper: CGSize { CGSize(width: 900, height: 900 / ratio) }
    private var fitScale: CGFloat { min(viewport.width / paper.width, viewport.height / paper.height) }
    var relativeScale: CGFloat { fitScale > 0 ? scale / fitScale : 1 }
    var sheet: CGRect {
        let width = paper.width * scale, height = paper.height * scale
        return CGRect(x: (viewport.width - width) / 2 + pan.x, y: (viewport.height - height) / 2 + pan.y, width: width, height: height)
    }

    mutating func fit() {
        guard fitScale > 0 else { return }
        scale = fitScale
        pan = .zero
        fitting = true
    }

    mutating func resize(_ size: CGSize) {
        viewport = size
        if fitting { fit() } else { constrainPan() }
    }

    mutating func zoom(by factor: CGFloat, at pointer: CGPoint) {
        let base = fitScale
        guard base > 0, factor.isFinite, factor > 0 else { return }
        let next = min(base * 8, max(base / 4, scale * factor))
        let cursor = CGPoint(x: pointer.x - viewport.width / 2, y: pointer.y - viewport.height / 2)
        pan.x = cursor.x - (cursor.x - pan.x) * next / scale
        pan.y = cursor.y - (cursor.y - pan.y) * next / scale
        scale = next
        fitting = false
        // When an edge sits inside the viewport, centering it here would lose the point under the mouse.
        constrainPan()
    }

    static func wheelFactor(_ logicalDelta: CGFloat, precise: Bool) -> CGFloat {
        // The discrete wheel reports line ticks; the trackpad reports pixels. Bound batched events to one smooth step.
        let logarithm = precise ? logicalDelta * 0.0015 : logicalDelta * 0.085
        return exp(min(0.14, max(-0.14, logarithm)))
    }

    mutating func translate(dx: CGFloat, dy: CGFloat) {
        pan.x += dx
        pan.y += dy
        fitting = false
        constrainPan()
    }

    private mutating func constrainPan() {
        let visible = sheet
        let dx = (visible.width - viewport.width) / 2, dy = (visible.height - viewport.height) / 2
        let maxX = abs(dx), maxY = abs(dy)
        pan.x = min(maxX, max(-maxX, pan.x))
        pan.y = min(maxY, max(-maxY, pan.y))
    }

    mutating func frame(region: CGRect) {
        guard !region.isEmpty, fitScale > 0 else { fit(); return }
        // Show context above/below the mark, including the text above a narrow underline.
        let width = max(region.width * 1.38, 0.2)
        let height = max(region.height * 2.4, 0.14)
        scale = min(fitScale * 8, max(fitScale, min(viewport.width / (paper.width * width), viewport.height / (paper.height * height))))
        pan = CGPoint(x: (0.5 - region.midX) * paper.width * scale,
                      y: (0.5 - region.midY) * paper.height * scale)
        fitting = false
        constrainPan()
    }

    func normalized(_ point: CGPoint) -> CGPoint {
        let rectangle = sheet
        guard rectangle.width > 0, rectangle.height > 0 else { return .zero }
        return CGPoint(x: min(1, max(0, (point.x - rectangle.minX) / rectangle.width)),
                       y: min(1, max(0, (point.y - rectangle.minY) / rectangle.height)))
    }

    static func region(from origin: CGPoint, to end: CGPoint, kind: NativeMarkKind) -> CGRect {
        let x = min(origin.x, end.x), width = abs(origin.x - end.x)
        if kind == .arrow {
            // A vertical/horizontal vector still needs a nonempty focus rectangle inside the source.
            let w=max(0.002,width),h=max(0.002,abs(origin.y-end.y))
            return CGRect(x:min(1-w,x),y:min(1-h,min(origin.y,end.y)),width:w,height:h)
        }
        if kind == .underline {
            let height = min(origin.y, 0.06)
            return CGRect(x: x, y: origin.y - height, width: width, height: height)
        }
        return CGRect(x: x, y: min(origin.y, end.y), width: width, height: abs(origin.y - end.y))
    }
}

struct PageAnnotationView: NSViewRepresentable {
    let document: NativeDocument
    let page: Int
    let mark: NativeMark?
    let marks: [NativeMark]
    let dark: Bool
    let english: Bool
    var language: NativeLanguage? = nil
    var active: Int? = nil
    var select: (Int)->Void = { _ in }
    var move: (Int,NativeMark)->Void = { _,_ in }
    var focusRegion: CGRect? = nil
    let add: (CGRect, CGPoint, CGPoint) -> Void
    let play: () -> Void
    let close: () -> Void

    func makeNSView(context: Context) -> PageAnnotationCanvas {
        let view = PageAnnotationCanvas()
        if #available(macOS 14.0, *) { view.clipsToBounds = true }
        view.configure(self)
        return view
    }

    func updateNSView(_ view: PageAnnotationCanvas, context: Context) { view.configure(self) }
}

@MainActor
final class PageAnnotationCanvas: NSView {
    private enum Gesture { case draw(CGPoint), pan(CGPoint), move(Int,CGPoint,NativeMark) }
    private var configuration: PageAnnotationView?
    private var geometry = PageAnnotationGeometry()
    private var gesture: Gesture?
    private var moved: NativeMark?
    private var draft: CGRect?
    private var raster: CGImage?
    private var rasterWidth = 0
    private var rendering = false
    private var qualityTask: DispatchWorkItem?
    private var ready = false
    private var hover: NSTrackingArea?
    private let queue = DispatchQueue(label: "app.pdfanimator.annotation", qos: .userInitiated)

    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    private static let lineCursor = NSCursor(image: NSImage(size: NSSize(width: 24, height: 24), flipped: true) { _ in
        let line = NSBezierPath()
        line.move(to: CGPoint(x: 3, y: 17))
        line.line(to: CGPoint(x: 21, y: 17))
        line.lineCapStyle = .round
        line.lineWidth = 4
        NSColor.white.setStroke()
        line.stroke()
        line.lineWidth = 2
        NSColor(srgbRed: 27.0 / 255, green: 36.0 / 255, blue: 32.0 / 255, alpha: 1).setStroke()
        line.stroke()
        return true
    }, hotSpot: CGPoint(x: 3, y: 17))

    func configure(_ newValue: PageAnnotationView) {
        let sourceChanged = newValue.document !== configuration?.document || newValue.page != configuration?.page
        let focusChanged = newValue.focusRegion != configuration?.focusRegion
        let toolChanged = newValue.mark?.kind != configuration?.mark?.kind
        configuration = newValue
        if sourceChanged {
            cancelGesture()
            rasterWidth = 0; raster = nil; ready = false
            geometry.ratio = newValue.document.pageAspect(page: newValue.page)
            fit()
        } else if focusChanged {
            fit()
        } else if toolChanged, case .draw = gesture {
            cancelGesture()
        }
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilityIdentifier("literature-source-annotation")
        let language=newValue.language ?? (newValue.english ? .en : .zh)
        setAccessibilityLabel(newValue.focusRegion != nil
            ? language.text("标注样式聚焦预览", "Focused annotation preview")
            : newValue.mark?.kind == .underline
            ? language.text("原页划线", "Underline source page")
            : language.text("完整页面框选", "Annotate full page"))
        setAccessibilityHelp(language.text("滚轮缩放原页，中键拖动平移，Home 完整适配，Escape 返回编排",
            "Scroll to zoom, middle-drag to pan, Home to fit, Escape to return"))
        redraw()
    }

    override func layout() {
        super.layout()
        guard abs(bounds.width - geometry.viewport.width) > 0.5 || abs(bounds.height - geometry.viewport.height) > 0.5 else { return }
        geometry.resize(bounds.size)
        if let region = configuration?.focusRegion { geometry.frame(region: region) }
        redraw()
        queueQuality(immediate: geometry.fitting)
    }

    override func viewDidMoveToWindow() {
        NotificationCenter.default.removeObserver(self, name: NSWindow.didResignKeyNotification, object: nil)
        super.viewDidMoveToWindow()
        if let window {
            NotificationCenter.default.addObserver(self, selector: #selector(windowBlurred), name: NSWindow.didResignKeyNotification, object: window)
            DispatchQueue.main.async { [weak self] in
                guard let self, let window = self.window else { return }
                if self.configuration?.focusRegion == nil { window.makeFirstResponder(self) }
            }
        } else {
            qualityTask?.cancel()
            cancelGesture()
        }
    }

    @objc private func windowBlurred() { cancelGesture() }
    override func resignFirstResponder() -> Bool {
        cancelGesture()
        return super.resignFirstResponder()
    }

    override func updateTrackingAreas() {
        if let hover { removeTrackingArea(hover) }
        let tracker = NSTrackingArea(rect: .zero,
            options: [.inVisibleRect, .activeInKeyWindow, .cursorUpdate, .mouseMoved, .mouseEnteredAndExited],
            owner: self, userInfo: nil)
        hover = tracker
        addTrackingArea(tracker)
        super.updateTrackingAreas()
    }

    override func resetCursorRects() {
        let page = geometry.sheet.intersection(bounds)
        if configuration?.focusRegion == nil, !page.isEmpty, !page.isNull { addCursorRect(page, cursor: toolCursor) }
    }
    override func cursorUpdate(with event: NSEvent) { updateCursor(at: local(event)) }
    override func mouseMoved(with event: NSEvent) { updateCursor(at: local(event)) }
    override func mouseEntered(with event: NSEvent) { updateCursor(at: local(event)) }
    override func mouseExited(with event: NSEvent) { if gesture == nil { NSCursor.arrow.set() } }

    private var toolCursor: NSCursor {
        guard let kind = configuration?.mark?.kind else { return .openHand }
        return kind == .underline ? Self.lineCursor : kind == .text ? .iBeam : .crosshair
    }
    private func updateCursor(at point: CGPoint) {
        if configuration?.focusRegion != nil { NSCursor.arrow.set() }
        else if case .pan = gesture { NSCursor.closedHand.set() }
        else if case .move = gesture { NSCursor.closedHand.set() }
        else if hit(at:point) != nil {NSCursor.openHand.set()}
        else if case .draw = gesture { toolCursor.set() }
        else if geometry.sheet.contains(point) { toolCursor.set() }
        else { NSCursor.arrow.set() }
    }
    private func local(_ event: NSEvent) -> CGPoint { convert(event.locationInWindow, from: nil) }
    private func redoCursor() {
        if let window {
            window.invalidateCursorRects(for: self)
            let point = convert(window.mouseLocationOutsideOfEventStream, from: nil)
            if bounds.contains(point) { updateCursor(at: point) }
        }
    }

    private func redraw(_ cursor: Bool = true) {
        needsDisplay = true
        let rounded = Int((geometry.relativeScale * 100).rounded())
        setAccessibilityValue("\(rounded)%")
        if cursor { redoCursor() }
    }

    private func cancelGesture() {
        gesture = nil
        draft = nil
        moved = nil
        redraw()
    }

    private func fit() {
        cancelGesture()
        geometry.fit()
        if let region = configuration?.focusRegion { geometry.frame(region: region) }
        redraw()
        queueQuality(immediate: true)
    }

    private func queueQuality(immediate: Bool = false) {
        qualityTask?.cancel()
        let task = DispatchWorkItem { [weak self] in self?.refreshRaster() }
        qualityTask = task
        if immediate { task.perform() } else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.12, execute: task) }
    }

    private func refreshRaster() {
        guard !rendering, bounds.width > 0, bounds.height > 0, let configuration else { return }
        let ratio = geometry.ratio, dpr = window?.backingScaleFactor ?? 1
        let desired = Int((geometry.sheet.width * dpr / 128).rounded(.up)) * 128
        let limit = Int(min(4096, 4096 * ratio, sqrt(16 * 1024 * 1024 * ratio)))
        let width = max(1, min(limit, desired))
        guard width != rasterWidth else { return }
        let document = configuration.document, page = configuration.page
        rendering = true
        queue.async { [weak self] in
            let image = document.thumbnail(page: page, width: width)
            DispatchQueue.main.async {
                guard let self else { return }
                self.rendering = false
                if self.configuration?.document === document, self.configuration?.page == page {
                    self.rasterWidth = width
                    self.raster = image
                    self.ready = image != nil
                    self.redraw(false)
                }
                self.queueQuality()
            }
        }
    }

    private func hit(at point:CGPoint) -> Int? {
        guard let c=configuration,geometry.sheet.contains(point) else{return nil}
        let page=geometry.sheet, at=CGPoint(x:point.x-page.minX,y:point.y-page.minY)
        var interior:Int?
        for i in c.marks.indices.reversed() {
            let m=c.marks[i], r=NativeAnnotationInk.rect(m.rect,in:page.size)
            let pad=max(6,CGFloat(m.thickness)*page.height/2)
            switch m.kind {
            case .underline:
                if CGRect(x:r.minX-pad,y:r.maxY-pad*1.5,width:r.width+2*pad,height:2*pad).contains(at){return i}
            case .arrow:
                let a=m.arrowStart ?? CGPoint(x:m.rect.minX,y:m.rect.minY), b=m.arrowEnd ?? CGPoint(x:m.rect.maxX,y:m.rect.maxY)
                let ax=a.x*page.width,ay=a.y*page.height,dx=(b.x-a.x)*page.width,dy=(b.y-a.y)*page.height
                let t=min(1,max(0,((at.x-ax)*dx+(at.y-ay)*dy)/max(0.001,dx*dx+dy*dy)))
                if hypot(at.x-ax-t*dx,at.y-ay-t*dy)<pad+2{return i}
            case .box,.spotlight:
                if r.insetBy(dx:-pad,dy:-pad).contains(at) {
                    if !r.insetBy(dx:pad,dy:pad).contains(at){return i}
                    if interior==nil {interior=i}
                }
            case .text:
                let f=m.safeFontScale, bounds=CGRect(x:r.minX,y:r.midY-r.height*f/2,width:r.width*f,height:r.height*f)
                let pad=max(4,m.safeStrokeWidth*page.height/2+3)
                if bounds.insetBy(dx:-pad,dy:-pad).contains(at){return i}
            default: if r.insetBy(dx:-3,dy:-3).contains(at){return i}
            }
        }
        return interior
    }

    override func mouseDown(with event: NSEvent) {
        guard ready, gesture == nil, configuration?.focusRegion == nil else { return }
        let point = local(event)
        guard geometry.sheet.contains(point) else { return }
        window?.makeFirstResponder(self)
        if !event.modifierFlags.contains(.option),let c=configuration,let i=hit(at:point) {
            gesture = .move(i,geometry.normalized(point),c.marks[i])
            c.select(i);redraw();return
        }
        guard configuration?.mark != nil else {
            gesture = .pan(point); redoCursor(); return
        }
        let origin = geometry.normalized(point)
        gesture = .draw(origin)
        draft = CGRect(origin: origin, size: .zero)
        redraw()
    }

    override func mouseDragged(with event: NSEvent) {
        if case let .move(_,origin,mark)=gesture {
            let point=geometry.normalized(local(event));moved=mark.translated(dx:point.x-origin.x,dy:point.y-origin.y);redraw(false)
        } else if case let .pan(last) = gesture {
            let point=local(event)
            geometry.translate(dx:point.x-last.x,dy:point.y-last.y);gesture = .pan(point);redraw()
        } else { updateDraft(at: local(event)) }
    }

    private func updateDraft(at point: CGPoint) {
        guard case let .draw(origin) = gesture, let kind = configuration?.mark?.kind else { return }
        draft = PageAnnotationGeometry.region(from: origin, to: geometry.normalized(point), kind: kind)
        redraw(false)
    }

    override func mouseUp(with event: NSEvent) {
        if case let .move(i,origin,mark)=gesture {
            let point=geometry.normalized(local(event));let value=mark.translated(dx:point.x-origin.x,dy:point.y-origin.y)
            cancelGesture();if value.rect != mark.rect {configuration?.move(i,value)};return
        }
        if case .pan = gesture { cancelGesture(); return }
        guard case let .draw(start) = gesture, let configuration, let kind = configuration.mark?.kind else { return }
        updateDraft(at: local(event))
        let end = geometry.normalized(local(event))
        var region = draft ?? .zero
        cancelGesture()
        if kind == .arrow {
            guard hypot((start.x-end.x)*geometry.sheet.width,(start.y-end.y)*geometry.sheet.height) >= 3 else { return }
        } else if (kind == .number || kind == .text) && region.width < 0.005 && region.height < 0.005 {
            let h:CGFloat = kind == .number ? 0.072 : 0.06
            let w=min(0.85,(kind == .number ? h : 0.27)/geometry.ratio)
            region=CGRect(x:min(1-w,max(0,start.x-(kind == .number ? w/2 : 0))),y:min(1-h,max(0,start.y-h/2)),width:w,height:h)
        } else if region.width <= 0.005 || region.height <= (kind == .underline ? 0 : 0.005) { return }
        configuration.add(region, start, end)
    }

    override func otherMouseDown(with event: NSEvent) {
        guard event.buttonNumber == 2 else { return super.otherMouseDown(with: event) }
        guard ready, gesture == nil, configuration?.focusRegion == nil else { return }
        window?.makeFirstResponder(self)
        gesture = .pan(local(event))
        redoCursor()
    }
    override func otherMouseDragged(with event: NSEvent) {
        guard event.buttonNumber == 2, case let .pan(previous) = gesture else { return }
        let point = local(event)
        geometry.translate(dx: point.x - previous.x, dy: point.y - previous.y)
        gesture = .pan(point)
        redraw()
    }
    override func otherMouseUp(with event: NSEvent) {
        guard event.buttonNumber == 2, case .pan = gesture else { return }
        otherMouseDragged(with: event)
        cancelGesture()
    }

    override func scrollWheel(with event: NSEvent) {
        guard ready, gesture == nil else { return }
        let command = event.modifierFlags.contains(.command) || event.modifierFlags.contains(.option)
        if command || !event.hasPreciseScrollingDeltas {
            guard event.scrollingDeltaY != 0 else { return }
            geometry.zoom(by: PageAnnotationGeometry.wheelFactor(event.scrollingDeltaY, precise: event.hasPreciseScrollingDeltas), at: local(event))
        } else {
            // A trackpad swipe moves the sheet; pinch and command-scroll zoom it.
            guard event.scrollingDeltaX != 0 || event.scrollingDeltaY != 0 else { return }
            geometry.translate(dx: event.scrollingDeltaX, dy: event.scrollingDeltaY)
        }
        redraw()
        queueQuality()
    }

    override func magnify(with event: NSEvent) {
        guard ready, gesture == nil, event.magnification.isFinite else { return }
        geometry.zoom(by: 1 + min(0.22, max(-0.22, event.magnification)), at: local(event))
        redraw()
        queueQuality()
    }

    override func smartMagnify(with event: NSEvent) { fit() }

    override func keyDown(with event: NSEvent) {
        let center = CGPoint(x: bounds.midX, y: bounds.midY)
        switch event.keyCode {
        case 53: if gesture != nil {cancelGesture()} else {configuration?.close()}
        case 115: fit()
        case 123...126:
            guard gesture == nil else { return }
            geometry.translate(dx: event.keyCode == 123 ? 20 : event.keyCode == 124 ? -20 : 0,
                               dy: event.keyCode == 126 ? 20 : event.keyCode == 125 ? -20 : 0)
            redraw()
        default:
            switch event.charactersIgnoringModifiers {
            case "=", "+", "-":
                guard ready, gesture == nil else { return }
                geometry.zoom(by: event.charactersIgnoringModifiers == "-" ? 1 / 1.1 : 1.1, at: center)
                redraw()
                queueQuality()
            case " ": configuration?.play()
            default: super.keyDown(with: event)
            }
        }
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard let configuration else { return }
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSBezierPath(rect: bounds).addClip()
        (configuration.dark ? NSColor(white: 0.10, alpha: 1) : NSColor(white: 0.855, alpha: 1)).setFill()
        bounds.fill()
        let page = geometry.sheet
        guard !page.isEmpty else { return }
        if let raster {
            NSImage(cgImage: raster, size: page.size).draw(in: page, from: .zero, operation: .sourceOver,
                                                          fraction: 1, respectFlipped: true, hints: nil)
        } else {
            NSColor(white: configuration.dark ? 0.25 : 0.92, alpha: 1).setFill()
            page.fill()
        }
        NSGraphicsContext.saveGraphicsState()
        NSBezierPath(rect: page).addClip()
        var visible = configuration.marks
        if case let .move(i,_,_)=gesture, let moved,visible.indices.contains(i){visible[i]=moved}
        if let draft, var active = configuration.mark, case let .draw(start) = gesture {
            active.rect = draft
            if active.kind == .arrow {
                active.arrowStart = start
                active.arrowEnd = geometry.normalized(convert(window?.mouseLocationOutsideOfEventStream ?? .zero,from:nil))
                active.rect.size.width=max(0.001,active.rect.width);active.rect.size.height=max(0.001,active.rect.height)
            }
            visible.append(active)
        }
        let lights = visible.indices.filter { visible[$0].kind == .spotlight }
        if let ctx = NSGraphicsContext.current?.cgContext {
            ctx.saveGState();ctx.translateBy(x:page.minX,y:page.minY)
            for mark in visible {
                if mark.kind == .spotlight { continue }
                NativeAnnotationInk.draw(mark,in:ctx,size:page.size,opacity:mark.opacity)
            }
            ctx.restoreGState()
        }
        NSGraphicsContext.restoreGraphicsState()
        if let ctx=NSGraphicsContext.current?.cgContext {
            if let i=lights.first {
                let m=visible[i]
                NativeCanvasLight(color:m.color,alpha:m.opacity,holes:lights.map{NativeLightWindow(visible[$0])},paper:page,angle:0).draw(in:ctx,canvas:bounds)
            }
            ctx.saveGState();ctx.translateBy(x:page.minX,y:page.minY)
            if let i=configuration.active,visible.indices.contains(i) {
                let outline=NativeAnnotationInk.rect(visible[i].rect,in:page.size).insetBy(dx:-2,dy:-2)
                ctx.setLineWidth(1);ctx.setStrokeColor(NSColor.white.cgColor);ctx.stroke(outline)
                ctx.setLineDash(phase:0,lengths:[4,3]);ctx.setStrokeColor(NSColor.controlAccentColor.cgColor);ctx.stroke(outline)
            }
            ctx.restoreGState()
        }
    }

}
