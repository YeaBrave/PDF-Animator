import AppKit
import Combine
import QuartzCore
import SwiftUI
import UniformTypeIdentifiers

@MainActor
final class PreviewPresentation: ObservableObject {
    struct Snapshot {
        var frame = 0
        var image: CGImage?
        var imageFrame: Int?
    }
    struct Lens {
        let frame: Int
        let region: CGRect?
    }
    @Published var snapshot = Snapshot()
    @Published var styleLens: Lens?
}

@MainActor
final class WorkbenchModel: ObservableObject {
    private struct Draft: Codable {
        let urls: [URL]
        let project: NativeProject
        let activePage: Int
        let frame: Int
    }

    @Published private(set) var document: NativeDocument?
    @Published var project = NativeProject() {
        willSet { if newValue != project { willEdit() } }
        didSet { projectChanged() }
    }
    let editHistory=UndoManager()
    private struct Change {
        var document:NativeDocument?;var urls:[URL];var project:NativeProject;var styles:[NativeMarkKind:NativeMark]
        var page:Int;var mark:Int?;var anchor:Int?;var tool:NativeMarkKind?;var inspect:Bool;var frame:Int
    }
    private var seed:Change?,groupRegistered=false
    private var colorTracking=false
    func startColorGesture() {
        guard NSEvent.pressedMouseButtons != 0,!colorTracking else{return}
        groupEdits(true);colorTracking=true
    }
    func endColorGesture(){if colorTracking {colorTracking=false;groupEdits(false)}}
    private func state()->Change {
        Change(document:document,urls:urls,project:project,styles:toolStyles,page:activePage,mark:activeMark,anchor:insertionAnchor,tool:drawing,inspect:inspectingPage,frame:frame)
    }
    func groupEdits(_ start:Bool) {
        if start { if seed==nil {seed=state();groupRegistered=false} }
        else {
            if let seed,groupRegistered,(seed.project != project || seed.styles != toolStyles || seed.document !== document){remember(seed)}
            seed=nil;groupRegistered=false
        }
    }
    private func willEdit() {
        guard !installing else{return}
        if seed != nil { groupRegistered=true }
        else {remember(state())}
    }
    private func remember(_ snapshot:Change) {
        let top = !editHistory.isUndoing && !editHistory.isRedoing
        if top {editHistory.beginUndoGrouping()}
        editHistory.registerUndo(withTarget:self){target in MainActor.assumeIsolated{target.applyHistory(snapshot)}}
        if top {editHistory.endUndoGrouping()}
    }
    private func applyHistory(_ change:Change) {
        remember(state());groupEdits(false);pause();saveWork?.cancel();installing=true
        if document !== change.document {sessionID=UUID()}
        document=change.document;urls=change.urls;toolStyles=change.styles;project=change.project
        activePage=change.page;activeMark=change.mark;insertionAnchor=change.anchor;drawing=change.tool;inspectingPage=change.inspect
        endFrame=max(0,project.frameCount-1);frame=min(endFrame,frame);preview.styleLens=nil
        installing=false;invalidatePreview();preview.snapshot = .init(frame:frame);requestPreview();scheduleSave()
    }
    func undoEdit(){guard !opening else{return};groupEdits(false);if editHistory.canUndo{editHistory.undo()}}
    func redoEdit(){guard !opening else{return};groupEdits(false);if editHistory.canRedo{editHistory.redo()}}
    @discardableResult func deleteSelection()->Bool {
        guard !opening, let index=activeMark,project.marks.indices.contains(index) else{return false}
        groupEdits(false);removeMark(index);return true
    }
    private(set) var frame = 0
    let preview = PreviewPresentation()
    @Published var activePage = 1 { didSet { scheduleSave() } }
    private var insertionAnchor:Int?
    @Published var activeMark: Int?
    @Published var drawing: NativeMarkKind?
    @Published private(set) var inspectingPage = false
    @Published private var toolStyles: [NativeMarkKind: NativeMark] = [:]
    private func style(for kind: NativeMarkKind) -> NativeMark {
        if var existing = toolStyles[kind] {
            if kind == .number { existing.number = nextNumber }
            return existing
        }
        var mark = NativeMark(page: 1, rect: .zero, kind: kind,
            opacity: kind == .highlight ? 0.38 : kind == .spotlight ? 0.52 : kind == .underline ? 0.85 : 1,
            thickness: 0.003, move: 90, hold: 90)
        if kind == .text { mark.text = t("文字", "Text") }
        if kind == .number { mark.number = nextNumber }
        return mark
    }
    private var nextNumber: Int { min(999_998,project.marks.compactMap(\.number).max() ?? 0) + 1 }
    @Published private(set) var playing = false
    @Published private(set) var opening = false
    @Published private(set) var progress: Double?
    @Published private(set) var result: URL?
    @Published private(set) var exportMessage: String?
    @Published var issue: String?
    @Published var language = NativeLanguage.saved {
        didSet { UserDefaults.standard.set(language.rawValue, forKey: "native-language") }
    }
    var english: Bool {
        get { language != .zh }
        set { language = newValue ? .en : .zh }
    }
    @Published var dark = UserDefaults.standard.object(forKey: "native-dark") as? Bool ?? true {
        didSet { UserDefaults.standard.set(dark, forKey: "native-dark") }
    }
    @Published var thumbZoom = (UserDefaults.standard.object(forKey: "native-thumb-zoom") as? Double).map {
        min(3, max(0.7, $0))
    } ?? 1 {
        didSet { UserDefaults.standard.set(thumbZoom, forKey: "native-thumb-zoom") }
    }

