import { cp, lstat, mkdir, mkdtemp, readdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { writeAtomic } from "../../../../packages/content/build-linux.mts";
import {
  buildContentCandidate,
  publishContentVersion,
  readPublishedContent,
} from "../../../../packages/content/versioned-content.mts";
import { contentOutput, projectRoot } from "../content/snapshots";

const branchIdPattern = /^[a-z](?:[a-z0-9-]{0,62}[a-z0-9])?$/u;
const versionPattern = /^[0-9a-f]{64}$/u;
const sourceLimit = 3 * 1024 * 1024;
export const uploadLimit = sourceLimit + 16 * 1024;

export class ContentManagementError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function isFsError(error: unknown, code?: string) {
  return error instanceof Error && "code" in error &&
    (code === undefined ? "syscall" in error : error.code === code);
}

function sourceRepo() {
  return resolve(projectRoot, process.env.CONTENT_SOURCE_REPO || ".");
}

type Upload = {
  id: string;
  title: string;
  prerequisiteGroups: { anyOf: string[] }[];
  source: string;
};

function validBranchId(id: string) {
  return id === id.trim() && branchIdPattern.test(id) && id !== "manifest" && id !== "constructor";
}

export async function parseContentUpload(form: FormData): Promise<Upload> {
  const id = form.get("branchId");
  const title = form.get("title");
  const prerequisites = form.get("prerequisites");
  const file = form.get("file");
  if (typeof id !== "string" || !validBranchId(id) || id === "linux") {
    throw new ContentManagementError("Укажите идентификатор ветки латиницей, цифрами и дефисами. Источник Linux обновляется из файлов проекта.", 400);
  }
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120 || /[\r\n]/u.test(title)) {
    throw new ContentManagementError("Введите название ветки длиной до 120 символов.", 400);
  }
  if (typeof prerequisites !== "string" || prerequisites.length > 2000) {
    throw new ContentManagementError("Некорректный список пререквизитов.", 400);
  }
  const prerequisiteGroups = prerequisites.trim() === "" ? [] : prerequisites.split(",").map((group) => ({
    anyOf: group.split("|").map((target) => target.trim()),
  }));
  if (prerequisiteGroups.some(({ anyOf }) => anyOf.some((target) => !validBranchId(target)))) {
    throw new ContentManagementError("Укажите идентификаторы пререквизитов через запятую. Варианты в одной группе разделяйте знаком |.", 400);
  }
  if (!file || typeof file === "string" || !/\.txt$/iu.test(file.name) || file.size === 0) {
    throw new ContentManagementError("Выберите непустой текстовый файл .txt.", 400);
  }
  if (file.size > sourceLimit) {
    throw new ContentManagementError("Файл должен быть не больше 3 МиБ.", 413);
  }
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
  } catch {
    throw new ContentManagementError("Сохраните файл в кодировке UTF-8.", 400);
  }
  if (source.includes("\0")) {
    throw new ContentManagementError("Материалы должны быть обычным текстом.", 400);
  }
  return { id, title: title.trim(), prerequisiteGroups, source };
}

async function build(repo: string) {
  try {
    return await buildContentCandidate(repo, contentOutput);
  } catch (error) {
    if (isFsError(error)) {
      throw new ContentManagementError("Не удалось прочитать или сохранить материалы. Проверьте каталог контента.", 500);
    }
    const reason = error instanceof Error ? error.message.slice(0, 500) : "";
    throw new ContentManagementError(`Сборка не прошла проверку. ${reason}`.trim(), 422);
  }
}

async function withSourceLock<T>(repo: string, action: () => Promise<T>) {
  const content = join(repo, "content");
  if (!(await lstat(content)).isDirectory()) {
    throw new ContentManagementError("Каталог контента недоступен.", 500);
  }
  const lock = join(content, ".admin-content.lock");
  try {
    await mkdir(lock);
  } catch (error) {
    if (isFsError(error, "EEXIST")) {
      throw new ContentManagementError("Уже выполняется сборка материалов. Повторите попытку после её завершения.", 409);
    }
    throw error;
  }
  try {
    return await action();
  } finally {
    await rmdir(lock);
  }
}

async function copySource(from: string, to: string) {
  await cp(from, to, { recursive: true, filter: async (path) => {
    if ((await lstat(path)).isSymbolicLink()) {
      throw new ContentManagementError("В исходниках контента есть символическая ссылка. Сборка загрузки остановлена.", 422);
    }
    return true;
  } });
}

async function stageUpload(repo: string, upload: Upload) {
  const staging = await mkdtemp(join(tmpdir(), "obarg-content-"));
  const content = join(repo, "content");
  const stagedContent = join(staging, "content");
  try {
    await mkdir(stagedContent);
    for (const item of ["branches.json", "sources", "overviews"]) {
      await copySource(join(content, item), join(stagedContent, item));
    }

    const configPath = join(stagedContent, "branches.json");
    const config: unknown = JSON.parse(await readFile(configPath, "utf8"));
    if (typeof config !== "object" || config === null || Array.isArray(config)) {
      throw new ContentManagementError("Некорректная конфигурация веток.", 422);
    }
    const updatedConfig = JSON.stringify({
      ...config,
      [upload.id]: { title: upload.title, prerequisiteGroups: upload.prerequisiteGroups },
    }, null, 2) + "\n";
    await writeFile(configPath, updatedConfig);

    const stagedBranch = join(stagedContent, "sources", upload.id);
    await mkdir(stagedBranch, { recursive: true });
    const existing = (await readdir(stagedBranch, { withFileTypes: true }))
      .filter(({ name }) => name.endsWith(".txt"));
    if (existing.length > 1 || existing.some((entry) => !entry.isFile())) {
      throw new ContentManagementError("Ветка содержит несколько источников. Обновите их в каталоге проекта и соберите материалы из файлов.", 409);
    }

    const filename = existing[0]?.name ?? "lessons.txt";
    await writeFile(join(stagedBranch, filename), upload.source, "utf8");
    const candidate = await build(staging);

    const branch = join(content, "sources", upload.id);
    await mkdir(branch, { recursive: true });
    await writeAtomic(join(branch, filename), upload.source);
    await writeAtomic(join(content, "branches.json"), updatedConfig);
    return candidate;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function buildAdminCandidate(upload?: Upload) {
  const repo = sourceRepo();
  return withSourceLock(repo, async () => {
    if (!await readPublishedContent(contentOutput)) {
      throw new ContentManagementError("Сначала создайте базовую публикацию командой corepack pnpm content:init из корня проекта.", 409);
    }
    return upload ? stageUpload(repo, upload) : build(repo);
  });
}

export async function publishAdminCandidate(version: unknown) {
  if (typeof version !== "string" || version.length !== 64 || !versionPattern.test(version)) {
    throw new ContentManagementError("Укажите корректную версию сборки.", 400);
  }
  try {
    return await publishContentVersion(contentOutput, version);
  } catch (error) {
    if (isFsError(error, "ENOENT")) {
      throw new ContentManagementError("Сборка не найдена или в ней не хватает файлов.", 404);
    }
    if (isFsError(error)) {
      throw new ContentManagementError("Не удалось опубликовать сборку.", 500);
    }
    throw new ContentManagementError("Сборка не прошла проверку перед публикацией.", 422);
  }
}
