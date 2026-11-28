import AppKit
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

final class NativeDocument: @unchecked Sendable {
    private enum SourcePage {
        case pdf(CGPDFDocument, Int)
        case bitmap(CGImageSource)
        case vector(NSImage)
    }
    private final class Bitmap {
        let image: CGImage
        init(_ image: CGImage) { self.image = image }
    }
    let name: String
    let ratios: [Float]
    let urls: [URL]
    var pageCount: Int { ratios.count }
    private let contents: [SourcePage]
    private let lock = NSLock()
    private let cache = NSCache<NSString, Bitmap>()

    init(urls: [URL]) throws {
        guard let first = urls.first, urls.allSatisfy(\.isFileURL) else {
            throw NativeRenderError.invalidDocument("PDF / image")
        }
        self.name = first.deletingPathExtension().lastPathComponent
        var pages: [SourcePage] = [], aspects: [Float] = []
        for url in urls {
            let name = url.lastPathComponent
            switch url.pathExtension.lowercased() {
            case "pdf":
                guard let doc = CGPDFDocument(url as CFURL), !doc.isEncrypted || doc.isUnlocked,
                      doc.numberOfPages > 0 else { throw NativeRenderError.invalidDocument(name) }
                for index in 1...doc.numberOfPages {
                    guard let page = doc.page(at: index) else { throw NativeRenderError.unreadablePage(index) }
                    let box = page.getBoxRect(.cropBox).standardized
                    let rotated = abs(Int(page.rotationAngle)) % 180 == 90
                    aspects.append(try Self.aspect(width: rotated ? box.height : box.width, height: rotated ? box.width : box.height, name: name))
                    pages.append(.pdf(doc, index))
                }
            case "svg":
                let data = try Data(contentsOf: url, options: .mappedIfSafe)
                guard StaticSVG.accepts(data), let vector = NSImage(data: data), vector.isValid else { throw NativeRenderError.invalidDocument(name) }
                vector.cacheMode = .never
                aspects.append(try Self.aspect(width: vector.size.width, height: vector.size.height, name: name))
                pages.append(.vector(vector))
            default:
                guard let image = CGImageSourceCreateWithURL(url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
                      let type = CGImageSourceGetType(image), [UTType.png, .jpeg, .webP].contains(where: { $0.identifier == type as String }),
                      CGImageSourceGetCount(image) == 1,
                      let props = CGImageSourceCopyPropertiesAtIndex(image, 0, nil) as? [CFString: Any],
                      let w = props[kCGImagePropertyPixelWidth] as? Int, let h = props[kCGImagePropertyPixelHeight] as? Int,
                      w > 0, h > 0 else { throw NativeRenderError.invalidDocument(name) }
                let rotated = (5...8).contains(props[kCGImagePropertyOrientation] as? Int ?? 1)
                aspects.append(try Self.aspect(width: CGFloat(rotated ? h : w), height: CGFloat(rotated ? w : h), name: name))
                pages.append(.bitmap(image))
            }
        }
        self.contents = pages
        self.ratios = aspects
        self.urls = urls
        cache.totalCostLimit = 192 * 1024 * 1024
    }

    private static func aspect(width: CGFloat, height: CGFloat, name: String) throws -> Float {
        let ratio = Float(width / height)
        guard width > 0, height > 0, ratio.isFinite, ratio > 0 else {
            throw NativeRenderError.invalidDocument(name)
        }
        return ratio
    }

    func pageAspect(page: Int) -> CGFloat {
        guard page > 0, page <= pageCount else { return 1 }
        return CGFloat(ratios[page - 1])
    }

    func thumbnail(page: Int, width: Int) -> CGImage? {
        guard page > 0, page <= pageCount, width > 0 else { return nil }
        let ratio = pageAspect(page: page)
        let pixels = min(max(1, width), 4096, max(1, Int(min(4096, 4096 * ratio))))
        let height = max(1, Int(min(4096, (CGFloat(pixels) / ratio).rounded())))
        let key = "\(page)-\(pixels)" as NSString
        if let cached = cache.object(forKey: key) { return cached.image }
        lock.lock(); defer { lock.unlock() }
        if let cached = cache.object(forKey: key) { return cached.image }
        let result: CGImage?
        switch contents[page - 1] {
        case let .pdf(doc, index):
            guard let pdfPage = doc.page(at: index), let context = CGContext(
                data: nil, width: pixels, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                space: nativeColorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return nil }
            let target = CGRect(x: 0, y: 0, width: pixels, height: height)
            context.setFillColor(CGColor(gray: 1, alpha: 1))
            context.fill(target)
            let crop = pdfPage.getBoxRect(.cropBox).standardized
            let turned = abs(Int(pdfPage.rotationAngle)) % 180 == 90
            let natural = CGSize(width: turned ? crop.height : crop.width, height: turned ? crop.width : crop.height)
            // Quartz's page transform centers rather than upscales past 1×. Stretch native points to raster explicitly.
            context.scaleBy(x: target.width / natural.width, y: target.height / natural.height)
            context.concatenate(pdfPage.getDrawingTransform(.cropBox, rect: CGRect(origin: .zero, size: natural),
                                                            rotate: 0, preserveAspectRatio: true))
            context.drawPDFPage(pdfPage)
            result = context.makeImage()
        case .vector(let vector):
            guard let ctx = CGContext(data: nil, width: pixels, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                space: nativeColorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
            vector.draw(in: CGRect(x: 0, y: 0, width: pixels, height: height), from: .zero, operation: .sourceOver, fraction: 1)
            NSGraphicsContext.restoreGraphicsState()
            result = ctx.makeImage()
        case .bitmap(let image):
            result = CGImageSourceCreateThumbnailAtIndex(image, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: max(pixels, height),
                kCGImageSourceShouldCacheImmediately: true
            ] as CFDictionary)
        }
        if let result {
            cache.setObject(Bitmap(result), forKey: key, cost: result.bytesPerRow * result.height)
        }
        return result
    }
}

let nativeColorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

/// Feed only self-contained, static SVG to the system vector image decoder.
private final class StaticSVG: NSObject, XMLParserDelegate {
    private var root = false, valid = true, style: String?
    static func accepts(_ data: Data) -> Bool {
        guard let xml = String(data: data, encoding: .utf8) else { return false }
        let lower = xml.lowercased()
        guard !["<!doctype", "<!entity", "<?xml-stylesheet", "@import"].contains(where: lower.contains) else { return false }
        let delegate = StaticSVG(), parser = XMLParser(data: data)
        parser.shouldResolveExternalEntities = false; parser.delegate = delegate
        return parser.parse() && delegate.root && delegate.valid
    }
    private static func localCSS(_ value: String) -> Bool {
        if value.contains("\\") || value.contains("@import") { return false }
        let remaining = value.replacingOccurrences(of: #"url\(\s*['"]?#[a-z0-9_.:-]+['"]?\s*\)"#, with: "", options: .regularExpression)
        return !remaining.contains("url(")
    }
    func parser(_ parser: XMLParser, foundCharacters string: String) { if style != nil { style?.append(string) } }
    func parser(_ parser: XMLParser, foundCDATA data: Data) { if style != nil { style?.append(String(decoding:data,as:UTF8.self)) } }
    func parser(_ parser: XMLParser, didEndElement element: String, namespaceURI: String?, qualifiedName: String?) {
        if element.lowercased() == "style", let content = style {
            if !Self.localCSS(content.lowercased()) { valid=false;parser.abortParsing() }
            style=nil
        }
    }
    func parser(_ parser: XMLParser, didStartElement element: String, namespaceURI: String?, qualifiedName: String?,
                attributes: [String: String]) {
        let name = element.components(separatedBy: ":").last!.lowercased()
        if !root { valid = name == "svg"; root = true }
        if name == "style" { style = "" }
        if ["script", "foreignobject", "iframe", "animate", "set", "animatetransform", "animatecolor"].contains(name) { valid = false }
        for (attribute, value) in attributes {
            let key = attribute.lowercased(), v = value.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if key.hasPrefix("on") || key == "xml:base" || ((key == "href" || key.hasSuffix(":href")) && !v.hasPrefix("#")) { valid = false }
            if !Self.localCSS(v) { valid = false }
        }
        if !valid { parser.abortParsing() }
    }
}
