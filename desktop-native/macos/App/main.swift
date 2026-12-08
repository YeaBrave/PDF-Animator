import AppKit
import Combine
import SwiftUI

@MainActor
final class WorkbenchDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate,NSMenuItemValidation {
    private var window: NSWindow?
    private let model = WorkbenchModel()
    private var localeObservation: AnyCancellable?
    private var themeObservation: AnyCancellable?
    private var keyMonitor: Any?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let host = NSHostingView(rootView: WorkbenchView(model: model))
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1260, height: 790),
                              styleMask: [.titled, .closable, .resizable, .miniaturizable],
                              backing: .buffered, defer: false)
        window.contentView = host
        window.title = model.t("文献动效工作台", "Literature Motion Workspace")
        window.delegate = self
        window.appearance = NSAppearance(named: model.dark ? .darkAqua : .aqua)
        window.minSize = NSSize(width: 890, height: 580)
        if ProcessInfo.processInfo.environment["PDF_ANIMATOR_NO_DRAFT"] != "1" { window.setFrameAutosaveName("PDFAnimatorNative") }
        window.center()
        window.makeKeyAndOrderFront(nil)
        self.window = window
        model.playbackWindow = window
        localeObservation = model.$language.dropFirst().sink { [weak self] _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.window?.title = self.model.t("文献动效工作台", "Literature Motion Workspace")
                self.installMenus()
            }
        }
        themeObservation = model.$dark.sink { [weak window] dark in
            window?.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
        }
        keyMonitor=NSEvent.addLocalMonitorForEvents(matching:[.keyDown,.leftMouseUp]) { [weak self] event in
            let consumed:Bool=MainActor.assumeIsolated {
                if event.type == .leftMouseUp {DispatchQueue.main.async{self?.model.endColorGesture()};return false}
                guard let self,NSApp.keyWindow===self.window,!self.isTyping,
                      event.modifierFlags.intersection([.command,.option,.control]).isEmpty else{return false}
                return (event.keyCode==51 || event.keyCode==117) && self.model.deleteSelection()
            };return consumed ? nil:event
        }
        NSApp.activate(ignoringOtherApps: true)
        let files = CommandLine.arguments.dropFirst().filter { !$0.hasPrefix("-") && FileManager.default.fileExists(atPath: $0) }
        if !files.isEmpty { model.open(files.map { URL(fileURLWithPath: $0) }) }
        else { model.restore() }
        model.checkForUpdates(automatic:true)
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        model.open(urls)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func canQuit() -> Bool {
        guard model.progress != nil else { return true }
        let alert = NSAlert()
        alert.messageText = model.t("视频仍在导出", "Export is still running")
        alert.informativeText = model.t("请先完成或取消导出，再退出工作台。", "Complete or cancel the export before quitting.")
        alert.runModal()
        return false
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool { canQuit() }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard canQuit() else { return .terminateCancel }
        model.pause()
        model.flushDraft()
        return .terminateNow
    }

    private var textEditor:NSTextView? {
        guard let text=NSApp.keyWindow?.firstResponder as? NSTextView,text.isEditable else{return nil}
        return text
    }
    private var isTyping:Bool {textEditor != nil}
    @objc private func undoAction(_ sender:Any?){if let field=textEditor{field.undoManager?.undo()}else{model.undoEdit()}}
    @objc private func redoAction(_ sender:Any?){if let field=textEditor{field.undoManager?.redo()}else{model.redoEdit()}}
    @objc private func deleteAction(_ sender:Any?){if !isTyping{_=model.deleteSelection()}}
    func validateMenuItem(_ item:NSMenuItem)->Bool {
        if item.action == #selector(undoAction(_:)){return isTyping ? (textEditor?.undoManager?.canUndo ?? false):model.editHistory.canUndo}
        if item.action == #selector(redoAction(_:)){return isTyping ? (textEditor?.undoManager?.canRedo ?? false):model.editHistory.canRedo}
        if item.action == #selector(deleteAction(_:)){return !isTyping && model.activeMark != nil}
        return true
    }
    @objc func openDocument(_ sender: Any?) { model.chooseDocument() }
    @objc func checkUpdates(_ sender:Any?){model.checkForUpdates()}

    private func menuItem(_ title: String, _ action: Selector?, _ key: String) -> NSMenuItem {
        NSMenuItem(title: title, action: action, keyEquivalent: key)
    }

    func installMenus() {
        let bar = NSMenu()
        let application = NSMenuItem()
        bar.addItem(application)
        let appMenu = NSMenu()
        application.submenu = appMenu
        appMenu.addItem(menuItem(model.t("关于文献动效工作台", "About Literature Motion Workspace"), #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""))
        let updates=menuItem(model.t("检查更新","Check for updates"),#selector(checkUpdates(_:)),"");updates.target=self
        appMenu.addItem(updates)
        appMenu.addItem(.separator())
        appMenu.addItem(menuItem(model.t("退出文献动效工作台", "Quit Literature Motion Workspace"), #selector(NSApplication.terminate(_:)), "q"))

        let file = NSMenuItem()
        bar.addItem(file)
        let fileMenu = NSMenu(title: model.t("文件", "File"))
        file.submenu = fileMenu
        let open = menuItem(model.t("导入PDF/jpeg/png/svg/", "Import PDF/jpeg/png/svg/"), #selector(openDocument(_:)), "o")
        open.target = self
        fileMenu.addItem(open)

        let edit = NSMenuItem()
        bar.addItem(edit)
        let editMenu = NSMenu(title: model.t("编辑", "Edit"))
        edit.submenu = editMenu
        let undo=menuItem(model.t("撤销","Undo"),#selector(undoAction(_:)),"z");undo.target=self;editMenu.addItem(undo)
        let redo=menuItem(model.t("重做","Redo"),#selector(redoAction(_:)),"z");redo.target=self;redo.keyEquivalentModifierMask=[.command,.shift];editMenu.addItem(redo)
        let del=menuItem(model.t("删除所选标注","Delete selected annotation"),#selector(deleteAction(_:)),"");del.target=self;editMenu.addItem(del)
        editMenu.addItem(.separator())
        for (title, action, key) in [(model.t("剪切", "Cut"), "cut:", "x"), (model.t("拷贝", "Copy"), "copy:", "c"), (model.t("粘贴", "Paste"), "paste:", "v"),
                                     (model.t("全选", "Select All"), "selectAll:", "a")] {
            editMenu.addItem(menuItem(title, NSSelectorFromString(action), key))
        }
        NSApp.mainMenu = bar
    }
}

MainActor.assumeIsolated {
    let application = NSApplication.shared
    application.setActivationPolicy(.regular)
    let delegate = WorkbenchDelegate()
    delegate.installMenus()
    application.delegate = delegate
    application.run()
    withExtendedLifetime(delegate) {}
}
