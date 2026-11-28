import AVFoundation
import CoreGraphics
import CoreVideo
import Darwin
import Foundation
import VideoToolbox

final class NativeRenderControl: @unchecked Sendable {
    private let lock = NSLock()
    private var cancelled = false
    func cancel() { lock.lock(); cancelled = true; lock.unlock() }
    func check() throws {
        lock.lock(); defer { lock.unlock() }
        if cancelled { throw NativeRenderError.cancelled }
    }
}

enum NativeRenderer {
    static let fps: Int32 = 60

    static func presetName(_ index: Int, english: Bool = false) -> String {
        String(cString: english ? la_preset_name_en(Int32(clamping: index)) : la_preset_name(Int32(clamping: index)))
    }

    static func outputSize(project: NativeProject) -> CGSize {
        var width: Int32 = 0, height: Int32 = 0
        la_frame_size(project.ratio.index, project.quality == .uhd ? 1 : 0, &width, &height)
        return CGSize(width: Int(width), height: Int(height))
    }

    static func preview(document: NativeDocument, project: NativeProject, frame: Int, width: Int,
                        stableRasterWidths: [Int: Int] = [:]) -> CGImage? {
        let box = outputSize(project: project)
        let ratio = box.width / box.height
        let width = max(1, min(width, 3840, Int(4096 * ratio)))
        let height = max(1, Int((CGFloat(width) * box.height / box.width).rounded()))
        if let image = NativeMetalPreview.render(document: document, project: project, frame: frame, width: width, height: height, format: box,
                                                 stableRasterWidths: stableRasterWidths) {
            return image
        }
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
            bytesPerRow: 0, space: nativeColorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
            return nil
        }
        let composer = Composer(document: document, project: project, size: box)
        guard (try? composer.draw(context: context, frame: frame, width: width, height: height,
                                  stableRasterWidths: stableRasterWidths)) != nil else { return nil }
        return context.makeImage()
    }

    /// Sample each focus's on-screen size once. During transport, avoid rerasterizing
    /// the same PDF every time animated scale crosses a bucket boundary.
    static func previewRasterWidths(document: NativeDocument, project: NativeProject, width: Int) -> [Int: Int] {
        guard width > 0, !project.pages.isEmpty else { return [:] }
        let format = outputSize(project: project)
        let scale = CGFloat(width) / format.width
        let end = max(0, project.frameCount - 1)
        let representative = (0...12).map { end * $0 / 12 } + [project.intro]
            + project.marks.indices.map { min(end, project.markStart($0) + project.marks[$0].move) }
        var layers = Array(repeating: LALayer(), count: project.pages.count)
        var widths: [Int: CGFloat] = [:]
        for frame in Set(representative) {
            let count = project.withCore(ratios: document.ratios) { p in
                layers.withUnsafeMutableBufferPointer { l in
                    la_scene(p, Int32(clamping: frame), l.baseAddress, Int32(clamping: l.count), nil, 0).layers
                }
            }
            for layer in layers.prefix(Int(count)) {
                let page = Int(layer.page) + 1
                widths[page] = max(widths[page] ?? 0, CGFloat(layer.rect.w) * scale)
            }
        }
        // Fit the clip's texture choices inside the document cache, allowing room for thumbnails.
        let pixelsPerPage = (120 * 1024 * 1024 / 4) / max(1, project.pages.count)
        return Dictionary(uniqueKeysWithValues: project.pages.map { page in
            let ratio = document.pageAspect(page: page)
            let demand = max(256, min(4096, widths[page] ?? CGFloat(width) * 0.32))
            let capped = max(1, Int(min(4096,sqrt(CGFloat(pixelsPerPage) * ratio))))
            return (page, min(capped, max(256, Int((demand / 256).rounded(.up)) * 256)))
        })
    }

    static func warmPreviewRaster(document: NativeDocument, widths: [Int:Int], pages: [Int]) {
        for page in pages {
            guard let width = widths[page] else { continue }
            autoreleasepool { _ = document.thumbnail(page: page, width: width) }
        }
    }

    static func export(document: NativeDocument, project: NativeProject, destination: URL,
                       control: NativeRenderControl = .init(), progress: (Double) -> Void = { _ in }) throws {
        try project.validate(pageCount: document.pageCount)
        try control.check()
        let transparent = project.background == .transparent
        let suffix = transparent ? "mov" : "mp4"
        guard destination.isFileURL, destination.pathExtension.lowercased() == suffix,
              !FileManager.default.fileExists(atPath: destination.path) else { throw NativeRenderError.destination }
        let temp = destination.deletingLastPathComponent()
            .appendingPathComponent(".LiteratureMotion-\(UUID().uuidString).\(suffix)")
        defer { try? FileManager.default.removeItem(at: temp) }
        let writer = try AVAssetWriter(outputURL: temp, fileType: transparent ? .mov : .mp4)
        let size = outputSize(project: project), width = Int(size.width), height = Int(size.height)
        let frameCount = project.frameCount
        var settings: [String: Any] = [
            AVVideoCodecKey: transparent ? AVVideoCodecType.proRes4444 : AVVideoCodecType.h264,
            AVVideoWidthKey: width, AVVideoHeightKey: height,
            // Prefer VideoToolbox hardware where available without requiring a specific GPU.
            AVVideoEncoderSpecificationKey: [kVTVideoEncoderSpecification_EnableHardwareAcceleratedVideoEncoder as String: true]
        ]
        if !transparent {
            settings[AVVideoCompressionPropertiesKey] = [
                AVVideoExpectedSourceFrameRateKey: Int(fps),
                AVVideoAverageBitRateKey: project.quality == .uhd ? 44_000_000 : 16_000_000,
                AVVideoMaxKeyFrameIntervalKey: Int(fps),
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ]
        }
        guard writer.canApply(outputSettings: settings, forMediaType: .video) else { throw NativeRenderError.codec("settings") }
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        input.expectsMediaDataInRealTime = false
        let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
            kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
            kCVPixelBufferCGImageCompatibilityKey as String: true,
            kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
        ])
        guard writer.canAdd(input) else { throw NativeRenderError.codec("track") }
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? NativeRenderError.codec("start") }
        writer.startSession(atSourceTime: .zero)
        var completed = false
        defer { if !completed && writer.status == .writing { writer.cancelWriting() } }
        guard let pool = adapter.pixelBufferPool else { throw NativeRenderError.allocation }
        let composer = Composer(document: document, project: project, size: size)
        progress(0)
        for frame in 0..<frameCount {
            try control.check()
            let deadline = DispatchTime.now().uptimeNanoseconds + 60_000_000_000
            while !input.isReadyForMoreMediaData {
                try control.check()
                guard writer.status == .writing else { throw writer.error ?? NativeRenderError.codec("frame queue") }
                guard DispatchTime.now().uptimeNanoseconds < deadline else { throw NativeRenderError.busy }
                Thread.sleep(forTimeInterval: 0.003)
            }
            try autoreleasepool {
                var buffer: CVPixelBuffer?
                guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &buffer) == kCVReturnSuccess,
                      let buffer else { throw NativeRenderError.allocation }
                try raster(buffer, composer: composer, frame: frame, width: width, height: height)
                guard adapter.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: fps)) else {
                    throw writer.error ?? NativeRenderError.codec("append frame \(frame)")
                }
            }
            progress(Double(frame + 1) / Double(frameCount) * 0.96)
        }
        writer.endSession(atSourceTime: CMTime(value: Int64(frameCount), timescale: fps))
        input.markAsFinished()
        let semaphore = DispatchSemaphore(value: 0)
        writer.finishWriting { semaphore.signal() }
        let deadline = DispatchTime.now() + 300
        while semaphore.wait(timeout: .now() + 0.05) == .timedOut {
            try control.check()
            guard DispatchTime.now() < deadline else { throw NativeRenderError.busy }
        }
        guard writer.status == .completed else { throw writer.error ?? NativeRenderError.codec("finish") }
        completed = true
        try control.check()
        try verify(temp, width: width, height: height, frames: frameCount, transparent: transparent, control: control)
        // The temp file shares the destination's volume; exclusive rename never clobbers an existing export.
        if renamex_np(temp.path, destination.path, UInt32(RENAME_EXCL)) != 0 {
            if errno == EEXIST { throw NativeRenderError.destination }
            throw NativeRenderError.codec(String(cString: strerror(errno)))
        }
        progress(1)
    }

    private static func raster(_ buffer: CVPixelBuffer, composer: Composer, frame: Int, width: Int, height: Int) throws {
        guard CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else { throw NativeRenderError.allocation }
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
            bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: nativeColorSpace,
            bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue) else {
            throw NativeRenderError.allocation
        }
        try composer.draw(context: context, frame: frame, width: width, height: height)
    }

    private static func verify(_ url: URL, width: Int, height: Int, frames: Int,
                               transparent: Bool, control: NativeRenderControl) throws {
        let asset = AVURLAsset(url: url)
        guard let track = asset.tracks(withMediaType: .video).first,
              track.naturalSize == CGSize(width: width, height: height),
              abs(track.nominalFrameRate - Float(fps)) < 0.01,
              let description = track.formatDescriptions.first else { throw NativeRenderError.verification }
        let format = description as! CMFormatDescription
        guard CMFormatDescriptionGetMediaSubType(format) ==
                (transparent ? kCMVideoCodecType_AppleProRes4444 : kCMVideoCodecType_H264),
              !transparent || CMFormatDescriptionGetExtension(format,
                extensionKey: kCMFormatDescriptionExtension_Depth) as? Int == 32 else {
            throw NativeRenderError.verification
        }
        let reader = try AVAssetReader(asset: asset)
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)
        ])
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { throw NativeRenderError.verification }
        reader.add(output)
        guard reader.startReading() else { throw NativeRenderError.verification }
        var count = 0, hasAlpha = false
        while try autoreleasepool(invoking: {
            guard let sample = output.copyNextSampleBuffer() else { return false }
            try control.check()
            let stamp = CMSampleBufferGetPresentationTimeStamp(sample)
            guard CMSampleBufferGetNumSamples(sample) == 1,
                  CMTimeCompare(stamp, CMTime(value: Int64(count), timescale: fps)) == 0,
                  let buffer = CMSampleBufferGetImageBuffer(sample),
                  CVPixelBufferGetWidth(buffer) == width,
                  CVPixelBufferGetHeight(buffer) == height else { throw NativeRenderError.verification }
            if transparent && !hasAlpha, CVPixelBufferLockBaseAddress(buffer, .readOnly) == kCVReturnSuccess {
                defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
                if let base = CVPixelBufferGetBaseAddress(buffer)?.assumingMemoryBound(to: UInt8.self) {
                    let stride = CVPixelBufferGetBytesPerRow(buffer)
                    let rows = [0, (height-1)*stride, height/2*stride]
                    let columns = [3, (width-1)*4+3, width/2*4+3]
                    for row in rows {
                        for column in columns where base[row+column] < 255 { hasAlpha = true }
                    }
                }
            }
            return true
        }) {
            count += 1
        }
        guard reader.status == .completed, count == frames, !transparent || hasAlpha else {
            throw NativeRenderError.verification
        }
    }
}

