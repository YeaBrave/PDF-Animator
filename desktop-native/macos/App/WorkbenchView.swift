import AppKit
import SwiftUI
private struct GalleryFrames: PreferenceKey {
    static var defaultValue: [Int:CGRect] = [:]
    static func reduce(value: inout [Int:CGRect], nextValue: ()->[Int:CGRect]) { value.merge(nextValue(),uniquingKeysWith:{ _, b in b }) }
}

@MainActor
struct WorkbenchView: View {
    @State private var galleryFrames: [Int:CGRect] = [:]
    @State private var hoveringPage: Int?
    @State private var compositionZoom: CGFloat = 1
    @State private var compositionPan = CGSize.zero
    @State private var compositionSize = CGSize(width: 1, height: 1)
    @ObservedObject var model: WorkbenchModel
    @Environment(\.displayScale) private var displayScale
    private var accent: Color { model.dark ? Color(hex: 0xB8EDC2) : Color(hex: 0x285D48) }
    private var inkOnAccent: Color { model.dark ? Color(hex: 0x182B20) : Color(hex: 0xF2EEE8) }
    private var base: Color { model.dark ? Color(hex: 0x191A1B) : Color(hex: 0xDEDBD6) }
    private var panel: Color { model.dark ? Color(hex: 0x252627) : Color(hex: 0xEDEAE4) }
    private var control: Color { model.dark ? Color(hex: 0x2D2E30) : Color(hex: 0xE5E1D9) }
    private var stage: Color { model.dark ? Color(hex: 0x191A1B) : Color(hex: 0xD9D5CF) }
    private var border: Color { model.dark ? Color(hex: 0x414345) : Color(hex: 0xC5BFB7) }
    private var secondary: Color { model.dark ? Color(hex: 0xBCBEBC) : Color(hex: 0x5B5751) }
    private var mutedStroke: Color { model.dark ? Color(hex: 0x626565) : Color(hex: 0xA7A29A) }

    // The displayed composition can be inspected without touching project coordinates or the clock.
    private func panned(_ dx: CGFloat, _ dy: CGFloat) {
        guard compositionZoom > 1 else { return }
        compositionPan.width += dx
        compositionPan.height += dy
        clampCompositionPan()
    }

    private func zoomed(_ factor: CGFloat, at point: CGPoint) {
        let next = min(4, max(1, compositionZoom * factor))
        guard next != compositionZoom else { return }
        let ratio = next / compositionZoom
        let cx = point.x - compositionSize.width / 2, cy = point.y - compositionSize.height / 2
        compositionPan.width = cx - (cx - compositionPan.width) * ratio
        compositionPan.height = cy - (cy - compositionPan.height) * ratio
        compositionZoom = next
        clampCompositionPan()
    }

    private func resetCompositionView() {
        compositionZoom = 1
        compositionPan = .zero
    }

    private func clampCompositionPan() {
        let maxX = (compositionZoom - 1) * compositionSize.width / 2
        let maxY = (compositionZoom - 1) * compositionSize.height / 2
        compositionPan.width = min(maxX, max(-maxX, compositionPan.width))
        compositionPan.height = min(maxY, max(-maxY, compositionPan.height))
    }

    private func action(_ emphasis: Bool = false) -> WorkbenchButtonStyle {
        WorkbenchButtonStyle(fill: emphasis ? accent : control, text: emphasis ? inkOnAccent : .primary,
                             stroke: emphasis ? accent : mutedStroke)
    }
    private func card<T: View>(_ pane: T) -> some View {
        pane.frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(panel)
            .clipShape(RoundedRectangle(cornerRadius: 11))
            .overlay(RoundedRectangle(cornerRadius: 11).strokeBorder(border, lineWidth: 1).allowsHitTesting(false))
    }
    private var title: String { model.t("文献动效工作台", "Literature Motion Workspace") }

