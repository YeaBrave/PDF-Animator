import CoreGraphics
import CoreText
import Foundation

struct NativeLightWindow {
    let rect:CGRect
    let feather:CGFloat
    let strength:CGFloat
    init(_ mark:NativeMark,_ strength:CGFloat=1) {
        rect=mark.rect;feather=CGFloat(min(40,max(0,mark.feather ?? 12)))/1000
        self.strength=min(1,max(0,strength))
    }
}

/// Input and rectangle are in the source page's top-left coordinate system.
enum NativeAnnotationInk {
    static func color(_ rgb: UInt32) -> CGColor {
        CGColor(red: CGFloat((rgb >> 16) & 255)/255, green: CGFloat((rgb >> 8) & 255)/255,
                blue: CGFloat(rgb & 255)/255, alpha: 1)
    }

    static func rect(_ r: CGRect, in size: CGSize) -> CGRect {
        CGRect(x: r.minX * size.width, y: r.minY * size.height, width: r.width * size.width, height: r.height * size.height)
    }

    static func draw(_ mark: NativeMark, in ctx: CGContext, size: CGSize, opacity: CGFloat) {
        let r = rect(mark.rect, in: size), rgb = color(mark.color)
        guard size.width > 0, size.height > 0, r.width > 0, r.height > 0 else { return }
        ctx.saveGState(); defer { ctx.restoreGState() }
        ctx.clip(to: CGRect(origin: .zero, size: size))
        ctx.setAlpha(max(0,min(1,opacity)));ctx.setFillColor(rgb);ctx.setStrokeColor(rgb)
        let line = max(0.5, CGFloat(mark.thickness) * size.height)
        ctx.setLineWidth(line);ctx.setLineCap(.round);ctx.setLineJoin(.round)
        switch mark.kind {
        case .highlight: ctx.setBlendMode(.multiply); ctx.fill(r)
        case .underline:
            let h=min(r.height,line)
            ctx.fill(CGRect(x:r.minX,y:r.maxY-h,width:r.width,height:h))
        case .box:
            let inset = min(line * 0.5, min(r.width,r.height) * 0.24)
            ctx.stroke(r.insetBy(dx: inset, dy: inset))
        case .arrow:
            let a = mark.arrowStart ?? CGPoint(x:mark.rect.minX,y:mark.rect.minY)
            let b = mark.arrowEnd ?? CGPoint(x:mark.rect.maxX,y:mark.rect.maxY)
            let start=CGPoint(x:a.x*size.width,y:a.y*size.height), end=CGPoint(x:b.x*size.width,y:b.y*size.height)
            let dx=end.x-start.x,dy=end.y-start.y,length=hypot(dx,dy)
            guard length > 0 else { return }
            let ux=dx/length,uy=dy/length
            let head=min(length * 0.55, max(4*line, min(size.width,size.height)*0.028))
            let base=CGPoint(x:end.x-ux*head,y:end.y-uy*head)
            ctx.move(to:start);ctx.addLine(to:base);ctx.strokePath();ctx.move(to:end)
            ctx.addLine(to:CGPoint(x:base.x-uy*head*0.47,y:base.y+ux*head*0.47))
            ctx.addLine(to:CGPoint(x:base.x+uy*head*0.47,y:base.y-ux*head*0.47));ctx.closePath();ctx.fillPath()
        case .spotlight: break // Composited once in canvas space, not inside the paper.
        case .number:
            let d = min(r.width,r.height)
            let circle=CGRect(x:r.midX-d/2,y:r.midY-d/2,width:d,height:d)
            ctx.fillEllipse(in:circle)
            let c=rgb.components ?? [0,0,0,1]
            let white = 0.2126*c[0]+0.7152*c[1]+0.0722*c[2] < 0.57
            text(String(mark.number ?? 1), in:circle.insetBy(dx:d*0.12,dy:d*0.14), ink:CGColor(gray:white ? 1 : 0.08,alpha:1), centered:true, ctx:ctx)
        case .text:
            text(mark.text ?? "Text", in:r, ink:rgb, centered:false,ctx:ctx,scale:mark.safeFontScale,outline:color(mark.strokeColor ?? 0xFFFFFF),weight:mark.safeStrokeWidth*size.height)
        }
    }

