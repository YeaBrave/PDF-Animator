import AppKit
import CoreImage
import MetalKit
import SwiftUI

struct NativePreviewSurface {
    let document:NativeDocument
    let project:NativeProject
    let frame:Int
    let revision:Int
    let rasterWidths:[Int:Int]
}

/// Present the existing Core Image/Metal scene directly, without a GPU-to-CPU image copy per frame.
struct MetalCompositionView:NSViewRepresentable {
    let snapshot:NativePreviewSurface
    let presented:(Int)->Void
    func makeNSView(context:Context)->NativeMetalCanvas {NativeMetalCanvas()}
    func updateNSView(_ view:NativeMetalCanvas,context:Context){view.submit(snapshot,presented:presented)}
}

final class NativeMetalCanvas:MTKView,MTKViewDelegate {
    private var pending:NativePreviewSurface?
    private var onPresented:((Int)->Void)?
    private var lastFrame = -1,lastRevision = -1
    private var sceneSession:ObjectIdentifier?
    private let commandQueue:MTLCommandQueue?
    private let compositor:CIContext?
    private let slots=DispatchSemaphore(value:3)
    override var isOpaque:Bool{false}
    init(){
        let device=NativeMetalPreview.device
        commandQueue=device?.makeCommandQueue()
        compositor=device.map{CIContext(mtlDevice:$0,options:[.cacheIntermediates:false,.workingColorSpace:nativeColorSpace])}
        super.init(frame:.zero,device:device)
        colorPixelFormat = .bgra8Unorm
        framebufferOnly=false
        preferredFramesPerSecond=60
        isPaused=true;enableSetNeedsDisplay=true
        autoResizeDrawable=true
        clearColor=MTLClearColorMake(0,0,0,0)
        wantsLayer=true;layer?.isOpaque=false
        delegate=self
    }
    required init(coder:NSCoder){fatalError("init(coder:) is not used")}
    func submit(_ next:NativePreviewSurface,presented:@escaping (Int)->Void){
        onPresented=presented
        let session=ObjectIdentifier(next.document)
        guard pending?.frame != next.frame || pending?.revision != next.revision || pending?.rasterWidths != next.rasterWidths || sceneSession != session else{return}
        if sceneSession != session || pending?.rasterWidths != next.rasterWidths {lastFrame = -1;lastRevision = -1}
        sceneSession=session;pending=next
        needsDisplay=true
    }
    func mtkView(_ view:MTKView,drawableSizeWillChange size:CGSize){lastFrame = -1;needsDisplay=true}
    func draw(in view:MTKView){
        guard let next=pending,let compositor,let commandQueue,
              next.frame != lastFrame || next.revision != lastRevision else{return}
        guard slots.wait(timeout:.now()) == .success else {needsDisplay=true;return}
        guard let drawable=currentDrawable,let command=commandQueue.makeCommandBuffer() else{slots.signal();return}
        let width=max(1,drawable.texture.width),height=max(1,drawable.texture.height)
        guard let image=NativeMetalPreview.compose(document:next.document,project:next.project,frame:next.frame,
            width:width,height:height,format:NativeRenderer.outputSize(project:next.project),stableRasterWidths:next.rasterWidths) else{slots.signal();return}
        compositor.render(image,to:drawable.texture,commandBuffer:command,bounds:CGRect(x:0,y:0,width:width,height:height),colorSpace:nativeColorSpace)
        command.present(drawable)
        command.addCompletedHandler{[weak self] buffer in
            self?.slots.signal()
            guard buffer.status == .completed else{return}
            DispatchQueue.main.async{
                guard let self,self.pending?.revision==next.revision,self.sceneSession==ObjectIdentifier(next.document) else{return}
                self.onPresented?(next.frame)
            }
        }
        lastFrame=next.frame;lastRevision=next.revision
        command.commit()
    }
}
