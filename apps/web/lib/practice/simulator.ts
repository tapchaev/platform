export const PRACTICE_HOME = "/home/student";

type Directory = { readonly kind: "directory"; readonly mode: string };
type File = { readonly kind: "file"; readonly mode: string; readonly content: string };
type Entry = Directory | File;
type Service = { readonly active: boolean; readonly enabled: boolean };

export type PracticeState = {
  readonly cwd: string;
  readonly entries: ReadonlyMap<string, Entry>;
  readonly services: ReadonlyMap<string, Service>;
};

type CommandResult = { state: PracticeState; output: string; ok: boolean };

export function directory(mode = "755"): Directory {
  return { kind: "directory", mode };
}

export function file(content = "", mode = "644"): File {
  return { kind: "file", mode, content };
}

export function initializeState(
  entries: Record<string, Entry>,
  services: Record<string, Service>,
): PracticeState {
  return {
    cwd: PRACTICE_HOME,
    entries: new Map([
      ["/", directory()],
      ["/home", directory()],
      [PRACTICE_HOME, directory()],
      ...Object.entries(entries),
    ]),
    services: new Map(Object.entries(services)),
  };
}

const usage = {
  help: "help",
  pwd: "pwd",
  ls: "ls [-l|-ld] [PATH]",
  cd: "cd [PATH]",
  mkdir: "mkdir [-p] PATH...",
  touch: "touch FILE...",
  cat: "cat FILE",
  cp: "cp SOURCE DESTINATION",
  mv: "mv SOURCE DESTINATION",
  chmod: "chmod MODE PATH...",
  systemctl: "systemctl {status|is-active|is-enabled|start|stop|enable|disable} SERVICE",
} as const;

function isCommand(word: string): word is keyof typeof usage {
  return Object.hasOwn(usage, word);
}

function resolvePath(
  state: PracticeState,
  input: string,
  entries = state.entries,
  allowMissingParents = false,
): string | null {
  const absolute = input === "~" || input.startsWith("~/")
    ? PRACTICE_HOME + input.slice(1)
    : input.startsWith("/") ? input : state.cwd + "/" + input;
  const parts: string[] = [];

  for (const part of absolute.split("/")) {
    if (!part) continue;
    const container = entries.get("/" + parts.join("/"));
    if (container?.kind !== "directory" && (container || !allowMissingParents || part === "..")) {
      return null;
    }
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }

  return "/" + parts.join("/");
}

function parent(path: string): string {
  return path.slice(0, path.lastIndexOf("/")) || "/";
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function childPath(path: string, name: string): string {
  return path === "/" ? "/" + name : path + "/" + name;
}

function permissions(entry: Entry): string {
  return (entry.kind === "directory" ? "d" : "-") + Array.from(entry.mode, (digit) =>
    [..."rwx"].map((char, index) => Number(digit) & (4 >> index) ? char : "-").join(""),
  ).join("");
}

function list(state: PracticeState, path: string, entry: Entry, long: boolean, itself: boolean): string {
  const format = (name: string, item: Entry) => long ? permissions(item) + " " + name : name;

  if (itself) return format(path, entry);
  if (entry.kind === "file") return format(basename(path), entry);

  return [...state.entries]
    .filter(([name]) => name !== path && parent(name) === path)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name, item]) => format(basename(name), item))
    .join(long ? "\n" : "  ");
}

function createDirectories(entries: Map<string, Entry>, path: string, recursive: boolean): boolean {
  if (entries.has(path)) return recursive && entries.get(path)?.kind === "directory";

  const container = parent(path);
  if (recursive && !entries.has(container)) createDirectories(entries, container, true);
  if (entries.get(container)?.kind !== "directory") return false;

  entries.set(path, directory());
  return true;
}