    private var urls: [URL] = []
    private var restoreProtection = false
    private var installing = false
    private(set) var sessionID = UUID()
    private var timer: Timer?
    weak var playbackWindow: NSWindow?
    private var stopDisplayLink: (() -> Void)?
    private var saveWork: DispatchWorkItem?
    private var previewInFlight = false
    private var previewPending = false
    private var previewRevision = 0
    private var previewStyleVersion = 0
    private var previewWidth = 960
    private var previewRenderedFrame = -1
    private var scrubWork: DispatchWorkItem?
    private var scrubTarget: Int?
    private var isScrubbing = false
    private var endFrame = 0
    private var exportControl: NativeRenderControl?
    private let work = DispatchQueue(label: "app.pdfanimator.preview", qos: .userInteractive)
    private let diskURL: URL?

    init() {
        editHistory.groupsByEvent=false;editHistory.levelsOfUndo=80
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
        diskURL = ProcessInfo.processInfo.environment["PDF_ANIMATOR_NO_DRAFT"] == "1" ? nil
            : directory?.appendingPathComponent("PDFAnimatorNative/last-draft.json")
    }

    var magneticHint:String { t("拖边缘调时长 · 拖片段换顺序 · 自动贴合","Drag edges to change duration · Drag clips to reorder · Auto-snap") }
    var lastFrame: Int { endFrame }
    var hasDocument: Bool { document != nil && !project.pages.isEmpty }

    func t(_ zh: String, _ en: String) -> String { language.text(zh,en) }
    func presetName(_ index: Int) -> String {
        t(NativeRenderer.presetName(index), NativeRenderer.presetName(index, english:true))
    }

    func restore() {
        guard let diskURL, FileManager.default.fileExists(atPath: diskURL.path) else { return }
        do {
            let draft = try JSONDecoder().decode(Draft.self, from: Data(contentsOf: diskURL))
            open(draft.urls, restoring: draft)
        } catch {
            restoreProtection = true
            issue = t("无法读取原生草稿，原文件已保留。", "The native draft could not be read. Its file was kept.")
        }
    }

    func chooseDocument() {
        guard !opening else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.allowedContentTypes = [.pdf, .png, .jpeg, .svg, .webP]
        panel.prompt = t("导入", "Import")
        if panel.runModal() == .OK { open(panel.urls) }
    }

