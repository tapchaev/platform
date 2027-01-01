import AppKit
import SwiftUI

@MainActor
private struct Launcher: View {
    @ObservedObject var lab: Practice
    private var tester: Bool { Bundle.main.bundleIdentifier == "app.daymayr.practice.testers" }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 16) {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 62, height: 62)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 5) {
                    Text("Практикум DAYMAYR").font(.title2.bold())
                    Text(tester ? "Linux · 47 работ · Для тестеров" : "Linux · 47 работ · Локальная версия")
                        .foregroundStyle(.secondary)
                }
            }
            Divider()
            Text(lab.message).font(.headline).fixedSize(horizontal: false, vertical: true)
            Text(tester
                 ? "Уроки и профиль откроются на cyberobarg.ru. Оставь это окно открытым, пока занимаешься."
                 : "Ссылки на уроки заработают, когда запущен местный сайт курса. Оставь это окно открытым, пока занимаешься.")
                .fixedSize(horizontal: false, vertical: true)
            Text("Перед выходом сохрани файлы и выключи учебные машины в разделе «Управление серверами».")
                .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            HStack {
                Button("Завершить") { NSApp.terminate(nil) }
                Spacer()
                if lab.failed {
                    Button("Повторить запуск") { lab.start() }.keyboardShortcut(.defaultAction)
                } else {
                    Button("Открыть практикум") { lab.open() }
                        .keyboardShortcut(.defaultAction).disabled(!lab.ready)
                }
            }.controlSize(.large).padding(.top, 6)
        }.padding(26).frame(width: 472)
    }
}

// This separate local app has no update channel, login item or URL scheme.
@main
@MainActor
private final class Practice: NSObject, NSApplicationDelegate, NSWindowDelegate, ObservableObject {
    @Published var message = "Запускаем практикум…"
    @Published var ready = false
    @Published var failed = false
    private var window: NSWindow?
    private var child: Process?
    private var input: Pipe?
    private var output: Pipe?
    private var buffer = Data()
    private var quitting = false

    static func main() {
        let app = NSApplication.shared
        let controller = Practice()
        app.setActivationPolicy(.regular)
        app.delegate = controller
        withExtendedLifetime(controller) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu(), appItem = NSMenuItem(), commands = NSMenu()
        bar.addItem(appItem)
        commands.addItem(withTitle: "Завершить практикум", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = commands
        NSApp.mainMenu = bar
        let panel = NSWindow(contentViewController: NSHostingController(rootView: Launcher(lab: self)))
        panel.title = "Практикум DAYMAYR"
        panel.styleMask = [.titled, .closable, .miniaturizable]
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        window = panel
        panel.center()
        panel.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        start()
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }
    func open() {
        guard ready, child?.isRunning == true, let site = URL(string: "http://127.0.0.1:58618/") else { return }
        if !NSWorkspace.shared.open(site) { message = "Открой в браузере http://127.0.0.1:58618/" }
    }
    private func stopped(_ code: Int32) {
        child = nil
        input = nil
        output?.fileHandleForReading.readabilityHandler = nil
        output = nil
        ready = false
        if quitting { NSApp.reply(toApplicationShouldTerminate: true); return }
        failed = true
        message = code == 2 ? "Закрой другую копию Lab и повтори запуск." : "Практикум остановлен. Повтори запуск или проверь комплект файлов."
    }
    func start() {
        guard child == nil, let resources = Bundle.main.resourceURL else { return }
        failed = false
        message = "Запускаем практикум…"
        let process = Process(), commands = Pipe(), events = Pipe()
        process.executableURL = resources.appendingPathComponent("../Helpers/node").standardizedFileURL
        process.arguments = [resources.appendingPathComponent("lab/pilot/course.mjs").path, "--desktop"]
        process.currentDirectoryURL = resources
        var env = ProcessInfo.processInfo.environment.filter {
            ["HOME", "USER", "LOGNAME", "TMPDIR", "LANG", "LC_CTYPE"].contains($0.key)
        }
        env["PATH"] = "/usr/bin:/bin:/usr/sbin:/sbin"
        process.environment = env
        process.standardInput = commands
        process.standardOutput = events
        process.standardError = FileHandle.nullDevice
        child = process
        input = commands
        output = events
        buffer.removeAll()
        events.fileHandleForReading.readabilityHandler = { [weak self, weak process] reader in
            let bytes = reader.availableData
            if bytes.isEmpty { reader.readabilityHandler = nil; return }
            DispatchQueue.main.async { [weak self, weak process] in
                guard let self, let process, self.child === process else { return }
                self.receive(bytes)
            }
        }
        process.terminationHandler = { [weak self] task in
            DispatchQueue.main.async {
                guard let self, self.child === task else { return }
                self.stopped(task.terminationStatus)
            }
        }
        do { try process.run() } catch { stopped(1) }
    }
    private func send(_ word: String) -> Bool {
        guard let input else { return false }
        do {
            try input.fileHandleForWriting.write(contentsOf: Data((word + "\n").utf8))
            return true
        } catch { return false }
    }
    private func receive(_ data: Data) {
        buffer.append(data)
        while let end = buffer.firstIndex(of: 10) {
            let line = buffer.prefix(upTo: end)
            buffer.removeSubrange(...end)
            guard let event = try? JSONDecoder().decode([String: String].self, from: line) else { continue }
            if event["status"] == "ready" {
                ready = true
                message = "Каталог готов"
                continue
            }
            guard quitting else { continue }
            if event["status"] == "confirm" {
                let alert = NSAlert()
                alert.messageText = "Завершить практикум?"
                alert.informativeText = "Машины могут продолжить работу, а открытые терминалы закроются. Можно вернуться и сохранить файлы."
                alert.addButton(withTitle: "Остаться")
                alert.addButton(withTitle: "Выйти")
                if alert.runModal() == .alertSecondButtonReturn && send("confirm") { continue }
            } else {
                message = "Дождись завершения текущей операции перед выходом."
            }
            quitting = false
            NSApp.reply(toApplicationShouldTerminate: false)
        }
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard child?.isRunning == true else { return .terminateNow }
        if quitting { return .terminateLater }
        guard send("quit") else { return .terminateCancel }
        quitting = true
        return .terminateLater
    }
}
