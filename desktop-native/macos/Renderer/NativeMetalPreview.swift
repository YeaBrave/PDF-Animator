import CoreImage
import CoreGraphics
import Metal

/// A native off-screen Metal frame compositor for the ordinary workbench preview.
enum NativeMetalPreview {
    static let device = MTLCreateSystemDefaultDevice()
    private static let context = device.map {
        CIContext(mtlDevice: $0, options: [.cacheIntermediates: false, .workingColorSpace: nativeColorSpace])
    }
    static var available: Bool { context != nil }
    static func render(document: NativeDocument, project: NativeProject, frame: Int, width: Int, height: Int, format: CGSize,
                       stableRasterWidths: [Int: Int] = [:]) -> CGImage? {
        guard let context, let image=compose(document:document,project:project,frame:frame,width:width,height:height,format:format,stableRasterWidths:stableRasterWidths) else{return nil}
        return context.createCGImage(image,from:CGRect(x:0,y:0,width:width,height:height),format:.RGBA8,colorSpace:nativeColorSpace)
    }

    static func compose(document:NativeDocument,project:NativeProject,frame:Int,width:Int,height:Int,format:CGSize,
                        stableRasterWidths:[Int:Int]) -> CIImage? {
        guard !project.pages.isEmpty else{return nil}
        let extent = CGRect(x: 0, y: 0, width: width, height: height)
        let sx = CGFloat(width) / format.width, sy = CGFloat(height) / format.height
        var layers = [LALayer](repeating: LALayer(), count: project.pages.count)
        var paints = [LAPaint](repeating: LAPaint(), count: project.marks.count)
        let scene = project.withCore(ratios: document.ratios) { p in
            layers.withUnsafeMutableBufferPointer { l in
                paints.withUnsafeMutableBufferPointer { m in
                    la_scene(p, Int32(clamping: frame), l.baseAddress, Int32(clamping: l.count), m.baseAddress, Int32(clamping: m.count))
                }
            }
        }
        let media = Dictionary(grouping: paints.prefix(Int(scene.marks)), by: \.page)
        let fill: CIColor
        switch project.background {
        case .transparent: fill = CIColor(red: 0, green: 0, blue: 0, alpha: 0)
        case .dark: fill = CIColor(red: 26/255, green: 28/255, blue: 32/255)
        case .light: fill = CIColor(red: 233/255, green: 233/255, blue: 229/255)
        }
        var combined = CIImage(color: fill).cropped(to: extent)
        for layer in layers.prefix(Int(scene.layers)) {
            let r = layer.rect
            let w = CGFloat(r.w)*sx, h = CGFloat(r.h)*sy
            guard w.isFinite, h.isFinite, w>0, h>0 else { continue }
            let rect = CGRect(x: CGFloat(r.x)*sx, y: CGFloat(height)-CGFloat(r.y)*sy-h, width: w, height: h)
            let reach=max(w,h)*abs(sin(CGFloat(layer.angle)*(.pi/180)))
            guard extent.insetBy(dx: -reach-32, dy: -reach-32).intersects(rect) else { continue }
            let page = Int(layer.page)+1
            let pixels = stableRasterWidths[page] ?? min(4096, Int((w/256).rounded(.up))*256)
            guard let paper = document.thumbnail(page: page, width: max(1,pixels)) else { return nil }
            var item = CIImage(cgImage: paper).transformed(by: CGAffineTransform(scaleX: w/CGFloat(paper.width), y: h/CGFloat(paper.height)))
            let pageMarks = media[layer.page] ?? []
            for paint in pageMarks {
                if paint.kind > 1 {
                    let mark = project.marks[Int(paint.source_index)]
                    if mark.kind == .spotlight { continue }
                    guard let mask = NativeAnnotationInk.texture(mark, width:paper.width,height:paper.height) else {return nil}
                    let overlay=CIImage(cgImage:mask).transformed(by:CGAffineTransform(scaleX:w/CGFloat(mask.width),y:h/CGFloat(mask.height)))
                        .applyingFilter("CIColorMatrix",parameters:["inputAVector":CIVector(x:0,y:0,z:0,w:CGFloat(paint.opacity))])
                    item=overlay.composited(over:item)
                    continue
                }
                let mark = paint.rect, rgba = paint.color
                let tint = CIColor(red: CGFloat((rgba>>24)&255)/255, green: CGFloat((rgba>>16)&255)/255,
                                   blue: CGFloat((rgba>>8)&255)/255, alpha: CGFloat(rgba&255)/255*CGFloat(paint.opacity))
                let shape = CGRect(x: CGFloat(mark.x)*w, y: (1-CGFloat(mark.y+mark.h))*h,
                                   width: CGFloat(mark.w)*w, height: CGFloat(mark.h)*h)
                let overlay = CIImage(color: tint).cropped(to: shape)
                item = paint.kind == 0
                    ? overlay.applyingFilter("CIMultiplyBlendMode", parameters: [kCIInputBackgroundImageKey: item])
                    : overlay.composited(over: item)
            }
            let transform = CGAffineTransform(translationX: rect.midX,y: rect.midY)
                .rotated(by: -CGFloat(layer.angle)*(.pi/180)).translatedBy(x: -w/2,y: -h/2)
            let surface = item.transformed(by: transform)
            if layer.shadow>0 {
                let sigma=min(40,max(1,CGFloat(layer.shadow)*sx/2))
                if let mask=NativePreviewShadow.image(ratio:w/h,relativeBlur:sigma/w) {
                    let shadow=mask.transformed(by:CGAffineTransform(scaleX:w/256,y:h/min(2048,256/(w/h))))
                        .transformed(by:transform).transformed(by:CGAffineTransform(translationX:0,y:-5*sx))
                    combined=shadow.composited(over:combined).cropped(to:extent)
                }
            }
            combined = surface.composited(over: combined).cropped(to: extent)
        }
        if let light=NativeCanvasLight.scene(project:project,layers:layers.prefix(Int(scene.layers)),paints:paints.prefix(Int(scene.marks)),sx:sx,sy:sy) {
            combined=light.over(combined,extent:extent)
        }
        return combined
    }
}
