import AppKit
import SwiftUI

struct MagneticTimeline: NSViewRepresentable {
    @ObservedObject var model:WorkbenchModel
    func makeNSView(context:Context)->MagneticTrack{ MagneticTrack() }
    func updateNSView(_ view:MagneticTrack,context:Context){view.configure(model)}
}

@MainActor private final class TrackAction:NSAccessibilityElement {
    var liveFrame:(()->CGRect)?
    var press:(()->Void)?
    override func accessibilityFrame()->CGRect {liveFrame?() ?? super.accessibilityFrame()}
    override func accessibilityPerformPress()->Bool {press?();return press != nil}
}

@MainActor final class MagneticTrack:NSView {
    private struct Clip {
        let kind:NativeProject.Segment;let first:Int;let length:Int
        let header:String;let label:String
        var end:Int {first+length}
    }
    private enum Hit {case left,right,center}
    private struct Drag {
        let segment:NativeProject.Segment,hit:Hit,base:NativeProject
        let start:CGFloat,scale:CGFloat
        var shift:CGFloat=0
        var slot:Int?
    }
    private weak var model:WorkbenchModel?
    private var clips:[Clip]=[], drag:Drag?, hover:(Int,Hit)?
    private var units=1,tracking:NSTrackingArea?
    private var scrollClock:Timer?,pointerInWindow=CGPoint.zero
    override var isFlipped:Bool{true}
    override var acceptsFirstResponder:Bool{true}
    override func acceptsFirstMouse(for event:NSEvent?)->Bool{true}