    var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(border).frame(height: 1)
            workspace
                .padding(10)
            if let issue = model.issue {
                Divider()
                HStack {
                    Image(systemName: "exclamationmark.circle")
                    Text(issue).frame(maxWidth: .infinity, alignment: .leading)
                    Button { model.issue = nil } label: { Image(systemName: "xmark") }
                        .buttonStyle(.plain)
                        .accessibilityLabel(model.t("关闭错误", "Dismiss error"))
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .foregroundStyle(.red)
            }
        }
        .background(base)
        .font(.system(size: 15))
        .environment(\.colorScheme, model.dark ? .dark : .light)
        .tint(accent)
    }

    @State private var leftWidth: CGFloat = 298
    @State private var rightWidth: CGFloat = 306
    @State private var timelineHeight: CGFloat = 156

    private var workspace: some View {
        GeometryReader { outer in
            let width = max(1, outer.size.width)
            let left = min(leftWidth, max(190, width - 632))
            let right = min(rightWidth, max(236, width - left - 384))
            HStack(spacing: 1) {
                card(pages).frame(width: left)
                WorkspaceHandle(vertical: true, stroke: mutedStroke, accent: accent, label: model.t("调整页序栏", "Resize page order"),
                                value: left, range: 190...max(190, width - right - 384), direction: 1) { size in
                    leftWidth = size
                } commit: { saveWorkspace() }
                GeometryReader { group in
                    let height = min(timelineHeight, max(132, group.size.height - 275))
                    VStack(spacing: 1) {
                        card(preview)
                        WorkspaceHandle(vertical: false, stroke: mutedStroke, accent: accent, label: model.t("调整时间轴", "Resize timeline"),
                                        value: height, range: 132...max(132, group.size.height - 275), direction: -1) { size in
                            timelineHeight = size
                        } commit: { saveWorkspace() }
                        card(timeline).frame(height: height)
                    }
                }
                WorkspaceHandle(vertical: true, stroke: mutedStroke, accent: accent, label: model.t("调整参数栏", "Resize controls"),
                                value: right, range: 236...max(236, width - left - 384), direction: -1) { size in
                    rightWidth = size
                } commit: { saveWorkspace() }
                card(inspector).frame(width: right)
            }
        }
        .onAppear {
            guard ProcessInfo.processInfo.environment["PDF_ANIMATOR_NO_DRAFT"] != "1" else { return }
            let saved = UserDefaults.standard.array(forKey: "native-splits-v2") as? [CGFloat] ?? []
            guard saved.count == 3, saved.allSatisfy({ $0.isFinite && (132...1500).contains($0) }) else { return }
            leftWidth = saved[0]; rightWidth = saved[1]; timelineHeight = saved[2]
        }
    }

    private func saveWorkspace() {
        guard ProcessInfo.processInfo.environment["PDF_ANIMATOR_NO_DRAFT"] != "1" else { return }
        UserDefaults.standard.set([leftWidth, rightWidth, timelineHeight], forKey: "native-splits-v2")
    }

    private var header: some View {
        HStack(spacing: 11) {
            ZStack {
                RoundedRectangle(cornerRadius: 9).fill(accent)
                if let iconURL = Bundle.main.url(forResource: "PDFAnimatorMark", withExtension: "png"),
                   let icon = NSImage(contentsOf: iconURL) {
                    Image(nsImage: icon).resizable().scaledToFit().padding(3)
                } else {
                    Image(systemName: "rectangle.on.rectangle.angled")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(model.dark ? Color.black : .white)
                }
            }
            .frame(width: 34, height: 34)
            .accessibilityHidden(true)
            Text(title).font(.system(size: 21, weight: .bold))
                .lineLimit(1).minimumScaleFactor(0.8)
                .padding(.trailing, 8)
            Picker(model.t("语言", "Language"), selection: $model.language) {
                ForEach(NativeLanguage.allCases) { language in
                    Text(language.name).tag(language)
                }
            }
            .pickerStyle(.menu)
            .labelsHidden()
            .controlSize(.regular)
            .frame(width: 118)
            .accessibilityIdentifier("workspace-language")
            Button {
                model.dark.toggle()
            } label: {
                Image(systemName: model.dark ? "lightbulb" : "lightbulb.fill")
            }
            .buttonStyle(action())
            .help(model.t("切换深浅主题", "Toggle dark and light appearance"))
            .accessibilityLabel(model.t("切换深浅主题", "Toggle dark and light appearance"))
            Spacer(minLength: 12)
            HStack(spacing: 8) {
                Text("v"+NativeAppVersion.current).font(.system(size:12,weight:.semibold,design:.monospaced))
                    .foregroundStyle(secondary).fixedSize()
                    .accessibilityIdentifier("workspace-version")
                Button(model.updateState == .checking ? model.t("正在检查…","Checking…") : model.t("检查更新","Check for updates")) {
                    model.checkForUpdates()
                }
                .buttonStyle(action())
                .disabled(model.updateState == .checking)
                .help(model.updateStatus)
                .accessibilityIdentifier("workspace-check-updates")
                if model.updateState != .idle && model.updateState != .checking {
                    Text(model.updateStatus).font(.system(size: 11)).foregroundStyle(secondary)
                        .lineLimit(1).fixedSize()
                        .accessibilityIdentifier("workspace-update-status")
                }
                if let progress = model.updateProgress {
                    Text(progress < 1 ? model.t("正在下载更新…","Downloading update…") : model.t("正在安装更新…","Installing update…"))
                        .font(.system(size:11)).foregroundStyle(secondary).fixedSize()
                } else if case .available(let release) = model.updateState {
                    Button(model.t("安装更新","Update to")+" "+release.version) {model.installUpdate()}
                        .buttonStyle(action(true))
                        .accessibilityIdentifier("workspace-download-update")
                }
            }
            .help(model.updateStatus)
            Button { NSWorkspace.shared.open(URL(string: "https://github.com/YeaBrave")!) } label: {
                HStack(spacing: 7) {
                    if let url=Bundle.main.url(forResource:"GitHubMark",withExtension:"svg"),let mark=NSImage(contentsOf:url) {
                        Image(nsImage:mark).renderingMode(.template).resizable().scaledToFit().frame(width:18,height:18)
                    } else { Image(systemName:"chevron.left.forwardslash.chevron.right") }
                    Text(model.t("开源主页", "Open source")).font(.system(size:13,weight:.semibold))
                }
            }
            .buttonStyle(action())
            .help("GitHub · https://github.com/YeaBrave")
            .accessibilityLabel(model.t("开源主页", "Open source"))
            .accessibilityIdentifier("workspace-github")
        }
        .padding(.horizontal, 17)
        .padding(.vertical, 10)
        .background(panel)
    }

    private var pages: some View {
        VStack(alignment: .leading, spacing: 0) {
            sectionTitle(model.t("页序", "Page order")) {
                Text("\(model.project.pages.count) / \(model.galleryPages.count)")
                    .foregroundStyle(.secondary).monospacedDigit()
            }
            Divider()
            HStack(spacing: 8) {
                Button { model.chooseDocument() } label: {
                    Text(model.t("导入PDF/jpeg/png/svg/", "Import PDF/jpeg/png/svg/")).frame(maxWidth: .infinity)
                }
                .buttonStyle(action(model.document == nil))
                .keyboardShortcut("o", modifiers: .command)
                .help(model.t("导入PDF/jpeg/png/svg/", "Import PDF/jpeg/png/svg/"))
            }
            .disabled(model.opening)
            .padding(12)
            ToolbarFlow(spacing:6) {
                Button(model.t("全选","Select all")) {model.selectAllPages()}
                    .accessibilityIdentifier("library-select-all")
                Button(model.t("反选","Invert selection")) {model.invertPageSelection()}
                    .accessibilityIdentifier("library-invert")
                Button(model.t("删除","Delete")) {model.removePages(model.project.pages)}
                    .disabled(model.project.pages.isEmpty)
                    .accessibilityIdentifier("library-remove-selected")
            }
            .buttonStyle(action()).font(.system(size:12,weight:.medium))
            .disabled(model.opening || !model.hasSources)
            .padding(.horizontal,12).padding(.bottom,9)
            HStack(spacing: 6) {
                Text(model.t("缩略图", "Thumbnails")).foregroundStyle(secondary)
                EditorSlider(value: $model.thumbZoom, range: 0.7...3, step: 0.05,
                             label: model.t("缩略图缩放", "Thumbnail zoom"), accent: accent, track: mutedStroke.opacity(0.48))
                    .frame(height: 25)
                Text("\(Int(model.thumbZoom * 100))%").monospacedDigit()
            }
            .font(.system(size: 13, weight: .medium))
            .padding(.horizontal, 12)
            .padding(.bottom, 11)

            if let document = model.document {
                GeometryReader { geo in
                    let minTile = min(max(88, model.thumbZoom * 120), max(40, geo.size.width - 24))
                    let column = model.thumbZoom >= 2.95 ? [GridItem(.flexible())]
                        : [GridItem(.adaptive(minimum: minTile, maximum: .infinity), spacing: 9)]
                    ScrollView {
                        LazyVGrid(columns: column, spacing: 9) {
                            ForEach(model.galleryPages, id: \.self) { page in
                                pageTile(page,document:document)
                                    .background(GeometryReader { tile in
                                        Color.clear.preference(key:GalleryFrames.self,value:[page:tile.frame(in:.named("page-gallery"))])
                                    })
                            }
                        }
                        .padding(.horizontal, 12)
                        .padding(.bottom, 12)
                    }
                    .coordinateSpace(name:"page-gallery")
                    .onPreferenceChange(GalleryFrames.self) { galleryFrames=$0 }
                }
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    Image(systemName: "doc.on.doc").font(.system(size: 19, weight: .medium)).foregroundStyle(secondary)
                    Text(model.opening
                         ? model.t("正在读取文献…", "Reading document…")
                         : model.t("导入后在此缩放、选页和调整堆叠排序。", "Import a document to choose and arrange pages."))
                        .font(.system(size: 14)).foregroundStyle(secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(11).background(control, in: RoundedRectangle(cornerRadius: 8))
                .padding(.horizontal, 12).padding(.top, 2)
                Spacer()
            }
        }
        .background(panel)
    }

    private func pageTile(_ page: Int, document: NativeDocument) -> some View {
        let selected = model.activePage == page
        let order = model.project.pages.firstIndex(of: page)
        return VStack(alignment: .leading, spacing: 0) {
            PageThumbnail(document: document, page: page)
                .aspectRatio(0.78, contentMode: .fit).frame(maxWidth:.infinity)
                .padding(3).background(stage).contentShape(Rectangle())
                .gesture(DragGesture(minimumDistance:6,coordinateSpace:.named("page-gallery"))
                    .onChanged { drag in
                        if order != nil { hoveringPage = galleryFrames.first { $0.key != page && model.project.pages.contains($0.key) && $0.value.contains(drag.location) }?.key }
                    }
                    .onEnded { drag in
                        if let to = galleryFrames.first(where:{ $0.value.contains(drag.location) })?.key {
                            _ = model.movePage(page,onto:to,session:model.sessionID)
                        }
                        hoveringPage=nil
                    }
                    .exclusively(before: TapGesture().onEnded { model.inspectPage(page) }))
                .accessibilityElement(children:.ignore).accessibilityAddTraits(.isButton)
                .accessibilityLabel(model.t("查看第\(page)页", "View page \(page)"))
                .accessibilityAction { model.inspectPage(page) }
                .help(model.t("点按查看原页；拖动缩略图调整堆叠顺序","Click to inspect; drag the thumbnail to change stack order"))
                .overlay(alignment:.topTrailing) {
                    Button {model.removePages([page])} label: {
                        Image(systemName:"xmark").font(.system(size:10,weight:.bold))
                            .frame(width:23,height:23).background(panel,in:Circle())
                            .overlay(Circle().strokeBorder(border))
                    }
                    .buttonStyle(.plain).padding(5)
                    .help(model.t("移除此资产","Remove this asset"))
                    .accessibilityLabel(model.t("移除此资产","Remove this asset")+" "+String(page))
                    .accessibilityIdentifier("library-remove-page-\(page)")
                }
            VStack(alignment: .leading, spacing: 5) {
                Text(model.t("第 \(page) 页", "Page \(page)")).font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(selected ? accent : .primary)
                    .lineLimit(1)
                HStack(spacing: 4) {
                Toggle(isOn: Binding(
                    get: { model.project.pages.contains(page) },
                    set: { model.include(page, $0) }
                )) {
                    HStack(spacing: 4) {
                        Text(model.t("堆叠排序", "Stack order")).lineLimit(1)
                        if let order {
                            Text("\(order + 1)")
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundStyle(inkOnAccent)
                                .frame(width: 19, height: 19)
                                .background(accent, in: Circle())
                                .accessibilityHidden(true)
                        }
                    }
                }
                .toggleStyle(.checkbox)
                .accessibilityLabel(order.map { model.t("堆叠排序 \($0 + 1)", "Stack order \($0 + 1)") }
                    ?? model.t("堆叠排序", "Stack order"))
                .font(.system(size: 13))
                if let order, selected {
                    Spacer(minLength: 0)
                    stackOrderButton("chevron.up", model.t("提前", "Move before"), disabled: order == 0) {
                        model.movePage(page, by: -1)
                    }
                    stackOrderButton("chevron.down", model.t("延后", "Move after"), disabled: order + 1 == model.project.pages.count) {
                        model.movePage(page, by: 1)
                    }
                }
                }
            }.padding(.horizontal, 7).padding(.vertical, 7)
        }
        .background(selected ? accent.opacity(0.12) : control)
        .clipShape(RoundedRectangle(cornerRadius: 7))
        .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(hoveringPage == page || selected ? accent : border, lineWidth: hoveringPage == page ? 3 : 1).allowsHitTesting(false))
    }

    private func stackOrderButton(_ image: String, _ label: String, disabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: image).font(.system(size: 11, weight: .semibold)) }
            .buttonStyle(.borderless)
            .disabled(disabled)
            .help(label)
            .accessibilityLabel(label)
    }

    private var preview: some View {
        VStack(spacing: 0) {
            VStack(alignment:.leading,spacing:8) {
                HStack(spacing: 10) {
                    aspectButton
                        .accessibilityIdentifier("workspace-aspect")
                    Spacer(minLength: 0)
                    if model.inspectingPage { returnToTimeline }
                }
                .frame(maxWidth:.infinity,alignment:.leading)
                Divider()
                ToolbarFlow(spacing:6) { toolSet(compact:false) }
                    .frame(maxWidth:.infinity,alignment:.leading)
                    .accessibilityIdentifier("workspace-annotation-tools")
                if let mark=model.annotationStyle,model.inspectingPage { currentToolProperties(mark) }
            }.padding(.horizontal,12).padding(.vertical,10)
            Divider()
            GeometryReader { geo in
                let size = NativeRenderer.outputSize(project: model.project)
                let aspect = max(0.1, size.width / max(1, size.height))
                let fitting = fit(aspect, in: CGSize(width: max(1, geo.size.width - 46), height: max(1, geo.size.height - 38)))
                ZStack {
                    stage
                    Canvas { context, size in
                        for x in stride(from: 11.0, to: size.width, by: 18) {
                            for y in stride(from: 11.0, to: size.height, by: 18) {
                                context.fill(Path(ellipseIn: CGRect(x: x, y: y, width: 1.3, height: 1.3)), with: .color(secondary.opacity(0.27)))
                            }
                        }
                    }.accessibilityHidden(true)
                    if let document = model.document, model.inspectingPage {
                        VStack(spacing: 4) {
                            PageAnnotationView(document: document, page: model.activePage,
                                mark: model.drawing == nil ? nil : model.annotationStyle,
                                marks: model.project.marks.filter { $0.page == model.activePage }, dark: model.dark, english: model.english, language: model.language,
                                active:model.activeMark.flatMap{ index in model.pageIndices.firstIndex(of:index) },
                                select:{ local in if model.pageIndices.indices.contains(local){model.focusMark(model.pageIndices[local])} },
                                move:{ local,mark in if model.pageIndices.indices.contains(local){
                                    model.updateMark(model.pageIndices[local]){$0.rect=mark.rect;$0.arrowStart=mark.arrowStart;$0.arrowEnd=mark.arrowEnd}
                                } },
                                add: { rect, a, b in
                                    if let kind = model.drawing { model.addMark(rect,kind:kind,from:a,to:b) }
                                }, play: model.playToggle, close: model.returnToComposition)
                                .padding(.horizontal, 12)
                            Text(model.t("拖动标注移动 · 双指平移 · 捏合缩放 · 拖动播放头返回编排", "Drag a mark to move · Two-finger pan · Pinch to zoom · Scrub to preview"))
                                .font(.system(size: 12)).foregroundStyle(secondary)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 12).padding(.bottom, 6)
                        }
                        .padding(.top, 8)
                        .background(panel)
                    } else if model.hasDocument {
                        ZStack {
                            if model.project.background == .transparent { Checkerboard(dark: model.dark) }
                            CompositionRaster(presentation: model.preview,
                                label: model.t("文献成片画布", "Document composition canvas"),
                                waiting: model.t("正在准备预览", "Preparing preview"))
                        }
                        .frame(width: fitting.width, height: fitting.height)
                        .background(GeometryReader { proxy in
                            Color.clear
                                .onAppear { compositionSize = proxy.size }
                                .onChange(of: proxy.size) { size in compositionSize = size }
                        })
                        .scaleEffect(compositionZoom)
                        .offset(compositionPan)
                        .clipped()
                        .overlay(CompositionGestureLayer(
                            onPan: panned,
                            onZoom: zoomed,
                            onReset: resetCompositionView))
                        .overlay(Rectangle().strokeBorder(mutedStroke.opacity(0.7)))
                        .shadow(color: .black.opacity(model.dark ? 0.24 : 0.14), radius: 12, y: 5)
                        .overlay(alignment: .topLeading) {
                            Text(model.t("成片", "Output") + " " + model.project.ratio.rawValue)
                                .font(.system(size: 12, weight: .medium, design: .monospaced))
                                .padding(.horizontal, 7).padding(.vertical, 4)
                                .background(panel, in: RoundedRectangle(cornerRadius: 4))
                                .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(border))
                                .padding(8).accessibilityHidden(true)
                        }
                        .task(id: "\(fitting.width.rounded()):\(displayScale):\(model.project.ratio):\(model.project.quality)") {
                            model.setPreviewWidth(fitting.width, backingScale: displayScale)
                        }
                    } else {
                        VStack(spacing: 9) {
                            Image(systemName: "doc.on.doc")
                                .font(.system(size: 23, weight: .medium)).foregroundStyle(accent)
                                .frame(width: 54, height: 54)
                                .background(panel, in: RoundedRectangle(cornerRadius: 10))
                                .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(mutedStroke))
                            Text(model.document == nil ? model.t("等待导入素材", "No media imported"):model.t("请选择要预览的页面","Select pages to preview")).font(.system(size: 19, weight: .semibold))
                            Text(model.t("从左侧选择 PDF 或图片。", "Choose a PDF or images in the sidebar."))
                                .foregroundStyle(secondary)
                        }
                    }
                    if let progress = model.progress {
                        VStack(alignment: .leading, spacing: 9) {
                            HStack {
                                Text(model.t("正在渲染视频", "Rendering video")).fontWeight(.semibold)
                                Spacer()
                                Text("\(Int(progress * 100))%").monospacedDigit()
                            }
                            ProgressView(value: progress)
                                .accessibilityLabel(model.t("导出进度", "Export progress"))
                            Button(model.t("取消导出", "Cancel export")) { model.cancelExport() }
                        }
                        .padding(13)
                        .frame(maxWidth: 300)
                        .background(panel, in: RoundedRectangle(cornerRadius: 10))
                        .shadow(radius: 10)
                    }
                }
            }
            HStack {
                Button { model.seek(0) } label: { Label(model.t("首帧", "First frame"), systemImage: "backward.end.fill") }
                    .buttonStyle(action())
                Button {
                    model.playToggle()
                } label: {
                    Label(model.playing ? model.t("暂停", "Pause") : model.t("播放", "Play"),
                          systemImage: model.playing ? "pause.fill" : "play.fill")
                }
                .buttonStyle(action())
                .keyboardShortcut(.space, modifiers: [])
                TransportTime(presentation: model.preview, lastFrame: model.lastFrame,
                              frameUnit: model.t("帧", "frames"), secondary: secondary)
            }
            .disabled(!model.hasDocument)
            .padding(.horizontal, 12).padding(.vertical, 8)
        }
        .background(panel)
    }

    private var returnToTimeline: some View {
        Button(model.t("预览", "Preview")) { model.returnToComposition() }
            .buttonStyle(action())
    }

    private var aspectButton: some View {
        WorkbenchChoice(label: model.t("画幅", "Aspect ratio"),
                        selected: model.t("画幅", "Ratio") + "  " + ratioLabel(model.project.ratio),
                        options: NativeRatio.allCases.map { ($0, ratioLabel($0)) },
                        current: model.project.ratio, style: action(true), stretches: false) {
            model.project.ratio = $0
        }
        .disabled(!model.hasDocument || model.opening)
    }

    private func toolSet(compact:Bool)->some View {
        ForEach(NativeMarkKind.allCases,id:\.self){kind in
            let label=markLabel(kind)
            Button {model.switchTool(kind)} label:{
                if compact { Image(systemName:markIcon(kind)).font(.system(size:15,weight:.medium)).frame(width:27,height:26)
                } else {Label(label,systemImage:markIcon(kind)).font(.system(size:13,weight:.semibold)).fixedSize().padding(.horizontal,7).frame(height:28)}
            }
            .buttonStyle(.plain)
            .foregroundStyle(model.drawing == kind ? inkOnAccent : .primary)
            .background(model.drawing == kind ? accent : control,in:RoundedRectangle(cornerRadius:6))
            .overlay(RoundedRectangle(cornerRadius:6).strokeBorder(model.drawing == kind ? accent : border).allowsHitTesting(false))
            .accessibilityLabel(label).help(label)
            .disabled(!model.hasDocument || (model.inspectingPage && !model.project.pages.contains(model.activePage)))
        }
    }

    @FocusState private var timelineFocused: Bool

    private var timelineHeading:some View {Text(model.t("镜头时间轴","Shot timeline")).font(.system(size:16,weight:.semibold)).fixedSize()}
    private var timelineHint:some View {Text(model.magneticHint).font(.system(size:12)).foregroundStyle(secondary).fixedSize(horizontal:true,vertical:false)}
    private var timeline: some View {
        VStack(alignment: .leading, spacing: 9) {
            ViewThatFits(in:.horizontal) {
                HStack(spacing:8) { timelineHeading;timelineHint;Spacer(minLength:4)
                    Text(model.t("\(model.project.marks.count) 条聚焦镜头","\(model.project.marks.count) focus shots"))
                        .font(.system(size:13,weight:.medium)).foregroundStyle(secondary).fixedSize() }
                HStack(spacing:8) { timelineHeading;timelineHint }
                VStack(alignment:.leading,spacing:2) {timelineHeading;timelineHint}
            }.frame(maxWidth:.infinity,alignment:.leading).help(model.magneticHint)
            GeometryReader { proxy in
                let lengths = [model.project.intro,model.project.outroLength]+model.project.marks.map{$0.move+$0.hold}
                let minFrames=max(1,lengths.min() ?? 48)
                let width=max(proxy.size.width,min(20000,CGFloat(model.project.frameCount)*68/CGFloat(minFrames)))
                let duration = max(1, model.lastFrame)
                let language = model.language
                let trackHeight = max(26, proxy.size.height - 27)
                ScrollView(.horizontal,showsIndicators:width>proxy.size.width+1) {
                ZStack(alignment:.topLeading) { VStack(spacing: 4) {
                    HStack {
                        ForEach(0..<5) { ix in
                            if ix != 0 { Spacer(minLength: 4) }
                            Text(String(format: "%.1fs", Double(duration * ix) / 240))
                                .font(.system(size: 12, weight: .medium, design: .monospaced))
                        }
                    }
                    .foregroundStyle(secondary)
                    .padding(.horizontal, 4)
                    .frame(height: 22)
                    .background(control, in: RoundedRectangle(cornerRadius: 4))
                    .overlay(alignment: .bottom) {
                        Canvas { context, size in
                            for i in 0...20 {
                                let x = size.width * CGFloat(i) / 20
                                var mark = Path()
                                mark.move(to: CGPoint(x: x, y: i.isMultiple(of: 5) ? 0 : 3))
                                mark.addLine(to: CGPoint(x: x, y: size.height))
                                context.stroke(mark, with: .color(border), lineWidth: 1)
                            }
                        }.frame(height: 6).allowsHitTesting(false)
                    }
                    .contentShape(Rectangle())
                    .gesture(scrub(width: width, duration: duration))
                    MagneticTimeline(model:model)
                        .frame(width:width,height:trackHeight)
                        .background(stage,in:RoundedRectangle(cornerRadius:5))
                        .accessibilityIdentifier("magnetic-clip-track")
                }
                if model.hasDocument {
                    TimelineNeedle(presentation: model.preview, width: width, height: proxy.size.height,
                                   duration: duration, accent: accent, language: language)
                }
                }.frame(width:width,height:proxy.size.height)
                }
            }
            .focusable(!model.project.pages.isEmpty).focused($timelineFocused)
            .onMoveCommand { direction in
                if direction == .left { model.seek(model.frame - 1) }
                else if direction == .right { model.seek(model.frame + 1) }
            }
            .accessibilityLabel(model.t("播放头位置", "Playhead position"))
            .accessibilityAdjustableAction { change in
                switch change { case .increment: model.seek(model.frame + 1); case .decrement: model.seek(model.frame - 1); @unknown default: break }
            }
        }
        .disabled(!model.hasDocument)
        .padding(.horizontal, 13).padding(.vertical, 10)
        .background(panel)
    }

    private func scrub(width: CGFloat, duration: Int) -> some Gesture {
        DragGesture(minimumDistance: 0).onChanged {
            timelineFocused = true
            model.scrub(Int(($0.location.x / max(1, width)) * CGFloat(duration)), final: false)
        }.onEnded {
            model.scrub(Int(($0.location.x / max(1, width)) * CGFloat(duration)), final: true)
        }
    }

    @State private var presetsExpanded = false
    @State private var hoveredPreset: Int?

    private var inspector: some View {
        VStack(alignment: .leading, spacing: 0) {
            sectionTitle(model.t("参数", "Controls")) { EmptyView() }
            Divider()
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if model.hasDocument {
                        presetInspector
                        Divider()
                        annotationsOnPage
                    } else {
                        Text(model.t("导入素材后可设置运镜和标注。", "Import a source to choose camera motion and edit annotations."))
                            .font(.system(size: 14)).foregroundStyle(secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
            }
            Divider()
            outputInspector
            if let file = model.result {
                Divider()
                VStack(alignment: .leading, spacing: 7) {
                    Text(model.t("视频已保存到所选位置", "Video saved to the selected location"))
                        .font(.system(size: 15, weight: .semibold)).foregroundStyle(accent)
                    Text(file.path).lineLimit(1).truncationMode(.middle).help(file.path)
                        .font(.system(size: 13)).foregroundStyle(secondary)
                    Button(model.t("在访达中显示生成文件", "Show rendered file in Finder")) {
                        NSWorkspace.shared.activateFileViewerSelecting([file])
                    }.buttonStyle(action())
                }.padding(14).frame(maxWidth: .infinity, alignment: .leading)
            } else if let exportMessage = model.exportMessage {
                Divider()
                Text(exportMessage).font(.system(size: 14, weight: .medium))
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .background(panel)
    }



    private var presetInspector: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(model.t("运镜预设", "Camera preset")).fontWeight(.semibold)
            Button { presetsExpanded.toggle(); hoveredPreset = nil } label: {
                HStack {
                    Text(model.presetName(model.project.preset)).lineLimit(1)
                    Spacer()
                    Image(systemName: presetsExpanded ? "chevron.up" : "chevron.down")
                }
            }
            .buttonStyle(action())
            .accessibilityLabel(model.t("运镜预设", "Camera preset"))
            .accessibilityValue(presetsExpanded ? model.t("已展开", "Expanded") : model.t("已折叠", "Collapsed"))
            Toggle(isOn: Binding(get: { model.project.instantFocus == true },
                                 set: { model.project.instantFocus = $0 })) {
                Text(model.t("定位即播放", "Snap to the mark")).font(.system(size: 12))
            }
            .toggleStyle(.checkbox)
            .help(model.t("镜头直接定位到标注，不再先飞行一段", "Place the camera on the mark instead of lifting into it"))
            .accessibilityIdentifier("workspace-instant-focus")
            if presetsExpanded {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 6)], spacing: 6) {
                    ForEach(0..<13, id: \.self) { index in
                        let name = model.presetName(index)
                        Button {
                            model.project.preset = index
                        } label: {
                            VStack(alignment: .leading, spacing: 5) {
                                if let document = model.document {
                                    PresetHoverPreview(document: document, pages: Array(model.project.pages.prefix(6)),
                                        preset: index, ratio: model.project.ratio, still: presetThumbnail(index), hovering: hoveredPreset == index)
                                        .frame(height: 52)
                                        .background(stage)
                                        .clipShape(RoundedRectangle(cornerRadius: 4))
                                        .accessibilityHidden(true)
                                }
                                Text(name).font(.system(size: 12, weight: .semibold))
                                    .lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                        .buttonStyle(action(model.project.preset == index))
                        .onHover { inside in
                            if inside { hoveredPreset = index }
                            else if hoveredPreset == index { hoveredPreset = nil }
                        }
                        .accessibilityLabel(name)
                        .accessibilityAddTraits(model.project.preset == index ? .isSelected : [])
                        .disabled(model.opening)
                    }
                }
            }
        }
    }

    private func presetThumbnail(_ index: Int) -> some View {
        Canvas { context, size in
            var sample = NativeProject()
            sample.pages = [1,2,3,4]
            sample.preset = index
            sample.ratio = model.project.ratio
            let format = NativeRenderer.outputSize(project: sample)
            let factor = min(size.width/format.width, size.height/format.height)
            let origin = CGPoint(x: (size.width-format.width*factor)/2, y: (size.height-format.height*factor)/2)
            var layers = [LALayer](repeating: LALayer(), count: 4)
            let frame = Int32(sample.intro)
            let count = sample.withCore(ratios: [0.707,0.707,0.707,0.707]) { project in
                layers.withUnsafeMutableBufferPointer { la_scene(project, frame, $0.baseAddress, 4, nil, 0).layers }
            }
            for (i, layer) in layers.prefix(Int(count)).enumerated() {
                let rect = layer.rect
                let paper = CGRect(x: -CGFloat(rect.w)*factor/2, y: -CGFloat(rect.h)*factor/2,
                                   width: CGFloat(rect.w)*factor, height: CGFloat(rect.h)*factor)
                var item = context
                item.translateBy(x: origin.x+(CGFloat(rect.x)+CGFloat(rect.w)/2)*factor,
                                 y: origin.y+(CGFloat(rect.y)+CGFloat(rect.h)/2)*factor)
                item.rotate(by: .degrees(Double(layer.angle)))
                let shape = Path(roundedRect: paper, cornerRadius: 1)
                item.fill(shape, with: .color(Color(hex: i+1 == count ? 0xEFE8D8 : 0xB9B4AB)))
                item.stroke(shape, with: .color(.black.opacity(0.22)), lineWidth: 0.7)
            }
        }
        .background(stage)
        .clipShape(RoundedRectangle(cornerRadius: 4))
        .accessibilityHidden(true)
    }

    private var annotationsOnPage:some View {
        VStack(alignment:.leading,spacing:6) {
            Text(model.t("本页标注","Page annotations")).font(.system(size:15,weight:.semibold))
            if model.pageIndices.isEmpty {
                Text(model.t("本页尚无标注","No annotations on this page")).font(.system(size:13)).foregroundStyle(secondary)
            }
            ForEach(model.pageIndices,id:\.self){i in
                let m=model.project.marks[i]
                HStack(spacing:6){
                    Button {model.focusMark(i)} label:{
                        Label(markLabel(m.kind)+(m.kind == .text ? " · "+(m.text ?? "") : " · \(i+1)"),systemImage:markIcon(m.kind))
                            .lineLimit(1).frame(maxWidth:.infinity,alignment:.leading)
                    }.buttonStyle(action(model.activeMark==i))
                    Button(role:.destructive){model.removeMark(i)}label:{Image(systemName:"trash")}.buttonStyle(.borderless)
                        .accessibilityLabel(model.t("删除标注","Delete annotation")+" \(i+1)")
                }
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    private func currentToolProperties(_ mark:NativeMark) -> some View {
        ToolbarFlow(spacing:6) {
            inkPicker(model.t("颜色","Color"),rgb:mark.color){$0.color=$1}
            compactRange(model.t("不透明度","Opacity"),mark.opacity*100,0...100,1,"%") { m,v in m.opacity=v/100 }
            if mark.kind.hasStroke {
                compactRange(model.t("线宽","Weight"),mark.thickness*100,0.1...1.2,0.1,"%") {m,v in m.thickness=v/100}
            }
            if mark.kind == .text {
                TextField(model.t("文字内容","Text"),text:Binding(get:{model.annotationStyle?.text ?? ""},set:{v in model.updateAnnotationStyle{$0.text=String(v.prefix(512))}}),onEditingChanged:model.groupEdits,onCommit:{model.groupEdits(false)})
                    .textFieldStyle(.roundedBorder).frame(width:104).accessibilityLabel(model.t("文字内容","Text content"))
                compactRange(model.t("字号","Font size"),Double(mark.safeFontScale)*100,25...400,5,"%"){m,v in m.fontScale=v/100}
                inkPicker(model.t("描边","Outline"),rgb:mark.strokeColor ?? 0xFFFFFF){$0.strokeColor=$1}
                compactRange(model.t("描边宽","Stroke width"),(mark.strokeWidth ?? 0)/10,0...1.2,0.1,"%"){m,v in m.strokeWidth=v*10}
            }
            if mark.kind == .spotlight {
                compactRange(model.t("羽化","Feather"),(mark.feather ?? 12)/10,0...4,0.1,"%"){m,v in m.feather=v*10}
            }
            if let idx=model.activeMark, model.project.marks.indices.contains(idx) {
                let m=model.project.marks[idx]
                compactRange(model.t("运镜","Move"),Double(m.move),48...300,1,"f"){mark,v in mark.move=Int(v)}
                compactRange(model.t("停留","Hold"),Double(m.hold),0...360,1,"f"){mark,v in mark.hold=Int(v)}
                Button {model.removeMark(idx)} label:{Image(systemName:"trash")}.buttonStyle(.borderless)
                    .accessibilityLabel(model.t("删除标注","Delete mark")).help(model.t("删除标注","Delete mark"))
            }
        }.padding(.top,3)
    }
    private func inkPicker(_ label:String,rgb:UInt32,set:@escaping(inout NativeMark,UInt32)->Void)->some View {
        ColorPicker(label,selection:Binding(get:{Color(hex:rgb)},set:{v in
            guard let c=NSColor(v).usingColorSpace(.sRGB) else{return}
            func ch(_ v:CGFloat)->UInt32 {UInt32((min(1,max(0,v))*255).rounded())}
            let value=(ch(c.redComponent)<<16)|(ch(c.greenComponent)<<8)|ch(c.blueComponent)
            model.startColorGesture();model.updateAnnotationStyle{set(&$0,value)}
        }),supportsOpacity:false).font(.system(size:12)).fixedSize()
    }
    private func compactRange(_ label:String,_ value:Double,_ bounds:ClosedRange<Double>,_ step:Double,_ suffix:String,
                              set:@escaping(inout NativeMark,Double)->Void) -> some View {
        HStack(spacing:3) {
            Text(label).font(.system(size:12))
            EditorSlider(value:Binding(get:{value},set:{v in model.updateAnnotationStyle{set(&$0,v)}}),range:bounds,step:step,
                         label:label,accent:accent,track:mutedStroke.opacity(0.48),onTracking:model.groupEdits).frame(width:61,height:22)
            Text((step >= 1 ? String(Int(value.rounded())) : String(format:"%.1f",value))+suffix)
                .font(.system(size:11,design:.monospaced)).monospacedDigit()
        }.fixedSize()
    }
    private var outputInspector: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(model.t("输出", "Output")).font(.system(size: 18, weight: .semibold))
            Group {
                VStack(alignment: .leading, spacing: 4) {
                    Text(model.t("视频质量", "Video quality")).font(.system(size: 13, weight: .semibold)).foregroundStyle(secondary)
                    WorkbenchChoice(label: model.t("视频质量", "Video quality"), selected: qualityLabel(model.project.quality),
                                    options: NativeQuality.allCases.map { ($0, qualityLabel($0)) },
                                    current: model.project.quality, style: action(), stretches: true) { model.project.quality = $0 }
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(model.t("导出背景", "Export background")).font(.system(size: 13, weight: .semibold)).foregroundStyle(secondary)
                    WorkbenchChoice(label: model.t("导出背景", "Export background"), selected: backgroundLabel(model.project.background),
                                    options: [NativeBackground.dark, .light, .transparent].map { ($0, backgroundLabel($0)) },
                                    current: model.project.background, style: action(), stretches: true) { model.project.background = $0 }
                }
            }.disabled(!model.hasDocument || model.opening)
            let size = NativeRenderer.outputSize(project: model.project)
            let format = model.project.background == .transparent ? model.t("MOV · ProRes 4444 · 透明", "MOV · ProRes 4444 · Alpha") : "MP4 · H.264"
            Text("\(format) · \(String(Int(size.width))) × \(String(Int(size.height))) · 60 fps")
                .foregroundStyle(secondary).font(.system(size: 13))
            Button { model.chooseExport() } label: {
                Text(model.t("导出视频", "Export video")).frame(maxWidth: .infinity).frame(height: 5)
            }
            .buttonStyle(action(true))
            .keyboardShortcut("e", modifiers: [.command, .shift])
            .disabled(!model.hasDocument || model.progress != nil || model.opening)
        }.padding(14)
    }

    private func qualityLabel(_ quality: NativeQuality) -> String { quality == .hd ? "1080" : "4K" }

    private func backgroundLabel(_ mode: NativeBackground) -> String {
        switch mode {
        case .transparent: return model.t("透明通道（MOV · ProRes 4444）", "Alpha channel (MOV · ProRes 4444)")
        case .light: return model.t("浅色", "Light")
        case .dark: return model.t("深色", "Dark")
        }
    }

    private func ratioLabel(_ ratio: NativeRatio) -> String {
        var copy = model.project
        copy.ratio = ratio
        let size = NativeRenderer.outputSize(project: copy)
        return "\(ratio.rawValue) · \(Int(size.width)) × \(Int(size.height))"
    }

    private func markLabel(_ kind: NativeMarkKind) -> String {
        switch kind {
        case .highlight: return model.t("高亮","Highlight")
        case .underline: return model.t("下划线","Underline")
        case .box: return model.t("选框","Box")
        case .arrow: return model.t("箭头","Arrow")
        case .text: return model.t("文字","Text")
        case .spotlight: return model.t("聚光灯","Spotlight")
        case .number: return model.t("序号","Number")
        }
    }

    private func markIcon(_ kind: NativeMarkKind) -> String {
        switch kind {
        case .highlight: return "highlighter"
        case .underline: return "underline"
        case .box: return "rectangle"
        case .arrow: return "arrow.up.right"
        case .text: return "textformat"
        case .spotlight: return "viewfinder"
        case .number: return "1.circle"
        }
    }

    private func sectionTitle<T: View>(_ title: String, @ViewBuilder suffix: () -> T) -> some View {
        HStack {
            Text(title).font(.system(size: 18, weight: .semibold))
            Spacer(minLength: 2)
            suffix().font(.system(size: 12))
        }
        .padding(.horizontal, 13).padding(.vertical, 12)
    }
}

private extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 255) / 255,
                  green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
    }
}

private struct ToolbarFlow:Layout {
    let spacing:CGFloat
    private func layout(_ width:CGFloat,_ children:Subviews)->([CGPoint],CGSize) {
        var x:CGFloat=0,y:CGFloat=0,row:CGFloat=0,used:CGFloat=0,points:[CGPoint]=[]
        for child in children {
            let s=child.sizeThatFits(.unspecified)
            if x>0 && x+s.width>width {x=0;y+=row+spacing;row=0}
            points.append(CGPoint(x:x,y:y));used=max(used,x+s.width);x+=s.width+spacing;row=max(row,s.height)
        }
        return (points,CGSize(width:used,height:y+row))
    }
    func sizeThatFits(proposal:ProposedViewSize,subviews:Subviews,cache:inout Void)->CGSize {
        layout(proposal.width ?? .infinity,subviews).1
    }
    func placeSubviews(in bounds:CGRect,proposal:ProposedViewSize,subviews:Subviews,cache:inout Void) {
        let points=layout(proposal.width ?? bounds.width,subviews).0
        for (i,child) in subviews.enumerated() {child.place(at:CGPoint(x:bounds.minX+points[i].x,y:bounds.minY+points[i].y),proposal:.unspecified)}
    }
}