export function runPracticeCommand(state: PracticeState, input: string): CommandResult {
  const success = (output = "", nextState = state): CommandResult => (
    { state: nextState, output, ok: true }
  );
  const failure = (output: string): CommandResult => ({ state, output, ok: false });

  if (!/^[\t A-Za-z0-9._/+~-]{0,512}$/.test(input)) {
    return failure("Допустимы простые команды и пути без кавычек, операторов оболочки и переносов строки.");
  }

  const [command, ...args] = input.trim().split(/[ \t]+/);
  if (!command) return success();
  if (!isCommand(command)) return failure("Команда не поддерживается. Введите help.");

  const invalid = () => failure("Использование: " + usage[command]);
  const path = (arg: string) => resolvePath(state, arg);
  const paths = (values: string[]) => values.every((arg) => !arg.startsWith("-"));

  switch (command) {
    case "help":
      return args.length ? invalid() : success(Object.values(usage).join("\n"));
    case "pwd":
      return args.length ? invalid() : success(state.cwd);
    case "cd": {
      if (args.length > 1 || !paths(args)) return invalid();
      const cwd = path(args[0] ?? "~");
      if (!cwd || state.entries.get(cwd)?.kind !== "directory") {
        return failure("Каталог не найден: " + (args[0] ?? "~"));
      }
      return success("", { ...state, cwd });
    }
    case "ls": {
      const itself = args[0] === "-ld";
      const long = args[0] === "-l" || itself;
      const targets = long ? args.slice(1) : args;
      if (targets.length > 1 || !paths(targets)) return invalid();
      const arg = targets[0] ?? ".";
      const target = path(arg);
      const entry = target && state.entries.get(target);
      if (!target || !entry || (arg.endsWith("/") && entry.kind !== "directory")) {
        return failure("Путь не найден: " + arg);
      }
      return success(list(state, target, entry, long, itself));
    }
    case "mkdir": {
      const recursive = args[0] === "-p";
      const targets = recursive ? args.slice(1) : args;
      if (!targets.length || !paths(targets)) return invalid();
      const entries = new Map(state.entries);
      for (const arg of targets) {
        const target = resolvePath(state, arg, entries, recursive);
        if (!target || !createDirectories(entries, target, recursive)) {
          return failure("Не удалось создать каталог: " + arg);
        }
      }
      return success("", { ...state, entries });
    }
    case "touch": {
      if (!args.length || !paths(args)) return invalid();
      const entries = new Map(state.entries);
      for (const arg of args) {
        const target = resolvePath(state, arg, entries);
        if (!target) return failure("Не удалось создать файл: " + arg);
        const entry = entries.get(target);
        if (entry?.kind === "file" && !arg.endsWith("/")) continue;
        if (entry || arg.endsWith("/") || entries.get(parent(target))?.kind !== "directory") {
          return failure("Не удалось создать файл: " + arg);
        }
        entries.set(target, file());
      }
      return success("", { ...state, entries });
    }
    case "cat": {
      if (args.length !== 1 || !paths(args)) return invalid();
      const target = path(args[0]);
      const entry = target ? state.entries.get(target) : undefined;
      if (entry?.kind !== "file" || args[0].endsWith("/")) return failure("Файл не найден: " + args[0]);
      return success(entry.content);
    }
    case "cp":
    case "mv": {
      if (args.length !== 2 || !paths(args)) return invalid();
      const source = path(args[0]);
      const entry = source ? state.entries.get(source) : undefined;
      if (!source || !entry || source === "/" || (command === "cp" && entry.kind !== "file")
        || (args[0].endsWith("/") && entry.kind !== "directory")) {
        return failure("Не удалось использовать источник: " + args[0]);
      }
      const requestedDestination = path(args[1]);
      if (!requestedDestination) return failure("Не удалось использовать назначение: " + args[1]);
      const intoDirectory = state.entries.get(requestedDestination)?.kind === "directory";
      const destination = intoDirectory
        ? childPath(requestedDestination, basename(source))
        : requestedDestination;
      const existing = state.entries.get(destination);
      if (destination === source || destination.startsWith(source + "/")
        || state.entries.get(parent(destination))?.kind !== "directory"
        || (args[1].endsWith("/") && !intoDirectory)
        || (existing && (existing.kind !== "file" || entry.kind !== "file"))) {
        return failure("Не удалось использовать назначение: " + destination);
      }

      const entries = new Map(state.entries);
      if (command === "cp") {
        entries.set(destination, { ...entry, mode: existing?.mode ?? entry.mode });
        return success("", { ...state, entries });
      }

      entries.set(destination, entry);
      entries.delete(source);
      for (const [name, child] of state.entries) {
        if (name.startsWith(source + "/")) {
          entries.set(destination + name.slice(source.length), child);
          entries.delete(name);
        }
      }
      const cwd = state.cwd === source || state.cwd.startsWith(source + "/")
        ? destination + state.cwd.slice(source.length)
        : state.cwd;
      return success("", { ...state, cwd, entries });
    }
    case "chmod": {
      const [mode, ...targets] = args;
      if (!mode || !/^[0-7]{3}$/.test(mode) || !targets.length || !paths(targets)) return invalid();
      const entries = new Map(state.entries);
      for (const arg of targets) {
        const target = path(arg);
        const entry = target && entries.get(target);
        if (!target || !entry || (arg.endsWith("/") && entry.kind !== "directory")) {
          return failure("Путь не найден: " + arg);
        }
        entries.set(target, { ...entry, mode });
      }
      return success("", { ...state, entries });
    }
    case "systemctl": {
      if (args.length !== 2 || !paths(args)) return invalid();
      const [action, unit] = args;
      const name = unit.endsWith(".service") ? unit.slice(0, -8) : unit;
      const service = state.services.get(name);
      if (!service) return failure("Сервис не найден: " + unit);

      switch (action) {
        case "status":
          return success(
            name + ".service\nActive: " + (service.active ? "active (running)" : "inactive (dead)")
            + "\nUnit file: " + (service.enabled ? "enabled" : "disabled"),
          );
        case "is-active":
          return service.active ? success("active") : failure("inactive");
        case "is-enabled":
          return service.enabled ? success("enabled") : failure("disabled");
        case "start":
        case "stop":
        case "enable":
        case "disable": {
          const next = action === "start" || action === "stop"
            ? { ...service, active: action === "start" }
            : { ...service, enabled: action === "enable" };
          return success("", { ...state, services: new Map(state.services).set(name, next) });
        }
        default:
          return invalid();
      }
    }
  }
}
