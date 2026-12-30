import SwiftUI
import ServiceManagement

struct Panel: View {
    @ObservedObject var lab: Lab
    private let mint = Color(red: 0.39, green: 0.94, blue: 0.77)
    private let ink = Color(red: 0.035, green: 0.095, blue: 0.094)
    private let quiet = Color(red: 0.72, green: 0.80, blue: 0.78)
    private var ready: Bool { lab.state == "ready" }
    private var installing: Bool { lab.state == "installing" }
    private var missing: Bool { lab.state == "virtualbox" }
    private var updated: Bool { ready && lab.updated }
    private var copy: (String, String) {
        if lab.update.step == .swapping { return ("Обновляю Lab", "Окно закроется на несколько секунд и откроется снова.") }
        if updated { return ("Готово, у тебя \(Swap.version)", "Прогресс и серверы на месте. Что нового:") }
        switch lab.state {
        case "starting": return ("Проверяю лабораторию…", "Ищу VirtualBox и проверяю связь с курсом.")
        case "ready": return ("Лаборатория готова", "Первые два урока пройдёшь в браузере. В третьем запустишь свой сервер с Ubuntu.")
        case "virtualbox":
            if !lab.installMessage.isEmpty { return ("Установка не завершена", lab.installMessage) }
            return ("Подготовим твой Mac", "В VirtualBox будет работать твой сервер с Ubuntu. Я скачаю бесплатную версию с сайта Oracle и проверю файл. Тебе останется подтвердить установку в окне macOS.")
        case "installing": return ("Устанавливаю VirtualBox", lab.installMessage)
        case "version": return ("Обнови VirtualBox", "На Mac уже есть VirtualBox. Lab не будет его заменять. Обнови его до версии 7.2 с сайта Oracle и нажми «Проверить снова».")
        case "service": return ("Проверь VirtualBox", "Открой VirtualBox в папке «Программы». Посмотри, что мешает запуску, и повтори проверку.")
        case "occupied": return ("Связь с курсом занята", "Если ты запускал курс раньше, сохрани работу, выключи учебные машины и закрой прежнюю программу запуска. Затем повтори проверку.")
        case "image": return ("Перенеси приложение", "Перетащи DAYMAYR Lab в «Программы». Закрой это окно кнопкой ниже и запусти установленную копию.")
        default: return ("Не удалось запустить", "Повтори запуск. Если не помогло, установи DAYMAYR Lab заново из образа для Mac с Apple Silicon.")
        }
    }

