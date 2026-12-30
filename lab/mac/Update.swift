import AppKit

// What the window, the menu and the icon know about a new version of Lab.
struct Update: Equatable {
    enum Step { case none, checking, fresh, offline, available, loading, ready, failed, blocked, swapping }
    var step = Step.none
    var version = ""
    var note = ""
    var bytes = 0
    var done = 0
    var space = false
    var app = ""

    var size: Int { max(1, Int((Double(bytes) / 1e6).rounded())) }
    var loaded: Int { min(size, Int(Double(done) / 1e6)) }
    var checking: Bool { bytes > 0 && done >= bytes }
    var idle: Bool { [.none, .fresh, .offline].contains(step) }
    var waits: Bool { [.available, .ready, .failed, .blocked].contains(step) }
}

// The new program takes the place of the old one in a single step of the file system.
// There is no moment without a working Lab in between, even if the Mac is being switched off.
enum Swap {
    static func replace(_ current: URL, with fresh: URL, version: String) -> Bool {
        guard let new = Bundle(url: fresh), new.bundleIdentifier == Bundle.main.bundleIdentifier,
              new.infoDictionary?["CFBundleShortVersionString"] as? String == version else { return false }
        if renamex_np(fresh.path, current.path, UInt32(RENAME_SWAP)) == 0 { return true }
        // Another volume: bring the copy next to the program first.
        let near = current.deletingLastPathComponent().appendingPathComponent(".DAYMAYR Lab.new")
        let files = FileManager.default
        try? files.removeItem(at: near)
        defer { try? files.removeItem(at: near) }
        do { try files.copyItem(at: fresh, to: near) } catch { return false }
        return renamex_np(near.path, current.path, UInt32(RENAME_SWAP)) == 0
    }

    // Waits until this copy is gone, then opens the program that now lies in its place.
    static func reopen(_ app: URL) {
        let task = Process()
        task.executableURL = URL(fileURLWithPath: "/bin/sh")
        task.arguments = ["-c", """
            n=0; while kill -0 "$1" 2>/dev/null && [ $n -lt 100 ]; do sleep 0.1; n=$((n+1)); done
            for i in 1 2 3 4 5; do /usr/bin/open "$2" --args --updated && exit; sleep 1; done
            """, "sh", String(ProcessInfo.processInfo.processIdentifier), app.path]
        task.standardInput = FileHandle.nullDevice
        task.standardOutput = FileHandle.nullDevice
        task.standardError = FileHandle.nullDevice
        try? task.run()
    }

    // A program opened straight from Downloads runs from a hidden read-only copy.
    static func possible(_ app: URL) -> Bool {
        !app.path.contains("/AppTranslocation/") && FileManager.default.isWritableFile(atPath: app.deletingLastPathComponent().path)
            && FileManager.default.isWritableFile(atPath: app.path)
    }

    static let news: [String] = {
        guard let file = Bundle.main.resourceURL?.appendingPathComponent("lab/pilot/version.json"),
              let data = try? Data(contentsOf: file),
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [] }
        return value["notes"] as? [String] ?? []
    }()
    static let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
}