private struct WorkbenchButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    @State private var hovering = false
    let fill: Color
    let text: Color
    let stroke: Color

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .lineLimit(1)
            .padding(.horizontal, 10)
            .frame(minHeight: 34)
            .padding(.vertical, 1)
            .foregroundStyle(text)
            .background(fill, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(stroke.opacity(hovering ? 1 : 0.75)).allowsHitTesting(false))
            .overlay(RoundedRectangle(cornerRadius: 8).fill(text.opacity(configuration.isPressed ? 0.14 : hovering ? 0.06 : 0)).allowsHitTesting(false))
            .contentShape(RoundedRectangle(cornerRadius: 8))
            .opacity(isEnabled ? 1 : 0.57)
            .onHover { hovering = $0 }
    }
}

private struct WorkbenchChoice<Value: Hashable>: View {
    let label: String
    let selected: String
    let options: [(Value, String)]
    let current: Value
    let style: WorkbenchButtonStyle
    let stretches: Bool
    let choose: (Value) -> Void
    @State private var show = false

    var body: some View {
        Button {
            show.toggle()
        } label: {
            HStack(spacing: 8) {
                Text(selected).lineLimit(1)
                if stretches { Spacer(minLength: 2) }
                Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
            }
        }
        .buttonStyle(style)
        .accessibilityLabel(label)
        .accessibilityValue(selected)
        .popover(isPresented: $show, arrowEdge: .bottom) {
            VStack(alignment: .leading, spacing: 3) {
                ForEach(options.indices, id: \.self) { i in
                    Button {
                        choose(options[i].0)
                        show = false
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: current == options[i].0 ? "checkmark" : "circle")
                                .opacity(current == options[i].0 ? 1 : 0.04)
                            Text(options[i].1)
                            Spacer(minLength: 4)
                        }
                        .padding(7)
                        .contentShape(Rectangle())
                        .background(current == options[i].0 ? style.stroke.opacity(0.17) : .clear,
                                    in: RoundedRectangle(cornerRadius: 5))
                    }
                    .buttonStyle(.plain)
                }
            }.padding(7).frame(minWidth: stretches ? 220 : 185)
        }
    }
}

