import CoreGraphics
import CoreImage
import Foundation

/// Output-space mask; transforms only the apertures, not the dimming surface.
struct NativeCanvasLight {
    let color:UInt32
    let alpha:CGFloat
    let holes:[NativeLightWindow]
    let paper:CGRect
    let angle:CGFloat
    var topLeft:CGAffineTransform {
        CGAffineTransform(translationX:paper.midX,y:paper.midY).rotated(by:angle).translatedBy(x:-paper.width/2,y:-paper.height/2)
    }
    static func scene(project:NativeProject,layers:ArraySlice<LALayer>,paints:ArraySlice<LAPaint>,sx:CGFloat,sy:CGFloat)->Self? {
        let active=paints.filter{$0.kind==NativeMarkKind.spotlight.code && $0.presentation>0.0001}
        guard let first=active.first, let page=layers.first(where:{$0.page==first.page}),project.marks.indices.contains(Int(first.source_index)) else{return nil}
        let r=page.rect,style=project.marks[Int(first.source_index)]
        let holes=active.filter{$0.page==first.page}.map{NativeLightWindow(project.marks[Int($0.source_index)],$0.source_index==first.source_index ? 1:CGFloat($0.progress))}
        return Self(color:style.color,alpha:CGFloat(style.opacity)*CGFloat(first.presentation),holes:holes,
                    paper:CGRect(x:CGFloat(r.x)*sx,y:CGFloat(r.y)*sy,width:CGFloat(r.w)*sx,height:CGFloat(r.h)*sy),angle:CGFloat(page.angle)*(.pi/180))
    }
    func draw(in ctx:CGContext,canvas:CGRect) {
        guard alpha>0 else{return}
        ctx.saveGState();ctx.clip(to:canvas);ctx.setAlpha(alpha)
        ctx.beginTransparencyLayer(auxiliaryInfo:nil)
        ctx.setFillColor(NativeAnnotationInk.color(color));ctx.fill(canvas)
        ctx.concatenate(topLeft);ctx.setBlendMode(.destinationOut)
        for h in holes {
            ctx.setAlpha(h.strength)
            let (rect,mask)=NativeAnnotationInk.windowStamp(h,size:paper.size)
            if let mask {ctx.draw(mask,in:rect)}else{ctx.fill(rect)}
        }
        ctx.endTransparencyLayer();ctx.restoreGState()
    }
    func over(_ image:CIImage,extent:CGRect)->CIImage {
        guard alpha>0 else{return image}
        var shade=CIImage(color:CIColor(cgColor:NativeAnnotationInk.color(color))).cropped(to:extent)
        let transform=CGAffineTransform(translationX:paper.midX,y:extent.height-paper.midY).rotated(by:-angle).translatedBy(x:-paper.width/2,y:-paper.height/2)
        for h in holes {
            let (rect,mask)=NativeAnnotationInk.windowStamp(h,size:paper.size)
            let b=CGRect(x:rect.minX,y:paper.height-rect.maxY,width:rect.width,height:rect.height)
            var hole:CIImage
            if let mask {hole=CIImage(cgImage:mask).transformed(by:CGAffineTransform(scaleX:b.width/CGFloat(mask.width),y:b.height/CGFloat(mask.height))).transformed(by:CGAffineTransform(translationX:b.minX,y:b.minY))}
            else{hole=CIImage(color:.white).cropped(to:b)}
            hole=hole.transformed(by:transform).applyingFilter("CIColorMatrix",parameters:["inputAVector":CIVector(x:0,y:0,z:0,w:h.strength)])
            shade=shade.applyingFilter("CISourceOutCompositing",parameters:[kCIInputBackgroundImageKey:hole]).cropped(to:extent)
        }
        shade=shade.applyingFilter("CIColorMatrix",parameters:["inputAVector":CIVector(x:0,y:0,z:0,w:alpha)])
        return shade.composited(over:image).cropped(to:extent)
    }
}