    private static func text(_ value: String, in box: CGRect, ink: CGColor, centered: Bool, ctx: CGContext,scale:CGFloat=1,outline:CGColor?=nil,weight:CGFloat=0) {
        guard !value.isEmpty, box.width > 0, box.height > 0 else { return }
        // Core Text uses its own y-up baseline, independent of the canvas/AppKit flip.
        let attr = NSMutableAttributedString(string: value, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName("HelveticaNeue-Medium" as CFString, 128, nil),
            NSAttributedString.Key(kCTForegroundColorAttributeName as String): ink])
        var line=CTLineCreateWithAttributedString(attr)
        var a:CGFloat=0,d:CGFloat=0
        let w=CGFloat(CTLineGetTypographicBounds(line,&a,&d,nil)),h=a+d
        guard h>0, w>0 else { return }
        let s=min(box.width/w,box.height/h)*scale
        if weight>0, let outline {
            attr.addAttributes([NSAttributedString.Key(kCTStrokeColorAttributeName as String):outline, NSAttributedString.Key(kCTStrokeWidthAttributeName as String):-100*weight/(128*s)],range:NSRange(location:0,length:attr.length))
            line=CTLineCreateWithAttributedString(attr)
        }
        ctx.translateBy(x:centered ? box.midX-w*s/2 : box.minX,y:box.midY+(a-d)*s/2)
        ctx.scaleBy(x:s,y:-s);ctx.textMatrix = .identity;ctx.textPosition = .zero;CTLineDraw(line,ctx)
    }

    // The same separable smoothstep mask is sampled by Quartz, Core Image and the page editor.
    static func windowStamp(_ light:NativeLightWindow,size:CGSize) -> (CGRect,CGImage?) {
        let box=rect(light.rect,in:size), f=light.feather*size.height
        guard f>0 else{return (box,nil)}
        let bounds=box.insetBy(dx:-f,dy:-f)
        // Cache by aperture shape, not the animated camera scale or reveal progress.
        let scale=512/max(bounds.width,bounds.height)
        let w=max(2,Int((bounds.width*scale).rounded())), h=max(2,Int((bounds.height*scale).rounded()))
        let fx=max(0.5,f*CGFloat(w)/bounds.width),fy=max(0.5,f*CGFloat(h)/bounds.height)
        let k="feather:\(w):\(h):\(Int(fx*32)):\(Int(fy*32))" as NSString
        if let mask=cache.object(forKey:k){return (bounds,mask)}
        func smooth(_ v:CGFloat) -> CGFloat {let x=min(1,max(0,v));return x*x*(3-2*x)}
        let xx=(0..<w).map{smooth(min(CGFloat($0)+0.5,CGFloat(w-$0)-0.5)/(2*fx))}
        let yy=(0..<h).map{smooth(min(CGFloat($0)+0.5,CGFloat(h-$0)-0.5)/(2*fy))}
        var bytes=[UInt8](repeating:0,count:w*h*4)
        for y in 0..<h { for x in 0..<w { let a=UInt8((xx[x]*yy[y]*255).rounded()),i=4*(y*w+x);bytes[i]=a;bytes[i+1]=a;bytes[i+2]=a;bytes[i+3]=a } }
        guard let provider=CGDataProvider(data:Data(bytes) as CFData),let mask=CGImage(width:w,height:h,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:w*4,space:nativeColorSpace,bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.premultipliedLast.rawValue),provider:provider,decode:nil,shouldInterpolate:true,intent:.defaultIntent) else{return (box,nil)}
        cache.setObject(mask,forKey:k,cost:w*h*4)
        return (bounds,mask)
    }

    private static let cache: NSCache<NSString,CGImage> = {
        let c=NSCache<NSString,CGImage>();c.totalCostLimit=72*1024*1024;return c
    }()
    /// Metal composites this native vector mask above the paper, scaled with the layer transform.
    static func texture(_ mark: NativeMark, width: Int, height: Int) -> CGImage? {
        let w=max(1,min(4096,width)),h=max(1,min(4096,height))
        let key="\(mark.kind.rawValue)|\(mark.rect)|\(mark.color)|\(mark.thickness)|\(mark.text ?? "")|\(mark.safeFontScale)|\(mark.strokeWidth ?? 0)|\(mark.strokeColor ?? 0xFFFFFF)|\(mark.number ?? 0)|\(String(describing:mark.arrowStart))|\(String(describing:mark.arrowEnd))|\(w)x\(h)" as NSString
        if let image=cache.object(forKey:key) { return image }
        guard let ctx=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:nativeColorSpace,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue) else {return nil}
        ctx.translateBy(x:0,y:CGFloat(h));ctx.scaleBy(x:1,y:-1)
        draw(mark,in:ctx,size:CGSize(width:w,height:h),opacity:1)
        guard let image=ctx.makeImage() else {return nil}
        cache.setObject(image,forKey:key,cost:image.bytesPerRow*image.height)
        return image
    }
}