private struct WorkspaceHandle: View {
    let vertical: Bool
    let stroke: Color
    let accent: Color
    let label: String
    let value: CGFloat
    let range: ClosedRange<CGFloat>
    let direction: CGFloat
    let resize: (CGFloat) -> Void
    let commit: () -> Void
    @State private var starting: CGFloat?
    @State private var hovering = false

    var body: some View {
        Capsule().fill(hovering || starting != nil ? accent : stroke.opacity(0.65))
            .frame(width: vertical ? 3 : 30, height: vertical ? 28 : 3)
            .frame(width: vertical ? 10 : nil, height: vertical ? nil : 10)
            .frame(maxWidth: vertical ? nil : .infinity, maxHeight: vertical ? .infinity : nil)
            .contentShape(Rectangle())
            .onHover { over in
                hovering = over
                if over { (vertical ? NSCursor.resizeLeftRight : .resizeUpDown).push() }
                else { NSCursor.pop() }
            }
            .onDisappear { if hovering { NSCursor.pop() } }
            .gesture(DragGesture(minimumDistance: 1, coordinateSpace: .global).onChanged { drag in
                if starting == nil { starting = value }
                let amount = vertical ? drag.translation.width : drag.translation.height
                resize(((starting ?? value) + direction * amount).clamped(to: range))
            }.onEnded { _ in starting = nil; commit() })
            .accessibilityLabel(label)
            .accessibilityAdjustableAction { adjust in
                switch adjust {
                case .increment: resize((value + 12).clamped(to: range))
                case .decrement: resize((value - 12).clamped(to: range))
                @unknown default: break
                }
                commit()
            }
    }
}

