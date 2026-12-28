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
    private var child: Process?
    private var commands: Pipe?
    private var messages = Data()
    private var quitting = false
    private var confirmed = false
    private var item: NSStatusItem!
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
        add("DAYMAYR Lab…", #selector(show))
        menu.addItem(.separator())
        add("Открыть курс", #selector(openCourse))
        add("Моя лаборатория", #selector(openDesk))
        menu.addItem(.separator())
        add("Завершить DAYMAYR Lab", #selector(quit), "q")
        item.menu = menu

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

    func windowWillClose(_ notification: Notification) {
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
        if NSWorkspace.shared.open(URL(string: url)!) { window.orderOut(nil) }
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
                if self.quitting && task.terminationStatus == 0 {
                    NSApp.reply(toApplicationShouldTerminate: true)
                } else {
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
            guard let value = try? JSONSerialization.jsonObject(with: frame) as? [String: Any],
                  let status = value["status"] as? String else { continue }
            if status == "busy" {
                cancelExit()
                alert("Лаборатория ещё работает", "Дождись завершения операции в уроке и попробуй выйти ещё раз.")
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
                dialog.addButton(withTitle: "Моя лаборатория")
                dialog.addButton(withTitle: "Отмена")
                dialog.addButton(withTitle: "Всё равно выйти")
                NSApp.activate(ignoringOtherApps: true)
                switch dialog.runModal() {
                case .alertFirstButtonReturn: openDesk()
                case .alertThirdButtonReturn: confirmed = true; quit()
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
