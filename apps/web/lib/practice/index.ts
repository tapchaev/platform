import { directory, file, initializeState, PRACTICE_HOME, type PracticeState } from "./simulator";

export { runPracticeCommand, type PracticeState } from "./simulator";

type PracticeCheck = { passed: boolean; message: string };

export type PracticeScenario = {
  id: string;
  title: string;
  task: string;
  hint: string;
  commands: readonly string[];
  entries?: Parameters<typeof initializeState>[0];
  services?: Parameters<typeof initializeState>[1];
  check: (state: PracticeState) => PracticeCheck;
};

const project = PRACTICE_HOME + "/project_alpha";
const config = project + "/assets/config.json";
const backup = project + "/backup/config.json";
const mediaConfig = project + "/media/config.json";
const configContent = '{ "project": "QuickSite" }';
const configMode = "644";
const webDirectory = "/var/www/html";
const webFile = webDirectory + "/index.html";
const webContent = "<h1>QuickSite</h1>";

export const practiceScenarios: readonly PracticeScenario[] = [
  {
    id: "directories",
    title: "Структура каталогов",
    task: "В домашнем каталоге создайте project_alpha с подкаталогами src, backup и assets. В src создайте пустой файл main.py.",
    hint: "Проверьте текущий каталог с помощью pwd. Команда mkdir -p создаёт недостающие родительские каталоги, а touch — пустой файл.",
    commands: ["pwd", "ls", "cd", "mkdir", "touch"],
    check: ({ entries }) => {
      const missing = ["src", "backup", "assets"].filter((name) =>
        entries.get(project + "/" + name)?.kind !== "directory",
      );
      if (missing.length) {
        return { passed: false, message: "В project_alpha ещё нужны каталоги: " + missing.join(", ") + "." };
      }

      const main = entries.get(project + "/src/main.py");
      if (main?.kind !== "file" || main.content !== "") {
        return { passed: false, message: "В src нужен пустой файл main.py." };
      }

      return { passed: true, message: "Структура каталогов и файл main.py на месте." };
    },
  },
  {
    id: "backup",
    title: "Резервная копия",
    task: "В project_alpha скопируйте assets/config.json в backup/config.json. Сохраните исходный файл без изменений.",
    hint: "Для копирования файла подходит cp. Сравните содержимое исходного файла и копии с помощью cat.",
    commands: ["ls", "cd", "cp", "cat"],
    entries: {
      [project]: directory(),
      [project + "/assets"]: directory(),
      [project + "/backup"]: directory(),
      [config]: file(configContent, configMode),
    },
    check: ({ entries }) => {
      const original = entries.get(config);
      if (original?.kind !== "file" || original.content !== configContent) {
        return { passed: false, message: "Восстановите исходный assets/config.json с его содержимым." };
      }
      if (original.mode !== configMode) {
        return { passed: false, message: "Восстановите исходные права 644 у assets/config.json." };
      }

      const copy = entries.get(backup);
      if (copy?.kind !== "file" || copy.content !== original.content) {
        return { passed: false, message: "В backup/config.json должна быть точная копия исходного файла." };
      }

      return { passed: true, message: "Копия совпадает с исходным файлом, который остался на месте." };
    },
  },
  {
    id: "rename",
    title: "Переименование каталога",
    task: "В project_alpha переименуйте каталог assets в media. Сохраните находящийся в нём config.json.",
    hint: "Команда mv может переименовать каталог вместе с содержимым. После неё проверьте список каталогов и содержимое media.",
    commands: ["ls", "cd", "mv", "cat"],
    entries: {
      [project]: directory(),
      [project + "/assets"]: directory(),
      [config]: file(configContent),
    },
    check: ({ entries }) => {
      if (entries.has(project + "/assets") || entries.get(project + "/media")?.kind !== "directory") {
        return { passed: false, message: "В project_alpha нужен каталог media вместо assets." };
      }
      const saved = entries.get(mediaConfig);
      if (saved?.kind !== "file" || saved.content !== configContent) {
        return { passed: false, message: "В media должен остаться исходный config.json." };
      }
      return { passed: true, message: "Каталог переименован, содержимое сохранилось." };
    },
  },
  {
    id: "permissions",
    title: "Права доступа",
    task: "Установите права 755 на /var/www/html и 644 на /var/www/html/index.html. Сохраните содержимое файла.",
    hint: "Передайте chmod трёхзначный режим и путь. Проверьте права каталога через ls -ld, а права файла через ls -l.",
    commands: ["ls -ld", "ls -l", "chmod"],
    entries: {
      "/var": directory(),
      "/var/www": directory(),
      [webDirectory]: directory("777"),
      [webFile]: file(webContent, "666"),
    },
    check: ({ entries }) => {
      const web = entries.get(webDirectory);
      if (web?.kind !== "directory" || web.mode !== "755") {
        return { passed: false, message: "Для каталога /var/www/html нужны права 755." };
      }
      const index = entries.get(webFile);
      if (index?.kind !== "file" || index.content !== webContent) {
        return { passed: false, message: "Восстановите исходный index.html с его содержимым." };
      }
      if (index.mode !== "644") {
        return { passed: false, message: "Для /var/www/html/index.html нужны права 644." };
      }
      return { passed: true, message: "У каталога права 755, у файла index.html — 644." };
    },
  },
  {
    id: "service",
    title: "Состояние сервиса",
    task: "Запустите nginx и включите его автозапуск. Проверьте текущее состояние и настройку автозапуска.",
    hint: "У systemctl запуск и автозапуск настраиваются отдельно. Команда status показывает оба состояния.",
    commands: ["systemctl"],
    services: { nginx: { active: false, enabled: false } },
    check: ({ services }) => {
      const nginx = services.get("nginx");
      if (!nginx?.active) return { passed: false, message: "Сервис nginx ещё не запущен." };
      if (!nginx.enabled) return { passed: false, message: "Для nginx ещё не включён автозапуск." };
      return { passed: true, message: "Сервис nginx запущен и добавлен в автозапуск." };
    },
  },
];

export function createPracticeState(scenario: PracticeScenario): PracticeState {
  return initializeState(scenario.entries ?? {}, scenario.services ?? {});
}

export function checkPracticeScenario(scenario: PracticeScenario, state: PracticeState): PracticeCheck {
  return scenario.check(state);
}