private func fit(_ aspect: CGFloat, in size: CGSize) -> CGSize {
    let width = min(size.width, size.height * aspect)
    return CGSize(width: width, height: width / aspect)
}

private extension Comparable {
    func clamped(to range: ClosedRange<Self>) -> Self { Swift.min(range.upperBound, Swift.max(range.lowerBound, self)) }
}

private struct PageThumbnail: View {
    let document: NativeDocument
    let page: Int
    @State private var image: CGImage?

    var body: some View {
        GeometryReader { proxy in
            let raster = min(1280, max(192, Int((proxy.size.width * 2 / 128).rounded(.up)) * 128))
            ZStack {
                if let image { Image(decorative: image, scale: 1).resizable().scaledToFit() }
                else { ProgressView().controlSize(.small) }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .task(id: "\(ObjectIdentifier(document)):\(page):\(raster)") {
                if image != nil { try? await Task.sleep(nanoseconds: 150_000_000) }
                if Task.isCancelled { return }
                let thumbnail = await Task.detached(priority: .utility) {
                    document.thumbnail(page: page, width: raster)
                }.value
                if !Task.isCancelled { image = thumbnail }
            }
        }
    }
}

private struct Checkerboard: View {
    let dark: Bool
    var body: some View {
        Canvas { context, size in
            let step = 9.0
            for row in 0..<Int((size.height / step).rounded(.up)) {
                for column in 0..<Int((size.width / step).rounded(.up)) {
                    let rectangle = CGRect(x: Double(column) * step, y: Double(row) * step, width: step, height: step)
                    context.fill(Path(rectangle), with: .color(Color(white: (row + column).isMultiple(of: 2) ? (dark ? 0.32 : 0.70) : (dark ? 0.42 : 0.80))))
                }
            }
        }.accessibilityHidden(true)
    }
}

/// The frame clock is isolated from the editor, inspector and timeline cards.
private struct CompositionRaster: View {
    @ObservedObject var presentation: PreviewPresentation
    let label: String
    let waiting: String

