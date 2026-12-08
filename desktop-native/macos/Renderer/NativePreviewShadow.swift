import CoreGraphics
import CoreImage
import Foundation

/// Cache the soft paper silhouette; moving paper geometry must not re-run a page-size blur every frame.
enum NativePreviewShadow {
    private final class Stamp {
        let image:CGImage,bounds:CGRect
        init(_ image:CGImage,_ bounds:CGRect){self.image=image;self.bounds=bounds}
    }
    private static let cache:NSCache<NSString,Stamp> = {
        let c=NSCache<NSString,Stamp>();c.totalCostLimit=16*1024*1024;return c
    }()
    private static let lock=NSLock()
    private static let context=CIContext(options:[.cacheIntermediates:false,.workingColorSpace:nativeColorSpace])
    static func image(ratio:CGFloat,relativeBlur:CGFloat)->CIImage? {
        guard ratio>0,ratio.isFinite,relativeBlur.isFinite else{return nil}
        let q=max(1,Int((relativeBlur*2048).rounded())),a=Int((ratio*4096).rounded())
        let key="\(a):\(q)" as NSString
        lock.lock();defer{lock.unlock()}
        let value:Stamp
        if let cached=cache.object(forKey:key){value=cached}
        else{
            let w:CGFloat=256,h=max(1,min(2048,w/ratio)),sigma=CGFloat(q)/2048*w,pad=ceil(sigma*3)
            let bounds=CGRect(x:-pad,y:-pad,width:w+2*pad,height:h+2*pad).integral
            let fill=CIImage(color:CIColor(red:0,green:0,blue:0,alpha:0.20)).cropped(to:CGRect(x:0,y:0,width:w,height:h))
                .applyingGaussianBlur(sigma:Double(sigma)).cropped(to:bounds)
            guard let cg=context.createCGImage(fill,from:bounds,format:.RGBA8,colorSpace:nativeColorSpace) else{return nil}
            value=Stamp(cg,bounds);cache.setObject(value,forKey:key,cost:cg.bytesPerRow*cg.height)
        }
        return CIImage(cgImage:value.image).transformed(by:CGAffineTransform(translationX:value.bounds.minX,y:value.bounds.minY))
    }
}