    func open(_ urls: [URL]) { open(urls, restoring: nil) }

    private func open(_ sources: [URL], restoring draft: Draft?) {
        guard !opening, !sources.isEmpty else { return }
        pause()
        let priorCount = draft == nil ? document?.pageCount ?? 0 : 0
        let allURLs = priorCount > 0 ? urls + sources : sources
        opening = true
        issue = nil
        DispatchQueue.global(qos: .userInitiated).async {
            let load = Result { try NativeDocument(urls: allURLs) }
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.opening = false
                switch load {
                case let .success(document):
                    var project = draft?.project ?? (priorCount > 0 ? self.project : NativeProject())
                    let valid = Set(1...document.pageCount)
                    var seen = Set<Int>()
                    project.pages = project.pages.filter { valid.contains($0) && seen.insert($0).inserted }
                    if priorCount > 0, priorCount < document.pageCount { project.pages += Array((priorCount+1)...document.pageCount) }
                    if project.pages.isEmpty { project.pages = Array(1...document.pageCount) }
                    project.marks=project.marks.filter {project.pages.contains($0.page)}.map {m in var value=m;value.start=nil;return value}
                    let page = draft?.activePage ?? (priorCount > 0 ? self.activePage : 1)
                    if draft == nil && self.restoreProtection, let draftURL = self.diskURL {
                        // Save an untouched copy before replacing a draft that failed to open.
                        let backup = draftURL.deletingLastPathComponent().appendingPathComponent("unreadable-draft-\(UUID().uuidString).json")
                        do { try FileManager.default.copyItem(at: draftURL, to: backup) }
                        catch { self.issue = self.t("旧草稿备份失败，本次编辑不会覆盖旧草稿。", "The old draft could not be backed up. It will not be overwritten."); }
                        if FileManager.default.fileExists(atPath: backup.path) { self.restoreProtection = false }
                    }
                    self.groupEdits(false)
                    if draft != nil {self.editHistory.removeAllActions()} else if priorCount>0 {self.willEdit()}
                    self.installing = true
                    self.document = document
                    self.urls = allURLs
                    self.sessionID = UUID()
                    self.project = project
                    self.endFrame = max(0, project.frameCount - 1)
                    self.activePage = valid.contains(page) ? page : 1
                    self.activeMark = nil;self.insertionAnchor=nil
                    self.inspectingPage = false
                    self.drawing = nil
                    self.preview.styleLens = nil
                    self.frame = min(self.lastFrame, max(0, draft?.frame ?? (priorCount > 0 ? self.frame : project.intro)))
                    self.preview.snapshot = .init(frame: self.frame)
                    self.installing = false
                    self.requestPreview()
                    if draft == nil { self.scheduleSave() }
                case let .failure(error):
                    if draft != nil { self.restoreProtection = true }
                    self.issue = self.language.error(error)
                }
            }
        }
    }

    func movePage(_ page: Int, by delta: Int) {
        guard let from = project.pages.firstIndex(of: page), project.pages.indices.contains(from + delta) else { return }
        _ = movePage(page, onto:project.pages[from+delta], session:sessionID)
    }

    @discardableResult
    func movePage(_ page: Int, onto target: Int, session: UUID) -> Bool {
        guard session == sessionID, page != target,
              let from=project.pages.firstIndex(of:page), let to=project.pages.firstIndex(of:target) else { return false }
        var updated = project
        updated.pages.remove(at:from)
        updated.pages.insert(page,at:to)
        project=updated
        return true
    }

    var galleryPages: [Int] {
        guard let doc=document, doc.pageCount>0 else { return [] }
        let included=Set(project.pages)
        return project.pages + (1...doc.pageCount).filter { !included.contains($0) }
    }

    func include(_ page: Int, _ include: Bool) {
        if include {
            if !project.pages.contains(page) { project.pages.append(page) }
        } else if project.pages.contains(page), project.pages.count > 1 {
            func remove() {
                var updated = project
                updated.pages.removeAll { $0 == page }
                updated.marks.removeAll { $0.page == page }
                activeMark=nil;insertionAnchor=nil
                if activePage == page { drawing = nil }
                project = updated
            }
            if project.marks.contains(where: { $0.page == page }) {
                let alert = NSAlert()
                alert.messageText = t("移除此页及其标注？", "Remove this page and its annotations?")
                alert.informativeText = t("其余页面和镜头保持不变。", "Other pages and shots will remain unchanged.")
                alert.addButton(withTitle: t("移除", "Remove"))
                alert.addButton(withTitle: t("保留", "Keep"))
                if alert.runModal() == .alertFirstButtonReturn { remove() }
            } else { remove() }
        }
    }

    func inspectPage(_ page: Int) {
        guard let document, page > 0, page <= document.pageCount else { return }
        pause()
        preview.styleLens = nil
        activePage = page
        activeMark = nil
        insertionAnchor=nil
        if !project.pages.contains(page) { drawing = nil }
        inspectingPage = true
    }

    func returnToComposition() {
        if inspectingPage { inspectingPage = false }
        if drawing != nil { drawing = nil }
        if activeMark != nil { activeMark=nil };insertionAnchor=nil
    }

    private func visiblePage() -> Int {
        guard let doc=document, !project.pages.isEmpty else{return activePage}
        var layers=[LALayer](repeating:LALayer(),count:project.pages.count)
        let n=project.withCore(ratios:doc.ratios){ p in
            layers.withUnsafeMutableBufferPointer{ la_scene(p,Int32(clamping:frame),$0.baseAddress,Int32($0.count),nil,0).layers }
        }
        let size=NativeRenderer.outputSize(project:project)
        let center=CGPoint(x:size.width/2,y:size.height/2)
        let visible=layers.prefix(Int(n))
        let target=visible.reversed().first { l in
            let local=CGPoint(x:center.x-CGFloat(l.rect.x+l.rect.w/2),y:center.y-CGFloat(l.rect.y+l.rect.h/2))
                .applying(CGAffineTransform(rotationAngle:-CGFloat(l.angle)*(.pi/180)))
            return abs(local.x)<=CGFloat(l.rect.w/2) && abs(local.y)<=CGFloat(l.rect.h/2)
        } ?? visible.last
        return target.map{Int($0.page)+1} ?? project.pages.first ?? activePage
    }

    func switchTool(_ kind: NativeMarkKind) {
        guard hasDocument else { return }
        if inspectingPage && drawing == kind {returnToComposition();return}
        pause()
        if !inspectingPage {
            activePage=activeMark.flatMap{ project.marks.indices.contains($0) ? project.marks[$0].page : nil } ?? visiblePage()
            inspectingPage=true
        }
        guard project.pages.contains(activePage) else{return}
        drawing=kind
        if let index=activeMark, project.marks[index].kind != kind {activeMark=nil}
    }

    func addMark(_ rect: CGRect, kind: NativeMarkKind, from: CGPoint, to: CGPoint) {
        guard inspectingPage, drawing == kind, rect.width > 0, rect.height > 0,
              project.pages.contains(activePage) else { return }
        guard project.marks.count < 30 else {
            issue = t("单次最多使用30个聚焦节点", "You can use up to 30 focus shots.")
            return
        }
        var mark = style(for: kind)
        mark.page=activePage; mark.rect=rect
        mark.start=nil;mark.move=90;mark.hold=90;mark.number=nil;mark.arrowStart=nil;mark.arrowEnd=nil
        if kind == .spotlight,let mask=project.marks.first(where:{$0.page==activePage && $0.kind == .spotlight}) {
            mark.color=mask.color;mark.opacity=mask.opacity
        }
        if kind == .arrow { mark.arrowStart = from; mark.arrowEnd = to }
        if kind == .number { mark.number = nextNumber }
        var updated = project
        let at=insertionAnchor.map{min(updated.marks.count,$0+1)} ?? updated.marks.count
        updated.marks.insert(mark,at:at);project=updated;activeMark=at;insertionAnchor=at
        drawing = kind
    }

    func reorderShot(_ from:Int,to destination:Int) {
        guard project.marks.indices.contains(from),project.marks.indices.contains(destination),from != destination else{return}
        var p=project;let item=p.marks.remove(at:from);p.marks.insert(item,at:destination);project=p
        func mapped(_ i:Int?) -> Int? {
            guard let i else{return nil};if i==from{return destination}
            if from<i && i<=destination{return i-1};if destination<=i && i<from{return i+1};return i
        }
        activeMark=mapped(activeMark);insertionAnchor=mapped(insertionAnchor)
    }

    var pageIndices: [Int] {project.marks.indices.filter{project.marks[$0].page==activePage}}

    var annotationStyle: NativeMark? {
        var value:NativeMark?
        if let activeMark,project.marks.indices.contains(activeMark) {value=project.marks[activeMark]}
        else {value=drawing.map{style(for:$0)}}
        if value?.kind == .spotlight,let mask=project.marks.first(where:{$0.kind == .spotlight && $0.page==activePage}) {
            value?.color=mask.color;value?.opacity=mask.opacity
        }
        return value
    }

    func updateAnnotationStyle(_ transform: (inout NativeMark) -> Void) {
        guard var style = annotationStyle else { return }
        let before=style
        transform(&style)
        guard style != before else{return}
        var edited=project
        var changed=false
        if let activeMark,edited.marks.indices.contains(activeMark) {
            edited.marks[activeMark]=style;changed=true
        }
        if style.kind == .spotlight,style.color != before.color || style.opacity != before.opacity {
            for i in edited.marks.indices where edited.marks[i].kind == .spotlight && edited.marks[i].page==activePage {
                edited.marks[i].color=style.color;edited.marks[i].opacity=style.opacity;changed=true
            }
        }
        if changed {project=edited} else {willEdit()}
        toolStyles[style.kind] = style
    }

    func trackAnnotationStyle(_ tracking: Bool) {
        if tracking {
            guard !inspectingPage, preview.styleLens == nil, drawing == nil, let document, let activeMark,
                  project.marks.indices.contains(activeMark) else { return }
            // Keep the existing project/playhead frame. The zoom is only a viewport transform.
            pause()
            let target = frame
            let region = projectedMarker(document: document, frame: target, index: activeMark)
            preview.styleLens = .init(frame: target, region: region)
            if previewRenderedFrame != target { requestPreview() }
        } else if preview.styleLens != nil {
            preview.styleLens = nil
            requestPreview()
            scheduleSave()
        }
    }

    private func projectedMarker(document: NativeDocument, frame: Int, index: Int) -> CGRect? {
        var region = LARect()
        let visible = project.withCore(ratios: document.ratios) {
            la_marker_bounds($0, Int32(clamping: frame), Int32(clamping: index), &region) != 0
        }
        return visible ? CGRect(x: CGFloat(region.x), y: CGFloat(region.y), width: CGFloat(region.w), height: CGFloat(region.h)) : nil
    }

    func focusMark(_ index: Int) {
        guard project.marks.indices.contains(index) else { return }
        pause()
        preview.styleLens=nil
        activePage=project.marks[index].page
        activeMark=index;insertionAnchor=index
        drawing=project.marks[index].kind
        inspectingPage=true
    }

    func removeMark(_ index: Int) {
        guard project.marks.indices.contains(index) else { return }
        project.marks.remove(at:index)
        if let selected=activeMark {activeMark=selected==index ? nil : (selected>index ? selected-1:selected)}
        insertionAnchor=activeMark
    }

    func updateMark(_ index: Int, _ update: (inout NativeMark) -> Void) {
        guard project.marks.indices.contains(index) else { return }
        update(&project.marks[index])
    }

    func seek(_ frame: Int) {
        returnToComposition()
        let wasScrubbing = isScrubbing
        isScrubbing = false
        scrubWork?.cancel()
        scrubWork = nil
        scrubTarget = nil
        seekFrame(frame)
        if wasScrubbing, previewRenderedFrame != self.frame { requestPreview() }
        scheduleSave()
    }

    func scrub(_ requestedFrame: Int, final: Bool) {
        returnToComposition()
        if final { seek(requestedFrame); return }
        isScrubbing = true
        if scrubWork != nil { scrubTarget = requestedFrame; return }
        seekFrame(requestedFrame)
        let task = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.scrubWork = nil
            if let target = self.scrubTarget {
                self.scrubTarget = nil
                self.seekFrame(target)
            }
        }
        scrubWork = task
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0 / 60, execute: task)
    }

    private func seekFrame(_ requestedFrame: Int) {
        pause()
        let nextFrame = min(lastFrame, max(0, requestedFrame))
        guard nextFrame != frame else { return }
        // A pointer position does not invalidate the content generation: a completed
        // coarse frame can still be presented while the worker chases the newest seek.
        if !isScrubbing { invalidatePreview() }
        frame = nextFrame
        if preview.snapshot.frame != frame { preview.snapshot.frame = frame }
        requestPreview()
    }

    func playToggle() {
        guard hasDocument, preview.styleLens == nil else { return }
        returnToComposition()
        if playing {
            pause()
            scheduleSave()
            return
        }
        invalidatePreview()
        if frame >= lastFrame { frame = 0 }
        let initial = frame
        let start = CACurrentMediaTime()
        playing = true
        requestPreview()
        let tick: (CFTimeInterval) -> Void = { [weak self] time in
            guard let self, self.playing else { return }
            let elapsed = max(0, time - start)
            self.setFrame(initial + Int((elapsed * 60).rounded(.down)))
            if self.frame >= self.lastFrame { self.pause(); self.scheduleSave() }
        }
        if #available(macOS 14.0, *), let window = playbackWindow {
            // Bind to the display owning the actual editor window, including screen moves.
            let target = PlaybackDisplayLinkTarget(tick)
            let link = window.displayLink(target: target, selector: #selector(PlaybackDisplayLinkTarget.step(_:)))
            link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            link.add(to: .main, forMode: .common)
            stopDisplayLink = { link.invalidate(); withExtendedLifetime(target) {} }
            return
        }
        let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                if self != nil { tick(CACurrentMediaTime()) }
            }
        }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
    }

    func pause() {
        stopDisplayLink?()
        stopDisplayLink = nil
        timer?.invalidate()
        timer = nil
        let wasPlaying = playing
        playing = false
        if wasPlaying { requestPreview() }
    }

    private func setFrame(_ value: Int) {
        let value = min(lastFrame, max(0, value))
        guard frame != value else { return }
        frame = value
        requestPreview()
    }

    private func projectChanged() {
        guard !installing else { return }
        if preview.styleLens != nil {
            // A coalesced in-flight style raster remains useful at the same frame.
            previewStyleVersion &+= 1
            requestPreview()
            return
        }
        invalidatePreview()
        endFrame = max(0, project.frameCount - 1)
        let next = min(frame, lastFrame)
        if frame != next { frame = next }
        if !playing, preview.snapshot.frame != frame { preview.snapshot.frame = frame }
        requestPreview()
        scheduleSave()
    }

    func setPreviewWidth(_ width: CGFloat, backingScale: CGFloat) {
        guard width > 0, backingScale > 0 else { return }
        let format = NativeRenderer.outputSize(project: project)
        let maximum = max(1, min(3840, Int(4096 * format.width / format.height)))
        let next = min(maximum, max(256, Int((width * backingScale / 64).rounded(.up)) * 64))
        guard next != previewWidth else { return }
        previewWidth = next
        invalidatePreview()
        requestPreview()
    }

    private func invalidatePreview() {
        previewRevision &+= 1
        previewRenderedFrame = -1
    }

    private func requestPreview() {
        guard let document, !project.pages.isEmpty else { return }
        if previewInFlight { previewPending = true; return }
        previewInFlight = true
        previewPending = false
        let id = sessionID, project = project, frame = frame, width = previewWidth, revision = previewRevision
        let styleVersion = previewStyleVersion
        work.async {
            let image = NativeRenderer.preview(document: document, project: project, frame: frame, width: width)
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.previewInFlight = false
                let displayable = self.playing ? frame >= self.previewRenderedFrame
                    : (self.isScrubbing || frame == self.frame)
                let styleCurrent = self.preview.styleLens?.frame == frame || styleVersion == self.previewStyleVersion
                if self.sessionID == id, self.previewRevision == revision,
                   styleCurrent, displayable, let image {
                    self.preview.snapshot = .init(frame: self.playing ? frame : self.frame, image: image, imageFrame: frame)
                    self.previewRenderedFrame = frame
                }
                if self.previewPending { self.requestPreview() }
            }
        }
    }

    private func scheduleSave() {
        guard !installing, !restoreProtection, let diskURL, document != nil else { return }
        saveWork?.cancel()
        let draft = Draft(urls: urls, project: project, activePage: activePage, frame: frame)
        let task = DispatchWorkItem { [weak self] in self?.writeDraft(draft, to: diskURL) }
        saveWork = task
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.30, execute: task)
    }

    private func writeDraft(_ draft: Draft, to url: URL) {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(draft).write(to: url, options: .atomic)
            saveWork = nil
        } catch { issue = language.error(error) }
    }

    func flushDraft() {
        saveWork?.cancel()
        guard !restoreProtection, let diskURL, document != nil else { return }
        writeDraft(Draft(urls: urls, project: project, activePage: activePage, frame: frame), to: diskURL)
    }

    func chooseExport() {
        guard hasDocument, progress == nil, !opening, let document else { return }
        pause()
        let panel = NSSavePanel()
        panel.title=t("导出视频", "Export video")
        panel.prompt=t("导出视频", "Export video")
        let transparent = project.background == .transparent
        panel.allowedContentTypes = [transparent ? .quickTimeMovie : .mpeg4Movie]
        panel.canCreateDirectories = true
        panel.nameFieldStringValue = (document.name as NSString).deletingPathExtension + (transparent ? ".mov" : ".mp4")
        if panel.runModal() == .OK, let destination = panel.url { export(to: destination) }
    }

    func export(to destination: URL) {
        guard progress == nil, let document else { return }
        let control = NativeRenderControl()
        let project = project
        progress = 0
        issue = nil
        result = nil
        exportMessage = nil
        exportControl = control
        DispatchQueue.global(qos: .userInitiated).async {
            let outcome = Result {
                try NativeRenderer.export(document: document, project: project, destination: destination, control: control) { progress in
                    DispatchQueue.main.async { [weak self] in self?.progress = progress }
                }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.progress = nil
                self.exportControl = nil
                switch outcome {
                case .success: self.result = destination
                case .failure(NativeRenderError.cancelled):
                    self.exportMessage = self.t("已取消，工程保留，可重新导出。", "Export cancelled. Your project was kept and can be exported again.")
                case let .failure(error): self.exportMessage = self.language.error(error)
                }
            }
        }
    }

    func cancelExport() { exportControl?.cancel() }
}

@MainActor
private final class PlaybackDisplayLinkTarget: NSObject {
    let tick: (CFTimeInterval) -> Void
    init(_ tick: @escaping (CFTimeInterval) -> Void) { self.tick = tick }
    @available(macOS 14.0, *)
    @objc func step(_ link: CADisplayLink) { tick(link.targetTimestamp) }
}