    var body: some View {
        let frame = presentation.snapshot
        let lens = presentation.styleLens.flatMap { $0.frame == frame.imageFrame ? $0.region : nil }
            .map(CompositionZoom.init(region:))
        GeometryReader { _ in
            if let surface=presentation.snapshot.surface {
                MetalCompositionView(snapshot:surface,presented:{presentation.presented($0)})
                    .frame(maxWidth:.infinity,maxHeight:.infinity)
                    .scaleEffect(lens?.factor ?? 1,anchor:lens.map{UnitPoint(x:$0.x,y:$0.y)} ?? .center)
            } else if let frame = presentation.snapshot.image {
                Image(decorative: frame, scale: 1).resizable().scaledToFit()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .scaleEffect(lens?.factor ?? 1, anchor: lens.map { UnitPoint(x: $0.x, y: $0.y) } ?? .center)
            }
        }
        .accessibilityRepresentation {
            let resolution = presentation.snapshot.surface != nil ? "Metal · \(presentation.snapshot.frame)" : (presentation.snapshot.image.map { "\($0.width) × \($0.height)" } ?? waiting)
            Label(resolution, systemImage: "rectangle")
                .accessibilityIdentifier("literature-composition-preview")
                .accessibilityLabel(label + " · " + resolution)
                .accessibilityValue(lens.map { "\(Int(($0.factor * 100).rounded()))%" } ?? "100%")
        }
    }
}

private struct TransportTime: View {
    @ObservedObject var presentation: PreviewPresentation
    let lastFrame: Int
    let frameUnit: String
    let secondary: Color

