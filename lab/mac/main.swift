import AppKit
import Carbon
import ServiceManagement
import SwiftUI

// The child is owned by this app. Only the two fixed course addresses open in a browser.
@MainActor
final class Lab: NSObject, NSApplicationDelegate, NSWindowDelegate, ObservableObject {
    @Published var state = "starting"
    @Published var login = SMAppService.mainApp.status
    @Published var checkedAt = ""
    @Published var installMessage = ""
    @Published var cancellable = false
    @Published var update = Update() { didSet { if update != oldValue { showUpdate() } } }
    @Published var updated = CommandLine.arguments.contains("--updated")
    private var child: Process?
    private var commands: Pipe?
    private var messages = Data()
    private var quitting = false
    private var confirmed = false
    private var leaving = false
    private var byHand = false
    private var wanted = false
    private var item: NSStatusItem!
    private let news = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    private let newsLine = NSMenuItem.separator()
    private let ask = NSMenuItem(title: "Проверить обновления", action: #selector(checkUpdate), keyEquivalent: "")
    private let dot = NSView(frame: .zero)
    private var window: NSWindow!
    private let course = "http://127.0.0.1:58618/#/"

    func applicationDidFinishLaunching(_ notification: Notification) {
        let event = NSAppleEventManager.shared().currentAppleEvent
        let loginStart = event?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = NSImage(systemSymbolName: "terminal", accessibilityDescription: "DAYMAYR Lab")
        item.button?.toolTip = "DAYMAYR Lab"
        let menu = NSMenu()
        func add(_ title: String, _ selector: Selector, _ key: String = "") {
            menu.addItem(withTitle: title, action: selector, keyEquivalent: key).target = self
        }
        news.target = self
        news.isHidden = true
        newsLine.isHidden = true
        menu.addItem(news)
        menu.addItem(newsLine)
        add("DAYMAYR Lab…", #selector(show))
        menu.addItem(.separator())
        add("Открыть курс", #selector(openCourse))
        add("Мой сервер", #selector(openDesk))
        menu.addItem(.separator())
        ask.target = self
        menu.addItem(ask)
        add("Завершить DAYMAYR Lab", #selector(quit), "q")
        item.menu = menu
        if let button = item.button {
            dot.wantsLayer = true
            dot.layer?.backgroundColor = NSColor.systemOrange.cgColor
            dot.layer?.cornerRadius = 3.5
            dot.frame = NSRect(x: button.bounds.maxX - 9, y: button.isFlipped ? 3 : button.bounds.maxY - 10, width: 7, height: 7)
            dot.autoresizingMask = [.minXMargin]
            dot.isHidden = true
            button.addSubview(dot)
        }

        let panel = NSWindow(contentViewController: NSHostingController(rootView: Panel(lab: self)))
        panel.delegate = self
        panel.title = "DAYMAYR Lab"
        panel.styleMask = [.titled, .closable, .fullSizeContentView]
        panel.titlebarAppearsTransparent = true
        panel.titleVisibility = .hidden
        panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false
        panel.appearance = NSAppearance(named: .darkAqua)
        panel.center()
        window = panel
        // This accessory app has no standard Window menu to handle ⌘W.
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak panel] event in
            if let panel, panel.isKeyWindow, event.keyCode == kVK_ANSI_W,
               event.modifierFlags.intersection([.command, .option, .control, .shift]) == .command {
                panel.performClose(nil)
                return nil
            }
            return event
        }
        check()
        if !loginStart { show() }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        show()
        return true
    }

    // The button on the course page. The link carries one word and nothing else:
    // what to download, from where and with which checksum is decided here, as always.
    func application(_ application: NSApplication, open urls: [URL]) {
        guard urls.contains(where: { $0.absoluteString == "daymayr-lab://update" }) else { return }
        wanted = true
        show()
        pursue()
    }

    // Goes on to the restart by itself. Before the course has started there is nobody to ask yet.
    private func pursue() {
        guard wanted, hasCourse else { return }
        switch update.step {
        case .none, .fresh, .offline: checkUpdate()
        case .available, .failed: wanted = false; startUpdate()
        case .ready: wanted = false; restart()
        case .loading, .blocked, .swapping: wanted = false
        case .checking: break
        }
    }

    func windowWillClose(_ notification: Notification) {
        updated = false
        // A copy opened directly inside the disk image must let the installed one launch.
        if state == "image" { quit() }
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        login = SMAppService.mainApp.status
        if hasCourse && state != "installing" { send("status") }
    }

    @objc func show() {
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    var hasCourse: Bool { child?.isRunning == true && state != "starting" }
    @objc func openCourse() { open(course) }
    @objc func openDesk() { open(course + "?laboratory=1") }
    private func open(_ url: String) {
        guard hasCourse else { show(); return }
        if NSWorkspace.shared.open(URL(string: url)!) { window.orderOut(nil); updated = false }
        else { alert("Браузер не открылся", "Открой \(url) в своём браузере.") }
    }

    func toggleLogin() {
        do {
            switch SMAppService.mainApp.status {
            case .enabled: try SMAppService.mainApp.unregister()
            case .requiresApproval: SMAppService.openSystemSettingsLoginItems()
            default: try SMAppService.mainApp.register()
            }
        } catch {
            alert("Не удалось изменить автозапуск", "Проверь, что DAYMAYR Lab в папке «Программы». Можно запускать вручную.")
        }
        login = SMAppService.mainApp.status
    }

    func installVirtualBox() {
        guard hasCourse, state == "virtualbox" else { return }
        state = "installing"
        installMessage = "Подключаюсь к Oracle…"
        cancellable = true
        send("install-virtualbox")
    }

    func cancelDownload() {
        guard state == "installing", cancellable else { return }
        cancellable = false
        send("cancel-download")
    }

    // The menu item and the dot repeat what the window says.
    private func showUpdate() {
        switch update.step {
        case .blocked:
            news.title = "Как обновить до \(update.version)…"
            news.action = #selector(show)
        case .available, .failed:
            news.title = "Обновить до \(update.version)…"
            news.action = #selector(startUpdate)
        case .loading:
            news.title = "Скачиваю \(update.version)…"
            news.action = nil
        case .ready:
            news.title = "Перезапустить и обновить"
            news.action = #selector(restart)
        case .none, .checking, .fresh, .offline, .swapping:
            break
        }
        news.isHidden = update.idle || update.step == .checking || update.step == .swapping
        ask.isHidden = !news.isHidden
        newsLine.isHidden = news.isHidden
        dot.isHidden = !update.waits
        item?.button?.setAccessibilityLabel(update.waits ? "DAYMAYR Lab, вышла версия \(update.version)" : "DAYMAYR Lab")
    }

    @objc func checkUpdate() {
        show()
        guard hasCourse, update.idle else { return }
        update.step = .checking
        send("check-update")
    }

    @objc func startUpdate() {
        show()
        guard hasCourse, state != "installing", [.available, .failed].contains(update.step) else { return }
        guard Swap.possible(Bundle.main.bundleURL) else { update.step = .blocked; return }
        update.done = 0
        update.step = .loading
        send("update")
    }

    func copyCommand() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString("curl -fsSL https://cyberobarg.ru/install | sh", forType: .string)
    }

    func cancelUpdate() { send("cancel-update") }

    @objc func restart() { leave(byHand: true) }

    private func leave(byHand: Bool) {
        guard hasCourse, state != "installing", update.step == .ready, !leaving, !quitting else { return }
        self.byHand = byHand
        leaving = true
        send("leave")
    }

    private func receive(update value: [String: Any], _ kind: String) {
        if kind == "ask" {
            guard leaving else { return }
            leaving = false
            let names = (value["terminals"] as? [String] ?? []).joined(separator: ", ")
            let dialog = NSAlert()
            dialog.messageText = "Перезапустить Lab сейчас?"
            dialog.informativeText = names.isEmpty ? "Учебный звонок прервётся. Сам сервер продолжит работать." :
                "В уроке открыт терминал \(names), он отключится. Сохрани файл, если редактируешь. Сам сервер продолжит работать."
            dialog.addButton(withTitle: "Перезапустить")
            dialog.addButton(withTitle: "Потом, когда выйду")
            NSApp.activate(ignoringOtherApps: true)
            if dialog.runModal() == .alertFirstButtonReturn, hasCourse {
                leaving = true
                send("leave-now")
            }
            return
        }
        if kind == "fresh" || kind == "offline" {
            wanted = false
            if update.step == .checking { update.step = kind == "fresh" ? .fresh : .offline }
            return
        }
        guard let version = value["version"] as? String else { return }
        var next = update
        next.version = version
        next.note = (value["notes"] as? [String])?.first ?? next.note
        next.bytes = value["bytes"] as? Int ?? next.bytes
        next.done = value["done"] as? Int ?? next.done
        next.space = value["space"] as? Bool == true
        next.app = value["app"] as? String ?? ""
        let steps: [String: Update.Step] = ["available": .available, "loading": .loading, "ready": .ready, "failed": .failed]
        // The copy that is about to take its place must stay the one described here.
        guard let step = steps[kind], !(leaving && step == .available) else { return }
        next.step = step
        update = next
        // The learner has already asked for this version, so the restart follows by itself.
        if step == .ready, value["asked"] as? Bool == true { leave(byHand: false) } else { pursue() }
    }

    // The course has stopped. Either the new version is in place, or the old one starts again.
    private func replaceSelf() -> Bool {
        let done = Swap.replace(Bundle.main.bundleURL, with: URL(fileURLWithPath: update.app), version: update.version)
        if !done { update.step = .blocked }
        return done
    }

    private func finishRestart() {
        leaving = false
        guard replaceSelf() else { check(); show(); return }
        update.step = .swapping
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            Swap.reopen(Bundle.main.bundleURL)
            NSApp.terminate(nil)
        }
    }

    func check() {
        if child?.isRunning == true { send("status"); return }
        guard let resources = Bundle.main.resourceURL else { state = "broken"; return }
        // Running from a disk image would leave the app dependent on that volume.
        if (try? resources.resourceValues(forKeys: [.volumeIsReadOnlyKey]).volumeIsReadOnly) == true {
            state = "image"
            return
        }
        state = "starting"
        let process = Process(), input = Pipe(), output = Pipe()
        process.executableURL = resources.appendingPathComponent("../Helpers/node").standardizedFileURL
        process.arguments = [resources.appendingPathComponent("lab/pilot/course.mjs").path, "--desktop"]
        process.currentDirectoryURL = resources
        var env = ProcessInfo.processInfo.environment.filter {
            ["HOME", "USER", "LOGNAME", "TMPDIR", "LANG", "LC_CTYPE"].contains($0.key)
        }
        env["PATH"] = "/usr/bin:/bin:/usr/sbin:/sbin"
        process.environment = env
        process.standardInput = input
        process.standardOutput = output
        process.standardError = FileHandle.nullDevice
        messages.removeAll()
        output.fileHandleForReading.readabilityHandler = { [weak self, weak process] reader in
            let data = reader.availableData
            if data.isEmpty { reader.readabilityHandler = nil; return }
            DispatchQueue.main.async { [weak self, weak process] in
                guard let self, let process, self.child === process else { return }
                self.receive(data)
            }
        }
        process.terminationHandler = { [weak self] task in
            DispatchQueue.main.async {
                guard let self, self.child === task else { return }
                self.child = nil
                self.commands = nil
                if self.leaving && task.terminationStatus == 0 {
                    self.finishRestart()
                } else if self.quitting && task.terminationStatus == 0 {
                    if self.update.step == .ready { _ = self.replaceSelf() }
                    NSApp.reply(toApplicationShouldTerminate: true)
                } else {
                    self.leaving = false
                    if self.quitting { self.cancelExit() }
                    self.state = task.terminationStatus == 2 ? "occupied" : "broken"
                    self.show()
                }
            }
        }
        do {
            try process.run()
            child = process
            commands = input
            send("status")
        } catch {
            output.fileHandleForReading.readabilityHandler = nil
            state = "broken"
        }
    }

    private func send(_ line: String) {
        do { try commands?.fileHandleForWriting.write(contentsOf: Data((line + "\n").utf8)) }
        catch { if quitting { cancelExit() }; state = "broken" }
    }

    private func receive(_ data: Data) {
        messages.append(data)
        while let end = messages.firstIndex(of: 10) {
            let frame = messages.prefix(upTo: end)
            messages.removeSubrange(...end)
            guard let value = try? JSONSerialization.jsonObject(with: frame) as? [String: Any] else { continue }
            if let kind = value["update"] as? String { receive(update: value, kind); continue }
            guard let status = value["status"] as? String else { continue }
            if status == "busy" {
                // After a download the restart is only a suggestion: it can wait for the exit.
                let silent = leaving && !byHand
                leaving = false
                cancelExit()
                if silent { continue }
                alert("Лаборатория ещё работает", "Дождись завершения операции в уроке и попробуй ещё раз.")
            } else if status == "confirm" {
                cancelExit()
                let running = value["running"] as? [String] ?? []
                let dialog = NSAlert()
                dialog.messageText = running.isEmpty ? "Есть активное подключение" :
                    running.joined(separator: ", ") + (running.count == 1 ? " продолжит работать" : " продолжат работать")
                dialog.informativeText = "Связь с терминалом прервётся. Чтобы освободить память, сначала выключи учебные машины в лаборатории."
                if value["unknown"] as? Bool == true {
                    dialog.messageText = "Состояние ВМ неизвестно"
                    dialog.informativeText = "Машины могут продолжить работу после выхода. Проверь их состояние в VirtualBox."
                }
                dialog.addButton(withTitle: "Мой сервер")
                dialog.addButton(withTitle: "Отмена")
                dialog.addButton(withTitle: "Всё равно выйти")
                NSApp.activate(ignoringOtherApps: true)
                switch dialog.runModal() {
                case .alertFirstButtonReturn: openDesk()
                case .alertThirdButtonReturn:
                    confirmed = true
                    // The first request to quit must end before the second one, or its answer never arrives.
                    perform(#selector(quit), with: nil, afterDelay: 0)
                default: break
                }
            } else if status == "installing" {
                state = status
                cancellable = value["cancellable"] as? Bool == true
                installMessage = value["message"] as? String ?? "Готовлю VirtualBox…"
                item.button?.toolTip = "DAYMAYR Lab · " + installMessage
            } else {
                if state != status || value["message"] != nil {
                    installMessage = value["message"] as? String ?? ""
                }
                cancellable = false
                state = status
                checkedAt = Date.now.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute().second())
                item.button?.toolTip = status == "ready" ? "DAYMAYR Lab · Готово" : "DAYMAYR Lab · Нужна настройка"
                pursue()
            }
        }
    }

    private func alert(_ title: String, _ detail: String) {
        let dialog = NSAlert()
        dialog.messageText = title
        dialog.informativeText = detail
        NSApp.activate(ignoringOtherApps: true)
        dialog.runModal()
    }

    @objc func quit() { NSApp.terminate(nil) }

    private func cancelExit() {
        if quitting { quitting = false; NSApp.reply(toApplicationShouldTerminate: false) }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard child?.isRunning == true else { return .terminateNow }
        if state == "installing" {
            show()
            alert("Подготовка ещё идёт", cancellable ? "Дождись установки или отмени загрузку." : "Дождись ответа установщика macOS.")
            return .terminateCancel
        }
        if !quitting {
            leaving = false
            quitting = true
            send(confirmed ? "confirm" : "quit")
            confirmed = false
        }
        return .terminateLater
    }
}

let app = NSApplication.shared
let lab = Lab()
app.delegate = lab
app.run()