private final class Composer {
    private let document: NativeDocument
    private let project: NativeProject
    private let size: CGSize
    private var layers: [LALayer]
    private var marks: [LAPaint]

    init(document: NativeDocument, project: NativeProject, size: CGSize) {
        self.document = document; self.project = project; self.size = size
        self.layers = Array(repeating: LALayer(), count: project.pages.count)
        self.marks = Array(repeating: LAPaint(), count: project.marks.count)
    }

    func draw(context: CGContext, frame: Int, width: Int, height: Int, stableRasterWidths: [Int: Int] = [:]) throws {
        let area = CGRect(x: 0, y: 0, width: width, height: height)
        if project.background == .transparent {
            context.clear(area)
        } else {
            context.setFillColor(project.background == .light ? color(0xE9E9E5FF) : color(0x1A1C20FF))
            context.fill(area)
        }
        let scale = CGFloat(width) / size.width
        let scene = project.withCore(ratios: document.ratios) { core in
            layers.withUnsafeMutableBufferPointer { layers in
                marks.withUnsafeMutableBufferPointer { marks in
                    la_scene(core, Int32(clamping: frame), layers.baseAddress, Int32(clamping: layers.count),
                             marks.baseAddress, Int32(clamping: marks.count))
                }
            }
        }
        let visibleMarks = Dictionary(grouping: marks.prefix(max(0, Int(scene.marks))), by: \.page)
        context.interpolationQuality = .high
        for layer in layers.prefix(max(0, Int(scene.layers))) {
            let r = layer.rect
            guard r.x.isFinite, r.y.isFinite, r.w.isFinite, r.h.isFinite,
                  r.w > 0, r.h > 0 else { continue }
            let page = Int(layer.page) + 1
            let paperSize = CGSize(width: CGFloat(r.w) * scale, height: CGFloat(r.h) * scale)
            let frameRect = CGRect(x: CGFloat(r.x) * scale, y: CGFloat(height) - CGFloat(r.y) * scale - paperSize.height,
                                  width: paperSize.width, height: paperSize.height)
            let rotation = abs(CGFloat(layer.angle) * .pi / 180)
            let reach = (abs(sin(rotation)) + abs(1 - cos(rotation))) * max(paperSize.width,paperSize.height) / 2
            guard area.insetBy(dx: -(32+reach), dy: -(32+reach)).intersects(frameRect) else { continue }
            let minPixels = min(max(1, Int(paperSize.width.rounded(.up))), 4096)
            let rasterWidth = stableRasterWidths[page] ?? min(4096, Int((Double(minPixels) / 256).rounded(.up)) * 256)
            guard let image = document.thumbnail(page: page, width: rasterWidth) else {
                throw NativeRenderError.unreadablePage(page)
            }
            context.saveGState()
            context.translateBy(x: frameRect.midX, y: frameRect.midY)
            context.rotate(by: -CGFloat(layer.angle) * .pi / 180)
            context.translateBy(x: -paperSize.width/2, y: -paperSize.height/2)
            context.saveGState()
            if layer.shadow > 0 {
                context.setShadow(offset: .init(width: 0, height: -5*scale),
                    blur: CGFloat(layer.shadow)*scale, color: CGColor(gray: 0, alpha: 0.20))
            }
            context.draw(image, in: CGRect(origin: .zero, size: paperSize))
            context.restoreGState()
            let pageMarks = visibleMarks[layer.page] ?? []
            for paint in pageMarks {
                if paint.kind > 1 {
                    let mark = project.marks[Int(paint.source_index)]
                    if mark.kind == .spotlight { continue }
                    context.saveGState()
                    context.translateBy(x: 0, y: paperSize.height); context.scaleBy(x: 1,y: -1)
                    NativeAnnotationInk.draw(mark, in: context,size:paperSize,opacity:CGFloat(paint.opacity))
                    context.restoreGState()
                    continue
                }
                let normalized = paint.rect
                context.saveGState()
                context.setBlendMode(paint.kind == 0 ? .multiply : .normal)
                context.setFillColor(color(paint.color, opacity: CGFloat(paint.opacity)))
                context.fill(CGRect(x: CGFloat(normalized.x)*paperSize.width,
                    y: (1-CGFloat(normalized.y+normalized.h))*paperSize.height,
                    width: CGFloat(normalized.w)*paperSize.width, height: CGFloat(normalized.h)*paperSize.height))
                context.restoreGState()
            }
            context.restoreGState()
        }
        if let light=NativeCanvasLight.scene(project:project,layers:layers.prefix(Int(scene.layers)),paints:marks.prefix(Int(scene.marks)),sx:scale,sy:CGFloat(height)/size.height) {
            context.saveGState();context.translateBy(x:0,y:CGFloat(height));context.scaleBy(x:1,y:-1)
            light.draw(in:context,canvas:area);context.restoreGState()
        }
    }

    private func color(_ rgba: UInt32, opacity: CGFloat = 1) -> CGColor {
        CGColor(red: CGFloat((rgba>>24)&255)/255, green: CGFloat((rgba>>16)&255)/255,
            blue: CGFloat((rgba>>8)&255)/255, alpha: CGFloat(rgba&255)/255 * max(0,min(1,opacity)))
    }
}