    func configure(_ m:WorkbenchModel) {
        model=m;toolTip=m.magneticHint;setAccessibilityHelp(m.magneticHint);let p=m.project;units=max(1,p.frameCount)
        clips=[];guard m.hasDocument else {needsDisplay=true;return}
        var start=p.intro
        clips.append(.init(kind:.intro,first:0,length:start,header:m.t("文献堆叠","Document stack"),label:m.t("入场","Entrance")))
        for (i,mark) in p.marks.enumerated() {
            let d=mark.move+mark.hold
            clips.append(.init(kind:.shot(i),first:start,length:d,header:page(mark.page,m),label:name(mark.kind,m)))
            start+=d
        }
        clips.append(.init(kind:.outro,first:start,length:max(1,units-start),header:m.t("编排结束","Sequence"),label:m.t("离场","Exit")))
        setAccessibilityElement(true);setAccessibilityRole(.group);setAccessibilityLabel(m.t("磁性片段轨","Magnetic clip track"));refreshAX();needsDisplay=true;window?.invalidateCursorRects(for:self)
    }
    private static let zhNumbers:NumberFormatter = {
        let f=NumberFormatter();f.locale=Locale(identifier:"zh_CN");f.numberStyle = .spellOut;return f
    }()
    private func page(_ n:Int,_ m:WorkbenchModel)->String {
        let number=Self.zhNumbers.string(from:NSNumber(value:n)) ?? String(n)
        return m.t("第"+number+"页","Page \(n)")
    }
    private func name(_ k:NativeMarkKind,_ m:WorkbenchModel)->String {
        switch k {
        case .highlight:return m.t("高亮效果","Highlight")
        case .underline:return m.t("下划线效果","Underline")
        case .box:return m.t("选框效果","Box")
        case .arrow:return m.t("箭头效果","Arrow")
        case .text:return m.t("文字效果","Text")
        case .spotlight:return m.t("聚光灯效果","Spotlight")
        case .number:return m.t("序号效果","Number")
        }
    }
    private func box(_ clip:Clip)->CGRect {
        CGRect(x:bounds.width*CGFloat(clip.first)/CGFloat(units),y:1,width:max(1,bounds.width*CGFloat(clip.length)/CGFloat(units)),height:max(2,bounds.height-2))
    }
    private func locate(_ p:CGPoint)->(Int,Hit)? {
        guard bounds.contains(p),let i=clips.firstIndex(where:{box($0).minX<=p.x && p.x<box($0).maxX}) else{return nil}
        let r=box(clips[i]),edge=min(8,max(2,r.width/4))
        return(i,p.x<r.minX+edge ? .left:p.x>=r.maxX-edge ? .right:.center)
    }
    private func numbers(_ r:CGRect,toScreen:Bool=false)->CGRect {
        guard toScreen,let window else{return r};return window.convertToScreen(convert(r,to:nil))
    }
    private func refreshAX() {
        guard let m=model else{return}
        var nodes:[Any]=[]
        for c in clips {
            let r=box(c),title=c.header+" · "+c.label
            for hit in [Hit.center,.left,.right] {
                let e=TrackAction();e.setAccessibilityRole(.button);e.setAccessibilityParent(self)
                let w=min(8,max(2,r.width/4))
                let target=hit == .center ? r.insetBy(dx:w,dy:0):CGRect(x:hit == .left ? r.minX:r.maxX-w,y:r.minY,width:w,height:r.height)
                e.liveFrame={ [weak self] in self?.numbers(target,toScreen:true) ?? .zero }
                e.setAccessibilityLabel(title+(hit == .center ? "" : " · "+(hit == .left ? m.t("左边缘","Left edge"):m.t("右边缘","Right edge"))))
                e.press={ [weak self] in self?.select(c.kind) }
                nodes.append(e)
            }
        }
        setAccessibilityChildren(nodes)
    }
    override func layout(){super.layout();refreshAX();needsDisplay=true}
    override func viewDidMoveToWindow() {
        NotificationCenter.default.removeObserver(self,name:NSWindow.didResignKeyNotification,object:nil)
        super.viewDidMoveToWindow()
        if let window {NotificationCenter.default.addObserver(self,selector:#selector(blur),name:NSWindow.didResignKeyNotification,object:window)} else {cancel()}
        refreshAX()
    }
    @objc private func blur(){cancel()}
    override func updateTrackingAreas(){
        if let tracking{removeTrackingArea(tracking)}
        let t=NSTrackingArea(rect:.zero,options:[.inVisibleRect,.activeInKeyWindow,.mouseMoved,.mouseEnteredAndExited,.cursorUpdate],owner:self)
        tracking=t;addTrackingArea(t);super.updateTrackingAreas()
    }
    private func point(_ e:NSEvent)->CGPoint{convert(e.locationInWindow,from:nil)}
    private func cursor(_ hit:Hit?) -> NSCursor {
        switch hit{case .left:return .resizeLeft;case .right:return .resizeRight;case .center:return drag == nil ? .openHand:.closedHand;case nil:return .arrow}
    }
    override func resetCursorRects(){
        for c in clips {
            let r=box(c),w=min(8,max(2,r.width/4))
            addCursorRect(r.insetBy(dx:w,dy:0),cursor:.openHand)
            addCursorRect(CGRect(x:r.minX,y:r.minY,width:w,height:r.height),cursor:.resizeLeft)
            addCursorRect(CGRect(x:r.maxX-w,y:r.minY,width:w,height:r.height),cursor:.resizeRight)
        }
    }
    override func mouseMoved(with e:NSEvent){hover=locate(point(e));cursor(drag?.hit ?? hover?.1).set();needsDisplay=true}
    override func cursorUpdate(with e:NSEvent){mouseMoved(with:e)}
    override func mouseExited(with e:NSEvent){if drag==nil{hover=nil;NSCursor.arrow.set();needsDisplay=true}}
    private func select(_ k:NativeProject.Segment){
        guard let m=model else{return}
        switch k {case .shot(let i):m.focusMark(i);case .intro:if let p=m.project.pages.first{m.inspectPage(p)}
        case .outro:if let p=m.project.pages.last{m.inspectPage(p)}}
    }
    override func mouseDown(with e:NSEvent){
        guard let m=model,let (i,h)=locate(point(e)) else{return}
        window?.makeFirstResponder(self);let c=clips[i]
        select(c.kind);m.pause()
        pointerInWindow=e.locationInWindow
        drag=Drag(segment:c.kind,hit:h,base:m.project,start:point(e).x,scale:CGFloat(units)/max(1,bounds.width))
        if h != .center {m.groupEdits(true)}
        let clock=Timer(timeInterval:1/45,repeats:true){[weak self]_ in MainActor.assumeIsolated{self?.edgeScroll()}}
        RunLoop.main.add(clock,forMode:.common);scrollClock=clock
        cursor(h).set();needsDisplay=true
    }
    private func edgeScroll() {
        guard drag != nil,let scroll=enclosingScrollView else{return}
        let clip=scroll.contentView,r=clip.bounds,point=clip.convert(pointerInWindow,from:nil),edge=min(40,r.width/5)
        guard point.y>=r.minY-32,point.y<=r.maxY+32 else{return}
        let unit=point.x<r.minX+edge ? -min(1,(r.minX+edge-point.x)/edge):(point.x>r.maxX-edge ? min(1,(point.x-r.maxX+edge)/edge):0)
        let x=min(max(0,(scroll.documentView?.bounds.width ?? r.width)-r.width),max(0,r.minX+unit*20))
        guard abs(x-r.minX)>0.5 else{return}
        clip.scroll(to:CGPoint(x:x,y:r.minY));scroll.reflectScrolledClipView(clip)
        updateDrag(at:convert(pointerInWindow,from:nil))
    }
    override func mouseDragged(with e:NSEvent){
        pointerInWindow=e.locationInWindow;updateDrag(at:point(e))
    }
    private func updateDrag(at position:CGPoint){
        guard var d=drag,let m=model else{return}
        d.shift=position.x-d.start
        if d.hit == .center,case let .shot(from)=d.segment,abs(d.shift)>3 {
            let x=position.x
            d.slot=clips.filter{c in if case let .shot(i)=c.kind{return i != from && x>box(c).midX};return false}.count
        } else if d.hit != .center {
            var p=d.base;p.resize(d.segment,left:d.hit == .left,delta:Int((d.shift*d.scale).rounded()))
            if p.frameCount<=18000,p != m.project {m.project=p}
        }
        drag=d;needsDisplay=true
    }
    override func mouseUp(with e:NSEvent){
        guard let d=drag,let m=model else{return}
        mouseDragged(with:e)
        if d.hit == .center,case let .shot(from)=d.segment,let to=drag?.slot {m.reorderShot(from,to:to)}
        if d.hit != .center {m.groupEdits(false)}
        scrollClock?.invalidate();scrollClock=nil;drag=nil;mouseMoved(with:e)
    }
    private func cancel() {
        if let d=drag,d.hit != .center,let m=model {m.project=d.base;m.groupEdits(false)}
        scrollClock?.invalidate();scrollClock=nil;drag=nil;needsDisplay=true
    }
    override func keyDown(with e:NSEvent) {
        if e.keyCode==53,drag != nil{cancel();return}
        if e.keyCode==123 || e.keyCode==124 {if let m=model{m.seek(m.frame+(e.keyCode==123 ? -1:1))};return}
        super.keyDown(with:e)
    }
    override func draw(_ dirty:NSRect){
        guard let m=model else{return};let dark=m.dark
        func col(_ d:UInt32,_ l:UInt32)->NSColor {let v=dark ? d:l;return NSColor(srgbRed:CGFloat(v>>16)/255,green:CGFloat((v>>8)&255)/255,blue:CGFloat(v&255)/255,alpha:1)}
        for (i,c) in clips.enumerated() {
            let r=box(c).insetBy(dx:0.8,dy:1);guard r.width>0,r.intersects(dirty) else{continue}
            let fill:NSColor,ink:NSColor,selected:Bool
            switch c.kind {
            case .intro:fill=col(0x423B59,0xE3D9EF);ink=col(0xEADFFF,0x49315D);selected=false
            case .outro:fill=col(0x284744,0xCCE3D8);ink=col(0xDEF4EB,0x31584B);selected=false
            case let .shot(n):
                guard m.project.marks.indices.contains(n) else{continue}
                if m.project.marks[n].kind == .highlight {fill=col(0x594829,0xEDDAA3);ink=col(0xFFF0BB,0x5B421C)}
                else{fill=col(0x503B4E,0xE3D3DE);ink=col(0xF9E8F2,0x57394C)}
                selected=m.activeMark==n
            }
            let shape=NSBezierPath(roundedRect:r,xRadius:4,yRadius:4)
            fill.setFill();shape.fill();(selected ? col(0xB8EDC2,0x276E55):ink.withAlphaComponent(0.45)).setStroke();shape.lineWidth=selected ? 2:1;shape.stroke()
            let paragraph=NSMutableParagraphStyle();paragraph.lineBreakMode = .byTruncatingTail
            let f=min(13,max(10,(r.height-6)/2.7)),lh=f+3
            let x=r.minX+6,w=max(0,r.width-12),y=r.midY-lh
            (c.header as NSString).draw(in:CGRect(x:x,y:y,width:w,height:lh),withAttributes:[.font:NSFont.systemFont(ofSize:f-1,weight:.medium),.foregroundColor:ink.withAlphaComponent(0.84),.paragraphStyle:paragraph])
            (c.label as NSString).draw(in:CGRect(x:x,y:y+lh,width:w,height:lh+1),withAttributes:[.font:NSFont.systemFont(ofSize:f,weight:.semibold),.foregroundColor:ink,.paragraphStyle:paragraph])
            if let h=hover,h.0==i,h.1 != .center || drag?.hit == h.1 {
                if h.1 != .center { col(0xCAEDD4,0x28654F).setFill()
                    CGRect(x:h.1 == .left ? r.minX:r.maxX-3,y:r.minY+3,width:3,height:max(0,r.height-6)).fill()}
            }
        }
        if let d=drag,case let .shot(from)=d.segment,let slot=d.slot,slot != from {
            let remaining=clips.filter{if case let .shot(i)=$0.kind{return i != from};return false}
            let x=slot>=remaining.count ? remaining.last.map{box($0).maxX} ?? 0:box(remaining[slot]).minX
            col(0xBBF2CD,0x1E7650).setFill();CGRect(x:x-1.5,y:0,width:3,height:bounds.height).fill()
        }
    }
}