    var body: some View {
        let frame = presentation.snapshot.frame
        Spacer()
        Text(String(format: "%.2f / %.2f", Double(frame) / 60, Double(lastFrame) / 60))
            .font(.system(size: 15, weight: .semibold, design: .monospaced))
        Spacer()
        Text("\(frame) / \(lastFrame) " + frameUnit)
            .font(.system(size: 13, design: .monospaced)).foregroundStyle(secondary)
    }
}

private struct TimelineNeedle: View {
    @ObservedObject var presentation: PreviewPresentation
    let width: CGFloat
    let height: CGFloat
    let duration: Int
    let accent: Color
    let language: NativeLanguage

    var body: some View {
        let cursor = min(width - 7, max(7, width * CGFloat(presentation.snapshot.frame) / CGFloat(duration)))
        Path { line in
            line.addRect(CGRect(x: cursor - 1, y: 10, width: 2, height: max(0, height - 10)))
            line.move(to: CGPoint(x: cursor - 7, y: 4))
            line.addLine(to: CGPoint(x: cursor + 7, y: 4))
            line.addLine(to: CGPoint(x: cursor, y: 14))
            line.closeSubpath()
        }
        .fill(accent)
        .allowsHitTesting(false)
        .accessibilityRepresentation {
            Text(language.text("\(presentation.snapshot.frame) 帧", "Frame \(presentation.snapshot.frame)"))
            .accessibilityIdentifier("literature-playhead-f\(presentation.snapshot.frame)")
        }
    }
}