    private func row(_ symbol: String, _ title: String, _ value: String, _ ok: Bool) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).frame(width: 19).foregroundColor(quiet).accessibilityHidden(true)
            Text(title).fontWeight(.medium)
            Spacer()
            Image(systemName: ok ? "checkmark.circle.fill" : "exclamationmark.circle").accessibilityHidden(true)
                .foregroundColor(ok ? mint : .orange)
            Text(value).foregroundColor(ok ? mint : .orange)
        }.font(.system(size: 13)).accessibilityElement(children: .combine)
    }

    // One quiet line of the same card. It never takes the place of the course button.
    @ViewBuilder private var news: some View {
        let update = lab.update
        switch update.step {
        case .swapping: EmptyView()
        case .none:
            Divider()
            Button("Проверить обновления") { lab.checkUpdate() }.buttonStyle(.plain)
                .font(.system(size: 13, weight: .medium)).foregroundColor(mint).frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 29)
        case .checking:
            newsRow("arrow.clockwise", "Проверяю обновления", "Спрашиваю сайт курса, это несколько секунд.") {
                ProgressView().controlSize(.small).accessibilityHidden(true)
            }
        case .fresh:
            newsRow("checkmark.circle", "У тебя последняя версия", "Обновлять ничего не нужно.") {
                Button("Проверить ещё раз") { lab.checkUpdate() }.buttonStyle(.plain).foregroundColor(mint)
            }
        case .offline:
            newsRow("exclamationmark.triangle", "Не получилось проверить", "Проверь интернет. Заниматься можно как обычно.", trouble: true) {
                Button("Повторить") { lab.checkUpdate() }
            }
        case .available:
            newsRow("arrow.down.circle", "Вышла версия \(update.version)",
                    (update.note.isEmpty ? "" : update.note + ". ") + "\(update.size) МБ, прогресс и серверы останутся.") {
                Button("Обновить") { lab.startUpdate() }.disabled(installing)
            }
        case .loading:
            newsRow("arrow.down.circle", "Скачиваю \(update.version)",
                    update.checking ? "Скачано. Проверяю файл." : "\(update.loaded) из \(update.size) МБ. Можно заниматься дальше.",
                    progress: Double(update.done) / Double(max(update.bytes, 1))) {
                if !update.checking { Button("Отменить") { lab.cancelUpdate() }.buttonStyle(.plain).foregroundColor(mint) }
            }
        case .ready:
            newsRow("checkmark.circle", "\(update.version) скачана",
                    "Поставлю её, когда ты выйдешь из Lab. Или перезапусти сейчас, это несколько секунд.") {
                Button("Перезапустить") { lab.restart() }.disabled(installing)
            }
        case .failed:
            newsRow("exclamationmark.triangle", "Обновление не скачалось",
                    update.space ? "На диске не хватило места. Освободи 500 МБ и повтори. Прежняя версия на месте." :
                        "Проверь интернет. Прежняя версия на месте, заниматься можно как обычно.", trouble: true) {
                Button("Повторить") { lab.startUpdate() }.disabled(installing)
            }
        case .blocked:
            newsRow("exclamationmark.triangle", "Версию \(update.version) поставь командой",
                    "macOS не дала Lab заменить саму себя. Прежняя версия на месте. Скопируй команду, выйди из Lab и вставь команду в Терминал.", trouble: true) {
                Button("Скопировать") { lab.copyCommand() }
            }
        }
    }

    private func newsRow(_ symbol: String, _ title: String, _ text: String, trouble: Bool = false, progress: Double? = nil,
                         @ViewBuilder action: () -> some View) -> some View {
        VStack(spacing: 12) {
            Divider()
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: symbol).frame(width: 19).foregroundColor(trouble ? .orange : .white).padding(.top, 3).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Text(title).fontWeight(.semibold).foregroundColor(trouble ? .orange : .white)
                        Spacer()
                        action()
                    }.frame(minHeight: 22)
                    if let progress { ProgressView(value: min(progress, 1)).tint(mint).accessibilityLabel("Загрузка") }
                    Text(text).foregroundColor(quiet).monospacedDigit().lineSpacing(2).fixedSize(horizontal: false, vertical: true)
                }
            }.font(.system(size: 13))
        }
    }

    private var primary: String {
        if lab.state == "image" { return "Закрыть" }
        if missing { return lab.installMessage.isEmpty ? "Установить VirtualBox" : "Повторить установку" }
        if lab.state == "version" { return "Открыть сайт Oracle" }
        return ready ? "Открыть курс" : "Проверить снова"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Image(systemName: "chevron.right.2").font(.system(size: 16, weight: .heavy))
                    .foregroundColor(ink).frame(width: 32, height: 32).background(mint, in: RoundedRectangle(cornerRadius: 9))
                    .accessibilityHidden(true)
                Text("DAYMAYR").font(.system(size: 14, weight: .heavy)).tracking(1)
                Text("Lab").font(.system(size: 14, weight: .medium)).foregroundColor(quiet)
                Spacer()
                Text("LINUX").font(.system(size: 11, weight: .semibold, design: .monospaced)).tracking(1.6).foregroundColor(mint)
            }.padding(.bottom, 22)
            Text(copy.0).font(.system(size: 27, weight: .bold)).accessibilityAddTraits(.isHeader)
            Text(copy.1).font(.system(size: 14)).foregroundColor(quiet)
                .lineSpacing(3).fixedSize(horizontal: false, vertical: true).padding(.top, 8)
            if updated {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(Swap.news, id: \.self) { line in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Image(systemName: "checkmark").foregroundColor(mint).accessibilityHidden(true)
                            Text(line).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }.font(.system(size: 14)).padding(.top, 14)
            }
            if lab.hasCourse {
                VStack(spacing: 12) {
                    row("terminal", "DAYMAYR Lab \(Swap.version)", "Работает в фоне", true)
                    Divider()
                    if installing {
                        HStack(spacing: 10) {
                            Image(systemName: "shippingbox").frame(width: 19).foregroundColor(quiet).accessibilityHidden(true)
                            Text("VirtualBox").fontWeight(.medium)
                            Spacer()
                            ProgressView().controlSize(.small).accessibilityLabel("Подготовка VirtualBox")
                        }.font(.system(size: 13))
                    } else {
                        row("shippingbox", "VirtualBox", ready ? "На связи · \(lab.checkedAt)" : "Нужна настройка", ready)
                    }
                    news
                }
                .padding(16).background(.white.opacity(0.055), in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.white.opacity(0.1)))
                .padding(.top, 20)
                if lab.login == .requiresApproval {
                    Button("Разрешить автозапуск в настройках…") { lab.toggleLogin() }
                        .buttonStyle(.link).padding(.top, 17)
                } else {
                    Toggle("Запускать при входе в macOS", isOn: Binding(
                        get: { lab.login == .enabled }, set: { _ in lab.toggleLogin() }))
                        .toggleStyle(.checkbox).padding(.top, 17).font(.system(size: 13))
                }
            }
            if lab.state == "starting" || lab.update.step == .swapping {
                ProgressView().controlSize(.small).padding(.top, 24)
            } else if installing {
                Text("Пока идёт установка, можешь пройти первые два урока.").foregroundColor(quiet)
                    .font(.system(size: 13)).fixedSize(horizontal: false, vertical: true).padding(.top, 18)
            } else {
                Button {
                    if lab.state == "image" { lab.quit() }
                    else if missing { lab.installVirtualBox() }
                    else if lab.state == "version" { NSWorkspace.shared.open(URL(string: "https://www.oracle.com/virtualization/technologies/vm/downloads/virtualbox-downloads.html")!) }
                    else if ready { lab.openCourse() }
                    else { lab.check() }
                } label: {
                    HStack {
                        Text(primary)
                        Image(systemName: missing ? "arrow.down.circle" : lab.state == "version" ? "arrow.up.right" : ready ? "arrow.right" : "checkmark")
                            .accessibilityHidden(true)
                    }
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(ink).frame(maxWidth: .infinity, minHeight: 44)
                    .background(mint, in: RoundedRectangle(cornerRadius: 11)).contentShape(Rectangle())
                }
                .buttonStyle(.plain).keyboardShortcut(.defaultAction).padding(.top, 22)
            }
            if lab.hasCourse {
                HStack {
                    if installing && lab.cancellable { Button("Отменить загрузку") { lab.cancelDownload() } }
                    else if missing || lab.state == "version" { Button("Проверить снова") { lab.check() } }
                    else if ready { Button("Мой сервер") { lab.openDesk() } }
                    Spacer()
                    if ready { Button("Проверить связь") { lab.check() } }
                    else { Button("Открыть курс") { lab.openCourse() } }
                }.buttonStyle(.plain).font(.system(size: 13, weight: .medium)).foregroundColor(mint).padding(.top, 16)
                Divider().padding(.vertical, 16)
                HStack {
                    Label("Закроешь окно — Lab останется в строке меню.", systemImage: "terminal")
                    Spacer()
                    Button("Выйти") { lab.quit() }.buttonStyle(.plain).keyboardShortcut("q")
                        .disabled(installing)
                        .help("Завершить DAYMAYR Lab")
                }.font(.system(size: 12)).foregroundColor(quiet).fixedSize(horizontal: false, vertical: true)
            } else if lab.state != "image" && lab.state != "starting" && lab.update.step != .swapping {
                Button("Выйти") { lab.quit() }.buttonStyle(.plain).keyboardShortcut("q").foregroundColor(quiet).padding(.top, 16)
            }
        }
        .padding(.horizontal, 28).padding(.top, 17).padding(.bottom, 24)
        .frame(width: 456).fixedSize(horizontal: true, vertical: true)
        .foregroundColor(.white).background(ink.ignoresSafeArea()).preferredColorScheme(.dark)
    }
}
